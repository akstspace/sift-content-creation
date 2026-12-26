import * as THREE from 'three'
import type { Form, Look, V3 } from './form'
import { lerp, range, steps, type Fn } from './curves'

/** Lines of a boat hull. t runs from the bow (0) to the stern (1), v from the keel (0) to the gunwale (1). y = 0 is the water. */
export interface Lines {
  length: number
  /** Half width at the gunwale, height of the gunwale and depth of the keel along the boat */
  beam: Fn; sheer: Fn; keel: Fn
  /** Fullness of the section: 0.4 boxy, 1 round, 1.6 hollow */ full: Fn
  /** How far the foot of the stem and of the stern stand back from the ends */ rake: [number, number]
}
export class Hull {
  constructor(readonly s: Lines) {}
  z(t: number) { return (t - 0.5) * this.s.length }
  /** v that belongs to a height */
  at(t: number, y: number) { const k = this.s.keel(t), u = Math.min(1, Math.max(0, (y - k) / (this.s.sheer(t) - k))); return (Math.acos((1 - u) ** (1 / 1.35)) * 2) / Math.PI }
  /** Point on the outside, or `inset` metres inside it. */
  point(t: number, v: number, inset = 0): V3 {
    const { beam, sheer, keel, full, rake } = this.s, f = (v * Math.PI) / 2, u = 1 - Math.max(0, Math.cos(f)) ** 1.35, k = keel(t), b = beam(t)
    const x = b * Math.sin(f) ** full(t), y = lerp(k, sheer(t), u)
    const z = this.z(t) + rake[0] * (1 - u) ** 1.6 * (1 - t) ** 6 - rake[1] * (1 - u) * t ** 8
    return [Math.max(0, x - inset), Math.max(y, inset ? k + inset : -9), z + (inset ? inset * (t < 0.02 ? 1.5 : t > 0.98 ? -1 : 0) : 0)]
  }
  /** How far aft the stern is at a height */
  stern(y: number) { return this.point(1, this.at(1, y))[2] }
  /** Half width inside the planking at a height, 0 where the hull is already closed */
  wide(t: number, y: number, inset = 0.05) { return y <= this.s.keel(t) ? 0 : this.point(t, this.at(t, y), inset)[0] }

  /** Skin of the right side between two heights (undefined = keel or gunwale), a touch outside the hull by `lift`. */
  strip(k: Form, look: Look, y0: Fn | undefined, y1: Fn | undefined, { n = 36, m = 5, lift = 0, inside = false, t0 = 0, t1 = 1 } = {}) {
    const near = k.q >= 0.5, N = near ? n : k.q < 0.3 ? 7 : Math.max(9, Math.round(n * 0.36)), M = near ? m : Math.max(1, Math.round(m * 0.4))
    const rows = steps(t0, t1, N).map((t) => steps(y0 ? this.at(t, y0(t)) : 0, y1 ? this.at(t, y1(t)) : 1, M).map((v) => { const p = this.point(t, v, inside ? 0.05 : 0); return [p[0] + lift, p[1], p[2]] as V3 }))
    // The planks of both sides meet in a rounded stem
    if (t0 < 0.05) rows.unshift(rows[0].map(([x, y, z]) => [0, y, z - (inside ? 0 : x * 0.45)] as V3))
    k.skin(rows, look, { flip: !inside })
  }
  /** Overlapping planks: each one stands out over the next lower one. */
  clinker(k: Form, look: (i: number) => Look, planks: number, step = 0.012, n = 30) {
    const N = k.q >= 0.5 ? n : 8
    for (const i of range(planks)) {
      const v0 = i / planks, v1 = (i + 1) / planks, ts = steps(0, 1, N)
      const edge = (v: number, out: number) => ts.map((t) => { const p = this.point(t, v), e = out * Math.min(1, this.s.beam(t) / 0.15); return [p[0] + e, p[1] - e * 0.25, p[2]] as V3 })
      const low = edge(v0, step), high = edge(v1, 0), mid = edge((v0 + v1) / 2, step * 0.55)
      k.skin([low, mid, high], look(i))
      if (i && k.q >= 0.5) k.skin([edge(v0, 0), low], { ...look(i), ao: 0.45 })
    }
  }
  /** Flat or raked back wall. */
  transom(k: Form, look: Look, inset = 0, top?: number) {
    const M = k.q >= 0.5 ? 8 : 3, ps = steps(0, 1, M).map((v) => this.point(1, v, inset)), y1 = top ?? ps[M][1]
    const row = ps.map(([x, y, z]) => [x, Math.min(y, y1), z] as V3)
    k.skin([row, row.map(([x, y, z]) => [-x, y, z] as V3)], look, { flip: inset === 0 })
  }
  /** Wall across the boat that follows the planking. */
  bulkhead(k: Form, look: Look, t: number, y0: number, y1 = 9, inset = 0.035) {
    const M = k.q >= 0.5 ? 8 : 3, row = steps(this.at(t, y0), this.at(t, y1), M).map((v) => this.point(t, v, inset))
    k.skin([row, row.map(([x, y, z]) => [-x, y, z] as V3)], look, { double: true })
  }
  /** Seat board from side to side, as wide as the hull is at that height. */
  thwart(k: Form, look: Look, t: number, y: number, depth: number, thick = 0.028, inset = 0.045) {
    const e = depth / 2 / this.s.length, [a, b] = [t - e, t + e].map((u) => [this.wide(u, y - thick, inset), this.z(u)]), y0 = y - thick
    k.skin([[[-a[0], y, a[1]], [-b[0], y, b[1]]], [[a[0], y, a[1]], [b[0], y, b[1]]]], look, { flip: true }).skin([[[-a[0], y0, a[1]], [-b[0], y0, b[1]]], [[a[0], y0, a[1]], [b[0], y0, b[1]]]], look)
    for (const [[w, z], flip] of [[a, false], [b, true]] as const) k.skin([[[-w, y0, z], [w, y0, z]], [[-w, y, z], [w, y, z]]], look, { flip })
  }
  /** Line along the gunwale of the right side, bow to stern, moved out and up. */
  rail(out = 0, up = 0, n = 34, t0 = 0, t1 = 1): V3[] { 
    const row = steps(t0, t1, n).map((t) => { const p = this.point(t, 1); return [Math.max(0, p[0] + out), p[1] + up, p[2]] as V3 })
    if (t0 === 0 && row[0][0] > 0.03) row.unshift([0, row[0][1], row[0][2] - row[0][0] * 0.45])
    return row
  }
  /** Boards from side to side at a height between two places, with gaps between them. */
  floor(k: Form, look: Look, y: Fn, t0: number, t1: number, { board = 0.11, gap = 0.006, n = 14, inset = 0.05 } = {}) {
    const near = k.q >= 0.5, ts = steps(t0, t1, near ? n : 5), ws = ts.map((t) => this.wide(t, y(t), inset))
    if (!near) { k.skin([ts.map((t, i) => [-ws[i], y(t), this.z(t)] as V3), ts.map((t, i) => [ws[i], y(t), this.z(t)] as V3)], look, { flip: true }); return }
    const max = Math.max(...ws)
    k.skin([ts.map((t, i) => [-ws[i], y(t) - 0.006, this.z(t)] as V3), ts.map((t, i) => [ws[i], y(t) - 0.006, this.z(t)] as V3)], { color: 0x15110d, rough: 0.9 }, { flip: true })
    for (let x = -max; x < max; x += board) {
      const a = x + gap / 2, b = x + board - gap / 2
      const clip = ts.map((t, i) => [Math.max(-ws[i], Math.min(ws[i], a)), Math.max(-ws[i], Math.min(ws[i], b)), y(t), this.z(t)])
      k.skin([clip.map((c) => [c[0], c[2], c[3]] as V3), clip.map((c) => [c[1], c[2], c[3]] as V3)], look, { flip: true })
    }
  }
}

export const ROPE: Look = { color: 0xcbbf9d, rough: 0.9, fx: 'rope' }
/** Rope that hangs between two points. */
export function rope(k: Form, a: V3, b: V3, sag: number, r = 0.011, look = ROPE) {
  k.tube(steps(0, 1, 8).map((t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * 4 * t * (1 - t), lerp(a[2], b[2], t)] as V3), r, look, 14, 6)
  if (k.q >= 0.5) { // Two turns and a tail where it is made fast on board
    for (const e of [0, 1]) k.add(new THREE.TorusGeometry(r * 3.4, r, 5, 14).rotateX(Math.PI / 2), look, new THREE.Matrix4().makeTranslation(a[0], a[1] - 0.02 + e * r * 2, a[2]))
    k.tube([[a[0] - r * 3, a[1] - 0.015, a[2]], [a[0] - r * 9, a[1] - 0.045, a[2] + r * 6], [a[0] - r * 16, a[1] - 0.05, a[2] + r * 14]], r, look, 8, 5)
  }
  // Knotted to a ring on the quay
  k.ball(r * 2.1, look, ...b, 1, 0.8, 1.3, 8).add(new THREE.TorusGeometry(0.05, 0.008, 6, k.q >= 0.5 ? 16 : 6).rotateY(Math.PI / 2), { color: 0x77706a, rough: 0.6, metal: 0.7 }, new THREE.Matrix4().makeTranslation(b[0] + 0.02, b[1] - 0.045, b[2]))
}
/** Stowed line on a flat thwart or following the rise of the deck under each turn. */
export function rolled(k: Form, x: number, y: number | ((x: number, z: number) => number), z: number, r = 0.14, look = ROPE) {
  const n = k.q >= 0.5 ? 60 : 14
  k.tube(range(n).map((i): V3 => {
    const a = (i / n) * Math.PI * 2 * 4, q = r * (0.45 + 0.55 * (i / n)), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q * 0.9
    return [px, (typeof y === 'number' ? y : y(px, pz)) + 0.009, pz]
  }), 0.01, look, n * 2, 5)
}
/** Inflated fender on its line; hangs from `top`. */
export function fender(k: Form, x: number, y: number, z: number, top: V3, look: Look = { color: 0xe4e4dc, rough: 0.45 }, h = 0.44, r = 0.085) {
  const m = new THREE.Matrix4().makeTranslation(x, y, z)
  k.lathe([[0.001, -h / 2 - 0.02], [r * 0.45, -h / 2], [r * 0.85, -h * 0.42], [r, -h * 0.3], [r, h * 0.3], [r * 0.85, h * 0.42], [r * 0.45, h / 2], [0.022, h / 2 + 0.02], [0.02, h / 2 + 0.05], [0.001, h / 2 + 0.05]], look, m, 14)
  k.lathe([[r * 0.88, -h * 0.41], [r * 0.46, -h * 0.505]].reverse() as [number, number][], { color: 0x1d3d74, rough: 0.5 }, new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(1.02, 1.005, 1.02)), 14)
  k.rod([x, y + h / 2 + 0.04, z], top, 0.007, ROPE, 5)
}
export function cleat(k: Form, x: number, y: number, z: number, turn = 0) {
  const c: Look = { color: 0xc9cdd0, rough: 0.2, metal: 1 }
  for (const s of [-1, 1]) k.rod([x + Math.sin(turn) * 0.03 * s, y, z + Math.cos(turn) * 0.03 * s], [x + Math.sin(turn) * 0.03 * s, y + 0.035, z + Math.cos(turn) * 0.03 * s], 0.009, c, 6)
  k.rod([x - Math.sin(turn) * 0.09, y + 0.04, z - Math.cos(turn) * 0.09], [x + Math.sin(turn) * 0.09, y + 0.04, z + Math.cos(turn) * 0.09], 0.01, c, 6, 0.01, false)
}
