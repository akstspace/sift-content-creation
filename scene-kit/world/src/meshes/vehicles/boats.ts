import * as THREE from 'three'
import { Form, move, type Look, type V3 } from './form'
import { bend, lerp, range, steps } from './curves'
import { Hull, ROPE, cleat, rolled, rope, type Lines } from './hull'
import { body } from './shapes'
import { ALLOY, CHROME, GLOSS, TRIM } from './wheel'
import { NAME, NUMBER } from '../boats/skin'
import { ALONG, BRASS, FOUL, MAHOGANY, PAINT, SEAM, SEAT, SPAR, TEAK, WELL, WHITE, bucket, cloth, cushion, deck, enamel, flag, joints, lettered, lifebuoy, sheet, pictured, pot, spread, sternName, table, tyres, wheel } from '../boats/parts'

const RAIL: [number, number][] = [[-0.03, -0.018], [0.03, -0.018], [0.036, 0], [0.03, 0.018], [-0.03, 0.018]]
/** Quay the mooring lines run to: on the right side, this far from the hull and this high above the water. */
export const QUAY = { gap: 0.35, top: 1.2 }

export function outboard(k: Form, x: number, y: number, z: number, s = 1, cover: Look = enamel(0x20242a)) {
  const f = new Form(k.q), near = k.q >= 0.5
  body(f, [[-0.19, 0.34, 0.05, 0.08, 2.6], [-0.14, 0.35, 0.12, 0.14, 2.8], [0.02, 0.38, 0.14, 0.165, 2.8], [0.16, 0.36, 0.115, 0.13, 2.8], [0.22, 0.34, 0.05, 0.07, 2.6]], cover, { sides: 18, fine: 4 })
  if (near) f.both((g) => g.box(0.004, 0.035, 0.2, 0.001, { color: 0xc9ccce, rough: 0.4 }, 0.139, 0.38, 0.01))
  f.box(0.13, 0.05, 0.24, 0.02, TRIM, 0, 0.19, 0.0).box(0.075, 0.8, 0.13, 0.025, { color: 0x34383d, rough: 0.45 }, 0, -0.22, 0.03).box(0.2, 0.012, 0.26, 0.004, { color: 0x34383d, rough: 0.45 }, 0, -0.46, 0.07)
  body(f, [[-0.16, -0.64, 0.012, 0.012], [-0.05, -0.64, 0.045, 0.045], [0.12, -0.64, 0.045, 0.045], [0.2, -0.64, 0.02, 0.02]], { color: 0x34383d, rough: 0.45 }, { sides: 12, fine: 2 })
  for (const i of range(3)) f.box(0.05, 0.13, 0.012, 0.004, { color: 0x8c8f92, rough: 0.35, metal: 0.8 }, Math.sin(i * 2.094) * 0.07, -0.64 + Math.cos(i * 2.094) * 0.07, 0.2, 0, 0.5, -i * 2.094)
  f.box(0.2, 0.24, 0.05, 0.01, { color: 0x6b6f73, rough: 0.5, metal: 0.5 }, 0, 0.05, -0.1)
  f.tube([[0, 0.24, -0.16], [0.02, 0.27, -0.34], [0.03, 0.28, -0.52]], 0.015, TRIM, 8, 7).rod([0.03, 0.28, -0.5], [0.035, 0.285, -0.64], 0.019, { color: 0x111112, rough: 0.85 }, 8, 0.018, false)
  if (near) {
    // Clamp screws, tilt tube, fuel hose, starter cord, stripe round the hood, weed on the leg
    f.both((g) => g.rod([0.07, 0.06, -0.14], [0.07, 0.06, -0.2], 0.007, CHROME, 6).box(0.045, 0.012, 0.008, 0.003, CHROME, 0.07, 0.06, -0.205).box(0.004, 0.012, 0.3, 0.001, { color: 0xb03024, rough: 0.4 }, 0.141, 0.325, 0.0))
    f.rod([-0.1, 0.11, -0.12], [0.1, 0.11, -0.12], 0.012, CHROME, 8).tube([[-0.08, 0.26, -0.18], [-0.16, 0.2, -0.32], [-0.2, 0.02, -0.5], [-0.24, -0.2, -0.75]], 0.007, { color: 0x1a1a1c, rough: 0.7 }, 14, 5).box(0.05, 0.022, 0.03, 0.006, TRIM, 0, 0.4, -0.19)
  }
  k.include(f, move(x, y, z, 0, 0, 0, s))
}
/** Open Dutch launch. Variant 0 with cushions, 1 under its tarpaulin, 2 varnished. */
export function sloop(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5, v = variant % 3
  const s: Lines = { length: 6.6, beam: bend([[-0.02, 0.0], [0.12, 0.72, 0.1], [0.45, 1.12, 0.3], [1, 0.95]]), sheer: bend([[0, 0.98], [0.5, 0.72, 0.4], [1, 0.76]]), keel: bend([[0, -0.32], [0.3, -0.42, 0.2], [1, -0.3]]), full: bend([[0, 1.3], [0.3, 0.72, 0.2], [1, 0.52]]), rake: [0.75, 0.25] }
  const h = new Hull(s), skin = v === 2 ? MAHOGANY : PAINT, wl = () => 0.05, stripe = () => 0.11, COIR: Look = { ...ROPE, color: 0xb3a078 }, plush = v === 2 ? cloth(0x8c2a22) : SEAT
  k.both((f) => {
    h.strip(f, FOUL, undefined, wl); h.strip(f, WHITE, wl, stripe, { m: 1 }); h.strip(f, skin, stripe, undefined, { m: 6 })
    h.strip(f, WELL, () => 0.1, undefined, { inside: true, n: 26, m: 4 })
    // Rope fender all round, rubbing strake below it with a steel strip, teak capping
    f.tube(h.rail(0.035, -0.04, near ? 34 : 9), 0.045, COIR, near ? 90 : 14, near ? 9 : 6)
    f.sweep(h.rail(-0.03, 0.012, near ? 34 : 9), [[-0.06, -0.012], [0.05, -0.012], [0.05, 0.012], [-0.06, 0.012]], ALONG, { cap: false })
    if (near) {
      const strake = (o: number) => steps(0.02, 1, 26).map((t) => { const p = h.point(t, h.at(t, s.sheer(t) - 0.24)); return [p[0] + o, p[1], p[2]] as V3 })
      f.sweep(strake(0.012), [[-0.014, -0.022], [0.012, -0.014], [0.012, 0.014], [-0.014, 0.022]], TEAK, { cap: false }).sweep(strake(0.026), [[-0.003, -0.006], [0.003, -0.004], [0.003, 0.004], [-0.003, 0.006]], { color: 0x9a9d9c, rough: 0.35, metal: 0.9 }, { cap: false })
      // Frames inside, lashings of the rope fender
      for (const t of steps(0.24, 0.9, 7)) f.sweep(steps(0.5, 0.97, 5).map((u) => h.point(t, u, 0.06)), [[-0.012, -0.018], [0.012, -0.018], [0.012, 0.018], [-0.012, 0.018]], WELL, { up: [0, 0, 1], cap: false })
      const r = h.rail(0.035, -0.04, 34); for (let i = 3; i < 34; i += 3) f.add(new THREE.TorusGeometry(0.048, 0.005, 4, 12), { color: 0x4a3f2c, rough: 0.9 }, move(...r[i], 0, Math.atan2(r[i][0] - r[i - 1][0], r[i][2] - r[i - 1][2])))
    }
  })
  if (v === 2) joints(k, h, 6)
  // Thick rope pudding on the stem, for pushing against things
  const nose = [...steps(0.1, 0, 5).map((t) => { const p = h.point(t, 1); return [-p[0] - 0.05, p[1] - 0.055, p[2] - 0.02] as V3 }), ...steps(0, 0.1, 5).slice(1).map((t) => { const p = h.point(t, 1); return [p[0] + 0.05, p[1] - 0.055, p[2] - 0.02] as V3 })]
  nose[5] = [0, 0.9, h.z(0) - 0.1]
  k.tube(nose, 0.08, COIR, near ? 36 : 10, near ? 12 : 6)
  h.transom(k, skin); h.transom(k, WELL, 0.05); k.sweep([[-0.93, 0.772, 3.28], [0.93, 0.772, 3.28]], [[-0.05, -0.014], [0.05, -0.014], [0.05, 0.014], [-0.05, 0.014]], TEAK)
  sternName(k, NAME(0xc99a3c), 1.5, 0.45, 0.56, h.stern(0.45) + 0.005, h.stern(0.56) - h.stern(0.45))
  k.tube(steps(0, 1, 8).map((t) => { const p = h.point(0, t); return [0, p[1], p[2] - 0.01] as V3 }), 0.03, SPAR, 12, 8)
  k.box(0.05, 0.5, 0.9, 0.02, FOUL, 0, -0.5, 2.2).box(0.03, 0.62, 0.34, 0.012, FOUL, 0, -0.34, 3.36)
  h.floor(k, { surf: 'wood', color: 0x9c7343, rough: 0.7, ao: 0.8, turn: true }, () => 0.12, 0.2, 0.945)
  // Fore deck with dark joints, a hatch and a bench in front of it
  const foredeck = deck(k, h, 0.012, 0.2, ALONG, { crown: 0.03, plank: 0.075, inset: 0.02 })
  h.bulkhead(k, WELL, 0.2, 0.1); k.box(h.point(0.2, 1)[0] * 2 - 0.02, 0.05, 0.06, 0.015, TEAK, 0, s.sheer(0.2) + 0.02, h.z(0.2))
  cleat(k, 0, foredeck(0, h.z(0.08)), h.z(0.08))
  k.both((f) => moored ? cleat(f, 0.82, 0.785, 3.0) : cleat(f, 0.8, 0.786, 3.28, Math.PI / 2))
  // Side lights
  k.box(0.05, 0.05, 0.07, 0.012, { color: 0x1e8a3c, rough: 0.2, glow: 0.7 }, 0.2, s.sheer(0.11) + 0.05, h.z(0.11), 0, 0.3).box(0.05, 0.05, 0.07, 0.012, { color: 0xb01c1c, rough: 0.2, glow: 0.7 }, -0.2, s.sheer(0.11) + 0.05, h.z(0.11), 0, -0.3)
  if (v === 1) {
    sheet(k, h, { color: 0x2c4a63, rough: 0.8, fx: 'cloth' }, 0.004, 1.003, 0.3, 5, 0.09)
  } else {
    // Benches along the sides and round the stern, with cushions; console, engine box, flag
    k.both((f) => {
      for (const [a, b] of [[0.24, 0.62], [0.68, 0.94]]) {
        const ts = steps(a, b, near ? 6 : 2), w = ts.map((t) => h.wide(t, 0.44, 0.06))
        f.skin([ts.map((t, i) => [w[i] - 0.46, 0.44, h.z(t)] as V3), ts.map((t, i) => [w[i], 0.44, h.z(t)] as V3)], TEAK, { flip: true }).skin([ts.map((t, i) => [w[i] - 0.46, 0.12, h.z(t)] as V3), ts.map((t, i) => [w[i] - 0.46, 0.44, h.z(t)] as V3)], WELL, { flip: true })
        const L = (b - a) * s.length, n = Math.max(1, Math.round(L / 0.85))
        for (const i of range(n)) { const t = lerp(a, b, (i + 0.5) / n), wi = h.wide(t, 0.44, 0.06), turn = Math.atan2(h.wide(t + 0.04, 0.44) - h.wide(t - 0.04, 0.44), s.length * 0.08); cushion(f, 0.44, 0.1, L / n - 0.02, plush, move(wi - 0.25, 0.49, h.z(t), 0, turn)); cushion(f, 0.27, 0.1, L / n - 0.04, plush, move(h.wide(t, 0.66, 0.06) - 0.06, 0.67, h.z(t), 0, turn, 1.45)) }
      }
    })
    if (near) { cushion(k, 0.4, 0.15, 0.4, cloth(v ? 0xd9cfb4 : 0x34506b), move(-0.62, 0.68, 2.35, 0.2, 0.4, -1.1)); cushion(k, 0.38, 0.14, 0.38, cloth(0xb5572e), move(0.62, 0.68, 2.3, 0.1, -0.5, 1.15)) }
    h.bulkhead(k, WELL, 0.905, 0.12, 0.44); h.thwart(k, TEAK, 0.94, 0.44, 0.46, 0.02); cushion(k, 1.2, 0.1, 0.42, plush, move(0, 0.49, 2.88))
    // Engine box, used as a table: planked lid with a flush ring
    k.box(0.72, 0.44, 0.9, 0.03, WELL, 0, 0.34, 1.35).box(0.76, 0.03, 0.94, 0.012, ALONG, 0, 0.575, 1.35)
    if (near) { for (const i of range(7)) k.box(0.003, 0.002, 0.9, 0, SEAM, (i - 3) * 0.1, 0.5907, 1.35); k.add(new THREE.TorusGeometry(0.025, 0.004, 5, 14).rotateX(Math.PI / 2), BRASS, move(0, 0.594, 1.72)); table(k, -0.1, 0.59, 1.25); for (const z of [-0.2, 0, 0.2]) k.box(0.004, 0.02, 0.14, 0, SEAM, 0.361, 0.42, 1.35 + z) }
    k.box(0.34, 0.8, 0.3, 0.04, skin, 0.38, 0.52, 0.45).box(0.36, 0.03, 0.34, 0.01, TEAK, 0.38, 0.935, 0.45, 0.3)
    wheel(k, move(0.38, 0.93, 0.66, 0.35))
    k.box(0.05, 0.13, 0.05, 0.01, CHROME, 0.2, 1.0, 0.45).ball(0.02, { color: 0x9c1c1c, rough: 0.4 }, 0.2, 1.075, 0.45, 1, 1, 1, 8)
    if (near) {
      for (const x of [0.32, 0.44]) k.add(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14), GLOSS, move(x, 0.958, 0.45, 0.3)).add(new THREE.TorusGeometry(0.032, 0.004, 5, 16).rotateX(Math.PI / 2), CHROME, move(x, 0.965, 0.45, 0.3))
      rolled(k, -0.25, 0.12, -1.0); bucket(k, 0.35, 0.12, -1.25, 0x2d5d86, 0.11)
      // Boat hook and paddle along the side
      k.rod([-0.42, 0.15, -1.5], [-0.42, 0.15, 0.6], 0.014, { ...SPAR, color: 0xb98d55 }, 8).tube([[-0.42, 0.15, -1.5], [-0.42, 0.15, -1.62], [-0.38, 0.15, -1.6]], 0.008, BRASS, 6, 5)
    }
    flag(k, [0, 0.76, 3.24], 1.2, 0.52)
  }
  spread(k, 0.3, h, [-1.3, 0.4, 2.0])
  if (!moored) {
    if (near && v !== 1) rolled(k, 0, foredeck, h.z(0.145))
    return k
  }
  rope(k, [0.02, s.sheer(0.08) + 0.06, h.z(0.08)], [1.12 + QUAY.gap, QUAY.top, -3.9], 0.12); rope(k, [0.82, 0.82, 3.0], [1.12 + QUAY.gap, QUAY.top, 3.9], 0.1)
  return k
}

/** Canal tour boat: long, low, glass all round under a glazed roof. */
export function canalBoat(q: number, variant = 0): Form {
  const k = new Form(q), near = q >= 0.5, L = 19, band = [enamel(0x1d3f7a), enamel(0x9b1c1f), enamel(0x1f5b43)][variant % 3]
  const s: Lines = { length: L, beam: bend([[-0.004, 0.05], [0.06, 1.35, 0.06], [0.2, 2.08, 0.15], [0.93, 2.08, 0.06], [1, 1.72]]), sheer: bend([[0, 0.98], [0.18, 0.72, 0.12], [1, 0.74]]), keel: bend([[0, -0.4], [0.12, -0.7, 0.1], [1, -0.55]]), full: bend([[0, 1], [0.16, 0.34, 0.12], [1, 0.3]]), rake: [1.1, 0.5] }
  const h = new Hull(s)
  k.both((f) => {
    h.strip(f, FOUL, undefined, () => 0.06, { m: 3 }); h.strip(f, WHITE, () => 0.06, () => 0.42, { m: 3, n: 44 }); h.strip(f, band, () => 0.42, undefined, { m: 2, n: 44 })
    f.sweep(h.rail(0.02, -0.03, near ? 40 : 10), [[-0.03, -0.05], [0.03, -0.045], [0.045, 0], [0.03, 0.045], [-0.03, 0.05]], { color: 0x17181a, rough: 0.75 }, { cap: false })
  })
  h.transom(k, band)
  k.both((f) => { if (near) for (const z of [-7.2, 5.2, 7.6]) f.box(0.02, 0.1, 0.16, 0.006, { color: 0x15181a, rough: 0.5 }, h.point(z / L + 0.5, h.at(z / L + 0.5, 0.33))[0] + 0.004, 0.33, z) })
  lettered(k, h, NAME(0x101010), 0.2, 0.42, () => 0.13, () => 0.36, 0.006); sternName(k, NAME(), 2.2, 0.5, 0.64, h.stern(0.5) + 0.006, h.stern(0.64) - h.stern(0.5))
  // Decks fore and aft
  for (const [a, b] of [[0.004, 0.2], [0.9, 1]]) { const ts = steps(a, b, near ? 10 : 4); k.skin([ts.map((t) => { const p = h.point(t, 1); return [-p[0], p[1] + 0.005, p[2]] as V3 }), ts.map((t) => [0, s.sheer(t) + 0.03, h.z(t)] as V3), ts.map((t) => { const p = h.point(t, 1); return [p[0], p[1] + 0.005, p[2]] as V3 })], { surf: 'metal-painted', color: 0x9da3a6, rough: 0.7 }, { flip: true }) }
  // Cabin: sill, mullions, glass, a glazed roof with ribs
  const z0 = h.z(0.17), z1 = h.z(0.91), yb = 0.76, yt = 1.42, yr = 1.72, wb = 1.95, wt = 1.72, wr = 0.62, bays = 13
  const at = (i: number) => lerp(z0 + 0.75, z1 - 0.25, i / bays), GLASS: Look = { fx: 'glass', color: 0x0b1210, metal: 0.42 }, FRAME: Look = { color: 0xe3e4e0, rough: 0.35, enamel: true }
  k.both((f) => {
    f.box(0.07, 0.1, z1 - at(0), 0.015, FRAME, wb, yb + 0.03, (at(0) + z1) / 2).sweep([[wt, yt, at(0)], [wt, yt, at(bays)]], [[-0.04, -0.035], [0.04, -0.035], [0.03, 0.035], [-0.04, 0.035]], FRAME).box(0.09, 0.05, at(bays) - at(0) + 0.1, 0.015, FRAME, wr, yr, (z0 + z1) / 2 + 0.25)
    for (const i of range(bays + 1)) { const z = at(i); f.sweep([[wb, yb + 0.06, z], [wt, yt, z]], [[-0.022, -0.03], [0.022, -0.03], [0.022, 0.03], [-0.022, 0.03]], FRAME, { up: [1, 0, 0] }).sweep([[wt, yt, z], [(wt + wr) / 2, (yt + yr) / 2 + 0.045, z], [wr, yr, z]], [[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]], FRAME, { cap: false }) }
    f.skin([[[wb, yb + 0.06, at(0)], [wb, yb + 0.06, at(bays)]], [[wt, yt, at(0)], [wt, yt, at(bays)]]], GLASS)
    f.skin([[[wt, yt + 0.01, at(0)], [wt, yt + 0.01, at(bays)]], [[(wt + wr) / 2, (yt + yr) / 2 + 0.055, at(0)], [(wt + wr) / 2, (yt + yr) / 2 + 0.055, at(bays)]], [[wr, yr, at(0)], [wr, yr, at(bays)]]], { ...GLASS, metal: 0.3 })
    // Front corner panes
    f.skin([[[wb, yb + 0.06, at(0)], [wt, yt, at(0)]], [[1.45, yb + 0.06, z0], [1.3, yt, z0 + 0.32]]], GLASS).rod([1.45, yb, z0], [1.3, yt + 0.02, z0 + 0.32], 0.03, FRAME, 8).rod([wb, yb, at(0)], [wt, yt, at(0)], 0.03, FRAME, 8)
    f.sweep([[1.45, yb + 0.03, z0], [wb, yb + 0.03, at(0)]], [[-0.03, -0.05], [0.03, -0.05], [0.03, 0.05], [-0.03, 0.05]], FRAME).sweep([[1.3, yt, z0 + 0.32], [wt, yt, at(0)]], [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]], FRAME)
    f.skin([[[1.3, yt + 0.02, z0 + 0.32], [wt, yt + 0.02, at(0)]], [[0.55, yr - 0.03, z0 + 0.62], [wr, yr + 0.01, at(0)]]], FRAME, { double: true })
  })
  k.box(wr * 2, 0.04, z1 - z0 - 1.0, 0.015, FRAME, 0, yr + 0.01, (z0 + z1) / 2 + 0.25).skin([[[-1.3, yt + 0.02, z0 + 0.32], [1.3, yt + 0.02, z0 + 0.32]], [[-0.6, yr, z0 + 0.65], [0.6, yr, z0 + 0.65]]], FRAME, { double: true })
  k.skin([[[-1.45, yb + 0.06, z0], [1.45, yb + 0.06, z0]], [[-1.3, yt, z0 + 0.32], [1.3, yt, z0 + 0.32]]], GLASS).box(2.9, 0.1, 0.07, 0.015, FRAME, 0, yb + 0.03, z0); for (const x of [-0.48, 0.48]) k.rod([x, yb + 0.06, z0], [x * 0.9, yt, z0 + 0.32], 0.022, FRAME, 6)
  k.box(3.85, 0.72, 0.06, 0.015, FRAME, 0, 1.08, z1 - 0.2).box(0.8, 0.62, 0.02, 0.01, MAHOGANY, 0.5, 1.08, z1 - 0.165)
  k.both((f) => { const ts = steps(0.165, 0.95, near ? 14 : 4); f.skin([ts.map((t) => [Math.min(wb - 0.02, h.point(t, 1)[0] - 0.05), 0.755, h.z(t)] as V3), ts.map((t) => { const p = h.point(t, 1); return [p[0] + 0.01, p[1] + 0.008, p[2]] as V3 })], { surf: 'metal-painted', color: 0x9da3a6, rough: 0.7 }, { flip: true }) })
  // Floor, tables and bench pairs inside, helm at the front
  h.floor(k, { color: 0x4a2a22, rough: 0.9, ao: 0.5 }, () => 0.16, 0.165, 0.92, { board: 9, gap: 0 })
  k.both((f) => f.skin([[[wb - 0.06, 0.16, z0 + 0.9], [wb - 0.06, 0.16, z1 - 0.2]], [[wb - 0.04, 0.8, z0 + 0.7], [wb - 0.04, 0.8, z1 - 0.2]]], { color: 0xcfc9ba, rough: 0.7, ao: 0.5 }, { flip: true }))
  const plush: Look = { color: variant % 3 ? 0x31405c : 0x7c2622, rough: 0.9, fx: 'cloth', ao: 0.7 }
  for (const i of range(near ? 10 : 5)) { const z = at(near ? i * 1.2 + 1 : i * 2.4 + 1); k.both((f) => { f.box(1.05, 0.03, 0.42, 0.01, { ...TEAK, ao: 0.8 }, 1.18, 0.86, z).box(0.06, 0.66, 0.06, 0, TRIM, 1.18, 0.5, z); for (const e of [-1, 1]) f.box(1.15, 0.12, 0.4, 0.04, plush, 1.16, 0.56, z + e * 0.5).box(1.15, 0.42, 0.08, 0.03, plush, 1.16, 0.84, z + e * 0.7) }) }
  k.box(0.7, 0.75, 0.35, 0.03, { ...MAHOGANY, ao: 0.7 }, -0.6, 0.6, z0 + 0.55)
  wheel(k, move(-0.6, 1.02, z0 + 0.82, 0.35), 0.21, MAHOGANY, 5)
  // Rail on the fore deck, lights, life buoy, fenders, lines
  k.both((f) => { const r = steps(0.03, 0.16, near ? 6 : 2).map((t) => { const p = h.point(t, 1); return [p[0] - 0.12, p[1] + 0.52, p[2]] as V3 }); f.tube([...r, [r[r.length - 1][0], 0.78, r[r.length - 1][2] + 0.1]], 0.016, CHROME, 18, 7); for (const p of r) f.rod([p[0], p[1] - 0.52, p[2]], p, 0.012, CHROME, 6) })
  tyres(k, h, 0.36, [-5.6, -2.2, 1.2, 4.6], 0.2, 0.74)
  lifebuoy(k, [-1.0, 1.1, z1 - 0.12], [0, 0, 1], 0.27); cleat(k, 0, 0.96, h.z(0.05)); k.both((f) => cleat(f, 1.5, 0.76, h.z(0.97)))
  k.box(0.12, 0.1, 0.1, 0.02, { color: 0xf3f0e0, rough: 0.2, glow: 0.5 }, 0, 1.72, z0 + 0.6)
  rolled(k, 0.6, (x, z) => { const t = z / L + 0.5; return s.sheer(t) + 0.03 - 0.025 * x / s.beam(t) }, h.z(0.1), 0.2)
  // Strip lights along the ridge, lamps on the tables; wipers, side lights, bollards, flag and rail at the stern
  k.both((f) => { f.box(0.05, 0.015, z1 - z0 - 1.4, 0.004, { color: 0xffe9c4, rough: 0.5, glow: 0.55 }, wr - 0.08, yr - 0.03, (z0 + z1) / 2 + 0.3); if (near) for (const i of range(10)) f.lathe([[0.001, 0], [0.035, 0], [0.012, 0.02], [0.012, 0.07], [0.045, 0.075], [0.03, 0.13], [0.001, 0.13]], { color: 0xffd9a0, rough: 0.6, glow: 0.6 }, move(1.55, 0.875, at(i * 1.2 + 1)), 8) })
  k.box(0.1, 0.09, 0.14, 0.02, { color: 0x1e8a3c, rough: 0.2, glow: 0.7 }, 1.32, yt + 0.09, z0 + 0.45).box(0.1, 0.09, 0.14, 0.02, { color: 0xb01c1c, rough: 0.2, glow: 0.7 }, -1.32, yt + 0.09, z0 + 0.45)
  if (near) for (const x of [-0.85, 0, 0.85]) k.rod([x, yb + 0.09, z0 - 0.01], [x + 0.28, yb + 0.42, z0 + 0.13], 0.008, TRIM, 5).box(0.01, 0.4, 0.012, 0, TRIM, x + 0.24, yb + 0.36, z0 + 0.11, 0.4, 0, -0.3)
  k.both((f) => { f.post(0.05, 0.05, 0.74, 0.98, GLOSS, 1.35, 8.9, 12).post(0.07, 0.07, 0.98, 1.0, GLOSS, 1.35, 8.9, 12); const r: V3[] = [[1.62, 0.76, 9.3], [1.86, 0.76, 8.2]]; for (const p of r) f.rod(p, [p[0], 1.6, p[2]], 0.016, CHROME, 7); f.tube([[0, 1.6, 9.4], [1.2, 1.6, 9.38], [1.62, 1.6, 9.3], [1.86, 1.6, 8.2]], 0.018, CHROME, 14, 7) })
  flag(k, [0, 0.76, 9.3], 1.7, 0.72, 0.18, WHITE)
  if (near) { lifebuoy(k, [1.25, 1.1, z1 - 0.12], [0, 0, 1], 0.27); cushion(k, 0.5, 0.09, 0.45, cloth(0x24272a), move(-0.6, 0.62, z0 + 1.2)) }
  return k
}

/** Houseboat: a timber house on a concrete tub. Variant 1 is painted dark with bigger windows. */
export function houseboat(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5, r0 = near ? 0.01 : 0, L = 16.5, W = 2.5, dark = variant & 1
  const WALL: Look = { color: dark ? 0x2b3033 : [0x4f6a5a, 0x8d9a94][variant >> 1 & 1], rough: 0.6 }, EDGE: Look = { color: 0xe9e6db, rough: 0.5 }, GLASS: Look = { fx: 'glass', color: 0x0c1213, metal: 0.5 }
  // Tub with a rubbing beam, wooden deck round the house
  k.box(W * 2, 1.0, L, 0.06, { surf: 'concrete', color: 0x77756f, rough: 0.9 }, 0, -0.08, 0).box(W * 2 + 0.03, 0.1, L + 0.03, 0.02, { color: 0x3a3f35, rough: 0.95 }, 0, 0.03, 0).box(W * 2 + 0.12, 0.14, L + 0.12, 0.03, { surf: 'wood', color: 0x4a3a2a, rough: 0.8 }, 0, 0.42, 0)
  k.box(W * 2 - 0.05, 0.03, L - 0.05, 0, { surf: 'wood', color: 0x97826a, rough: 0.85 }, 0, 0.5, 0)
  if (near) for (const z of range(118)) k.skin([[[-2.47, 0.5165, z * 0.14 - 8.2], [-2.47, 0.5165, z * 0.14 - 8.192]], [[2.47, 0.5165, z * 0.14 - 8.2], [2.47, 0.5165, z * 0.14 - 8.192]]], { color: 0x1c150f, rough: 0.95 }, { flip: true })
  // House: walls leave holes for windows, so each side is built from posts and panels
  const hx = 1.98, z0 = -5.9, z1 = 6.3, y0 = 0.5, y1 = 2.95, room: Look = { color: 0xc9a878, rough: 0.9, ao: 0.4, glow: 0.13 }
  type Hole = [number, number, number, number]
  // Lapped boards: each one leans out over the next lower one.
  const seam: Look = { color: new THREE.Color(WALL.color).multiplyScalar(0.3).getHex(), rough: 0.9, ao: 0.4 }
  const boards = (f: Form, x: number, w: number, a: number, b: number) => {
    f.box(w, b - a, 0.07, 0, WALL, x, (a + b) / 2, -0.01)
    if (near) for (let y = Math.floor(a / 0.17) * 0.17; y < b; y += 0.17) { const p = Math.max(a, y), t = Math.min(b, y + 0.17), out = 0.046 - ((p - y) / 0.17) * 0.016; f.skin([[[x - w / 2, p, out], [x + w / 2, p, out]], [[x - w / 2, t, 0.03], [x + w / 2, t, 0.03]]], WALL, { flip: true }); f.skin([[[x - w / 2, p, out + 0.001], [x + w / 2, p, out + 0.001]], [[x - w / 2, p + 0.009, out + 0.001], [x + w / 2, p + 0.009, out + 0.001]]], seam, { flip: true }) }
  }
  const wall = (len: number, holes: Hole[], put: THREE.Matrix4, door?: number) => {
    const f = new Form(q), cuts = [0, ...holes.flatMap(([a, w]) => [a, a + w]), len]
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], o = i % 2 ? holes[(i - 1) / 2] : undefined
      if (!o) { boards(f, (a + b) / 2, b - a, y0, y1); continue }
      const [, w, s, t] = o, m = (a + b) / 2, isDoor = door === (i - 1) / 2
      if (s > y0 + 0.02) boards(f, m, w, y0, s)
      boards(f, m, w, t, y1)
      // Frame, sill, bars
      for (const e of [-1, 1]) f.box(0.07, t - s + 0.1, 0.13, r0, EDGE, m + e * (w / 2 - 0.01), (s + t) / 2, 0.012)
      f.box(w + 0.1, 0.07, 0.13, r0, EDGE, m, t, 0.012).box(w + 0.14, 0.05, 0.2, r0, EDGE, m, s, 0.03)
      if (isDoor) { f.box(w - 0.1, t - s, 0.05, r0, enamel(0x9b2a1f), m, (s + t) / 2, 0.0).box(w - 0.4, 0.6, 0.06, 0.01, { ...GLOSS, color: 0x15191b }, m, t - 0.55, 0.002).box(0.03, 0.14, 0.04, 0.008, CHROME, m + w / 2 - 0.16, s + 1.0, 0.045); continue }
      f.add(new THREE.PlaneGeometry(w - 0.1, t - s), GLASS, move(m, (s + t) / 2, 0.01))
      if (w > 1.3) for (const x of w > 2 ? [-w / 6, w / 6] : [0]) f.box(0.05, t - s, 0.07, r0, EDGE, m + x, (s + t) / 2, 0.012)
      if (!dark && near) f.box(w - 0.1, 0.035, 0.05, r0, EDGE, m, lerp(s, t, 0.72), 0.012)
      // Curtains and a plant on the sill, seen through the glass
      if (near) { for (const e of [-1, 1]) f.skin(steps(0, 1, 7).map((u) => [[m + e * (w / 2 - 0.05 - u * w * 0.2), s + 0.03, -0.09 + 0.025 * Math.sin(u * 19)], [m + e * (w / 2 - 0.05 - u * w * 0.2), t - 0.04, -0.09 + 0.025 * Math.sin(u * 19)]] as V3[]), { color: 0xd8cdb8, rough: 0.95, fx: 'cloth', ao: 0.7, glow: 0.07 }, { double: true }); pot(f, m + 0.18, s + 0.03, -0.14, 0.09, 0x4c6b34, 1) }
    }
    f.box(len, 0.16, 0.12, r0, EDGE, len / 2, y1 - 0.06, 0.02).box(len, 0.1, 0.11, r0, EDGE, len / 2, y0 + 0.05, 0.01)
    if (near) for (const x of [0, len]) f.box(0.1, y1 - y0, 0.12, r0, EDGE, x, (y0 + y1) / 2, 0.012)
    k.include(f, put)
  }
  const depth = z1 - z0, tall = dark ? 0.75 : 1.15
  wall(depth, [[0.6, 1.5, tall, 2.45], [2.9, 2.3, tall, 2.45], [5.9, 0.98, y0 + 0.04, 2.55], [7.5, 2.3, tall, 2.45], [10.4, 1.2, 1.35, 2.45]], move(hx, 0, z1, 0, Math.PI / 2, 0), 2)
  wall(depth, [[0.7, 2.3, tall, 2.45], [3.8, 1.4, tall, 2.45], [6.1, 2.3, tall, 2.45], [9.4, 1.9, tall, 2.45]], move(-hx, 0, z0, 0, -Math.PI / 2, 0))
  wall(hx * 2, [[0.55, 2.86, dark ? 0.6 : 0.9, 2.5]], move(-hx, 0, z1)); wall(hx * 2, [[0.7, 1.0, y0 + 0.04, 2.55], [2.1, 1.3, tall, 2.45]], move(hx, 0, z0, 0, Math.PI, 0), 0)
  // Inside: floor, a table lamp glow, some furniture; roof with overhang and gutter
  k.box(hx * 2 - 0.1, 0.02, depth, 0, { ...room, color: 0x7b5c3c }, 0, 0.56, (z0 + z1) / 2).box(hx * 2 - 0.1, 0.02, depth, 0, room, 0, y1 - 0.03, (z0 + z1) / 2).box(0.06, y1 - y0, depth * 0.55, 0, room, -0.3, (y0 + y1) / 2, 0.4)
  k.box(1.3, 0.08, 0.8, 0.02, { ...TEAK, ao: 0.6 }, 0.9, 1.25, 3.9).box(0.45, 0.9, 1.8, 0.06, { ...SEAT, color: 0x5a6b73, ao: 0.6 }, -1.4, 0.95, -3.6).ball(0.16, { color: 0xffd9a0, rough: 0.5, glow: 0.7 }, 0.9, 2.2, 3.9).ball(0.14, { color: 0xffd9a0, rough: 0.5, glow: 0.7 }, -1.2, 1.7, -4.8)
  k.box(hx * 2 + 0.55, 0.12, depth + 0.6, 0.02, { color: 0x3c4043, rough: 0.8 }, 0, y1 + 0.06, (z0 + z1) / 2).box(hx * 2 + 0.6, 0.15, depth + 0.65, 0.02, EDGE, 0, y1 + 0.02, (z0 + z1) / 2).box(hx * 2 + 0.3, 0.03, depth + 0.35, 0, { surf: 'roof-flat', rough: 0.95 }, 0, y1 + 0.125, (z0 + z1) / 2)
  k.both((f) => f.rod([hx + 0.06, y1, z1 - 0.12], [hx + 0.06, 0.52, z1 - 0.12], 0.035, { color: 0x8d9296, rough: 0.5, metal: 0.6 }, 8))
  // On the roof: chimney with cap, skylights, a solar panel, planters
  k.post(0.09, 0.09, y1 + 0.1, y1 + 0.95, { color: 0x9ea3a6, rough: 0.35, metal: 0.8 }, 0.9, 2.4, 14).lathe([[0.17, y1 + 0.97], [0.15, y1 + 1.0], [0.001, y1 + 1.1]], TRIM, new THREE.Matrix4().makeTranslation(0.9, 0, 2.4), 14)
  for (const z of [-3.2, 0.4]) { k.box(0.95, 0.14, 0.95, 0.02, EDGE, -0.5, y1 + 0.19, z).box(0.8, 0.05, 0.8, 0.015, { color: 0x1a2226, rough: 0.2 }, -0.5, y1 + 0.27, z) }
  for (const i of range(3)) { const m = move(0.5, y1 + 0.35, 4.1 + i * 0.72, -0.35); k.boxAt(1.6, 0.03, 0.68, 0.005, ALLOY, m).boxAt(1.54, 0.034, 0.62, 0, { color: 0x0d1630, rough: 0.35 }, m) }
  // Deck life: pots, bench, bike-free railing, gangway to the quay on the right, mooring lines, tyres
  for (const [x, z, r, c] of [[2.25, 5.6, 0.17, 0x55783a], [2.25, 4.9, 0.13, 0x7c8f3c], [-2.25, 5.4, 0.16, 0x4d6c36], [-2.2, -5.5, 0.15, 0x61803f], [1.7, 7.2, 0.24, 0x47682f], [-1.6, 7.4, 0.22, 0x6b8a42], [1.9, -7.2, 0.2, 0x4f7038]] as [number, number, number, number][]) pot(k, x, 0.515, z, r, c)
  k.box(1.5, 0.05, 0.4, r0, TEAK, 0, 0.95, 6.75).box(1.5, 0.35, 0.05, r0, TEAK, 0, 1.25, 6.56, -0.12).both((f) => f.box(0.06, 0.45, 0.4, r0, TEAK, 0.66, 0.73, 6.75))
  k.both((f) => { const p = steps(-8, -6.3, 2); for (const z of p) f.rod([2.38, 0.5, z], [2.38, 1.4, z], 0.02, GLOSS, 8); f.rod([2.38, 1.4, -8], [2.38, 1.4, -6.3], 0.02, GLOSS, 8).rod([2.38, 0.95, -8], [2.38, 0.95, -6.3], 0.012, GLOSS, 6).rod([2.38, 1.4, -8], [0, 1.4, -8], 0.02, GLOSS, 8).rod([2.38, 0.95, -8], [0, 0.95, -8], 0.012, GLOSS, 6) })
  const gx = W + QUAY.gap
  if (moored) {
    k.box(gx + 0.75 - 2.2, 0.05, 0.9, r0, TEAK, (gx + 0.75 + 2.2) / 2, 0.93, 0.0, 0, 0, Math.atan2(QUAY.top + 0.03 - 0.62, gx + 0.75 - 2.2))
    if (near) for (const e of [-0.42, 0.42]) k.rod([2.3, 1.45, e], [gx + 0.6, 2.05, e], 0.018, GLOSS, 8).rod([2.3, 0.6, e], [2.3, 1.45, e], 0.018, GLOSS, 8).rod([gx + 0.6, 1.2, e], [gx + 0.6, 2.05, e], 0.018, GLOSS, 8)
  } else if (near) rolled(k, 2.02, 0.515, -7.7, 0.2)
  for (const [z, d] of [[-7.6, -1.3], [7.6, 1.3], [-3.0, 1.4]]) {
    cleat(k, W - 0.12, 0.515, z)
    if (moored) rope(k, [W - 0.12, 0.56, z], [gx + 0.05, QUAY.top, z + d], 0.09, 0.017)
  }
  tyres(k, () => W, 0.2, [-6.4, -2.0, 2.3, 6.6], 0.21, 0.5)
  // Name beside the door, bicycle-free clutter: watering can, buckets, a ladder down to the water, a boat hook
  pictured(k, [[[hx + 0.085, 2.02, -0.35], [hx + 0.085, 2.02, -1.25]], [[hx + 0.085, 2.09, -0.35], [hx + 0.085, 2.09, -1.25]]], NAME())
  pictured(k, [[[-hx + 0.3, 0.16, L / 2 + 0.066], [hx - 0.3, 0.16, L / 2 + 0.066]], [[-hx + 0.3, 0.32, L / 2 + 0.066], [hx - 0.3, 0.32, L / 2 + 0.066]]], NAME())
  if (near) { bucket(k, 2.2, 0.515, 3.6, 0x3d6f4a, 0.13); lifebuoy(k, [-hx - 0.09, 1.7, -0.25], [-1, 0, 0], 0.27); for (const z of [-0.2, 0.2]) k.rod([-W - 0.05, -0.5, 7.2 + z], [-W - 0.05, 1.25, 7.2 + z], 0.018, CHROME, 7); for (const y of steps(-0.3, 0.6, 4)) k.rod([-W - 0.05, y, 7.0], [-W - 0.05, y, 7.4], 0.014, CHROME, 6); cushion(k, 1.4, 0.09, 0.38, cloth(0x6d7f56), move(0, 1.02, 6.75)) }
  k.box(0.05, 0.34, 0.24, 0.01, { color: 0x355c86, rough: 0.5 }, hx + 0.08, 1.5, -0.65).box(0.03, 0.12, 0.2, 0.005, { color: 0xf0efe8, rough: 0.4 }, hx + 0.06, 2.3, -0.65).ball(0.07, { color: 0xffe2b0, rough: 0.4, glow: 0.8 }, hx + 0.12, 2.6, 0.9)
  return k
}
/** Clinker-built rowing boat with thwarts and oars. 0 varnished, 1 painted, 2 forgotten: rainwater and leaves in it. */
export function rowBoat(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5
  const s: Lines = { length: 4.2, beam: bend([[-0.01, 0.01], [0.16, 0.48, 0.12], [0.5, 0.76, 0.3], [1, 0.52]]), sheer: bend([[0, 0.66], [0.5, 0.4, 0.4], [1, 0.52]]), keel: bend([[0, -0.1], [0.3, -0.16, 0.2], [1, -0.1]]), full: bend([[0, 1.2], [0.3, 0.8, 0.2], [1, 0.72]]), rake: [0.35, 0.12] }
  const h = new Hull(s), wood: Look = { surf: 'wood', color: 0x8a5a2e, rough: 0.5 }, inner: Look = { surf: 'wood', color: 0x9a7345, rough: 0.7, ao: 0.75 }
  k.both((f) => {
    h.clinker(f, (i) => (variant === 1 ? (i > 5 ? WHITE : PAINT) : variant === 2 ? enamel(i > 6 ? 0x7f8a72 : 0x3e5a48) : i > 6 ? PAINT : wood), 8, 0.014)
    h.strip(f, inner, undefined, undefined, { inside: true, n: 22, m: 6 })
    f.sweep(h.rail(0.0, 0.006, near ? 30 : 8), RAIL, { ...wood, color: 0x6b421f, turn: true }, { cap: false })
    // Ribs
    if (near) for (const t of steps(0.12, 0.92, 12)) f.sweep(steps(0.12, 1, 7).map((v) => h.point(t, v, 0.055)), [[-0.009, -0.013], [0.009, -0.013], [0.009, 0.013], [-0.009, 0.013]], inner, { up: [0, 0, 1], cap: false })
  })
  h.transom(k, wood); h.transom(k, inner, 0.04)
  k.tube(steps(0, 1, 8).map((t) => { const p = h.point(0, t); return [0, p[1], p[2] - 0.012] as V3 }), 0.036, { ...SPAR, color: 0x6b421f }, 12, 8).box(0.09, 0.03, 0.14, 0.01, { ...SPAR, color: 0x6b421f }, 0, 0.675, -2.08).box(0.035, 0.09, 3.4, 0.01, wood, 0, -0.17, 0.2)
  h.floor(k, { ...inner, ao: 0.7, turn: true }, () => 0.06, 0.16, 0.97, { board: 0.13, gap: 0.03 })
  for (const [t, d] of [[0.26, 0.24], [0.52, 0.26], [0.76, 0.24]]) { const w = h.wide(t, 0.27, 0.045); h.thwart(k, inner, t, 0.284, d); if (near) k.both((f) => f.box(0.03, 0.16, 0.05, 0.006, inner, w - 0.05, 0.33, h.z(t) + d / 2, 0, 0, 0.6)) }
  h.thwart(k, inner, 0.94, 0.284, 0.34); k.box(1.08, 0.035, 0.07, 0.01, { ...wood, color: 0x6b421f }, 0, 0.525, 2.08)
  sternName(k, NAME(variant ? 0xffffff : 0x101010), 0.62, 0.33, 0.39, h.stern(0.33) + 0.004, h.stern(0.39) - h.stern(0.33))
  if (variant === 2) {
    const ts = steps(0.16, 0.97, near ? 12 : 4), y = 0.13
    k.skin([ts.map((t) => [-h.wide(t, y, 0.05), y, h.z(t)] as V3), ts.map((t) => [h.wide(t, y, 0.05), y, h.z(t)] as V3)], { color: 0x14160e, rough: 0.05, enamel: true }, { flip: true })
    if (near) for (const i of range(26)) { const t = 0.2 + ((i * 0.618) % 1) * 0.72, a = i * 2.4, w = h.wide(t, y, 0.1) * Math.sin(i * 4.1), l = 0.03 + (i % 3) * 0.008, p: V3 = [w, y + 0.003, h.z(t)]; k.skin([[p, [p[0] + Math.cos(a) * l, y + 0.006, p[2] + Math.sin(a) * l]], [[p[0] - Math.sin(a) * l * 0.6 + Math.cos(a) * l * 0.5, y + 0.004, p[2] + Math.cos(a) * l * 0.6 + Math.sin(a) * l * 0.5], [p[0] + Math.cos(a) * l * 1.3, y + 0.004, p[2] + Math.sin(a) * l * 1.3]]], { color: [0x8a5a1e, 0xa6791f, 0x5f4a24][i % 3], rough: 0.7 }, { double: true }) }
  }
  // Oars laid across the thwarts, rowlocks, bailer, line
  for (const e of variant === 2 ? [1] : [1, -1]) {
    const a: V3 = [e * 0.2, 0.31, -0.75], b: V3 = [e * 0.36, 0.33, 1.75]
    k.rod(a, b, 0.021, { ...SPAR, color: 0xb98d55 }, 9, 0.019).rod(b, [e * 0.367, 0.332, 1.86], 0.015, { ...SPAR, color: 0xb98d55 }, 8, 0.016, false)
    k.sweep([a, [e * 0.19, 0.31, -1.0], [e * 0.165, 0.31, -1.38]], [[-0.07, -0.006], [0.07, -0.006], [0.075, 0.004], [-0.075, 0.004]], e > 0 ? PAINT : { ...ALONG, color: 0xb98d55 }, { scale: (i) => [0.3, 0.95, 1][i] })
    const p = h.point(0.6, 1); k.box(0.05, 0.03, 0.16, 0.008, wood, e * p[0], p[1] + 0.03, p[2]).add(new THREE.TorusGeometry(0.035, 0.006, 5, 14, Math.PI * 1.25).rotateZ(Math.PI * 0.875), ALLOY, move(e * p[0], p[1] + 0.105, p[2], 0, Math.PI / 2)).rod([e * p[0], p[1] + 0.03, p[2]], [e * p[0], p[1] + 0.07, p[2]], 0.007, ALLOY, 6)
  }
  k.lathe([[0.001, 0.0], [0.09, 0.0], [0.11, 0.16], [0.105, 0.16], [0.086, 0.01], [0.001, 0.01]], { color: 0x2d5d86, rough: 0.5 }, move(0.18, 0.03, 0.95), 14)
  rolled(k, 0, 0.284, h.z(0.26), 0.1)
  if (moored) {
    k.add(new THREE.TorusGeometry(0.032, 0.006, 5, 14), ALLOY, move(0, 0.5, -2.12))
    rope(k, [0, 0.49, -2.13], [0.75 + QUAY.gap, QUAY.top, -2.7], 0.1, 0.008)
  }
  return k
}

/** Venetian gondola: black, lopsided, with iron prow, red seats and one oar. Variant 1 waits under its blue cover. */
export function gondola(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5, BLACK: Look = enamel(0x070708), GOLD: Look = { color: 0xc99a3c, rough: 0.22, metal: 1 }, VELVET: Look = { color: 0x7d0f18, rough: 0.9, fx: 'cloth' }
  const s: Lines = { length: 10.8, beam: bend([[-0.01, 0.02], [0.16, 0.36, 0.14], [0.5, 0.7, 0.3], [0.82, 0.42, 0.14], [1.01, 0.03]]), sheer: bend([[0, 1.42], [0.09, 0.92, 0.08], [0.25, 0.56, 0.14], [0.6, 0.5, 0.2], [0.85, 0.72, 0.12], [1, 1.32]]), keel: bend([[0, 0.62], [0.1, 0.22, 0.08], [0.24, -0.1, 0.12], [0.55, -0.2, 0.2], [0.82, -0.04, 0.12], [1, 0.72]]), full: bend([[0, 1], [0.3, 0.42, 0.25], [0.7, 0.42, 0.25], [1, 1]]), rake: [0.25, 0.2] }
  const h = new Hull(s), top = (a: number, b: number, look: Look, drop = 0) => { const ts = steps(a, b, near ? 14 : 4); k.skin([ts.map((t) => { const p = h.point(t, 1); return [-p[0] + 0.01, p[1] - drop, p[2]] as V3 }), ts.map((t) => [0, s.sheer(t) + 0.05 * Math.min(1, s.beam(t) * 2) - drop, h.z(t)] as V3), ts.map((t) => { const p = h.point(t, 1); return [p[0] - 0.01, p[1] - drop, p[2]] as V3 })], look, { flip: true }) }
  k.both((f) => {
    h.strip(f, BLACK, undefined, undefined, { n: 48, m: 6 }); h.strip(f, { ...BLACK, ao: 0.6 }, () => 0.0, undefined, { inside: true, n: 26, m: 3, t0: 0.24, t1: 0.8 })
    f.sweep(h.rail(0.004, 0.012, near ? 44 : 12), [[-0.028, -0.016], [0.024, -0.016], [0.03, 0], [0.024, 0.016], [-0.028, 0.016]], BLACK, { cap: false })
    if (near) f.sweep(h.rail(0.026, -0.03, 44, 0.04, 0.96), [[-0.006, -0.005], [0.006, 0], [-0.006, 0.005]], GOLD, { cap: false })
  })
  top(0.0, 0.25, BLACK); top(0.79, 1.0, BLACK)
  h.floor(k, { surf: 'wood', color: 0x3b2417, rough: 0.6, ao: 0.7, turn: true }, () => 0.06, 0.26, 0.78, { board: 0.14 })
  h.bulkhead(k, BLACK, 0.25, 0.04); h.bulkhead(k, BLACK, 0.79, 0.04)
  // Carved ornament on the fore deck, brass sea horses beside the seats
  if (near) for (const i of range(7)) k.both((f) => f.ball(0.034 - i * 0.002, GOLD, 0.11 - i * 0.008, s.sheer(0.22 - i * 0.022) + 0.055, h.z(0.22 - i * 0.022), 1, 0.35, 1.6, 8))
  // Iron prow: comb with six teeth, one backwards, and the broad blade on top
  const iron = new THREE.Shape(), Z = -5.42
  ;[[-0.02, 0.5], [0.07, 0.6], [0.09, 0.95], [0.1, 1.32], [0.2, 1.4], [0.24, 1.56], [0.16, 1.7], [0.02, 1.72], [-0.1, 1.62], [-0.13, 1.47], [-0.02, 1.36], [0.0, 1.3], ...range(6).flatMap((i) => [[-0.17, 1.27 - i * 0.105], [-0.17, 1.215 - i * 0.105], [-0.005, 1.215 - i * 0.105], [-0.005, 1.165 - i * 0.105]])].forEach(([a, b], i) => (i ? iron.lineTo(a, b) : iron.moveTo(a, b)))
  const blade = new THREE.ExtrudeGeometry(iron, { depth: 0.014, bevelEnabled: near, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }).rotateY(-Math.PI / 2).translate(0.007, 0, Z), bp = blade.attributes.position
  // Lean the comb back with the stem
  for (let i = 0; i < bp.count; i++) bp.setZ(i, bp.getZ(i) + 0.25 * (1 - Math.min(1, Math.max(0, (bp.getY(i) - 0.62) / 0.8))) ** 1.6)
  blade.computeVertexNormals()
  k.add(blade, { color: 0xc9ced2, rough: 0.18, metal: 1 })
  // Seats: throne, two stools, side chairs; carpet
  k.box(0.6, 0.012, 2.3, 0.003, { color: 0x6d1118, rough: 0.95, fx: 'cloth' }, 0, 0.085, 0.6)
  k.box(h.wide(0.65, 0.1) * 2, 0.24, 0.46, 0.04, BLACK, 0, 0.18, 1.5).box(h.wide(0.65, 0.3) * 2, 0.12, 0.5, 0.05, VELVET, 0, 0.35, 1.5)
  const back = steps(0, 1, near ? 8 : 3).map((t) => steps(-1, 1, near ? 10 : 4).map((u) => [u * 0.54, 0.38 + t * (0.5 - 0.22 * u * u), 1.72 + t * 0.16 - u * u * 0.1] as V3))
  k.skin(back, VELVET, { flip: false }).skin(back.map((r) => r.map(([x, y, z]) => [x * 1.02, y, z + 0.05] as V3)), BLACK, { flip: true }).tube(back[back.length - 1].map(([x, y, z]) => [x * 1.01, y + 0.01, z + 0.025] as V3), 0.028, GOLD, 20, 7)
  k.both((f) => { f.box(0.3, 0.2, 0.34, 0.03, BLACK, 0.34, 0.16, 0.35).box(0.31, 0.1, 0.35, 0.045, VELVET, 0.34, 0.3, 0.35); f.tube([[0.5, 0.45, 1.3], [0.55, 0.62, 1.42], [0.5, 0.66, 1.55]], 0.016, GOLD, 8, 6); if (near) f.lathe([[0.001, 0], [0.05, 0.0], [0.03, 0.04], [0.045, 0.1], [0.02, 0.17], [0.03, 0.22], [0.001, 0.26]], GOLD, move(0.62, 0.52, 0.9), 12) })
  // Oar crutch and oar on the right
  const p = h.point(0.735, 1)
  k.tube([[p[0] - 0.03, 0.55, p[2]], [p[0] + 0.02, 0.8, p[2] + 0.04], [p[0] - 0.02, 0.95, p[2] - 0.05], [p[0] + 0.05, 1.08, p[2] - 0.02], [p[0] + 0.02, 1.16, p[2] - 0.1]], 0.04, { ...SPAR, color: 0x5a2f16 }, 18, 8)
  k.rod([0.1, 0.86, 4.4], [0.32, 0.6, -0.9], 0.025, { ...SPAR, color: 0xb78c55 }, 9, 0.022).sweep([[0.32, 0.6, -0.9], [0.345, 0.572, -1.4], [0.37, 0.55, -1.95]], [[-0.08, -0.006], [0.08, -0.006], [0.08, 0.006], [-0.08, 0.006]], { surf: 'wood', color: 0xb78c55, rough: 0.5 }, { scale: (i) => [0.35, 0.8, 1][i] })
  k.box(0.7, 0.02, 0.9, 0.004, { color: 0x4a0d12, rough: 0.95, fx: 'cloth' }, 0, 0.7, 3.5, -0.13)
  if (variant & 1) sheet(k, h, cloth(0x1b4b8c), 0.2, 0.84, 0.5, 4, 0.05)
  // It floats heeled to the right, as they are built to
  if (!moored && near) rolled(k, 0, (x, z) => { const t = z / s.length + 0.5; return s.sheer(t) + 0.1 * (s.beam(t) - Math.abs(x)) }, h.z(0.15), 0.12)
  const g = new Form(q).include(k, new THREE.Matrix4().makeRotationZ(-0.035))
  if (moored) rope(g, [0.06, 1.0, -4.6], [0.7 + QUAY.gap, QUAY.top, -5.2], 0.12, 0.009)
  return g
}

/** Thai long-tail boat with canopy and a car engine on a pivot. */
export function longtail(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5, wood: Look = { surf: 'wood', color: 0x8c4f22, rough: 0.45 }, inner: Look = { surf: 'wood', color: 0x9f7748, rough: 0.7, ao: 0.75 }, cols = [[0x1f6f8f, 0xe8b321, 0xc9302c], [0x2c7a45, 0xf0efe6, 0xd9691e]][variant & 1]
  const s: Lines = { length: 11.2, beam: bend([[-0.01, 0.02], [0.14, 0.42, 0.1], [0.42, 0.84, 0.25], [1, 0.62]]), sheer: bend([[0, 1.62], [0.1, 0.98, 0.09], [0.28, 0.6, 0.16], [0.7, 0.5, 0.3], [1, 0.58]]), keel: bend([[0, 0.75], [0.12, 0.12, 0.1], [0.3, -0.16, 0.15], [1, -0.14]]), full: bend([[0, 1.1], [0.35, 0.55, 0.25], [1, 0.42]]), rake: [0.4, 0.15] }
  const h = new Hull(s), below = (d: number) => (t: number) => Math.max(s.keel(t) + 0.02, s.sheer(t) - d)
  k.both((f) => {
    h.strip(f, wood, undefined, below(0.3), { n: 44, m: 5 }); h.strip(f, enamel(cols[0]), below(0.3), below(0.19), { n: 44, m: 1 }); h.strip(f, enamel(cols[1]), below(0.19), below(0.12), { n: 44, m: 1 }); h.strip(f, enamel(cols[2]), below(0.12), undefined, { n: 44, m: 1 })
    h.strip(f, inner, () => -0.1, undefined, { inside: true, n: 26, m: 4, t0: 0.1 })
    f.sweep(h.rail(0.0, 0.008, near ? 40 : 11), RAIL, { ...wood, turn: true }, { cap: false })
    if (near) for (const t of steps(0.2, 0.95, 14)) f.sweep(steps(0.3, 1, 5).map((v) => h.point(t, v, 0.055)), [[-0.012, -0.018], [0.012, -0.018], [0.012, 0.018], [-0.012, 0.018]], inner, { up: [0, 0, 1], cap: false })
  })
  joints(k, h, 5, { v0: 0.35, v1: 0.75 }); h.transom(k, wood); h.transom(k, inner, 0.05); sternName(k, NAME(), 0.9, 0.36, 0.45, h.stern(0.36) + 0.005, h.stern(0.45) - h.stern(0.36))
  lettered(k, h, NAME(), 0.19, 0.36, (t) => s.sheer(t) - 0.295, (t) => s.sheer(t) - 0.195)
  h.floor(k, { ...inner, ao: 0.65, turn: true }, () => 0.06, 0.22, 0.98, { board: 0.15 })
  // Prow post with garlands and ribbons
  k.sweep([[0, 1.18, -5.42], [0, 1.6, -5.66], [0, 2.15, -5.98]], [[-0.035, -0.07], [0.035, -0.07], [0.035, 0.07], [-0.035, 0.07]], wood, { up: [0, 0.4, 1], scale: (i) => [1, 0.9, 0.7][i] })
  const RIB = [0xe23a57, 0xf2c21a, 0x39a35c, 0x2f6fc4, 0xf2f0ea, 0xe4742c]
  RIB.forEach((c, i) => { const y = 1.5 + i * 0.045, z = -5.6 - i * 0.026; k.add(new THREE.TorusGeometry(0.078, 0.02, near ? 6 : 4, near ? 16 : 8).rotateX(0.95), { color: c, rough: 0.8, fx: 'cloth' }, move(0, y, z)); const a = i * 1.05; k.skin(steps(0, 1, near ? 7 : 2).map((t) => [0, 0.05].map((w) => [Math.sin(a) * (0.08 + t * 0.09) + w * Math.cos(a) + 0.02 * Math.sin(t * 9 + i), y - t * (0.55 + (i % 3) * 0.12), z + Math.cos(a) * (0.08 + t * 0.06) - w * Math.sin(a)] as V3)), { color: c, rough: 0.8, fx: 'cloth' }, { double: true }) })
  // Benches, canopy on posts with scalloped edge
  for (const t of near ? steps(0.32, 0.7, 6) : [0.36, 0.52, 0.68]) { const w = h.wide(t, 0.36, 0.05); k.box(w * 2, 0.035, 0.3, 0.008, inner, 0, 0.36, h.z(t)); if (near) cushion(k, w * 1.7, 0.05, 0.27, cloth(cols[2]), move(0, 0.4, h.z(t))) }
  const zc0 = h.z(0.28), zc1 = h.z(0.76), arch = (z: number, d = 0) => steps(-1, 1, near ? 12 : 4).map((u) => [u * 0.92, 2.02 - 0.2 * u * u + d, z] as V3)
  k.skin(steps(zc0, zc1, near ? 8 : 1).map((z, i) => arch(z, i % 2 && near ? -0.015 : 0)), { color: cols[0], rough: 0.8, fx: 'cloth' }).skin(steps(zc0, zc1, near ? 8 : 1).map((z, i) => arch(z, (i % 2 && near ? -0.015 : 0) - 0.012)), { color: 0xd8d3c2, rough: 0.9, ao: 0.6 }, { flip: true })
  k.both((f) => {
    for (const z of steps(zc0 + 0.08, zc1 - 0.08, 4)) { const t = z / s.length + 0.5; f.rod([h.point(t, 1)[0] - 0.05, s.sheer(t), z], [0.88, 1.84, z], 0.018, SPAR, 7) }
    f.skin(steps(zc0, zc1, near ? 44 : 4).map((z, i) => [[0.92, 1.82, z], [0.935, 1.7 - (near ? 0.045 * Math.abs(Math.sin(i * 0.55)) : 0), z]] as V3[]), { color: cols[1], rough: 0.85, fx: 'cloth' }, { double: true }).rod([0.9, 1.83, zc0], [0.9, 1.83, zc1], 0.015, SPAR, 6)
  })
  if (near) k.box(0.5, 0.2, 0.5, 0.05, { color: 0xd8571f, rough: 0.8, fx: 'cloth' }, 0.2, 0.17, h.z(0.24)).add(new THREE.TorusGeometry(0.26, 0.065, 8, 24), { color: 0xe05a1d, rough: 0.6 }, move(0, 0.72, zc1 - 0.05))
  // Engine on its pivot with the long shaft trailing behind
  const e = new Form(q), iron: Look = { color: 0x6d6f6e, rough: 0.5, metal: 0.6 }
  e.box(0.34, 0.3, 0.62, 0.03, iron, 0, 0.2, 0).box(0.2, 0.12, 0.56, 0.025, enamel(cols[2]), 0, 0.41, 0).box(0.3, 0.05, 0.52, 0.01, iron, 0, 0.03, 0).post(0.09, 0.09, 0.46, 0.58, GLOSS, 0, -0.12, 16).box(0.36, 0.4, 0.07, 0.015, { color: 0x222325, rough: 0.5, fx: 'mesh' }, 0, 0.22, -0.44)
  if (near) { for (const i of range(4)) e.tube([[0.16, 0.3, -0.21 + i * 0.14], [0.25, 0.3, -0.2 + i * 0.13], [0.27, 0.22, -0.1 + i * 0.06]], 0.021, { color: 0x8a6a4c, rough: 0.5, metal: 0.7 }, 8, 7); for (const i of range(6)) e.box(0.42, 0.012, 0.03, 0.003, iron, 0, 0.12 + i * 0.03, -0.36 + (i % 2) * 0.01); e.add(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18).rotateX(Math.PI / 2), GLOSS, move(0, 0.12, -0.36)).add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16).rotateX(Math.PI / 2), GLOSS, move(0.1, 0.33, -0.36)).tube([[0.1, 0.3, 0.2], [0.3, 0.45, 0.3], [0.2, 0.2, 0.42]], 0.014, GLOSS, 12, 6) }
  e.tube([[0.27, 0.22, -0.02], [0.3, 0.28, 0.2], [0.32, 0.5, 0.42]], 0.03, { color: 0x8a6a4c, rough: 0.5, metal: 0.7 }, 10, 9).tube([[0, 0.3, -0.45], [0, 0.42, -0.75], [0, 0.46, -1.35]], 0.018, iron, 10, 7).rod([0, 0.46, -1.2], [0, 0.465, -1.42], 0.024, { color: 0x101011, rough: 0.85 }, 9, 0.024, false)
  k.include(e, move(0, 0.98, 5.15, 0.1)).rod([0, 0.45, 5.2], [0, 1.0, 5.2], 0.045, iron, 10)
  k.rod([0, 1.12, 5.5], [0, 0.12, 8.6], 0.034, iron, 9, 0.026).rod([0, 1.02, 5.7], [0, 0.2, 8.25], 0.012, iron, 6)
  for (const i of range(2)) k.box(0.1, 0.18, 0.014, 0.005, ALLOY, Math.sin(i * 3.14) * 0.05, 0.1 + Math.cos(i * 3.14) * 0.1, 8.62, 0.3, 0.5, i * 3.14)
  if (moored) rope(k, [0, 0.75, -4.7], [0.84 + QUAY.gap, QUAY.top, -5.6], 0.15)
  rolled(k, 0, 0.06, h.z(0.25), 0.13)
  return k
}

/** Small polyester dinghy with an outboard. Variant 1 is an inflatable, 2 is covered up. */
export function dinghy(q: number, variant = 0, moored = true): Form {
  const k = new Form(q), near = q >= 0.5
  if (variant % 3 === 1) {
    // Two tubes that meet in the bow, on a hard floor
    const R = 0.21, TUBE: Look = { color: 0xb9bdc0, rough: 0.55 }, path: V3[] = [[0.62, 0.26, 1.6], [0.64, 0.25, 0.6], [0.63, 0.26, -0.5], [0.5, 0.33, -1.15], [0.22, 0.42, -1.55], [0, 0.44, -1.64]], all: V3[] = [...path, ...path.slice(0, -1).reverse().map(([x, y, z]) => [-x, y, z] as V3)]
    k.tube(all, R, TUBE, near ? 70 : 16, near ? 16 : 8).tube(all.map(([x, y, z]) => [x * 1.32 + Math.sign(x) * 0.012, y - 0.02, z - (Math.abs(x) < 0.3 ? R : 0)] as V3), 0.017, { color: 0x2a3b57, rough: 0.7 }, near ? 70 : 14, 6)
    k.both((f) => {
      f.lathe([[R, 0], [R * 0.96, 0.05], [R * 0.62, 0.18], [0.001, 0.24]], { color: 0x2a3b57, rough: 0.6 }, move(0.62, 0.26, 1.6, Math.PI / 2), 18)
      if (!near) return
      // Grab lines run between successive pads, including the last one at the stern.
      const pads = [-0.6, 0.1, 0.8, 1.5]
      pads.forEach((z, i) => {
        f.box(0.06, 0.03, 0.12, 0.01, TRIM, 0.78, 0.4, z, 0, 0, -0.8)
        if (i) f.tube([[0.79, 0.41, pads[i - 1] + 0.05], [0.87, 0.4, z - 0.35], [0.79, 0.41, z - 0.05]], 0.008, ROPE, 8, 5)
      })
    })
    k.box(0.95, 0.03, 2.6, 0.01, { color: 0x4d5357, rough: 0.8, ao: 0.7 }, 0, 0.1, 0.25).box(0.98, 0.42, 0.05, 0.015, { surf: 'wood', color: 0x7a5a36, rough: 0.6 }, 0, 0.28, 1.42).box(1.08, 0.035, 0.26, 0.01, { surf: 'wood', color: 0x9a7345, rough: 0.6 }, 0, 0.44, 0.35)
    k.lathe([[0.001, -0.2], [0.13, -0.18], [0.14, 0.12], [0.1, 0.16], [0.001, 0.17]], { color: 0xb3201d, rough: 0.5 }, move(-0.25, 0.32, 1.1), 14)
    outboard(k, 0, 0.32, 1.56, 0.82)
    if (moored) rope(k, [0, 0.62, -1.55], [0.85 + QUAY.gap, QUAY.top, -2.3], 0.08, 0.008)
    else if (near) rolled(k, 0, 0.115, -0.8)
    return k
  }
  const s: Lines = { length: 3.7, beam: bend([[-0.01, 0.06], [0.1, 0.46, 0.08], [0.4, 0.76, 0.25], [1, 0.72]]), sheer: bend([[0, 0.62], [0.4, 0.48, 0.3], [1, 0.46]]), keel: bend([[0, -0.08], [0.3, -0.2, 0.2], [1, -0.16]]), full: bend([[0, 0.9], [0.35, 0.5, 0.2], [1, 0.36]]), rake: [0.45, 0.06] }
  const h = new Hull(s), cream: Look = { color: 0xdcd7c8, rough: 0.5, ao: 0.8 }
  k.both((f) => {
    h.strip(f, PAINT, undefined, (t) => s.sheer(t) - 0.12, { n: 30, m: 6 }); h.strip(f, WHITE, (t) => s.sheer(t) - 0.12, undefined, { n: 30, m: 1, lift: 0.003 }); h.strip(f, cream, () => 0.02, undefined, { inside: true, n: 22, m: 6, t0: 0.025 })
    f.sweep(h.rail(0.006, 0.0, near ? 30 : 8), [[-0.05, -0.02], [0.022, -0.024], [0.034, 0], [0.022, 0.02], [-0.05, 0.012]], { color: 0x202224, rough: 0.7 }, { cap: false })
  })
  h.transom(k, PAINT); h.transom(k, cream, 0.05); k.box(1.42, 0.07, 0.08, 0.02, { color: 0x202224, rough: 0.7 }, 0, 0.465, 1.83)
  const nose = steps(0.0, 0.1, near ? 5 : 2)
  k.skin([nose.map((t) => { const p = h.point(t, 1); return [-p[0], p[1] + 0.004, p[2]] as V3 }), nose.map((t) => { const p = h.point(t, 1); return [0, p[1] + 0.02, p[2]] as V3 }), nose.map((t) => { const p = h.point(t, 1); return [p[0], p[1] + 0.004, p[2]] as V3 })], WHITE, { flip: true })
  if (variant % 3 === 2) sheet(k, h, { color: 0x3d5a45, rough: 0.8, fx: 'cloth' }, 0.004, 0.955, 0.2, 3, 0.05)
  else {
    h.floor(k, cream, () => 0.05, 0.2, 0.97, { board: 5, gap: 0 })
    for (const [t, d, y] of [[0.17, 0.42, 0.34], [0.5, 0.3, 0.26], [0.88, 0.36, 0.26]]) { const w = h.wide(t, y, 0.05); h.thwart(k, cream, t, y + 0.02, d, 0.04); h.bulkhead(k, cream, t + (t < 0.4 ? d : -d) * 0.47 / s.length, 0.03, y - 0.01); if (t > 0.4) k.box(w * 1.8, 0.05, d - 0.03, 0.02, { ...SEAT, color: 0x2c4a66 }, 0, y + 0.042, h.z(t)) }
    k.box(0.32, 0.2, 0.22, 0.03, { color: 0xb3201d, rough: 0.5 }, -0.35, 0.11, 1.0).rod([-0.35, 0.21, 1.0], [-0.35, 0.25, 1.0], 0.025, TRIM, 8, 0.025, false)
    k.rod([0.27, 0.35, -0.8], [0.5, 0.35, 1.1], 0.016, ALLOY, 8).box(0.13, 0.012, 0.42, 0.005, { color: 0x2a5fa0, rough: 0.5 }, 0.25, 0.35, -0.95, 0, -0.12)
    if (near) rolled(k, -0.08, 0.36, h.z(0.17), 0.14)
  }
  lettered(k, h, NUMBER(0x101010), 0.12, 0.34, (t) => s.sheer(t) - 0.108, (t) => s.sheer(t) - 0.012, 0.007)
  outboard(k, 0, 0.4, 1.98, 0.9, variant % 3 === 2 ? enamel(0xdfe1df) : undefined)
  spread(k, 0.2, h, [0.1, 1.1], 0.72)
  cleat(k, 0, s.sheer(0.5 - 1.62 / s.length) + 0.02, -1.62)
  if (moored) rope(k, [0, 0.65, -1.62], [0.78 + QUAY.gap, QUAY.top, -2.4], 0.1, 0.009)
  return k
}

/** Coarse boat: hull, deck and whatever stands on it. */
export function boatFar(id: string, variant = 0): Form {
  const k = new Form(0.25), b = (w: number, h: number, d: number, l: Look, x: number, y: number, z: number, rx = 0) => k.add(new THREE.BoxGeometry(w, h, d), l, move(x, y, z, rx))
  const hull = (rows: [number, number, number][], look: Look, deck: Look, deckY: number, foot = 0.82) => {
    // z, half width, height of the gunwale
    k.both((f) => { f.skin([rows.map(([z, w]) => [w * foot, -0.15, z * 0.97] as V3), rows.map(([z, w, y]) => [w, y, z] as V3)], look, { double: true }) })
    k.skin([rows.map(([z, w, y]) => [-w * 0.99, Math.max(deckY, y - 0.25), z] as V3), rows.map(([z, w, y]) => [w * 0.99, Math.max(deckY, y - 0.25), z] as V3)], deck, { flip: true })
    const [z, w, y] = rows[rows.length - 1]; k.skin([[[-w * foot, -0.15, z], [w * foot, -0.15, z]], [[-w, y, z], [w, y, z]]], look, { flip: true })
  }
  switch (id) {
    case 'boat-sloop':
      hull([[-3.3, 0.02, 0.98], [-2.6, 0.66, 0.9], [-1, 1.05, 0.77], [1, 1.1, 0.72], [3.3, 0.95, 0.76]], variant % 3 === 2 ? MAHOGANY : PAINT, variant % 3 === 1 ? { color: 0x2c4a63, rough: 0.8 } : TEAK, variant % 3 === 1 ? 0.86 : 0.3)
      if (variant % 3 !== 1) { k.both((f) => f.add(new THREE.BoxGeometry(0.45, 0.4, 4.2), SEAT, move(0.78, 0.36, 0.7))); b(0.7, 0.45, 0.9, WELL, 0, 0.35, 1.35); b(0.34, 0.8, 0.3, PAINT, 0.38, 0.52, 0.45) }
      break
    case 'boat-canal':
      hull([[-9.5, 0.1, 0.98], [-8.4, 1.3, 0.92], [-6, 2.02, 0.74], [8, 2.08, 0.74], [9.5, 1.72, 0.74]], [enamel(0x1d3f7a), enamel(0x9b1c1f), enamel(0x1f5b43)][variant % 3], { color: 0x9da3a6, rough: 0.7 }, 0.72, 0.94)
      k.both((f) => f.skin([[[0.02, 0, -9.42], [1.24, 0, -8.32], [1.95, 0, -5.96], [2.02, 0, 8], [1.66, 0, 9.4]], [[0.09, 0.42, -9.5], [1.29, 0.42, -8.38], [2.02, 0.42, -6], [2.07, 0.42, 8], [1.71, 0.42, 9.48]]], WHITE))
      k.both((f) => f.skin([[[1.98, 0.74, -6], [1.98, 0.74, 7.7]], [[1.72, 1.42, -5.6], [1.72, 1.42, 7.7]]], { color: 0x10181a, rough: 0.05 }).skin([[[1.72, 1.42, -5.6], [1.72, 1.42, 7.7]], [[0, 1.74, -5.4], [0, 1.74, 7.7]]], { color: 0x9fb0b4, rough: 0.12 }))
      b(3.6, 0.7, 0.1, WHITE, 0, 1.08, 7.65); k.skin([[[-1.95, 0.74, -6.3], [1.95, 0.74, -6.3]], [[-1.7, 1.45, -5.6], [1.7, 1.45, -5.6]]], { color: 0x10181a, rough: 0.05 })
      break
    case 'boat-house': {
      const dark = variant & 1, wall: Look = { color: dark ? 0x2b3033 : [0x4f6a5a, 0x8d9a94][variant >> 1 & 1], rough: 0.6 }
      b(5.1, 0.9, 16.6, { surf: 'concrete', color: 0x77756f, rough: 0.9 }, 0, 0.05, 0); b(4.05, 2.45, 12.3, wall, 0, 1.72, 0.2); b(4.5, 0.2, 12.8, { color: 0xe9e6db, rough: 0.5 }, 0, 2.98, 0.2); b(4.3, 0.02, 12.6, { surf: 'roof-flat', rough: 0.95 }, 0, 3.09, 0.2); b(5, 0.02, 16.5, { surf: 'wood', color: 0x97826a, rough: 0.85 }, 0, 0.51, 0); b(0.98, 2.1, 0.04, enamel(0x9b2a1f), 0.78, 1.55, -5.97); b(0.18, 0.9, 0.18, ALLOY, 0.9, 3.5, 2.4)
      k.both((f) => { for (const [z, w] of [[4.5, 1.8], [1.9, 2.2], [-2.3, 2.2], [-4.6, 1.3]]) f.add(new THREE.BoxGeometry(0.02, 1.5, w + 0.12), { color: 0xe9e6db, rough: 0.5 }, move(2.04, 1.8, z)).add(new THREE.PlaneGeometry(w, 1.35).rotateY(Math.PI / 2), { color: 0x4a4238, rough: 0.12, glow: 0.12 }, move(2.056, 1.8, z)) })
      b(2.8, 1.5, 0.05, { color: 0x151d20, rough: 0.06 }, 0, 1.75, 6.4); for (const [x, z] of [[1.7, 7.2], [-1.6, 7.4], [1.9, -7.2]]) k.ball(0.35, { color: 0x4c6b34, rough: 0.9 }, x, 1.05, z, 1, 1, 1, 6)
      break
    }
    case 'boat-row': hull([[-2.1, 0.01, 0.66], [-1.4, 0.46, 0.5], [0, 0.74, 0.4], [2.1, 0.52, 0.52]], variant & 1 ? PAINT : { surf: 'wood', color: 0x8a5a2e, rough: 0.5 }, { surf: 'wood', color: 0x9a7345, rough: 0.7 }, 0.12); for (const z of [-1, 0.1, 1.1]) b(1.2, 0.04, 0.25, { surf: 'wood', color: 0x9a7345, rough: 0.7 }, 0, 0.3, z); break
    case 'boat-gondola':
      hull([[-5.4, 0.02, 1.42], [-4.4, 0.24, 0.94], [-2.7, 0.52, 0.57], [0.5, 0.7, 0.5], [3.4, 0.45, 0.7], [5.4, 0.03, 1.32]], enamel(0x070708), enamel(0x070708), 0.1, 0.6)
      b(1, 0.3, 0.5, { color: 0x7d0f18, rough: 0.9 }, 0, 0.3, 1.5); b(1.05, 0.5, 0.08, { color: 0x7d0f18, rough: 0.9 }, 0, 0.62, 1.8); b(0.02, 1.2, 0.14, { color: 0xc9ced2, rough: 0.18, metal: 1 }, 0, 1.12, -5.42); b(0.02, 0.3, 0.32, { color: 0xc9ced2, rough: 0.18, metal: 1 }, 0, 1.56, -5.38); b(0.05, 0.05, 6.2, TEAK, 0.25, 0.7, 1.3, 0.05)
      break
    case 'boat-longtail': {
      const c = variant & 1 ? 0x2c7a45 : 0x1f6f8f
      hull([[-5.6, 0.03, 1.62], [-4.5, 0.36, 1.0], [-2.5, 0.68, 0.62], [1, 0.84, 0.5], [5.6, 0.62, 0.58]], { surf: 'wood', color: 0x8c4f22, rough: 0.45 }, { surf: 'wood', color: 0x9f7748, rough: 0.7 }, 0.1)
      k.skin([-1, -0.5, 0, 0.5, 1].map((u) => [[u * 0.92, 2.02 - 0.2 * u * u, -2.5], [u * 0.92, 2.02 - 0.2 * u * u, 2.9]] as V3[]), { color: c, rough: 0.8 }, { double: true, flip: true }); k.both((f) => { for (const z of [-2.4, 0.2, 2.8]) f.rod([0.78, 0.5, z], [0.88, 1.84, z], 0.02, TEAK, 3) })
      b(0.07, 1.2, 0.12, TEAK, 0, 1.62, -5.7, -0.5); b(0.2, 0.5, 0.2, { color: 0xe23a57, rough: 0.8 }, 0, 1.45, -5.65); b(0.34, 0.45, 0.65, { color: 0x6d6f6e, rough: 0.5, metal: 0.6 }, 0, 1.24, 5.15); k.rod([0, 1.12, 5.5], [0, 0.12, 8.6], 0.034, TRIM, 3)
      break
    }
    default:
      if (variant % 3 === 1) hull([[-1.85, 0.12, 0.62], [-1.2, 0.68, 0.52], [1.6, 0.84, 0.46]], { color: 0xb9bdc0, rough: 0.55 }, { color: 0x4d5357, rough: 0.8 }, 0.12)
      else hull([[-1.85, 0.08, 0.62], [-1.3, 0.5, 0.56], [0, 0.76, 0.48], [1.85, 0.72, 0.46]], PAINT, variant % 3 === 2 ? { color: 0x3d5a45, rough: 0.8 } : { color: 0xdcd7c8, rough: 0.5 }, variant % 3 === 2 ? 0.56 : 0.15)
      b(0.24, 0.3, 0.36, enamel(0x20242a), 0, 0.72, 1.95); b(0.08, 0.6, 0.14, TRIM, 0, 0.3, 1.98)
  }
  return k
}
