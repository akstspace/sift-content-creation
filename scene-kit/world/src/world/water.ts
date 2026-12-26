import * as THREE from 'three'
import { fx } from '../effects/controls'
import { CAUSTICS } from '../effects/caustics'
import algaeUrl from '../textures/water/algae.webp?inline'
import foamUrl from '../textures/water/foam.webp?inline'
import { texture } from '../textures/load'
import { SURF_GLSL, layer, surf } from '../textures/surfaces'
import { setBoatPlace } from '../meshes/boats/skin'
import { env, pavement, ground, groundLow, lowDepth, groundDepth } from './materials'
import { STEP } from './kerbs'
import type { Wet } from './types'
import { SWELL, swellUniforms } from './swell'

/** Height of the water surface. */
export const LEVEL = -1.25

/* ------------------------------------------------------------ travelling waves */

// Real waves of different length travel at different speeds, which no sliding picture can imitate. So a small texture is
// drawn anew every frame as a sum of waves that each obey the speed of water waves: A holds 0.4 to 6 m, B 7 to 55 cm.
const SIZE = 256, COUNT = 44, TILE_A = 12, TILE_B = 2.3, WIND = 0.5
let seed = 7
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const tau = Math.PI * 2

/** Waves that fit a tile a whole number of times. Vector is cycles per tile in x and z, slope, phase. */
function band(tile: number, long: number, short: number) {
  return Array.from({ length: COUNT }, (_, i) => {
    const len = long * (short / long) ** ((i + rnd()) / COUNT)
    // Mostly with the wind, some thrown back by the walls.
    const a = rnd() < 0.3 ? rnd() * tau : WIND + (rnd() + rnd() + rnd() - 1.5) * 1.5
    let x = Math.round((Math.cos(a) * tile) / len), y = Math.round((Math.sin(a) * tile) / len)
    if (!x && !y) x = 1
    const k = (Math.hypot(x, y) * tau) / tile
    return { v: new THREE.Vector4(x, y, Math.sqrt(2 / COUNT), 0), start: rnd() * tau, speed: Math.sqrt(9.81 * k + 7.3e-5 * k ** 3) }
  })
}
const bands = [band(TILE_A, 6, 0.38), band(TILE_B, 0.55, 0.07)]
const sea = new THREE.WebGLRenderTarget(SIZE, SIZE, {
  count: 2, type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
  minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8,
})
const painter = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  uniforms: { uA: { value: bands[0].map((w) => w.v) }, uB: { value: bands[1].map((w) => w.v) } },
  vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  // xy = slope, w = slope squared: compared with the square of the filtered slope it tells how much fine detail a mipmap lost.
  // z = height in A, unused in B.
  fragmentShader: /* glsl */ `
    uniform vec4 uA[${COUNT}], uB[${COUNT}]; in vec2 vUv;
    layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
    void main() {
      vec2 s = vec2(0.), t = vec2(0.); float h = 0.;
      for (int i = 0; i < ${COUNT}; i++) {
        vec4 w = uA[i]; float n = length(w.xy), p = dot(w.xy, vUv) * ${tau} + w.w;
        s += w.xy / n * w.z * cos(p); h += w.z * ${TILE_A}. / (${tau} * n) * sin(p);
        w = uB[i]; n = length(w.xy); p = dot(w.xy, vUv) * ${tau} + w.w;
        t += w.xy / n * w.z * cos(p);
      }
      a = vec4(s, h, dot(s, s));
      b = vec4(t, 0., dot(t, t));
    }`,
}))
painter.frustumCulled = false
const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

// The two 44-wave bands depend only on phase. Direction and amplitude are
// applied by the receiver. Reuse both mip chains on held or paused water.
const phases = new WeakMap<THREE.WebGLRenderer,number>()
export function stir(gl: THREE.WebGLRenderer) {
  const time = swellUniforms.uWaveTime.value
  if (time === phases.get(gl)) return
  if (!phases.has(gl)) gl.domElement.addEventListener('webglcontextrestored', () => phases.set(gl,NaN))
  for (const b of bands) for (const w of b) w.v.w = (w.start - w.speed * time) % tau
  const was = gl.getRenderTarget()
  gl.setRenderTarget(sea)
  try { gl.render(painter, eye); phases.set(gl,time) } finally { gl.setRenderTarget(was) }
}

/* -------------------------------------------------------------- rings and wakes */

const RINGS = 16, WAKES = 12, LIFE = 7
const rings = Array.from({ length: RINGS }, () => new THREE.Vector4())
const wakes = Array.from({ length: WAKES }, () => new THREE.Vector4())
const bulk = new Float32Array(WAKES)
let ring = 0

/** Small disturbances of the surface, in world metres. */
export const ripples = {
  /** A ring that runs outwards: a dropped leaf 0.2, a duck landing 1, an oar 2. */
  disturb(x: number, z: number, strength: number) { ring = (ring + 1) % RINGS; rings[ring].set(x, z, 0, strength) },
  /** The V behind something that swims. `slot` 0 to 7 belongs to the birds, 8 to 11 is free for boats; velocity in m/s, `size` 0.3 for a duck, 2 for a boat, 0 to stop. */
  wake(slot: number, x: number, z: number, vx: number, vz: number, size: number) { wakes[slot].set(x, z, vx, vz); bulk[slot] = size },
  /** Let the rings grow. Call once per frame. */
  step(dt: number) { for (const r of rings) if (r.w > 0 && (r.z += dt) > LIFE) r.w = 0 },
}

/* --------------------------------------------------------------- shared shading */

const own = {
  ...swellUniforms,
  uCaustics: fx.uCaustics,
  uWaveA: { value: sea.textures[0] }, uWaveB: { value: sea.textures[1] },
  uFoam: { value: texture(foamUrl, { srgb: false, repeat: true }) },
  uAlgae: { value: texture(algaeUrl, { repeat: true }) },
  /** Current in m/s. */
  uFlow: { value: new THREE.Vector2(0.04, 0.02) },
  /** 0 a sheltered pond, 0.25 a canal, 0.45 a river, 1 a harbour in the wind. */
  uRough: { value: 0.25 },
  /** 0 dry, 1 pouring. */
  uRain: { value: 0 },
  /** Colour of the light that comes back out of the depth, as a fraction of what falls in. */
  uMurk: { value: new THREE.Color(0.028, 0.033, 0.018) },
  /** Fallen leaves along the walls, 0..1 */
  uLitter: { value: 1 },
  /** 1 hides the bottom after half a metre, 0.3 is a clear sea */
  uCloud: { value: 1 },
  uRings: { value: rings }, uWakes: { value: wakes }, uBulk: { value: bulk },
  uMirror: { value: null as THREE.Texture | null }, uMirrorZ: { value: null as THREE.Texture | null },
  uMirrorM: { value: new THREE.Matrix4() }, uHasMirror: { value: 0 },
  /** Mirror pixels per unit of tangent. */
  uMirrorPx: { value: 500 },
}
/** Set these to suit the water near the viewer: `flow`, `rough`, `rain`, `murk`. */
export const waterLook = { flow: own.uFlow.value, rough: own.uRough, rain: own.uRain, murk: own.uMurk.value, litter: own.uLitter, cloud: own.uCloud }

/** Canals lie still, rivers run, harbours are choppy. `murk` is what the water itself looks like; silt and algae differ from place to place. */
interface Kind { rough: number; flow: [number, number]; murk: [number, number, number]; cloud?: number }
const KINDS: Record<Wet, Kind> = {
  canal: { rough: 0.22, flow: [0.04, 0.01], murk: [0.03, 0.036, 0.018] }, river: { rough: 0.48, flow: [0.55, 0.06], murk: [0.05, 0.05, 0.027] },
  pond: { rough: 0.05, flow: [0, 0], murk: [0.024, 0.034, 0.014] }, harbour: { rough: 0.95, flow: [0.05, 0.05], murk: [0.012, 0.034, 0.034], cloud: 0.7 },
}
const LOCAL: Record<string, Partial<Record<Wet, Partial<Kind>>>> = {
  // Venice lies in a lagoon: pale jade water, open to the tide. The rivers of the south carry clay.
  it: { canal: { murk: [0.03, 0.058, 0.044] }, harbour: { murk: [0.01, 0.05, 0.062], cloud: 0.45 }, river: { murk: [0.045, 0.056, 0.03] } }, fr: { river: { murk: [0.038, 0.048, 0.024] }, harbour: { murk: [0.011, 0.045, 0.058], cloud: 0.5 } },
  gb: { river: { murk: [0.062, 0.054, 0.032] } }, gr: { harbour: { murk: [0.008, 0.05, 0.075], cloud: 0.35 } }, es: { harbour: { murk: [0.009, 0.047, 0.068], cloud: 0.4 } }, tr: { harbour: { murk: [0.01, 0.04, 0.056], cloud: 0.55 } },
  in: { river: { murk: [0.085, 0.07, 0.038] }, canal: { murk: [0.05, 0.05, 0.022] }, pond: { murk: [0.032, 0.05, 0.014] } }, th: { river: { murk: [0.09, 0.07, 0.036] }, canal: { murk: [0.054, 0.05, 0.024] }, harbour: { murk: [0.018, 0.075, 0.08], cloud: 0.35 } },
  cn: { river: { murk: [0.085, 0.073, 0.042] } }, ae: { canal: { murk: [0.014, 0.062, 0.066], cloud: 0.5 }, harbour: { murk: [0.016, 0.08, 0.088], cloud: 0.3 }, pond: { murk: [0.018, 0.062, 0.058] } }, mx: { harbour: { murk: [0.016, 0.075, 0.085], cloud: 0.35 }, canal: { murk: [0.034, 0.044, 0.016] } },
  br: { river: { murk: [0.075, 0.058, 0.03] }, harbour: { murk: [0.012, 0.05, 0.054], cloud: 0.5 } }, jp: { harbour: { murk: [0.01, 0.036, 0.04] } }, us: { river: { murk: [0.044, 0.044, 0.026] } },
}
let here = '', leafy = 1
/** Country code, two letters, and latitude: decides the colour of the water and whether leaves fall on it. */
export function setWaterPlace(code: string, lat: number) { here = code.toLowerCase(); setBoatPlace(code); leafy = Math.abs(lat) < 30 ? 0.25 : 1 }
/** Moves the look a share `k` (0..1) of the way towards water of this kind. Call every frame, so that a canal turns into a harbour gradually. */
export function settle(kind: Wet, k: number) {
  const w = { ...KINDS[kind], ...LOCAL[here]?.[kind] }, ease = (a: number, b: number) => a + (b - a) * k, L = waterLook
  L.rough.value = ease(L.rough.value, w.rough); L.cloud.value = ease(L.cloud.value, w.cloud ?? 1); L.litter.value = ease(L.litter.value, kind === 'harbour' ? leafy * 0.3 : leafy)
  L.flow.set(ease(L.flow.x, w.flow[0]), ease(L.flow.y, w.flow[1])); L.murk.setRGB(ease(L.murk.r, w.murk[0]), ease(L.murk.g, w.murk[1]), ease(L.murk.b, w.murk[2]))
}

const WAVES = /* glsl */ `
  ${SWELL}
  uniform float uWaveTime, uWaveStrength; uniform vec2 uWaveTurn;
  // Four stretchers by ten courses: roughly 22 x 7 cm including joints.
  const vec2 brickScale = vec2(1.2, 1.45);
  uniform sampler2D uWaveA, uWaveB, uNoise; uniform float uTime, uRough; uniform vec2 uFlow;
  vec2 turn(vec2 v, vec2 r) { return vec2(v.x * r.x - v.y * r.y, v.x * r.y + v.y * r.x); }
  /** Strength of the long waves and of the ripples, which come and go in patches as gusts brush the water. */
  vec2 windy(vec2 p) {
    vec2 q = turn(p, uWaveTurn * vec2(1.,-1.)) - vec2(${Math.cos(WIND).toFixed(3)}, ${Math.sin(WIND).toFixed(3)}) * uWaveTime * .8;
    q = turn(q, vec2(${Math.cos(WIND).toFixed(3)}, ${(-Math.sin(WIND)).toFixed(3)}));
    float n = texture2D(uNoise, q * vec2(.0071, .0127)).r * .62 + texture2D(uNoise, q.yx * vec2(.041, .023) + .3).g * .38;
    float g = smoothstep(.36, .64, n);
    // Exposed ripples break the reflection into short bands even between gusts.
    return uWaveStrength * vec2(mix(.009, .07, uRough) * mix(mix(.42, .8, uRough), 1.12, g), mix(.005, .081, uRough) * mix(.35, 1.48, g * g));
  }
  /** xy slope, z height, w the part of the slope's variance that is too fine to show at this distance. */
  vec4 waves(vec2 p, vec2 amp, float bias) {
    p = turn(p, uWaveTurn * vec2(1., -1.));
    const vec2 r = vec2(.7648, .6442), l = vec2(.2675, -.9636), f = vec2(1., -1.);
    vec4 a = texture2D(uWaveA, p / ${TILE_A}., bias), c = texture2D(uWaveA, turn(p, r) / 8.7 + .37, bias);
    vec4 b = texture2D(uWaveB, p / ${TILE_B}, bias), d = texture2D(uWaveB, turn(p, l) / 3.13 + .61, bias);
    vec4 lost = max(vec4(a.w, c.w, b.w, d.w) - vec4(dot(a.xy, a.xy), dot(c.xy, c.xy), dot(b.xy, b.xy), dot(d.xy, d.xy)), 0.);
    return vec4(turn((a.xy + turn(c.xy, r * f)) * amp.x * .7 + (b.xy + turn(d.xy, l * f)) * amp.y * .7, uWaveTurn),
      (a.z + c.z * .72) * amp.x * .7, dot(lost, vec4(amp.xx * amp.xx, amp.yy * amp.yy)) * .5);
  }`

const FOCUS = /* glsl */ `
  ${CAUSTICS}
  uniform float uCaustics, uCloud;
  float daylightFocus() {
    return uCaustics * min(1.,uWaveStrength) * (1. - uNight) * smoothstep(.03, .38, uSunDir.y);
  }
  float submergedFocus(vec2 surface, vec3 viewRay, float depth) {
    if (daylightFocus() <= 0.) return 0.;
    // Trace the view to the receiver, then trace sunlight back to its entry point.
    vec3 ray = refract(-uSunDir, vec3(0., 1., 0.), .75);
    float path = depth / max(-ray.y, .65);
    vec2 bed = surface + viewRay.xz * depth / max(-viewRay.y, .55);
    return daylightFocus() * causticLight(bed - ray.xz * path, uWaveTime, path) * exp(-1.65 * uCloud * path);
  }`

/** What falls on the water: sun through the shadow map, and the sky. */
const LIGHT = /* glsl */ `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform float uNight; uniform vec3 uSunDir, uSunCol, uHorizon, uZenith; uniform vec2 uFog;
  varying vec3 vW;
  vec3 sunlight() {
    #if NUM_SUN_LIGHTS > 0
      return sunLights[0].color * getShadowMask();
    #else
      return uSunCol * 4. * (1. - uNight * .9);
    #endif
  }
  vec3 skylight() { return mix(uHorizon, uZenith, .4); }`

const VERTEX = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  ${SWELL}
  varying vec3 vW; varying vec2 vUv;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.);
    float reach = 1. - smoothstep(20., 60., length(worldPosition.xz - cameraPosition.xz));
    if (reach > 0.) worldPosition.y += reach * swellAt(worldPosition.xz).z;
    vec4 mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
    vW = worldPosition.xyz;
    #ifdef HAS_LAP
      vUv = uv;
    #endif
    gl_Position = projectionMatrix * mvPosition;
    #include <shadowmap_vertex>
  }`

const inHole = { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.EqualStencilFunc }
const uniforms = () => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...env, ...surf, ...own })

/* ------------------------------------------------------------------- the surface */

export const water = new THREE.ShaderMaterial({
  uniforms: uniforms(), lights: true, side: THREE.DoubleSide, vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
    ${LIGHT} ${WAVES} ${FOCUS}
    uniform sampler2D uFoam, uMirror, uMirrorZ; uniform mat4 uMirrorM; uniform float uHasMirror, uMirrorPx, uRain;
    uniform vec3 uMurk; uniform vec4 uRings[${RINGS}], uWakes[${WAKES}]; uniform float uBulk[${WAKES}];

    /** Slopes of rings, wakes and rain. */
    vec2 stirred(vec2 p, float px) {
      vec2 s = vec2(0.);
      for (int i = 0; i < ${RINGS}; i++) {
        vec4 r = uRings[i];
        if (r.w <= 0.) continue;
        vec2 d = p - r.xy; float l = length(d) + 1e-4, x = l - .42 * r.z, w = .07 + .09 * r.z;
        float wavelength = .1 + .05 * r.z;
        s += d / l * r.w * .5 * exp(-x * x / (w * w) - r.z * .55) / (1. + r.z * 1.5) * cos(x * ${tau.toFixed(3)} / wavelength) * (1. - smoothstep(.2, .55, px / wavelength));
      }
      for (int i = 0; i < ${WAKES}; i++) {
        vec4 w = uWakes[i]; float size = uBulk[i], v = length(w.zw);
        if (size <= 0. || v < .03) continue;
        vec2 d = p - w.xy, f = w.zw / v; float a = -dot(d, f), c = d.x * -f.y + d.y * f.x, m = abs(c);
        float reach = .9 + size * 4.5;
        if (a < -size || a > reach * 4.) continue;
        // Every wake opens at the same angle; only the length of its waves depends on the speed.
        float n = texture2D(uNoise, p * .23).r, k = min(8. / (v * v), 60. / (.9 + size)), arm = (m - .354 * a - size * .3) / (.03 + size * .16 + .035 * a);
        float fade = smoothstep(-size * .6, size * .8, a) * exp(-a / reach) * (1. - smoothstep(.3, 1.1, px * k * .4)) * (.35 + n);
        vec2 q = vec2(-.816, sign(c) * .577) * (cos(1.5 * k * (a * .816 + m * .577) + n * 9.) * .22 - .12 * arm) * exp(-arm * arm);
        q.x -= cos(k * a) * .06 * (1. - smoothstep(.2 * a, .36 * a + size * .5, m));
        s += (f * q.x + vec2(-f.y, f.x) * q.y) * fade * min(1., .35 + size);
      }
      if (uRain > .001) for (int k = 0; k < 2; k++) {
        vec2 c = p * (k == 0 ? 4.5 : 3.1) + float(k) * 7.7, id = floor(c);
        float n = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5), t = uTime * (.9 + n * .4) + n * 9.;
        vec3 h = fract(sin(vec3(dot(id, vec2(12.9, 78.2)), dot(id, vec2(39.3, 11.1)), dot(id, vec2(73.1, 52.7))) + floor(t)) * 43758.5);
        vec2 d = fract(c) - .5 - (h.xy - .5) * .4; float l = length(d) + 1e-3, x = l - fract(t) * .42;
        s += d / l * step(h.z, uRain) * .8 * (1. - fract(t)) * exp(-x * x * 500.) * cos(x * 90.) * (1. - smoothstep(.01, .045, px));
      }
      return s;
    }

    /** Sky, and a dark row of houses and trees some way off, for when there is no mirror to look in. */
    vec3 around(vec3 R) {
      float h = max(R.y, 0.), s = max(dot(R, uSunDir), 0.);
      vec3 c = mix(uHorizon, uZenith, 1. - pow(1. - h, 3.2)) + uSunCol * (pow(s, 5.) * .1 * (1. - h) + pow(s, 24.) * .16) * (1. - uNight * .8);
      const float D = 42.;
      vec2 q = cameraPosition.xz + normalize(R.xz + 1e-5) * D; float up = h / max(length(R.xz), .04) * D - 1.2; // seen from the viewer, so that streaks run towards the viewer
      // Soft shapes: with nothing real to show, anything sharp would look like a mistake.
      vec4 n = texture2D(uNoise, q * .0061), n2 = texture2D(uNoise, q * .037 + .5);
      float roof = 1. + 13. * smoothstep(.3, .66, n.r * .7 + n2.g * .3);
      vec3 wall = mix(vec3(.1, .085, .066), vec3(.25, .22, .18), smoothstep(.35, .65, n2.r)) * (skylight() * .6 + uSunCol * .3 * (1. - uNight));
      wall = mix(wall, vec3(.03, .042, .016) * skylight() * 1.6, smoothstep(.5, .58, n.b)); // trees
      float bay = atan(R.z, R.x) * 31., lamp = fract(sin(floor(bay) * 41.3) * 9731.3);
      wall += vec3(1., .57, .24) * step(.66, lamp) * smoothstep(.5, .2, abs(fract(bay) - .5)) * smoothstep(.35, .6, texture2D(uNoise, vec2(lamp * 7., up * .045)).g) * uNight * 1.3;
      return mix(c, wall, smoothstep(roof + 2.5, roof - 2.5, up) * .85);
    }

    /** Look up the mirror picture along the direction the wave throws the view. */
    vec3 mirrored(vec3 P, vec3 V, vec2 s, float var, float dist) {
      vec4 at = uMirrorM * vec4(P, 1.), to = uMirrorM * vec4(-V.x, V.y, -V.z, 0.);
      // How far away is the thing being reflected? Close to a wall waves hardly shift its image, far away they do a lot.
      float z = texture2D(uMirrorZ, at.xy / at.w).r;
      float t = clamp((at.z - z * at.w) / (z * to.w - to.z), .05, 70.);
      if (z > .99999) t = 70.;
      float sig = sqrt(var); vec2 f = V.xz / (length(V.xz) + 1e-4);
      // At grazing incidence a crosswise slope only deflects the ray by V.y
      // times as much as a lengthwise one. Keep the mip narrow across the
      // streak and integrate its length separately, with overlapping taps.
      float spread = uMirrorPx * sig * t / (dist + t);
      float width = spread * mix(.68, 1.65, clamp(V.y, 0., 1.));
      float lod = .5 * log2(1. + width * width);
      vec3 sum = vec3(0.); float all = 0.;
      // Several looks along the line of sight: this is what draws lights and house fronts out into long streaks.
      for (int i = 0; i < 7; i++) {
        float k = float(i - 3) * .48, w = exp(-k * k);
        vec2 e = s + f * (k * sig);
        vec3 R = reflect(-V, normalize(vec3(-e.x, 1., -e.y)));
        R.y = max(abs(R.y), .012);
        vec4 m = uMirrorM * vec4(P + R * t, 1.); vec2 uv = m.xy / max(m.w, .01);
        vec2 edge = min(uv, 1. - uv);
        float in1 = smoothstep(-.01, .03, min(edge.x, edge.y));
        vec3 c = textureLod(uMirror, clamp(uv, .002, .998), lod).rgb;
        if (in1 < 1.) c = mix(mix(uHorizon, uZenith, 1. - pow(1. - R.y, 3.2)), c, in1);
        sum += c * w; all += w;
      }
      // Filter in linear HDR first. Limit exceptional peaks together to preserve the hue of lamps.
      vec3 radiance = sum / all;
      return radiance * (24. / max(24., max(radiance.r, max(radiance.g, radiance.b))));
    }

    void main() {
      vec3 to = cameraPosition - vW; float dist = length(to); vec3 V = to / dist;
      vec2 p = vW.xz - uFlow * uWaveTime; float px = max(length(dFdx(p)), length(dFdy(p)));
      vec2 amp = windy(p);
      vec4 w = waves(p, amp, .4); // a touch blurred: reflections multiply every bit of noise
      vec3 swell = swellAt(vW.xz);
      vec2 s = w.xy + stirred(vW.xz, px) + swell.xy * (1. - smoothstep(.35, 1.6, px));
      float var = w.w + .000012 + uRain * .0025;
      vec3 N = normalize(vec3(-s.x, 1., -s.y));

      // Rough water far away reflects less than a flat mirror would, because the wave fronts face the viewer.
      float sig = sqrt(var), facing = max(dot(N, V), .015);
      float fres = .02 + .98 * pow(1. - facing, 5. * exp(-2.69 * sig)) / (1. + 22.7 * pow(sig, 1.5));

      vec3 sun = sunlight(), sky = skylight();
      vec3 seen;
      if (uHasMirror > .5) seen = mirrored(vW, V, s, var, dist);
      else { vec3 R = reflect(-V, N); R.y = abs(R.y); seen = around(R); }

      // Light that went in, was scattered by silt and algae and came back out. Cloudier in some places than in others.
      float silt = texture2D(uNoise, p * .013 + .2).b + .5 * texture2D(uNoise, (p - V.xz / max(V.y, .3) * .4) * .061).r - .75;
      vec3 murk = uMurk * (1. + silt * vec3(1.1, .8, .5));
      // Sunlight is bundled by the waves on its way down, which shows as faint moving light inside cloudy water.
      float beam = submergedFocus(vW.xz, refract(-V, N, .75), .55 / (.55 + uCloud));
      vec3 body = murk * (sky + sun * uSunDir.y * .32 * (1. + .48 * beam));
      // Thin crests let the sun shine through.
      body += murk * sun * .5 * clamp(dot(s, normalize(uSunDir.xz + 1e-4)) * 3.5, 0., .6);

      // Things that float along: bubbles, seeds and dust, drawn into broken lines by wind and current.
      vec2 q = turn(p, vec2(.86, -.51)) + (texture2D(uNoise, p * .05).rg - .5) * 2.2;
      float line = texture2D(uNoise, q * vec2(.012, .085)).g * .65 + texture2D(uNoise, q * vec2(.05, .23) + .5).r * .35;
      float much = smoothstep(.55, .72, line) * smoothstep(.1, 1.2, uRough + length(uFlow));
      vec2 fp = p + s * .1;
      float f1 = texture2D(uFoam, fp / 1.72).r, f2 = texture2D(uFoam, turn(fp, vec2(.6, .8)) / .74 + .3).r;
      float foam = (f1 * .8 + f2 * .5) * much * smoothstep(1. - much, 1.35 - much, texture2D(uNoise, fp * .19 + .4).b + f1 * .3) * .7;
      vec2 cell = floor(p * 14.), at = fract(p * 14.) - .5; float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
      vec2 off = vec2(fract(h * 91.7), fract(h * 517.3)) - .5; float size = .06 + .2 * pow(fract(h * 33.3), 3.);
      float bit = step(1. - .004 - .07 * smoothstep(.53, .7, line), h) * smoothstep(size, size * .4, length((at - off * .5) * vec2(1., 1. + 2. * fract(h * 77.))))
        * smoothstep(.06, .012, px);
      vec3 lit = sky + sun * uSunDir.y * .32;
      vec3 dust = mix(vec3(.2, .17, .09), vec3(.36, .36, .3), step(.7, fract(h * 211.))) * lit;

      vec3 c = mix(body, seen, fres);
      c = mix(c, vec3(.55, .55, .49) * lit, min(foam, .85));
      c = mix(c, dust, bit * .7);

      // Sun glitter: how many of the tiny facets in this pixel throw the sun at the viewer? Finer slopes than the picture
      // resolves are used on purpose, that is the twinkle.
      vec3 H = normalize(V + uSunDir); vec2 want = -H.xz / H.y;
      vec4 fine = waves(p, amp * 1.15, -1.6);
      float v2 = fine.w * .8 + .0007; vec2 miss = want - fine.xy - (s - w.xy);
      float glint = exp(-dot(miss, miss) / v2) / (3.1416 * v2) / (4. * pow(H.y, 4.) * max(V.y, .06));
      float shine = .02 + .98 * pow(1. - max(dot(V, H), 0.), 5.);
      c += sun * min(glint * shine, 7.) * (1. - foam);

      c = mix(c, uHorizon, smoothstep(uFog.x, uFog.y, dist));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
Object.assign(water, inHole)

/* ------------------------------------------------------ where water meets the wall */

/**
 * Ribbon along the shore: foam that is pushed about, the wall or mud showing through shallow water, a dark contact line.
 * uv.x is metres along the shore; uv.y runs 0..1 from a wall outwards, or 2..3 from a natural bank.
 */
export const lap = new THREE.ShaderMaterial({
  uniforms: uniforms(), lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERTEX, defines: { HAS_LAP: '' },
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  fragmentShader: /* glsl */ `
    ${LIGHT} ${WAVES} ${FOCUS} ${SURF_GLSL}
    uniform sampler2D uFoam; uniform vec3 uMurk; uniform float uLitter; varying vec2 vUv;
    void main() {
      vec3 to = cameraPosition - vW; float dist = length(to); vec3 V = to / dist;
      vec2 p = vW.xz - uFlow * uWaveTime; vec2 amp = windy(p); vec4 w = waves(p, amp, .4);
      w.xyz += swellAt(vW.xz);
      bool bank = vUv.y > 1.5; float v = bank ? vUv.y - 2. : vUv.y, wide = bank ? 1.6 : .95, d = v * wide;
      // The water climbs the wall and falls back.
      float push = clamp(w.z * 2.7, -.14, .14);
      vec3 directSun = sunlight() * uSunDir.y * .32;
      vec3 lit = skylight() + directSun;
      float fres = .02 + .98 * pow(1. - max(dot(normalize(vec3(-w.x, 1., -w.y)), V), .02), 5.);

      // Bottom: bricks going down into the murk, or mud and pebbles.
      vec2 bent = bank ? vec2(vUv.x, -d) : vec2(vUv.x + 1., ${LEVEL} - d * 3.);
      bent += w.xy * min(.7, d * 6.);
      vec3 bed = bank ? surfColor(bent, ${layer('earth')}) * vec3(.2, .19, .135) : surfColor(bent * brickScale, ${layer('quay')}) * vec3(.4, .5, .3);
      float clear = exp(-d * (bank ? 2.1 : 9.) * uCloud) * (1. - smoothstep(.75, 1., v));
      vec3 into = refract(-V, normalize(vec3(-w.x, 1., -w.y)), .75);
      float net = submergedFocus(vW.xz, into, max(d, 0.) * (bank ? 1. : 3.));
      vec4 o = vec4(mix(uMurk, bed, .8) * (lit + directSun * net), clear * (1. - fres) * .85);

      // Foam gathers against the shore in some places and not in others, stretched along it.
      float here = texture2D(uNoise, vec2(vUv.x * .021, .31)).r * .7 + texture2D(uNoise, vec2(vUv.x * .13 - uWaveTime * .004, .77)).g * .3;
      float reach = (.05 + .3 * smoothstep(.45, .7, here) * (.35 + uRough)) * wide * 1.6 + push * .5;
      reach = max(reach, .01);
      float much = (1. - smoothstep(reach * .1, reach, d)) * (.35 + .55 * smoothstep(.42, .68, here));
      vec2 fuv = vec2(vUv.x * .42 - uWaveTime * uFlow.x * .1, d * .58 + push * .35) + w.xy * .25;
      float f = texture2D(uFoam, fuv).r * .75 + texture2D(uFoam, fuv * 2.3 + .4).r * .45;
      float foam = smoothstep(1. - much, 1.3 - much * .8, f + .2) * mix(.18, .8, uRough) * (1. - smoothstep(.6, 1., v));
      o = mix(o, vec4(vec3(.48, .48, .42) * lit, 1.), foam);
      float line = (1. - smoothstep(0., .06 + push * .2, d)) * (bank ? .35 : .85);
      o.rgb = mix(o.rgb, uMurk * lit * .3, line * (1. - foam)); o.a = max(o.a, line);

      // What the wind has blown together here: leaves, twigs and seeds, thickest right at the wall.
      float px = fwidth(vUv.x); vec2 at = vec2(vUv.x - uWaveTime * uFlow.x * .02, d + push * .3) * 9.5, id = floor(at), c = fract(at) - .5;
      vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9)))) * 43758.5453);
      float many = uLitter * smoothstep(.44, .66, here) * smoothstep(wide * (.25 + .5 * here), 0., d), ca = cos(h.x * 6.28), sa = sin(h.x * 6.28);
      vec2 l = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca) / (.2 + .24 * h.y); l.y *= 1.5 + h.z;
      float leaf = step(h.z, many) * smoothstep(1., 1. - clamp(px * 40., .08, .9), length(l)) * smoothstep(.06, .02, px);
      vec3 dye = mix(mix(vec3(.2, .13, .035), vec3(.085, .045, .02), step(.4, h.y)), vec3(.06, .075, .02), step(.82, fract(h.y * 7.7)));
      o = mix(o, vec4(dye * lit * (.75 + .5 * smoothstep(.12, .0, abs(l.y))), 1.), leaf);

      o.a *= smoothstep(90., 45., dist);
      if (o.a < .004) discard;
      gl_FragColor = vec4(mix(o.rgb, uHorizon, smoothstep(uFog.x, uFog.y, dist)), o.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
Object.assign(lap, inHole)

/* --------------------------------------------------------------------- the walls */

/**
 * Quay walls. Takes the same attributes as `solid` in src/meshes/kit.ts, with one addition: surf.w of 1 or more is not a
 * glow but the distance along the wall in metres, so that bricks run on around bends.
 * It has no stencil test, or the coping could never rise above the ground: draw it after `groundDepth`, which hides the rest.
 */
export const quay = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })
quay.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, env, surf, own)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 surf; varying vec4 vSurf; varying vec3 vOp, vOn, vWp;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vSurf = surf; vOp = position; vOn = normal; vWp = (modelMatrix * vec4(position, 1.)).xyz;`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${SURF_GLSL} ${WAVES}
      uniform sampler2D uAlgae; uniform vec3 uSunDir; uniform float uNight, uWetness; varying vec4 vSurf; varying vec3 vOp, vOn, vWp;
      ${FOCUS}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 qa = abs(vOn); int ql = int(vSurf.x + .5); bool stone = ql == ${layer('quay')} || ql == ${layer('limestone')} || ql == ${layer('concrete')}, mud = ql == ${layer('earth')}, plant = vSurf.w > .4 && vSurf.w < .6;
      vec2 qp = qa.y > .75 || (qa.y > .3 && !stone && !mud) ? vOp.xz : vSurf.w >= 1. ? vec2(vSurf.w, vOp.y) : qa.x > qa.z ? vOp.zy : vOp.xy;
      if (mud) qp = vOp.xz;
      bool brick = ql == ${layer('quay')};
      if (brick) qp *= brickScale;
      if (ql == ${layer('wood')} && qa.y < .7) qp = qp.yx; // the grain of a post runs up
      vec4 qb = vec4(.5); float qRough = vSurf.y;
      if (vSurf.x > -.5) { diffuseColor.rgb *= surfTone(qp, ql); qb = surfBump(qp, ql); qRough += qb.w * .15; }
      float qu = vSurf.w >= 1. ? vSurf.w : dot(vWp.xz, qa.x > qa.z ? vec2(.17, 1.) : vec2(1., .17));
      vec2 wavePos = vWp.xz - uFlow * uWaveTime;
      float heightAboveWater = vWp.y - (${LEVEL});
      float hi = heightAboveWater - waves(wavePos, windy(wavePos), .4).z - swellAt(vWp.xz).z;
      float n1 = texture2D(uNoise, vec2(qu * .037, vWp.y * .05)).r, n2 = texture2D(uNoise, vec2(qu * .31, vWp.y * .22 + .4)).g, n3 = texture2D(uNoise, vec2(qu * 1.7, vWp.y * .09)).b;
      if (vSurf.x > -.5) {
        // Damp, soot and years: broad patches, and streaks where rain runs down.
        diffuseColor.rgb *= (.62 + n1 * .8) * mix(1., .55 + n3 * .85, smoothstep(.3, .1, qa.y) * (vWp.y > .12 ? .2 : .7));
        if (mud) {
          // Grass hangs over the top of the bank.
          float turf = smoothstep(.72, .84, hi + (n2 - .5) * .55 + (n3 - .5) * .35);
          diffuseColor.rgb = mix(diffuseColor.rgb, surfTone(qp, ${layer('grass')}) * vec3(.05, .067, .013) * (.7 + n1 * .6), turf);
        }
      }
      // Old tide marks stay on the masonry; only the narrow meniscus follows the waves.
      float stain = heightAboveWater + (n3 - .5) * .15 + (qb.z - .5) * .04;
      float green = (1. - smoothstep(.045 + .06 * n2, .15 + .27 * n1, stain)) * (plant ? 0. : mud ? .25 : vSurf.z > .5 ? .55 : .8);
      vec3 weed = texture2D(uAlgae, vec2(qu, vWp.y) / vec2(.91, .77)).rgb;
      diffuseColor.rgb = mix(diffuseColor.rgb, weed * mix(.55, 1.15, n1), green * smoothstep(.05, .5, weed.g * 3. + green - .35));
      // A pale line of dried scale where the water usually stops.
      if (stone) diffuseColor.rgb += vec3(.032, .03, .024) * (1. - smoothstep(.0, .045, abs(stain - .21 - .1 * n1))) * n2;
      if (brick) {
        // Occlusion just below the projecting coping and in recessed mortar.
        diffuseColor.rgb *= (1. - .32 * exp(-abs(vWp.y + .16) * 17.)) * mix(.78, 1., smoothstep(.18, .52, qb.z));
        qb.xy *= 1.16;
      }
      float damp = 1. - smoothstep(.04, .16 + .18 * n2, stain);
      float exposure = mix(.3 + .42 * n3, 1., max(vOn.y, 0.));
      float wet = plant ? 0. : max(damp, clamp(uWetness * exposure, 0., 1.));
      diffuseColor.rgb *= mix(1., .56, wet) * mix(plant ? .8 : .42, 1., smoothstep(-.01, .06, hi));
      qRough = mix(qRough - green * .12, mud ? .48 : .24 + .12 * qb.w, wet);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(qRough, .04, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.z * (1. - green);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vSurf.x > -.5) normal = surfBend(normal, -vViewPosition, qp, qb.xy);')
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if NUM_SUN_LIGHTS > 0
      if (daylightFocus() > 0.) {
        // The sun thrown up from the water: find the spot on the surface it came from and take the light gathered there.
        vec3 up = vec3(uSunDir.x, -uSunDir.y, uSunDir.z), wn = normalize(vOn);
        float height = max(vWp.y - (${LEVEL}), 0.);
        float path = height / max(uSunDir.y, .12);
        float net = causticLight(vWp.xz + uSunDir.xz * path, uWaveTime, path);
        float face = max(dot(up, wn), 0.), back = min(.26 + 6.2 * pow(1. - uSunDir.y, 5.), .85);
        float fade = smoothstep(0., .12, hi) * exp(-path * .48) * (1. - smoothstep(1.4, 2.8, height));
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseColor) * directLight.color * face * back * net * daylightFocus() * fade;
      }
      #endif`)
}
quay.customProgramCacheKey = () => 'quay'

/* -------------------------------------------------------------------- the mirror */

/**
 * The scene as the water sees it. The picture may be redrawn less often than every frame: the water finds its place in
 * it by world position, so it stays put.
 */
export class Mirror {
  private static drawing = false
  private static readonly receivers = new Set<THREE.Object3D>()
  private disposed = false
  /** Scenery further away than this is left out. */
  far = 900
  private readonly rt: THREE.WebGLRenderTarget
  private readonly cam = new THREE.PerspectiveCamera()
  private readonly hidden: { visible: boolean }[] = []
  private readonly plane = new THREE.Plane()
  private readonly clip = new THREE.Vector4()
  private readonly q = new THREE.Vector4()
  private readonly eye = new THREE.Vector3()
  private readonly at = new THREE.Vector3()
  private readonly up = new THREE.Vector3(0, 1, 0)

  /** Half the screen in each direction is plenty; `samples` smooths edges. */
  constructor(width = 960, height = 540, samples = 4, private road = false, private surface?: {
    receiver: THREE.Object3D; level: number
    uMirror: { value: THREE.Texture | null }; uMirrorM: { value: THREE.Matrix4 }; uHasMirror: { value: number }
  }) {
    width = Math.max(1, width); height = Math.max(1, height)
    if (surface) Mirror.receivers.add(surface.receiver)
    const depthTexture = surface ? null : new THREE.DepthTexture(width, height, THREE.UnsignedInt248Type)
    if (depthTexture) {
      depthTexture.format = THREE.DepthStencilFormat
      depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter
    }
    this.rt = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType, samples, stencilBuffer: true, depthTexture, generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    })
  }
  setSize(width: number, height: number) { this.rt.setSize(Math.max(1, width), Math.max(1, height)) }

  private hide(item: { visible: boolean }) {
    if (item.visible) { this.hidden.push(item); item.visible = false }
  }

  /**
   * Draw the mirror picture. `hide` lists what should not appear in it, above all the ground painted before the water
   * mask, which would cover the sky. `water` and `lap` are left out by themselves. The caller checks for nearby water;
   * using visibility from the last frame here would show the fallback on the first frame after a cut.
   */
  update(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: THREE.Object3D[]) {
    if (this.disposed || Mirror.drawing || gl.getRenderTarget() === this.rt) return
    const level = this.surface?.level ?? (this.road ? -STEP : LEVEL)
    const view = this.surface ?? (this.road ? pavement : own)
    view.uHasMirror.value = 0
    const { cam, eye, at, clip, q } = this
    camera.updateWorldMatrix(true, false)
    eye.setFromMatrixPosition(camera.matrixWorld)
    if (eye.y <= level + (this.surface ? 0.001 : 0.05)) return
    // Turn the camera over about the water plane. `lookAt` keeps it a proper rotation, so triangles keep their winding.
    camera.getWorldDirection(at).add(eye)
    eye.y = 2 * level - eye.y; at.y = 2 * level - at.y
    this.up.set(0, 1, 0).transformDirection(camera.matrixWorld)
    this.up.y *= -1
    // lookAt reads the eye from matrixWorld. Keep automatic matrix updates
    // enabled so a cut or a seek cannot aim from the previous reflected eye.
    cam.position.copy(eye); cam.up.copy(this.up); cam.lookAt(at)
    cam.updateMatrixWorld(true)
    cam.near = camera.near; cam.far = Math.min(camera.far, this.far)
    cam.layers.mask = camera.layers.mask
    // A little wider than the screen: waves also show what lies just outside the frame.
    const margin = this.surface ? 1 : 1.16
    cam.fov = 2 * Math.atan(Math.tan((camera.getEffectiveFOV() * Math.PI) / 360) * margin) * (180 / Math.PI)
    cam.aspect = camera.aspect
    cam.updateProjectionMatrix()
    const P = cam.projectionMatrix.elements
    // lookAt reverses camera-right. Mirror the horizontal lens shift too, including tiled views.
    const src = camera.projectionMatrix.elements
    P[0] = src[0] / margin; P[5] = src[5] / margin
    P[8] = -src[8] / margin; P[9] = src[9] / margin

    // Tilt the near plane into the water surface, so nothing below it shows.
    this.plane.normal.set(0, 1, 0); this.plane.constant = -(level + 0.004)
    this.plane.applyMatrix4(cam.matrixWorldInverse)
    const n = this.plane.normal
    clip.set(n.x, n.y, n.z, this.plane.constant)
    q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14])
    const span = clip.dot(q)
    if (!(span > 1e-6)) return // The reflected frustum never reaches the visible half-space.
    clip.multiplyScalar(2 / span)
    P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()

    view.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    if (this.road) pavement.uRoadMirrorY.value = level
    else if (!this.surface) own.uMirrorPx.value = (this.rt.height * P[5]) / 2

    const target = gl.getRenderTarget(), { autoUpdate, needsUpdate } = gl.shadowMap, xr = gl.xr.enabled
    const face = gl.getActiveCubeFace(), mip = gl.getActiveMipmapLevel()
    const roadEnabled = pavement.uHasMirror.value, roadTexture = pavement.uMirror.value, roadDepth = pavement.uStreetDepth.value
    Mirror.drawing = true
    try {
      for (const item of hide) this.hide(item)
      for (const receiver of Mirror.receivers) this.hide(receiver)
      this.hide(water); this.hide(lap)
      if (this.road) {
        this.hide(ground); this.hide(groundLow); this.hide(lowDepth); this.hide(groundDepth)
      }
      // Roads may appear in another reflection; never sample a previous pass through them.
      pavement.uHasMirror.value = 0; pavement.uMirror.value = null; pavement.uStreetDepth.value = null
      view.uMirror.value = null
      if (view === own) own.uMirrorZ.value = null
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = gl.xr.enabled = false
      gl.setRenderTarget(this.rt)
      gl.state.buffers.depth.setMask(true)
      if (!gl.autoClear || !gl.autoClearColor || !gl.autoClearDepth || !gl.autoClearStencil) gl.clear()
      gl.render(scene, cam)
    } finally {
      gl.shadowMap.autoUpdate = autoUpdate; gl.shadowMap.needsUpdate = needsUpdate; gl.xr.enabled = xr
      if (!this.road) { pavement.uHasMirror.value = roadEnabled; pavement.uMirror.value = roadTexture; pavement.uStreetDepth.value = roadDepth }
      for (const item of this.hidden) item.visible = true
      this.hidden.length = 0
      Mirror.drawing = false
      gl.setRenderTarget(target, face, mip)
    }
    view.uMirror.value = this.rt.texture
    if (view === pavement) pavement.uStreetDepth.value = this.rt.depthTexture
    if (view === own) own.uMirrorZ.value = this.rt.depthTexture
    view.uHasMirror.value = 1
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    if (this.surface) Mirror.receivers.delete(this.surface.receiver)
    const view = this.surface ?? (this.road ? pavement : own)
    if (view.uMirror.value === this.rt.texture) {
      view.uHasMirror.value = 0; view.uMirror.value = null
      if (view === pavement) pavement.uStreetDepth.value = null
      if (view === own) own.uMirrorZ.value = null
    }
    this.rt.dispose()
  }
}
