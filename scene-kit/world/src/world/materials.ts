import * as THREE from 'three'
import { aggregate } from '../textures/aggregate'
import { SURF_GLSL, surf } from '../textures/surfaces'

// The world is drawn into a linear HDR buffer and tone-mapped afterwards (src/render.ts), so fog blends in linear light.
THREE.ShaderChunk.opaque_fragment += `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
#endif`
THREE.ShaderChunk.fog_fragment = ''

// Rotate a fixed grid by atan(1/2): the nine bilinear taps project to nine distinct positions
// along either atlas axis. No screen-space noise, and the centre keeps thin contacts visible.
{
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment
  const pcf = chunk.indexOf('float getShadow( sampler2DShadow')
  const from = chunk.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', pcf)
  const end = ') * 0.2;', to = chunk.indexOf(end, from)
  if (pcf >= 0 && from > pcf && to > from && to < chunk.indexOf('return mix(', pcf)) {
    THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + `
      shadow = texture(shadowMap, shadowCoord.xyz);
      if (shadowRadius > 0.0) {
        vec2 stepUV = radius * 0.4472135955;
        #define SHADOW_TAP(x, y) texture(shadowMap, vec3(shadowCoord.xy + vec2(x, y) * stepUV, shadowCoord.z))
        shadow = shadow * .20
          + (SHADOW_TAP(2., 1.) + SHADOW_TAP(-2., -1.) + SHADOW_TAP(-1., 2.) + SHADOW_TAP(1., -2.)) * .12
          + (SHADOW_TAP(1., 3.) + SHADOW_TAP(-1., -3.) + SHADOW_TAP(3., -1.) + SHADOW_TAP(-3., 1.)) * .08;
        #undef SHADOW_TAP
      }` + chunk.slice(to + end.length)
  }
}

/** Street lamps the ground and the walls know about */
export const LAMPS = 24
export const LAMP_GLSL = /* glsl */ `
  uniform int uLampN; uniform vec4 uLamp[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}];
  /** Light from the street lamps that falls on a surface */
  vec3 lampLight(vec3 at, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${LAMPS}; i++) {
      if (i >= uLampN) break;
      vec3 d = uLamp[i].xyz - at; float r2 = dot(d, d);
      if (r2 < 900.) { float k = 1. - r2 * r2 / 810000.; sum += uLampCol[i] * uLamp[i].w * max(0., dot(n, d)) / (r2 * sqrt(r2)) * k * k; }
    }
    return sum;
  }`

/** Uniforms shared by every world material; the sky writes them once per frame. */
export const env = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uWetness: { value: 0 },
  uNight: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3) },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
  uHorizon: { value: new THREE.Color(0.75, 0.8, 0.85) },
  uZenith: { value: new THREE.Color(0.25, 0.45, 0.75) },
  uFog: { value: new THREE.Vector2(120, 640) },
  uNoise: { value: null as THREE.Texture | null },
  uLampN: { value: 0 },
  uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  uLampCol: { value: Array.from({ length: LAMPS }, () => new THREE.Color()) },
}

/** Tileable value noise with three octaves; mipmaps make fine detail fade out by itself with distance. */
function noiseTexture() {
  let seed = 8117
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const N = 256, d = new Uint8Array(N * N * 4)
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, () => random())
    return (x: number, y: number) => {
      const fx = (x / N) * cells, fy = (y / N) * cells, i = Math.floor(fx), j = Math.floor(fy)
      const s = (t: number) => t * t * (3 - 2 * t), u = s(fx - i), v = s(fy - j)
      const q = (a: number, b: number) => g[(a % cells) + (b % cells) * cells]
      return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
    }
  }
  const mk = () => [layer(8), layer(32), layer(128)]
  const ch = [mk(), mk(), mk()], fine = layer(128)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (x + y * N) * 4
    ch.forEach(([a, b, c], k) => { d[o + k] = 255 * (a(x, y) * 0.4 + b(x, y) * 0.32 + c(x, y) * 0.28) })
    d[o + 3] = 255 * (0.35 * random() + 0.65 * fine(x, y)) // speckle only, so tiling it never shows
  }
  const t = new THREE.DataTexture(d, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}
env.uNoise.value = noiseTexture()

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0]
function patch<M extends THREE.Material>(m: M, key: string, fn: (s: Shader) => void) {
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, env); fn(s) }
  m.customProgramCacheKey = () => key
  return m
}

/* ---------------------------------------------------------------- ground */

const chips = new THREE.DataTexture(aggregate(), 512, 512)
chips.wrapS = chips.wrapT = THREE.RepeatWrapping
chips.minFilter = THREE.LinearMipmapLinearFilter
chips.magFilter = THREE.LinearFilter
chips.generateMipmaps = true
chips.anisotropy = 8
chips.needsUpdate = true

/** A separate view reflected about the carriageway, independent of the lower canal surface. */
export const pavement = {
  uChips: { value: chips }, uMirror: { value: null as THREE.Texture | null },
  uStreetDepth: { value: null as THREE.DepthTexture | null },
  uMirrorM: { value: new THREE.Matrix4() }, uHasMirror: { value: 0 }, uRoadMirrorY: { value: 0 },
}

const GROUND_FRAG = /* glsl */ `
  vec2 wp = vGw.xz;
  vec4 fines = texture2D(uNoise, wp * .83) - .5;
  vec3 patches = texture2D(uNoise, wp * .11 + .3).rgb - .5;
  vec3 grade = texture2D(uNoise, wp * .017).rgb - .5;
  float grain = fines.a, mid = patches.g, broad = grade.b;
  float w = max(fwidth(wp.x), fwidth(wp.y));
  vec3 g = vColor.rgb * vColor.rgb;
  float gRough = .9, joint = 0.; vec2 gSlope = vec2(0.);
  int kind = int(floor(vKind + .5));
  bool blocks = kind == 2 || kind == 3 || kind == 6 || kind >= 28;
  if (kind >= 0) {
    vec2 p = vGuv;
    vec4 b = surfBump(p, kind);
    vec3 tone = surfTone(p, kind);
    bool loose = kind <= 1 || kind == 4 || kind == 5;
    if (loose) {
      // Materials without a pattern of their own: blend with a turned, larger copy so the tile never shows.
      vec2 r = mat2(.8, .6, -.6, .8) * p * .61 + 17.3;
      float m = smoothstep(-.12, .12, mid + broad * .6);
      tone = mix(tone, surfTone(r, kind), m);
      vec4 b2 = surfBump(r, kind);
      b = mix(b, vec4(b2.xy * mat2(.8, -.6, .6, .8), b2.zw), m);
    }
    g *= tone;
    gSlope = b.xy; gRough = uSurfA[kind].z + b.w * .1;
    if (blocks) {
      // Follow the actual bond in each paving photo, including local surfaces.
      // Relative tone approaches one as the joints fall below a pixel.
      float shade = dot(tone, vec3(.3, .59, .11));
      joint = 1. - smoothstep(.49, .95, shade - min(length(b.xy), .5) * .24);
    }
    if (kind <= 1) {
      // Oil, tar seams and polish in the wheel tracks
      float stain = smoothstep(.12, .3, texture2D(uNoise, wp * .023 + .7).r - .5 + grain * .1);
      float track = 1. - smoothstep(.1, .55, abs(abs(vGuv.y) - .85));
      g *= (1. + broad * .24 + mid * .1) * (1. - stain * .22) * (1. - track * .08);
      gRough -= stain * .22 + track * .07;
    } else if (kind == 4) {
      g *= 1. + mid * .4 + broad * .5;
      g = mix(g, g * vec3(1.25, 1.06, .62), clamp(broad * 1.7 + .2, 0., 1.) * .55);
    } else {
      g *= 1. + mid * .16 + broad * .2;
      g = mix(g, g * vec3(.72, .8, .62), smoothstep(.16, .34, mid + broad * .6) * .35); // damp, mossy patches
    }
  } else if (kind == -2) {
    // Road paint wears off where the stone sticks out
    vec4 b = surfBump(vGuv, 0);
    float wear = smoothstep(.02, .3, grain * .9 + mid * .5 + b.z * .35 - .1);
    g = mix(g, vec3(.1), wear * .55);
    gSlope = b.xy * .5; gRough = .62;
  } else {
    g *= 1. + grain * .22 + mid * .15 + broad * .15;
    gRough = .82;
  }
  // Mineral grains are locked to world metres even where two road strips overlap.
  // Mipmaps remove subpixel glints before they can crawl during a tracking shot.
  bool paved = kind == -2 || (kind >= 0 && kind <= 3) || kind == 6 || kind == 17 || kind >= 27;
  float pool = 0., damp = 0., slick = 0.;
  vec2 grit = vec2(0.);
  if (paved) {
    vec4 chip = texture2D(uChips, wp / .512);
    float coarse = kind <= 1 ? 1. : .45;
    grit = (chip.rg - .5) * coarse;
    g *= 1. + (chip.b - .5) * .83 * coarse;
    gRough += (.39 - chip.a) * .32 * coarse;
    if (uWetness > 0.) {
      // Warp the long depressions with the local grade. The same waterline
      // crosses road strips, paint and junctions regardless of their UVs.
      float wet = min(uWetness, 1.);
      vec2 drainage = mat2(.96, .28, -.28, .96) * wp + grade.rg * .8;
      vec3 dip = texture2D(uNoise, drainage * vec2(.036, .064) + .13).rgb - .5;
      float basin = mid * .52 + broad * .56 + dip.r * .94;
      // Concrete exposed beside the kerb collects silt and drains unevenly.
      float gutter = kind == 27 ? 1. : 0.;
      float channel = gutter * max(0., .235 + dip.b * .48 + patches.r * .22);

      // A second size of stone breaks up the half-metre repeat. Proud faces
      // interrupt the shallow edges but disappear under deeper, still water.
      mat2 turn = mat2(.8, .6, -.6, .8);
      vec4 stone = texture2D(uChips, turn * wp * .79 + dip.gb * .12);
      float relief = (stone.b - .53) * .14 + (chip.b - .53) * .09 - fines.r * .18 - grain * .1;
      float level = basin + channel - relief + wet * .47 - .585 - (blocks ? .14 : 0.);
      float fringe = .021 + min(w * .85, .1);
      float fill = smoothstep(.12, .55, wet);
      pool = fill * smoothstep(-fringe, fringe, level);
      slick = fill * smoothstep(-.19, .025, level);
      damp = max(pool, smoothstep(0., .87, wet) * smoothstep(-.5, .22, basin + wet * .52));

      // Wet binder darkens around the lighter aggregate. Keep the actual
      // paving bond porous, including on locally supplied block textures.
      float absorption = kind == 0 || kind == 1 || kind == 27 ? .67 : .46;
      if (blocks) absorption += .035 + patches.b * .28 + dip.g * .21;
      g *= (1. - damp * absorption) * (1. - pool * .15) * (1. - damp * joint * .58);
      g *= 1. - damp * gutter * vec3(.22, .31, .4);
      float exposed = coarse * damp * (1. - pool);
      vec3 mineral = mix(vec3(.86, .94, 1.), vec3(1.35, 1., .57), smoothstep(-.2, .2, fines.b + patches.r * .5));
      g *= 1. + exposed * ((stone.b - .53) * .9 + smoothstep(.57, .86, stone.b) * mineral * .7);
      grit += (stone.rg - .5) * turn * (.72 * exposed);

      float polish = dip.g * .32 + grain * .14 + (chip.a - .39) * .3 + (stone.a - .34) * .23;
      float filmRough = clamp((blocks ? .41 : .47) - polish - basin * .16 - slick * .09, blocks ? .3 : .21, .71);
      gRough = mix(gRough, mix(filmRough, .71, joint), damp);
      gRough = mix(gRough, .093 + .045 * (dip.b + .5), pool);
      gSlope *= (1. + damp * (.65 * joint - .23)) * (1. - pool * .97);
    }
  }
  diffuseColor.rgb = g;
`

function groundMaterial(low = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false })
  // Anything painted on top of water closes the hole again, so bridges are solid. What lies low shows only through its own hole.
  Object.assign(m, low ? { stencilWrite: true, stencilRef: 2, stencilFunc: THREE.EqualStencilFunc } : { stencilWrite: true, stencilRef: 0, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp })
  return patch(m, 'ground-wet-v6', (s) => {
    Object.assign(s.uniforms, surf, pavement)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind; attribute vec2 guv; flat varying float vKind; varying vec2 vGuv; varying vec3 vGw;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind; vGuv = guv; vGw = (modelMatrix * vec4(position, 1.)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${SURF_GLSL}\n${LAMP_GLSL}\nuniform sampler2D uNoise, uChips, uMirror, uStreetDepth; uniform mat4 uMirrorM; uniform float uWetness, uHasMirror, uRoadMirrorY; flat varying float vKind; varying vec2 vGuv; varying vec3 vGw;`)
      .replace('#include <color_fragment>', GROUND_FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gRough, .08, 1.);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(0., cameraPosition.y < 0. ? -1. : 1., 0., 0.)).xyz); vec3 nonPerturbedNormal = normal;')
      .replace('#include <normal_fragment_maps>', 'normal = surfBend(normal, -vViewPosition, vGuv, gSlope * clamp(1.4 - w * 9., 0., 1.)); normal = surfBend(normal, -vViewPosition, wp, grit * (.54 - .49 * pool));')
      .replace('#include <opaque_fragment>', `
        // Occlude the broad sky reflection in the pores between wet stones.
        // Direct specular stays intact so glints take their colour from the light.
        float occlusion = damp * (1. - pool) * mix(.35, .74, smoothstep(.18, .54, gRough + joint));
        outgoingLight -= reflectedLight.indirectSpecular * occlusion;
        if (damp > .001 && uHasMirror > .5 && cameraPosition.y > vGw.y) {
          vec4 proj = uMirrorM * vec4(vGw, 1.);
          vec3 V = normalize(cameraPosition - vGw);
          if (vGw.y > uRoadMirrorY + .005) {
            // Sidewalks and flush lanes sit above the carriageway. Start at
            // infinity, then intersect the reflected ray with the measured
            // depth of the street. The oblique near plane is parallel to
            // the pavement, so sampled depth varies with height as well as
            // distance. Solve in homogeneous space before dividing by w.
            vec4 ray = uMirrorM * vec4(-V.x, V.y, -V.z, 0.);
            vec2 farUV = ray.xy / max(ray.w, .001);
            float z = textureLod(uStreetDepth, farUV, 0.).r;
            float denom = ray.z - z * ray.w;
            float t = abs(denom) > .00001 ? (z * proj.w - proj.z) / denom : -1.;
            proj = z < .99999 && t > 0. ? proj + ray * min(t, 120.) : ray;
          }
          if (proj.w > .001) {
            vec2 bend = mix((gSlope + grit) * .023 + vec2(mid, grain) * .008, patches.rb * .002, pool);
            vec2 uv = proj.xy / proj.w + bend;
            // Leave room for the coarser of the two mip levels used by trilinear filtering.
            float lod = mix(1.7 + 3. * gRough - slick * .6, .16, pool);
            vec2 inset = .5 * exp2(ceil(lod)) / vec2(textureSize(uMirror, 0));
            vec2 edge = min(uv, 1. - uv) - inset;
            float coverage = smoothstep(0., .035, min(edge.x, edge.y));
            if (coverage > 0.) {
              vec3 reflection = textureLod(uMirror, uv, lod).rgb;
              // Replace the broad sky lobe with the reflected street under
              // the film, leaving the sun and lamp highlights intact.
              float grazing = pow(1. - clamp(V.y, 0., 1.), 5.);
              float fresnel = mix(.039, .91, grazing);
              float film = damp * (mix(.4, .11, smoothstep(.21, .52, gRough)) + slick * .22) * (1. - joint * .8);
              float amount = coverage * mix(film, .96, pool);
              vec3 skySpecular = reflectedLight.indirectSpecular * (1. - occlusion);
              outgoingLight += amount * (reflection * fresnel - skySpecular - totalDiffuse * fresnel);
            }
          }
        }
        #include <opaque_fragment>`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += lampLight(vGw, vec3(0., 1., 0.)) * BRDF_Lambert(material.diffuseColor);')
      // Walls on both sides hide part of the sky. The mirror camera sits below the water and sees the undersides of bridges.
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= cameraPosition.y < 0. ? .35 : .74;')
  })
}
export const ground = groundMaterial()
/** The same for carriageways, a step below the pavement: draw `lowMask` with the same shape at pavement height first. */
export const groundLow = groundMaterial(true)
export const lowMask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide })
Object.assign(lowMask, { stencilWrite: true, stencilRef: 2, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })

/** The ground is painted without depth; this invisible sheet writes it afterwards, for contact shadows and reflections. */
export const groundDepth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
Object.assign(groundDepth, { stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc })
export const lowDepth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide })
Object.assign(lowDepth, { stencilWrite: true, stencilRef: 2, stencilFunc: THREE.EqualStencilFunc })

/* ----------------------------------------------------------------- kerbs */

/** Kerb stones from src/world/kerbs.ts: joints, a tone of their own for each stone, dirt at the foot, painted ones where that is usual. */
export const kerb = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, shadowSide: THREE.DoubleSide }), 'kerb', (s) => {
  Object.assign(s.uniforms, surf)
  s.uniforms.uChips = pavement.uChips
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 kerb; varying vec2 vK; flat varying vec2 vKi; varying vec3 vGw; varying float vDeep;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK = kerb.xy; vKi = kerb.zw; vGw = (modelMatrix * vec4(position, 1.)).xyz; vDeep = -position.y;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${SURF_GLSL}\n${LAMP_GLSL}\nuniform sampler2D uNoise, uChips; uniform float uWetness; varying vec2 vK; flat varying vec2 vKi; varying vec3 vGw; varying float vDeep;`)
    .replace('#include <color_fragment>', `
      float paintKind = floor(vKi.y / 16. + .001), len = vKi.y - paintKind * 16.;
      // Course joints wander a few millimetres. Break up both the stone
      // division and the worn paint along that same boundary.
      vec4 fleck = texture2D(uNoise, vK * vec2(1.7, 2.8));
      float at = (vK.x + .013 * (fleck.r - .5) + .002 * (fleck.a - .5)) / len, id = floor(at);
      int kl = int(vKi.x + .5); vec2 kp = vec2(vK.x + id * 3.7, vK.y + id * 1.3);
      float w = max(fwidth(vK.x), 1e-4), own = fract(sin(id * 91.7) * 4375.5);
      vec3 g = vColor.rgb * mix(vec3(1.), surfTone(kp, kl), .8) * (.84 + .3 * own);
      vec4 chip = texture2D(uChips, vK / .48);
      float rough = .85, wear = fleck.g * .68 + texture2D(uNoise, vGw.xz * .31).g * .52;
      float edge = 1. - smoothstep(.005, .045, abs(vK.y - .115));
      float damage = wear + .14 * edge + .21 * (chip.b - .5) + .08 * own + .17 * (fleck.r - .5);
      float intact = 0.;
      if (paintKind > .5) {
        bool odd = mod(id, 2.) > .5;
        vec3 a = paintKind < 1.5 ? vec3(.62) : paintKind < 2.5 ? vec3(.62, .4, .04) : paintKind < 3.5 ? vec3(.62) : vec3(.62, .4, .04);
        vec3 b = paintKind < 2.5 ? vec3(.022) : paintKind < 3.5 ? vec3(.42, .03, .025) : a;
        float feather = .028 + .15 * smoothstep(.001, .012, w);
        intact = 1. - smoothstep(.79 - feather, .79 + feather, damage);
        g = mix(g, (odd ? a : b) * (.78 + .34 * own + .23 * (fleck.b - .5)), intact);
        rough = mix(rough, .58, intact);
      }
      g *= 1. + (.74 - .35 * intact) * (chip.b - .5);
      float joint = abs(fract(at + .5) - .5) * len - .004 * (fleck.a - .5);
      float groove = (1. - smoothstep(.002, .008 + w * .5, joint)) * min(1., .016 / w);
      g *= 1. - .76 * groove;
      // Splashes and dust gather where the stone meets the gutter; feet and tyres polish and darken the edge.
      g *= mix(1., .52, smoothstep(.045, .125, vDeep) * (.7 + .3 * wear)) * (.9 + .2 * wear);
      float damp = uWetness * (.45 + .55 * smoothstep(.02, .11, vDeep));
      float foot = smoothstep(.081, .119, vDeep + (fleck.g - .5) * .075);
      g *= mix(vec3(1.), vec3(.38, .44, .23), foot * (.52 + .42 * wear));
      vec4 stone = surfBump(kp, kl);
      rough = mix(rough, .21 + .15 * stone.w + .09 * (1. - intact), damp);
      diffuseColor.rgb = g * (1. - .38 * damp);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
    .replace('#include <normal_fragment_maps>', `
      vec2 edgeSlope = vec2(sign(.5 - fract(at)) * groove * .55, 0.);
      vec2 tooth = (chip.rg - .5) * (.62 - .33 * intact);
      normal = surfBend(normal, -vViewPosition, vK, stone.xy * .66 + edgeSlope + tooth);`)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += lampLight(vGw, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * BRDF_Lambert(material.diffuseColor);')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= .74;')
})

/* -------------------------------------------------- water below ground level */

/** Marks where the ground is cut open. Everything below y=0 draws only inside this mask. */
export const waterMask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide })
Object.assign(waterMask, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp })
/** Vertex-coloured railings, fences, hedges and garden walls */
export const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })
