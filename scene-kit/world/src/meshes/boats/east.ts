import * as THREE from 'three'
import { Form, move, type Look, type V3 } from '../vehicles/form'
import { bend, lerp, range, steps, type Fn } from '../vehicles/curves'
import { Hull, ROPE, cleat, rolled, rope, type Lines } from '../vehicles/hull'
import { QUAY } from '../vehicles/boats'
import { NAME, NUMBER, thatch } from './skin'
import { IRON, MAHOGANY, SPAR, TEAK, WHITE, booth, bucket, chair, cloth, cushion, deck, enamel, flag, heap, hoops, isNear, joints, lantern, lettered, lifebuoy, panel, pictured, pot, pushpit, sternName, table, tyres, wheel, wood, type Hole } from './parts'

const DARK: Look = { color: 0x10181a, rough: 0.06 }, STRAW: Look = { color: 0xb59a63, rough: 0.95, fx: 'cloth' }
const V = (x: number, y: number, z: number): V3 => [x, y, z]
/** Cloth or mats over hoops: half round, sagging a little between them. `half` and `rise` may change along z. */
function vault(k: Form, z0: number, z1: number, half: Fn, base: Fn, rise: Fn, look: Look, { n = 10, m = 12, sag = 0.015, under = look, flat = 1 } = {}) {
  const near = isNear(k), far = k.q < 0.3, N = near ? n : far ? 2 : 4, M = near ? m : far ? 4 : 6
  const row = (z: number, i: number, d: number) => steps(0, Math.PI, M).map((a) => { const c = Math.cos(a), s = Math.sin(a) ** flat, e = i % 2 ? sag : 0; return [c * (half(z) - d - e), base(z) + s * (rise(z) - d - e), z] as V3 })
  const zs = steps(z0, z1, N)
  k.skin(zs.map((z, i) => row(z, i, 0)), look).skin(zs.map((z, i) => row(z, i, 0.02)), { ...under, ao: 0.55 }, { flip: true })
}

/** Dhow as they lie along the creek in Dubai: high carved stern, raked stem, cargo on deck, awning over the poop. */
export function dhow(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 48, BODY = wood(variant & 1 ? 0x6f4526 : 0x8a5a30, 0.6), L = 17.5
  const s: Lines = { length: L, beam: bend([[-0.004, 0.03], [0.12, 0.9, 0.1], [0.4, 2.05, 0.2], [0.75, 2.2, 0.15], [1, 1.75]]), sheer: bend([[0, 2.9], [0.14, 1.95, 0.12], [0.4, 1.35, 0.2], [0.68, 1.45, 0.12], [0.78, 2.25, 0.08], [1, 2.75]]), keel: bend([[0, 0.2], [0.18, -0.6, 0.12], [1, -0.8]]), full: bend([[0, 1.1], [0.35, 0.6, 0.2], [1, 0.45]]), rake: [2.6, 0.9] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d, low = (t: number) => Math.min(s.sheer(t) - 0.35, 1.05)
  k.both((f) => {
    h.strip(f, enamel(0xd9d4c4), undefined, () => 0.22, { n: N, m: 2 }); h.strip(f, BODY, () => 0.22, below(0.34), { n: N, m: 5 }); h.strip(f, enamel(variant & 1 ? 0x2a6f7d : 0x2f6f9a), below(0.34), below(0.22), { n: N, m: 1 }); h.strip(f, BODY, below(0.22), undefined, { n: N, m: 1 })
    if (!far) { f.sweep(h.rail(0, 0.02, near ? 44 : 12), [[-0.1, -0.03], [0.06, -0.03], [0.06, 0.02], [-0.1, 0.02]], wood(0x5b3819), { cap: false }); h.strip(f, { ...BODY, ao: 0.7 }, low, undefined, { inside: true, n: 26, m: 2, t0: 0.02 }) }
    if (near) { for (const y of [0.42, 0.62]) f.sweep(steps(0.12, 0.99, 34).map((t) => { const p = h.point(t, h.at(t, s.sheer(t) * y + 0.1)); return [p[0] + 0.014, p[1], p[2]] as V3 }), [[-0.016, -0.045], [0.02, -0.035], [0.02, 0.035], [-0.016, 0.045]], wood(0x5b3819), { cap: false }); for (const i of range(26)) { const t = 0.8 + (i % 13) * 0.0148, y = s.sheer(t) - (i < 13 ? 0.5 : 0.72), p = h.point(t, h.at(t, y)); f.box(0.02, 0.16, 0.16, 0, enamel([0xd9a83a, 0x2f6f9a][i % 2]), p[0] + 0.004, y, p[2], 0, 0, 0.78) } }
  })
  joints(k, h, 9, { v0: 0.42, v1: 0.92, t0: 0.05 })
  h.transom(k, BODY); if (!far) { for (const [x, w] of [[-0.85, 0.5], [0, 0.6], [0.85, 0.5]]) k.box(w, 0.42, 0.03, 0.01, enamel(0x2f6f9a), x, 1.95, h.stern(1.95) + 0.01).box(w - 0.12, 0.3, 0.04, 0.005, { ...DARK, enamel: true }, x, 1.95, h.stern(1.95) + 0.014) }
  // Main deck and the raised poop
  const floor = (t0: number, t1: number, y: Fn) => { const ts = steps(t0, t1, near ? 14 : 4), w = ts.map((t) => h.wide(t, y(t), 0.05)); k.skin([ts.map((t, i) => [-w[i], y(t), h.z(t)] as V3), ts.map((t, i) => [w[i], y(t), h.z(t)] as V3)], { ...wood(0xa08a68, 0.85, 0.9), turn: true }, { flip: true }) }
  floor(0.06, 0.78, (t) => Math.max(low(t) + 0.02, t < 0.2 ? lerp(1.9, 1.07, t / 0.2) : 0)); floor(0.76, 0.99, (t) => s.sheer(t) - 0.55); if (!far) h.bulkhead(k, BODY, 0.77, 1.05, 1.7)
  // Stem post, mast leaning forward with its long yard
  k.sweep([[0, 2.2, -8.35], [0, 2.95, -8.95], [0, 3.35, -9.35]], [[-0.07, -0.14], [0.07, -0.14], [0.07, 0.14], [-0.07, 0.14]], BODY, { up: [0, 0.6, 1], scale: (i) => [1, 0.9, 0.7][i] })
  k.rod([0, 1.0, -1.9], [0, 9.2, -3.1], 0.15, SPAR, far ? 5 : 12, 0.08, false).rod([0, 6.2, -7.2], [0, 9.9, 3.2], 0.075, SPAR, far ? 4 : 9, 0.05, false)
  k.rod([0, 6.5, -6.5], [0, 9.6, 2.6], 0.14, cloth(0xd9d0b8), far ? 5 : 10, 0.1, false)
  if (!far) for (const e of [V(-2.0, 1.4, -0.4), V(2.0, 1.4, -0.4), V(-2.0, 1.45, 0.8), V(2.0, 1.45, 0.8), V(0, 3.1, -9.1)]) k.rod([0, 9.0, -3.07], e, 0.014, ROPE, 4)
  // Awning on the poop, a cabin under it, wheel
  const roofY = 4.35
  k.box(3.4, 0.06, 4.0, 0, { color: 0xd6d2c2, rough: 0.8 }, 0, roofY, 6.6); k.both((f) => { for (const z of [4.8, 6.6, 8.4]) f.rod([1.55, 1.8, z], [1.6, roofY, z], 0.045, WHITE, far ? 4 : 8); if (near) f.skin(steps(4.6, 8.6, 30).map((z, i) => [[1.7, roofY, z], [1.72, roofY - 0.2 - 0.03 * (i % 2), z]] as V3[]), cloth(0x2f6f9a), { double: true }) })
  if (far) { k.box(2.2, 1.7, 1.5, 0, WHITE, 0, 2.95, 5.7).box(2.24, 0.6, 1.54, 0, DARK, 0, 3.25, 5.7).box(2.8, 1.0, 3.0, 0, { color: 0x4a6a80, rough: 0.8 }, 0, 1.55, 1.6); return k }
  booth(k, 1.1, 2.0, 3.8, 5.0, 6.45, WHITE, { frame: enamel(0x2f6f9a), door: enamel(0x2f6f9a), inside: { ...WHITE, ao: 0.6 }, bar: [0.06, 0.02], boards: 0.18 }, { side: 2 })
  wheel(k, move(0, 3.0, 7.05), 0.45, MAHOGANY, 8, true); k.box(0.12, 1.0, 0.3, 0.01, MAHOGANY, 0, 2.5, 6.9)
  // Cargo as it stands on the quays there: fridges in cartons, tyres, sacks under a sheet
  const stack: [number, number, number, number, number, number, Look][] = [[-1.0, 0.45, 0.2, 0.8, 0.9, 0.8, { color: 0xa9824f, rough: 0.9 }], [-0.1, 0.5, 0.1, 0.9, 1.0, 0.7, { color: 0xb08a58, rough: 0.9 }], [0.9, 0.4, 0.3, 0.8, 0.8, 0.9, { color: 0x9c7848, rough: 0.9 }], [-0.9, 0.35, 1.2, 1.0, 0.7, 0.9, { color: 0xb8925e, rough: 0.9 }], [0.2, 0.45, 1.2, 0.8, 0.9, 0.9, { color: 0xa47d4c, rough: 0.9 }], [-0.4, 1.15, 0.7, 0.9, 0.5, 0.8, { color: 0xb08a58, rough: 0.9 }]]
  for (const [x, y, z, a, b, c, l] of stack) { k.box(a, b, c, near ? 0.01 : 0, l, x, 1.07 + y, z, 0, x * 0.05); if (near) k.box(0.05, b + 0.004, c + 0.004, 0, { color: 0xd2c29a, rough: 0.5 }, x, 1.07 + y, z, 0, x * 0.05) }
  heap(k, 0, 1.07, 3.0, 2.6, 1.6, 0.8, 0x2f6b8f); if (near) { for (const i of range(5)) k.add(new THREE.TorusGeometry(0.3, 0.11, 8, 20).rotateX(Math.PI / 2), { color: 0x18181a, rough: 0.9 }, move(1.25, 1.2 + i * 0.2, 1.5)); for (const i of range(6)) k.ball(0.32, cloth(0xd0c4a4), -0.8 + (i % 3) * 0.55, 1.25 + Math.floor(i / 3) * 0.28, -0.8, 1, 0.5, 1.4, 10); rolled(k, 0.6, 1.07, -3.6, 0.28); lifebuoy(k, [1.14, 3.0, 5.7], [1, 0, 0], 0.27); table(k, 0.8, 2.6, 7.6) }
  lettered(k, h, NAME(), 0.12, 0.34, (t) => s.sheer(t) - 0.75, (t) => s.sheer(t) - 0.48, 0.02); sternName(k, NAME(0xc99a3c), 3.0, 1.3, 1.5, h.stern(1.3) + 0.01, h.stern(1.5) - h.stern(1.3)); flag(k, [0, 2.75, 8.6], 1.9, 0.9, 0.25)
  tyres(k, h, 0.75, [-1.5, 1.5, 4.5, 7], 0.3, 1.5)
  if (moored) {
    k.both((f) => cleat(f, 1.0, 2.0, -5.4))
    rope(k, [1.0, 2.05, -5.6], [2.22 + QUAY.gap, QUAY.top, -7.6], 0.12, 0.02); rope(k, [1.7, 2.6, 8.2], [2.22 + QUAY.gap, QUAY.top, 9.2], 0.1, 0.02)
  }
  return k
}

/** Abra, the little open ferry across Dubai Creek: passengers sit back to back on a box over the engine, under an awning. */
export function abra(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 36, BODY = wood(0x7a4a26, 0.55), top = cloth([0xe9e2cc, 0x2f6f7d][variant & 1])
  const s: Lines = { length: 9.6, beam: bend([[-0.004, 0.03], [0.1, 0.65, 0.08], [0.3, 1.3, 0.15], [0.75, 1.35, 0.15], [1, 0.6]]), sheer: bend([[0, 1.45], [0.15, 0.95, 0.12], [0.5, 0.72, 0.2], [0.85, 0.8, 0.1], [1, 1.05]]), keel: () => -0.45, full: bend([[0, 1.1], [0.35, 0.5, 0.2], [1, 0.6]]), rake: [1.0, 0.5] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d
  k.both((f) => {
    h.strip(f, enamel(0x7e2a20), undefined, () => 0.1, { n: N, m: 2 }); h.strip(f, BODY, () => 0.1, below(0.16), { n: N, m: 3 }); h.strip(f, enamel(0xe2ddcc), below(0.16), below(0.07), { n: N, m: 1 }); h.strip(f, BODY, below(0.07), undefined, { n: N, m: 1 })
    if (!far) f.sweep(h.rail(0, 0.015, near ? 34 : 9), [[-0.1, -0.02], [0.05, -0.02], [0.055, 0.015], [-0.1, 0.015]], wood(0x5b3819), { cap: false })
  })
  joints(k, h, 5, { v0: 0.4, v1: 0.85 }); h.transom(k, BODY)
  const deckY = deck(k, h, 0.004, 0.98, { ...wood(0x9b7f58, 0.8), turn: true }, { crown: 0.015, plank: 0.14, lift: -0.06, inset: 0.05, n: 16 })
  const z0 = -2.5, z1 = 2.7, yb = 0.68, yr = 2.72
  vault(k, z0 - 0.4, z1 + 0.4, () => 1.5, () => yr - 0.2, () => 0.36, top, { sag: 0.02, under: cloth(0xcfc6ae), flat: 1.4 })
  k.both((f) => { for (const z of steps(z0, z1, far ? 1 : 3)) f.rod([h.point(z / 9.6 + 0.5, 1)[0] - 0.1, 0.72, z], [1.38, yr - 0.16, z], 0.03, SPAR, far ? 3 : 8); if (near) f.skin(steps(z0 - 0.4, z1 + 0.4, 36).map((z, i) => [[1.5, yr - 0.2, z], [1.51, yr - 0.4 + (i % 2) * 0.03, z]] as V3[]), top, { double: true }) })
  k.box(1.15, 0.42, z1 - z0, 0.02, wood(0x8a5a30), 0, yb + 0.22, 0.1).box(1.35, 0.045, z1 - z0 + 0.1, 0.01, { ...wood(0xa97a48), turn: true }, 0, yb + 0.45, 0.1)
  if (far) return k
  k.box(0.05, 0.36, z1 - z0, 0.01, TEAK, 0, yb + 0.66, 0.1).both((f) => { for (const z of steps(z0 + 0.4, z1 - 0.3, 3)) f.box(0.34, 0.05, 1.1, 0.02, cloth(0x9c3a2a), 0.36, yb + 0.49, z - 0.02) })
  if (near) for (const i of range(4)) { const z = -1.8 + i * 1.3; lantern(k, 0, yr - 0.02, z, 0xffe2b0, 0.9, 0.8); for (const e of [-1, 1]) k.box(0.36, 0.12, 0.28, 0.04, { color: 0xd0591f, rough: 0.7 }, e * 1.0, yr - 0.26, z) }
  // The ferryman's pit in the middle of the back, tiller wheel, fare box
  wheel(k, move(0, 1.35, 2.95), 0.24, MAHOGANY, 6, true); k.box(0.1, 0.65, 0.1, 0.01, MAHOGANY, 0, 1.0, 2.86).box(0.6, 0.35, 0.4, 0.02, BODY, 0, 0.88, 3.5); cushion(k, 0.56, 0.08, 0.38, cloth(0x2f4c7a), move(0, 1.1, 3.5))
  k.sweep([[0, 1.1, -4.62], [0, 1.6, -4.85], [0, 1.95, -5.0]], [[-0.05, -0.09], [0.05, -0.09], [0.05, 0.09], [-0.05, 0.09]], BODY, { up: [0, 0.4, 1], scale: (i) => [1, 0.9, 0.6][i] })
  tyres(k, h, 0.42, [-2, 0.2, 2.4], 0.23, 0.72); lettered(k, h, NUMBER(), 0.12, 0.3, below(0.48), below(0.22), 0.012); if (near) { rolled(k, 0, deckY, -3.5, 0.18); bucket(k, 0.7, 0.75, 3.3); lifebuoy(k, [0, 2.1, z1 + 0.05], [0, 0, 1], 0.24) }
  flag(k, [0, 0.98, 4.6], 1.2, 0.5); k.both((f) => cleat(f, 0.45, moored ? 0.95 : deckY(0.45, -3.6), -3.6))
  if (!moored) return k
  rope(k, [0.4, 1.0, -3.6], [1.38 + QUAY.gap, QUAY.top, -4.6], 0.12, 0.013); rope(k, [0.6, 0.9, 4.0], [1.38 + QUAY.gap, QUAY.top, 4.9], 0.1, 0.013)
  return k
}

/** Trajinera of Xochimilco: painted punt with a flowered arch and a long table under its roof. */
export function trajinera(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, [A, B, C] = [[0xd2232a, 0xf2c21a, 0x1f8a5a], [0x1f6fb8, 0xe86aa0, 0xf2c21a], [0xe07a1f, 0x7a2f8a, 0xf0ede2]][variant % 3], L = 11.4, W = 1.12
  // Flat bottom that lifts at both ends; sides nearly upright
  const floorY = (z: number) => -0.18 + 0.42 * Math.max(0, (Math.abs(z) - 3.9) / 1.8) ** 1.7, sideY = (z: number) => 0.42 + 0.3 * Math.max(0, (Math.abs(z) - 3.6) / 2.1) ** 1.6, w = (z: number) => W - 0.16 * Math.max(0, (Math.abs(z) - 3.8) / 1.9) ** 1.5, zs = steps(-L / 2, L / 2, near ? 30 : far ? 5 : 12)
  k.both((f) => {
    const strip = (a: number, b: number, look: Look, o = 0) => f.skin([zs.map((z) => [w(z) - 0.09 * (1 - a) + o, lerp(floorY(z), sideY(z), a), z] as V3), zs.map((z) => [w(z) - 0.09 * (1 - b) + o, lerp(floorY(z), sideY(z), b), z] as V3)], look)
    strip(0, 0.55, enamel(C)); strip(0.55, 0.84, enamel(A)); strip(0.84, 1, enamel(B))
    f.sweep(zs.map((z) => [w(z), sideY(z) + 0.012, z] as V3), [[-0.06, -0.018], [0.03, -0.018], [0.03, 0.018], [-0.06, 0.018]], enamel(A), { cap: false })
    if (!far) f.skin([zs.map((z) => [w(z) - 0.14, Math.max(0.05, floorY(z) + 0.05), z] as V3), zs.map((z) => [w(z) - 0.05, sideY(z), z] as V3)], wood(0x9a7345, 0.8, 0.7), { flip: true })
  })
  k.skin([zs.map((z) => [-w(z) + 0.1, Math.max(0.06, floorY(z) + 0.06), z] as V3), zs.map((z) => [w(z) - 0.1, Math.max(0.06, floorY(z) + 0.06), z] as V3)], { ...wood(0x94754c, 0.85, 0.8), turn: true }, { flip: true })
  for (const e of [-1, 1]) { const z = e * (L / 2), a = w(z); k.skin([[[-a + 0.09, floorY(z), z], [a - 0.09, floorY(z), z]], [[-a, sideY(z), z], [a, sideY(z), z]]], enamel(B), { double: true }).box(a * 2, 0.04, 0.5, 0, wood(0x8a6a45), 0, sideY(z) + 0.01, z - e * 0.25) }
  // Roof on posts: a shallow vault, painted edges, papel picado along it
  const z0 = -3.7, z1 = 3.9, top = 2.12
  vault(k, z0, z1, () => 1.12, () => top, () => 0.34, enamel(B), { sag: 0, under: enamel(0xf0e6c8), n: 6 }); k.both((f) => { f.box(0.05, 0.16, z1 - z0, 0, enamel(A), 1.12, top - 0.05, (z0 + z1) / 2); for (const z of steps(z0 + 0.1, z1 - 0.1, far ? 1 : 5)) f.rod([1.0, 0.45, z], [1.08, top, z], 0.026, enamel(C), far ? 3 : 8) })
  if (near) k.both((f) => { for (const i of range(26)) { const z = z0 + 0.15 + i * 0.29, c = [0xe23a57, 0xf2c21a, 0x39a35c, 0x2f6fc4, 0xf2f0ea, 0xe4742c, 0x9a3aa8][i % 7]; f.skin([[[1.13, top - 0.14, z - 0.12], [1.13, top - 0.14, z + 0.12]], [[1.14, top - 0.34, z - 0.11], [1.14, top - 0.34, z + 0.11]], [[1.14, top - 0.3, z - 0.06], [1.14, top - 0.38, z + 0.05]]], cloth(c), { double: true }) } })
  // The arch at the bow: a painted gable with the name and paper flowers
  const za = -3.86, ring = steps(0, Math.PI, near ? 22 : 7), out = (a: number, r: number, h: number): V3 => [Math.cos(a) * r, top - 0.12 + Math.sin(a) ** 0.8 * h, za]
  k.skin([ring.map((a) => out(a, 1.2, 0.98)), ring.map((a) => out(a, 0.95, 0.42))], enamel(A), { double: true }); k.both((f) => f.box(0.22, 1.62, 0.05, 0, enamel(A), 1.08, 1.24, za))
  pictured(k, [[[1.9, top + 0.42, za - 0.012], [-1.9, top + 0.42, za - 0.012]], [[1.9, top + 0.68, za - 0.012], [-1.9, top + 0.68, za - 0.012]]], NAME())
  const FLOWER = [0xf2c21a, 0xe23a57, 0xf4f0e6, 0xe4742c, 0xc83a9a]
  for (const i of range(near ? 46 : far ? 3 : 14)) { const n = near ? 46 : far ? 3 : 14, a = ((i + 0.5) / n) * Math.PI, p = out(a, 1.16, 0.93); k.ball(near ? 0.075 : far ? 0.26 : 0.14, { color: FLOWER[i % 5], rough: 0.85 }, p[0], p[1], za - 0.03 + (i % 2) * 0.03, 1, 1, 0.7, near ? 7 : 5) }
  if (near) k.both((f) => { for (const i of range(14)) f.ball(0.06, { color: FLOWER[(i * 3) % 5], rough: 0.85 }, 1.08 + (i % 2) * 0.05 - 0.02, 0.6 + i * 0.1, za - 0.04, 1, 1, 0.7, 7); for (const i of range(10)) f.box(0.05, 0.02, 0.22, 0, { color: 0x3f7a35, rough: 0.8 }, 1.02 + (i % 2) * 0.13, 0.62 + i * 0.15, za - 0.05, 0.5, i, 0.6) })
  // Long table with chairs down both sides
  k.box(0.72, 0.04, 6.4, 0, enamel(B), 0, 0.8, 0.2)
  if (far) { k.both((f) => f.box(0.4, 0.8, 6, 0, enamel(C), 0.7, 0.5, 0.2)); return k }
  for (const z of [-2.6, 0.2, 3.0]) k.box(0.5, 0.7, 0.06, 0, wood(0x7a5a36), 0, 0.42, z)
  for (const i of range(near ? 9 : 5)) for (const e of [-1, 1]) chair(k, move(e * 0.72, 0.06, -2.7 + i * (near ? 0.72 : 1.4), 0, e * (Math.PI / 2) + Math.sin(i * 7 + e) * 0.12, 0, 0.94), enamel([A, C, B][(i + (e > 0 ? 1 : 0)) % 3]), { color: 0xc9a85c, rough: 0.9, fx: 'cloth' })
  if (near) { for (const z of [-1.8, 0.3, 2.2]) table(k, 0.05, 0.82, z); bucket(k, 0, 0.82, 1.3, 0x9aa0a2, 0.13); for (const i of range(4)) k.lathe([[0.001, 0], [0.1, 0], [0.13, 0.05], [0.12, 0.05], [0.09, 0.01], [0.001, 0.01]], enamel(FLOWER[i]), move(-0.15 + (i % 2) * 0.3, 0.82, -2.3 + i * 1.5), 14); rolled(k, 0.2, sideY(L / 2) + 0.03, L / 2 - 0.25, 0.17) }
  // Pole of the boatman
  k.rod([-0.7, 0.62, 5.4], [-0.95, 0.75, -2.2], 0.026, { ...SPAR, color: 0xb98d55 }, 8, 0.022)
  if (!moored) return k
  rope(k, [0.6, 0.62, -5.2], [W + QUAY.gap, QUAY.top, -5.8], 0.1, 0.011); rope(k, [0.6, 0.62, 5.2], [W + QUAY.gap, QUAY.top, 5.9], 0.1, 0.011)
  return k
}

/** Black-awning boat of the canal towns south of the Yangtze: mats on hoops over a narrow hull, one long oar at the back. */
export function sampan(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 34, BODY = wood(0x4e3220, 0.5), MAT = thatch(variant & 1 ? 0x9a7f4f : 0x2a2622)
  const s: Lines = { length: 7.3, beam: bend([[-0.004, 0.26], [0.12, 0.5, 0.1], [0.45, 0.78, 0.25], [0.85, 0.62, 0.12], [1, 0.36]]), sheer: bend([[0, 0.68], [0.2, 0.42, 0.18], [0.75, 0.4, 0.2], [1, 0.78]]), keel: bend([[0, 0.3], [0.15, -0.08, 0.1], [0.85, -0.1, 0.1], [1, 0.36]]), full: () => 0.45, rake: [0.35, 0.3] }
  const h = new Hull(s)
  k.both((f) => { h.strip(f, BODY, undefined, undefined, { n: N, m: 5 }); if (!far) { h.strip(f, { ...BODY, ao: 0.6 }, () => 0.02, undefined, { inside: true, n: 20, m: 2, t0: 0.12, t1: 0.9 }); f.sweep(h.rail(0, 0.01, near ? 30 : 9), [[-0.05, -0.018], [0.03, -0.018], [0.03, 0.014], [-0.05, 0.014]], wood(0x6b4527), { cap: false }) } })
  joints(k, h, 4, { v0: 0.35, v1: 0.8 }); h.transom(k, BODY); { const a = h.rail(0, 0, 2)[0]; k.skin([[[-0.26, 0.31, a[2] + 0.36], [0.26, 0.31, a[2] + 0.36]], [[-0.26, 0.68, a[2]], [0.26, 0.68, a[2]]]], BODY) }
  const foredeck = deck(k, h, 0.004, 0.2, { ...wood(0x7d5a38, 0.7), turn: true }, { crown: 0.0, plank: 0.1 })
  deck(k, h, 0.76, 1, { ...wood(0x7d5a38, 0.7), turn: true }, { crown: 0.0, plank: 0.1 }); h.floor(k, { ...wood(0x7a5c3c, 0.8, 0.6), turn: true }, () => 0.06, 0.2, 0.76, { board: 0.12 })
  // Three overlapping awnings, the middle one can slide
  for (const [a, b, d] of [[-1.75, -0.45, 0], [-0.55, 0.85, 0.05], [0.75, 1.85, 0]]) vault(k, a, b, (z) => h.point(z / 7.3 + 0.5, 1)[0] + d, () => 0.42, () => 0.82 + d, MAT, { sag: 0.004, under: { ...STRAW, color: 0x8f7446 }, n: 6 })
  if (far) { k.rod([0.1, 0.9, 3.4], [0.5, -0.1, 6.0], 0.035, SPAR, 4); return k }
  for (const z of [-1.75, -0.45, 0.85, 1.85]) hoops(k, [z], h.point(z / 7.3 + 0.5, 1)[0] + (Math.abs(z) < 1 ? 0.06 : 0.01), 0.42, Math.abs(z) < 1 ? 0.88 : 0.83, 0.014, { color: 0xa9854c, rough: 0.6 })
  if (near) for (const z of steps(-1.7, 1.8, 26)) k.both((f) => f.tube(steps(0.05, 1.5, 6).map((a) => { const w = h.point(z / 7.3 + 0.5, 1)[0] + (z > -0.55 && z < 0.85 ? 0.056 : 0.006); return [Math.cos(a) * w, 0.42 + Math.sin(a) * (z > -0.55 && z < 0.85 ? 0.876 : 0.826), z] as V3 }), 0.004, { color: variant & 1 ? 0x6b5530 : 0x3a332a, rough: 0.9 }, 6, 3))
  // Benches with a small tea table inside, stool and lantern outside, the oar on its pin
  k.box(0.5, 0.03, 0.34, 0.005, MAHOGANY, 0, 0.36, 0.1); k.both((f) => f.box(0.26, 0.04, 2.6, 0.005, wood(0x6b4527), 0.52, 0.3, 0)); if (near) { k.lathe([[0.001, 0], [0.05, 0], [0.065, 0.05], [0.05, 0.09], [0.02, 0.1], [0.001, 0.12]], enamel(0xd9d4c4), move(0, 0.375, 0.1), 14); for (const [x, z] of [[-0.14, 0.02], [0.15, 0.17]]) k.lathe([[0.001, 0], [0.018, 0], [0.028, 0.035], [0.024, 0.035], [0.001, 0.008]], enamel(0xe9e6da), move(x, 0.375, z), 10) }
  k.ball(0.12, { color: 0xc4281f, rough: 0.6, glow: 0.7 }, 0.0, 1.02, -1.95, 1, 0.85, 1, 14).rod([0, 1.12, -1.95], [0, 1.22, -1.75], 0.005, ROPE, 4); if (near) k.rod([0, 0.92, -1.95], [0, 0.8, -1.95], 0.012, { color: 0xe0b23c, rough: 0.8 }, 6)
  k.tube([[-0.1, 1.25, 2.3], [0.1, 0.92, 3.4], [0.3, 0.4, 4.5], [0.52, -0.1, 5.5]], 0.028, { ...SPAR, color: 0x8f6a3c }, 14, 8).box(0.2, 0.02, 1.1, 0.006, wood(0x8f6a3c), 0.5, -0.04, 5.45, 0.44, 0.2).rod([0.1, 0.78, 3.4], [0.1, 0.94, 3.4], 0.02, IRON, 7); chair(k, move(0, 0.42, 2.75, 0, Math.PI, 0, 0.62), wood(0xa9854c))
  if (near) { rolled(k, 0, foredeck, -2.9, 0.13); bucket(k, -0.35, 0.44, 2.4, 0x6b4527, 0.1) }
  if (moored) rope(k, [0.2, 0.62, -3.2], [0.8 + QUAY.gap, QUAY.top, -4.0], 0.14, 0.01)
  return k
}

/** Yakatabune: Japanese pleasure boat with paper screens and rows of red lanterns under a low roof. */
export function yakata(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 42, L = 14.6, w = 1.42
  const s: Lines = { length: L, beam: bend([[-0.004, 0.1], [0.08, 0.95, 0.07], [0.2, 1.52, 0.1], [0.9, 1.55, 0.08], [1, 1.25]]), sheer: bend([[0, 1.35], [0.15, 0.86, 0.12], [0.9, 0.78, 0.1], [1, 0.95]]), keel: () => -0.5, full: bend([[0, 1], [0.15, 0.4, 0.1], [1, 0.35]]), rake: [1.1, 0.3] }
  const h = new Hull(s), BODY = variant & 1 ? wood(0x6b3a1c, 0.45) : enamel(0xdedbd0), TRIMS = enamel(variant & 1 ? 0x17181a : 0x7c1f1c), z0 = -4.6, z1 = 5.2, y0 = 0.82, y1 = 2.3
  k.both((f) => {
    h.strip(f, enamel(0x2b4a5e), undefined, () => 0.08, { n: N, m: 2 }); h.strip(f, BODY, () => 0.08, (t) => s.sheer(t) - 0.14, { n: N, m: 3 }); h.strip(f, TRIMS, (t) => s.sheer(t) - 0.14, undefined, { n: N, m: 1 }); if (!far) f.sweep(h.rail(0.01, 0, near ? 36 : 9), [[-0.05, -0.035], [0.04, -0.03], [0.05, 0], [0.04, 0.025], [-0.05, 0.025]], { color: 0x202224, rough: 0.7 }, { cap: false })
  })
  h.transom(k, BODY)
  const deckY = deck(k, h, 0.004, 1, { ...wood(0x9b7f58, 0.75), turn: true }, { crown: 0.01, plank: 0.14, n: 14 })
  // Roof: dark metal with raised seams, turned-up eaves
  const rz0 = z0 - 0.55, rz1 = z1 + 0.5, prof = (d: number): [number, number][] => [[1.78, 2.3], [1.4, 2.42], [0.75, 2.66], [0, 2.8]].map(([x, y]) => [x, y + d]), ROOF: Look = { color: 0x24282b, rough: 0.75 }
  k.both((f) => { f.skin(steps(rz0, rz1, near ? 2 : 1).map((z) => prof(0.05).map(([x, y]) => [x, y, z] as V3)), ROOF, { flip: true }).skin([rz0, rz1].map((z) => prof(0).map(([x, y]) => [x, y, z] as V3)), wood(0xb08a5a, 0.8, 0.5)).box(0.06, 0.09, rz1 - rz0, 0, TRIMS, 1.78, 2.32, (rz0 + rz1) / 2); for (const z of [rz0, rz1]) f.skin([prof(0).map(([x, y]) => [x, y, z] as V3), prof(0.05).map(([x, y]) => [x, y, z] as V3)], TRIMS, { double: true }) })
  if (near) k.both((f) => { for (const z of steps(rz0 + 0.2, rz1 - 0.2, 24)) f.sweep(prof(0.06).map(([x, y]) => [x, y, z] as V3), [[-0.012, -0.01], [0.012, -0.01], [0.008, 0.018], [-0.008, 0.018]], ROOF, { cap: false }) }).rod([0, 2.88, rz0], [0, 2.88, rz1], 0.055, ROOF, 10, 0.055, false)
  const PAPER: Look = { color: 0xf0e4c6, rough: 0.8, glow: 0.38 }
  if (far) { k.box(w * 2, y1 - y0, z1 - z0, 0, { ...PAPER, color: 0xcdbd98 }, 0, (y0 + y1) / 2, (z0 + z1) / 2).both((f) => f.box(0.1, 0.24, z1 - z0, 0, { color: 0xb3261d, rough: 0.7, glow: 0.35 }, 1.62, 2.1, (z0 + z1) / 2)).box(w * 2 + 0.02, 0.3, z1 - z0 + 0.02, 0, wood(0x5a3a22), 0, y0 + 0.15, (z0 + z1) / 2); return k }
  // Screens: every other pane slid open, so that one looks in on tables and lamps
  const n = 9, DARKWOOD = wood(0x4a2c18, 0.5), len = z1 - z0
  k.both((f) => {
    const at = panel(f, [w, y0, z1], [w, y0, z0], [w, y1, z0], [w, y1, z1], DARKWOOD, range(n).map((i) => [(i + 0.04) / n, (i + 0.96) / n, 0.22, 0.86, 'open'] as Hole), { frame: DARKWOOD, inside: { ...DARKWOOD, ao: 0.6 }, bar: [0.05, 0.02] })
    for (const i of range(n)) {
      const [a, b] = i % 2 ? [(i + 0.04) / n, (i + 0.96) / n] : [(i + 0.04) / n, (i + 0.42) / n]
      f.skin([[at(a, 0.22, -0.02), at(b, 0.22, -0.02)], [at(a, 0.86, -0.02), at(b, 0.86, -0.02)]], PAPER, { double: true })
      if (near) { const m = i % 2 ? 5 : 2; for (const c of range(m + 1)) { const u = lerp(a, b, c / m); f.box(0.012, (y1 - y0) * 0.64, 0.012, 0, DARKWOOD, w - 0.012, lerp(y0, y1, 0.54), z1 - u * len) } for (const r of range(5)) f.box(0.01, 0.01, (b - a) * len, 0, DARKWOOD, w - 0.012, lerp(y0, y1, 0.22 + r * 0.16), z1 - ((a + b) / 2) * len) }
    }
  })
  for (const [z, e] of [[z0, -1], [z1, 1]] as const) panel(k, [-w * e, y0, z], [w * e, y0, z], [w * e, y1 + 0.02, z], [-w * e, y1 + 0.02, z], DARKWOOD, [[0.06, 0.34, 0.22, 0.86, 'open'], [0.38, 0.62, 0.03, 0.9, 'door'], [0.66, 0.94, 0.22, 0.86, 'open']], { frame: DARKWOOD, door: PAPER, inside: DARKWOOD })
  k.box(w * 2 - 0.1, 0.03, len - 0.1, 0, { color: 0xb5a468, rough: 0.9, ao: 0.7 }, 0, y0 + 0.02, (z0 + z1) / 2)
  for (const i of range(near ? 6 : 4)) { const z = z0 + 1 + i * (near ? 1.6 : 2.6); k.box(1.5, 0.05, 0.62, 0, MAHOGANY, 0, y0 + 0.36, z).box(1.3, 0.3, 0.08, 0, MAHOGANY, 0, y0 + 0.18, z).ball(0.12, { color: 0xffe0a4, rough: 0.6, glow: 0.8 }, 0, y1 + 0.08, z, 1, 0.8, 1, 10); if (near) for (const e of [-1, 1]) for (const x of [-0.45, 0.45]) cushion(k, 0.46, 0.07, 0.42, cloth([0x7a2030, 0x30406a][i % 2]), move(x, y0 + 0.07, z + e * 0.56)) }
  // Lanterns under the eaves, all along
  const m = near ? 19 : 9
  k.both((f) => { for (const i of range(m)) { const z = lerp(rz0 + 0.15, rz1 - 0.15, i / (m - 1)); f.lathe([[0.001, -0.15], [0.055, -0.15], [0.09, -0.1], [0.105, 0], [0.09, 0.1], [0.055, 0.15], [0.001, 0.15]], { color: i % 4 === 3 ? 0xf2e8d2 : 0xc4281f, rough: 0.65, glow: 0.62 }, move(1.7, 2.1, z), 12); if (near) f.lathe([[0.058, -0.165], [0.06, -0.14], [0.001, -0.14]], TRIMS, move(1.7, 2.1, z), 10).lathe([[0.001, 0.14], [0.06, 0.14], [0.058, 0.165], [0.001, 0.17]], TRIMS, move(1.7, 2.1, z), 10) } })
  k.both((f) => { pushpit(f, [0.02, 0.07, 0.12, 0.17].map((t) => { const p = h.point(t, 1); return [p[0] - 0.08, p[1] + 0.01, p[2]] as V3 }), 0.5, TRIMS, 0.02); pushpit(f, [0.99, 0.93, 0.88].map((t) => { const p = h.point(t, 1); return [p[0] - 0.08, p[1] + 0.01, p[2]] as V3 }), 0.6, TRIMS, 0.02) })
  booth(k, 0.6, 0.85, 2.0, 5.95, 6.8, BODY, { frame: TRIMS, door: MAHOGANY, inside: { ...DARKWOOD, ao: 0.6 } }, { side: 1, top: TRIMS })
  lettered(k, h, NAME(0x101010), 0.1, 0.34, () => 0.28, () => 0.56, 0.008); sternName(k, NAME(0x101010), 1.8, 0.45, 0.6, h.stern(0.45) + 0.006, h.stern(0.6) - h.stern(0.45)); if (near) { rolled(k, 0.2, deckY, -5.9, 0.2); tyres(k, h, 0.35, [-3.5, 0, 3.5], 0.2, 0.72) }
  flag(k, [0, 0.95, 7.1], 1.3, 0.55, 0.1, WHITE); k.both((f) => cleat(f, 0.9, moored ? 0.95 : deckY(0.9, -5.4), -5.4))
  if (!moored) return k
  rope(k, [0.9, 1.0, -5.4], [1.57 + QUAY.gap, QUAY.top, -6.6], 0.07, 0.013); rope(k, [1.2, 0.95, 6.8], [1.57 + QUAY.gap, QUAY.top, 7.5], 0.06, 0.013)
  return k
}

/** Kettuvallam of the Kerala backwaters: tarred, stitched planks and a house of bamboo and thatch. */
export function kettuvallam(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 46, TAR: Look = { surf: 'wood', color: 0x1d1814, rough: 0.55 }, THATCH = thatch([0xa88a54, 0x8a7350][variant & 1]), L = 18
  const s: Lines = { length: L, beam: bend([[-0.004, 0.05], [0.1, 0.75, 0.08], [0.3, 1.85, 0.16], [0.75, 1.9, 0.16], [0.92, 0.8, 0.08], [1.004, 0.05]]), sheer: bend([[0, 1.95], [0.07, 1.15, 0.06], [0.22, 0.72, 0.14], [0.8, 0.7, 0.12], [0.95, 1.1, 0.06], [1, 1.7]]), keel: bend([[0, 0.6], [0.1, -0.15, 0.08], [0.9, -0.2, 0.08], [1, 0.55]]), full: bend([[0, 1], [0.3, 0.5, 0.2], [0.8, 0.5, 0.2], [1, 1]]), rake: [0.5, 0.4] }
  const h = new Hull(s)
  k.both((f) => { h.strip(f, TAR, undefined, undefined, { n: N, m: 6 }); if (!far) f.sweep(h.rail(0, 0.02, near ? 44 : 11), [[-0.09, -0.025], [0.05, -0.025], [0.05, 0.02], [-0.09, 0.02]], TAR, { cap: false }); if (near) for (const v of [0.55, 0.72, 0.88]) for (const i of range(64)) { const t = 0.06 + i * 0.0138, p = h.point(t, v); f.box(0.012, 0.035, 0.01, 0, { color: 0xa08a5c, rough: 0.9 }, p[0] + 0.004, p[1], p[2]) } })
  const deckY = deck(k, h, 0.02, 0.98, { ...wood(0x8f6f48, 0.7), turn: true }, { crown: 0.01, plank: 0.16, n: 18 })
  // Curled ends with brass studs
  for (const e of [-1, 1]) k.tube([[0, e < 0 ? 1.5 : 1.3, e * 8.85], [0, e < 0 ? 2.1 : 1.8, e * 9.15], [0, e < 0 ? 2.45 : 2.05, e * 9.05], [0, e < 0 ? 2.5 : 2.1, e * 8.8]], 0.085, TAR, 14, 8)
  // House: walls of woven bamboo, vault of thatch with raised eyes over the windows
  const z0 = -4.0, z1 = 5.6, w = 1.62, y0 = 0.74, y1 = 1.95, half = (z: number) => 1.9 - 0.12 * ((z - 0.8) / 5) ** 2, rise = (z: number) => 1.15 + 0.12 * Math.cos((z - 0.8) * 0.9)
  const fore = z0 - 1.9
  vault(k, fore, z1 + 0.5, half, () => y1 - 0.12, rise, THATCH, { n: 22, m: 16, sag: 0.03, under: { ...STRAW, color: 0x8f7446 }, flat: 0.85 })
  if (far) { k.box(w * 2, y1 - y0, z1 - z0, 0, { ...STRAW, color: 0xa08250 }, 0, (y0 + y1) / 2, (z0 + z1) / 2).both((f) => { for (const z of [-2.2, 0.8, 3.8]) f.box(0.03, 0.7, 1.2, 0, DARK, w + 0.02, 1.4, z) }); return k }
  // Courses of thatch, each lying over the next lower one with a ragged edge
  if (near) for (const e of [0, 1]) for (const c of range(6)) {
    const a0 = Math.PI / 2 - (c * Math.PI) / 12, a1 = a0 - Math.PI / 12 - 0.06, zs = steps(fore, z1 + 0.5, 64), P = (z: number, a: number, d: number): V3 => [Math.cos(a) * (half(z) + d) * (e ? -1 : 1), y1 - 0.12 + Math.max(0, Math.sin(a)) ** 0.85 * (rise(z) + d), z]
    k.skin([zs.map((z) => P(z, a0, 0.006)), zs.map((z) => P(z, (a0 + a1) / 2, 0.03)), zs.map((z, i) => P(z, Math.max(0.02, a1 + 0.035 * Math.sin(i * 5.1 + c * 2)), 0.05))], THATCH, { flip: e === 0 })
  }
  const MAT = thatch(0xb0905a), POLE: Look = { color: 0xb98d4e, rough: 0.5, enamel: true }, len = z1 - z0
  k.both((f) => { panel(f, [w, y0, z1], [w, y0, z0], [w, y1, z0], [w, y1, z1], MAT, [-2.4, 0.8, 4.0].map((z) => [(z1 - z - 0.65) / len, (z1 - z + 0.65) / len, 0.3, 0.9] as Hole), { frame: MAHOGANY, inside: { ...MAT, ao: 0.6 }, curtain: cloth(0xe6d9b8, 0.8), bars: 1 }); for (const z of steps(z0, z1, near ? 8 : 4)) f.rod([w + 0.03, y0, z], [w + 0.03, y1 + 0.05, z], 0.03, POLE, 8); f.rod([w + 0.04, 1.02, z0], [w + 0.04, 1.02, z1], 0.022, POLE, 7) })
  panel(k, [w, y0, z0], [-w, y0, z0], [-w, y1 + 0.6, z0], [w, y1 + 0.6, z0], MAT, [[0.4, 0.6, 0.02, 0.8, 'door']], { frame: MAHOGANY, door: MAHOGANY }); panel(k, [-w, y0, z1], [w, y0, z1], [w, y1 + 0.6, z1], [-w, y1 + 0.6, z1], MAT, [[0.4, 0.6, 0.02, 0.8, 'door']], { frame: MAHOGANY })
  hoops(k, steps(fore, z1 + 0.5, near ? 8 : 3), 1.95, y1 - 0.12, 1.28, 0.02, POLE)
  if (near) k.both((f) => { for (const a of [0.45, 0.85, 1.25]) f.tube(steps(fore, z1 + 0.5, 12).map((z) => [Math.cos(a) * (half(z) + 0.07), y1 - 0.12 + Math.sin(a) ** 0.85 * (rise(z) + 0.07), z] as V3), 0.012, POLE, 30, 5) })
  // Open lounge in front: posts, low rail, cane chairs, table, steering wheel under an umbrella
  k.both((f) => { const x = (z: number) => h.point(z / L + 0.5, 1)[0] - 0.12; for (const z of [-5.8, -4.9, -4.05]) f.rod([x(z), 0.72, z], [Math.min(1.72, x(z) + 0.25), 2.05, z], 0.03, POLE, 8); f.rod([x(-5.8) + 0.07, 1.15, -5.8], [x(-4.05) + 0.07, 1.15, -4.05], 0.022, POLE, 7) })
  for (const [x, z, r] of [[-0.7, -5.0, 2.4], [0.7, -5.0, -2.4], [-0.6, -4.5, 1.6]]) chair(k, move(x, 0.75, z, 0, r, 0, 1.05), { color: 0xa87a3c, rough: 0.6 }, cloth(0xc9b27a)); k.post(0.25, 0.25, 1.12, 1.15, MAHOGANY, 0, -5.15, 18).post(0.03, 0.03, 0.74, 1.12, MAHOGANY, 0, -5.15, 8); if (near) { table(k, 0, 1.15, -5.15); pot(k, 0.75, 0.75, -6.0, 0.14, 0x55783a); pot(k, -0.75, 0.75, -6.0, 0.14, 0x4d6c36); rolled(k, 0, deckY, -7.0, 0.18); lantern(k, 0, 2.7, -5.1); lifebuoy(k, [w + 0.07, 1.35, -0.8], [1, 0, 0], 0.25) }
  wheel(k, move(0.4, 1.5, -6.0, -0.2), 0.3, MAHOGANY, 6, true); k.box(0.1, 0.8, 0.1, 0.01, MAHOGANY, 0.4, 1.1, -5.9)
  lettered(k, h, NAME(), 0.18, 0.4, (t) => s.sheer(t) - 0.42, (t) => s.sheer(t) - 0.17, 0.012); flag(k, [0, 1.5, 8.5], 1.2, 0.55)
  if (near) k.rod([-1.76, 0.8, -3.2], [-1.78, 0.8, 4.2], 0.03, POLE, 7)
  if (!moored) return k
  rope(k, [0.6, 0.95, -7.0], [1.92 + QUAY.gap, QUAY.top, -8.0], 0.1, 0.014); rope(k, [0.6, 0.95, 7.2], [1.92 + QUAY.gap, QUAY.top, 8.2], 0.1, 0.014)
  return k
}

/** Shikara: long, flat and slim, with a curtained seat of cushions; also found on many Indian lakes and at ghats. */
export function shikara(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, N = far ? 20 : 40, [A, B, C] = [[0xc4281f, 0xe8b321, 0x1f7a5a], [0x1f5f9a, 0xe4742c, 0xf0ede2], [0x8a2f7a, 0xf2c21a, 0x2f8a8a]][variant % 3], WOOD = wood(0x9a6a38, 0.55)
  const s: Lines = { length: 8.8, beam: bend([[-0.004, 0.06], [0.14, 0.4, 0.12], [0.45, 0.66, 0.25], [0.8, 0.55, 0.14], [1, 0.16]]), sheer: bend([[0, 0.95], [0.18, 0.46, 0.16], [0.75, 0.36, 0.2], [1, 0.6]]), keel: bend([[0, 0.62], [0.16, 0.02, 0.12], [0.5, -0.1, 0.3], [0.85, 0.0, 0.12], [1, 0.38]]), full: () => 0.42, rake: [0.2, 0.2] }
  const h = new Hull(s), below = (d: number) => (t: number) => Math.max(s.keel(t) + 0.02, s.sheer(t) - d)
  k.both((f) => { h.strip(f, WOOD, undefined, below(0.13), { n: N, m: 3 }); h.strip(f, enamel(A), below(0.13), below(0.04), { n: N, m: 1 }); h.strip(f, enamel(B), below(0.04), undefined, { n: N, m: 1 }); if (!far) { h.strip(f, { ...WOOD, ao: 0.7 }, () => 0.03, undefined, { inside: true, n: 24, m: 2, t0: 0.14, t1: 0.9 }); f.sweep(h.rail(0, 0.01, near ? 36 : 9), [[-0.05, -0.015], [0.03, -0.015], [0.03, 0.012], [-0.05, 0.012]], WOOD, { cap: false }) } })
  const foredeck = deck(k, h, 0.004, 0.24, { ...WOOD, turn: true }, { crown: 0.02, plank: 0.1 })
  deck(k, h, 0.78, 1, { ...WOOD, turn: true }, { crown: 0.02, plank: 0.1 }); h.floor(k, { ...wood(0x8a6a45, 0.8, 0.7), turn: true }, () => 0.05, 0.24, 0.78, { board: 0.12 })
  // Canopy: a pagoda-like tent on four turned posts, fringe, curtains tied back
  const a = -1.2, b = 1.1, y = 1.72, W = 0.78, top = cloth(A)
  k.skin([[-1, 1], [-0.55, 0.55], [0, 0]].map(([p, r], i) => [[p * W, y + i * 0.17, a - 0.1 + i * 0.24], [r * W, y + i * 0.17, a - 0.1 + i * 0.24]] as V3[]), top); k.skin([[-1, 1], [-0.55, 0.55], [0, 0]].map(([p, r], i) => [[p * W, y + i * 0.17, b + 0.1 - i * 0.24], [r * W, y + i * 0.17, b + 0.1 - i * 0.24]] as V3[]), top, { flip: true })
  k.both((f) => { f.skin([[W, y, 0], [W * 0.55, y + 0.17, 0.24], [0, y + 0.34, 0.48]].map(([x, h2, d]) => [[x, h2, a - 0.1 + d], [x, h2, b + 0.1 - d]] as V3[]), top, { double: true }); for (const z of [a, b]) f.rod([h.point(z / 8.8 + 0.5, 1)[0] - 0.04, 0.36, z], [W - 0.05, y, z], 0.024, enamel(B), far ? 3 : 8); f.skin(steps(a - 0.1, b + 0.1, near ? 40 : 2).map((z, i) => [[W, y, z], [W + 0.01, y - 0.2 + (near ? (i % 2) * 0.05 : 0), z]] as V3[]), cloth(B), { double: true }) })
  for (const z of [a - 0.1, b + 0.1]) k.skin(steps(-W, W, near ? 24 : 2).map((x, i) => [[x, y, z], [x, y - 0.2 + (near ? (i % 2) * 0.05 : 0), z]] as V3[]), cloth(B), { double: true })
  if (far) { k.box(1.0, 0.45, 1.8, 0, cloth(A), 0, 0.35, 0.1); return k }
  if (near) k.both((f) => { for (const z of [a, b]) f.skin(steps(0, 1, 8).map((v) => { const p = 1 - 0.75 * Math.sin(Math.min(1, v * 1.7) * Math.PI / 2) + 0.35 * Math.max(0, v - 0.6), e = z < 0 ? 1 : -1; return steps(0, 1, 7).map((u) => [W - 0.06 - v * 0.05 + 0.02 * Math.sin(u * 20), y - 0.05 - v * 1.15, z + e * u * 0.42 * p] as V3) }), cloth(C), { double: true }) })
  // Deep seat with bolsters, facing each other; rug; painted back board
  k.box(1.0, 0.16, 0.95, 0.03, wood(0x7a4a26), 0, 0.2, 0.55); cushion(k, 1.0, 0.14, 0.92, cloth(A), move(0, 0.35, 0.55)); cushion(k, 0.98, 0.13, 0.55, cloth(A), move(0, 0.62, 1.02, 1.25)); cushion(k, 0.95, 0.12, 0.6, cloth(C), move(0, 0.18, -0.75)); k.box(0.95, 0.01, 0.6, 0, cloth(0x7a2030), 0, 0.075, -0.15)
  if (near) { for (const x of [-0.3, 0.32]) cushion(k, 0.34, 0.13, 0.34, cloth(B), move(x, 0.6, 0.86, 1.1, 0.1)); for (const i of range(18)) k.ball(0.03, { color: [0xe8882a, 0xf2c21a][i % 2], rough: 0.85 }, (i / 17 - 0.5) * 1.42, y - 0.42 + ((i / 17 - 0.5) * 2) ** 2 * 0.36, a - 0.06, 1, 1, 1, 6); rolled(k, 0, foredeck, -3.1, 0.1) }
  pictured(k, [[[W * 1.6, y + 0.03, a - 0.115 + 0.04], [-W * 1.6, y + 0.03, a - 0.115 + 0.04]], [[W * 1.6, y + 0.14, a - 0.115 + 0.19], [-W * 1.6, y + 0.14, a - 0.115 + 0.19]]], NAME())
  // Heart-shaped paddles
  for (const e of [0, 1]) k.rod([-0.3 + e * 0.2, 0.44, 1.6 + e * 0.2], [-0.2 + e * 0.25, 0.52, 3.0 + e * 0.2], 0.016, { ...SPAR, color: 0xb98d55 }, 7).add(new THREE.SphereGeometry(0.13, near ? 12 : 6, 6).scale(1, 0.08, 1.35), wood(0xb98d55), move(-0.19 + e * 0.25, 0.53, 3.14 + e * 0.2, -0.05))
  if (moored) rope(k, [0.2, 0.55, -3.4], [0.68 + QUAY.gap, QUAY.top, -4.4], 0.14, 0.009)
  return k
}
