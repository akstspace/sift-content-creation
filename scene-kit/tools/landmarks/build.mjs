// Tools for modelling buildings and monuments in metres and writing them as self-contained GLB files.
// y is up, the front faces -z, the ground is y = 0. Colours are 0xrrggbb; surfaces are the pictures in textures/, tinted.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'
export { THREE }
const HERE = dirname(fileURLToPath(import.meta.url)), TAU = Math.PI * 2
const lin = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })

/** Surfaces: picture, metres it covers, roughness, metalness, strength of its relief */
const SURFACES = {
  plain: { rough: 0.75 }, smooth: { rough: 0.35 }, gold: { rough: 0.28, metal: 1 }, metal: { rough: 0.45, metal: 0.85 }, glass: { rough: 0.08, metal: 0.55 }, dark: { rough: 0.95 },
  marble: { map: 'marble', m: 3, rough: 0.4 }, ashlar: { map: 'limestone', m: 2.6, rough: 0.85, bump: 1 }, blocks: { map: 'limestone', m: 7, rough: 0.9, bump: 1.2 }, sandstone: { map: 'sandstone', m: 3, rough: 0.85, bump: 1 },
  granite: { map: 'granite', m: 2.4, rough: 0.8, bump: 0.7 }, rock: { map: 'rock', m: 5, rough: 0.95, bump: 1.4 }, brick: { map: 'brick', m: 2, rough: 0.9, bump: 1 }, concrete: { map: 'concrete', m: 4, rough: 0.85, bump: 0.5 },
  plaster: { map: 'plaster', m: 3.5, rough: 0.85, bump: 0.5 }, tiles: { map: 'tiles', m: 2.6, rough: 0.7, bump: 1.4 }, slate: { map: 'slate', m: 2.4, rough: 0.6, bump: 1 }, wood: { map: 'wood', m: 2, rough: 0.8, bump: 0.8 },
  carved: { map: 'carved', m: 4, rough: 0.9, bump: 1.5 }, figures: { map: 'figures', m: 5, rough: 0.85, bump: 1.4 }, inlay: { map: 'inlay', m: 3, rough: 0.4 }, tracery: { map: 'tracery', m: 6, rough: 0.85, bump: 1.3 },
  travertine: { map: 'travertine', m: 6, rough: 0.9, bump: 1 }, pyramid: { map: 'pyramid', m: 12, rough: 0.95, bump: 1.4 }, megalith: { map: 'megalith', m: 3, rough: 0.95, bump: 1.4 }, lattice: { map: 'coffer', m: 3, rough: 0.6, bump: 0.8 },
  patina: { map: 'patina', m: 6, rough: 0.7, bump: 0.6 }, rose: { map: 'rose', m: 14, rough: 0.9, bump: 0.8 }, glazed: { map: 'glazed', m: 7, rough: 0.3, bump: 0.4 }, maya: { map: 'maya', m: 5, rough: 0.9, bump: 1.2 },
}
/** Until there is a picture of its own */
const INSTEAD = { carved: 'rock', figures: 'rock', inlay: 'marble', tracery: 'limestone', travertine: 'limestone', pyramid: 'sandstone', megalith: 'rock', coffer: 'plaster', patina: 'plaster', rose: 'plaster', glazed: 'marble', maya: 'sandstone' }

export class Build {
  constructor() { this.parts = new Map(); this.m = new THREE.Matrix4(); this.solid = [] }
  /** Everything inside `fn` is moved to x, y, z and turned `deg` about the upright axis. */
  at(x, y, z, deg, fn, scale = 1) {
    const was = this.m, s = Array.isArray(scale) ? scale : [scale, scale, scale]
    this.m = was.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-deg * Math.PI) / 180), new THREE.Vector3(...s)))
    fn(this); this.m = was; return this
  }
  /** Tilted about any axis */
  tilt(x, y, z, [rx, ry, rz], fn) { const was = this.m; this.m = was.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...[rx, ry, rz].map((d) => (d * Math.PI) / 180))), new THREE.Vector3(1, 1, 1))); fn(this); this.m = was; return this }
  /** n times around the middle, starting at the front; k counts */
  ring(n, fn, from = 0) { for (let k = 0; k < n; k++) this.at(0, 0, 0, from + (k * 360) / n, () => fn(k)); return this }
  /** The same on both sides (x mirrored by position, not by shape) */
  pair(x, fn) { for (const s of [-1, 1]) this.at(s * x, 0, 0, 0, () => fn(s)); return this }
  /** Four corners of a rectangle */
  corners(x, z, fn) { for (const a of [-1, 1]) for (const b of [-1, 1]) this.at(a * x, 0, b * z, 0, () => fn(a, b)); return this }

  /** Adds a geometry. `s` is 'surface' or ['surface', colour]; picture coordinates come from the position in metres unless keepUv. */
  add(g, s, keepUv = false) {
    const [name, colour = 0xffffff] = Array.isArray(s) ? s : [s], spec = SURFACES[name]; if (!spec) throw new Error(`no surface ${name}`)
    let q = this.parts.get(name); if (!q) this.parts.set(name, (q = { pos: [], nor: [], uv: [], col: [], idx: [] }))
    if (!g.attributes.normal) g.computeVertexNormals()
    if (g.index && !keepUv && spec.map) { /* corners shared between faces of different direction would stretch the picture */ g = g.toNonIndexed() }
    const p = g.attributes.position, n = g.attributes.normal, at = q.pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(this.m), v = new THREE.Vector3(), w = new THREE.Vector3(), flip = this.m.determinant() < 0, c = lin(colour), M = spec.m ?? 1
    const P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(this.m).toArray(P, i * 3); w.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, i * 3) }
    const uvOf = (i, a, step) => {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      if (a[1] > 0.75) return [x / M, z / M]
      // Along the wall, whatever way it faces: no stretching on round or slanted walls.
      let tx = -a[2], tz = a[0]
      // On anything round the picture turns in steps of 45 degrees, or every facet would start somewhere else.
      if (step) { const q = Math.round(Math.atan2(tz, tx) / (Math.PI / 4)) * (Math.PI / 4); tx = Math.cos(q); tz = Math.sin(q) } else { const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l }
      return [(x * tx + z * tz) / M, y / M]
    }
    for (let i = 0; i < p.count; i += 1) {
      q.pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); q.nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); q.col.push(...c)
      if (!spec.map || keepUv) { const u = g.attributes.uv; q.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); continue }
      const t = Math.floor(i / 3) * 3, a = [0, 1, 2].map((k) => { const e = [0, 1, 2].map((j) => P[(t + j) * 3 + k]); return e })
      const e1 = a.map((e) => e[1] - e[0]), e2 = a.map((e) => e[2] - e[0]), f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...f) || 1
      const fn = f.map((k) => k / l), curved = Math.abs(fn[0] * N[i * 3] + fn[2] * N[i * 3 + 2] + fn[1] * N[i * 3 + 1]) < 0.999
      q.uv.push(...uvOf(i, fn, curved))
    }
    const ix = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i)
    for (let i = 0; i < ix.length; i += 3) q.idx.push(at + ix[i], at + ix[i + (flip ? 2 : 1)], at + ix[i + (flip ? 1 : 2)])
    return this
  }

  /* ---- plain shapes; x, z are the middle, y is the foot ---- */
  box(s, x, y, z, w, h, d) { return this.add(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), s) }
  /** Round or many-sided post; flat corners when `seg` is small */
  post(s, x, y, z, r0, r1, h, seg = 16, turn = 0) { let g = new THREE.CylinderGeometry(r1, r0, h, seg, 1).rotateY(turn).translate(x, y + h / 2, z); if (seg < 13) { g = g.toNonIndexed(); g.computeVertexNormals() } return this.add(g, s) }
  /** Block with sloping sides: width and depth at the foot and at the top */
  taper(s, x, y, z, w0, d0, w1, d1, h) {
    const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setXYZ(i, x + p.getX(i) * (up ? w1 : w0), y + (up ? h : 0), z + p.getZ(i) * (up ? d1 : d0)) }
    g.computeVertexNormals(); return this.add(g, s)
  }
  /** Turned on a lathe: [[radius, height], ...] from the foot up. `flat` gives corners to a shape with few sides. */
  turned(s, x, y, z, line, seg = 32, { flat = false, turn = 0, lobes = 0, depth = 0 } = {}) {
    let g = new THREE.LatheGeometry(line.map(([r, h]) => new THREE.Vector2(Math.max(r, 1e-4), h)), seg).rotateY(turn)
    if (lobes) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - depth * (1 - Math.abs(Math.cos((a * lobes) / 2))); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } g.computeVertexNormals() }
    if (flat) { g = g.toNonIndexed(); g.computeVertexNormals() }
    return this.add(g.translate(x, y, z), s)
  }
  ball(s, x, y, z, r, seg = 20, squash = 1) { return this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.6)).scale(1, squash, 1).translate(x, y, z), s) }
  /** Upright slab with an outline in x, y (metres), `d` thick, its middle at z; holes are outlines too */
  slab(s, outline, d, z = 0, holes = [], curve = 10) {
    const shape = (l) => (l instanceof THREE.Path ? l : new THREE.Shape(l.map(([a, b]) => new THREE.Vector2(a, b)))), S = shape(outline); S.holes = holes.map(shape)
    const g = new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: false, curveSegments: curve }).translate(0, 0, z - d / 2)
    return this.add(g, s)
  }
  /** Lying slab: outline in x, z */
  floor(s, outline, y, h, holes = []) { const S = new THREE.Shape(outline.map(([a, b]) => new THREE.Vector2(a, -b))); S.holes = holes.map((l) => new THREE.Path(l.map(([a, b]) => new THREE.Vector2(a, -b)))); return this.add(new THREE.ExtrudeGeometry(S, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), s) }
  /** Round bar through points */
  bar(s, pts, r, seg = 6, steps = 1) {
    if (steps === 1) { for (let i = 0; i + 1 < pts.length; i++) this.beam(s, pts[i], pts[i + 1], r * 2, r * 2, seg); return this }
    const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); return this.add(new THREE.TubeGeometry(c, steps * (pts.length - 1), r, seg), s)
  }
  /** Straight beam from a to b, w wide and d deep; round when `seg` > 4 */
  beam(s, a, b, w, d = w, seg = 4) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B); if (l < 1e-4) return this
    const g = seg > 4 ? new THREE.CylinderGeometry(w / 2, w / 2, l, seg, 1, true) : new THREE.BoxGeometry(w, l, d), dir = B.clone().sub(A).normalize()
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(...A.add(B).multiplyScalar(0.5).toArray()); return this.add(g, s)
  }
  /** Any surface: f(u, v) gives a point, u and v from 0 to 1; `flat` for facets */
  skin(s, nu, nv, f, { flat = false, both = false } = {}) {
    const pos = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pos.push(...f(i / nu, j / nv))
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); if (both) idx.push(a, d, b, a, c, d) }
    let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    if (both) { g = g.toNonIndexed(); g.computeVertexNormals() } else { g.computeVertexNormals(); if (flat) { g = g.toNonIndexed(); g.computeVertexNormals() } }
    return this.add(g, s)
  }
  /** Something modelled as with clay: f(x, y, z) is the distance to its surface, negative inside; `cell` is the finest detail */
  clay(s, f, lo, hi, cell) {
    const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), [X, Y, Z] = n, V = new Float32Array(X * Y * Z), at = (i, j, k) => i + X * (j + Y * k)
    for (let k = 0; k < Z; k++) for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) V[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)
    const id = new Int32Array(X * Y * Z).fill(-1), pos = [], idx = []
    for (let k = 0; k < Z - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
      let c = 0, sx = 0, sy = 0, sz = 0; const g = []; for (let q = 0; q < 8; q++) g.push(V[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))])
      for (const [a, b] of EDGES) if (g[a] < 0 !== g[b] < 0) { const t = g[a] / (g[a] - g[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; c++ }
      if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * cell, lo[1] + (j + sy / c) * cell, lo[2] + (k + sz / c) * cell) }
    }
    for (let k = 1; k < Z - 1; k++) for (let j = 1; j < Y - 1; j++) for (let i = 1; i < X - 1; i++) {
      const v = V[at(i, j, k)] < 0
      for (const [d, a, b] of [[at(1, 0, 0), at(0, 1, 0), at(0, 0, 1)], [at(0, 1, 0), at(0, 0, 1), at(1, 0, 0)], [at(0, 0, 1), at(1, 0, 0), at(0, 1, 0)]]) {
        const o = at(i, j, k); if (v === V[o + d] < 0) continue
        const q = [id[o - a - b], id[o - b], id[o], id[o - a]]; if (q.some((t) => t < 0)) continue
        if (v) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2])
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
    const N = g.attributes.normal, e = cell * 0.5, P = g.attributes.position
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; N.setXYZ(i, a / l, b / l, c / l) }
    return this.add(g, s)
  }

  /** What one cannot walk through: rectangles [x, z, width, depth, degrees] or [x, z, radius] */
  blocks(...list) { this.solid.push(...list); return this }

  /** Export for external tools, or return exactly the same bytes in memory. */
  write(file, title) {
    const bin = [], views = [], acc = [], mats = [], prims = [], images = [], textures = [], seen = new Map(); let len = 0, tris = 0
    const put = (buf, target, stride) => { const b = Buffer.from(buf.buffer ?? buf, buf.byteOffset ?? 0, buf.byteLength ?? buf.length), pad = (4 - (b.length % 4)) % 4; views.push({ buffer: 0, byteOffset: len, byteLength: b.length, ...(target && { target }), ...(stride && { byteStride: stride }) }); bin.push(b, Buffer.alloc(pad)); len += b.length + pad; return views.length - 1 }
    const picture = (n) => { if (!seen.has(n)) { images.push({ bufferView: put(readFileSync(join(HERE, 'textures', n))), mimeType: 'image/jpeg' }); textures.push({ source: images.length - 1, sampler: 0 }); seen.set(n, textures.length - 1) } return seen.get(n) }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (const [name, q] of this.parts) {
      // glTF looks towards +z.
      if (!q.turned) { q.turned = true; for (const l of [q.pos, q.nor]) for (let i = 0; i < l.length; i += 3) { l[i] = -l[i]; l[i + 2] = -l[i + 2] } }
      const s = SURFACES[name], map = s.map && (existsSync(join(HERE, 'textures', `${s.map}.jpg`)) ? s.map : INSTEAD[s.map] ?? s.map)
      const { pos, nor, uv, col, idx } = weld(q), a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < pos.length; i++) { const k = i % 3; a[k] = Math.min(a[k], pos[i]); b[k] = Math.max(b[k], pos[i]) }
      for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], b[k]) }
      const n = pos.length / 3, A = (arr, type, extra = {}, target = 34962) => { acc.push({ bufferView: put(arr, target), componentType: arr instanceof Float32Array ? 5126 : arr instanceof Uint32Array ? 5125 : arr instanceof Uint16Array ? 5123 : 5121, count: arr.length / { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type], type, ...extra }); return acc.length - 1 }
      // One byte for each direction of a normal is plenty.
      const small = (l) => { const o = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) o[i * 4 + k] = Math.round(l[i * 3 + k] * 127); acc.push({ bufferView: put(o, 34962, 4), componentType: 5120, normalized: true, count: n, type: 'VEC3' }); return acc.length - 1 }
      mats.push({ name, pbrMetallicRoughness: { roughnessFactor: s.rough, metallicFactor: s.metal ?? 0, ...(map && { baseColorTexture: { index: picture(`${map}.jpg`) } }) }, ...(map && s.bump && { normalTexture: { index: picture(`${map}-normal.jpg`), scale: s.bump } }) })
      const attributes = { POSITION: A(pos, 'VEC3', { min: a, max: b }), NORMAL: small(nor), COLOR_0: A(col, 'VEC4', { normalized: true }), ...(map && { TEXCOORD_0: A(uv, 'VEC2') }) }
      prims.push({ attributes, indices: A(n < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 'SCALAR', {}, 34963), material: mats.length - 1 }); tris += idx.length / 3
    }
    const json = { asset: { version: '2.0', generator: 'scene-kit' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: title, mesh: 0 }], meshes: [{ name: title, primitives: prims }], materials: mats, accessors: acc, bufferViews: views, buffers: [{ byteLength: len }], ...(images.length && { images, textures, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }] }) }
    let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)])
    const head = Buffer.alloc(20), mid = Buffer.alloc(8), all = Buffer.concat(bin); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + all.length, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16); mid.writeUInt32LE(all.length, 0); mid.write('BIN\0', 4)
    const data = Buffer.concat([head, j, mid, all])
    if (file) writeFileSync(file, data)
    return { data, size: hi.map((v, i) => Math.round((v - lo[i]) * 100) / 100), middle: [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2].map((v) => Math.round(v * 100) / 100), triangles: tris, bytes: data.length }
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
/** Corners that are the same in every respect are kept once. */
function weld({ pos, nor, uv, col, idx }) {
  const n = pos.length / 3, map = new Map(), to = new Uint32Array(n), P = [], N = [], U = [], C = []
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1000)},${Math.round(pos[i * 3 + 1] * 1000)},${Math.round(pos[i * 3 + 2] * 1000)},${Math.round(nor[i * 3] * 60)},${Math.round(nor[i * 3 + 1] * 60)},${Math.round(nor[i * 3 + 2] * 60)},${Math.round(uv[i * 2] * 500)},${Math.round(uv[i * 2 + 1] * 500)},${Math.round(col[i * 3] * 255)},${Math.round(col[i * 3 + 1] * 255)},${Math.round(col[i * 3 + 2] * 255)}`
    let j = map.get(k); if (j === undefined) { map.set(k, (j = P.length / 3)); P.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); N.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); U.push(uv[i * 2], uv[i * 2 + 1]); C.push(...[0, 1, 2].map((c) => Math.round(Math.min(1, col[i * 3 + c]) * 255)), 255) }
    to[i] = j
  }
  const I = []; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [to[idx[i]], to[idx[i + 1]], to[idx[i + 2]]]; if (a !== b && b !== c && a !== c) I.push(a, b, c) }
  return { pos: new Float32Array(P), nor: new Float32Array(N), uv: new Float32Array(U), col: new Uint8Array(C), idx: I }
}

/* ---- outlines: [x, y] lists, foot in the middle at 0, 0 ---- */
const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] })
export const move = (l, x, y) => l.map(([a, b]) => [a + x, b + y])
export const rect = (w, h) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]
/** Opening with a round head; h is the full height */
export const round = (w, h, n = 10) => [[-w / 2, 0], [w / 2, 0], ...arc(0, h - w / 2, w / 2, 0, Math.PI, n)]
/** Pointed arch: two arcs. `sharp` 1 is equilateral, less is flatter */
export const pointed = (w, h, n = 6, sharp = 1) => { const r = w * (0.5 + 0.5 * sharp), c = r - w / 2, rise = Math.sqrt(r * r - c * c), top = Math.atan2(rise, c), s = h - rise; return [[-w / 2, 0], [w / 2, 0], ...arc(-c, s, r, 0, top, n), ...arc(c, s, r, Math.PI - top, Math.PI, n).slice(1)] }
/** Indian and Persian arch with a drawn-out tip */
export const ogee = (w, h, n = 8) => { const s = h - w * 0.62, half = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * Math.PI * 0.5; half.push([(w / 2) * Math.cos(a) ** 0.9, s + w * 0.62 * (0.8 * Math.sin(a) + 0.2 * t ** 4)]) } return [[-w / 2, 0], [w / 2, 0], ...half, ...half.slice(0, -1).reverse().map(([x, y]) => [-x, y])] }
/** Arch cut in many small lobes */
export const lobed = (w, h, k = 5) => { const c = h - w / 2, l = [[-w / 2, 0], [w / 2, 0], [w / 2, c]]; for (let i = 0; i < k; i++) { const a0 = (i / k) * Math.PI, a1 = ((i + 1) / k) * Math.PI, p = [Math.cos(a0) * w / 2, c + Math.sin(a0) * w / 2], q = [Math.cos(a1) * w / 2, c + Math.sin(a1) * w / 2], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], n = Math.hypot(m[0], m[1] - c) || 1; l.push([m[0] + (m[0] / n) * w * 0.09, m[1] + ((m[1] - c) / n) * w * 0.09], q) } return l }

/* ---- clay ---- */
const mix = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.max(0, Math.min(1, v))
export const melt = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return mix(b, a, h) - k * h * (1 - h) }
export const carve = (a, b, k) => -melt(-a, b, k)
/** Distance to a bone from a to b, thicker at one end */
export const bone = (x, y, z, a, b, r0, r1 = r0) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - mix(r0, r1, t) }
export const egg = (x, y, z, c, r) => { const q = [(x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]], l = Math.hypot(...q); return (l - 1) * Math.min(...r) }
export const brick = (x, y, z, c, h, r = 0) => { const q = [Math.abs(x - c[0]) - h[0] + r, Math.abs(y - c[1]) - h[1] + r, Math.abs(z - c[2]) - h[2] + r]; return Math.hypot(...q.map((v) => Math.max(v, 0))) + Math.min(Math.max(...q), 0) - r }

/* ---- parts that many buildings share ---- */
/** Onion dome: r at its widest, h without the finial */
export const onion = (r, h, neck = 0.86, tip = 0.02) => { const l = []; for (let i = 0; i <= 26; i++) { const t = i / 26; if (t < 0.26) { l.push([r * (neck + (1 - neck) * Math.sin((t / 0.26) * Math.PI / 2)), h * t]); continue } const q = (t - 0.26) / 0.74; l.push([r * Math.max(tip * (1 - t), (1 - q ** 1.9) ** 0.72 * (1 - 0.16 * q * q)), h * t]) } return l }
export const halfDome = (r, h, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 0.5; return [r * Math.cos(a), h * Math.sin(a)] })
/** Mouldings of a base or cornice as [out, up] pairs added to a radius */
export const swell = (r, line) => line.map(([o, u]) => [r + o, u])
/** Greek or Roman column: fluted when `flutes` is set */
export function column(b, s, x, y, z, r, h, { flutes = 0, order = 'plain', taper = 0.84, seg = 20 } = {}) {
  const cap = order === 'doric' ? r * 0.95 : order === 'corinthian' ? r * 2.3 : r * 0.8, foot = order === 'doric' ? 0 : r * 0.55, H = h - cap - foot
  if (foot) b.turned(s, x, y, z, [[r * 1.38, 0], [r * 1.38, foot * 0.3], [r * 1.3, foot * 0.5], [r * 1.12, foot * 0.62], [r * 1.22, foot * 0.82], [r * 1.04, foot]], seg)
  const line = Array.from({ length: 6 }, (_, i) => { const t = i / 5; return [r * (1 - (1 - taper) * t ** 1.6), foot + H * t] })
  b.turned(s, x, y, z, line, flutes ? flutes * 2 : seg, flutes ? { flat: true, lobes: flutes, depth: 0.09 } : {})
  const R = r * taper, Y = y + foot + H
  if (order === 'doric') { b.turned(s, x, Y, z, [[R, 0], [R * 1.05, cap * 0.1], [R * 1.42, cap * 0.45], [R * 1.46, cap * 0.55]], seg); b.box(s, x, Y + cap * 0.55, z, R * 3, cap * 0.45, R * 3) }
  else if (order === 'corinthian') { b.turned(s, x, Y, z, [[R, 0], [R * 1.12, cap * 0.05], [R * 1.05, cap * 0.1], [R * 1.25, cap * 0.35], [R * 1.12, cap * 0.38], [R * 1.4, cap * 0.62], [R * 1.2, cap * 0.66], [R * 1.6, cap * 0.88]], 16, { lobes: 8, depth: 0.12 }); b.box(s, x, Y + cap * 0.88, z, R * 3, cap * 0.12, R * 3) }
  else { b.turned(s, x, Y, z, [[R, 0], [R * 1.1, cap * 0.15], [R * 1.35, cap * 0.6]], seg); b.box(s, x, Y + cap * 0.6, z, R * 2.8, cap * 0.4, R * 2.8) }
}
/** Little domed pavilion on posts, as on Mughal roofs */
export function chhatri(b, s, x, y, z, r, h, { n = 8, dome = s, tip = 'gold', seg = 24 } = {}) {
  b.at(x, y, z, 0, () => {
    const H = h * 0.42, t = r * 0.11
    b.post(s, 0, 0, 0, r * 1.04, r * 1.04, h * 0.04, n, Math.PI / n)
    b.ring(n, () => { b.box(s, 0, h * 0.04, -r * 0.86, t, H, t) }, 180 / n)
    b.ring(n, () => { const w = 2 * r * 0.86 * Math.tan(Math.PI / n); b.slab(s, rect(w + t, H * 0.42), t * 0.6, -r * 0.86 * Math.cos(Math.PI / n) - 0, [lobed(w * 0.74, H * 0.3, 5)].map((l) => l.map(([a, c]) => [a, Math.max(0.001, c)]))) }, 0)
    b.post(s, 0, h * 0.04 + H, 0, r * 1.0, r * 1.0, h * 0.03, n, Math.PI / n); b.turned(s, 0, h * 0.07 + H, 0, [[r * 1.42, -h * 0.015], [r * 1.0, h * 0.05], [r * 0.82, h * 0.07]], n, { flat: true, turn: Math.PI / n })
    b.turned(dome, 0, h * 0.13 + H, 0, onion(r * 0.86, h * 0.3), seg); finial(b, tip, 0, h * 0.42 + H, 0, h * 0.13)
  })
}
export function finial(b, s, x, y, z, h) { const r = h * 0.12; b.turned(s, x, y, z, [[r * 1.8, 0], [r * 0.5, h * 0.1], [r * 0.4, h * 0.2], [r * 1.3, h * 0.3], [r * 0.4, h * 0.42], [r * 0.35, h * 0.5], [r * 0.9, h * 0.58], [r * 0.3, h * 0.66], [0, h]], 10) }
/** Steps going up towards +z from z0: [width, number, rise, tread] */
export function steps(b, s, x, y, z0, w, n, rise, tread) { for (let i = 0; i < n; i++) b.box(s, x, y, z0 + (i + 0.5) * tread + ((n - i - 1) * tread) / 2, w, (i + 1) * rise, tread * (n - i)) }
export const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
export { TAU }
