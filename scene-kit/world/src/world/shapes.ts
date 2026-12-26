import earcut from 'earcut'
import type { FacadePart, Facades, Flat, Solid } from './types'

/** Rings are flat [x0,y0,x1,y1,...] without a repeated closing point. */
export type Ring = number[]
export type RGB = [number, number, number]

/** Ground finish: a surface layer (see SURFACES in src/textures/surfaces.ts) or one of the plain ones below zero. */
export const enum Kind { Plain = -1, Paint = -2, Kerb = -3, Asphalt = 0, AsphaltOld = 1, Paver = 2, Brick = 3, Grass = 4, Earth = 5, Cobble = 6, Meadow = 22, Forest = 23, Sand = 24, Ballast = 25, Court = 26, ConcreteRoad = 27 }

const srgb = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
/** sRGB hex to the linear working colour space used by vertex colours. */
export const rgb = (hex: number): RGB => [srgb((hex >> 16) / 255), srgb(((hex >> 8) & 255) / 255), srgb((hex & 255) / 255)]
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k]

export function ringArea(r: Ring) {
  let a = 0
  for (let i = 0, n = r.length; i < n; i += 2) {
    const j = (i + 2) % n
    a += r[i] * r[j + 1] - r[j] * r[i + 1]
  }
  return a / 2
}

export function reverseRing(r: Ring) {
  const o: Ring = []
  for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1])
  return o
}

export function inRing(r: ArrayLike<number>, x: number, y: number) {
  let c = false
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c
  }
  return c
}

/** Squared distance to a clipped pool including its closing edge. Long
 * straight banks can run past a camera with no vertex anywhere nearby. */
export function poolDistanceSq(r: Float32Array, x: number, z: number) {
  if (inRing(r, x, z)) return 0
  let best = Infinity
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const dx = r[i] - r[j], dz = r[i+1] - r[j+1], vx = x - r[j], vz = z - r[j+1]
    const len = dx*dx + dz*dz
    const t = len ? Math.max(0, Math.min(1, (vx*dx + vz*dz) / len)) : 0
    best = Math.min(best, (vx - t*dx)**2 + (vz - t*dz)**2)
  }
  return best
}
export const inPoly = (rings: Ring[], x: number, y: number) => {
  if (!inRing(rings[0], x, y)) return false
  for (let i = 1; i < rings.length; i++) if (inRing(rings[i], x, y)) return false
  return true
}

/** Sutherland-Hodgman against an axis-aligned box. */
export function clipRing(r: Ring, x0: number, y0: number, x1: number, y1: number): Ring {
  const pass = (src: Ring, axis: 0 | 1, lim: number, keepLess: boolean) => {
    const out: Ring = []
    const n = src.length
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n
      const a = src[i + axis], b = src[j + axis]
      const ina = keepLess ? a <= lim : a >= lim
      const inb = keepLess ? b <= lim : b >= lim
      if (ina) out.push(src[i], src[i + 1])
      if (ina !== inb) {
        const t = (lim - a) / (b - a)
        const o = src[i + 1 - axis] + t * (src[j + 1 - axis] - src[i + 1 - axis])
        axis === 0 ? out.push(lim, o) : out.push(o, lim)
      }
    }
    return out
  }
  let o = pass(r, 0, x0, false)
  if (o.length) o = pass(o, 0, x1, true)
  if (o.length) o = pass(o, 1, y0, false)
  if (o.length) o = pass(o, 1, y1, true)
  return o.length >= 6 ? o : []
}

/** Clip a polyline to a box, returning the pieces inside with their distance along the original line. */
export function clipLine(p: number[], x0: number, y0: number, x1: number, y1: number) {
  const out: { pts: number[]; start: number }[] = []
  let cur: { pts: number[]; start: number } | null = null
  let dist = 0
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3]
    const dx = bx - ax, dy = by - ay
    let t0 = 0, t1 = 1, ok = true
    for (const [q, d] of [[ax - x0, -dx], [x1 - ax, dx], [ay - y0, -dy], [y1 - ay, dy]]) {
      if (d === 0) { if (q < 0) ok = false }
      else if (d < 0) t0 = Math.max(t0, q / d)
      else t1 = Math.min(t1, q / d)
    }
    const len = Math.hypot(dx, dy)
    if (ok && t0 < t1) {
      if (!cur || t0 > 0) out.push((cur = { pts: [ax + dx * t0, ay + dy * t0], start: dist + len * t0 }))
      cur.pts.push(ax + dx * t1, ay + dy * t1)
      if (t1 < 1) cur = null
    } else cur = null
    dist += len
  }
  return out
}

/** Drop duplicate and nearly collinear points left over from tile quantisation. */
export function cleanRing(r: Ring, eps = 0.12): Ring {
  const pts: Ring = []
  for (let i = 0; i < r.length; i += 2) {
    const n = pts.length
    if (n && Math.hypot(r[i] - pts[n - 2], r[i + 1] - pts[n - 1]) < eps) continue
    pts.push(r[i], r[i + 1])
  }
  while (pts.length > 2 && Math.hypot(pts[0] - pts[pts.length - 2], pts[1] - pts[pts.length - 1]) < eps) pts.length -= 2
  for (let i = 0; i < pts.length && pts.length > 6;) {
    const n = pts.length, h = (i + n - 2) % n, j = (i + 2) % n
    const ex = pts[j] - pts[h], ey = pts[j + 1] - pts[h + 1], l = Math.hypot(ex, ey) || 1
    const d = Math.abs((pts[i] - pts[h]) * ey - (pts[i + 1] - pts[h + 1]) * ex) / l
    if (d < eps) pts.splice(i, 2)
    else i += 2
  }
  return pts
}

/** Ground-plane geometry at y = 0 (or a fixed y); drawn painter-style without depth. */
export class FlatBuilder {
  p: number[] = []; c: number[] = []; k: number[] = []; i: number[] = []; t: number[] = []
  /** While set, slabs all lie in this direction whatever way a piece runs, and carry on from block to block: x, z is where this block starts. */
  grain: { ux: number; uz: number; x: number; z: number } | null = null
  constructor(private y = 0) {}
  /** u runs along the street or slab rows, v across, in metres */
  private v(x: number, z: number, c: RGB, k: number, u: number, v: number) {
    if (this.grain) { const { ux, uz } = this.grain, X = x + this.grain.x, Z = z + this.grain.z; u = X * ux + Z * uz; v = Z * ux - X * uz }
    this.p.push(x, this.y, z); this.c.push(c[0], c[1], c[2]); this.k.push(k); this.t.push(u, v)
    return this.k.length - 1
  }
  poly(rings: Ring[], c: RGB, k: number, angle = 0) {
    const flat: number[] = [], holes: number[] = [], ux = Math.cos(angle), uz = Math.sin(angle)
    for (const r of rings) {
      if (flat.length) holes.push(flat.length / 2)
      for (const v of r) flat.push(v)
    }
    const tri = earcut(flat, holes)
    const b = this.k.length
    for (let i = 0; i < flat.length; i += 2) this.v(flat[i], flat[i + 1], c, k, flat[i] * ux + flat[i + 1] * uz, flat[i + 1] * ux - flat[i] * uz)
    for (const t of tri) this.i.push(b + t)
  }
  /** Strip from a to b, w wide. s is the distance along the street at a, so slabs carry on from piece to piece. */
  quad(ax: number, az: number, bx: number, bz: number, w: number, c: RGB, k: number, s = 0) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
    if (l < 1e-4) return
    const h = w / 2, nx = (-dz / l) * h, nz = (dx / l) * h
    const b = this.v(ax + nx, az + nz, c, k, s, h)
    this.v(ax - nx, az - nz, c, k, s, -h); this.v(bx - nx, bz - nz, c, k, s + l, -h); this.v(bx + nx, bz + nz, c, k, s + l, h)
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  /** ux, uz: direction of the street here; s: distance along it at the centre. */
  disc(x: number, z: number, r: number, c: RGB, k: number, ux = 1, uz = 0, s = 0, n = 12) {
    const at = (dx: number, dz: number) => this.v(x + dx, z + dz, c, k, s + dx * ux + dz * uz, dz * ux - dx * uz)
    const b = at(0, 0)
    for (let i = 0; i < n; i++) at(Math.cos((i / n) * 6.28318) * r, Math.sin((i / n) * 6.28318) * r)
    for (let i = 0; i < n; i++) this.i.push(b, b + 1 + i, b + 1 + ((i + 1) % n))
  }
  /** Quads plus discs at bends and ends. Overlap is invisible because layers paint flat. */
  ribbon(p: number[], w: number, c: RGB, k: number, caps = true, start = 0) {
    const n = p.length
    let s = start
    for (let i = 0; i + 3 < n; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz)
      if (l < 1e-4) continue
      const bend = i > 0 && Math.abs(Math.sin((Math.atan2(dz, dx) - Math.atan2(p[i + 1] - p[i - 1], p[i] - p[i - 2])) / 2)) >= 0.02
      if ((i === 0 && caps) || bend) this.disc(p[i], p[i + 1], w / 2, c, k, dx / l, dz / l, s)
      this.quad(p[i], p[i + 1], p[i + 2], p[i + 3], w, c, k, s)
      s += l
      if (i + 5 > n && caps) this.disc(p[i + 2], p[i + 3], w / 2, c, k, dx / l, dz / l, s)
    }
  }
  done(): Flat {
    const n = this.k.length, color = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) color[i * 4 + j] = Math.round(Math.sqrt(Math.min(1, Math.max(0, this.c[i * 3 + j]))) * 255)
    return { position: new Float32Array(this.p), color, kind: new Int8Array(this.k), uv: new Float32Array(this.t), index: new Uint32Array(this.i) }
  }
}

/** What the ground is like, cell by cell: used to stop at walls and water and to grow grass. */
export const enum Cell { Open = 0, Solid = 1, Water = 2, Grass = 3, /** Added to any of these where the ground lies as low as the carriageway */ Low = 8 }
export const CELLS = 1024

/** Square raster of one block. Later shapes paint over earlier ones, like the ground itself. */
export class Raster {
  readonly d = new Uint8Array(CELLS * CELLS)
  constructor(private size: number) {}
  private tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, v: number) {
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(CELLS - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5
      let lo = Infinity, hi = -Infinity
      const cut = (x0: number, z0: number, x1: number, z1: number) => { if (z0 > py !== z1 > py) { const x = x0 + ((py - z0) / (z1 - z0)) * (x1 - x0); if (x < lo) lo = x; if (x > hi) hi = x } }
      cut(ax, ay, bx, by); cut(bx, by, cx, cy); cut(cx, cy, ax, ay)
      const a = Math.max(0, Math.ceil(lo - 0.5)), b = Math.min(CELLS - 1, Math.floor(hi - 0.5))
      if (a <= b) this.d.fill(v, y * CELLS + a, y * CELLS + b + 1)
    }
  }
  flat(f: FlatBuilder, value: (kind: number) => number) {
    const k = CELLS / this.size, { p, i } = f
    for (let t = 0; t < i.length; t += 3) {
      const a = i[t], b = i[t + 1], c = i[t + 2], v = value(f.k[a])
      if (v >= 0) this.tri(p[a * 3] * k, p[a * 3 + 2] * k, p[b * 3] * k, p[b * 3 + 2] * k, p[c * 3] * k, p[c * 3 + 2] * k, v)
    }
  }
  poly(rings: Ring[], v: number) {
    const f = new FlatBuilder()
    f.poly(rings, [0, 0, 0], 0)
    this.flat(f, () => v)
  }
}

export class SolidBuilder {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = []
  get count() { return this.p.length / 3 }
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(c[0], c[1], c[2])
    return this.count - 1
  }
  /** Vertical wall a→b whose outward side is on the left hand when y is up and z points at you. */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, c: RGB, c0: RGB = c) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1
    const nx = dz / l, nz = -dx / l
    const b = this.vert(ax, y0, az, nx, 0, nz, c0)
    this.vert(bx, y0, bz, nx, 0, nz, c0); this.vert(bx, y1, bz, nx, 0, nz, c); this.vert(ax, y1, az, nx, 0, nz, c)
    this.i.push(b, b + 3, b + 2, b, b + 2, b + 1)
    return b
  }
  /** Box running from a to b with thickness w. */
  beam(ax: number, az: number, bx: number, bz: number, w: number, y0: number, y1: number, c: RGB) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz)
    if (l < 1e-3) return
    const nx = (dz / l) * (w / 2), nz = (-dx / l) * (w / 2)
    this.wall(ax + nx, az + nz, bx + nx, bz + nz, y0, y1, c)
    this.wall(bx - nx, bz - nz, ax - nx, az - nz, y0, y1, c)
    this.wall(bx + nx, bz + nz, bx - nx, bz - nz, y0, y1, c)
    this.wall(ax - nx, az - nz, ax + nx, az + nz, y0, y1, c)
    const b = this.vert(ax + nx, y1, az + nz, 0, 1, 0, c)
    this.vert(bx + nx, y1, bz + nz, 0, 1, 0, c); this.vert(bx - nx, y1, bz - nz, 0, 1, 0, c); this.vert(ax - nx, y1, az - nz, 0, 1, 0, c)
    this.i.push(b, b + 3, b + 2, b, b + 2, b + 1)
  }
  railing(ax: number, az: number, bx: number, bz: number, h: number, c: RGB, gap = 1.9) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / gap))
    const ux = (bx - ax) / l, uz = (bz - az) / l
    this.beam(ax, az, bx, bz, 0.06, h - 0.06, h, c)
    this.beam(ax, az, bx, bz, 0.035, h * 0.52, h * 0.52 + 0.035, c)
    for (let i = 0; i <= n; i++) {
      const x = ax + ux * (l * i) / n, z = az + uz * (l * i) / n
      this.beam(x - ux * 0.03, z - uz * 0.03, x + ux * 0.03, z + uz * 0.03, 0.06, 0, h, c)
    }
  }
  solid(): Solid {
    return { position: new Float32Array(this.p), normal: new Float32Array(this.n), color: new Float32Array(this.c), index: new Uint32Array(this.i) }
  }
}

/** What a building face is made of. 0 and up are window walls: 0 homes, 1 offices, +2 with shops on the ground floor. */
export const enum Skin {
  /** Surface layer in metres, weathered like a wall */ Wall = -1,
  /** Surface layer in metres, weathered like a roof; v runs up the slope */ Roof = -2,
  /** Surface layer projected from above, for flat roofs and tops */ Top = -3,
  /** Painted or bare metal in the vertex colour, no texture */ Metal = -4,
  /** One window, door or shopfront filling the whole face */ Opening = -5,
  /** Painted timber or plaster trim in the vertex colour, matt, no texture */ Trim = -6,
  /** Canvas and cloth; surface 1 adds pale stripes across u */ Cloth = -7,
  /** Dark glossy panes; surface 1 is a solar panel, 2 a lamp that shines after dark */ Glass = -8,
}
export type P3 = [number, number, number]

/** How one run of wall is divided. Counts are small whole numbers; `open`, `door` and `shop` are opening layers. */
export interface Bays {
  /** windows side by side; 0 leaves the wall blank */ bays: number
  floors: number
  /** height of the shop floor, 0 without shops */ ground: number
  /** which bay on the ground floor has the front door, -1 for none */ doorAt: number
  open: number; door: number; shop: number
  /** metres the windows sit back from the face of the wall */ reveal?: number
}
export const NO_BAYS: Bays = { bays: 0, floors: 1, ground: 0, doorAt: -1, open: 0, door: 0, shop: 0 }

/**
 * Geometry for the shared building material (src/world/facade.ts).
 * facade = metres along the face, metres up the face, face length, face height. The rest is packed into bytes.
 */
/** Blocks are cut into this many squares each way, so that buildings out of sight can be left out. */
export const SQUARES = 8

export class FacadeBuilder extends SolidBuilder {
  // Written straight into its packed form: these lists get millions of numbers long, and plain arrays took most of the time.
  private room = 2048; private at0 = 0; private at1 = 0
  private pos = new Float32Array(6144); private nor = new Int8Array(8192); private col = new Uint8Array(8192); private fac = new Float32Array(8192)
  private ba = new Uint8Array(8192); private bb = new Uint8Array(8192); private be = new Uint8Array(8192)
  /** The last colour and its bytes, because neighbours mostly share it */ private red = -1; private green = -1; private blue = -1; private r8 = 0; private g8 = 0; private b8 = 0
  /** Where in the index list a new part starts, and which */
  private cuts: [number, number][] = [[0, 0]]
  /** The block is cut into `squares` x `squares` parts, so that what is far off or out of view can be skipped. */
  constructor(private squares = 1) { super() }
  /** What follows stands here, as shares 0..1 of the block. */
  at(u: number, v: number) {
    const k = (t: number) => Math.max(0, Math.min(this.squares - 1, Math.floor(t * this.squares))), key = k(v) * this.squares + k(u), l = this.cuts[this.cuts.length - 1]
    if (l[1] === key) return
    if (l[0] === this.i.length) l[1] = key; else this.cuts.push([this.i.length, key])
  }
  override get count() { return this.at0 }
  private grow() {
    this.room *= 2
    const wide = <T extends Float32Array | Int8Array | Uint8Array>(o: T): T => { const t = new (o.constructor as new (n: number) => T)(o.length * 2); t.set(o); return t }
    this.pos = wide(this.pos); this.nor = wide(this.nor); this.col = wide(this.col); this.fac = wide(this.fac); this.ba = wide(this.ba); this.bb = wide(this.bb); this.be = wide(this.be)
  }
  override vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB) {
    const k = this.at0++
    if (k === this.room) this.grow()
    const p = this.pos, n = this.nor, o = this.col, a = k * 3, b = k * 4
    p[a] = x; p[a + 1] = y; p[a + 2] = z
    n[b] = Math.round(nx * 127); n[b + 1] = Math.round(ny * 127); n[b + 2] = Math.round(nz * 127)
    if (c[0] !== this.red || c[1] !== this.green || c[2] !== this.blue) {
      // Square root keeps dark colours smooth in eight bits; the shader squares it again.
      const eight = (v: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, v))) * 255)
      this.r8 = eight((this.red = c[0])); this.g8 = eight((this.green = c[1])); this.b8 = eight((this.blue = c[2]))
    }
    o[b] = this.r8; o[b + 1] = this.g8; o[b + 2] = this.b8
    return k
  }
  /** Belongs to the corners in the order they were made. */
  meta(u: number, v: number, len: number, h: number, kind: number, seed: number, surface = 0, opening = 0, bays: Bays = NO_BAYS) {
    const k = this.at1++ * 4, f = this.fac, a = this.ba
    f[k] = u; f[k + 1] = v; f[k + 2] = len; f[k + 3] = h
    a[k] = kind + 8; a[k + 1] = Math.round(seed * 255); a[k + 2] = surface; a[k + 3] = kind < 0 ? opening : bays.open
    if (bays === NO_BAYS) { this.bb[k + 1] = 1; return }
    const b = this.bb, e = this.be
    b[k] = Math.min(255, bays.bays); b[k + 1] = Math.min(255, bays.floors); b[k + 2] = bays.door; b[k + 3] = bays.shop
    e[k] = Math.min(255, Math.round(bays.ground * 20)); e[k + 1] = Math.min(255, bays.doorAt + 1); e[k + 2] = Math.min(255, Math.round((bays.reveal ?? 0) * 500))
  }
  /** Wall with windows from a to b (outside on the left when y points at you). u0 and len place it within a longer run. */
  windows(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, c: RGB, kind: number, seed: number, surface: number, plan: Bays, u0 = 0, len = Math.hypot(bx - ax, bz - az)) {
    const l = Math.hypot(bx - ax, bz - az), h = y1 - y0
    this.wall(ax, az, bx, bz, y0, y1, c)
    this.meta(u0, 0, len, h, kind, seed, surface, 0, plan); this.meta(u0 + l, 0, len, h, kind, seed, surface, 0, plan)
    this.meta(u0 + l, h, len, h, kind, seed, surface, 0, plan); this.meta(u0, h, len, h, kind, seed, surface, 0, plan)
  }
  /** Flat face from corners in order round its outline, counter-clockwise seen from outside, starting bottom left. */
  face(pts: P3[], c: RGB, skin: Skin, surface = 0, seed = 0, opening = 0) {
    const [a, b] = pts, n = [0, 0, 0]
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length]
      n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1])
    }
    const l = Math.hypot(n[0], n[1], n[2])
    if (l < 1e-9) return
    const N = n.map((v) => v / l), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], el = Math.hypot(e[0], e[1], e[2]) || 1
    const U = e.map((v) => v / el), V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]]
    const uv = pts.map((p) => { const d = [p[0] - a[0], p[1] - a[1], p[2] - a[2]]; return [d[0] * U[0] + d[1] * U[1] + d[2] * U[2], d[0] * V[0] + d[1] * V[1] + d[2] * V[2]] })
    const h = Math.max(...uv.map((t) => t[1])), i0 = this.count
    pts.forEach((p, i) => { this.vert(p[0], p[1], p[2], N[0], N[1], N[2], c); this.meta(uv[i][0], uv[i][1], el, h, skin, seed, surface, opening) })
    for (let i = 1; i + 1 < pts.length; i++) this.i.push(i0, i0 + i, i0 + i + 1)
  }
  /**
   * Box standing on y0. x, z is the centre of its footprint, ux, uz the direction of its width.
   * Give the top or bottom its own finish by calling `face` as well; `bottom` closes the underside.
   */
  block(x: number, z: number, ux: number, uz: number, w: number, d: number, y0: number, y1: number, c: RGB, skin: Skin, surface = 0, seed = 0, bottom = false) {
    const a = w / 2, b = d / 2, vx = -uz, vz = ux
    const P = (s: number, t: number, y: number): P3 => [x + ux * a * s + vx * b * t, y, z + uz * a * s + vz * b * t]
    this.face([P(-1, 1, y0), P(1, 1, y0), P(1, 1, y1), P(-1, 1, y1)], c, skin, surface, seed)
    this.face([P(1, -1, y0), P(-1, -1, y0), P(-1, -1, y1), P(1, -1, y1)], c, skin, surface, seed)
    this.face([P(1, 1, y0), P(1, -1, y0), P(1, -1, y1), P(1, 1, y1)], c, skin, surface, seed)
    this.face([P(-1, -1, y0), P(-1, 1, y0), P(-1, 1, y1), P(-1, -1, y1)], c, skin, surface, seed)
    this.face([P(-1, 1, y1), P(1, 1, y1), P(1, -1, y1), P(-1, -1, y1)], c, skin, surface, seed)
    if (bottom) this.face([P(-1, -1, y0), P(1, -1, y0), P(1, 1, y0), P(-1, 1, y0)], c, skin, surface, seed)
  }
  facades(): Facades {
    const n = this.count, P = this.pos
    // Sort the index list by part, so that each part is one range of it.
    const index = new Uint32Array(this.i.length), parts: FacadePart[] = []
    let at = 0
    for (let key = 0; key < this.squares ** 2; key++) {
      const start = at, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
      this.cuts.forEach(([from, k], q) => {
        if (k !== key) return
        for (let j = from, to = this.cuts[q + 1]?.[0] ?? this.i.length; j < to; j++) {
          const v = (index[at++] = this.i[j])
          for (let d = 0; d < 3; d++) { const t = P[v * 3 + d]; if (t < lo[d]) lo[d] = t; if (t > hi[d]) hi[d] = t }
        }
      })
      if (at > start) parts.push({ start, count: at - start, ball: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2], box: [lo[0], lo[2], hi[0], hi[2], hi[1]] })
    }
    return { position: P.slice(0, n * 3), normal: this.nor.slice(0, n * 4), color: this.col.slice(0, n * 4), facade: this.fac.slice(0, n * 4), a: this.ba.slice(0, n * 4), b: this.bb.slice(0, n * 4), e: this.be.slice(0, n * 4), index, parts }
  }
}

/** Smallest-area bounding rectangle aligned with one of the ring's edges. */
export function orientedBox(r: Ring) {
  let best = { area: Infinity, cx: 0, cz: 0, ux: 1, uz: 0, hl: 0, hw: 0 }
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length
    const dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], l = Math.hypot(dx, dz)
    if (l < 0.8) continue
    const ux = dx / l, uz = dz / l
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity
    for (let k = 0; k < r.length; k += 2) {
      const a = r[k] * ux + r[k + 1] * uz, b = -r[k] * uz + r[k + 1] * ux
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b)
    }
    const area = (a1 - a0) * (b1 - b0)
    if (area >= best.area) continue
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2
    best = { area, cx: ca * ux - cb * uz, cz: ca * uz + cb * ux, ux, uz, hl: (a1 - a0) / 2, hw: (b1 - b0) / 2 }
  }
  if (best.hw > best.hl) best = { ...best, ux: -best.uz, uz: best.ux, hl: best.hw, hw: best.hl }
  return best
}

export function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0
  const x = ax + dx * t, z = az + dz * t
  return { d: Math.hypot(px - x, pz - z), t, x, z }
}

/** Uniform grid over line segments, for "what is near this point" queries. */
export class SegGrid<T extends { ax: number; az: number; bx: number; bz: number }> {
  private cells = new Map<number, T[]>()
  constructor(private cell = 24) {}
  private key(i: number, j: number) { return (i + 5000) * 20000 + j + 5000 }
  add(s: T) {
    const c = this.cell
    const n = Math.max(1, Math.ceil(Math.hypot(s.bx - s.ax, s.bz - s.az) / (c * 0.5)))
    const seen = new Set<number>()
    for (let i = 0; i <= n; i++) {
      const k = this.key(Math.floor((s.ax + ((s.bx - s.ax) * i) / n) / c), Math.floor((s.az + ((s.bz - s.az) * i) / n) / c))
      if (seen.has(k)) continue
      seen.add(k)
      const l = this.cells.get(k)
      l ? l.push(s) : this.cells.set(k, [s])
    }
  }
  near(x: number, z: number, r: number) {
    const c = this.cell, out = new Set<T>()
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++)
      for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++)
        for (const s of this.cells.get(this.key(i, j)) ?? []) out.add(s)
    return out
  }
}
