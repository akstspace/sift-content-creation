import * as THREE from 'three'
import { Form, move, type Look, type V3 } from '../vehicles/form'
import { bend, lerp, range, steps } from '../vehicles/curves'
import { Hull, ROPE, cleat, rolled, rope, type Lines } from '../vehicles/hull'
import { QUAY } from '../vehicles/boats'
import { NAME, NUMBER } from './skin'
import { ALONG, CHROME, FOUL, IRON, MAHOGANY, PAINT, SPAR, TEAK, WELL, WHITE, bucket, cloth, crate, cushion, deck, enamel, flag, heap, isNear, joints, lettered, lifebuoy, panel, pushpit, roof, spread, sternName, table, tyres, wheel, wood, type Hole } from './parts'

const BLUE = enamel(0x1f5c9e), DARK: Look = { color: 0x10181a, rough: 0.06 }, WIRE: Look = { color: 0xb9bdbf, rough: 0.3, metal: 0.9 }

/** Greek or Turkish fishing boat: pointed at both ends, high bow, white with bright rails, small wheelhouse aft. */
export function caique(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, rail = [BLUE, enamel(0xb5322a), enamel(0x2f7d78)][variant % 3], N = far ? 20 : 40
  const s: Lines = { length: 7.4, beam: bend([[-0.006, 0.02], [0.08, 0.5, 0.07], [0.3, 1.12, 0.16], [0.65, 1.22, 0.2], [0.9, 0.72, 0.08], [1.004, 0.04]]), sheer: bend([[0, 1.42], [0.2, 0.98, 0.16], [0.55, 0.74, 0.25], [1, 1.08]]), keel: bend([[0, -0.1], [0.12, -0.42, 0.1], [0.9, -0.45, 0.1], [1, -0.15]]), full: bend([[0, 1.1], [0.35, 0.62, 0.2], [0.7, 0.62, 0.2], [1, 1.1]]), rake: [0.55, 0.4] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d, deckY = (t: number) => s.sheer(t) - 0.26
  k.both((f) => {
    h.strip(f, FOUL, undefined, () => 0.09, { n: N, m: 2 }); h.strip(f, rail, () => 0.09, () => 0.17, { n: N, m: 1 }); h.strip(f, WHITE, () => 0.17, below(0.09), { n: N, m: 4 }); h.strip(f, rail, below(0.09), undefined, { n: N, m: 1 })
    f.sweep(h.rail(0.0, 0.015, near ? 36 : 9), [[-0.075, -0.02], [0.04, -0.02], [0.045, 0.014], [-0.075, 0.014]], rail, { cap: false })
    if (!far) { h.strip(f, { ...WHITE, ao: 0.8 }, below(0.27), undefined, { inside: true, n: 26, m: 1 }); f.sweep(steps(0.02, 0.98, near ? 32 : 9).map((t) => { const p = h.point(t, h.at(t, s.sheer(t) - 0.3)); return [p[0] + 0.012, p[1], p[2]] as V3 }), [[-0.012, -0.03], [0.018, -0.022], [0.018, 0.022], [-0.012, 0.03]], enamel(0xe0b23c), { cap: false }) }
  })
  joints(k, h, 6, { v0: 0.4, v1: 0.85, t0: 0.03, t1: 0.97, look: { color: 0x8d8a80, rough: 0.8 }, wide: 0.0025 })
  // Deck lies lower than the rail
  const ts = steps(0.02, 0.98, near ? 20 : 5), row = (e: number) => ts.map((t) => [e * h.wide(t, deckY(t), 0.045), deckY(t) + (e ? 0 : 0.03), h.z(t)] as V3)
  k.skin([row(-1), row(0), row(1)], { ...wood(0xa98a5c, 0.75, 0.9), turn: true }, { flip: true })
  // Stem and stern posts stand proud of the rail
  k.box(0.09, 0.62, 0.12, 0.02, rail, 0, 1.42, -3.68, -0.12).box(0.08, 0.4, 0.1, 0.02, rail, 0, 1.06, 3.68, 0.1)
  if (far) { k.box(1.2, 1.0, 1.4, 0, WHITE, 0, 1.15, 1.5).box(1.23, 0.4, 1.43, 0, DARK, 0, 1.42, 1.5).box(1.4, 0.05, 1.7, 0, rail, 0, 1.72, 1.5).box(0.9, 0.28, 0.9, 0, { color: 0xc99a32, rough: 0.95 }, 0, 0.7, -0.4).rod([0, 0.7, -0.9], [0, 2.9, -0.8], 0.04, SPAR, 4); return k }
  // Wheelhouse, open aft
  const a = 0.8, b = 2.15, y0 = 0.5, y1 = 1.68, w = 0.6, o = { frame: rail, inside: { ...WHITE, ao: 0.6 } as Look, bar: [0.045, 0.016] as [number, number] }
  k.both((f) => panel(f, [w, y0, b], [w, y0, a], [w - 0.03, y1, a + 0.08], [w - 0.03, y1, b], WHITE, [[0.12, 0.45, 0.55, 0.9], [0.55, 0.88, 0.55, 0.9]], { ...o, boards: 0.13 }))
  panel(k, [w, y0, a], [-w, y0, a], [-w + 0.03, y1, a + 0.08], [w - 0.03, y1, a + 0.08], WHITE, [[0.08, 0.47, 0.52, 0.9], [0.53, 0.92, 0.52, 0.9]], { ...o, boards: 0.13 })
  roof(k, a - 0.12, b + 0.3, w + 0.1, y1, 0.06, rail, { ...WHITE, ao: 0.6 }, { thick: 0.04 }); wheel(k, move(0, 1.25, a + 0.3, 0.1), 0.2, SPAR, 6, near)
  k.rod([0.2, 0.55, 2.75], [0.05, 1.05, 3.62], 0.028, SPAR, 8)
  // Short mast with a lamp and stays, net heap, floats, crates, coils
  k.rod([0, 0.6, -0.9], [0, 2.95, -0.82], 0.045, SPAR, 10, 0.03, false).ball(0.05, { color: 0xfff4d8, rough: 0.3, glow: 0.8 }, 0, 2.99, -0.82, 1, 1, 1, 8); if (near) for (const e of [V(-1.05, 0.86, 0), V(1.05, 0.86, 0), V(0, 1.5, -3.6)]) k.rod([0, 2.8, -0.82], e, 0.005, WIRE, 4)
  heap(k, 0.05, 0.52, -0.15, 1.3, 1.1, 0.34, [0xc79a2f, 0x9c4a35, 0x3f6a63][variant % 3])
  if (near) {
    rolled(k, 0, (x, z) => { const t = z / s.length + 0.5; return deckY(t) + 0.03 * (1 - Math.abs(x) / h.wide(t, deckY(t), 0.045)) }, -2.5, 0.16)
    crate(k, move(-0.55, 0.72, -1.7, 0, 0.2), 0.5, 0.24, 0.36, { color: 0xe6e6e0, rough: 0.6 }, { color: 0x9fb0b8, rough: 0.25, metal: 0.4 }); crate(k, move(0.5, 0.7, -1.55, 0, -0.3), 0.5, 0.24, 0.36, { color: 0x2f6b8f, rough: 0.6 }); bucket(k, 0.75, 0.52, 0.45, 0x3b7d4f, 0.11); for (const i of range(5)) k.ball(0.09, enamel([0xe0701f, 0xe9e6da][i % 2]), -0.42 + (i % 3) * 0.2, 0.68 + (i > 2 ? 0.14 : 0), 2.5 + (i % 2) * 0.16, 1, 1, 1.2, 10); lifebuoy(k, [w + 0.04, 0.85, 1.5], [1, 0, 0], 0.24)
  }
  if (moored) k.both((f) => { cleat(f, 0.45, 1.1, -2.7); cleat(f, 0.6, 0.93, 2.75) })
  spread(k, 0.42, h, [-0.8, 1.2], 0.8, enamel(0xd8651f))
  lettered(k, h, NAME(0x101010), 0.075, 0.33, below(0.27), below(0.13), 0.014)
  flag(k, [0, 1.2, 3.62], 0.95, 0.42, 0.1, WHITE)
  if (!moored) return k
  rope(k, [0.45, 1.15, -2.7], [1.24 + QUAY.gap, QUAY.top, -3.9], 0.12, 0.012); rope(k, [0.6, 0.98, 2.75], [1.24 + QUAY.gap, QUAY.top, 3.8], 0.08, 0.012)
  return k
}
const V = (x: number, y: number, z: number): V3 => [x, y, z]

/** Inshore fishing boat with the wheelhouse forward and the working deck behind it. */
export function fishing(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, v = variant & 1, N = far ? 20 : 42, trim = v ? enamel(0xc4531f) : enamel(0xe9e6da), HOUSE = v ? enamel(0xe9e6da) : enamel(0xdfe4e2)
  const s: Lines = { length: 9.4, beam: bend([[-0.004, 0.06], [0.07, 0.75, 0.06], [0.24, 1.42, 0.12], [0.6, 1.5, 0.2], [1, 1.32]]), sheer: bend([[0, 1.95], [0.2, 1.42, 0.15], [0.45, 1.0, 0.15], [1, 0.95]]), keel: () => -0.6, full: bend([[0, 1.2], [0.25, 0.6, 0.15], [1, 0.34]]), rake: [0.95, 0.15] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d, yd = 0.52, tw = 0.44
  k.both((f) => {
    h.strip(f, FOUL, undefined, () => 0.1, { n: N, m: 2 }); h.strip(f, WHITE, () => 0.1, () => 0.18, { n: N, m: 1 }); h.strip(f, PAINT, () => 0.18, below(0.16), { n: N, m: 4 }); h.strip(f, trim, below(0.16), undefined, { n: N, m: 1 })
    f.sweep(h.rail(0.0, 0.01, near ? 36 : 9), [[-0.06, -0.025], [0.045, -0.025], [0.05, 0.02], [-0.06, 0.02]], { color: 0x26292b, rough: 0.7 }, { cap: false })
    if (!far) { h.strip(f, { ...WHITE, ao: 0.75 }, () => yd, undefined, { inside: true, n: 20, m: 2, t0: tw }); f.tube(steps(0.02, 0.99, near ? 30 : 8).map((t) => { const p = h.point(t, h.at(t, s.sheer(t) - 0.42)); return [p[0] + 0.01, p[1], p[2]] as V3 }), 0.035, { color: 0x1a1b1c, rough: 0.8 }, near ? 50 : 9, 6) }
  })
  h.transom(k, PAINT); if (!far) h.transom(k, { ...WHITE, ao: 0.75 }, 0.05)
  const foredeck = deck(k, h, 0.004, tw, { surf: 'metal-painted', color: v ? 0x5c7f86 : 0x8d9a8f, rough: 0.8 }, { seam: null, crown: 0.02 })
  h.floor(k, { surf: 'metal-painted', color: 0x7f8a84, rough: 0.8, ao: 0.8 }, () => yd, tw - 0.01, 1, { board: 9, gap: 0 }); if (!far) h.bulkhead(k, WHITE, tw, yd)
  const z0 = -1.95, z1 = 0.25, w = 0.98, yb = 1.0, yt = 2.75
  if (far) { k.box(w * 2, yt - yb, z1 - z0, 0, HOUSE, 0, (yt + yb) / 2, (z0 + z1) / 2).box(w * 2 + 0.03, 0.55, z1 - z0 + 0.03, 0, DARK, 0, 2.3, (z0 + z1) / 2).box(w * 2 + 0.3, 0.07, z1 - z0 + 0.5, 0, trim, 0, yt + 0.03, (z0 + z1) / 2).rod([0, yt, -0.6], [0, yt + 1.5, -0.55], 0.04, WHITE, 4).box(1.2, 0.35, 1.2, 0, { color: 0x3f6a63, rough: 0.95 }, 0, 0.7, 2.6).both((f) => f.rod([1.2, 0.9, 4.2], [1.05, 2.5, 4.3], 0.045, WHITE, 4)).box(2.1, 0.08, 0.08, 0, WHITE, 0, 2.5, 4.3); return k }
  const o = { frame: { color: 0x1c1f21, rough: 0.6 } as Look, inside: { ...WHITE, ao: 0.6 } as Look, bar: [0.05, 0.012] as [number, number] }
  k.both((f) => panel(f, [w, yb - 0.05, z1], [w, yb - 0.05, z0], [w - 0.08, yt, z0 + 0.3], [w - 0.08, yt, z1], HOUSE, [[0.08, 0.38, 0.02, 0.92, 'door'], [0.46, 0.9, 0.55, 0.9]], { ...o, door: trim }))
  panel(k, [w, yb - 0.05, z0], [-w, yb - 0.05, z0], [-w + 0.08, yt, z0 + 0.3], [w - 0.08, yt, z0 + 0.3], HOUSE, [[0.05, 0.34, 0.55, 0.92], [0.37, 0.63, 0.55, 0.92], [0.66, 0.95, 0.55, 0.92]], o); panel(k, [-w, yb - 0.5, z1], [w, yb - 0.5, z1], [w - 0.08, yt, z1], [-w + 0.08, yt, z1], HOUSE, [[0.1, 0.38, 0.62, 0.9], [0.6, 0.86, 0.04, 0.9, 'door']], { ...o, door: MAHOGANY })
  roof(k, z0 + 0.1, z1 + 0.35, w + 0.1, yt, 0.06, HOUSE, { ...WHITE, ao: 0.6 }, { thick: 0.07, edge: trim }); wheel(k, move(0.3, 1.95, z0 + 0.75, 0.3), 0.2, { color: 0x1c1d1f, rough: 0.6 }, 4); k.box(1.6, 0.8, 0.35, 0.02, { ...MAHOGANY, ao: 0.7 }, 0, 1.4, z0 + 0.45)
  // Mast with radar, lights, aerials; gantry with floodlights and a net block; winch; gear on the deck
  const m = yt + 0.1
  k.rod([0, m, -0.5], [0, m + 1.55, -0.45], 0.04, WHITE, 10, 0.028, false).box(0.75, 0.07, 0.1, 0.03, WHITE, 0, m + 0.62, -0.6).post(0.09, 0.09, m + 0.5, m + 0.6, WHITE, 0, -0.6, 12).box(0.7, 0.03, 0.03, 0.005, WHITE, 0, m + 1.2, -0.46); for (const [x, c] of [[-0.33, 0xb01c1c], [0.33, 0x1e8a3c], [0, 0xfff4d8]] as const) k.ball(0.04, { color: c, rough: 0.25, glow: 0.8 }, x, m + (x ? 1.26 : 1.6), -0.46, 1, 1.2, 1, 8)
  for (const [x, l] of [[-0.7, 2.6], [0.75, 1.9]]) k.rod([x, m, 0.2], [x * 1.05, m + l, 0.35], 0.009, WHITE, 5, 0.004)
  k.both((f) => { f.tube([[1.22, 0.96, 4.25], [1.2, 1.9, 4.3], [1.05, 2.45, 4.32], [0.7, 2.6, 4.32]], 0.04, WHITE, 12, 8).rod([1.18, 1.9, 4.3], [1.25, 0.97, 3.4], 0.028, WHITE, 7); f.box(0.16, 0.12, 0.08, 0.02, { color: 0xfff4d8, rough: 0.2, glow: 0.6 }, 0.55, 2.5, 4.26) })
  k.rod([-0.75, 2.6, 4.32], [0.75, 2.6, 4.32], 0.04, WHITE, 8); if (near) k.add(new THREE.TorusGeometry(0.1, 0.03, 8, 18), IRON, move(0, 2.4, 4.32)).rod([0, 2.5, 4.32], [0, 2.6, 4.32], 0.012, IRON, 6)
  k.rod([-0.42, 0.95, 1.05], [0.42, 0.95, 1.05], 0.2, { ...ROPE, color: 0x4d7f8a }, 18, 0.2, false).both((f) => f.box(0.06, 0.6, 0.4, 0.02, IRON, 0.48, 0.8, 1.05).add(new THREE.CylinderGeometry(0.27, 0.27, 0.03, near ? 20 : 8).rotateZ(Math.PI / 2), IRON, move(0.43, 0.95, 1.05)))
  heap(k, -0.35, yd, 2.7, 1.5, 1.4, 0.42, v ? 0x2f7d5a : 0x3b6f8c)
  if (near) for (const i of range(5)) crate(k, move(0.92, yd + 0.14 + (i % 3) * 0.26, 2.0 + Math.floor(i / 3) * 0.62, 0, Math.sin(i * 4) * 0.06), 0.42, 0.25, 0.58, { color: [0x2f6b8f, 0xd87a24, 0xe6e6e0][i % 3], rough: 0.6 }, i === 2 ? { color: 0x9fb0b8, rough: 0.25, metal: 0.4 } : undefined)
  else k.box(0.42, 0.75, 1.2, 0, { color: 0x2f6b8f, rough: 0.6 }, 0.92, yd + 0.38, 2.3)
  k.both((f) => pushpit(f, [0.012, 0.06, 0.12, 0.19, 0.27].map((t) => { const p = h.point(t, 1); return [Math.max(0.02, p[0] - 0.1), p[1] + 0.01, p[2]] as V3 }), 0.6, CHROME, 0.016))
  if (near) { rolled(k, 0, foredeck, -3.4, 0.18); lifebuoy(k, [-w - 0.02, 1.5, -0.35], [-1, 0, 0], 0.27); bucket(k, -1.05, yd, 0.75, 0x2f3437); k.box(0.5, 0.18, 0.4, 0.03, IRON, 0, 1.6, -3.0).rod([-0.25, 1.72, -3.0], [0.25, 1.72, -3.0], 0.09, IRON, 12, 0.09, false) }
  tyres(k, h, 0.5, [-0.4, 1.8, 3.6], 0.22, 0.92)
  lettered(k, h, NUMBER(), 0.1, 0.27, (t) => s.sheer(t) - 0.62, (t) => s.sheer(t) - 0.34, 0.016); sternName(k, NAME(), 1.9, 0.55, 0.69, h.stern(0.55) + 0.006, h.stern(0.69) - h.stern(0.55))
  k.both((f) => cleat(f, 0.75, moored ? 1.42 : foredeck(0.75, -2.9), -2.9))
  if (moored) {
    rope(k, [0.75, 1.48, -2.9], [1.52 + QUAY.gap, QUAY.top, -4.4], 0.06, 0.015); rope(k, [1.25, 1.0, 4.2], [1.52 + QUAY.gap, QUAY.top, 4.9], 0.05, 0.015)
  }
  flag(k, [-0.8, 2.6, 4.32], 0.7, 0.4, 0.05, WHITE)
  return k
}

/** Cruising yacht with its sails furled: teak deck, coach roof, sprayhood, cockpit with a wheel. */
export function yacht(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, v = variant & 1, N = far ? 20 : 44, HULL = v ? enamel(0x17263f) : WHITE, CANVAS = cloth(v ? 0xc9c2ae : 0x1f3a5c), GRP: Look = { color: 0xe6e5de, rough: 0.35, enamel: true }
  const s: Lines = { length: 10.6, beam: bend([[-0.004, 0.02], [0.1, 0.62, 0.08], [0.4, 1.52, 0.25], [0.7, 1.62, 0.2], [1, 1.12]]), sheer: bend([[0, 1.32], [0.5, 1.06, 0.4], [1, 1.04]]), keel: bend([[0, -0.05], [0.25, -0.42, 0.2], [0.8, -0.38, 0.15], [1, -0.02]]), full: bend([[0, 1.1], [0.4, 0.62, 0.2], [1, 0.5]]), rake: [0.75, -0.35] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d, mast = -0.7, top = 14.2
  k.both((f) => {
    h.strip(f, enamel(0x7a231c), undefined, () => 0.07, { n: N, m: 2 }); h.strip(f, v ? WHITE : enamel(0x1f3a5c), () => 0.07, () => 0.13, { n: N, m: 1 }); h.strip(f, HULL, () => 0.13, below(0.16), { n: N, m: far ? 2 : 4 }); h.strip(f, v ? enamel(0xc99a3c) : enamel(0x1f3a5c), below(0.16), below(0.12), { n: N, m: 1 }); h.strip(f, HULL, below(0.12), undefined, { n: N, m: 1 })
    if (!far) f.sweep(h.rail(-0.02, 0.02, near ? 40 : 10), [[-0.02, -0.02], [0.02, -0.02], [0.018, 0.025], [-0.018, 0.025]], TEAK, { cap: false })
  })
  h.transom(k, HULL)
  const foredeck = deck(k, h, 0.004, 0.66, ALONG, { crown: 0.05, plank: 0.055, n: 16 })
  // Side decks beside the cockpit
  const tc = 0.66, wc = (t: number) => h.point(t, 1)[0] - 0.52
  k.both((f) => { const ts = steps(tc, 1, near ? 8 : 3); f.skin([ts.map((t) => [wc(t), s.sheer(t) + 0.2, h.z(t)] as V3), ts.map((t) => [wc(t) + 0.12, s.sheer(t) + 0.2, h.z(t)] as V3), ts.map((t) => [wc(t) + 0.16, s.sheer(t) + 0.014, h.z(t)] as V3)], GRP, { flip: true }).skin([ts.map((t) => [wc(t) + 0.16, s.sheer(t) + 0.014, h.z(t)] as V3), ts.map((t) => { const p = h.point(t, 1); return [p[0] - 0.01, p[1] + 0.012, p[2]] as V3 })], ALONG, { flip: true }).skin([ts.map((t) => [wc(t), 0.35, h.z(t)] as V3), ts.map((t) => [wc(t), s.sheer(t) + 0.2, h.z(t)] as V3)], GRP, { flip: true }) })
  // Coach roof: rounded, with long dark windows
  const zr = steps(-2.6, 1.72, near ? 14 : far ? 2 : 5), wr = (z: number) => lerp(0.62, 1.1, Math.min(1, (z + 2.6) / 2.4)), hr = (z: number) => 0.06 + 0.36 * Math.min(1, (z + 2.6) / 1.3), yb = (z: number) => s.sheer(z / 10.6 + 0.5) + 0.03
  const sec = (z: number): V3[] => { const w = wr(z), y = yb(z), H = hr(z); return [[w, y, z], [w - 0.07, y + H * 0.55, z], [w - 0.13, y + H * 0.88, z], [w - 0.24, y + H, z], [w * 0.45, y + H + 0.05, z], [0, y + H + 0.065, z]] }
  k.both((f) => { f.skin(zr.map(sec), GRP, { flip: true }); for (const [a, b] of [[-1.5, -0.2], [0.05, 1.35]]) { const zs = steps(a, b, near ? 5 : 1); f.skin([zs.map((z) => { const p = sec(z); return [p[1][0] + 0.022, p[1][1] - hr(z) * 0.22, z] as V3 }), zs.map((z) => { const p = sec(z); return [p[2][0] + 0.022, p[2][1] - 0.02, z] as V3 })], { ...DARK, enamel: true }, { flip: false }) } })
  k.skin([sec(1.72), sec(1.72).map(([x, , z]) => [x, 0.35, z] as V3)], GRP, { flip: true }).both((f) => f.skin([sec(1.72), sec(1.72).map(([x, , z]) => [x, 0.35, z] as V3)], GRP, { double: true })).box(0.62, 0.62, 0.03, 0.005, MAHOGANY, 0, 1.12, 1.745)
  // Mast, boom with the mainsail under its cover, furled foresail, stays, spreaders
  const ALU: Look = { color: 0xb9bdbe, rough: 0.35, metal: 0.85 }
  k.rod([0, 1.4, mast], [0, top, mast + 0.12], far ? 0.075 : 0.07, ALU, 10, 0.05, false); k.rod([0, 2.35, mast + 0.1], [0, 2.3, 3.3], 0.055, ALU, 8, 0.05, false)
  const bag = steps(0, 1, near ? 18 : far ? 1 : 3)
  k.skin([...bag, 1.02].map((u) => { const r = u > 1 ? 0.004 : lerp(0.2, 0.09, u) * (1 + 0.05 * Math.sin(u * 60)), z = lerp(mast + 0.12, 3.2, u); return steps(0, 1, near ? 10 : 4).map((a) => { const t = a * Math.PI * 2; return [Math.sin(t) * r * 0.75, 2.47 + Math.cos(t) * r * 1.25 + r * 0.6, z] as V3 }) }), CANVAS, { double: far })
  k.rod([0, 1.45, -5.05], [0, top - 1.2, mast - 0.05], far ? 0.05 : 0.055, CANVAS, near ? 10 : 6, 0.035)
  if (far) { k.both((f) => f.rod([1.3, 1.1, mast + 0.2], [0, top - 0.5, mast + 0.1], 0.012, ALU, 3)).rod([0, top, mast + 0.12], [0, 1.1, 5.2], 0.012, ALU, 3).box(1.5, 0.5, 0.8, 0, CANVAS, 0, 1.75, 1.6).box(1.6, 0.05, 3.2, 0, GRP, 0, 0.6, 3.4); return k }
  k.both((f) => { f.rod([1.36, 1.1, mast + 0.25], [0.95, 7.6, mast + 0.2], 0.0055, WIRE, 4).rod([0.95, 7.6, mast + 0.2], [0.02, top - 0.3, mast + 0.12], 0.0055, WIRE, 4).rod([0, 7.55, mast + 0.08], [0.95, 7.6, mast + 0.2], 0.022, ALU, 7).rod([1.3, 1.1, mast + 0.05], [0.03, 7.4, mast + 0.05], 0.0055, WIRE, 4).box(0.04, 0.16, 0.05, 0.008, CHROME, 1.355, 1.18, mast + 0.25) })
  k.rod([0, top - 0.05, mast + 0.16], [0.02, 1.1, 5.25], 0.0055, WIRE, 4).rod([0, 2.3, 3.0], [0, 1.35, 2.95], 0.012, ROPE, 6).ball(0.05, { color: 0xffffff, rough: 0.3, glow: 0.7 }, 0, top + 0.05, mast + 0.12, 1, 1, 1, 8)
  // Sprayhood with a clear front, cockpit with teak benches, wheel, winches
  const arch = (u: number, z: number, H: number, w: number): V3 => [Math.cos(u) * w, 1.42 + Math.sin(u) ** 0.7 * H, z], U = steps(0, Math.PI, near ? 14 : 6)
  k.skin([U.map((u) => arch(u, 1.95, 0.72, 0.98)), U.map((u) => arch(u, 1.5, 0.66, 0.96)), U.map((u) => arch(u, 1.18, 0.4, 0.92))], CANVAS, { double: true }).skin([U.map((u) => arch(u, 1.18, 0.4, 0.92)), U.map((u) => arch(u, 0.92, 0.03, 0.88))], { fx: 'glass', color: 0x9aa3a0, metal: 0.25 }, { double: true })
  h.floor(k, { ...wood(0x9c7343, 0.7, 0.7), turn: true }, () => 0.48, tc, 0.99, { board: 0.07, inset: 0.5 })
  k.both((f) => { f.box(0.44, 0.05, 2.1, 0.01, ALONG, wc(0.76) - 0.24, 0.92, 2.95).box(0.03, 0.42, 2.1, 0, GRP, wc(0.76) - 0.45, 0.7, 2.95); cushion(f, 0.42, 0.06, 1.0, CANVAS, move(wc(0.76) - 0.24, 0.975, 2.5)); f.post(0.065, 0.055, 1.26, 1.4, CHROME, wc(0.72) + 0.06, 2.35, 16).post(0.05, 0.065, 1.4, 1.44, CHROME, wc(0.72) + 0.06, 2.35, 16) })
  wheel(k, move(0, 1.12, 4.15, -0.12), 0.46, CHROME, 6); k.box(0.16, 0.85, 0.2, 0.03, GRP, 0, 0.85, 4.02).ball(0.08, { color: 0x101214, rough: 0.2 }, 0, 1.32, 4.0, 1, 0.7, 1, 10); table(k, 0, 1.0, 3.2); k.box(0.5, 0.03, 0.9, 0.01, TEAK, 0, 0.99, 3.2).box(0.06, 0.5, 0.06, 0.01, GRP, 0, 0.73, 3.2)
  // Rails with lines, fenders, anchor, name, flag
  const at = (t: number): V3 => { const p = h.point(t, 1); return [Math.max(0.03, p[0] - 0.06), p[1] + 0.03, p[2]] }
  k.both((f) => { pushpit(f, [0.006, 0.05, 0.1].map(at), 0.6, CHROME, 0.013); pushpit(f, [0.995, 0.95, 0.88].map(at), 0.62, CHROME, 0.013); const st = [0.1, 0.24, 0.38, 0.52, 0.66, 0.78, 0.88].map(at); for (const p of st.slice(1, -1)) f.rod(p, [p[0], p[1] + 0.6, p[2]], 0.011, CHROME, 6); for (const y of [0.32, 0.59]) for (const i of range(st.length - 1)) f.rod([st[i][0], st[i][1] + y, st[i][2]], [st[i + 1][0], st[i + 1][1] + y, st[i + 1][2]], 0.0035, WIRE, 3) })
  k.box(0.1, 0.05, 0.5, 0.01, CHROME, 0, 1.36, -5.2).box(0.28, 0.03, 0.2, 0.01, IRON, 0, 1.28, -5.38, 0.5); if (near) { rolled(k, 0.5, foredeck, -3.4, 0.14, { ...ROPE, color: 0xd9d9d2 }); lifebuoy(k, [0.72, 1.45, 5.18], [0, 0, 1], 0.24, 0xe8c22e); for (const x of [-0.3, 0.3]) k.rod([x, 1.7, mast + 0.3], [x * 0.4, 1.6, 1.3], 0.006, ROPE, 4) }
  spread(k, 0.5, h, [-1.6, 0.6, 2.6], 1); sternName(k, NAME(v ? 0xffffff : 0x101010), 1.5, 0.62, 0.75, h.stern(0.62) + 0.006, h.stern(0.75) - h.stern(0.62)); flag(k, [0.45, 1.1, 5.2], 1.1, 0.5, 0.2)
  k.both((f) => { cleat(f, 0.42, moored ? 1.27 : foredeck(0.42, -4.2), -4.2); cleat(f, 1.05, moored ? 1.07 : s.sheer(4.7 / s.length + 0.5) + 0.012, 4.7) })
  if (!moored) return k
  rope(k, [0.42, 1.32, -4.2], [1.62 + QUAY.gap, QUAY.top, -5.4], 0.05, 0.011); rope(k, [1.05, 1.12, 4.7], [1.62 + QUAY.gap, QUAY.top, 5.5], 0.04, 0.011)
  return k
}

/** Sightseeing boat of the Seine: glass saloon forward, open deck with rows of seats aft and on the roof. */
export function bateau(q: number, _variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), far = q < 0.3, L = 27, N = far ? 20 : 44, w = 2.45, yd = 1.05, yr = 3.05, z0 = -8.6, z1 = 3.6
  const s: Lines = { length: L, beam: bend([[-0.002, 0.1], [0.05, 1.6, 0.05], [0.16, 2.65, 0.1], [0.94, 2.7, 0.05], [1, 2.3]]), sheer: bend([[0, 1.6], [0.12, 1.15, 0.1], [1, 1.05]]), keel: () => -0.8, full: bend([[0, 1], [0.12, 0.35, 0.1], [1, 0.28]]), rake: [1.3, 0.6] }
  const h = new Hull(s), NAVY = enamel(0x1b2f52)
  k.both((f) => {
    h.strip(f, FOUL, undefined, () => 0.08, { n: N, m: 2 }); h.strip(f, NAVY, () => 0.08, () => 0.62, { n: N, m: 2 }); h.strip(f, WHITE, () => 0.62, undefined, { n: N, m: 2 })
    f.sweep(h.rail(0.01, -0.03, near ? 44 : 9), [[-0.04, -0.06], [0.05, -0.05], [0.07, 0], [0.05, 0.05], [-0.04, 0.06]], { color: 0x1a1b1c, rough: 0.75 }, { cap: false })
  })
  h.transom(k, NAVY)
  const deckY = deck(k, h, 0.004, 1, { surf: 'metal-painted', color: 0x8b8f8c, rough: 0.8 }, { seam: null, crown: 0.01, n: 16 })
  const ORANGE: Look = { color: 0xc65a22, rough: 0.6 }
  if (far) { k.box(w * 2, yr - yd, z1 - z0, 0, DARK, 0, (yr + yd) / 2, (z0 + z1) / 2).box(w * 2 + 0.2, 0.12, z1 - z0 + 1, 0, WHITE, 0, yr + 0.04, (z0 + z1) / 2).box(w * 2 + 0.05, 0.3, z1 - z0 + 0.05, 0, WHITE, 0, yd + 0.15, (z0 + z1) / 2); for (const z of [4.8, 6.6, 8.4, 10.2]) k.box(4, 0.5, 0.5, 0, ORANGE, 0, 1.5, z); for (const z of [-5, -2.5, 0]) k.box(3.6, 0.45, 0.5, 0, ORANGE, 0, yr + 0.42, z); k.box(1.8, 1.1, 1.6, 0, WHITE, 0, yr + 0.6, -7.2); return k }
  const n = 10, o = { frame: { color: 0xd8dad6, rough: 0.35, metal: 0.5 } as Look, inside: { color: 0xd9d4c4, rough: 0.8, ao: 0.6 } as Look, bar: [0.055, 0.015] as [number, number] }, win = (m: number): Hole[] => range(m).map((i) => [(i + 0.03) / m, (i + 0.97) / m, 0.16, 0.93] as Hole)
  k.both((f) => panel(f, [w, yd, z1], [w, yd, z0], [w - 0.12, yr, z0 + 0.9], [w - 0.12, yr, z1], WHITE, win(n), o))
  panel(k, [w, yd, z0], [-w, yd, z0], [-w + 0.12, yr, z0 + 0.9], [w - 0.12, yr, z0 + 0.9], WHITE, win(4), o); panel(k, [-w, yd, z1], [w, yd, z1], [w - 0.12, yr, z1], [-w + 0.12, yr, z1], WHITE, [[0.04, 0.32, 0.16, 0.93], [0.36, 0.64, 0.02, 0.93], [0.68, 0.96, 0.16, 0.93]], o)
  roof(k, z0 + 0.8, z1 + 0.5, w, yr, 0.03, { color: 0xcfd2cd, rough: 0.7 }, { ...WHITE, ao: 0.6, glow: 0.05 }, { thick: 0.1, edge: WHITE })
  const seats = (x: number, y: number, z: number, count: number, look = ORANGE) => { if (near) for (const i of range(count)) { const X = x + i * 0.5; k.boxAt(0.44, 0.05, 0.42, 0, look, move(X, y + 0.42, z)).boxAt(0.44, 0.42, 0.04, 0, look, move(X, y + 0.7, z + 0.21, -0.15)) } else k.box(count * 0.5, 0.06, 0.42, 0, look, x + (count - 1) * 0.25, y + 0.42, z).box(count * 0.5, 0.42, 0.05, 0, look, x + (count - 1) * 0.25, y + 0.7, z + 0.21); if (near) k.box(count * 0.5, 0.04, 0.06, 0, IRON, x + (count - 1) * 0.25, y + 0.36, z); k.box(0.06, 0.38, 0.06, 0, IRON, x + 0.2, y + 0.19, z).box(0.06, 0.38, 0.06, 0, IRON, x + (count - 1) * 0.5 - 0.2, y + 0.19, z) }
  for (const i of range(near ? 8 : 5)) { const z = 4.7 + i * (near ? 0.86 : 1.35); seats(-1.95, yd, z, 4); seats(0.45, yd, z, 4) }
  for (const i of range(near ? 9 : 5)) { const z = -5.3 + i * (near ? 0.9 : 1.6); seats(-1.8, yr + 0.12, z, 3); seats(0.8, yr + 0.12, z, 3) }
  for (const i of range(near ? 9 : 5)) { const z = -6.6 + i * (near ? 1.05 : 1.9); seats(-1.9, yd, z, 3, { color: 0x3a4d6b, rough: 0.8 }); seats(0.9, yd, z, 3, { color: 0x3a4d6b, rough: 0.8 }) }
  // Wheelhouse on the roof, stairs, rails, floodlights that light the river fronts
  const a = -7.5, b = -5.9, W = 0.95, y = yr + 0.1, t = y + 1.55, p2 = { ...o, bar: [0.05, 0.012] as [number, number] }
  k.both((f) => panel(f, [W, y, b], [W, y, a], [W - 0.06, t, a + 0.25], [W - 0.06, t, b], WHITE, [[0.06, 0.48, 0.45, 0.92], [0.54, 0.94, 0.45, 0.92]], p2)); panel(k, [W, y, a], [-W, y, a], [-W + 0.06, t, a + 0.25], [W - 0.06, t, a + 0.25], WHITE, [[0.05, 0.48, 0.45, 0.92], [0.52, 0.95, 0.45, 0.92]], p2); panel(k, [-W, y, b], [W, y, b], [W - 0.06, t, b], [-W + 0.06, t, b], WHITE, [[0.3, 0.7, 0.02, 0.94, 'door']], { ...p2, door: NAVY }); roof(k, a, b + 0.2, W + 0.1, t, 0.05, WHITE, WELL, { thick: 0.06 })
  k.both((f) => {
    const rail = (pts: V3[]) => pushpit(f, pts, 0.95, CHROME, 0.018)
    rail(steps(-5.6, 3.9, near ? 8 : 3).map((z) => [w - 0.14, yr + 0.1, z])); rail(steps(0.645, 0.99, near ? 7 : 3).map((u) => { const p = h.point(u, 1); return [p[0] - 0.1, p[1] + 0.02, p[2]] as V3 })); rail([0.012, 0.05, 0.1, 0.16].map((u) => { const p = h.point(u, 1); return [p[0] - 0.12, p[1] + 0.02, p[2]] as V3 }))
    for (const z of steps(-7, 11.5, near ? 9 : 4)) f.box(0.1, 0.16, 0.34, 0.02, { color: 0x24272a, rough: 0.5 }, h.point(z / L + 0.5, 1)[0] + 0.02, 0.88, z).box(0.02, 0.12, 0.28, 0, { color: 0xfff0c8, rough: 0.2, glow: 0.9 }, h.point(z / L + 0.5, 1)[0] + 0.075, 0.88, z)
  })
  for (const i of range(near ? 9 : 4)) k.box(0.8, 0.04, 0.26, 0, IRON, -1.6, yd + 0.23 + i * (near ? 0.22 : 0.5), 3.9 + (near ? 9 : 4) * 0.12 - i * (near ? 0.24 : 0.5) + 0.8)
  lettered(k, h, NAME(), 0.16, 0.4, () => 0.2, () => 0.52, 0.008); sternName(k, NAME(), 3, 0.28, 0.48, h.stern(0.28) + 0.008, h.stern(0.48) - h.stern(0.28)); flag(k, [0, 1.06, 13.2], 2.0, 0.9, 0.2, WHITE)
  tyres(k, h, 0.35, [-7, -2, 3, 8, 12], 0.26, 0.95); if (near) for (const e of [1, -1]) lifebuoy(k, [e * (w - 0.1), yr + 0.6, 2.4], [e, 0, 0], 0.3)
  for (const [z, d] of [[-10.6, -0.9], [12.4, 0.9]]) {
    const x = h.point(z / L + 0.5, 1)[0] - 0.25
    cleat(k, x, moored ? 1.12 : deckY(x, z), z)
    if (moored) rope(k, [x, 1.17, z], [2.72 + QUAY.gap, QUAY.top, z + d], 0.03, 0.02)
    else if (near && z < 0) rolled(k, x - 0.36, deckY, z, 0.2)
  }
  return k
}
