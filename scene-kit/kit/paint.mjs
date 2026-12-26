// New surfaces for things that exist. The shape stays, what covers it changes; works on the stage's own things, on models
// with and without a UV layout, and on animated ones.
//   { material: 'tex:metal-rusty' | './folder' | './picture.jpg', size: 1.5,  metres of one repeat
//     blend: 'over' or 'multiply' to keep the colours below and add the grain only,
//     finish: 'satin' | 'paper' | 'plaster' | 'rubber' | 'enamel' | 'steel' | 'brass',
//     colour: 0x..., rough: 0..1, metal: 0..1, amount: 0..1, bump: 0..2, part: 'name or pattern', uv: true,
//     all: true to paint the tyres, lights and seats of a vehicle too,
//     sides: { front: './front.png', back, left, right, top } }                  seen from outside; a picture covers the side, { picture, width, x, y } is a sticker in metres
import materials from './library/materials.json' with { type: 'json' }
const SIDES = ['front', 'back', 'right', 'left', 'top']
// The stage's model index excludes material entries. Resolve physical repeats
// here too, so a film and an asset preview agree when size is omitted.
export const materialRepeat = (id, library) => library.get(id)?.size?.[0] ?? materials.find(m => m.id === id)?.size[0] ?? 1
let three
const pictures = new Map()
/** Names of the parts of a model that can be painted on their own */
export const parts = (thing) => { const out = new Set(); thing.group.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) out.add(m.name || o.name || 'body') }); return [...out] }

async function picture(url, colour = false, sticker = false) {
  // A label and a repeating finish can use the same picture. Never let a label
  // clamp somebody else's tile or interpret a data map as sRGB.
  const key = `${colour}:${sticker}:${url}`
  if (!pictures.has(key)) pictures.set(key, new three.TextureLoader().loadAsync(url).then((t) => {
    t.wrapS = t.wrapT = sticker ? three.ClampToEdgeWrapping : three.RepeatWrapping
    t.anisotropy = 8
    if (colour) t.colorSpace = three.SRGBColorSpace
    return t
  }, () => { throw new Error(`There is no picture ${url.replace(/^\/film\//, './')}`) }))
  return pictures.get(key)
}
const exists = async (url) => (await fetch(url, { method: 'HEAD' })).ok

// Layer numbers need only be unique within one material. Reuse identical
// shader programs across many copies while each keeps its own transforms.
const layers = new WeakMap()
// Untinted, so the block colour remains the albedo or bare-metal reflectance.
const finishes = {
  paper: [.93, 0], plaster: [.87, 0], rubber: [.76, 0], satin: [.34, 0], enamel: [.21, 0],
  steel: [.32, 1], brass: [.27, 1],
}
export function validateFinish(look) {
  if (look.finish !== undefined && !Object.hasOwn(finishes, look.finish)) throw new Error(`Unknown finish: ${look.finish}`)
  for (const [field, upper] of [['amount', 1], ['rough', 1], ['metal', 1], ['bump', 2]]) {
    const value = look[field]
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > upper)) throw new Error(`${field} must be 0 to ${upper}`)
  }
  if (look.size !== undefined && !(Number.isFinite(look.size) && look.size > 0)) throw new Error('Material repeat size must be positive')
  if (look.finish === undefined) return look
  const [rough, metal] = finishes[look.finish]
  return { ...look, rough: look.rough ?? rough, metal: look.metal ?? metal }
}
export async function cover(thing, look, library, accept) {
  look = validateFinish(look)
  three ??= await import('/three/build/three.module.js')
  if (thing.beast) throw new Error(`${thing.id} is one of the stage's own animals; only birds, cats, goats and squirrels are; all others can be painted`)
  const { material, colour, rough, metal, amount = 1, bump = 1, part, uv = false, sides, blend = 'over' } = look, U = { pAmount: { value: amount }, pBump: { value: bump }, pTint: { value: new three.Color(colour ?? 0xffffff) } }, D = []
  let size = look.size; const placed = {}
  if (material) {
    const own = material.startsWith('tex:'), base = own ? `/tex/${material.slice(4)}` : `/film/${material.replace(/^\.\//, '')}`, one = /\.(jpe?g|png|webp)$/i.test(material)
    U.pMap = { value: await picture(one ? base : `${base}/color.jpg`, true) }; D.push('P_MAP')
    if (!one) { if (await exists(`${base}/normal.jpg`)) { U.pNormal = { value: await picture(`${base}/normal.jpg`) }; D.push('P_NORMAL') } if (await exists(`${base}/rough.jpg`)) { U.pRough = { value: await picture(`${base}/rough.jpg`) }; D.push('P_ROUGH') } }
    size ??= own ? materialRepeat(material, library) : 1
  }
  if (sides) for (const k of SIDES) if (sides[k]) { const q = typeof sides[k] === 'string' ? { picture: sides[k] } : sides[k], t = await picture(`/film/${q.picture.replace(/^\.\//, '')}`, true, true); placed[k] = [q, t]; U[`pS${k}`] = { value: t }; D.push(`P_${k.toUpperCase()}`) }
  if (!material && !sides && colour !== undefined) D.push('P_FLAT')
  if (rough !== undefined) { U.pRoughIs = { value: rough }; D.push('P_ROUGHIS') }
  if (metal !== undefined) { U.pMetalIs = { value: metal }; D.push('P_METALIS') }
  if (uv) D.push('P_UV')
  if (library.get(thing.id)?.kind === 'vehicle' && !look.all) D.push('P_BODY')
  if (blend === 'multiply') D.push('P_MULTIPLY')

  // Places are measured on the thing itself, in metres from its foot, so that the surface sticks to it however it moves.
  const g = thing.group; g.updateMatrixWorld(true); const back = new three.Matrix4().fromArray(g.matrixWorld.elements).invert(), box = new three.Box3(), list = []
  g.traverse((o) => { if (!o.isMesh) return; const m = new three.Matrix4().multiplyMatrices(back, new three.Matrix4().fromArray(o.matrixWorld.elements)); o.geometry.computeBoundingBox(); list.push([o, m, new three.Box3().copy(o.geometry.boundingBox)]) })
  // The skeleton of an animated model may stand in another size than its skin.
  if (list.some(([o]) => o.isSkinnedMesh)) { const raw = new three.Box3(); for (const [, , b] of list) raw.union(b); const r = raw.getSize(new three.Vector3()), k = Math.max(...thing.size) / thing.scale / Math.max(r.x, r.y, r.z); for (const l of list) l[1] = new three.Matrix4().makeScale(k, k, k) }
  for (const [, m, b] of list) box.union(b.clone().applyMatrix4(m))
  // A picture covers its side from edge to edge, or it is a sticker `width` metres wide with its middle at { x, y } metres from the middle of the foot.
  const span = box.getSize(new three.Vector3()); for (const [k, [q, t]] of Object.entries(placed)) { const W = k === 'right' || k === 'left' ? span.z : span.x, H = k === 'top' ? span.z : span.y, h = q.width && (q.width * t.image.height) / t.image.width; U[`pF${k}`] = { value: q.width ? new three.Vector4(W / q.width, H / h, 0.5 + (q.x ?? 0) / W, k === 'top' ? 0.5 + (q.y ?? 0) / H : (q.y ?? H / 2) / H) : new three.Vector4(1, 1, 0.5, 0.5) } }
  U.pLow = { value: box.min }; U.pSpan = { value: box.getSize(new three.Vector3()) }; U.pSize = { value: size ?? 1 }
  let n = 0; const want = part && new RegExp(part, 'i')
  for (const [o, m] of list) {
    const swap = (old) => {
      if (accept && !accept(old, o)) return old
      if (want && !want.test(old.name || o.name || 'body')) return old
      n++
      const q = old.clone(), first = old.onBeforeCompile, key = old.customProgramCacheKey(), layer = (layers.get(old) ?? 0) + 1, mine = Object.fromEntries(Object.entries({ ...U, pObject: { value: m } }).map(([k, v]) => [`${k}_${layer}`, v]))
      layers.set(q, layer)
      if (uv && !o.geometry.attributes.uv) throw new Error(`${thing.id} has no UV layout; leave out uv: true`)
      q.name = old.name; q.customProgramCacheKey = () => `${key}|paint${layer}|${D}`
      q.onBeforeCompile = (s, gl) => {
        first?.call(old, s, gl)
        Object.assign(s.uniforms, mine)
        s.vertexShader = put(s.vertexShader, vertex(D), layer)
        s.fragmentShader = paintFragment(s.fragmentShader, D, layer)
      }
      return q
    }
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material)
  }
  if (!n) throw new Error(`${thing.id} has no part like "${part}". It has: ${parts(thing).join(', ')}`)
}
const define = (D) => D.map((d) => `#define ${d}\n`).join('')
/** Puts the pieces in; every coat of paint has names of its own, so that one can go over another. */
const put = (code, pieces, layer) => pieces.reduce((c, [at, piece]) => c.replace(at, () => piece.replace(/\b(p[A-Z]\w*|P_[A-Z]+)\b/g, `$1_${layer}`)), code)
// Every coat goes under the damp film. Keep the insertion point for later
// layers; other shaders use the standard physical-material boundary.
export function paintFragment(code, defines, layer) {
  const pieces = fragment(defines)
  if (code.includes('// KIT_FINISH')) {
    const [at, piece] = pieces[1]
    pieces[1] = ['// KIT_FINISH', piece.replace(at, '// KIT_FINISH')]
  }
  return put(code, pieces, layer)
}
const vertex = (D) => [['#include <common>', `#include <common>\n${define(D)}uniform mat4 pObject; varying vec3 pAt, pOut;\n#ifdef P_UV\nvarying vec2 pUv;\n#endif`], ['#include <begin_vertex>', '#include <begin_vertex>\npAt = (pObject * vec4(position, 1.)).xyz; pOut = normalize(transpose(inverse(mat3(pObject))) * normal);\n#ifdef P_UV\npUv = uv;\n#endif']]
const fragment = (D) => [['#include <common>', `#include <common>\n${define(D)}uniform float pAmount, pBump, pSize, pRoughIs, pMetalIs; uniform vec3 pTint, pLow, pSpan; uniform vec4 pFfront, pFback, pFright, pFleft, pFtop; uniform sampler2D pMap, pNormal, pRough, pSfront, pSback, pSright, pSleft, pStop; varying vec3 pAt, pOut;
#ifdef P_UV
varying vec2 pUv;
#endif
vec4 pAll(sampler2D t, vec3 w) {
  #ifdef P_UV
  return texture2D(t, pUv / pSize);
  #else
  vec3 q = pAt / pSize; return texture2D(t, q.zy) * w.x + texture2D(t, q.xz) * w.y + texture2D(t, q.xy) * w.z;
  #endif
}
vec3 pBend(vec3 n, vec3 eye, vec2 at, vec3 t) {
  vec3 a = dFdx(eye), b = dFdy(eye), c = cross(b, n), d = cross(n, a); vec2 s = dFdx(at), r = dFdy(at);
  vec3 T = c * s.x + d * r.x, B = c * s.y + d * r.y; float k = max(dot(T, T), dot(B, B)); return normalize(mat3(T, B, n) * vec3(t.xy * (k > 0. ? inversesqrt(k) : 0.) , t.z));
}
void pSide(inout vec4 c, sampler2D t, vec4 fit, vec2 at, float facing) { at = (at - fit.zw) * fit.xy + .5; vec4 p = texture2D(t, at); if (at.x < 0. || at.y < 0. || at.x > 1. || at.y > 1.) p.a = 0.; float k = smoothstep(.35, .6, facing) * p.a; c = vec4(mix(c.rgb, p.rgb, k), max(c.a, k)); }`], ['#include <lights_physical_fragment>', `{
  vec3 pn = normalize(pOut), pw = pow(abs(pn), vec3(5.)); pw /= pw.x + pw.y + pw.z;
  // Glass stays glass.
  float solid = step(.93, diffuseColor.a) * pAmount;
  #ifdef KIT_COAT_MASK
    solid *= kitCoatMask;
  #endif
  #ifdef P_BODY
  if (!paint) solid = 0.; // the bodywork of a vehicle, not its tyres, lights and seats
  #endif
  #ifdef P_MAP
  #ifdef P_MULTIPLY
  // Against its own average, which is its smallest copy: light and dark of the grain, without its colour.
  vec3 grain = pAll(pMap, pw).rgb, mean = texture2D(pMap, vec2(.5), 12.).rgb;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * pTint * clamp(dot(grain, vec3(.3, .6, .1)) / max(dot(mean, vec3(.3, .6, .1)), .01), .2, 2.2), solid);
  #else
  diffuseColor.rgb = mix(diffuseColor.rgb, pAll(pMap, pw).rgb * pTint, solid);
  #endif
  #if !defined(P_METALIS) && !defined(P_MULTIPLY)
  metalnessFactor = mix(metalnessFactor, 0., solid);
  #endif
  #endif
  #ifdef P_FLAT
  diffuseColor.rgb = mix(diffuseColor.rgb, pTint, solid);
  #endif
  // Blend a partial coat only once. An albedo-only detail layer preserves the finish.
  #ifdef P_ROUGHIS
  roughnessFactor = mix(roughnessFactor, pRoughIs, solid);
  #elif defined(P_ROUGH)
  roughnessFactor = mix(roughnessFactor, clamp(pAll(pRough, pw).g, .04, 1.), solid);
  #elif defined(P_MAP) && !defined(P_MULTIPLY)
  roughnessFactor = mix(roughnessFactor, .8, solid);
  #endif
  #ifdef P_METALIS
  metalnessFactor = mix(metalnessFactor, pMetalIs, solid);
  #endif
  #ifdef P_NORMAL
  vec3 eye = -vViewPosition, soft = vec3(pBump, pBump, 1.);
  #ifdef P_UV
  normal = normalize(mix(normal, pBend(normal, eye, pUv / pSize, (texture2D(pNormal, pUv / pSize).xyz * 2. - 1.) * soft), solid));
  #else
  vec3 q = pAt / pSize;
  normal = normalize(mix(normal, pBend(normal, eye, q.zy, (texture2D(pNormal, q.zy).xyz * 2. - 1.) * soft) * pw.x + pBend(normal, eye, q.xz, (texture2D(pNormal, q.xz).xyz * 2. - 1.) * soft) * pw.y + pBend(normal, eye, q.xy, (texture2D(pNormal, q.xy).xyz * 2. - 1.) * soft) * pw.z, solid));
  #endif
  #endif
  vec3 at = clamp((pAt - pLow) / max(pSpan, vec3(.00001)), 0., 1.); vec4 over = vec4(0.);
  #ifdef P_FRONT
  pSide(over, pSfront, pFfront, vec2(1. - at.x, at.y), -pn.z);
  #endif
  #ifdef P_BACK
  pSide(over, pSback, pFback, at.xy, pn.z);
  #endif
  #ifdef P_RIGHT
  pSide(over, pSright, pFright, vec2(1. - at.z, at.y), pn.x);
  #endif
  #ifdef P_LEFT
  pSide(over, pSleft, pFleft, at.zy, -pn.x);
  #endif
  #ifdef P_TOP
  pSide(over, pStop, pFtop, vec2(at.x, 1. - at.z), pn.y);
  #endif
  #ifdef P_BODY
  if (!paint) over.a = 0.;
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, over.rgb, over.a * pAmount);
  // What is painted over does not shine through.
  float hides = over.a * pAmount;
  #if (defined(P_MAP) || defined(P_FLAT)) && !defined(P_MULTIPLY)
  hides = max(hides, solid);
  #endif
  totalEmissiveRadiance *= 1. - hides;
}
#include <lights_physical_fragment>`]]
