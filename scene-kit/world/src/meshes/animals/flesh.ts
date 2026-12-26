import * as THREE from 'three'

/**
 * Bodies made of limbs: curves with an oval section that changes along the way. Limbs of one animal are knitted together:
 * where two meet, both are pulled onto the surface that a skin stretched over them would have, so shoulders and thighs
 * run into the trunk without a seam. Front towards -z, feet at y = 0, metres.
 */

export type V3 = [number, number, number]
/** Section: centre, half width, half height above (or behind, on a leg) and below (in front), squareness (2 is round). */
export type Ring = [x: number, y: number, z: number, w: number, up: number, dn?: number, e?: number]
/** Paired outlines in side view; sections can lean independently of the centre line. */
export type Profile = [halfWidth: number, backY: number, backZ: number, bellyY: number, bellyZ: number][]
/** What covers the skin */
export const COVER = { feather: 0, fur: 1, bare: 2, eye: 3, vane: 4, /** feathers with a dark middle and a pale edge */ mottled: 5 } as const
/** Place on the skin and what it looks like there. Paint functions change the lower half. */
export interface Dab {
  readonly x: number; readonly y: number; readonly z: number
  /** 0..1 along the limb; 0 at the back, 1 or -1 at the belly */ readonly u: number; readonly v: number; /** How much the skin faces up there, 1 to -1 */ readonly ny: number
  r: number; g: number; b: number
  cover: number; /** length of a feather or of the hair, metres */ size: number; rough: number; /** 0..1 play of colours, as on a drake's head */ sheen: number
}
export type Paint = (d: Dab) => void
/** Two bones and the weight of the second */
export type Hold = (x: number, y: number, z: number, u: number) => [number, number, number]

const ink3 = (hex: number) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b] as V3 }
const inks = new Map<number, V3>()
/** Mix a colour (sRGB hex) into a place. */
export function ink(d: Dab, hex: number, k = 1) {
  let c = inks.get(hex)
  if (!c) inks.set(hex, (c = ink3(hex)))
  if (k <= 0) return
  if (k > 1) k = 1
  d.r += (c[0] - d.r) * k; d.g += (c[1] - d.g) * k; d.b += (c[2] - d.b) * k
}
export const ease = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

type Cut = [number, number, number, number, number, number, number]
/** Smooth curve through the sections; `n` places, spread evenly along the length unless `at` gives them. */
export function flow(rings: Ring[], n: number, at?: number[]): Cut[] {
  const full = rings.map(([x, y, z, w, up, dn, e]) => [x, y, z, w, up, dn ?? up, e ?? 2])
  const L = [0]
  for (let i = 1; i < full.length; i++) L.push(L[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1], full[i][2] - full[i - 1][2]))
  const all = L[L.length - 1], us = at ?? Array.from({ length: n }, (_, i) => i / (n - 1))
  return us.map((u) => {
    const s = u * all
    let i = 0
    while (i < L.length - 2 && L[i + 1] < s) i++
    // Cubic with slopes that take the uneven spacing into account.
    const h = L[i + 1] - L[i] || 1e-6, t = (s - L[i]) / h, p0 = full[Math.max(0, i - 1)], p1 = full[i], p2 = full[i + 1], p3 = full[Math.min(full.length - 1, i + 2)]
    const h0 = i > 0 ? L[i] - L[i - 1] : h, h2 = i + 2 < L.length ? L[i + 2] - L[i + 1] : h, t2 = t * t, t3 = t2 * t
    return p1.map((_, k) => {
      const d = (p2[k] - p1[k]) / h, a = i > 0 ? (p1[k] - p0[k]) / h0 : d, b = i + 2 < L.length ? (p3[k] - p2[k]) / h2 : d
      let m1 = i > 0 ? (a * h + d * h0) / (h0 + h) : d, m2 = i + 2 < L.length ? (d * h2 + b * h) / (h + h2) : d
      if (k > 2) { // Thickness must not overshoot
        if (a * d <= 0) m1 = 0; if (b * d <= 0) m2 = 0
      }
      return (2 * t3 - 3 * t2 + 1) * p1[k] + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * p2[k] + (t3 - t2) * h * m2
    }) as Cut
  })
}

interface Limb { whole?: boolean; c: Cut[]; T: V3[]; S: V3[]; U: V3[]; box: number[]; from: number; to: number; k: number }
interface LimbOpts {
  /** Sections along it and corners around it */ n?: number; m?: number; /** Own places for the sections, 0..1 */ at?: number[]
  bone: number | Hold; paint: Paint; /** Width of the blend with other limbs, metres; 0 keeps it as it is */ k?: number
  /** Stays complete under the others: a trunk whose legs swing away from it */ whole?: boolean
  /** Rounds off the first and the last end */ cap?: [boolean, boolean]
  /** Which way the width of the sections points, if not sideways */ side?: V3
}

export class Flesh {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private at: number[] = []; private hide: number[] = []; private bone: number[] = []
  private idx: number[] = []
  private limbs: Limb[] = []
  /** Which limb a vertex belongs to, -1 for loose parts */ private of: number[] = []
  private uv: [number, number][] = []
  /** Where the shaft of a feather runs, metres across it */ private mid: number[] = []
  /** How far a place is into the blend between two limbs, 0..1 */ private soft: number[] = []
  private paints: { from: number; to: number; paint: Paint }[] = []
  /** 1 near, 0.3 far */
  constructor(readonly q = 1) {}
  get tris() { return this.idx.length / 3 }

  private vert(p: V3, n: V3, s: number, t: number, u: number, v: number, b: [number, number, number], limb: number) {
    this.pos.push(...p); this.nor.push(...n); this.at.push(s, t); this.uv.push([u, v]); this.bone.push(...b); this.of.push(limb)
    return this.pos.length / 3 - 1
  }

  limb(rings: Ring[], o: LimbOpts) {
    const far = this.q < 0.5, n = o.at && !far ? o.at.length : Math.max(3, Math.round((o.n ?? 12) * (far ? 0.34 : 1))), m = far ? Math.max(o.k === 0 ? 3 : 4, Math.round((o.m ?? 12) * 0.36)) : o.m ?? 12
    const c = flow(rings, n, far ? undefined : o.at), X = o.side ?? [1, 0, 0], T: V3[] = [], S: V3[] = [], U: V3[] = []
    c.forEach((_, i) => {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), d = dot(t, X), s = unit([X[0] - t[0] * d, X[1] - t[1] * d, X[2] - t[2] * d])
      T.push(t); S.push(s); U.push(cross(t, s))
    })
    return this.loft(c, T, S, U, m, o)
  }

  /** One continuous skin around a bend where the inside and outside have very different lengths. */
  profile(rows: Profile, o: Pick<LimbOpts, 'bone' | 'paint'>) {
    const back = new THREE.CatmullRomCurve3(rows.map(([w, y, z]) => new THREE.Vector3(w, y, z)), false, 'catmullrom')
    const belly = new THREE.CatmullRomCurve3(rows.map(([w, , , y, z]) => new THREE.Vector3(w, y, z)), false, 'catmullrom')
    // Sample the same stations at both resolutions, including the ones carrying the eyes and bill.
    const far = this.q < 0.5, n = (rows.length - 1) * (far ? 1 : 3)
    const c: Cut[] = [], T: V3[] = [], S: V3[] = [], U: V3[] = []
    for (let i = 0; i <= n; i++) {
      const b = back.getPoint(i / n), a = belly.getPoint(i / n), h = b.distanceTo(a) * 0.5
      c.push([0, (b.y + a.y) / 2, (b.z + a.z) / 2, b.x, h, h, 2])
      const up: V3 = [0, (b.y - a.y) / (2 * h), (b.z - a.z) / (2 * h)]
      U.push(up); S.push([1, 0, 0]); T.push([0, -up[2], up[1]])
    }
    // Keep the authored contours intact beneath the moving thighs at both levels of detail.
    return this.loft(c, T, S, U, far ? 8 : 24, { ...o, k: 0, cap: [true, true] })
  }

  private loft(c: Cut[], T: V3[], S: V3[], U: V3[], m: number, o: LimbOpts) {
    const n = c.length, far = this.q < 0.5
    const base = this.pos.length / 3, id = this.limbs.length, hold: Hold = typeof o.bone === 'number' ? () => [o.bone as number, 0, 0] : o.bone
    let s = 0
    c.forEach((q, i) => {
      if (i) s += Math.hypot(q[0] - c[i - 1][0], q[1] - c[i - 1][1], q[2] - c[i - 1][2])
      const [x, y, z, w, up, dn, e] = q, u = i / (n - 1)
      for (let j = 0; j <= m; j++) {
        // Corners start at the belly, so the join in the pattern stays out of sight.
        const v = (j / m) * 2 - 1, a = v * Math.PI, ca = Math.cos(a), sa = Math.sin(a), f = e === 2 ? 1 : (Math.abs(ca) ** e + Math.abs(sa) ** e) ** (-1 / e)
        const p = sa * f * w, r = ca * f * (ca > 0 ? up : dn), P: V3 = [x + S[i][0] * p + U[i][0] * r, y + S[i][1] * p + U[i][1] * r, z + S[i][2] * p + U[i][2] * r]
        this.vert(P, [0, 1, 0], s, (v * Math.PI * (w + (up + dn) / 2)) / 2, u, v, hold(P[0], P[1], P[2], u), o.k === 0 ? -1 : id)
      }
    })
    const row = m + 1
    for (let i = 0; i + 1 < n; i++) for (let j = 0; j < m; j++) { const a = base + i * row + j, b = a + row; this.idx.push(a, b, a + 1, a + 1, b, b + 1) }
    // Ends are closed by a low dome.
    ;(o.cap ?? [true, true]).forEach((yes, e) => {
      if (!yes || (far && o.k === 0 && !o.cap)) return
      const i = e ? n - 1 : 0, q = c[i], r = Math.min(q[3], (q[4] + q[5]) / 2) * 0.5 * (e ? 1 : -1), P: V3 = [q[0] + T[i][0] * r, q[1] + T[i][1] * r, q[2] + T[i][2] * r]
      const tip = this.vert(P, [0, 1, 0], s * e + r, 0, e, 0, hold(P[0], P[1], P[2], e), o.k === 0 ? -1 : id), b = base + i * row
      for (let j = 0; j < m; j++) e ? this.idx.push(b + j + 1, b + j, tip) : this.idx.push(b + j, b + j + 1, tip)
    })
    const to = this.pos.length / 3, box = [9, 9, 9, -9, -9, -9]
    c.forEach(([x, y, z, w, up, dn]) => { const r = Math.max(w, up, dn); [x, y, z].forEach((v, k) => { box[k] = Math.min(box[k], v - r); box[k + 3] = Math.max(box[k + 3], v + r) }) })
    if (o.k !== 0) this.limbs.push({ c, T, S, U, box, from: base, to, k: o.k ?? 0.03, whole: o.whole })
    this.smooth(base, to, row, n)
    this.paints.push({ from: base, to, paint: o.paint })
    return this
  }

  /** Shading normals of a limb, with both edges of the join treated as one. */
  private smooth(from: number, to: number, row = 0, n = 0) {
    const N = new Float64Array((to - from) * 3), p = this.pos
    for (let i = 0; i < this.idx.length; i += 3) {
      const [a, b, c] = [this.idx[i], this.idx[i + 1], this.idx[i + 2]]
      if (a < from || a >= to) continue
      const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2]
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      for (const k of [a, b, c]) { const o = (k - from) * 3; N[o] += nx; N[o + 1] += ny; N[o + 2] += nz }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * row * 3 + k, b = (i * row + row - 1) * 3 + k; N[a] = N[b] = N[a] + N[b] }
    for (let i = from; i < to; i++) { const o = (i - from) * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; this.nor[i * 3] = N[o] / l; this.nor[i * 3 + 1] = N[o + 1] / l; this.nor[i * 3 + 2] = N[o + 2] / l }
  }

  /** Rows of points as a thin sheet: ears, webs, feathers, open wings. Rows run in the direction the feathers point. */
  sheet(rows: V3[][], bone: number | Hold, paint: Paint, flip = false) {
    const base = this.pos.length / 3, w = rows[0].length, hold: Hold = typeof bone === 'number' ? () => [bone, 0, 0] : bone
    const S = rows[0].map(() => 0)
    rows.forEach((r, i) => { let t = 0; r.forEach((p, j) => { if (i) S[j] += dist(p, rows[i - 1][j]); if (j) t += dist(p, r[j - 1]); const u = i / Math.max(1, rows.length - 1); this.vert(p, [0, 1, 0], S[j], t, u, (j / (w - 1)) * 2 - 1, hold(p[0], p[1], p[2], u), -1) }) })
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < w; j++) { const a = base + i * w + j, b = a + w; flip ? this.idx.push(a, b, a + 1, b, b + 1, a + 1) : this.idx.push(a, a + 1, b, b, a + 1, b + 1) }
    this.smooth(base, this.pos.length / 3)
    this.paints.push({ from: base, to: this.pos.length / 3, paint })
    return this
  }
  /** One flat feather or finger of a wing from `a` to `b`, `w` wide, lying in the plane of `up`. */
  blade(a: V3, b: V3, w: number, up: V3, bone: number | Hold, paint: Paint, bend = 0, shape: number[] = [0.55, 0.9, 1, 0.85, 0.35]) {
    const t = unit(sub(b, a)), s = unit(cross(t, up)), n = cross(s, t), L = dist(a, b), k = this.q < 0.5 ? [shape[0], shape[2]] : shape
    return this.vane(k.map((g, i) => { const q = i / (k.length - 1), z = bend * L * q * q; return [-1, 0, 1].map((e) => [a[0] + t[0] * L * q + s[0] * e * g * w * 0.5 + n[0] * (z + (e ? 0 : w * 0.06)), a[1] + t[1] * L * q + s[1] * e * g * w * 0.5 + n[1] * (z + (e ? 0 : w * 0.06)), a[2] + t[2] * L * q + s[2] * e * g * w * 0.5 + n[2] * (z + (e ? 0 : w * 0.06))] as V3) }), bone, paint)
  }
  /** Three longitudinal strips of points: edge, shaft, edge. */
  vane(rows: V3[][], bone: number | Hold, paint: Paint) {
    const from = this.pos.length / 3
    this.sheet(rows, bone, paint)
    for (let i = from; i < this.pos.length / 3; i += 3) this.mid[i] = this.mid[i + 1] = this.mid[i + 2] = this.at[i * 2 + 3]
    return this
  }
  eye(p: V3, r: number, out: V3, bone: number, iris: number, both = true, depth = 1) {
    for (const e of both ? [1, -1] : [1]) {
      const c: V3 = [p[0] * e, p[1], p[2]], o = unit([out[0] * e, out[1], out[2]]), s = unit(cross(o, [0, 1, 0])), t = cross(o, s), base = this.pos.length / 3, far = this.q < 0.5, R = far ? 1 : depth < 1 ? 4 : 3, m = far ? 4 : depth < 1 ? 14 : 10
      for (let i = 0; i <= R; i++) for (let j = 0; j < (i ? m : 1); j++) {
        // A shallow cornea sits flush with the cheek. Sink the dark outer edge into the feathers.
        const rim = depth < 1 && i === R, a = rim ? Math.PI / 2 : (i / Math.min(3, R)) * 1.35
        const b = (j / m) * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.sin(a) * Math.sin(b), z = Math.cos(a)
        const local = (h: number): V3 => [s[0] * x + t[0] * y + o[0] * h, s[1] * x + t[1] * y + o[1] * h, s[2] * x + t[2] * y + o[2] * h]
        const q = local(rim ? -0.45 : depth * z), n = depth === 1 ? q : unit(local(z / depth))
        this.vert([c[0] + q[0] * r, c[1] + q[1] * r, c[2] + q[2] * r], n, x, y, 0, 0, [bone, 0, 0], -1)
      }
      const g = (i: number, j: number) => (i ? base + 1 + (i - 1) * m + (j % m) : base)
      for (let j = 0; j < m; j++) { this.idx.push(base, g(1, j), g(1, j + 1)); for (let i = 1; i < R; i++) this.idx.push(g(i, j), g(i + 1, j), g(i, j + 1), g(i, j + 1), g(i + 1, j), g(i + 1, j + 1)) }
      this.paints.push({ from: base, to: this.pos.length / 3, paint: (d) => { ink(d, iris); d.cover = COVER.eye; d.rough = 0.06; d.size = r } })
    }
    return this
  }

  /** Run `fn` for the right side and mirror what it made; bones move by `shift`. */
  both(fn: () => void, shift: (bone: number) => number) {
    const v0 = this.pos.length / 3, i0 = this.idx.length, l0 = this.limbs.length, p0 = this.paints.length
    fn()
    const v1 = this.pos.length / 3, i1 = this.idx.length, add = v1 - v0, l1 = this.limbs.length
    for (let i = v0; i < v1; i++) {
      this.pos.push(-this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); this.nor.push(-this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2])
      this.at.push(this.at[i * 2], -this.at[i * 2 + 1]); this.uv.push([this.uv[i][0], -this.uv[i][1]]); this.of.push(this.of[i] < 0 ? -1 : this.of[i] + l1 - l0)
      if (this.mid[i] !== undefined) this.mid[i + add] = -this.mid[i]
      this.bone.push(shift(this.bone[i * 3]), shift(this.bone[i * 3 + 1]), this.bone[i * 3 + 2])
    }
    for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + add, this.idx[i + 2] + add, this.idx[i + 1] + add)
    for (let l = l0; l < l1; l++) {
      const a = this.limbs[l], fx = (v: V3): V3 => [-v[0], v[1], v[2]]
      this.limbs.push({ ...a, c: a.c.map((q) => [-q[0], ...q.slice(1)] as Cut), T: a.T.map(fx), S: a.S.map(fx), U: a.U.map(fx), box: [-a.box[3], a.box[1], a.box[2], -a.box[0], a.box[4], a.box[5]], from: a.from + add, to: a.to + add })
    }
    for (let p = p0, n = this.paints.length; p < n; p++) this.paints.push({ from: this.paints[p].from + add, to: this.paints[p].to + add, paint: this.paints[p].paint })
    return this
  }

  /** How far a point is outside a limb, roughly in metres; negative inside. */
  private depth(l: Limb, x: number, y: number, z: number) {
    let best = 1e9
    const { c, T, S, U } = l
    for (let i = 0; i + 1 < c.length; i++) {
      const a = c[i], b = c[i + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2]
      const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1))), qx = px - bx * t, qy = py - by * t, qz = pz - bz * t
      const g = t < 0.5 ? i : i + 1, w = lerp(a[3], b[3], t), s = qx * S[g][0] + qy * S[g][1] + qz * S[g][2], u = qx * U[g][0] + qy * U[g][1] + qz * U[g][2], v = qx * T[g][0] + qy * T[g][1] + qz * T[g][2]
      const h = u > 0 ? lerp(a[4], b[4], t) : lerp(a[5], b[5], t), k = Math.min(w, h), d = (Math.sqrt((s / w) ** 2 + (u / h) ** 2 + (v / k) ** 2) - 1) * k
      if (d < best) best = d
    }
    return best
  }

  private knit() {
    if (this.limbs.length < 2) return
    const p = this.pos, gone = new Uint8Array(p.length / 3)
    this.limbs.forEach((me, id) => {
      const mates = this.limbs.filter((l, i) => i !== id && [0, 1, 2].every((k) => l.box[k] - l.k < me.box[k + 3] && l.box[k + 3] + l.k > me.box[k]))
      if (!mates.length) return
      for (let i = me.from; i < me.to; i++) {
        let [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
        const close: Limb[] = []
        let near = 1e9
        for (const l of mates) {
          const k = Math.max(l.k, me.k)
          if (x < l.box[0] - k || y < l.box[1] - k || z < l.box[2] - k || x > l.box[3] + k || y > l.box[4] + k || z > l.box[5] + k) continue
          const d = this.depth(l, x, y, z)
          if (d < k) { close.push(l); near = Math.min(near, d / k) }
        }
        if (!close.length) continue
        if (near < -0.6) { if (me.whole) continue; gone[i] = 1 }
        this.soft[i] = 1 - ease(0, 0.8, near)
        const f = (x: number, y: number, z: number) => {
          let d = this.depth(me, x, y, z)
          for (const l of close) { const e = this.depth(l, x, y, z), k = Math.max(l.k, me.k), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - (h * h * k) / 4 }
          return d
        }
        const e = 0.0015
        let gx = 0, gy = 1, gz = 0
        for (let it = 0; it < 4; it++) {
          const d = f(x, y, z)
          gx = f(x + e, y, z) - f(x - e, y, z); gy = f(x, y + e, z) - f(x, y - e, z); gz = f(x, y, z + e) - f(x, y, z - e)
          const g = Math.hypot(gx, gy, gz) || 1, slope = g / (2 * e)
          gx /= g; gy /= g; gz /= g
          if (Math.abs(d) < 2e-4) break
          const s = Math.max(-me.k, Math.min(me.k, d / Math.max(0.5, slope)))
          x -= gx * s; y -= gy * s; z -= gz * s
        }
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z
        const w = 1 - ease(0.35, 1, near), N = unit([lerp(this.nor[i * 3], gx, w), lerp(this.nor[i * 3 + 1], gy, w), lerp(this.nor[i * 3 + 2], gz, w)])
        this.nor[i * 3] = N[0]; this.nor[i * 3 + 1] = N[1]; this.nor[i * 3 + 2] = N[2]
      }
    })
    const keep: number[] = []
    for (let i = 0; i < this.idx.length; i += 3) if (!(gone[this.idx[i]] && gone[this.idx[i + 1]] && gone[this.idx[i + 2]])) keep.push(this.idx[i], this.idx[i + 1], this.idx[i + 2])
    this.idx = keep
  }

  done(): THREE.BufferGeometry {
    this.knit()
    const n = this.pos.length / 3
    this.col = new Array(n * 3); this.hide = new Array(n * 4)
    for (const { from, to, paint } of this.paints) for (let i = from; i < to; i++) {
      const d: Dab = { x: this.pos[i * 3], y: this.pos[i * 3 + 1], z: this.pos[i * 3 + 2], u: this.uv[i][0], v: this.uv[i][1], ny: this.nor[i * 3 + 1], r: 0.5, g: 0.5, b: 0.5, cover: COVER.feather, size: 0.02, rough: 0.8, sheen: 0 }
      paint(d)
      this.col[i * 3] = d.r; this.col[i * 3 + 1] = d.g; this.col[i * 3 + 2] = d.b
      this.hide[i * 4] = d.cover; this.hide[i * 4 + 1] = d.size; this.hide[i * 4 + 2] = d.rough; 
      // Hair of two limbs runs in different directions, so it is made to disappear where they meet.
      this.hide[i * 4 + 3] = d.cover === COVER.fur ? 1 - 0.9 * (this.soft[i] ?? 0) : d.cover === COVER.vane ? this.mid[i] ?? 0 : d.sheen
    }
    // Leave out what no triangle uses any more.
    const to = new Int32Array(n).fill(-1)
    let m = 0
    for (const i of this.idx) if (to[i] < 0) to[i] = m++
    const pack = (a: ArrayLike<number>, k: number) => { const o = new Float32Array(m * k); for (let i = 0; i < n; i++) if (to[i] >= 0) for (let q = 0; q < k; q++) o[to[i] * k + q] = a[i * k + q]; return new THREE.BufferAttribute(o, k) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', pack(this.pos, 3)); g.setAttribute('normal', pack(this.nor, 3)); g.setAttribute('ink', pack(this.col, 3))
    g.setAttribute('lie', pack(this.at, 2)); g.setAttribute('hide', pack(this.hide, 4)); g.setAttribute('bone', pack(this.bone, 3))
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(this.idx.map((i) => to[i])), 1))
    return g
  }
}

export const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
