import * as THREE from 'three'
import { pics as bodyPics } from '../body/skin'
import { fx } from '../effects/controls'
import { RIM } from '../effects/rim'
import { image } from '../textures/load'
import { LAMP_GLSL, env } from '../world/materials'
import { HAND_WIDE, POSES, handSet, type HandSet } from './hands'
import { Pics } from './pictures'
import { CARDS, CARD_ROWS, BONES, bonesAt, CHIN_ROW, MOUTH_ROW, GUTTER, HEAD_ROWS, Kind, mouthMorph, PARTS, partOf, PICS, VERTS, shape, triangles, uvs, type Level } from './shape'
import type { Dyed } from './wardrobe'
import { FABRIC } from './fabric'

/** What else is known about each person, one texel each, after the three texels of every bone. */
export const EXTRA = {
  /** layer of the head, fade, layer of the clothes, skin lighter or darker than pictured */ who: 0,
  /** colour the upper garment is multiplied with, pattern */ dyeA: 1,
  /** the same for the lower garment */ dyeB: 2,
  /** from the skin pictured with the clothes to that of this head; roughness of the upper garment */ skin: 3,
  /** hair, scarf or hat of the head; 1 with a hat, -1 with a wrap */ hair: 4,
  /** colour of the hands, pose of the right hand */ hand: 5,
  /** eyes on the picture: offset, height, metres per unit both ways */ eye: 6,
  /** pose of the left hand, lids 0 open 1 shut, where the eyes look: right, up */ face: 7,
  /** scarf, shawl or mask, and its pattern */ stole: 8,
  /** speech aperture, smile, brow lift, squint */ mouth: 9,
  /** neutral opening by source head chart, see eyes.ts */ lids: 10, iris: 11,
  /** inward rotation for a near subject, signed lip rounding */ fixation: 12,
} as const
export const STRIDE = BONES.length * 3 + Object.keys(EXTRA).length
const WIDE = 1024, HIGH = Math.ceil(VERTS / WIDE), FIRST = BONES.length * 3
/** Places are kept as 16 bit steps from this corner; a step is 0.035 mm. */
const LOW = [-1.15, -0.2, -1.15], SPAN = 2.3

const HANDS_HIGH = () => handSetSync!.rows
let handSetSync: HandSet | undefined

const HEAD = () => /* glsl */ `
  uniform highp usampler2D uPos; uniform highp sampler2D uBones, uNor, uWgt, uHands;
  attribute vec2 who; attribute vec4 bones; attribute float kind; attribute vec2 card; attribute vec4 photo;
  mat4 boneAt(float b) { int r = int(who.x), x = int(b) * 3; vec4 p = texelFetch(uBones, ivec2(x, r), 0), q = texelFetch(uBones, ivec2(x + 1, r), 0), s = texelFetch(uBones, ivec2(x + 2, r), 0);
    return transpose(mat4(p, q, s, vec4(0., 0., 0., 1.))); }
  ivec2 shapeAt() { return ivec2(gl_VertexID % ${WIDE}, int(who.y) * ${HIGH} + gl_VertexID / ${WIDE}); }
  /** Which side of a hand: 1 its back, -1 its palm */
  float handSide = 0.; vec2 skinChart;
  /** Place, direction and openness of this point, in the person's own space */
  void figure(out vec3 at, out vec3 to, out float open) {
    if (kind == ${Kind.Hand}.) {
      int i = gl_VertexID - ${VERTS}, r = int(who.x); bool left = bones.x > ${BONES.indexOf('gripR')}.5;
      float code = texelFetch(uBones, ivec2(${FIRST} + (left ? ${EXTRA.face} : ${EXTRA.hand}), r), 0)[left ? 0 : 3];
      int a = int(code) / 16, b = int(code) % 16; float k = fract(code);
      ivec2 u = ivec2(i % ${HAND_WIDE}, i / ${HAND_WIDE}), pa = u + ivec2(0, a * ${HANDS_HIGH() * 2}), pb = u + ivec2(0, b * ${HANDS_HIGH() * 2}), n = ivec2(0, ${HANDS_HIGH()});
      vec4 p = mix(texelFetch(uHands, pa, 0), texelFetch(uHands, pb, 0), k), q = mix(texelFetch(uHands, pa + n, 0), texelFetch(uHands, pb + n, 0), k);
      mat4 m = boneAt(bones.x); at = (m * vec4(p.xyz, 1.)).xyz; to = normalize(mat3(m) * q.xyz); open = p.w; handSide = q.w; return;
    }
    // Under a hat no lock stands up.
    if (kind == ${Kind.Hair}. && texelFetch(uBones, ivec2(${FIRST + EXTRA.hair}, int(who.x)), 0).w > .5) { at = vec3(0., 1., 0.); to = vec3(0., 1., 0.); open = 1.; return; }
    ivec2 s = shapeAt(); vec4 w = texelFetch(uWgt, s, 0), n = texelFetch(uNor, s, 0); vec3 p = vec3(texelFetch(uPos, s, 0).xyz) * ${(SPAN / 65535).toExponential(8)} + vec3(${LOW.join(', ')});
    // Both sides of the neckline sample pores in the same rest-space chart.
    skinChart = vec2(p.x + .45 * p.z, p.y);
    if (kind == ${Kind.Head}.) {
      vec4 expr = texelFetch(uBones, ivec2(${FIRST + EXTRA.mouth}, int(who.x)), 0);
      p.yz += photo.zw * expr.x;
      // Only the face grid has a lip chart. Other head parts have zeroed photo coordinates.
      if (uv.y < .84 && abs(photo.x) < 12. && abs(photo.y) < 8.) {
        float shape = texelFetch(uBones, ivec2(${FIRST + EXTRA.fixation}, int(who.x)), 0).y;
        if (shape != 0.) {
          float x = abs(photo.x), y = abs(photo.y);
          float lip = (1. - smoothstep(4., 10., x)) * (1. - smoothstep(1., 5., y));
          float cheek = (1. - smoothstep(0., 5., abs(x - 7.))) * (1. - smoothstep(0., 6., abs(photo.y + 2.)));
          // Carry the seam forward with both rims; positive z is into the face.
          p.x -= photo.x * lip * shape * (shape > 0. ? .00092 : .00055);
          p.z -= lip * (.0037 * max(shape, 0.) + .001 * min(shape, 0.));
          p.yz -= cheek * shape * vec2(.0012, .00065);
        }
      }
      if (abs(photo.y + 18.) < 5.) {
        vec4 eye = texelFetch(uBones, ivec2(${FIRST + EXTRA.eye}, int(who.x)), 0);
        float blink = texelFetch(uBones, ivec2(${FIRST + EXTRA.face}, int(who.x)), 0).y;
        vec2 q = vec2(abs(uv.x - .5) - eye.x, eye.y - uv.y) * eye.zw;
        vec4 aperture = texelFetch(uBones, ivec2(${FIRST + EXTRA.lids}, int(who.x)), 0) * .001;
        float w = q.x / aperture.x, arch = max(0., 1. - w*w);
        float lid = mix(aperture.y, -aperture.z + .0013, blink) * arch + aperture.w * w;
        if (eye.x >= 0.) p.z -= arch * (.0007 * blink * exp(-q.y*q.y*24000.) + .00048 * exp(-pow(abs(q.y-lid-.0009)/.0017, 2.)));
      }
      // Grid units from the lip seam. Move both lips together so their speech gap survives.
      if (any(notEqual(expr.yzw, vec3(0.)))) {
        float x = abs(photo.x), y = photo.y;
        float corner = smoothstep(.5, 5.5, x) * (1. - smoothstep(5.5, 11., x)) * (1. - smoothstep(.5, 6., abs(y)));
        // A broad smile pulls outwards. Lifting only the lip corners gives
        // a pinched curl while the surrounding face stays expressionless.
        float joy = max(0., expr.y);
        float pull = expr.y * corner * (expr.y < 0. ? .61 : 1.);
        p.xy += vec2(sign(photo.x) * (.0028 + .0009 * joy), .0054 - .0012 * joy) * pull;
        p.z += .0017 * max(0., pull);
        float cheek = (1. - smoothstep(1., 6., abs(x - 8.))) * (1. - smoothstep(1., 9., abs(y + 11.)));
        p.yz += vec2(.002, -.0012) * cheek * (1.34 * joy + .77 * expr.w);
        float nose = (1. - smoothstep(2., 6., x)) * (1. - smoothstep(1., 5., abs(y + 6.)));
        p.y += .0013 * nose * expr.w;
        // The brow sits five rows above the eyes. A furrow draws the inner ends together.
        float ridge = smoothstep(.5, 4., x) * (1. - smoothstep(8., 13., x)) * (1. - smoothstep(.5, 4., abs(y + 23.)));
        float inner = 1. - smoothstep(4., 9., x);
        p.y += ridge * expr.z * (expr.z > 0. ? .0038 : .001 + .002 * inner);
        p.x -= sign(photo.x) * ridge * inner * .0016 * max(-expr.z, 0.);
      }
    }
    mat4 m = boneAt(bones.x) * w.x + boneAt(bones.y) * w.y + boneAt(bones.z) * w.z + boneAt(bones.w) * w.w;
    at = (m * vec4(p, 1.)).xyz / max(w.x + w.y + w.z + w.w, .01); to = normalize(mat3(m) * (n.xyz * 2. - 1.)); open = n.w;
  }`

/** Everything on the GPU for one cast: their shapes, their pictures and three versions of the mesh. */
export class Figures {
  readonly patternOffset = FIRST + EXTRA.dyeA
  readonly near: THREE.InstancedMesh; readonly mid: THREE.InstancedMesh; readonly far: THREE.InstancedMesh
  /** Bone matrices and extras, STRIDE texels a row, one row per person in the street */
  readonly bones: Float32Array<ArrayBuffer>
  private boneTex: THREE.DataTexture
  private pos: THREE.DataTexture; private nor: THREE.DataTexture; private wgt: THREE.DataTexture; private hands: THREE.DataTexture
  private pics: Pics
  private uniforms: Record<string, { value: unknown }>

  /** Only after `prepareHands`. max: people at once; bodies: different ones; heads, clothes: pictures; scale: size of the pictures */
  constructor(readonly max: number, readonly bodies: number, heads: number, clothes: number, scale = 1) {
    const H = (handSetSync = handSet())
    this.bones = new Float32Array(STRIDE * 4 * max)
    this.boneTex = new THREE.DataTexture(this.bones, STRIDE, max, THREE.RGBAFormat, THREE.FloatType)
    this.pos = new THREE.DataTexture(new Uint16Array(WIDE * HIGH * bodies * 4), WIDE, HIGH * bodies, THREE.RGBAIntegerFormat, THREE.UnsignedShortType)
    this.pos.internalFormat = 'RGBA16UI'
    this.nor = new THREE.DataTexture(new Uint8Array(WIDE * HIGH * bodies * 4), WIDE, HIGH * bodies)
    this.wgt = new THREE.DataTexture(new Uint8Array(WIDE * HIGH * bodies * 4), WIDE, HIGH * bodies)
    this.hands = new THREE.DataTexture(H.data, HAND_WIDE, H.rows * 2 * POSES, THREE.RGBAFormat, THREE.HalfFloatType)
    this.hands.needsUpdate = true
    this.pics = new Pics(heads, clothes, scale)
    this.uniforms = { uBones: { value: this.boneTex }, uPos: { value: this.pos }, uNor: { value: this.nor }, uWgt: { value: this.wgt }, uHands: { value: this.hands }, ...this.pics.uniforms }
    // The left hand needs its own copy of the points, because it hangs on another bone.
    const total = VERTS + H.count * 2, UV = new Float32Array(total * 2), B = new Float32Array(total * 4), K = new Float32Array(total), C = new Float32Array(total * 2), F = new Float32Array(total * 4)
    UV.set(uvs())
    for (const p of PARTS) for (let i = p.at; i < p.at + p.rows * p.cols; i++) { B.set(bonesAt(p, (i - p.at) % p.cols), i * 4); K[i] = p.kind }
    const hair = PARTS.find((p) => p.kind === Kind.Hair)!
    // Spare card channel: the pinna thins towards its outer rings, then
    // thickens again where the last two rings return to the skull.
    for (const ear of [partOf('earR'), partOf('earL')]) {
      const thin = [.08, .1, .14, .22, .34, .48, .64, .79, .92, 1, .9, .45, 0]
      for (let i = 0; i < ear.rows * ear.cols; i++) C[(ear.at + i) * 2] = thin[Math.floor(i / ear.cols)]
    }
    // The hand photo attribute is free on the head. Keep ears and hair off the lip chart.
    const head = partOf('head')
    for (let r = 0; r < head.rows; r++) for (let c = 0; c < head.cols; c++) F.set(mouthMorph(head.vs[r] * (HEAD_ROWS - 1), c), (head.at + r * head.cols + c) * 4)
    for (let k = 0; k < CARDS; k++) for (let r = 0; r < CARD_ROWS; r++) for (let c = 0; c < 2; c++) C.set([c, (r / (CARD_ROWS - 1)) * 0.998 + k], (hair.at + (k * CARD_ROWS + r) * 2 + c) * 2)
    for (let i = 0; i < H.count * 2; i++) { const j = i % H.count, b = BONES.indexOf(i < H.count ? 'gripR' : 'gripL'); B.set([b, b, b, b], (VERTS + i) * 4); K[VERTS + i] = Kind.Hand; F.set(H.photo.subarray(j * 4, j * 4 + 4), (VERTS + i) * 4) }
    const ats = { uv: new THREE.BufferAttribute(UV, 2), bones: new THREE.BufferAttribute(B, 4), kind: new THREE.BufferAttribute(K, 1), card: new THREE.BufferAttribute(C, 2), photo: new THREE.BufferAttribute(F, 4), position: new THREE.BufferAttribute(new Float32Array(total * 3), 3) }
    const mat = this.material(H), depth = this.depth(H)
    const make = (level: Level) => {
      const g = new THREE.BufferGeometry(), h = H[level], index = triangles(level)
      for (const [k, a] of Object.entries(ats)) g.setAttribute(k, a)
      g.setAttribute('normal', ats.position)
      g.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage))
      for (let i = 0; i < h.length; i += 3) index.push(VERTS + h[i], VERTS + h[i + 1], VERTS + h[i + 2])
      for (let i = 0; i < h.length; i += 3) index.push(VERTS + H.count + h[i], VERTS + H.count + h[i + 2], VERTS + H.count + h[i + 1])
      g.setIndex(index)
      const m = new THREE.InstancedMesh(g, mat, max)
      m.name = 'people-' + level
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.customDepthMaterial = depth
      m.renderOrder = 20 // after the ground, which is painted without looking at depth
      m.castShadow = m.receiveShadow = true
      m.frustumCulled = false
      m.count = 0
      return m
    }
    this.near = make('near'); this.mid = make('mid'); this.far = make('far')
  }

  private skin(s: { vertexShader: string; uniforms: Record<string, unknown> }) {
    Object.assign(s.uniforms, this.uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD().replace('gl_VertexID - ' + VERTS, `(gl_VertexID - ${VERTS}) % ${handSetSync!.count}`))
  }

  private material(_: HandSet) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaToCoverage: true })
    m.name = 'people'
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, env, { uHandPhoto: bodyPics.uHand, uSkinScatter: fx.uSkinScatter, uRimStrength: fx.uRimStrength })
      this.skin(s)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vAt, vCard; varying vec3 vGround, vOut, vHere; varying vec4 vPhoto; varying float vOpen, vThin; flat varying int vKind, vRow;')
        .replace('#include <beginnormal_vertex>', 'vec3 fAt, objectNormal; float fOpen; figure(fAt, objectNormal, fOpen);')
        .replace('#include <begin_vertex>', `vec3 transformed = fAt; vOpen = fOpen;
          mat4 here = modelMatrix * instanceMatrix; vGround = (here * vec4(transformed, 1.)).xyz; vOut = mat3(here) * objectNormal; vHere = fAt;
          vAt = uv; vCard = kind == ${Kind.Hand}. ? vec2(handSide, 0.) : card;
          if (kind == ${Kind.Head}. || kind == ${Kind.Cloth}.) vCard = skinChart;
          // Back-of-hand photo runs from wrist (y=.21) to fingertips (y~1), even in a fist.
          vThin = kind == ${Kind.Hand}. ? .55 * smoothstep(.5, .94, photo.y) : (kind == ${Kind.Head}. ? card.x : 0.);
          vPhoto = photo; vKind = int(kind + .5); vRow = int(who.x);`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${LAMP_GLSL}\n${FRAG}`)
        .replace('#include <color_fragment>', COLOR)
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          // Skin IOR ~1.4. Share its normal-incidence reflectance across
          // analytic lights, rectangular emitters and the environment.
          material.specularColor = mix(material.specularColor, vec3(.028), pSkin);
          material.specularColorBlended = mix(material.specularColorBlended, vec3(.028), pSkin);`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += lampLight(vGround, normalize(vOut) * faceDirection) * BRDF_Lambert(material.diffuseColor);')
        .replace('#include <aomap_fragment>', `
          // The skin charts already contain the creases and cavities. Let bounced
          // light wrap across these features instead of applying their full
          // geometric occlusion a second time. No fill without incident light.
          float tissue = max(pSkin, pOrbit * .65) * min(1., uSkinScatter);
          float ambient = mix(pOpen, sqrt(max(pOpen, 0.)), .76 * tissue);
          reflectedLight.indirectDiffuse *= ambient;
          reflectedLight.indirectSpecular *= pOpen * pOpen * pGloss;
          #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_PMREM)
            if (tissue > 0.) {
              vec3 bounce = getIBLIrradiance(normalize(geometryNormal + .65 * geometryViewDir));
              vec3 wrapLight = max(bounce - irradiance * .52, vec3(0.));
              reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseContribution) * wrapLight
                * vec3(.34,.30,.27) * tissue * ambient;
            }
          #endif
          // Reserve the surface reflection on entry and exit. Environment
          // diffuse already accounts for reflection in the scattering integral.
          reflectedLight.directDiffuse *= mix(1., pOpen, .45) * (1. - .055 * pSkin);
          reflectedLight.indirectSpecular += pCatch * pOpen * irradiance * RECIPROCAL_PI;`)
        .replace('#include <emissivemap_fragment>', '')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
        .replace('#include <normal_fragment_maps>', NORMAL)
    }
    m.customProgramCacheKey = () => 'people'
    return m
  }
  private depth(_: HandSet) {
    const m = new THREE.MeshDepthMaterial()
    m.onBeforeCompile = (s) => {
      this.skin(s)
      // Locks of hair are too fine for the shadow map; the head below them casts the shadow.
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed, fTo; float fOpen; figure(transformed, fTo, fOpen); if (kind == ${Kind.Hair}.) transformed = vec3(0.);`)
    }
    m.customProgramCacheKey = () => 'people-depth'
    return m
  }

  /** Put a body into a place of the table. */
  setBody(l: number, b: Dyed) {
    const s = shape(b), P = this.pos.image.data as Uint16Array, N = this.nor.image.data as Uint8Array, W = this.wgt.image.data as Uint8Array, from = l * WIDE * HIGH
    for (let i = 0; i < VERTS; i++) {
      const o = (from + i) * 4
      for (let k = 0; k < 3; k++) { P[o + k] = Math.round(((s.position[i * 3 + k] - LOW[k]) / SPAN) * 65535); N[o + k] = Math.round((s.normal[i * 3 + k] * 0.5 + 0.5) * 255) }
      N[o + 3] = Math.round(Math.max(0, Math.min(1, s.open[i])) * 255)
      for (let k = 0; k < 4; k++) W[o + k] = Math.round(s.weight[i * 4 + k] * 255)
    }
    this.pos.needsUpdate = this.nor.needsUpdate = this.wgt.needsUpdate = true
  }
  /** Paint pictures into their layers. */
  async load(gl: THREE.WebGLRenderer, heads: string[], clothes: string[], wanted = () => true) { await this.pics.load(gl, heads, clothes, image, wanted) }

  /** Send this frame's bones and placements. */
  flush() {
    this.boneTex.needsUpdate = true
    for (const m of [this.near, this.mid, this.far]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.who.needsUpdate = true; m.visible = m.count > 0 }
  }
  /** Bytes on the graphics card, pictures with their smaller copies. */
  get bytes() { return this.pics.bytes + WIDE * HIGH * this.bodies * 16 + this.bones.byteLength + (this.hands.image.data as Uint16Array).byteLength }
  dispose() { for (const m of [this.near, this.mid, this.far]) { m.geometry.dispose(); m.dispose() } this.near.customDepthMaterial?.dispose(); (this.near.material as THREE.Material).dispose(); for (const t of [this.boneTex, this.pos, this.nor, this.wgt, this.hands]) t.dispose(); this.pics.dispose() }
}

const FRAG = /* glsl */ `
  uniform float uSkinScatter, uWetness;
  uniform vec3 uSunDir;
  varying float vThin;
  uniform sampler2D uPores, uIris;
  uniform highp sampler2D uBones; uniform highp sampler2DArray uHeadY, uHeadC, uClothY, uClothC, uHandPhoto;
  varying vec2 vAt, vCard; varying vec3 vGround, vOut, vHere; varying vec4 vPhoto; varying float vOpen; flat varying int vKind, vRow;
  /** Set once per pixel: roughness, openness to the sky, share of skin, relief height scale, wetness of the eye, where to read the picture */
  float pRough, pOpen, pSkin, pAmp, pWet, pGloss; vec2 pAt, pEye; float pLayer, pPore, pOrbit;
  float pCatch, pLidHeight; vec2 pWeave;
  float bell(float d, float width) { float x = d / width; return exp(-x*x); }
  vec4 about(int k) { return texelFetch(uBones, ivec2(${FIRST} + k, vRow), 0); }
  vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  /** Brightness is kept in full size, colour in half */
  vec3 unmix(float y, vec2 c) { c = (c - .50196) * 2.; float t = y - c.y * .5, g = c.y + t, b = t - c.x * .5; return lin(clamp(vec3(b + c.x, g, b), 0., 1.)); }
  float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + 1.), f.x), f.y); }
  // Centred grain in the material's chart. Let unresolved detail average back to zero.
  float grain(vec2 p) {
    vec2 span = fwidth(p);
    return (soft(p) - .5) * (1. - smoothstep(.32, .95, max(span.x, span.y)));
  }
  /** Stripe of width w (share of a period) round 0, softened by the size of a pixel */
  float band(float x, float w) { float d = abs(fract(x + .5) - .5), e = fwidth(x) * .75 + .02; return (1. - smoothstep(w * .5 - e, w * .5 + e, d)) * (1. - smoothstep(.35, .9, fwidth(x))) + w * smoothstep(.35, .9, fwidth(x)); }
  /** Woven and printed patterns, multiplied onto cloth. p in metres. Whole part: which one, fraction: its size. */
  vec3 pattern(float id, vec2 p) {
    int n = int(id); float s = mix(.6, 1.5, fract(id)); if (n == 0) return vec3(1.);
    p /= s;
    if (n == 1) return vec3(mix(1., .62, band(p.x / .016, .3)));                                                     // narrow stripes
    if (n == 2) { float a = band(p.x / .022, .5), b = band(p.y / .022, .5); return vec3(1. - .3 * a - .3 * b); }         // gingham
    if (n == 3) { float a = band(p.x / .075, .42), b = band(p.y / .075, .42), c = band(p.x / .075 + .5, .05), d = band(p.y / .075 + .5, .05); return mix(vec3(1.), vec3(.28, .26, .3), (a + b) * .45) + vec3(.55, .5, .38) * max(c, d); } // plaid
    if (n == 4) return vec3(mix(1., .35, band(p.y / .034, .5)));                                                     // sailor stripes
    if (n == 5) { vec2 q = p / .055; q.x += .5 * mod(floor(q.y), 2.); vec2 i = floor(q), f = fract(q) - .5; float a = atan(f.y, f.x), r = length(f) * (1.35 - .35 * cos(a * 5. + hash2(i) * 6.)); float e = fwidth(q.x) + .02; return mix(vec3(1.), vec3(2.6, 2.4, 1.9), (1. - smoothstep(.26 - e, .26 + e, r)) * smoothstep(.07 - e, .07 + e, length(f)) * (1. - smoothstep(.5, 1.5, e * 8.))); } // printed flowers
    if (n == 6) { vec2 q = p / .028; q.x += .5 * mod(floor(q.y), 2.); float e = fwidth(q.x) + .04; return mix(vec3(1.), vec3(2.4), 1. - smoothstep(.16 - e, .16 + e, length(fract(q) - .5))); } // dots
    if (n == 7) return vec3(.82 + .36 * soft(p * 420.) * (1. - smoothstep(.3, 1., fwidth(p.x) * 420.)) + .18 * smoothstep(.3, 1., fwidth(p.x) * 420.)); // melange
    if (n == 8) { float a = .5 + .5 * sin(p.x * 900.), b = .5 + .5 * sin(p.y * 640. + abs(sin(p.x * 450.)) * 3.); return vec3(1. - .28 * a * b * (1. - smoothstep(.4, 1.6, fwidth(p.x) * 900.))); } // knit
    if (n == 9) { float y = p.y / .11; return mix(vec3(1.), vec3(1.9, 1.5, .7), band(y, .1) + .6 * band(y + .13, .04)); } // borders
    return vec3(1.);
  }
  vec3 headPic(vec2 at, out vec4 c) { c = texture(uHeadC, vec3(at, pLayer)); return unmix(texture(uHeadY, vec3(at, pLayer)).r, c.xy); }
  vec3 clothPic(vec2 at, out vec4 c) { c = texture(uClothC, vec3(at, pLayer)); return unmix(texture(uClothY, vec3(at, pLayer)).r, c.xy); }`

const COLOR = /* glsl */ `
  pRough = .9; pOpen = vOpen; pSkin = 0.; pAmp = 0.; pWet = 0.; pGloss = .5; pAt = vAt; pEye = vec2(0.);
  vec4 aWho = about(${EXTRA.who});
  // Fade in and out grain by grain, so nobody pops into view.
  if (aWho.y < .999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) > aWho.y) discard;
  float cover = 1.; pPore = 0.; pOrbit = 0.; pCatch = 0.; pLidHeight = 0.; pWeave = vec2(0.);
  if (vKind == ${Kind.Head} || vKind == ${Kind.Hair}) {
    pLayer = aWho.x; vec4 c;
    if (vKind == ${Kind.Hair}) {
      // Single fine flyaways over the photographed mass of hair.
      float k = floor(vCard.y), t = fract(vCard.y);
      float h1 = hash(k), h2 = hash(k * 7.);
      cover = (1. - smoothstep(.08, .5, abs(vCard.x - .5))) * (1. - smoothstep(.6, 1., t));
      diffuseColor.rgb = headPic(pAt, c) * (.82 + .36 * h1);
      vec3 dye = about(${EXTRA.hair}).rgb; diffuseColor.rgb *= dye / (1. + max(0., max(dye.r, max(dye.g, dye.b)) - 1.) * dot(diffuseColor.rgb, vec3(.3, .6, .1)) * 2.2);
      pRough = .48 + .16 * h2; pGloss = .65; pOpen *= .78 + .22 * h2;
    } else {
      vec4 e = about(${EXTRA.eye}), f = about(${EXTRA.face}), h = about(${EXTRA.hair}), expr = about(${EXTRA.mouth});
      vec2 q = vec2((abs(vAt.x - .5) - e.x) * e.z, (e.y - vAt.y) * e.w); float side = sign(vAt.x - .5);
      // The seam stretches as the jaw drops. Pull the photographed lips back
      // to the rim and shade the newly exposed area in the same grid space.
      float speech = expr.x, cavity = 0.; vec3 inside = vec3(0.);
      float mouthEdge = clamp(.55 * fwidth(vPhoto.y), .06, 1.);
      if (speech > 0. && vAt.y < .84 && abs(vPhoto.x) < 6. && abs(vPhoto.y) < 2.7) {
        float shape = about(${EXTRA.fixation}).y, purse = max(shape, 0.);
        float x = vPhoto.x / (6. - .95 * purse), y = vPhoto.y, span = max(0., 1. - x * x);
        float gap = (.69 + .09 * shape) * speech * span, edge = mouthEdge;
        cavity = (1. - smoothstep(gap - edge, gap + edge, abs(y))) * smoothstep(0., edge, gap);
        pAt.y -= sign(y) * min(abs(y), gap * .8) * (1. - smoothstep(.7, 2.7, abs(y))) * ${(partOf('head').chart[3] - 2 * GUTTER) / ((HEAD_ROWS - 1) * PICS.head[1])};
        if (cavity > 0.) {
          float depth = y / max(.05, gap);
          float tongue = smoothstep(.14, .78, depth - .48*x*x) * span * (1. - .48*purse);
          inside = mix(vec3(.022, .004, .006), vec3(.18, .036, .043), tongue);
          // Measure the incisors from the upper rim so they stay high as the jaw drops.
          float spread = max(-shape, 0.);
          float rim = y + gap, width = .265 + .145*spread - .11*purse - .17*x*x;
          float incisors = (1. - smoothstep(width-edge, width+edge, rim))
            * smoothstep(.08, .39, gap) * span * (1. - .73*purse);
          float enamel = (.57 + .43*smoothstep(0., .18, rim)) * (1. - .16*bell(x, .05));
          inside = mix(inside, vec3(.52, .45, .39) * enamel * (1. + .24*spread), incisors);
          inside *= (.52 + .48*span) * (1. - .34*smoothstep(.72, 1., abs(depth)));
        }
      }
      diffuseColor.rgb = headPic(pAt, c);
      float hairy = 1. - smoothstep(.12, .36, c.z);
      // Reconstruct the complete palpebral opening, including the closed lid.
      // Using a continuous skin field means no lash or iris texel travels with it.
      float aa = clamp(.42 * length(fwidth(q)), .00012, .002);
      vec2 qx = dFdx(q), qy = dFdy(q);
      if (e.x >= 0. && abs(q.x) < .023 && abs(q.y) < .014 && vAt.y < .84) {
        vec4 lids = about(${EXTRA.lids}) * .001, optics = about(${EXTRA.iris});
        float variation = hash(e.x * 813. + side) - .5;
        // Taper the margins into the canthi without moving either corner
        // or changing the measured aperture at the pupil.
        float w = q.x / lids.x, arch = max(0., 1. - w*w) * (1. - .12*w*w);
        // The nasal corner sits below the pupil; the upper apex is slightly
        // nasal and the lower apex is temporal. Keep closure continuous.
        float slope = (lids.w + .00062)*w - .0021 + .00045*w*w;
        float nearTarget = about(${EXTRA.fixation}).x;
        // The lid follows a downward saccade less than the pupil. Leave a
        // little more lower iris visible when reading at close range.
        float down = max(0., -f.w);
        float bottom = slope + arch * (.0021 - lids.z - .00092*w + .00165*expr.w + .00136*f.y + .00112*max(0.,expr.y) + .00056*f.w - .00052*down);
        float neutral = slope + arch * (.0021 + lids.y - optics.z*.001*w + .00082*variation);
        float relax = .00032 + .00075 * smoothstep(.0037, .0054, lids.y);
        float top = mix(neutral + arch * (-relax - .0016*expr.w + .0014*f.w - .00055*nearTarget), bottom, f.y);
        float outer = 1. - smoothstep(.91, 1.04, abs(w));
        float a = top - q.y, b = q.y - bottom;
        // Integrate both margins across the pixel. Their coverage cancels at closure.
        float edge = 1.12*aa + .00044;
        pWet = max(0., smoothstep(-edge, edge, a) - smoothstep(-edge, edge, -b)) * outer;
        // Keep the original tear trough, fold, freckles, makeup and smile
        // lines. Replace only the old iris and lash bed under the moving lid.
        float upperBed = max(max(top, neutral), .0033 + .002*arch) + .0021*f.y;
        float bed = max(q.y - upperBed, -q.y - lids.z);
        pOrbit = (1. - smoothstep(.0018, .0056, bed)) * (1. - smoothstep(.98, 1.31, abs(w)));
        vec2 center = vec2(.5 + side * e.x, e.y);
        vec3 sampleAt = vec3(center + vec2(.86*side*q.x,.0095 + .18*q.y)/e.zw,pLayer);
        vec3 lidSkin = unmix(textureLod(uHeadY,sampleAt,2.).r, textureLod(uHeadC,sampleAt,1.).xy);
        float crease = q.y - mix(neutral + optics.x*.001*(.4 + .6*arch), slope + .002 + .0029*arch, f.y);
        float fold = bell(crease, .00077 + .0005*f.y + .3*aa) * outer * (1. - .89*f.y);
        float roll = bell(a + .00165, .0014 + .0011*f.y) * outer;
        float rim = bell(b + .00075, .0008 + .32*aa) * outer;
        pLidHeight = .00034*roll + .00021*rim - .0002*fold;
        // The two strips for each eye run from the nasal to the outer corner,
        // away from the aperture. Sample the live margins even during a blink.
        // Use the rest-space footprint across the two strip boundaries.
        float level = clamp(log2(max(.00016,aa*1.9)/.00016),0.,4.);
        float col = .15 * (clamp(w,-.99,.99) + 1.) + (side < 0. ? 0. : .3);
        float upper = textureLod(uHeadC,vec3(col,clamp(-a*10.,.002,.097),pLayer),level).w - .50196;
        float lower = textureLod(uHeadC,vec3(col,.1+clamp(-b*10.,.002,.097),pLayer),level).w - .50196;
        float margin = (upper * (1.-.84*f.y)*smoothstep(-aa,aa,-a) + lower*smoothstep(-aa,aa,-b)) * outer;
        pLidHeight += .00023 * margin;
        // A soft lash line with uneven tapered groups, rotating down as the eye shuts.
        float fringe = f.y < .5 ? -a : a;
        float strand = (q.x - (.22 + .46*w)*fringe) * 950. + variation + .34*soft(vec2(q.x*570.,side));
        float randomness = hash(floor(strand) + side*8.);
        float lengthMask = 1. - smoothstep(.00035, .001 + .0012*randomness, abs(fringe));
        float hairs = bell(fract(strand) - .5, .13 + aa*400.) * lengthMask * smoothstep(-aa, aa, fringe) * abs(1. - 2.*f.y);
        float lash = (.72*bell(a + .00035, .00085 + aa*.59) + .42*hairs*(1. - smoothstep(.0002,.00065,aa))) * outer * smoothstep(-1.,-.42,w);
        vec3 skin = lidSkin * vec3(.97,.91,.89) * (1. - .36*fold - .17*rim + .13*roll - .2*bell(a,.0017)*outer);
        skin *= 1. + min(.19,1.26*margin);
        skin = mix(skin, lidSkin * vec3(.06,.029,.022), min(.96,lash));
        diffuseColor.rgb = mix(diffuseColor.rgb, skin, pOrbit);
        hairy *= 1. - pOrbit; c.z = mix(c.z, .5, pOrbit);
        // q.x is measured outwards from the bridge on both sides. A near
        // fixation therefore pulls both pupils in the same chart direction.
        pEye = q - vec2(side * f.z * .0039 - .0032 * nearTarget, f.w * .0031 - .00155*down) - vec2(-.00039,.00028);
        float radius = length(pEye), irisRadius = optics.y*.001, r = radius / irisRadius;
        float pupil = .355 + .065*optics.w + .04*down;
        float radial = r < pupil ? .30/pupil : (.30 + .70*(r-pupil)/(1.-pupil)) / max(r,.001);
        vec2 orient = vec2(side, 1.) * (.5 / irisRadius);
        vec3 iris = textureGrad(uIris, .5 + pEye * radial * orient, qx * orient, qy * orient).rgb;
        vec3 pigment = mix(vec3(.64,.83,.69), vec3(.19,.125,.11), optics.w);
        iris = mix(iris, vec3(dot(iris, vec3(.28,.57,.15))), .31) * pigment;
        // Let light through the lower stroma, retaining the dark pupil and
        // a narrow limbal ring just inside the chart's original radius.
        float stroma = smoothstep(pupil-.03,pupil+.11,r);
        iris *= .77 + stroma * (.18 + .36*smoothstep(-.002,.0035,-pEye.y));
        iris *= 1. - .49*smoothstep(.81,.96,r);
        vec3 white = mix(vec3(.43,.412,.39), vec3(.21,.156,.14), smoothstep(.33,1.,abs(w)));
        // The translucent sclera picks up a little of the dark limbus.
        white *= .88 + .12*smoothstep(0.,.0022,radius-irisRadius);
        float duct = 1. - smoothstep(-.84,-.63,w + b*24.);
        white = mix(white, lidSkin * vec3(.81,.37,.38), duct);
        float limbus = .00026 + aa;
        vec3 eyeColor = mix(iris, white, smoothstep(irisRadius-limbus,irisRadius+limbus,radius));
        // The socket already shades the globe. Confine contact shadows to
        // the lid edges so the sclera stays legible in a narrow aperture.
        eyeColor *= (.46 + .54*smoothstep(-.00035,.0036,a)) * (.79 + .21*smoothstep(-.0002,.00165,b));
        // Shared upper light reflected by the two corneas. The tear film along
        // the lower lid catches a narrower glint. Both vanish behind the lids.
        vec3 V = normalize(vViewPosition), X = dFdx(-vViewPosition), Y = dFdy(-vViewPosition);
        float handed = sign(qx.x*qy.y-qx.y*qy.x);
        vec3 baseX = (X*qy.y-Y*qx.y)*side*handed, baseY = (Y*qx.x-X*qy.x)*handed;
        // Use the smooth socket normal so the reflection can cross mesh edges.
        vec3 socket = normalize(vNormal);
        baseX -= socket*dot(socket,baseX);
        baseY -= socket*dot(socket,baseY);
        vec3 tangent = baseX / max(length(baseX),1.e-12);
        vec3 up = baseY / max(length(baseY),1.e-12);
        // The centre of corneal curvature travels less than the iris as the
        // eye rotates. Project the same key and view into each eye's frame.
        vec3 key = mat3(viewMatrix) * uSunDir;
        vec2 glint = vec2(side,1.) * mix(pEye,q,.32)
          - vec2(.0031*dot(key,tangent) + .0013*dot(V,tangent), .00065 + .00185*dot(key,up) + .001*dot(V,up));
        // Broad sky reflection over the pupil, broken by the upper lashes.
        float window = bell(length(glint*vec2(.39,1.)),.00104 + .14*aa);
        float skyline = .74 + .26*band((glint.x+.32*glint.y)*1270.,.77);
        float catchWidth = length(vec2(.00067,.72*aa));
        // Conserve the area of the point reflection and the width of the tear line as they blur.
        float catchScale = .00067 / catchWidth;
        pCatch = pWet * smoothstep(0.,.0016,a) * (1.-.41*down) * (.72*catchScale*catchScale*bell(length(glint),catchWidth)
          + .074*skyline*window + (.095+.1*duct)*bell(b-.00029,.0002+aa)*arch*(.0002/(.0002+aa)));
        diffuseColor.rgb = mix(diffuseColor.rgb, eyeColor, pWet);
      }
      if (vAt.y < .845 || vAt.x > .13) {
        // Fair hair out of a dark picture: the shine must not go up with the rest.
        float most = max(h.r, max(h.g, h.b)), l = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb *= mix(vec3(1.), h.rgb / (1. + max(0., most - 1.) * l * 2.2), hairy);
      }
      pSkin = smoothstep(.2, .42, c.z) * (1. - pWet);
      diffuseColor.rgb *= mix(vec3(1.), pow(vec3(1. + aWho.w), vec3(.8, 1., 1.15)), pSkin);
      float tZone = bell(vPhoto.x, 3.5) * bell(vPhoto.y + 11., 11.);
      pPore = (texture(uPores, vAt * e.zw * 20.).r - .5) * (.62 + .3*tZone - .26*pOrbit);
      diffuseColor.rgb *= 1. + vec3(.22,.31,.35) * pPore * pSkin;
      // Vary blood tone and oil film independently on the cheeks and brow.
      // Centre both variations on the photographed complexion and filter
      // them in the rest chart so small details fall away with distance.
      vec2 dermis = vCard + vec2(.037,.013)*pLayer;
      float patchiness = grain(vCard * 84.) * (1. - pOrbit);
      float cheek = bell(abs(vPhoto.x)-8., 4.6) * bell(q.y+.022, .017);
      float brow = bell(vPhoto.x, 9.) * bell(q.y-.036, .018);
      float exposedSkin = (cheek + brow) * (1. - pOrbit);
      float flush = (.65*patchiness + grain(dermis * 263.)) * exposedSkin;
      diffuseColor.rgb *= 1. + vec3(.063,-.043,-.063) * flush * pSkin;
      float film = exposedSkin * (.027 + .105*grain(dermis * 154.));
      pRough = mix(.7, clamp(.61 - .09*tZone - .19*pPore + .10*patchiness - film, .46, .74), pSkin);
      pRough = mix(pRough, .29, pWet);
      pGloss = mix(mix(.4, .76, pSkin), .26, pWet);
      if (e.x < 0. && abs(q.y) < .02 && vAt.y < .84) {
        // Keep the underlying eyeball's bulge from catching two identical
        // bright reflections in the photographed sunglasses.
        float lens = 1. - smoothstep(.72, 1., length(vec2((abs(vAt.x-.5)+e.x)*e.z/.028, q.y/.020)));
        pGloss = mix(pGloss, .09, lens); pRough = mix(pRough, .62, lens);
      }
      pAmp = mix(.0013, .00034, pSkin) * (1. - pWet) * (1. - pOrbit);
      diffuseColor.rgb = mix(diffuseColor.rgb, inside, cavity);
      pSkin *= 1. - cavity; pAmp *= 1. - cavity; pGloss *= 1. - cavity; pOpen *= 1. - .45 * cavity;
    }
  } else if (vKind == ${Kind.Cloth} || vKind == ${Kind.Shoe}) {
    pLayer = aWho.z; vec4 c; diffuseColor.rgb = clothPic(vAt, c);
    if (vKind == ${Kind.Cloth}) {
      // Smooth the half-resolution skin matte in atlas space without blurring the weave or dye.
      vec2 d = .68 / vec2(textureSize(uClothC, 0).xy);
      vec2 t = vec2(d.x, -d.y);
      c.w = .2 * (c.w + texture(uClothC, vec3(vAt+d, pLayer)).w + texture(uClothC, vec3(vAt-d, pLayer)).w
        + texture(uClothC, vec3(vAt+t, pLayer)).w + texture(uClothC, vec3(vAt-t, pLayer)).w);
    }
    vec4 a = about(${EXTRA.dyeA}), b = about(${EXTRA.dyeB}), sk = about(${EXTRA.skin});
    float up = smoothstep(.56, .9, c.z), low = smoothstep(.44, .1, c.z); vec2 p = vAt * vec2(1.7, 1.06);
    diffuseColor.rgb *= mix(vec3(1.), a.rgb * pattern(a.w, p), up) * mix(vec3(1.), b.rgb * pattern(b.w, p), low);
    diffuseColor.rgb *= mix(vec3(1.), sk.rgb, c.w);
    pSkin = c.w; pRough = mix(mix(.92, sk.w, up), .65 + .13*grain(p*58.), pSkin); pAmp = mix(.0042, .001, pSkin); pGloss = mix(.5, .74, pSkin);
    if (vKind == ${Kind.Shoe}) { pRough = mix(.55, .5, pSkin); pAmp = .0026; pGloss = 1.; }
    else {
      // A skin-to-shirt brightness jump would otherwise emboss the matte edge.
      pAmp *= 1. - 3.2*pSkin*(1. - pSkin);
      ${FABRIC}
    }
  } else if (vKind == ${Kind.Hand}) {
    // Light and dark of a pictured hand on the colour of this person's skin.
    float palmar = smoothstep(.15, -.3, vCard.x);
    vec3 back = textureGrad(uHandPhoto, vec3(vPhoto.xy, 0.), dFdx(vPhoto.xy), dFdy(vPhoto.xy)).rgb / vec3(.5866, .2573, .144), inner = textureGrad(uHandPhoto, vec3(vPhoto.zw, 1.), dFdx(vPhoto.zw), dFdy(vPhoto.zw)).rgb / vec3(.6601, .2894, .1788);
    vec3 shot = mix(back, inner * 1.05, palmar); if (dot(shot, vec3(1.)) < .05) shot = vec3(1.);
    diffuseColor.rgb = about(${EXTRA.hand}).rgb * mix(vec3(1.), shot, .85); pSkin = 1.;
    pRough = .61 + .055*palmar + .11*grain(vPhoto.xy*12.); pGloss = .74;
  } else if (vKind == ${Kind.Phone}) { diffuseColor.rgb = vec3(.012); pRough = .18; pGloss = 1.; }
  else {
    vec4 s = about(${EXTRA.stole}); vec2 p = vAt * (vKind == ${Kind.Mask} ? vec2(.14, .1) : vec2(.36, 1.5));
    pRough = .95;
    if (vKind == ${Kind.Mask}) diffuseColor.rgb = s.rgb * (.93 + .07 * sin(vAt.y * 25.));
    else if (vKind == ${Kind.Wrap}) {
      p = vAt * vec2(.51,.13);
      float stitch = bell(vAt.y - .912, .009) * band(p.x * 355., .6);
      float phase = (vAt.x - .5)*6.283185;
      float pleat = sin(vAt.y*17.9 + 3.*sin(phase) + 5.*cos(phase) + 1.1*cos(3.*phase + 2.1*vAt.y));
      diffuseColor.rgb = about(${EXTRA.hair}).rgb * vec3(.54,.50,.46) * (.98 + .065*pleat + .11*stitch + .09*grain(p*vec2(180.,40.)));
      ${FABRIC}
    }
    else {
      // Long folds, uneven yarn and a tighter band at each end of the wrap.
      float fold = grain(p * vec2(60., 14.)), yarn = grain(p * vec2(190., 68.));
      float rib = band(p.x * 100. + .12 * sin(p.y * 19.) + .3 * soft(p * vec2(24., 12.)), .34) - .34;
      float endDist = min(p.y, 1.5 - p.y), blur = .5 * fwidth(p.y) + .001;
      float hem = 1. - smoothstep(.016 - blur, .016 + blur, endDist);
      float seam = (1. - smoothstep(.0006, .0006 + blur, abs(endDist - .014))) * min(1., .0015 / blur);
      float stitch = band(p.x / .005, .6);
      diffuseColor.rgb = s.rgb * pattern(s.w, p) * (.97 + .28 * fold + .18 * yarn - .13 * rib - .09 * hem + seam * (.24 * stitch - .21));
      pRough = .92 + .08 * yarn + .04 * rib;
      ${FABRIC}
    }
  }
  // The head atlas repeats the underside of the beard down its last rings.
  // Fade below the jaw into the actor's linear skin tone on BOTH charts.
  // Leave the nape under long hair, and dyed parts of the collar, intact.
  float neck = 0., below = vPhoto.y - ${CHIN_ROW - MOUTH_ROW}.;
  if (vKind == ${Kind.Head}) {
    // The foreshortened underside samples the dark hair matte even on
    // clean-shaven charts. Fade it out before the upright neck begins.
    // At the collar carry the match farther around each side on bare skin.
    float flank = pSkin * smoothstep(4.,6.,below);
    neck = smoothstep(.36, 3.2, below) * (1. - smoothstep(16. + 4.*flank, 22., abs(vPhoto.x)));
    if (about(${EXTRA.hair}).w < -.5) {
      neck = 0.;
      diffuseColor.rgb = mix(diffuseColor.rgb,about(${EXTRA.hair}).rgb * vec3(.5,.46,.42),smoothstep(.15,2.4,below));
    }
  } else if (vKind == ${Kind.Cloth} && vAt.x < .625) {
    neck = pSkin * (1. - smoothstep(.055, .115, vAt.y));
  }
  if (neck > 0.) {
    // Both charts use the same rest-space skin. Stretch a coarser sample
    // across the throat for shallow transverse folds with filtered relief.
    float pore = texture(uPores, vCard * 20.).r - .5;
    float mottling = soft(vCard * 95.) - .5;
    float folds = texture(uPores, vCard * vec2(1.3,4.)).r - .5;
    vec3 tone = about(${EXTRA.hand}).rgb * vec3(.79, .76, .74);
    if (vKind == ${Kind.Head}) {
      // The slight hollow inside each tendon fades before the collar overlap.
      float ridge = abs(vPhoto.x) - (22.5 - 2.*below);
      tone *= 1. + (.052*bell(ridge,2.2) - .074*bell(ridge+3.1,2.8)) * (1. - smoothstep(4.,6.,below));
    }
    tone *= 1. + .2*pore + .16*folds + vec3(.054,.103,.124)*mottling;
    diffuseColor.rgb = mix(diffuseColor.rgb, tone, neck);
    pSkin = mix(pSkin, 1., neck); pRough = mix(pRough, .63 - .13*pore + .08*mottling - .04*folds, neck);
    pGloss = mix(pGloss, .72, neck); pAmp *= 1. - neck; pPore = mix(pPore, .62*pore + .48*folds, neck);
  }
  // Follow the cloth chart as the actor moves. Horizontal folds catch more
  // rain; splashes soak hems and shoes. Keep skin, glasses and eyes separate.
  if (uWetness > 0. && (vKind == ${Kind.Cloth} || vKind == ${Kind.Shoe} || vKind == ${Kind.Wrap} || vKind == ${Kind.Stole})) {
    float exposed = smoothstep(-.25, .75, vOut.y);
    float splash = 1. - smoothstep(.08, .42, vHere.y);
    float soak = saturate(.16 + .53 * exposed + .55 * splash + .32 * (soft(vAt * vec2(17.,8.)) - .5));
    float wet = soak * uWetness * (1. - pSkin);
    diffuseColor.rgb *= 1. - wet * (vKind == ${Kind.Shoe} ? .26 : .4);
    pRough = mix(pRough, min(pRough, vKind == ${Kind.Shoe} ? .22 : .54), wet);
    pGloss = mix(pGloss, 1., wet);
  }
  diffuseColor.a = cover;
  if (cover < .08) discard;`

/** Folds, seams and strands: darker in the picture means deeper. Read a whole texel apart, or a pixel where that is more. */
const NORMAL = /* glsl */ `#include <normal_fragment_maps>
  // A lock is lit like the head it lies on, whichever way it is seen.
  if (vKind == ${Kind.Hair}) normal = normalize(vNormal);
  if (vKind == ${Kind.Stole}) {
    float grazing = 1. - saturate(dot(normal, normalize(vViewPosition)));
    diffuseColor.rgb += .085 * sqrt(diffuseColor.rgb) * grazing * grazing;
  }
  if (pAmp > 0. && vKind != ${Kind.Hair}) {
    vec2 size = vKind == ${Kind.Head} ? vec2(${PICS.head.join(', ')}) : vec2(${PICS.cloth.join(', ')}), dx = dFdx(vAt), dy = dFdy(vAt);
    float gx = max(1., 1.6 / max(length(dx * size), 1e-4)), gy = max(1., 1.6 / max(length(dy * size), 1e-4)); dx *= gx; dy *= gy;
    vec3 a = vec3(pAt + dx, pLayer), b = vec3(pAt - dx, pLayer), c = vec3(pAt + dy, pLayer), d = vec3(pAt - dy, pLayer);
    vec2 dh = vKind == ${Kind.Head} ? vec2(texture(uHeadY, a).r - texture(uHeadY, b).r, texture(uHeadY, c).r - texture(uHeadY, d).r) : vec2(texture(uClothY, a).r - texture(uClothY, b).r, texture(uClothY, c).r - texture(uClothY, d).r);
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); dh *= pAmp * .5 / vec2(gx, gy);
    // Hard edges between colours are not cliffs.
    dh = clamp(dh, -.5 * vec2(length(sx), length(sy)), .5 * vec2(length(sx), length(sy)));
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
  }
  if (vKind == ${Kind.Head} || vKind == ${Kind.Cloth} || vKind == ${Kind.Wrap} || vKind == ${Kind.Stole}) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
    float relief = pPore * .00017 + pLidHeight;
    vec2 limit = .09 * vec2(length(sx), length(sy));
    vec2 dh = vec2(dFdx(relief), dFdy(relief)) * pSkin + clamp(pWeave, -limit, limit);
    if (abs(det) > 1.e-14) normal = normalize(normal - (dh.x*r1 + dh.y*r2) / det);
  }
  if (pWet > 0.) {
    // The cornea bulges out of the eyeball.
    vec2 q = vec2(pEye.x * sign(vAt.x - .5), pEye.y) * 52.; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec2 u = dFdx(vAt), v = dFdy(vAt);
    vec3 r1 = cross(sy, normal), r2 = cross(normal, sx), T = r1 * u.x + r2 * v.x, B = -(r1 * u.y + r2 * v.y);
    normal = normalize(normal + (normalize(T) * q.x + normalize(B) * q.y) * .8 * pWet);
  }`

/** Scatter incident diffuse light only, leaving the full-resolution albedo and surface highlights intact. */
const LIGHT = /* glsl */ `
  ${RIM}
  uniform float uRimStrength;
  void RE_Direct_People(const in IncidentLight l, const in vec3 p, const in vec3 N, const in vec3 V, const in vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
    float nl = dot(N, l.direction);
    vec3 d = vec3(saturate(nl));
    float scatter = clamp(uSkinScatter, 0., 2.) * pSkin;
    if (scatter > 0.) {
      // Average max(0, nl) over +/- w and normalize its integral over
      // all light directions. Red diffuses furthest across the terminator.
      vec3 w = vec3(.46, .26, .18) * (vKind == ${Kind.Head} ? 1. : .7);
      vec3 edge = max(w - abs(nl), vec3(0.));
      vec3 soft = (d + edge * edge / (4. * w)) / (1. + w * w / 3.);
      d = mix(d, soft, scatter * (.94 - .22 * scatter));
      // Transfer a fraction of the front lobe to the opposite hemisphere.
      // Both lobes receive the same light attenuation and shadow visibility.
      vec3 through = vec3(.14, .042, .021) * (vThin * scatter);
      d = mix(d, vec3(saturate(-nl)), through);
    }
    r.directDiffuse += d * l.color * BRDF_Lambert(m.diffuseContribution);
    vec3 surface = BRDF_GGX(l.direction, V, N, m);
    if (pSkin > 0. && nl > 0.) {
      // Share a single reflection budget between dry skin and a finer oil film.
      PhysicalMaterial film = m;
      film.roughness = max(.37, m.roughness - .14);
      float share = pSkin * mix(.18, .06, smoothstep(.51, .66, m.roughness));
      surface = mix(surface, BRDF_GGX(l.direction, V, N, film), share);
    }
    r.directSpecular += pGloss * saturate(nl) * l.color * surface;
    r.directSpecular += pCatch * saturate(nl) * l.color * RECIPROCAL_PI;
    r.directSpecular += fresnelRim(N, V, l.direction, l.color, m.diffuseContribution, m.roughness,
      uRimStrength * pOpen * pGloss * (1. - pWet));
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_People`
