import * as THREE from 'three'
import { env } from '../../world/materials'
import { layer } from '../../textures/surfaces'
import { solid } from '../kit'
import { sheet } from './atlas'

/**
 * Street furniture is drawn with two materials: `streetSolid` for everything opaque and `streetGlass` for panes.
 *
 * `streetSolid` is the shared `solid` plus one more attribute, `extra`:
 *   xy  texture position: metres on a textured surface, the cell in the picture sheet on a picture or lens
 *   z   how open the corner is to the sky (ambient occlusion)
 *   w   0 plain, 0.25 granite, .75 loose grit, 1 + glow for a picture, a negative number for a signal lens (see LENS)
 * The surface number in `surf.x` carries up to 0.4 on top on sharp edges, where hands and weather wear the paint away.
 *
 * Age is painted here and not modelled: chips down to primer and rust, streaks, grey wood, crusts on stone, dirt splashed
 * up from the pavement and packed into corners, droppings. Each copy has its own amount of it.
 *
 * Signals run by themselves off `env.uTime`, on the GPU. Every instance has a phase in the cycle: from its instance
 * colour when that is set with `signalPhase`, otherwise from its heading, so that crossing streets alternate.
 */
/** `...Over` lenses share one window, as on American crossing signals: only the lit one is drawn. */
export const LENS = { red: -1, amber: -2, green: -3, wait: -4, walk: -5, tens: -6, ones: -7, amberUk: -8, pedTens: -9, pedOnes: -10, waitOver: -11, walkOver: -12 } as const
export type Lens = keyof typeof LENS

/** Seconds: green, amber, then red until the end. People cross while the traffic on this street is held. */
export const CYCLE = { length: 40, green: 14, amber: 17, walk: [19, 30, 36] } as const

/** Give an instance this colour to set its phase, 0..1. */
export const signalPhase = (phase: number) => new THREE.Color(((phase % 1) + 1) % 1, 0, 0)
/** The phase a signal has without one of its own: turned `ry` about the vertical, north-south and east-west alternate. */
export const headingPhase = (ry: number) => (Math.abs(Math.sin(ry)) > Math.abs(Math.cos(ry)) ? 0.5 : 0)
/** What a signal shows, for traffic that should obey it. `time` is env.uTime. */
export function signalAt(time: number, phase: number) {
  const t = ((time / CYCLE.length + phase) % 1) * CYCLE.length
  return { car: t < CYCLE.green ? 'green' : t < CYCLE.amber ? 'amber' : 'red', walk: t >= CYCLE.walk[0] && t < CYCLE.walk[1], left: Math.ceil((t < CYCLE.green ? CYCLE.green : t < CYCLE.amber ? CYCLE.amber : CYCLE.length) - t) } as const
}

/** Half width and half length of the only hole there is in the ground: the way down to the underground, centred on its origin. */
export const SHAFT = [0.95, 1.9] as const

export const decals = { uDecal: { value: null as THREE.Texture | null } }
let loading: Promise<void> | null = null
/** Draws the picture sheet on first use; resolves when the pictures in it are decoded. */
export function loadStreet() {
  if (!loading) { const s = sheet(); decals.uDecal.value = s.texture; loading = s.ready }
  return loading
}

// Map batches compact on LOD changes: use instance placement. Authored
// props move under a group, so their two materials carry a shared seed.
const placement = `uniform float uStreetSeed;
  vec3 streetWear() {
    vec2 p = vec2(3.1, 7.7) + uStreetSeed * vec2(.7548777, .5698403);
    #ifdef USE_INSTANCING
      // Fractured pieces rebase their instance matrices. Their weathering
      // must stay aligned with the rest of the original authored prop.
      if (uStreetSeed == 0.) p += instanceMatrix[3].xz;
    #endif
    vec3 h = fract(p.xyx * vec3(.1031, .11369, .13787));
    h += dot(h, h.yzx + 19.19);
    return fract((h.xxy + h.yzz) * h.zyx);
  }`

export const streetSolid = new THREE.MeshStandardMaterial({ vertexColors: true })
streetSolid.onBeforeCompile = function (s, gl) {
  solid.onBeforeCompile(s, gl)
  Object.assign(s.uniforms, decals, { uStreetSeed: { value: this.userData.streetSeed ?? 0 } })
  const f = (n: number) => n.toFixed(1)
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      ${placement}
      attribute vec4 extra; uniform float uTime; varying vec4 vExtra; varying vec2 vSpot; varying float vLit; flat varying vec3 vOwn, vEye;
      /** On or off for one lens; the digits also move to their place in the sheet. */
      float signal(int ch, float t, inout float u) {
        float left = ceil((t < ${f(CYCLE.green)} ? ${f(CYCLE.green)} : t < ${f(CYCLE.amber)} ? ${f(CYCLE.amber)} : ${f(CYCLE.length)}) - t);
        if (ch == 1) return step(${f(CYCLE.amber)}, t);
        if (ch == 2) return step(${f(CYCLE.green)}, t) * step(t, ${f(CYCLE.amber)});
        if (ch == 8) return max(step(${f(CYCLE.green)}, t) * step(t, ${f(CYCLE.amber)}), step(${f(CYCLE.length - 2)}, t));
        if (ch == 3) return step(t, ${f(CYCLE.green)});
        if (ch == 4 || ch == 11) return t < ${f(CYCLE.walk[0])} || t > ${f(CYCLE.walk[2])} ? 1. : t > ${f(CYCLE.walk[1])} ? step(.5, fract(t)) : 0.;
        if (ch == 5 || ch == 12) return step(${f(CYCLE.walk[0])}, t) * step(t, ${f(CYCLE.walk[1])});
        if (ch == 6) { float d = floor(left / 10.); u += d * DIGIT; return step(.5, d); }
        if (ch == 7) { u += mod(left, 10.) * DIGIT; return 1.; }
        left = ceil(${f(CYCLE.walk[2])} - t);
        float on = step(${f(CYCLE.walk[0])}, t) * step(t, ${f(CYCLE.walk[2])}), d = ch == 9 ? floor(left / 10.) : mod(left, 10.);
        u += d * DIGIT;
        return ch == 9 ? on * step(.5, d) : on;
      }`.replaceAll('DIGIT', (64 / 2048).toFixed(6)))
    .replace('#include <project_vertex>', `#include <project_vertex>
      mat4 own = modelMatrix;
      #ifdef USE_INSTANCING
        own = modelMatrix * instanceMatrix;
      #endif
      vEye = transpose(mat3(own)) * (cameraPosition - own[3].xyz) / dot(own[1], own[1]);
      vExtra = extra; vLit = 0.; vOwn = streetWear(); vSpot = vOwn.yz;
      float beat = 0.;
      #ifdef USE_INSTANCING
        beat = abs(instanceMatrix[2].x) > abs(instanceMatrix[2].z) ? .5 : 0.;
      #endif
      #ifdef USE_INSTANCING_COLOR
        if (instanceColor.g < .5) beat = instanceColor.r;
      #endif
      if (extra.w < -.5) vLit = signal(int(.5 - extra.w), fract(uTime / ${f(CYCLE.length)} + beat) * ${f(CYCLE.length)}, vExtra.x);`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D uDecal, uNoise; uniform float uWetness, uStreetSeed; varying vec4 vExtra; varying vec2 vSpot; varying float vLit; flat varying vec3 vOwn, vEye;')
    .replace('vec2 kp = kitUv()', 'vec2 kp = vExtra.xy')
    .replace('#include <alphamap_fragment>', `
      // The ground leaves no depth behind, so what lies below it has to know by itself where it can be seen through the hole.
      if (vOp.y < -.002) { vec2 hole = abs(mix(vEye.xz, vOp.xz, vEye.y / (vEye.y - vOp.y))); if (hole.x > ${f(SHAFT[0] * 100)} * .01 || hole.y > ${f(SHAFT[1] * 100)} * .01) discard; }
      vec4 pic = texture2D(uDecal, vExtra.xy); vec3 shine = vec3(0.);
      if (vExtra.w > .5) {
        // Loose grit belongs to the pavement. An authored object may move
        // or break up, so its grit decal must never travel with it.
        if (vExtra.w < .9 && uStreetSeed > 0.) discard;
        if (pic.a < .22) discard; // whatever the picture lies on shows through
        diffuseColor.rgb = diffuseColor.rgb * (1. - pic.a) + pic.rgb;
        shine = diffuseColor.rgb * (vExtra.w > 2. ? vExtra.w - 2. : max(0., vExtra.w - 1.) * uNight * 6.);
      } else if (vExtra.w < -.5) {
        if (vExtra.w < -10.5 && vLit < .5) discard;
        // Lit through its pattern of LEDs or prisms; dark coloured plastic when off.
        shine = vColor.rgb * pic.r * (.15 + pic.r) * vLit * 5.;
        diffuseColor.rgb = vColor.rgb * (.03 + pic.r * .1);
      }
      vec2 face = abs(vOn.y) > .6 ? vOp.xz : abs(vOn.x) > abs(vOn.z) ? vOp.zy : vOp.xy;
      vec4 nz = texture2D(uNoise, face * 1.37 + vSpot * 3.1);
      float fine = texture2D(uNoise, vec2(face.x + face.y * .4, face.y - face.x * .4) * 4.7 + vSpot).a, far = texture2D(uNoise, vec2(face.y * .29 - face.x * .11, face.x * .27 + face.y * .13) + vSpot.yx).g, smear = (texture2D(uNoise, vec2((vOp.x + vOp.z) * 1.7 + vSpot.x, vOp.y * .21 + vSpot.y)).g - .5) * (1. - abs(vOn.y)), mott = nz.r - .5, age = vOwn.x, bare = 0.;
      bool weathered = abs(vExtra.w) < .5 && vSurf.w <= 0.;
      float absorb = 0., scuff = 0., contactShade = 1.;
      if (weathered) {
        bool has = vSurf.x > -.5;
        float edge = has ? saturate((vSurf.x - float(kl)) * 2.5) : 0.;
        float foot = 1. - smoothstep(.015, .18 + age * .12, vOp.y - (nz.g - .5) * .26);
        float shut = 1. - smoothstep(.2, .66, vExtra.z);
        contactShade -= .38 * (1. - smoothstep(.0, .065, abs(vOp.y))) * (1. - .6 * shut);
        diffuseColor.rgb *= (1. + smear * .22 + mott * .16) * (.94 + vOwn.y * .12);
        if (vExtra.w > .1 && vExtra.w < .5) { // granite: mica and quartz grains, a dark crust where water stands
          float g = texture2D(uNoise, vExtra.xy * 1.3).a + texture2D(uNoise, vExtra.yx * .7 + .3).a * .5;
          float crust = smoothstep(.5, .74, nz.b + vOn.y * .06 + (age - .5) * .1);
          diffuseColor.rgb *= (1.55 - .55 * smoothstep(.5, .62, g) - .5 * smoothstep(.88, 1., g)) * (1. - .42 * crust);
          absorb = .36; scuff = .17 * crust + .11 * (g - .75);
        } else if (vSurf.z >= .5) {
          // Tarnish collects in recesses; exposed steel stays reflective.
          float oxide = smoothstep(.49, .81, nz.b + .12 * shut + .08 * foot + .18 * (age - .5) - .15 * edge);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.71, .68, .64), oxide);
          scuff = .2 * oxide + .09 * (fine - .5) - edge * .08;
          bare = .33 * oxide;
        } else if (has && kl == ${layer('metal-painted')}) {
          // Paint: thin along the edges and near the ground, primer round each chip, rust in it
          float chip = nz.g * .62 + fine * .38 + edge * .2 + foot * .07 + (age - .5) * .16 + (far - .5) * .4 - .03;
          float lip = smoothstep(.695, .715, chip); bare = smoothstep(.715, .745, chip);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .55 + vec3(.13, .12, .11), lip * .8);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.115, .048, .021), vec3(.05, .032, .024), nz.b), bare);
          float rust = smoothstep(.6, .85, nz.b + foot * .24 - .06) * smoothstep(.0, .3, foot) * .75;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .055, .026), rust);
          bare = max(bare, rust); scuff = .1 * lip - .09 * edge + .06 * age;
        } else if (has && kl == ${layer('wood')}) {
          float grey = smoothstep(.38, .72, nz.b + vOn.y * .1 + (age - .5) * .4);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.4, .4, .2))) * vec3(1.12, 1.08, 1.), grey * .7);
          diffuseColor.rgb *= 1. - edge * .25 - .3 * smoothstep(.62, .8, nz.g);
          absorb = .76; scuff = .16 * grey - .08 * edge;
        } else if (has && kl >= ${layer('brick-red')} && kl <= ${layer('concrete')}) {
          float stain = smoothstep(.5, .75, nz.b + (age - .5) * .1);
          diffuseColor.rgb *= 1. - .3 * stain;
          absorb = 1.; scuff = .09 + .08 * stain;
        } else {
          // Untagged finishes include moulded plastics, rubber and cloth.
          float chalk = smoothstep(.48, .82, far + age * .17) * max(vOn.y, 0.) * vExtra.z;
          diffuseColor.rgb += chalk * (.012 + .035 * diffuseColor.rgb);
          scuff = chalk * .14; absorb = smoothstep(.6, .95, vSurf.y) * .45;
        }
        // Dirt: splashed up from the pavement, washed down in streaks, packed into corners, dust on what lies flat
        float dust = smoothstep(.55, .95, vOn.y) * (.09 + mott * .32), run = smoothstep(.06, .24, -smear) * .23;
        float dirt = foot * (.2 + .14 * age + .12 * absorb) + shut * (.16 + age * .14) + max(dust, 0.) * (1. - uWetness) + run * (.5 + age * .5);
        vec3 silt = mix(vec3(.065, .054, .041), vec3(.14, .124, .103), nz.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, silt, min(dirt, .66)) * (1. - .19 * shut);
        if (vOn.y > .72 && vOp.y > .4 && vExtra.z > .55 && vExtra.w < .5) { // pigeons
          vec2 cq = vOp.xz / .15 + vSpot * 41., ci = floor(cq); vec3 h = fract(sin(vec3(dot(ci, vec2(12.7, 31.1)), dot(ci, vec2(26.9, 18.3)), dot(ci, vec2(11.3, 41.7)))) * 4375.85);
          float r = length(cq - ci - .3 - .4 * h.xy) + (fine - .5) * .3, on = step(.965 - age * .055, h.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.5, .49, .45), vec3(.16, .15, .12), (1. - smoothstep(.0, .09, r)) * .8), on * (1. - smoothstep(.1, .2, r)) * .8);
        }
        bare = max(bare, clamp(dirt, 0., .7));
      }`)
    .replace('#include <normal_fragment_begin>', `
      if (weathered) {
        roughnessFactor = clamp(mix(roughnessFactor + scuff + (smear * .5 + mott) * .22, .92, bare * .85), .07, 1.);
        metalnessFactor *= 1. - bare * .8;
        // Porous faces wick moisture before enough rain collects for a glossy film.
        float top = smoothstep(.05, .86, vOn.y), splash = 1. - smoothstep(0., .38, vOp.y);
        float wet = uWetness * saturate((.28 + .66 * top + .3 * splash + smear + .3 * (far - .5)) * vExtra.z);
        float soak = saturate(wet * (1. + absorb * .65));
        diffuseColor.rgb *= 1. - soak * (.1 + .34 * absorb + .13 * bare) * (1. - metalnessFactor);
        float film = wet * (1. - absorb * .53 * (1. - top * wet));
        float wetRough = .09 + .12 * absorb + .18 * bare + .08 * nz.g;
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, wetRough), film);
      }
      #include <normal_fragment_begin>`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += shine;')
    .replace('#include <aomap_fragment>', `
      reflectedLight.indirectDiffuse *= vExtra.z * contactShade;
      reflectedLight.indirectSpecular *= clamp(vExtra.z * 1.25 - .1, 0., 1.) * contactShade;
      reflectedLight.directSpecular *= clamp(vExtra.z * 1.5, 0., 1.);`)
}
streetSolid.customProgramCacheKey = () => 'street-solid'

/** Panes: clearer straight on than at a slant. Colour carries alpha; `glow` lights frosted lantern glass after dark. */
export const streetGlass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 0.06 })
streetGlass.onBeforeCompile = function (s) {
  Object.assign(s.uniforms, env, { uStreetSeed: { value: this.userData.streetSeed ?? 0 } })
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${placement}\nattribute float glow; varying float vGlow; varying vec3 vPane;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow = glow;
      vPane = vec3(vec2(position.x + position.z, position.y) + streetWear().yz * 4., position.y);`)
    // Instance colour encodes paint or signal phase, never the glazing tint.
    .replace('#include <color_vertex>', 'vColor = color;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uNight, uWetness; uniform sampler2D uNoise; varying float vGlow; varying vec3 vPane;')
    .replace('#include <roughnessmap_fragment>', `
      float frost = smoothstep(.3, .65, diffuseColor.a);
      vec4 film = texture2D(uNoise, vPane.xy * vec2(.9, .35));
      float trail = texture2D(uNoise, vPane.xy * vec2(5.4, .39)).g;
      float rain = uWetness * smoothstep(.38, .68, trail + .22 * (film.b - .5));
      float haze = smoothstep(.35, .76, film.g + .13 * (1. - smoothstep(.0, .45, vPane.z))) * (1. - .76 * rain);
      float roughnessFactor = .055 + .14 * haze + .31 * frost + .055 * rain;`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * uNight * 6.;')
    .replace('#include <opaque_fragment>', `
      float slant = 1. - saturate(abs(dot(normal, geometryViewDir)));
      float veil = diffuseColor.a * mix(.65 + .58 * haze + .43 * rain, 1., frost);
      float glint = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(.21, .72, .07));
      diffuseColor.a = saturate(veil + pow(slant, 4.) * .64 + min(.55, glint * .6));
      #include <opaque_fragment>`)
}
streetGlass.customProgramCacheKey = () => 'street-glass'
