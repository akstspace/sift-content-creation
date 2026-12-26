import * as THREE from 'three'
import { Form, move, type Look, type V3 } from '../vehicles/form'
import { bend, range, steps } from '../vehicles/curves'
import { Hull, cleat, rolled, rope, type Lines } from '../vehicles/hull'
import { QUAY, outboard } from '../vehicles/boats'
import { NAME, NUMBER } from './skin'
import { CHROME, FOUL, IRON, PAINT, SEAM, SPAR, TRIM, WHITE, bucket, cloth, crate, cushion, deck, enamel, flag, isNear, joints, lettered, lifebuoy, panel, pushpit, roof, sheet, sternName, tyres, wheel, wood, type Hole } from './parts'

const RUBBER: Look = { color: 0x17181a, rough: 0.78 }

/** Venetian water bus: open deck forward, wheelhouse, boarding space in the middle under the roof, saloon aft. */
export function vaporetto(q: number, _variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), L = 20.4, CREAM = enamel(0xe6e3d6), GREEN = enamel(0x2f5a4e)
  const s: Lines = { length: L, beam: bend([[-0.003, 0.08], [0.05, 1.1, 0.05], [0.16, 1.95, 0.1], [0.88, 2.0, 0.08], [1, 1.45]]), sheer: bend([[0, 1.5], [0.12, 1.12, 0.1], [0.3, 0.98, 0.15], [1, 1.02]]), keel: () => -0.7, full: bend([[0, 1], [0.15, 0.4, 0.1], [1, 0.3]]), rake: [0.9, 0.4] }
  const h = new Hull(s), zw0 = -5.6, zw1 = -3.6, zs0 = -0.4, zs1 = 7.9, yr = 3.02, w = 1.82, yd = 1.0
  k.both((f) => {
    h.strip(f, FOUL, undefined, () => 0.08, { m: 2, n: q < 0.3 ? 20 : 36 }); h.strip(f, GREEN, () => 0.08, () => 0.3, { m: 1, n: q < 0.3 ? 20 : 44 }); h.strip(f, CREAM, () => 0.3, undefined, { m: 3, n: q < 0.3 ? 20 : 44 })
    f.sweep(h.rail(0.02, -0.06, near ? 44 : 10), [[-0.04, -0.09], [0.05, -0.07], [0.08, 0], [0.05, 0.07], [-0.04, 0.09]], RUBBER, { cap: false })
  })
  h.transom(k, CREAM)
  const deckY = deck(k, h, 0.004, 1, { surf: 'metal-painted', color: 0x7d8583, rough: 0.8 }, { seam: null, crown: 0.015, n: 16 })
  if (q < 0.3) {
    k.box(2.6, 2.1, zw1 - zw0, 0, CREAM, 0, 2.0, (zw0 + zw1) / 2).box(2.64, 0.75, zw1 - zw0 + 0.04, 0, { color: 0x10181a, rough: 0.05 }, 0, 2.42, (zw0 + zw1) / 2).box(w * 2, 1.9, zs1 - zs0, 0, CREAM, 0, 2.0, (zs0 + zs1) / 2).box(w * 2 + 0.03, 0.85, zs1 - zs0 - 0.4, 0, { color: 0x10181a, rough: 0.05, glow: 0.12 }, 0, 2.3, (zs0 + zs1) / 2).box(w * 2 + 0.2, 0.12, zs1 - zw0 + 0.5, 0, CREAM, 0, yr + 0.06, (zw0 + zs1) / 2)
    k.both((f) => { f.box(0.06, 0.3, 1.6, 0, { color: 0xe0b52a, rough: 0.5 }, w + 0.03, 2.86, 2); for (const z of [-3, -1.8]) f.box(0.06, 2, 0.06, 0, CREAM, w - 0.05, 2, z) }).box(1.4, 0.4, 2, 0, { color: 0x31566e, rough: 0.7 }, 0, 1.3, -7.2)
    return k
  }
  const COACH = { frame: { color: 0xb8bcbc, rough: 0.35, metal: 0.7 } as Look, inside: { color: 0xd6d2c2, rough: 0.8, ao: 0.6 } as Look, bar: [0.045, 0.012] as [number, number] }
  // Saloon: big panes, door aft; roof over everything from the wheelhouse to the stern
  const n = 6, win = (m: number, v0 = 0.36, v1 = 0.88): Hole[] => range(m).map((i) => [(i + 0.07) / m, (i + 0.93) / m, v0, v1] as Hole)
  k.both((f) => panel(f, [w, yd, zs1], [w, yd, zs0], [w - 0.06, yr, zs0], [w - 0.06, yr, zs1], CREAM, win(n), COACH))
  panel(k, [-w, yd, zs1], [w, yd, zs1], [w - 0.06, yr, zs1], [-w + 0.06, yr, zs1], CREAM, [[0.08, 0.34, 0.36, 0.88], [0.4, 0.6, 0.02, 0.92, 'door'], [0.66, 0.92, 0.36, 0.88]], { ...COACH, door: GREEN }); panel(k, [w, yd, zs0], [-w, yd, zs0], [-w + 0.06, yr, zs0], [w - 0.06, yr, zs0], CREAM, [[0.06, 0.34, 0.36, 0.88], [0.38, 0.62, 0.02, 0.92, 'open'], [0.66, 0.94, 0.36, 0.88]], COACH)
  panel(k, [1.3, yd, zw0], [-1.3, yd, zw0], [-1.2, yr, zw0 + 0.25], [1.2, yr, zw0 + 0.25], CREAM, win(3, 0.48, 0.92), COACH); panel(k, [-1.3, yd, zw1], [1.3, yd, zw1], [1.3, yr, zw1], [-1.3, yr, zw1], CREAM, [[0.1, 0.42, 0.45, 0.9], [0.55, 0.85, 0.02, 0.92, 'door']], { ...COACH, door: GREEN }); k.both((f) => panel(f, [1.3, yd, zw1], [1.3, yd, zw0], [1.2, yr, zw0 + 0.25], [1.25, yr, zw1], CREAM, win(2, 0.45, 0.92), COACH))
  roof(k, zw0 - 0.25, zs1 + 0.35, w + 0.08, yr, 0.1, CREAM, { color: 0xd9d6c8, rough: 0.7, ao: 0.6 }, { thick: 0.1, taper: 0.86, n: 2 })
  wheel(k, move(-0.4, 1.95, zw0 + 0.72, 0.5), 0.26, TRIM, 4); k.box(2.2, 0.75, 0.35, 0.03, GREEN, 0, 1.38, zw0 + 0.38)
  // Benches inside, blue shells; more of them in the open on the fore deck
  const BLUE: Look = { color: 0x31566e, rough: 0.55 }, seat = (x: number, z: number, turn = 0) => { const m = move(x, yd, z, 0, turn); const b = (a: number, c: number, d: number, X: number, Y: number, Z: number, rx = 0, l = BLUE) => k.boxAt(a, c, d, near ? 0.02 : 0, l, m.clone().multiply(move(X, Y, Z, rx))); b(0.92, 0.05, 0.42, 0, 0.44, 0); b(0.92, 0.5, 0.05, 0, 0.72, 0.22, -0.16); b(0.06, 0.42, 0.3, 0, 0.21, 0, 0, IRON) }
  for (const i of range(near ? 9 : 5)) for (const x of [-1.15, 1.15]) seat(x, zs0 + 0.8 + i * (near ? 0.84 : 1.6))
  for (const x of [-0.62, 0.62]) for (const z of [-7.6, -6.7]) seat(x, z)
  // Boarding space: gates in the rail, posts, ropes in a coil, ticket reader, route boards
  k.both((f) => {
    for (const z of [zw1 + 0.05, -2.2, zs0 - 0.05]) f.rod([w - 0.04, yd, z], [w - 0.1, yr, z], 0.035, CHROME, 9)
    for (const y of [1.45, 1.75, 2.05]) f.rod([w - 0.05, y, zw1], [w - 0.05, y, -2.25], 0.018, CHROME, 7); for (const y of [1.5, 2.0]) f.rod([w - 0.05, y, -2.15], [w - 0.05, y, zs0], 0.022, enamel(0xc8a024), 7)
    f.box(0.05, 0.3, 1.7, 0.01, { color: 0xe0b52a, rough: 0.5 }, w + 0.1, yr + 0.02, 2.2).box(0.052, 0.2, 0.24, 0, { color: 0x141414, rough: 0.5 }, w + 0.102, yr + 0.02, 1.6)
    f.box(0.16, 0.42, 0.12, 0.02, { color: 0xd9dbd8, rough: 0.4 }, 0.9, 2.2, zs0 - 0.12)
  })
  for (const e of [1, -1]) lifebuoy(k, [e * 1.35, 1.9, zw1 + 0.6 - 0.62], [e, 0, 0.05], 0.3); lifebuoy(k, [0.95, 2.0, zs1 + 0.06], [0, 0, 1], 0.3)
  k.both((f) => { const at = (t: number): V3 => { const p = h.point(t, 1); return [p[0] - 0.12, p[1] + 0.01, p[2]] }; pushpit(f, [0.015, 0.05, 0.1, 0.16, 0.22].map(at), 0.75, CHROME, 0.018); pushpit(f, [0.915, 0.96, 0.995].map(at), 0.8, CHROME, 0.018) })
  // Roof: rafts in white drums, radar, horn, lights
  for (const z of [1.5, 3.2]) k.rod([-0.45, yr + 0.38, z], [0.45, yr + 0.38, z], 0.24, WHITE, 16, 0.24, false).box(0.5, 0.12, 0.4, 0.01, IRON, 0, yr + 0.17, z)
  k.rod([0.5, yr + 0.1, -4.4], [0.5, yr + 1.0, -4.3], 0.025, WHITE, 8).lathe([[0.001, 0], [0.1, 0], [0.1, 0.12], [0.24, 0.14], [0.25, 0.2], [0.2, 0.3], [0.001, 0.33]], WHITE, move(-0.3, yr + 0.1, -4.2), 18).ball(0.05, { color: 0xffffff, rough: 0.3, glow: 0.9 }, 0.5, yr + 1.04, -4.3, 1, 1, 1, 8).box(0.12, 0.1, 0.12, 0.02, { color: 0x1e8a3c, rough: 0.2, glow: 0.8 }, 1.2, yr + 0.16, zw0 + 0.1).box(0.12, 0.1, 0.12, 0.02, { color: 0xb01c1c, rough: 0.2, glow: 0.8 }, -1.2, yr + 0.16, zw0 + 0.1)
  k.box(0.08, 0.02, zs1 - zs0 - 0.6, 0, { color: 0xfff0d0, rough: 0.5, glow: 0.75 }, 0, yr - 0.02, (zs0 + zs1) / 2)
  lettered(k, h, NUMBER(0x101010), 0.12, 0.24, () => 0.52, () => 0.78, 0.008); sternName(k, NAME(0x101010), 1.8, 0.5, 0.63, h.stern(0.5) + 0.006, h.stern(0.63) - h.stern(0.5))
  tyres(k, h, 0.42, [-3.4, 0.4, 4.2, 7.4], 0.25, 0.95); flag(k, [0, 1.03, 9.9], 1.5, 0.65, 0.14, WHITE); if (near) rolled(k, 0.7, deckY, -8.6, 0.2)
  for (const [z, d] of [[-7.4, -0.8], [8.6, 0.8]]) {
    const x = h.point(z / L + 0.5, 1)[0] - 0.2
    cleat(k, x, moored ? yd + 0.05 : deckY(x, z), z)
    if (moored) rope(k, [x, yd + 0.1, z], [2.05 + QUAY.gap, QUAY.top, z + d], 0.03, 0.018)
  }
  return k
}

/** Topo: the flat wooden work boat that brings everything to Venice. 0 with crates and drinks, 1 empty under a cover. */
export function topo(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), v = variant & 1, band = enamel(v ? 0xc9742a : 0xe6e2d4), inner = wood(0x8d6a42, 0.8, 0.75)
  const s: Lines = { length: 8.8, beam: bend([[-0.006, 0.03], [0.08, 0.55, 0.06], [0.25, 0.95, 0.14], [0.7, 1.02, 0.2], [1, 0.72]]), sheer: bend([[0, 1.05], [0.12, 0.72, 0.1], [0.35, 0.52, 0.2], [0.8, 0.5, 0.2], [1, 0.62]]), keel: bend([[0, 0.05], [0.12, -0.18, 0.08], [1, -0.2]]), full: bend([[0, 1], [0.25, 0.42, 0.2], [1, 0.36]]), rake: [0.7, 0.3] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d
  k.both((f) => {
    h.strip(f, PAINT, undefined, below(0.2), { n: q < 0.3 ? 20 : 36, m: 4 }); h.strip(f, band, below(0.2), below(0.06), { n: q < 0.3 ? 20 : 36, m: 1 }); h.strip(f, wood(0x5b3a20), below(0.06), undefined, { n: q < 0.3 ? 20 : 36, m: 1 })
    f.sweep(h.rail(0.0, 0.012, near ? 36 : 9), [[-0.09, -0.016], [0.03, -0.016], [0.035, 0.012], [-0.09, 0.012]], { ...wood(0x7a5230), turn: true }, { cap: false })
    if (q > 0.3) h.strip(f, inner, () => 0.0, undefined, { inside: true, n: 24, m: 3, t0: 0.26, t1: 0.86 })
    if (near) for (const t of steps(0.3, 0.84, 9)) f.sweep(steps(0.55, 0.98, 4).map((u) => h.point(t, u, 0.06)), [[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]], inner, { up: [0, 0, 1], cap: false })
  })
  joints(k, h, 4, { v0: 0.35, v1: 0.72 }); h.transom(k, PAINT)
  const foredeck = deck(k, h, 0.003, 0.27, { ...wood(0x8a6a45, 0.75), turn: true }, { crown: 0.03, plank: 0.12 })
  deck(k, h, 0.85, 1, { ...wood(0x8a6a45, 0.75), turn: true }, { crown: 0.02, plank: 0.12 })
  if (q > 0.3) { h.bulkhead(k, inner, 0.27, 0.0); h.bulkhead(k, inner, 0.85, 0.0) }
  h.floor(k, { ...wood(0x7c6443, 0.85, 0.7), turn: true }, () => 0.04, 0.27, 0.85, { board: 0.16 })
  if (v) sheet(k, h, cloth(0x3f6a4c), 0.24, 0.88, 0.28, 4, 0.06)
  else {
    const CASE = [0xb98d55, 0x2f6b8f, 0xb5382c, 0x3b7d4f, 0xb98d55, 0xd8a52a], FILL = [0xd8651f, 0x8fae3a, 0xc22b2b, 0xe8c22e]
    if (q < 0.3) k.box(1.4, 0.75, 2.6, 0, wood(0xa07c4c), 0, 0.45, -0.3).box(0.9, 0.5, 0.9, 0, { color: 0x2f6b8f, rough: 0.6 }, 0.1, 0.35, 1.7)
    else for (const i of range(near ? 22 : 9)) { const c = i % 3, r = Math.floor(i / 3) % 4, y = Math.floor(i / 12), l = CASE[(i * 7) % 6]; crate(k, move((c - 1) * 0.53 + Math.sin(i * 5) * 0.02, 0.2 + y * 0.31, -1.45 + r * 0.72 + Math.cos(i * 3) * 0.03, 0, Math.sin(i * 9) * 0.05), 0.5, 0.3, 0.66, l === 0xb98d55 ? wood(0xb98d55, 0.8) : { color: l, rough: 0.55 }, y || i > 9 ? { color: FILL[i % 4], rough: 0.55 } : undefined) }
    if (q > 0.3) { for (const [x, z] of [[-0.45, 1.75], [0.05, 1.8], [0.5, 1.72], [-0.2, 2.25]]) k.lathe([[0.001, 0], [0.19, 0], [0.2, 0.04], [0.19, 0.2], [0.2, 0.22], [0.19, 0.24], [0.2, 0.42], [0.19, 0.46], [0.05, 0.47], [0.001, 0.5]], { color: 0xa9adac, rough: 0.3, metal: 0.9 }, move(x, 0.05, z), 18)
      // Sack barrow lying on top
      k.both((f) => f.rod([0.2, 0.86, -1.6], [0.2, 0.95, 0.0], 0.016, enamel(0x2a5fa0), 8)).both((f) => f.add(new THREE.TorusGeometry(0.1, 0.03, near ? 8 : 4, near ? 18 : 8).rotateY(Math.PI / 2), RUBBER, move(0.27, 0.9, -1.45))); for (const z of [-1.3, -0.8, -0.3]) k.rod([-0.2, 0.88 + (z + 1.6) * 0.056, z], [0.2, 0.88 + (z + 1.6) * 0.056, z], 0.012, enamel(0x2a5fa0), 7) }
  }
  if (q < 0.3) { k.box(0.24, 0.4, 0.4, 0, enamel(0x20242a), 0, 0.85, 4.5); return k }
  outboard(k, 0, 0.6, 4.5, 1.1); cleat(k, 0.3, foredeck(0.3, -3.3), -3.3)
  if (near) { rolled(k, -0.15, foredeck, -3.4, 0.16); bucket(k, 0.4, 0.62, 3.7, 0x2f3437); cushion(k, 0.5, 0.08, 0.4, cloth(0x5a5140), move(-0.3, 0.68, 3.75)); k.rod([-0.7, 0.57, -2.0], [-0.88, 0.6, 2.4], 0.024, { ...SPAR, color: 0xb78c55 }, 8, 0.02); for (const x of [-0.3, 0.3]) k.box(0.02, 0.002, 0.5, 0, SEAM, x, 0.67, 3.9) }
  lettered(k, h, NUMBER(v ? 0xffffff : 0x101010), 0.13, 0.26, below(0.19), below(0.075), 0.005)
  if (moored) {
    rope(k, [0.25, 0.85, -3.5], [1.05 + QUAY.gap, QUAY.top, -4.3], 0.12, 0.012); rope(k, [0.5, 0.68, 4.0], [1.05 + QUAY.gap, QUAY.top, 4.7], 0.08, 0.012)
  }
  if (near) tyres(k, h, 0.25, [-0.6, 2], 0.19, 0.5)
  return k
}
