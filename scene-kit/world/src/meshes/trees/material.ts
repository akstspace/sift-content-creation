import * as THREE from 'three'
import { SURF_GLSL, surf } from '../../textures/surfaces'
import { env } from '../../world/materials'
import { baked } from './bake'
import { BREEZE } from './wind'
import { WALL_AT, WALL_COUNT, leaf, matOf } from './pictures'

/**
 * One material for everything that grows. The `mat` attribute says what a triangle shows: leaves (below 64), bark (64 to
 * 254), plain colour (255) or a baked tree (from 256), whose card turns to the viewer. Leaves with a fraction only throw shadows.
 * `sway`: phase 0..1, then metres of movement: lean of the whole plant, branch, flutter.
 */
const WIND = /* glsl */ `
  ${BREEZE}
  attribute vec4 sway; attribute float mat; flat varying float vMat; varying vec2 vLuv; flat varying vec4 vFar; flat varying vec3 vAcross;
  vec3 windBlow(vec3 p) {
    mat4 root = modelMatrix, k = modelViewMatrix;
    #ifdef USE_INSTANCING
      root = root * instanceMatrix; k = k * instanceMatrix;
    #endif
    vFar = vec4(0.); vAcross = vec3(1., 0., 0.);
    // Transform the breeze back to the plant's axes. Each copy has a different heading and scale.
    vec2 o = root[3].xz, flow = breeze(o);
    vec2 lean = sway.y * vec2(dot(flow, normalize(root[0].xz)), dot(flow, normalize(root[2].xz)));
    float ph = -dot(o, vec2(.21, .17));
    float gust = .24 * uWind + .76 * length(flow);
    if (mat > 255.5) {
      // Towards the viewer, or towards the sun while its shadow is drawn, as the tree itself sees it
      vec3 d = projectionMatrix[2][3] < -.5 ? -k[3].xyz * mat3(k) : vec3(k[0].z, k[1].z, k[2].z);
      vec2 to = normalize(d.xz + 1e-5);
      float a = atan(to.x, to.y) * 1.2732395 + 8.; // eighths of a turn
      vFar = vec4(mod(floor(a), 8.), mod(floor(a) + 1., 8.), fract(a), 0.);
      vAcross = normalize(mat3(k) * vec3(to.y, 0., -to.x));
      vec3 q = vec3(to.y * p.x, p.y, -to.x * p.x);
      q.xz += lean;
      return q;
    }
    #ifndef SUN_PASS
      if (fract(mat) > .1) return vec3(0.); // only there for the shadow
    #endif
    p.xz += lean;
    // A fork and its shoots bend together where their wood meets.
    float a = uTime * 1.55 + dot(mat3(root) * p, vec3(-.57, .65, -.36)) + ph;
    p += sway.z * gust * vec3(sin(a), .55 * sin(a * 1.31 + 1.), cos(a * .83 + 2.));
    // Short, irregular reversals at the tips. The phase stays the same along a leaf.
    float f = uTime * (5.1 + 2.8 * sway.x) + sway.x * 40. + ph;
    p += sway.w * gust * vec3(sin(f), .72 * sin(f * 1.27 + 1.), cos(f * .91));
    return p;
  }`

/** Reading the baked pictures (see bake.ts for how a slot is laid out) */
const BAKED = /* glsl */ `
  uniform sampler2DArray uBake; flat varying vec4 vFar;
  /** One of the eight views of a tree: colour and cover; facets in m */
  vec4 farView(float i, vec2 s, float slot, float lod, out vec4 m) {
    float L = floor(slot * .5), top = (slot - L * 2.) * .5, col = mod(i, 4.), back = step(3.5, i), x = mix(s.x, 1. - s.x, back);
    // Keep both trilinear footprints inside this view, including the half-size facets.
    vec2 pad = exp2(lod) / vec2(128., 192.);
    vec2 uv = clamp(vec2(x, s.y), pad, 1. - pad);
    m = textureLod(uBake, vec3((col + uv.x) * .125, top + .333333 + uv.y * .166667, L), max(0., lod - 1.));
    m.r = mix(m.r, 1. - m.r, back);
    vec4 t = textureLod(uBake, vec3((col + uv.x) * .25, top + uv.y * .333333, L), lod);
    vec2 border = min(s, 1. - s) / pad;
    t.a *= clamp(min(border.x, border.y), 0., 1.);
    return t;
  }
  float farLod(vec2 s) { vec2 a = dFdx(s) * vec2(128., 192.), b = dFdy(s) * vec2(128., 192.); return clamp(.5 * log2(abs(a.x * b.y - a.y * b.x) + 1e-6), 0., 4.); }
  // Blend the silhouette for the sun as well as the camera. Empty space in either
  // view has no say in the other view's colour, normal or leaf/wood mask.
  vec4 farTree(vec2 s, float slot, float lod, out vec4 m) {
    float f = smoothstep(.2, .8, vFar.z);
    if (f <= 0.) return farView(vFar.x, s, slot, lod, m);
    if (f >= 1.) return farView(vFar.y, s, slot, lod, m);
    vec4 mb;
    vec4 t = farView(vFar.x, s, slot, lod, m), tb = farView(vFar.y, s, slot, lod, mb);
    float a = mix(t.a, tb.a, f), weight = tb.a * f / max(a, .001);
    m = mix(m, mb, weight);
    return vec4(mix(t.rgb, tb.rgb, weight), a);
  }`

const LIGHT = THREE.ShaderChunk.lights_fragment_begin.replace(/getSunShadow\([^)]+\)/, 'plantShade( $&, sunLight.color )')

// Single-sample reflection probes would write even the faintest fringes as solid leaves.
const leafCutoff = { value: .06 }
export const foliage = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 })
foliage.alphaToCoverage = true
foliage.onBeforeRender = (renderer) => { leafCutoff.value = (renderer.getRenderTarget()?.samples ?? 0) > 1 ? .06 : .5 }
foliage.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, env, surf, leaf, baked, { uLeafCutoff: leafCutoff })
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${WIND}\nattribute vec4 tint; varying vec4 vTint; flat varying float vPhase; uniform vec3 uSunDir;`)
    .replace('#include <color_vertex>', `vTint = vec4(tint.rgb * 4., tint.a); vMat = mat; vLuv = uv; vPhase = sway.x;
      #ifdef USE_INSTANCING_COLOR
        vTint.rgb *= mix(vec3(1.), instanceColor.rgb, mat < 63.5 || mat > 255.5 ? 1. : .4);
      #endif`)
    .replace('#include <begin_vertex>', 'vec3 transformed = windBlow(position);')
    // The card of a whole tree looks for shade a little towards the sun, or its own shadow would cut across it.
    .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
        if (mat > 255.5) vSunShadowWorldPosition.xyz += uSunDir * abs(position.x) * 1.2 / max(.35, length(uSunDir.xz));
      #endif`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${SURF_GLSL}\n${BAKED}
      uniform sampler2DArray uLeaf; uniform vec2 uWall[${WALL_COUNT}]; uniform float uLeafCutoff, uWetness; uniform vec3 uSunDir; uniform sampler2D uNoise, uBarkDetail;
      flat varying float vMat; varying vec4 vTint; varying vec2 vLuv; flat varying float vPhase; flat varying vec3 vAcross;
      float gLeaf, gGloss, gGreen, gAo, gTransmission; vec3 gFacet;
      const float FELT[7] = float[7](1., .28, .5, 1., .9, 1., .55); // how rough each bark is, in the order of WALLS
      vec3 leafScatter = vec3(0.);
      float plantShade(float s, vec3 incident) {
        // A whole tree on one card gets no shade from itself: what turns away from the sun or lies deep does here.
        if (vMat > 255.5) s *= mix(.48 * gTransmission, 1., smoothstep(-.25, .45, dot(gFacet, normalize((viewMatrix * vec4(uSunDir, 0.)).xyz)))) * smoothstep(.3, .82, gAo);
        // Nearby sunlit leaves scatter diffuse light into penumbrae. Keep full
        // occlusion dark and let only the visible beam produce a wet highlight.
        float fringe = (1. - s) * smoothstep(0., .45, s);
        leafScatter += incident * (.10 * fringe * gTransmission);
        return s;
      }`)
    .replace('#include <color_fragment>', `
      vec4 kb = vec4(0.); vec2 kd = vec2(0.);
      vec2 lx = dFdx(vLuv), ly = dFdy(vLuv);
      gLeaf = vMat < 63.5 || vMat > 255.5 ? 1. : 0.; gGloss = gGreen = 0.; gAo = vTint.a; gTransmission = gLeaf;
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
      gFacet = normalize(cross(px, py));
      float flat_ = abs(dot(gFacet, normalize(vViewPosition))), edge = smoothstep(-.02, .44, flat_) * 1.04; // a card seen from its edge would show as a line: let its leaves shrink away
      if (vMat < 63.5) {
        vec4 t = textureGrad(uLeaf, vec3(vLuv, floor(vMat)), lx * .8, ly * .8);
        t.a *= edge;
        // Near, a crisp edge one pixel wide. Far, where leaves are smaller than pixels, alpha is simply how much is covered.
        float lod = log2(max(length(lx), length(ly)) * float(textureSize(uLeaf, 0).x));
        t.a = clamp((t.a - .5) / clamp(max(fwidth(t.a), lod * .15 - .12), .04, 1.) + .5, 0., 1.);
        if (t.a < uLeafCutoff || (flat_ < .26 && textureGrad(uNoise, vLuv * 1.7 + vPhase, lx * 1.7, ly * 1.7).g > .22 + 2.2 * flat_)) discard; // thin edge-on sprays leaf by leaf
        diffuseColor = vec4(t.rgb * vTint.rgb, t.a);
        gGreen = smoothstep(-.02, .03, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        // No two leaves of a spray are the same green, and each is tilted its own way; some have started to turn. bake.ts does the same.
        vec3 v = textureGrad(uNoise, vLuv * .43 + vPhase * 3.7, lx * .43, ly * .43).rgb - .5;
        // The upper side is glossy, the lower one pale and matt.
        float upper = smoothstep(-.3, .2, dot(gFacet, normalize(vNormal)) + v.r * .8), grey = dot(diffuseColor.rgb, vec3(.3, .6, .1));
        diffuseColor.rgb = mix(vec3(grey), diffuseColor.rgb, mix(.98, mix(.66, .88, upper), gGreen)) * mix(1.14, 1., upper) * (1. + v.r * .6);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.42, 1.1, .6), gGreen * clamp(v.g * 2.4 + .1, 0., 1.));
        gFacet = normalize(gFacet + v * 2.4);
        // A wet film catches the sky on exposed upper faces; deeper leaves are sheltered.
        float wet = uWetness * gAo * (.18 + .82 * upper);
        gGloss = mix(.12, dot(t.rgb, vec3(.6)) + .16, upper) + wet * .33;
        diffuseColor.rgb *= 1. - wet * .12;
      } else if (vMat < 127.5) {
        int w = int(vMat - 63.5); vec2 k = uWall[w]; float L = vMat - 64. + ${WALL_AT}.;
        vec4 t = textureGrad(uLeaf, vec3(vLuv * k, L), lx * k, ly * k);
        float h = t.g;
        kd = vec2(textureGrad(uLeaf, vec3((vLuv + lx) * k, L), lx * k, ly * k).g, textureGrad(uLeaf, vec3((vLuv + ly) * k, L), lx * k, ly * k).g) - h;
        diffuseColor.rgb = t.rgb * vTint.rgb;
      } else if (vMat < 255.5) {
        diffuseColor.rgb = vTint.rgb;
        if (vMat < 254.5) { int l = int(vMat - 127.5); diffuseColor.rgb *= surfTone(vLuv, l); kb = surfBump(vLuv, l); }
      } else {
        vec4 m; float lod = farLod(vLuv);
        vec4 t = farTree(vLuv, vMat - 256., lod, m);
        vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
        t.a *= 1. + lod * .07;
        t.a = clamp((t.a - .5) / clamp(max(fwidth(t.a), lod * .2 + .28), .28, 1.) + .5, 0., 1.);
        if (t.a < uLeafCutoff) discard;
        diffuseColor = vec4(t.rgb * vTint.rgb, t.a);
        gGreen = smoothstep(-.02, .03, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        vec2 n = m.rg * 2. - 1.;
        gFacet = normalize(vAcross * n.x + up * n.y + cross(vAcross, up) * sqrt(max(.02, 1. - dot(n, n))));
        gAo *= m.b; gGloss = .1; gTransmission = m.a;
      }
      // Relief, broken lichen and darker fissures follow the grain around a limb.
      bool trunk = (vMat > 64.5 && vMat < 127.5) || vMat == ${matOf('bark')}.;
      vec2 grainSlope = vec2(0.);
      if (trunk) {
        vec2 scale = vec2(vMat < 127.5 ? uWall[int(vMat - 63.5)].x : uSurfA[${matOf('bark') - 128}].x, 1.53);
        vec4 grain = textureGrad(uBarkDetail, vLuv * scale + vPhase, lx * scale, ly * scale);
        // Keep the bark relief on resolved stems, even through a long lens.
        float strength = 1. - smoothstep(.012, .075, max(length(lx), length(ly)));
        float moss = grain.b * (.6 + .4 * gAo);
        float furrow = vMat == ${matOf('bark')}. ? 1. : .45;
        diffuseColor.rgb *= mix(1., grain.a * 1.12, strength * furrow) * (1. - uWetness * (.38 - .17 * grain.b));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .29, .16), moss * .44);
        grainSlope = (grain.rg * 2. - 1.) * (.7 * strength * furrow);
      }`)
    .replace('#include <roughnessmap_fragment>', `float roughnessFactor = gLeaf > .5 ? .62 - .18 * uWetness * gAo : vMat > 254.5 ? .55 : vMat > 67.5 && vMat < 68.5 ? .62 : .93;
      if (trunk) roughnessFactor -= .24 * uWetness;`)
    .replace('#include <normal_fragment_maps>', `
      if (gLeaf > .5) normal = vMat > 255.5 ? gFacet : normalize(vNormal); // crown normals: the same from both sides
      else if (vMat < 127.5) {
        vec3 r1 = cross(py, normal), r2 = cross(normal, px);
        float det = dot(px, r1);
        normal = normalize(abs(det) * normal - sign(det) * (kd.x * r1 + kd.y * r2) * .02 * FELT[int(vMat - 63.5)]);
        normal = surfBend(normal, -vViewPosition, vLuv, grainSlope);
      } else if (vMat < 254.5) normal = surfBend(normal, -vViewPosition, vLuv, kb.xy + grainSlope);`)
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Direct_Plant(const in IncidentLight l, const in vec3 P, const in vec3 N, const in vec3 V, const in vec3 C, const in PhysicalMaterial m, inout ReflectedLight r) {
        if (gLeaf < .5) { RE_Direct_Physical(l, P, N, V, C, m, r); return; }
        // Soft light over the crown, brighter on leaves that turn their sunny side to us, yellow-green through the others.
        float round = clamp(dot(N, l.direction) * .7 + .3, 0., 1.), lit = smoothstep(-.4, .45, dot(gFacet, l.direction));
        float into = pow(max(dot(-V, l.direction), 0.), 3.);
        // Thin, exposed leaves glow toward the sun. The same lobe fades into opaque wood in the baked views.
        vec3 through = m.diffuseColor * mix(vec3(1.05), vec3(1.42, 1.28, .72), gGreen) * (1. - lit) * (.42 + 1.8 * into);
        r.directDiffuse += l.color * RECIPROCAL_PI * (m.diffuseColor * lit * 1.15 * round + through * mix(round, 1., .6) * gTransmission) * mix(.36, 1., gAo);
        vec3 h = normalize(l.direction + V);
        float glint = min(1., gGloss * gGloss) * .1 * lit;
        float power = mix(32., 72., uWetness * gAo);
        r.directSpecular += l.color * glint * (power / 32.) * pow(max(dot(normalize(gFacet + N * .4), h), 0.), power);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Plant`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (gLeaf > .5) material.specularF90 = .2; // crown normals are often seen edge-on, which must not turn leaves into mirrors`)
    .replace('#include <lights_fragment_begin>', LIGHT)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      if (gLeaf > .5) {
        vec3 filterTint = mix(vec3(.86), vec3(.86, .91, .76), gGreen * gTransmission);
        irradiance = (irradiance + leafScatter) * mix(filterTint * gAo, vec3(1.), gAo * gAo);
        radiance *= gAo * mix(.25, .6, gGloss);
      } else { irradiance *= vTint.a; radiance *= vTint.a * .8; }`)
}
foliage.customProgramCacheKey = () => 'plants-5'

/** Sun shadows with holes between the leaves and the same movement: set as customDepthMaterial. */
export const foliageDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
foliageDepth.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, env, leaf, baked)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n#define SUN_PASS\n${WIND}\nflat varying float vPhase;`)
    .replace('#include <begin_vertex>', 'vMat = mat; vLuv = uv; vPhase = sway.x;\nvec3 transformed = windBlow(position);')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uLeaf; uniform sampler2D uNoise; flat varying float vMat, vPhase; varying vec2 vLuv;\n${BAKED}
      // The atlas mips preserve coverage at .5. Break up partial cover around
      // that cutoff, keeping resolved leaves and clear gaps intact. Both noise
      // scales follow the spray and filter down with it in the shadow cascades.
      float shadowCut(vec2 uv, float phase) {
        vec2 gap = texture2D(uNoise, uv + phase * 3.7).ga - .5;
        return clamp(.48 + dot(gap, vec2(.85, .28)), .25, .72);
      }`)
    .replace('#include <map_fragment>', `
      if (vMat < 63.5) {
        float a = textureGrad(uLeaf, vec3(vLuv, floor(vMat)), dFdx(vLuv) * .8, dFdy(vLuv) * .8).a;
        if (a < shadowCut(vLuv, vPhase)) discard;
      } else if (vMat > 255.5) {
        vec4 m; float slot = vMat - 256.;
        float a = farTree(vLuv, slot, farLod(vLuv), m).a;
        float cut = shadowCut(vLuv * vec2(2., 3.), slot);
        if (a < mix(.37, cut, m.a)) discard;
      }`)
}
foliageDepth.customProgramCacheKey = () => 'plants-depth-5'
