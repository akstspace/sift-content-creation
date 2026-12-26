import * as THREE from 'three'
import { type Form, move, type Look, type V3 } from '../vehicles/form'
import { lerp, range, steps, type Fn } from '../vehicles/curves'
import { type Hull, ROPE, fender } from '../vehicles/hull'
import { ALLOY, CHROME, TRIM } from '../vehicles/wheel'
import { FLAG } from './skin'

/** Things that are found on more than one kind of boat. */

export const PAINT: Look = { paint: true, rough: 0.4 }, WHITE: Look = { color: 0xe3e2da, rough: 0.35, enamel: true }, TEAK: Look = { surf: 'wood', color: 0xa9793f, rough: 0.6 }, ALONG: Look = { ...TEAK, turn: true }
/** Round wood: a flat picture of grain would run across it in rings. */
export const SPAR: Look = { color: 0x8a5526, rough: 0.35, enamel: true }
export const MAHOGANY: Look = { surf: 'wood', color: 0x6e3115, rough: 0.35, enamel: true }, FOUL: Look = { color: 0x5b1f1a, rough: 0.8 }, SEAT: Look = { color: 0xcfc8b6, rough: 0.85, fx: 'cloth' }, WELL: Look = { color: 0xd2cec2, rough: 0.6, ao: 0.75 }, SEAM: Look = { color: 0x17110c, rough: 0.9, ao: 0.5 }
export const PANE: Look = { fx: 'glass', color: 0x0c1213, metal: 0.42 }, BRASS: Look = { color: 0xb98b3a, rough: 0.28, metal: 1 }, IRON: Look = { color: 0x5d5f5e, rough: 0.55, metal: 0.6 }, TYRE: Look = { color: 0x171718, rough: 0.9 }
export const enamel = (color: number): Look => ({ color, rough: 0.4, enamel: true })
export const wood = (color: number, rough = 0.6, ao = 1): Look => ({ surf: 'wood', color, rough, ao })
export const cloth = (color: number, ao = 1): Look => ({ color, rough: 0.85, fx: 'cloth', ao })
export const isNear = (k: Form) => k.q >= 0.5

const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3()
export const mix = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** Sheet with places 0..1 across and up it, for lettering and flags. Rows run from bottom to top, points from left to right. */
export function pictured(k: Form, rows: V3[][], look: Look, back = false) {
  const h = rows.length, w = rows[0].length
  for (const flip of back ? [false, true] : [false]) {
    const g = new THREE.BufferGeometry(), idx: number[] = []
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flatMap((r, i) => r.flatMap((_, j) => [j / (w - 1), i / (h - 1)])), 2))
    for (let i = 0; i < h - 1; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; flip ? idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1) : idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w) }
    g.setIndex(idx); g.computeVertexNormals(); k.add(g, look)
  }
  return k
}
/** Lettering that follows the outside of the hull on the right side; read from bow to stern or the other way round. */
export function lettered(k: Form, h: Hull, look: Look, t0: number, t1: number, y0: Fn, y1: Fn, lift = 0.004) {
  const n = isNear(k) ? 8 : 2, row = (y: Fn) => steps(t0, t1, n).map((t) => { const p = h.point(t, h.at(t, y(t))); return [p[0] + lift, p[1], p[2]] as V3 })
  // On the right side the stern is to the reader's left... so the text runs from there; on the left side from the bow.
  const lo = row(y0), hi = row(y1), m = (r: V3[]) => r.map(([x, y, z]) => [-x, y, z] as V3)
  pictured(k, [[...lo].reverse(), [...hi].reverse()], look); pictured(k, [m(lo), m(hi)], look)
}
/** The same on a flat or bent stern, centred. */
export function sternName(k: Form, look: Look, w: number, y0: number, y1: number, z: number, lean = 0) { pictured(k, [[[-w / 2, y0, z], [w / 2, y0, z]], [[-w / 2, y1, z + lean], [w / 2, y1, z + lean]]], look) }

/** Flag on its staff, hanging in light air. The staff leans aft from `foot`. */
export function flag(k: Form, foot: V3, high = 1.2, size = 0.5, lean = 0.12, pole: Look = SPAR) {
  const near = isNear(k), top: V3 = [foot[0], foot[1] + high, foot[2] + lean]
  k.rod(foot, top, 0.014, pole, 8, 0.011).ball(0.022, pole, top[0], top[1] + 0.012, top[2], 1, 0.8, 1, 8)
  const at = (u: number, v: number): V3 => { const s = 1 - v; return [top[0] + 0.035 * Math.sin(u * 8.5 + s * 1.6) * u ** 0.7, top[1] - 0.05 - s * size * 0.66 - u * size * (0.2 + 0.34 * u), top[2] - lean * (0.05 + s * size * 0.66) / high + u * size * (0.86 - 0.12 * s) - 0.03 * Math.sin(u * 9) * s] }
  pictured(k, steps(0, 1, near ? 7 : 1).map((v) => steps(0, 1, near ? 14 : 3).map((u) => at(u, v))), FLAG(), true)
}

/** Tarpaulin over an open boat: a ridge along the middle, dips between the hoops, a hem over the gunwale with a cord. */
export function sheet(k: Form, h: Hull, look: Look, t0: number, t1: number, high: number, hoops: number, out: number) {
  const near = isNear(k), n = near ? 60 : k.q < 0.3 ? 5 : 12, m = near ? 12 : k.q < 0.3 ? 2 : 3
  const rows = steps(t0, t1, n).map((t) => {
    const g = h.point(t, 1), u = (t - t0) / (t1 - t0), wave = 0.5 - 0.5 * Math.cos(u * hoops * Math.PI * 2), top = high * Math.sin(Math.PI * Math.min(1, Math.min(u, 1 - u) * 3.2 + 0.08) / 2) - wave * high * 0.3
    const w = g[0] + out
    // Creases run from the hoops down to the ties; rain stands in the hollows between two hoops.
    return [...steps(0, 1, m).map((q) => { const fold = (0.016 * Math.sin(u * 47 + q * 5) + 0.012 * Math.sin(u * hoops * 25 - q * 11)) * q * (1 - q) * 4 * (0.4 + wave); return [q * w, g[1] + 0.035 + top * (1 - q ** 1.7) - wave * 0.05 * Math.sin(q * Math.PI) + fold, g[2]] as V3 }), [w + 0.022, g[1] - 0.05, g[2]] as V3, [w + 0.016 + 0.008 * Math.sin(u * 90), g[1] - 0.17 - 0.02 * Math.abs(Math.sin(u * 44)), g[2]] as V3]
  })
  k.both((f) => f.skin(rows, look))
  if (!near) return
  k.both((f) => {
    const hem = rows.map((r): V3 => { const [x, y, z] = r[r.length - 1]; return [x + 0.005, y + 0.03, z] })
    f.tube(hem, 0.006, ROPE, 80, 4)
    for (const i of range(9)) {
      const p = hem[Math.round((i + 0.5) * n / 9)], t = p[2] / h.s.length + 0.5
      f.rod(p, h.point(t, h.at(t, p[1] - 0.19), 0.012), 0.004, ROPE, 4).disc(0.012, CHROME, p, [1, 0, 0], 8, 0.005)
    }
  })
}
/** Fenders along both sides at these places. */
export const spread = (k: Form, y0: number, h: Hull, zs: number[], s = 1, look?: Look) => { for (const z of zs) { const t = z / h.s.length + 0.5, p = h.point(t, 1); k.both((f) => fender(f, p[0] + 0.1 * s, y0, z, p, look, 0.44 * s, 0.085 * s)) } }
export function tyres(k: Form, side: Fn | Hull, y: number, zs: number[], r = 0.2, top = y + 0.4) {
  const near = isNear(k), x: Fn = typeof side === 'function' ? side : (z) => { const t = z / side.s.length + 0.5; return side.point(t, side.at(t, y + r * 0.6))[0] }
  const tie = (z: number): V3 => {
    if (typeof side === 'function') return [side(z) - 0.02, top, z]
    const t = z / side.s.length + 0.5
    return side.point(t, side.at(t, top), 0.012)
  }
  k.both((f) => {
    for (const z of zs) {
      const cx = x(z) + r * 0.42
      f.add(new THREE.TorusGeometry(r, r * 0.42, near ? 10 : 4, near ? 22 : 8).rotateY(Math.PI / 2), TYRE, move(cx, y, z))
      for (const d of [-0.06, 0.06]) f.rod([cx, y + r, z + d / 2], tie(z + d), 0.009, ROPE, 5)
    }
  })
}
/** Stuffed cushion with piping round its edge, lying flat with its middle at the origin of `m`. */
export function cushion(k: Form, w: number, h: number, d: number, look: Look, m: THREE.Matrix4) {
  if (!isNear(k)) { k.boxAt(w, h, d, h * 0.3, look, m); return }
  const n = 6, at = (u: number, v: number, s: number): V3 => { const puff = Math.sqrt((1 - Math.abs(u) ** 5) * (1 - Math.abs(v) ** 5)), c = 1 - 0.02 * (u * u * v * v); a3.set(u * c * w / 2, s * h * (0.24 + 0.26 * puff), v * c * d / 2).applyMatrix4(m); return [a3.x, a3.y, a3.z] }
  const L = steps(-1, 1, n)
  k.skin(L.map((v) => L.map((u) => at(u, v, 1))), look).skin(L.map((v) => L.map((u) => at(u, v, -1))), { ...look, ao: 0.6 }, { flip: true })
  const ring: [number, number][] = [...L.slice(0, -1).map((u) => [u, -1] as [number, number]), ...L.slice(0, -1).map((v) => [1, v] as [number, number]), ...L.slice(0, -1).map((u) => [-u, 1] as [number, number]), ...L.slice(0, -1).map((v) => [-1, -v] as [number, number])]
  k.skin([ring.map(([u, v]) => at(u, v, -1)), ring.map(([u, v]) => at(u, v, 1))], look, { closed: true, flip: true })
  k.tube([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v], i, l) => { const q = l[(i + 1) % 4]; return [0.04, 0.35, 0.65, 0.96].map((e) => at(lerp(u, q[0], e), lerp(v, q[1], e), 1)) }), 0.004, { ...look, color: new THREE.Color(look.color).multiplyScalar(0.72).getHex() }, 32, 4, true)
}
/** Crowned deck with dark plank joints. Returns the surface height for fittings and stowed lines. */
export function deck(k: Form, h: Hull, t0: number, t1: number, look: Look, { crown = 0.04, plank = 0.09, inset = 0.01, lift = 0.012, n = 12, seam = SEAM as Look | null } = {}) {
  const near = isNear(k), ts = steps(t0, t1, near ? n : 4), m = near ? 6 : 2, w = ts.map((t) => Math.max(0.004, h.point(t, 1)[0] - inset)), z = ts.map((t) => h.point(t, 1)[2]), y = (i: number, x: number) => h.s.sheer(ts[i]) + lift + crown * Math.min(1, w[i] * 2) * (1 - (x / w[i]) ** 2)
  k.skin(ts.map((_, i) => steps(-1, 1, m).map((u) => [u * w[i], y(i, u * w[i]), z[i]] as V3)), look)
  const height = (x: number, atZ: number) => {
    const u = Math.max(0, Math.min(1, (atZ - z[0]) / (z[z.length - 1] - z[0]))) * (ts.length - 1)
    const i = Math.min(ts.length - 2, Math.floor(u)), f = u - i, side = x / lerp(w[i], w[i + 1], f)
    return lerp(y(i, side * w[i]), y(i + 1, side * w[i + 1]), f)
  }
  if (!near || !seam) return height
  const max = Math.max(...w)
  for (let x = plank / 2; x < max - 0.03; x += plank) k.both((f) => f.skin(ts.map((_, i) => { const a = Math.min(w[i], x), b = Math.min(w[i], x + 0.0045); return [[a, y(i, a) + 0.0015, z[i]], [b, y(i, b) + 0.0015, z[i]]] as V3[] }), seam))
  return height
}
/** Dark joints between the planks of a smooth hull. */
export function joints(k: Form, h: Hull, n: number, { t0 = 0.02, t1 = 1, v0 = 0.3, v1 = 0.96, look = SEAM, wide = 0.0035 } = {}) {
  if (!isNear(k)) return
  for (const v of steps(v0, v1, n)) { const low = steps(t0, t1, 26).map((t) => { const p = h.point(t, v); return [p[0] + 0.0014, p[1], p[2]] as V3 }), high = low.map(([x, y, z]) => [x, y + wide, z] as V3); k.both((f) => f.skin([low, high], look)) }
}
/** Rounded roof: length along z, overhanging edge, seen from above and below. */
export function roof(k: Form, z0: number, z1: number, w: number, y: number, crown: number, top: Look, under: Look, { thick = 0.05, edge = top, n = 1, taper = 1 } = {}) {
  const m = isNear(k) ? 10 : 4, zs = steps(z0, z1, n), half = (z: number) => w * lerp(taper, 1, (z - z0) / (z1 - z0))
  const row = (z: number, d: number) => steps(-1, 1, m).map((u) => [u * half(z), y + crown * (1 - u * u) + d, z] as V3)
  k.skin(zs.map((z) => row(z, thick)), top).skin(zs.map((z) => row(z, 0)), under, { flip: true })
  k.both((f) => f.skin([zs.map((z) => [half(z), y, z] as V3), zs.map((z) => [half(z), y + thick, z] as V3)], edge)); for (const [z, flip] of [[z0, false], [z1, true]] as const) k.skin([row(z, 0), row(z, thick)], edge, { flip: !flip ? false : true })
}

/** Opening in a wall: from and to along it and up it, 0..1 */
export type Hole = [u0: number, u1: number, v0: number, v1: number, kind?: 'glass' | 'door' | 'open']
interface Wall { frame?: Look; inside?: Look; pane?: Look; door?: Look; /** Width and thickness of the frame */ bar?: [number, number]; thick?: number; /** Bars across the pane */ bars?: number; curtain?: Look; /** Upright joints between boards, metres apart */ boards?: number }
/** Wall between four corners (bottom left, bottom right, top right, top left, seen from outside) with windows and doors in it. */
export function panel(k: Form, a: V3, b: V3, c: V3, d: V3, look: Look, holes: Hole[] = [], { frame = WHITE, inside, pane = PANE, door = MAHOGANY, bar = [0.035, 0.022], thick = 0.03, bars = 0, curtain, boards = 0 }: Wall = {}) {
  const near = isNear(k), N = c3.crossVectors(a3.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), b3.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().clone(), up = N.toArray() as V3
  const at = (u: number, v: number, o = 0): V3 => { const p = mix(mix(a, b, u), mix(d, c, u), v); return [p[0] + N.x * o, p[1] + N.y * o, p[2] + N.z * o] }
  const piece = (u0: number, u1: number, v0: number, v1: number) => {
    if (u1 - u0 < 1e-4 || v1 - v0 < 1e-4) return
    k.skin([[at(u0, v0), at(u1, v0)], [at(u0, v1), at(u1, v1)]], look, { flip: true })
    if (inside) k.skin([[at(u0, v0, -thick), at(u1, v0, -thick)], [at(u0, v1, -thick), at(u1, v1, -thick)]], inside)
  }
  const list = [...holes].sort((p, q) => p[0] - q[0])
  let from = 0
  for (const [u0, u1, v0, v1, kind = 'glass'] of list) {
    piece(from, u0, 0, 1); piece(u0, u1, 0, v0); piece(u0, u1, v1, 1); from = u1
    const q: V3[] = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
    if (near) k.skin([...q, q[0]].map((p) => [p, [p[0] - N.x * thick, p[1] - N.y * thick, p[2] - N.z * thick] as V3]), { ...(inside ?? look), ao: 0.7 }, { double: true })
    k.sweep(q, [[-bar[0] / 2, -0.004], [bar[0] / 2, -0.004], [bar[0] / 2, bar[1]], [-bar[0] / 2, bar[1]]], frame, { up, closed: true, cap: false })
    if (kind === 'door') { k.skin([[at(u0, v0, -0.015), at(u1, v0, -0.015)], [at(u0, v1, -0.015), at(u1, v1, -0.015)]], door, { flip: true }); if (near) { const p = at(lerp(u0, u1, 0.86), lerp(v0, v1, 0.45), 0.01); k.ball(0.018, BRASS, ...p, 1, 1, 1, 8) } continue }
    if (kind === 'open') continue
    for (let i = 1; i <= bars; i++) { const u = lerp(u0, u1, i / (bars + 1)); k.sweep([at(u, v0), at(u, v1)], [[-bar[0] * 0.35, -0.01], [bar[0] * 0.35, -0.01], [bar[0] * 0.35, bar[1] * 0.7], [-bar[0] * 0.35, bar[1] * 0.7]], frame, { up, cap: false }) }
    if (curtain && near) for (const e of [0, 1]) k.skin(steps(0, 1, 6).map((s) => { const u = e ? u1 - (u1 - u0) * 0.24 * s : u0 + (u1 - u0) * 0.24 * s, o = -thick - 0.03 + 0.012 * Math.sin(s * 17); return [at(u, v0, o), at(u, lerp(v0, v1, 0.97), o)] }), curtain, { double: true })
    k.skin([[at(u0, v0, -0.01), at(u1, v0, -0.01)], [at(u0, v1, -0.01), at(u1, v1, -0.01)]], pane, { flip: true })
  }
  piece(from, 1, 0, 1)
  if (boards && near) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), e = 0.002 / L; for (let s = boards; s < L - 0.02; s += boards) { const u = s / L, h = list.filter((q) => u > q[0] - 0.02 / L && u < q[1] + 0.02 / L)[0]; for (const [v0, v1] of h ? [[0, h[2]], [h[3], 1]] : [[0, 1]]) if (v1 - v0 > 0.02) k.skin([[at(u - e, v0, 0.0015), at(u + e, v0, 0.0015)], [at(u - e, v1, 0.0015), at(u + e, v1, 0.0015)]], SEAM, { flip: true }) } }
  return at
}
/** Small deckhouse of four walls with windows all round and a rounded roof; the door is aft. */
export function booth(k: Form, w: number, y0: number, y1: number, z0: number, z1: number, look: Look, wall: Wall = {}, { side = 2, sill = 0.48, top = look, over = 0.1 } = {}) {
  const row = (n: number): Hole[] => range(n).map((i) => [(i + 0.1) / n, (i + 0.9) / n, sill, 0.9] as Hole)
  k.both((f) => panel(f, [w, y0, z1], [w, y0, z0], [w, y1, z0], [w, y1, z1], look, row(side), wall))
  panel(k, [w, y0, z0], [-w, y0, z0], [-w, y1, z0], [w, y1, z0], look, row(2), wall); panel(k, [-w, y0, z1], [w, y0, z1], [w, y1, z1], [-w, y1, z1], look, [[0.08, 0.34, sill, 0.9], [0.45, 0.8, 0.02, 0.92, 'door']], wall)
  roof(k, z0 - over, z1 + over, w + over, y1, 0.05, top, WELL, { thick: 0.05 })
}
/** Round brass window in a side that faces along `d`. */
export function porthole(k: Form, c: V3, d: V3, r = 0.13, rim: Look = BRASS) {
  const near = isNear(k), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), a3.set(...d).clone().normalize())).setPosition(...c)
  k.disc(r, { color: 0x0b1113, rough: 0.06, enamel: true }, [c[0] + d[0] * 0.004, c[1] + d[1] * 0.004, c[2] + d[2] * 0.004], d, 20).add(new THREE.TorusGeometry(r, r * 0.13, near ? 6 : 3, near ? 22 : 8), rim, m)
  if (near) for (const i of range(6)) { const a = i * 1.047; b3.set(Math.cos(a) * r, Math.sin(a) * r, r * 0.13).applyMatrix4(m); k.ball(0.008, rim, b3.x, b3.y, b3.z, 1, 1, 1, 6) }
}
export function lifebuoy(k: Form, c: V3, d: V3, r = 0.28, color = 0xc6401c) {
  const near = isNear(k), m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), a3.set(...d).clone().normalize())).setPosition(...c)
  k.add(new THREE.TorusGeometry(r, r * 0.22, near ? 10 : 5, near ? 30 : 10), { color, rough: 0.55 }, m)
  if (near) for (const i of range(4)) k.add(new THREE.TorusGeometry(r, r * 0.235, 10, 4, 0.24).rotateZ(i * 1.571 + 0.66), { color: 0xe9e6dc, rough: 0.6 }, m)
}
/** Lamp in a cage or glass that glows at night. */
export function lantern(k: Form, x: number, y: number, z: number, color = 0xffe2b0, s = 1, glow = 0.8) {
  k.lathe([[0.001, -0.07], [0.045, -0.07], [0.055, 0.03], [0.001, 0.035]].map(([a, b]) => [a * s, b * s] as [number, number]), { color, rough: 0.3, glow }, move(x, y, z), 10).lathe([[0.07, 0.03], [0.05, 0.06], [0.015, 0.09], [0.001, 0.1]].map(([a, b]) => [a * s, b * s] as [number, number]), BRASS, move(x, y, z), 10)
}
export function crate(k: Form, m: THREE.Matrix4, w: number, h: number, d: number, look: Look, fill?: Look) {
  const near = isNear(k)
  if (!near) { k.boxAt(w, h, d, 0, look, m); return }
  const put = (x: number, y: number, z: number, a: number, b: number, c: number) => k.boxAt(a, b, c, 0, look, m.clone().multiply(move(x, y, z)))
  for (const i of range(3)) { const y = -h / 2 + (i + 0.5) * (h / 3); for (const e of [-1, 1]) { put(0, y, (e * d) / 2, w, h / 3 - 0.02, 0.012); put((e * w) / 2, y, 0, 0.012, h / 3 - 0.02, d) } }
  put(0, -h / 2 + 0.01, 0, w, 0.012, d); for (const x of [-1, 1]) for (const z of [-1, 1]) put(x * (w / 2 - 0.02), 0, z * (d / 2 - 0.02), 0.03, h, 0.03)
  if (fill) k.boxAt(w - 0.03, 0.02, d - 0.03, 0, { ...fill, ao: 0.45 }, m.clone().multiply(move(0, h * 0.22, 0)))
  if (fill) for (const i of range(22)) { const v = b3.set(((i * 0.618) % 1 - 0.5) * (w - 0.1), h * 0.3 + ((i * 0.37) % 1) * 0.05, ((i * 0.414) % 1 - 0.5) * (d - 0.1)).applyMatrix4(m); k.ball(0.05, fill, v.x, v.y, v.z, 1, 0.85, 1, 7) }
}
export function bucket(k: Form, x: number, y: number, z: number, color = 0x2d5d86, r = 0.12) {
  k.lathe([[0.001, 0], [r * 0.78, 0], [r, r * 1.7], [r * 1.08, r * 1.72], [r * 1.08, r * 1.8], [r * 0.93, r * 1.8], [r * 0.72, 0.01], [0.001, 0.01]], { color, rough: 0.5 }, move(x, y, z), 16)
  if (isNear(k)) k.tube(steps(0, 1, 6).map((t) => [x + Math.cos(t * Math.PI) * r * 1.05, y + r * 1.7 - Math.sin(t * Math.PI) * r * 0.5, z + Math.sin(t * Math.PI) * r * 0.9] as V3), 0.004, IRON, 14, 4)
}
/** Net or rope lying in a heap. */
export function heap(k: Form, x: number, y: number, z: number, w: number, d: number, h: number, color = 0x3f6a63) {
  const near = isNear(k), n = near ? 9 : 4, L = steps(-1, 1, n)
  k.skin(L.map((v) => L.map((u) => { const r = Math.min(1, Math.hypot(u, v)), e = Math.sin(u * 7 + v * 4) * Math.sin(v * 9 - u * 5); return [x + u * w / 2, y + h * Math.max(0, 1 - r ** 2.2) * (1 + 0.28 * e), z + v * d / 2] as V3 })), { color, rough: 0.95, fx: 'mesh' })
  if (near) { k.tube(range(26).map((i) => { const a = i * 1.7, r = 0.42 * ((i * 0.618) % 1) + 0.05; return [x + Math.cos(a) * r * w, y + h * (1 - (r * 1.9) ** 2) * 0.95 + 0.02, z + Math.sin(a) * r * d] as V3 }), 0.012, { ...ROPE, color: 0xb7ab86 }, 90, 5); for (const i of range(6)) k.ball(0.045, { color: 0xd8651f, rough: 0.5 }, x + Math.cos(i * 2.4) * w * 0.33, y + h * 0.62, z + Math.sin(i * 2.4) * d * 0.33, 1.4, 1, 1, 8) }
}
/** Rows of slats or thatch on a round roof carried by hoops; `y` is the height over the middle at a place across, -1..1. */
export function hoops(k: Form, zs: number[], half: number, base: number, rise: number, r: number, look: Look) { for (const z of zs) k.tube(steps(0, Math.PI, 10).map((a) => [Math.cos(a) * half, base + Math.sin(a) * rise, z] as V3), r, look, 20, 6) }
/** Steering wheel in a plane that faces aft and up. */
export function wheel(k: Form, m: THREE.Matrix4, r = 0.19, rim: Look = MAHOGANY, spokes = 3, knobs = false) {
  const near = isNear(k)
  k.add(new THREE.TorusGeometry(r, 0.013, near ? 8 : 4, near ? 30 : 10), rim, m).add(new THREE.CylinderGeometry(0.035, 0.035, 0.03, near ? 14 : 6).rotateX(Math.PI / 2), CHROME, m)
  for (const i of range(spokes)) { const a = (i * Math.PI * 2) / spokes, e = r + (knobs ? 0.09 : -0.005); a3.set(0, 0, 0).applyMatrix4(m); b3.set(Math.sin(a) * e, Math.cos(a) * e, 0).applyMatrix4(m); k.rod(a3.clone(), b3.clone(), knobs ? 0.012 : 0.007, knobs ? rim : CHROME, 6) }
}
/** Rail of posts and bars through these points at deck height. */
export function pushpit(k: Form, pts: V3[], high = 0.55, look: Look = CHROME, r = 0.013, mid = true) {
  const up = (d: number) => pts.map(([x, y, z]) => [x, y + d, z] as V3)
  for (const p of pts) k.rod(p, [p[0], p[1] + high, p[2]], r * 0.9, look, 6)
  k.tube(up(high), r, look, pts.length * 5, 6); if (mid && isNear(k)) k.tube(up(high * 0.5), r * 0.6, look, pts.length * 5, 5)
}
/** Plant in a pot: a tuft of pointed leaves over a rounded body. */
export function pot(k: Form, x: number, y: number, z: number, r: number, green: number, scale = 1.7) {
  const near = k.q >= 0.5
  k.lathe([[0.001, 0], [r * 0.68, 0], [r, r * 1.35], [r * 1.08, r * 1.36], [r * 1.08, r * 1.6], [r * 0.95, r * 1.6], [r * 0.9, r * 1.4], [0.001, r * 1.4]], { color: 0xa4583a, rough: 0.85 }, new THREE.Matrix4().makeTranslation(x, y, z), 14)
  const n = near ? 26 : 6, pos: V3[][] = []
  for (const i of range(n)) {
    // Golden angle spreads the leaves evenly; the outer ones hang lower.
    const a = i * 2.39996, t = Math.sqrt((i + 0.5) / n), h = r * scale * (1.5 - t * 0.85), o = r * scale * t * 0.95, c = Math.cos(a), s = Math.sin(a), w = r * 0.24, y1 = y + r * 1.4
    pos.push([[x + c * o * 0.15, y1, z + s * o * 0.15], [x + c * o * 0.6 - s * w, y1 + h * 0.75, z + s * o * 0.6 + c * w], [x + c * o * 1.15, y1 + h * (1.05 - t * 0.35), z + s * o * 1.15], [x + c * o * 0.6 + s * w, y1 + h * 0.75, z + s * o * 0.6 - c * w]])
  }
  const c = new THREE.Color(green), g = pos.map((p, i) => ({ p, look: { color: c.clone().multiplyScalar(0.7 + ((i * 7) % 10) / 14).getHex(), rough: 0.7, ao: 0.85 } as Look }))
  for (const { p, look } of g) k.skin([[p[0], p[1]], [p[3], p[2]]], look, { double: true })
}
/** Small things on a table */
export function table(k: Form, x: number, y: number, z: number) {
  if (!isNear(k)) return
  k.lathe([[0.001, 0], [0.036, 0], [0.036, 0.15], [0.013, 0.21], [0.013, 0.28], [0.001, 0.28]], { color: 0x1d3a22, rough: 0.08, enamel: true }, move(x, y, z), 12)
  for (const [a, b] of [[0.14, 0.06], [-0.1, 0.13]]) k.lathe([[0.001, 0], [0.028, 0], [0.004, 0.008], [0.004, 0.07], [0.034, 0.11], [0.03, 0.16], [0.028, 0.16], [0.03, 0.11], [0.001, 0.075]], { color: 0xb9c4c2, rough: 0.05, enamel: true }, move(x + a, y, z + b), 12)
}
/** Lines painted on a wall as a frame; `at` comes from panel(). */
export function outline(k: Form, at: (u: number, v: number, o?: number) => V3, u0: number, u1: number, v0: number, v1: number, du: number, dv: number, look: Look) {
  const o = 0.003, q = (a: number, b: number, c: number, d: number) => k.skin([[at(a, c, o), at(b, c, o)], [at(a, d, o), at(b, d, o)]], look, { flip: true })
  q(u0, u1, v0, v0 + dv); q(u0, u1, v1 - dv, v1); q(u0, u0 + du, v0 + dv, v1 - dv); q(u1 - du, u1, v0 + dv, v1 - dv)
}
/** Folding or fixed chair, looking towards -z before turning. */
export function chair(k: Form, m: THREE.Matrix4, look: Look, seat: Look = look) {
  const b = (w: number, h: number, d: number, l: Look, x: number, y: number, z: number, rx = 0) => k.boxAt(w, h, d, isNear(k) ? 0.006 : 0, l, m.clone().multiply(move(x, y, z, rx)))
  for (const x of [-0.19, 0.19]) { b(0.03, 0.44, 0.03, look, x, 0.22, -0.18); b(0.03, 0.88, 0.03, look, x, 0.44, 0.19, -0.06) }
  b(0.42, 0.03, 0.4, seat, 0, 0.44, 0); b(0.42, 0.09, 0.02, seat, 0, 0.82, 0.21, -0.06); if (isNear(k)) b(0.42, 0.06, 0.02, seat, 0, 0.66, 0.2, -0.06)
}
export { ALLOY, CHROME, TRIM }
