// Raised pavements, worked out in the web worker: plain arrays only, no Three.js.
import type { RGB, Ring } from './shapes'

/** How far carriageways lie below the pavement, metres */
export const STEP = 0.12

/** What the edge of the pavement is made of in a country */
export interface KerbStyle {
  /** surface layer, average colour, width of the top and length of a stone in metres */ layer: number; color: RGB; wide: number; stone: number
  /** Stones painted in turn, see the kerb material: 0 none, 1 black and white, 2 black and yellow, 3 red and white, 4 all yellow */ paint: number
}
export interface KerbData { position: Float32Array; normal: Float32Array; color: Float32Array; /** metres along and across, surface layer, paint * 16 + length of a stone */ kerb: Float32Array; index: Uint32Array }

interface Piece { r: Ring; id: number; x0: number; z0: number; x1: number; z1: number }

const EPS = 1e-7 // metres

/** Intersect an edge with a convex piece's inward half-planes, in metres along the edge. */
function covered(p: Piece, owner: number, x: number, z: number, ux: number, uz: number, lo: number, hi: number): [number, number] | undefined {
  const { r } = p
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1]
    const scale = Math.abs(dx) + Math.abs(dz)
    if (scale < EPS) continue
    const d = dx * (z - r[i + 1]) - dz * (x - r[i]), rate = dx * uz - dz * ux
    if (Math.abs(rate) <= 1e-12 * scale) {
      if (d < -EPS * scale) return
      // Opposite coincident sides hide one another. On a shared exterior side the first piece wins.
      if (Math.abs(d) <= EPS * scale && dx * ux + dz * uz > 0 && p.id > owner) return
    } else {
      if (rate > 0) lo = Math.max(lo, -d / rate)
      else hi = Math.min(hi, -d / rate)
      if (hi - lo <= EPS) return
    }
  }
  return [lo, hi]
}

/** Everything that lies at the level of the carriageway, as small convex pieces, and the line round all of it. */
export class Hollow {
  private pieces: Piece[] = []
  private grid = new Map<number, Piece[]>()
  private key(i: number, j: number) { return (i + 500) * 4096 + j + 500 }
  /** Add a convex outline, either way round. */
  add(r: Ring) {
    let a = 0
    for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; a += r[i] * r[j + 1] - r[j] * r[i + 1] }
    if (Math.abs(a) < 1e-4) return
    if (a < 0) { const o: Ring = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); r = o }
    const p: Piece = { r, id: this.pieces.length, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }
    for (let i = 0; i < r.length; i += 2) { p.x0 = Math.min(p.x0, r[i]); p.x1 = Math.max(p.x1, r[i]); p.z0 = Math.min(p.z0, r[i + 1]); p.z1 = Math.max(p.z1, r[i + 1]) }
    this.pieces.push(p)
    for (let i = Math.floor(p.x0 / 8); i <= Math.floor(p.x1 / 8); i++) for (let j = Math.floor(p.z0 / 8); j <= Math.floor(p.z1 / 8); j++) { const k = this.key(i, j), l = this.grid.get(k); l ? l.push(p) : this.grid.set(k, [p]) }
  }
  strip(ax: number, az: number, bx: number, bz: number, w: number) {
    const l = Math.hypot(bx - ax, bz - az)
    if (l < 1e-3) return
    const nx = (-(bz - az) / l) * w / 2, nz = ((bx - ax) / l) * w / 2
    this.add([ax + nx, az + nz, ax - nx, az - nz, bx - nx, bz - nz, bx + nx, bz + nz])
  }
  disc(x: number, z: number, r: number, n = 14) { const o: Ring = []; for (let i = 0; i < n; i++) o.push(x + Math.cos((i / n) * 6.28318) * r, z + Math.sin((i / n) * 6.28318) * r); this.add(o) }
  has(x: number, z: number, not?: Piece) {
    for (const p of this.grid.get(this.key(Math.floor(x / 8), Math.floor(z / 8))) ?? []) {
      if (p === not || x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue
      let ok = true
      for (let i = 0, n = p.r.length; i < n && ok; i += 2) { const j = (i + 2) % n; if ((p.r[j] - p.r[i]) * (z - p.r[i + 1]) - (p.r[j + 1] - p.r[i + 1]) * (x - p.r[i]) < -0.004) ok = false }
      if (ok) return true
    }
    return false
  }
  /** The outer line inside the square 0..size, piece by piece; nx, nz points out of the hollow. */
  edge(size: number, fn: (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => void) {
    const seen = new Set<Piece>(), cuts: [number, number][] = []
    for (const p of this.pieces) {
      if (p.x1 < 0 || p.z1 < 0 || p.x0 > size || p.z0 > size) continue
      for (let i = 0, n = p.r.length; i < n; i += 2) {
        const j = (i + 2) % n, ax = p.r[i], az = p.r[i + 1], dx = p.r[j] - ax, dz = p.r[j + 1] - az, l = Math.hypot(dx, dz)
        if (l < EPS) continue
        const ux = dx / l, uz = dz / l
        // Clip the line itself to the tile. A line on a tile boundary has just one owner.
        let lo = 0, hi = l
        if (ux === 0) { if (ax < 0 || ax >= size) continue }
        else { lo = Math.max(lo, ((ux > 0 ? 0 : size) - ax) / ux); hi = Math.min(hi, ((ux > 0 ? size : 0) - ax) / ux) }
        if (uz === 0) { if (az < 0 || az >= size) continue }
        else { lo = Math.max(lo, ((uz > 0 ? 0 : size) - az) / uz); hi = Math.min(hi, ((uz > 0 ? size : 0) - az) / uz) }
        if (hi - lo <= EPS) continue

        // Walk small boxes along the line so even long diagonals visit only O(length) cells.
        seen.clear(); cuts.length = 0
        for (let t = lo; t < hi; t += 8) {
          const end = Math.min(t + 8, hi)
          const x0 = Math.floor((ax + ux * (ux > 0 ? t : end) - EPS) / 8), x1 = Math.floor((ax + ux * (ux > 0 ? end : t) + EPS) / 8)
          const z0 = Math.floor((az + uz * (uz > 0 ? t : end) - EPS) / 8), z1 = Math.floor((az + uz * (uz > 0 ? end : t) + EPS) / 8)
          for (let a = x0; a <= x1; a++) for (let b = z0; b <= z1; b++) {
            const cell = this.grid.get(this.key(a, b))
            if (!cell) continue
            for (const other of cell) {
              if (p === other || seen.has(other)) continue
              seen.add(other)
              const cut = covered(other, p.id, ax, az, ux, uz, lo, hi)
              if (cut) cuts.push(cut)
            }
          }
        }
        cuts.sort((a, b) => a[0] - b[0])
        for (let k = 0; k <= cuts.length; k++) {
          const end = k === cuts.length ? hi : cuts[k][0]
          if (end - lo > EPS) fn(ax + ux * lo, az + uz * lo, ax + ux * end, az + uz * end, uz, -ux)
          if (k < cuts.length) lo = Math.max(lo, cuts[k][1])
        }
      }
    }
  }
}

export interface Arm { /** direction away from the junction */ ux: number; uz: number; /** half the width of the carriageway */ h: number; /** length of this first bit */ l: number }
/**
 * Round the corners of a junction. Calls back with the triangles between the two kerb lines and the curve;
 * `inner` is the same curve a little further into the road, for the gutter.
 */
export function corners(x: number, z: number, arms: Arm[], fn: (tri: Ring) => void, gutter: number, inner: (tri: Ring) => void) {
  if (arms.length < 2) return
  const list = arms.map((a) => ({ ...a, a: Math.atan2(a.uz, a.ux) })).sort((p, q) => p.a - q.a)
  list.forEach((p, i) => {
    const q = list[(i + 1) % list.length]
    let gap = q.a - p.a
    if (gap <= 0) gap += Math.PI * 2
    if (gap < 0.6 || gap > 2.6) return
    // Kerb lines: beside p on the side of q and beside q on the side of p. Where do they meet?
    const px = x - p.uz * p.h, pz = z + p.ux * p.h, qx = x + q.uz * q.h, qz = z - q.ux * q.h, det = p.ux * q.uz - p.uz * q.ux
    if (Math.abs(det) < 0.2) return
    const s = ((qx - px) * q.uz - (qz - pz) * q.ux) / det, cx = px + p.ux * s, cz = pz + p.uz * s, t = (cx - qx) * q.ux + (cz - qz) * q.uz
    const want = Math.min(6, Math.max(2.2, Math.min(p.h, q.h) * 1.35)), k = Math.tan(gap / 2)
    const reach = Math.min(want / k, 7, p.l - s - 0.5, q.l - t - 0.5), r = reach * k
    if (reach < 0.4 || r < 0.8) return
    const far = r / Math.sin(gap / 2), mid = p.a + gap / 2, ox = cx + Math.cos(mid) * far, oz = cz + Math.sin(mid) * far
    const a0 = Math.atan2(cz + p.uz * reach - oz, cx + p.ux * reach - ox)
    let a1 = Math.atan2(cz + q.uz * reach - oz, cx + q.ux * reach - ox)
    while (a1 - a0 > Math.PI) a1 -= Math.PI * 2
    while (a0 - a1 > Math.PI) a1 += Math.PI * 2
    const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 0.2))
    for (const [R, put] of [[r, fn], [r + gutter, inner]] as const) for (let i = 0; i < n; i++) {
      const u = a0 + ((a1 - a0) * i) / n, v = a0 + ((a1 - a0) * (i + 1)) / n
      put([cx, cz, ox + Math.cos(u) * R, oz + Math.sin(u) * R, ox + Math.cos(v) * R, oz + Math.sin(v) * R])
    }
  })
}

interface End { vertex: number; x: number; z: number; nx: number; nz: number; length: number; dropped: boolean }
interface Join { before?: End; after?: End; ambiguous?: boolean }

// Keep the roll inside the toe. At the cut (offset zero) the stone must already
// be above the pavement depth sheet, or a strip of paving shows through it.
const TOE = -0.012, SHOULDER = -0.011, LIP = 0.001
type Row = [offset: number, height: number, out: number, up: number, across: number, tone: number, tilt: number]

/** Local mineral variation, stable across rebuilds and independent of edge order. */
function grain(x: number, z: number) {
  let h = Math.imul(Math.round(x * 1000), 374761393) + Math.imul(Math.round(z * 1000), 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Kerb stones: an upright face with a worn, rounded edge and a flat top, or a sloping stone where a drive comes in. */
export class Kerbs {
  private p: number[] = []; private n: number[] = []; private c: number[] = []; private k: number[] = []; private i: number[] = []
  private joins = new Map<string, Join>()
  constructor(private s: KerbStyle) {}
  private endpoint(side: 'before' | 'after', end: End) {
    // Intersections computed on different edges can differ by roundoff. Leave open tile ends square.
    const key = `${Math.round(end.x * 1e6)},${Math.round(end.z * 1e6)}`
    let join = this.joins.get(key)
    if (!join) this.joins.set(key, join = {})
    if (join[side]) join.ambiguous = true // separate outlines touching at one point
    join[side] = end
  }
  private join(a: End, b: End) {
    const vx = a.nx + b.nx, vz = a.nz + b.nz, m = Math.hypot(vx, vz)
    if (m < EPS) return
    const mx = vx / m, mz = vz / m, cos = m / 2, sin = a.nx * mz - a.nz * mx
    const reach = 0.49 * Math.min(a.length, b.length)
    // Intersect corresponding offsets on the bisector. Taper at needles, or where the
    // inside of a bend would eat through the adjoining stone and reverse its triangles.
    const scale = (offset: number) => Math.min(1 / cos, 3, offset * sin < 0 ? reach / Math.abs(offset * sin) : Infinity)
    const top = scale(this.s.wide), toe = scale(a.dropped || b.dropped ? -0.42 : TOE)
    const { x, z } = a
    for (const end of [a, b]) {
      const offsets = end.dropped ? [-0.42 * toe, 0, 0, this.s.wide * top]
        : [TOE * toe, SHOULDER * toe, LIP * Math.min(toe, top), this.s.wide * top]
      for (let row = 0; row < 4; row++) {
        const q = 3 * (end.vertex + 2 * row), d = offsets[row]
        this.p[q] = x + d * mx; this.p[q + 2] = z + d * mz
      }
    }
    if (a.dropped !== b.dropped) {
      // Fill the exposed cheek at the end of a ramp without flattening its sloping face.
      const d = a.dropped ? a.vertex : b.vertex, r = a.dropped ? b.vertex : a.vertex
      const base = this.p.length / 3, sign = a.dropped ? 1 : -1
      for (const v of [d, r, r + 2, r + 4, d + 2]) {
        const q = 3 * v, y = this.p[q + 1]
        this.p.push(this.p[q], y, this.p[q + 2]); this.n.push(sign * mz, 0, -sign * mx); this.c.push(...this.s.color)
        this.k.push((this.p[q] - x) * mx + (this.p[q + 2] - z) * mz, y + STEP, this.s.layer, this.s.stone)
      }
      for (const k of (a.dropped ? [0, 2, 1, 0, 4, 2, 4, 3, 2] : [0, 1, 2, 0, 2, 4, 4, 2, 3])) this.i.push(base + k)
    }
  }
  piece(ax: number, az: number, bx: number, bz: number, nx: number, nz: number, dropped: boolean, painted = true) {
    const { s } = this, l = Math.hypot(bx - ax, bz - az)
    if (l <= EPS) return
    const ux = (bx - ax) / l, uz = (bz - az) / l, u = ax * ux + az * uz
    const finish = (dropped || !painted ? 0 : s.paint) * 16 + s.stone
    const vertex = (x: number, z: number, a: number, [o, y, out, up, v, tone, tilt]: Row) => {
      const inv = 1 / Math.hypot(out, up, tilt)
      this.p.push(x + nx * o, y, z + nz * o)
      this.n.push((nx * out + ux * tilt) * inv, up * inv, (nz * out + uz * tilt) * inv)
      this.c.push(s.color[0] * tone, s.color[1] * tone, s.color[2] * tone)
      this.k.push(a, v, s.layer, finish)
    }
    const profile = (x: number, z: number): Row[] => {
      if (dropped) return [
        [-0.42, -STEP + 0.003, -0.24, 0.97, 0, 1, 0], [0, 0.004, -0.24, 0.97, 0.44, 1, 0],
        [0, 0.004, 0, 1, 0.44, 1, 0], [s.wide, 0.004, 0, 1, 0.44 + s.wide, 1, 0],
      ]
      const g = grain(x, z), tilt = (g - 0.5) * 0.1
      // The material replaces mineral colour with paint where intact. Leave
      // the exposed aggregate darker at the damp foot and in broken corners.
      return [
        [TOE, -STEP - 0.01, -1, 0.01, 0, 0.5 + 0.16 * g, 0],
        [SHOULDER, -0.013, -1, 0.06 + 0.1 * g, 0.105, 0.94, tilt],
        [LIP, 0.004, -0.05 - 0.09 * g, 1, 0.128, 1, -tilt],
        [s.wide, 0.004, 0, 1, 0.128 + s.wide - LIP, 0.77 + 0.11 * g, 0],
      ]
    }
    const b = this.p.length / 3, left = profile(ax, az), right = profile(bx, bz)
    this.endpoint('after', { vertex: b, x: ax, z: az, nx, nz, length: l, dropped })
    this.endpoint('before', { vertex: b + 1, x: bx, z: bz, nx, nz, length: l, dropped })
    for (let r = 0; r < 4; r++) {
      vertex(ax, az, u, left[r]); vertex(bx, bz, u + l, right[r])
    }
    const quad = (q: number) => this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3)
    if (dropped || l < Math.max(3, 3 * s.stone)) {
      quad(b); if (!dropped) quad(b + 2)
    } else {
      // Round the long edges and take a bite out of the shoulder at a course
      // joint. Only three interior vertices, regardless of street length. The
      // two highlights either side of the break share a tangent along the roll.
      const t = Math.round((u + l / 2) / s.stone) * s.stone - u
      const g = grain(ax + ux * t, az + uz * t), span = 0.032 + 0.052 * g
      const at = (d: number, row: Row) => vertex(ax + ux * d, az + uz * d, u + d, row)
      const nick = b + 8, a = nick + 1, c = nick + 2
      at(t, [-0.0095 + 0.002 * g, -0.017 - 0.006 * g, -1, 0.25 + 0.14 * g, 0.101 - 0.006 * g, 0.68, (g - 0.5) * 0.15])
      const roll: Row = [-0.0065, 0.0005, -0.78 + 0.14 * g, 0.76, 0.115, 0.94, 0]
      at(t - span, roll); at(t + span, roll)
      // Split the front and bevel together. Leave both mitres, the buried
      // toe and the flat cap untouched so adjacent stones still meet exactly.
      this.i.push(b, b + 1, nick, b, nick, b + 2, nick, b + 1, b + 3)
      this.i.push(b + 2, nick, a, nick, c, a, nick, b + 3, c)
      this.i.push(b + 2, a, b + 4, b + 3, b + 5, c, b + 4, a, b + 5, a, c, b + 5)
    }
    quad(b + 4)
  }
  done(): KerbData {
    for (const { before, after, ambiguous } of this.joins.values()) if (before && after && !ambiguous) this.join(before, after)
    this.joins.clear()
    return { position: new Float32Array(this.p), normal: new Float32Array(this.n), color: new Float32Array(this.c), kerb: new Float32Array(this.k), index: new Uint32Array(this.i) }
  }
}
