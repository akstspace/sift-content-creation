import { Form, move, type Look, type V3 } from '../vehicles/form'
import { bend, lerp, range, steps } from '../vehicles/curves'
import { Hull, cleat, rolled, rope, type Lines } from '../vehicles/hull'
import { QUAY } from '../vehicles/boats'
import { ALLOY, GLOSS } from '../vehicles/wheel'
import { NAME, NUMBER } from './skin'
import { ALONG, BRASS, CHROME, IRON, MAHOGANY, PAINT, SPAR, TEAK, WHITE, bucket, chair, cloth, cushion, deck, enamel, flag, isNear, lantern, lettered, lifebuoy, outline, panel, pictured, porthole, pot, pushpit, roof, sternName, tyres, wheel, wood, type Hole } from './parts'

const TAR: Look = { color: 0x101112, rough: 0.55 }, ROOM = wood(0xb08a5a, 0.7, 0.6), GOLD = 0xc99a3c

/** English narrowboat: as wide as a lock allows, painted panels, roses and diamonds, pots and cans on the roof. */
export function narrowboat(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), N = q < 0.3 ? 20 : 44, L = 14, line: Look = enamel([0xd8b25a, 0xb8362a][variant & 1]), trim: Look = enamel([0x9c1f1c, 0x1d3a5f][variant & 1])
  const s: Lines = { length: L, beam: bend([[-0.004, 0.04], [0.05, 0.72, 0.05], [0.13, 1.03, 0.08], [0.9, 1.03, 0.06], [1, 0.62]]), sheer: bend([[0, 1.02], [0.09, 0.8, 0.08], [0.2, 0.68, 0.1], [0.9, 0.68, 0.06], [1, 0.76]]), keel: () => -0.5, full: bend([[0, 0.8], [0.14, 0.2, 0.1], [1, 0.22]]), rake: [0.55, 0.5] }
  const h = new Hull(s), z0 = -4.35, z1 = 5.7, y0 = 0.68, y1 = 1.74, wb = 0.95, wt = 0.83
  k.both((f) => {
    h.strip(f, TAR, undefined, undefined, { n: N, m: 5 })
    if (q > 0.3) for (const [y, a, b] of [[0.32, 0.03, 0.99], [0.56, 0.02, 0.995]]) f.sweep(steps(a, b, near ? 40 : 9).map((t) => { const p = h.point(t, h.at(t, y + (s.sheer(t) - 0.68) * 0.8)); return [p[0] + 0.012, p[1], p[2]] as V3 }), [[-0.014, -0.022], [0.012, -0.012], [0.012, 0.012], [-0.014, 0.022]], TAR, { cap: false })
    f.sweep(h.rail(-0.03, 0.01, near ? 40 : 9), [[-0.045, -0.014], [0.05, -0.014], [0.05, 0.014], [-0.045, 0.014]], trim, { cap: false })
    f.skin([[[wb - 0.02, y0 + 0.012, z0], [wb - 0.02, y0 + 0.012, z1]], [[1.0, y0 + 0.006, z0], [1.0, y0 + 0.006, z1]]], trim, { flip: false })
  })
  h.transom(k, TAR)
  if (q < 0.3) {
    k.both((f) => f.skin([[[wb, y0, z1], [wb, y0, z0]], [[wt, y1, z1], [wt, y1, z0]]], PAINT, { flip: true })); roof(k, z0, z1, wt + 0.02, y1, 0.07, trim, trim)
    for (const [z, f] of [[z0, false], [z1, true]] as const) k.skin([[[-wb, y0, z], [wb, y0, z]], [[-wt, y1, z], [wt, y1, z]]], trim, { flip: f })
    k.both((f) => { for (const z of [-3, -0.6]) f.box(0.02, 0.44, 0.86, 0, { color: 0x10181a, rough: 0.06 }, 0.885, 1.28, z) }).box(1.6, 0.02, 1.5, 0, TAR, 0, 0.7, -5.2).box(1.5, 0.02, 1.1, 0, trim, 0, 0.74, 6.2).box(0.14, 0.5, 0.14, 0, GLOSS, 0.45, 2.02, 4.6).box(0.34, 0.24, 0.9, 0, { color: 0x4f7038, rough: 0.9 }, -0.3, 1.95, 0.4)
    return k
  }
  // Cabin sides: windows forward, portholes by the engine room, a lettered panel in between
  const len = z1 - z0, u = (z: number) => (z1 - z) / len, holes: Hole[] = [[-3.0, 0.86], [-0.6, 0.86]].map(([z, w]) => [u(z + w / 2), u(z - w / 2), 0.36, 0.78] as Hole)
  k.both((f) => {
    const at = panel(f, [wb, y0, z1], [wb, y0, z0], [wt, y1, z0], [wt, y1, z1], PAINT, holes, { frame: BRASS, inside: ROOM, bar: [0.03, 0.012], curtain: cloth(0xe6ddc8, 0.8) })
    // Coach lines round each panel, red along the top and the foot
    for (const [a, b] of [[5.55, 3.55], [3.4, 0.9], [0.75, -1.7], [-1.85, -4.2]]) { outline(f, at, u(a), u(b), 0.1, 0.92, 0.022 / len, 0.022, line); if (near) outline(f, at, u(a - 0.05), u(b + 0.05), 0.15, 0.87, 0.007 / len, 0.007, line) }
    for (const z of [4.9, 4.1]) porthole(f, at(u(z), 0.58) as V3, [1, 0.11, 0], 0.13)
    // Diamonds beside the back doors
    if (near) for (const i of range(16)) { const c = [0xc62a22, 0xe8c22e, 0xf0ede2, 0x24508a][(i + Math.floor(i / 8)) % 4], z = 5.52 - (i % 8) * 0.07, v = 0.18 + Math.floor(i / 8) * 0.07, p = (a: number, b: number) => at(u(z + a * 0.035), v + b * 0.035, 0.004); f.skin([[p(0, -1), p(-1, 0)], [p(1, 0), p(0, 1)]], enamel(c), { flip: true }) }
  })
  for (const e of [1, -1]) { const p = (z: number, v: number): V3 => [e * (lerp(wb, wt, v) + 0.005), lerp(y0, y1, v), z]; const a = 4.2, b = 0.1; pictured(k, e > 0 ? [[p(a, 0.38), p(b, 0.38)], [p(a, 0.62), p(b, 0.62)]] : [[p(b, 0.38), p(a, 0.38)], [p(b, 0.62), p(a, 0.62)]], NAME(GOLD)) }
  // Back wall with open-out doors painted with roses; front wall with glazed doors
  panel(k, [-wb, y0 - 0.3, z1], [wb, y0 - 0.3, z1], [wt, y1, z1], [-wt, y1, z1], trim, [[0.32, 0.68, 0.12, 0.94, 'door']], { door: enamel(0x1d4a38), frame: MAHOGANY }); if (near) for (const x of [-0.17, 0.17]) { k.disc(0.09, enamel(0xe2c070), [x, 1.28, z1 + 0.012], [0, 0, 1], 14); for (const i of range(5)) k.disc(0.028, enamel(i % 2 ? 0xc22b2b : 0xe07a8a), [x + Math.cos(i * 1.26) * 0.045, 1.28 + Math.sin(i * 1.26) * 0.045, z1 + 0.015], [0, 0, 1], 8); k.disc(0.03, enamel(0xb01c24), [x, 1.28, z1 + 0.018], [0, 0, 1], 10) }
  panel(k, [wb, y0 - 0.4, z0], [-wb, y0 - 0.4, z0], [-wt, y1, z0], [wt, y1, z0], trim, [[0.28, 0.49, 0.45, 0.9], [0.51, 0.72, 0.45, 0.9]], { frame: MAHOGANY })
  roof(k, z0 - 0.02, z1 + 0.1, wt + 0.03, y1, 0.07, { ...trim, rough: 0.6 }, { ...ROOM, ao: 0.4 }, { thick: 0.03, edge: line })
  k.both((f) => f.tube([[wt - 0.08, y1 + 0.075, z0 + 0.3], [wt - 0.08, y1 + 0.075, z1 - 0.3]], 0.013, line, 2, 6))
  // Inside: floor, stove, dresser, settle, lamp
  k.box(1.8, 0.02, len - 0.1, 0, { ...ROOM, color: 0x6b4a2c }, 0, 0.18, (z0 + z1) / 2).box(0.5, 0.7, 0.45, 0.03, TAR, -0.6, 0.55, -3.6).box(0.55, 0.42, 1.8, 0.04, cloth(0x7a2d2a, 0.7), 0.6, 0.45, -1.2).box(0.4, 1.2, 1.6, 0.01, ROOM, -0.55, 0.85, 1.5).box(1.8, 1.45, 0.04, 0, ROOM, 0, 0.95, 3.3)
  lantern(k, 0, 1.56, -1, 0xffd9a0, 1, 0.8)
  // Fore end: well deck with a cratch under black canvas, cans and a coil; stern: counter with the swan neck tiller
  const foredeck = deck(k, h, 0.004, 0.1, TAR, { seam: null })
  deck(k, h, 0.93, 1, trim, { seam: null, crown: 0.01 }); h.floor(k, wood(0x5a4630, 0.8, 0.6), () => 0.3, 0.1, 0.2)
  const nose = -5.75, hood = (z: number, d: number) => { const w = lerp(0.92, 0.7, (z0 - z) / (z0 - nose)); return [[w, y0 + 0.08, z], [w * 0.55, 1.28 + d, z], [0, 1.72 + d, z], [-w * 0.55, 1.28 + d, z], [-w, y0 + 0.08, z]] as V3[] }
  k.skin(steps(z0, nose, near ? 9 : 2).map((z, i) => hood(z, near && i % 3 === 1 ? -0.035 : 0)), cloth(0x15181c), { flip: true }).skin([hood(nose, 0), hood(nose, 0).map(([, , z]) => [0, y0 + 0.08, z] as V3)], enamel(0x1d4a38), { flip: true })
  k.box(0.5, 0.42, 0.02, 0, { color: 0x10181a, rough: 0.06, enamel: true }, 0, 1.12, nose - 0.012); if (near) k.box(0.02, 0.44, 0.03, 0.004, MAHOGANY, 0, 1.12, nose - 0.02)
  k.tube([[0, 0.76, 6.6], [0, 1.12, 6.68], [0, 1.34, 6.52], [0, 1.4, 6.2]], 0.026, enamel(0xc6c1b0), 16, 8).rod([0, 1.4, 6.2], [0, 1.43, 5.35], 0.018, BRASS, 9).rod([0, 1.43, 5.35], [0, 1.435, 5.14], 0.022, MAHOGANY, 9, 0.02, false); if (near) for (const i of range(5)) k.rod([0, 0.86 + i * 0.05, 6.6 + i * 0.012], [0, 0.885 + i * 0.05, 6.606 + i * 0.012], 0.028, enamel(i % 2 ? 0xb8362a : 0x24508a), 9)
  // On the roof
  const top = y1 + 0.1
  k.lathe([[0.075, top - 0.05], [0.068, top + 0.42], [0.082, top + 0.44], [0.082, top + 0.5], [0.066, top + 0.5], [0.001, top + 0.44]], TAR, move(0.45, 0, 4.6), 16); for (const y of [0.1, 0.2, 0.3]) k.lathe([[0.073, top + y], [0.077, top + y + 0.012], [0.073, top + y + 0.035]], BRASS, move(0.45, 0, 4.6), 16)
  k.post(0.05, 0.05, top - 0.03, top + 0.26, IRON, -0.35, -3.6, 12).lathe([[0.09, top + 0.27], [0.05, top + 0.31], [0.001, top + 0.33]], IRON, move(-0.35, 0, -3.6), 12)
  k.rod([0.5, top + 0.02, -3.7], [0.5, top + 0.02, 1.2], 0.02, SPAR, 8).box(0.24, 0.035, 3.0, 0.008, ALONG, -0.5, top + 0.01, 2.6); if (near) for (const i of range(6)) k.rod([0.5, top + 0.02, -3.4 + i * 0.12], [0.5, top + 0.02, -3.34 + i * 0.12], 0.0212, enamel(i % 2 ? 0xf0ede2 : 0xb8362a), 8)
  // Painted water can, box with flowers, solar panel, life belt, mushrooms
  k.lathe([[0.001, 0], [0.13, 0], [0.13, 0.2], [0.07, 0.3], [0.055, 0.38], [0.07, 0.4], [0.001, 0.4]], enamel(0x1d4a38), move(0.1, top - 0.02, 3.7), 16).lathe([[0.132, 0.05], [0.134, 0.16], [0.132, 0.16]], enamel(0xb8362a), move(0.1, top - 0.02, 3.7), 16).tube([[0.22, top + 0.06, 3.7], [0.32, top + 0.2, 3.7], [0.36, top + 0.36, 3.7]], 0.016, enamel(0x1d4a38), 6, 6)
  k.box(0.26, 0.2, 1.1, 0.01, enamel(0x24508a), -0.3, top + 0.06, 0.4); for (const i of range(near ? 5 : 2)) pot(k, -0.3, top - 0.02, near ? -0.02 + i * 0.21 : 0.1 + i * 0.6, 0.11, [0x55783a, 0x7c8f3c, 0x4d6c36][i % 3]); if (near) for (const i of range(24)) k.ball(0.022, { color: [0xd8344a, 0xf2f0ea, 0xe8a02c, 0xa03aa8][i % 4], rough: 0.7 }, -0.3 + Math.sin(i * 2.4) * 0.12, top + 0.27 + Math.sin(i * 1.7) * 0.05, -0.1 + (i / 24) * 1.0, 1, 0.8, 1, 6)
  k.box(0.68, 0.03, 1.2, 0.006, ALLOY, 0.1, top + 0.05, -1.9).box(0.64, 0.032, 1.16, 0, { color: 0x0d1630, rough: 0.3 }, 0.1, top + 0.052, -1.9)
  if (near) { lifebuoy(k, [0.1, top + 0.03, 2.4], [0, 1, 0], 0.26); rolled(k, -0.1, top - 0.03, -3.1, 0.15); bucket(k, -0.1, top - 0.03, 5.1, 0x8f9496, 0.1); for (const z of [-2.8, 1.6, 4.0]) k.lathe([[0.03, 0], [0.03, 0.05], [0.08, 0.055], [0.06, 0.085], [0.001, 0.1]], BRASS, move(-0.05, top - 0.01, z), 12) }
  for (const z of [0.055, 0.965]) k.both((f) => { f.post(0.028, 0.028, 0.72, 0.86, IRON, h.point(z, 1)[0] * 0.6, h.z(z), 9) })
  lettered(k, h, NUMBER(), 0.83, 0.9, () => 0.4, () => 0.52, 0.006)
  if (moored) {
    rope(k, [0.4, 0.86, h.z(0.055)], [1.03 + QUAY.gap, QUAY.top, -7.4], 0.1); rope(k, [0.4, 0.86, h.z(0.965)], [1.03 + QUAY.gap, QUAY.top, 7.3], 0.1)
  } else if (near) rolled(k, 0, foredeck, h.z(0.055), 0.18)
  if (near) for (const z of [-3.4, 0.4, 4]) k.both((f) => f.rod([1.09, 0.5, z], [1.09, 0.12, z], 0.055, { color: 0x20262b, rough: 0.7 }, 10, 0.055, false).rod([1.09, 0.5, z], [1.0, 0.72, z], 0.007, enamel(0xe6e2d6), 5))
  return k
}

/** River barge that used to carry cargo and is lived on now: long low hold with skylights, wheelhouse aft. */
export function barge(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = isNear(k), N = q < 0.3 ? 20 : 46, L = 21.6, v = variant & 1, hullLook: Look = v ? { color: 0x23384a, rough: 0.45, enamel: true } : TAR, house: Look = v ? enamel(0xd9d2bd) : PAINT
  const s: Lines = { length: L, beam: bend([[-0.003, 0.1], [0.03, 1.2, 0.03], [0.1, 2.15, 0.07], [0.88, 2.3, 0.08], [0.97, 1.75, 0.05], [1.002, 0.9]]), sheer: bend([[0, 1.95], [0.08, 1.45, 0.08], [0.2, 1.05, 0.12], [0.82, 1.0, 0.1], [1, 1.4]]), keel: () => -0.7, full: bend([[0, 0.55], [0.12, 0.2, 0.08], [0.85, 0.2], [1, 0.6]]), rake: [0.5, 0.9] }
  const h = new Hull(s), below = (d: number) => (t: number) => s.sheer(t) - d
  k.both((f) => {
    h.strip(f, FOULED, undefined, () => 0.1, { n: N, m: 2 }); h.strip(f, hullLook, () => 0.1, below(0.3), { n: N, m: 3 }); h.strip(f, enamel(v ? 0xe6e0cf : 0x8f2720), below(0.3), below(0.05), { n: N, m: 1 })
    if (q < 0.3) { h.strip(f, TAR, below(0.08), undefined, { m: 1, lift: 0.05 }); return }
    f.sweep(h.rail(0.0, -0.02, near ? 44 : 11), [[-0.05, -0.05], [0.05, -0.05], [0.06, 0], [0.05, 0.05], [-0.05, 0.05]], TAR, { cap: false }).sweep(steps(0.01, 0.99, near ? 40 : 9).map((t) => { const p = h.point(t, h.at(t, s.sheer(t) - 0.3)); return [p[0] + 0.015, p[1], p[2]] as V3 }), [[-0.02, -0.03], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.03]], TAR, { cap: false })
  })
  h.transom(k, hullLook)
  const z0 = -6.6, z1 = 5.3, yd = 1.02, yc = 1.62, w = 1.72, steel: Look = { surf: 'metal-painted', color: v ? 0x6d7478 : 0x5b3a33, rough: 0.75 }
  const deckY = deck(k, h, 0.004, 1, steel, { seam: null, crown: 0.02, n: 18 })
  if (q < 0.3) {
    k.box(w * 2, yc - yd + 0.05, z1 - z0, 0, house, 0, (yc + yd) / 2, (z0 + z1) / 2).box(w * 2 + 0.1, 0.05, z1 - z0 + 0.1, 0, wood(0x8a7350), 0, yc + 0.04, (z0 + z1) / 2).both((f) => { for (const z of [-5, -2.4, 0.3, 3]) f.box(0.02, 0.32, 1.2, 0, { color: 0x10181a, rough: 0.06, glow: 0.12 }, w + 0.01, 1.36, z) })
    k.box(2.5, 1.0, 2.5, 0, MAHOGANY, 0, 1.55, 7.2).box(2.44, 0.72, 2.44, 0, { color: 0x1a2427, rough: 0.06 }, 0, 2.4, 7.2).box(2.8, 0.08, 2.9, 0, WHITE, 0, 2.84, 7.2).box(0.08, 0.08, 6.5, 0, SPAR, 0, 2.2, -5).box(0.5, 0.4, 1.0, 0, { color: 0x4f7038, rough: 0.9 }, -1, 1.95, 1.5)
    return k
  }
  // Hold: coaming with long low windows, flat roof with a deck, skylights
  const len = z1 - z0, u = (z: number) => (z1 - z) / len, holes: Hole[] = [-5, -2.4, 0.3, 3].map((z) => [u(z + 0.62), u(z - 0.62), 0.3, 0.86] as Hole)
  k.both((f) => { panel(f, [w, yd, z1], [w, yd, z0], [w, yc, z0], [w, yc, z1], house, holes, { frame: v ? MAHOGANY : WHITE, inside: { color: 0xd9c7a4, rough: 0.9, ao: 0.6, glow: 0.12 }, curtain: cloth(0xe3dac6, 0.8), bars: 1 }) })
  panel(k, [-w, yd, z1], [w, yd, z1], [w, yc, z1], [-w, yc, z1], house, [[0.62, 0.82, 0.02, 0.94, 'door']]); panel(k, [w, yd, z0], [-w, yd, z0], [-w, yc, z0], [w, yc, z0], house, [[0.2, 0.44, 0.3, 0.84], [0.56, 0.8, 0.3, 0.84]], { frame: WHITE })
  k.box(w * 2 + 0.16, 0.06, len + 0.16, 0.012, { color: 0x3a3d3f, rough: 0.8 }, 0, yc + 0.03, (z0 + z1) / 2).box(w * 2 - 0.1, 0.02, len - 0.2, 0, { color: 0xcbb48c, rough: 0.9, ao: 0.5, glow: 0.08 }, 0, yc - 0.03, (z0 + z1) / 2).box(w * 2, 0.02, len, 0, { ...ROOM, color: 0x6b4a2c }, 0, 0.42, (z0 + z1) / 2).box(2.0, 0.5, 0.9, 0.05, cloth(0x4a5a66, 0.7), -0.5, 0.75, -2.4).box(0.9, 1.1, 0.5, 0.01, ROOM, 1.1, 0.95, 1.6)
  // Terrace of boards with a table, chairs, a parasol that is folded, planters round it
  for (const i of range(near ? 26 : 5)) k.box(2.9, 0.03, near ? 0.15 : 0.8, 0.005, wood(0x98815d, 0.8), 0, yc + 0.085, (near ? -1.0 : -0.7) + i * (near ? 0.162 : 0.84))
  k.box(1.3, 0.04, 0.75, 0.01, TEAK, 0.1, yc + 0.82, 0.9); for (const [x, z] of [[-0.45, 0.6], [0.65, 0.6], [-0.45, 1.2], [0.65, 1.2]]) k.box(0.05, 0.72, 0.05, 0.005, TEAK, x, yc + 0.46, z)
  for (const [x, z, r] of [[-0.25, 0.15, 3.1], [0.45, 0.2, 3.3], [-0.2, 1.7, 0.1], [0.5, 1.65, -0.2]]) chair(k, move(x, yc + 0.1, z, 0, r), TEAK)
  k.rod([0.1, yc + 0.1, 0.9], [0.1, yc + 2.5, 0.9], 0.02, WHITE, 8); k.lathe([[0.03, 2.55], [0.09, 2.45], [0.11, 1.8], [0.08, 1.35], [0.11, 1.2], [0.02, 1.22]].reverse().map(([a, b]) => [a, b + yc - 0.1] as [number, number]), cloth(0xd9cdb0), move(0.1, 0, 0.9), 12)
  for (const [x, z, r, c] of [[-1.35, -0.8, 0.2, 0x55783a], [-1.35, 0.2, 0.16, 0x7c8f3c], [-1.35, 1.2, 0.22, 0x4d6c36], [1.35, 2.6, 0.2, 0x61803f], [-1.3, 2.8, 0.17, 0x6b8a42]]) pot(k, x, yc + 0.1, z, r, c)
  for (const z of [-5.4, -3.6]) k.box(1.1, 0.12, 0.9, 0.02, WHITE, 0, yc + 0.11, z).box(0.96, 0.05, 0.78, 0.01, { color: 0x1a2226, rough: 0.1, enamel: true }, 0, yc + 0.18, z)
  // Wheelhouse: varnished below, glass all round
  const [a, b, wy, hy, hw] = [5.95, 8.45, 1.95, 2.78, 1.24], win = (n: number): Hole[] => range(n).map((i) => [(i + 0.06) / n, (i + 0.94) / n, 0.04, 0.95] as Hole), HOUSE = { frame: MAHOGANY, inside: ROOM, bar: [0.05, 0.02] as [number, number] }
  for (const [p0, p1, n] of [[[hw, b], [hw, a], 3], [[-hw, a], [-hw, b], 3], [[hw, a], [-hw, a], 3], [[-hw, b], [hw, b], 2]] as [[number, number], [number, number], number][]) { panel(k, [p0[0], 1.02, p0[1]], [p1[0], 1.02, p1[1]], [p1[0], wy, p1[1]], [p0[0], wy, p0[1]], MAHOGANY, [], HOUSE); panel(k, [p0[0], wy, p0[1]], [p1[0], wy, p1[1]], [p1[0], hy, p1[1]], [p0[0], hy, p0[1]], MAHOGANY, win(n), HOUSE) }
  roof(k, a - 0.3, b + 0.15, hw + 0.15, hy, 0.09, WHITE, { ...ROOM, ao: 0.5 }, { thick: 0.05 }); wheel(k, move(0, 1.95, a + 0.55, 0.15), 0.42, MAHOGANY, 8, true); k.box(1.6, 0.8, 0.3, 0.02, MAHOGANY, 0, 1.45, a + 0.25).ball(0.055, { color: 0xffe2b0, rough: 0.4, glow: 0.7 }, 0.6, hy - 0.12, b - 0.6)
  // Fore deck: windlass, hatch, anchor in its pipe, mast laid back on its crutch
  k.box(0.9, 0.3, 0.12, 0.02, IRON, -0.4, 1.55, -8.7).box(0.12, 0.6, 0.5, 0.02, IRON, -0.55, 1.6, -8.7).box(0.12, 0.6, 0.5, 0.02, IRON, 0.55, 1.6, -8.7).rod([-0.8, 1.75, -8.7], [0.8, 1.75, -8.7], 0.11, IRON, 14, 0.11, false).box(0.9, 0.22, 0.8, 0.02, house, 0, 1.3, -7.5)
  if (near) for (const e of [-1, 1]) k.disc(0.17, IRON, [e * 0.82, 1.75, -8.7], [e, 0, 0], 16, 0.05).rod([e * 0.82, 1.75, -8.7], [e * 0.86, 1.75, -8.5], 0.02, IRON, 6)
  k.rod([0, 1.75, -6.9], [0, 2.35, 5.2], 0.075, SPAR, 12, 0.05, false).box(0.12, 0.75, 0.12, 0.01, SPAR, 0, 1.95, -6.9).box(0.4, 0.62, 0.06, 0.01, SPAR, 0, 1.98, 5.0)
  k.both((f) => { const t = 0.035, p = h.point(t, h.at(t, 1.15)); f.box(0.05, 0.5, 0.06, 0.01, IRON, p[0] + 0.05, p[1] - 0.2, p[2], 0, 0.7).tube([[p[0] - 0.02, p[1] - 0.42, p[2] - 0.22], [p[0] + 0.08, p[1] - 0.5, p[2]], [p[0] + 0.12, p[1] - 0.4, p[2] + 0.2]], 0.035, IRON, 8, 6) })
  if (near) for (const t of [0.24, 0.32, 0.4, 0.48, 0.56, 0.64, 0.72]) k.both((f) => { const p = h.point(t, h.at(t, 0.5)); porthole(f, [p[0] + 0.012, 0.5, p[2]], [1, 0, 0], 0.13, enamel(0xd8d4c6)) })
  k.both((f) => pushpit(f, [0.99, 0.95, 0.9].map((t) => { const p = h.point(t, 1); return [p[0] - 0.12, p[1], p[2]] as V3 }), 0.8, WHITE, 0.017))
  lettered(k, h, NAME(v ? 0x101010 : 0xffffff), 0.045, 0.2, below(0.27), below(0.09), 0.02); sternName(k, NAME(), 1.6, 0.9, 1.04, h.stern(0.9) + 0.006, h.stern(1.04) - h.stern(0.9))
  tyres(k, h, 0.45, [-5.5, -1.8, 2, 5.8], 0.26, 1.0); flag(k, [0, 1.42, 10.5], 1.5, 0.7); if (near) { lifebuoy(k, [hw + 0.04, 1.5, 7.2], [1, 0, 0], 0.27); rolled(k, 0.9, deckY, -8.2, 0.24); cushion(k, 1.0, 0.12, 0.45, cloth(0x8a3b2f), move(-1.0, yc + 0.17, 3.6)); bucket(k, 1.2, yc + 0.1, 3.9) }
  for (const [z, d] of [[-8.9, -0.9], [8.9, 0.9]]) {
    const [x, y] = h.point(z / L + 0.5, 1, 0.15)
    cleat(k, x, moored ? y + 0.02 : deckY(x, z), z)
    if (moored) rope(k, [x, y + 0.06, z], [2.3 + QUAY.gap, QUAY.top, z + d], 0.03, 0.018)
  }
  if (!moored) return k
  // Gangway to the quay
  k.box(1.5, 0.05, 0.75, 0.01, ALONG, 2.65, 1.16, 4.4, 0, 0, 0.06); if (near) for (const e of [-0.34, 0.34]) k.rod([2.0, 1.95, 4.4 + e], [3.3, 2.05, 4.4 + e], 0.016, CHROME, 7).rod([2.0, 1.1, 4.4 + e], [2.0, 1.95, 4.4 + e], 0.016, CHROME, 7).rod([3.3, 1.18, 4.4 + e], [3.3, 2.05, 4.4 + e], 0.016, CHROME, 7)
  return k
}
const FOULED: Look = { color: 0x4a1c18, rough: 0.85 }
