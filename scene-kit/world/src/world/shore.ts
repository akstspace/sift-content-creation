// Quay walls and banks, made in the web worker: plain arrays only, no Three.js.

/** One piece of the water's outline. nx, nz points towards the water. */
export interface Edge { ax: number; az: number; bx: number; bz: number; nx: number; nz: number }
/** Winding is the sign of the signed XZ area, reversed on holes. */
export function waterEdge(ax: number, az: number, bx: number, bz: number, winding: number): Edge {
  const s = winding / Math.hypot(bx - ax, bz - az)
  return { ax, az, bx, bz, nx: (az - bz) * s, nz: (bx - ax) * s }
}
export interface ShoreOpts {
  seed: number
  /** a muddy bank instead of a wall */
  natural: boolean
  inWater(x: number, z: number): boolean
  /** true where a bridge or a road covers the edge: nothing may stick out of the ground there */
  covered?(x: number, z: number): boolean
  /** What walls are built of here, see shoreStyle; brick if left out */
  style?: ShoreStyle
  /** Outer edges of bridge decks over the water, cut into pieces of a few metres; nx, nz points away from the deck */
  spans?: Edge[]
  /** Bridges have a wall of stone along the edge instead of a railing */ parapet?: boolean
  /** Warm water without fallen leaves and moss: palms and dust instead of lindens and rain */ dry?: boolean
}
/** brick: Dutch and English canals. ashlar: large pale blocks. rubble: rough boulders. concrete: modern walls with a steel edge. */
export type ShoreStyle = 'brick' | 'ashlar' | 'rubble' | 'concrete'
/** The usual quay of a country (two letters, any case), and whether its bridges have stone parapets, so that no railing is needed. */
export function shoreStyle(code: string): { style: ShoreStyle; parapet: boolean; dry: boolean } {
  code = code.toLowerCase()
  const style: ShoreStyle = ['fr', 'it', 'es', 'in', 'gr', 'de'].includes(code) ? 'ashlar' : ['jp', 'tr', 'cn'].includes(code) ? 'rubble' : ['us', 'th', 'ae', 'br', 'mx', 'ke'].includes(code) ? 'concrete' : 'brick'
  return { style, parapet: ['fr', 'it', 'es', 'gr', 'tr', 'cn', 'gb', 'in'].includes(code), dry: ['ae', 'in', 'th', 'mx', 'br', 'gr', 'ke'].includes(code) }
}
export interface ShoreData {
  /** For the `quay` material: attributes as in src/meshes/kit.ts, but surf.w of 1 or more is metres along the wall. */
  quay: { position: Float32Array; normal: Float32Array; color: Float32Array; surf: Float32Array; index: Uint32Array }
  /** For the `lap` material: a ribbon on the water. uv.x metres along the shore, uv.y 0..1 from a wall, 2..3 from a bank. */
  lap: { position: Float32Array; uv: Float32Array; index: Uint32Array }
}

/** Places in SURFACES (src/textures/surfaces.ts), which cannot be loaded in the worker; a test keeps them equal. */
export const LAYER = { granite: 1, earth: 5, limestone: 12, concrete: 13, quay: 17, wood: 19, rust: 21 }
/** In surf.w, where walls have their metres: living things take no stains. */
const PLANT = 0.5
const LEVEL = -1.25, FOOT = -1.75, RIM = -0.16

type RGB = [number, number, number]
type P3 = [number, number, number]
interface Look { c: RGB; layer: number; rough: number; metal?: number }
const BRICK: Look = { c: [0.115, 0.069, 0.052], layer: LAYER.quay, rough: 0.82 }
const STONE: Look = { c: [0.2, 0.192, 0.17], layer: LAYER.granite, rough: 0.8 }
const JOINT: Look = { c: [0.035, 0.034, 0.026], layer: -1, rough: 0.95 }
const IRON: Look = { c: [0.045, 0.032, 0.026], layer: LAYER.rust, rough: 0.7, metal: 0.55 }
const TIMBER: Look = { c: [0.075, 0.058, 0.042], layer: LAYER.wood, rough: 0.85 }
const MUD: Look = { c: [0.085, 0.066, 0.042], layer: LAYER.earth, rough: 0.8 }
const CONCRETE: Look = { c: [0.21, 0.2, 0.182], layer: LAYER.concrete, rough: 0.9 }
/** Wall, edge stones and the depth of the edge for each way of building */
const STYLES: Record<ShoreStyle, { wall: Look; edge: Look; rows: number }> = {
  brick: { wall: BRICK, edge: STONE, rows: 0 }, ashlar: { wall: { c: [0.25, 0.225, 0.175], layer: LAYER.limestone, rough: 0.88 }, edge: { c: [0.31, 0.285, 0.235], layer: LAYER.limestone, rough: 0.85 }, rows: 3 },
  rubble: { wall: { c: [0.13, 0.125, 0.112], layer: LAYER.granite, rough: 0.9 }, edge: STONE, rows: 4 }, concrete: { wall: CONCRETE, edge: { ...CONCRETE, c: [0.26, 0.25, 0.23] }, rows: 0 },
}
const dim = (l: Look, k: number): Look => ({ ...l, c: [l.c[0] * k, l.c[1] * k, l.c[2] * k] })

const unit = (x: number, y: number, z: number): P3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l] }

class Out {
  p: number[] = []; n: number[] = []; c: number[] = []; s: number[] = []; i: number[] = []
  vert(p: P3, n: P3, l: Look, u = 0, k = 1) {
    this.p.push(...p); this.n.push(...n); this.c.push(l.c[0] * k, l.c[1] * k, l.c[2] * k); this.s.push(l.layer, l.rough, l.metal ?? 0, u)
    return this.p.length / 3 - 1
  }
  /** Four corners counter-clockwise, flat. u0 belongs to the first and last corner, u1 to the other two. */
  quad(a: P3, b: P3, c: P3, d: P3, l: Look, u0 = 0, u1 = 0, k: [number, number, number, number] = [1, 1, 1, 1]) {
    const n = unit((c[1] - a[1]) * (d[2] - b[2]) - (c[2] - a[2]) * (d[1] - b[1]), (c[2] - a[2]) * (d[0] - b[0]) - (c[0] - a[0]) * (d[2] - b[2]), (c[0] - a[0]) * (d[1] - b[1]) - (c[1] - a[1]) * (d[0] - b[0]))
    const o = this.vert(a, n, l, u0, k[0])
    this.vert(b, n, l, u1, k[1]); this.vert(c, n, l, u1, k[2]); this.vert(d, n, l, u0, k[3])
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
}

/** A run of connected edges, walked so that the water is always on the same side. */
class Chain {
  readonly at: number[] = [0]
  private miter: [number, number][] = []
  constructor(readonly edges: Edge[], readonly closed: boolean) {
    const n = edges.length
    edges.forEach((e, i) => this.at.push(this.at[i] + Math.hypot(e.bx - e.ax, e.bz - e.az)))
    for (let i = 0; i <= n; i++) {
      const p = edges[i - 1] ?? (closed ? edges[n - 1] : edges[i]), q = edges[i] ?? (closed ? edges[0] : p)
      // Offset both walls by the same distance and see where they meet; very sharp corners are cut short.
      const k = 1 / Math.max(0.35, 1 + p.nx * q.nx + p.nz * q.nz)
      this.miter.push([(p.nx + q.nx) * k, (p.nz + q.nz) * k])
    }
  }
  get length() { return this.at[this.edges.length] }
  /** How sharply the wall turns at corner i, as the sine of the angle. */
  bend(i: number) { const p = this.edges[i - 1], q = this.edges[i]; return Math.abs(p.nx * q.nz - p.nz * q.nx) + (p.nx * q.nx + p.nz * q.nz < 0 ? 1 : 0) }
  find(s: number) { let lo = 0, hi = this.edges.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.at[m] <= s) lo = m; else hi = m - 1 } return lo }
  /** Point at s metres along and d metres out over the water. */
  point(s: number, d: number, y: number): P3 {
    const i = this.find(s), e = this.edges[i], l = this.at[i + 1] - this.at[i], t = Math.min(1, Math.max(0, (s - this.at[i]) / l))
    // Straight out from the wall, except within reach of a corner, where offsets have to meet.
    const near = Math.abs(d) * 1.5 + 0.02, a = Math.max(0, 1 - (t * l) / near), b = Math.max(0, 1 - ((1 - t) * l) / near)
    const [mx, mz] = this.miter[i], [kx, kz] = this.miter[i + 1], w = Math.max(0, 1 - a - b), sum = a + b + w
    const nx = (e.nx * w + mx * a + kx * b) / sum, nz = (e.nz * w + mz * a + kz * b) / sum
    return [e.ax + (e.bx - e.ax) * t + nx * d, y, e.az + (e.bz - e.az) * t + nz * d]
  }
  /** Places to cut at: every real corner, and in between about every `step` metres. */
  cuts(step: number, rnd: () => number) {
    const out = [0]
    const fill = (to: number) => {
      const from = out[out.length - 1], n = Math.max(1, Math.round((to - from) / step))
      for (let i = 1; i < n; i++) out.push(from + ((to - from) * (i + (rnd() - 0.5) * 0.35)) / n)
      out.push(to)
    }
    for (let i = 1; i < this.edges.length; i++) if (this.bend(i) > 0.17 && this.at[i] - out[out.length - 1] > 0.05) fill(this.at[i])
    fill(this.length)
    return out
  }
}

function chains(edges: Edge[]) {
  // Seen from the water, a wall runs from left to right.
  const list = edges.filter((e) => Math.hypot(e.bx - e.ax, e.bz - e.az) > 0.02)
    .map((e) => ((e.bx - e.ax) * e.nz - (e.bz - e.az) * e.nx < 0 ? { ...e, ax: e.bx, az: e.bz, bx: e.ax, bz: e.az } : e))
  const key = (x: number, z: number) => `${Math.round(x * 50)},${Math.round(z * 50)}`
  const from = new Map<string, number>(), into = new Set<string>()
  list.forEach((e, i) => { from.set(key(e.ax, e.az), i); into.add(key(e.bx, e.bz)) })
  const used = new Set<number>(), out: Chain[] = []
  const walk = (start: number) => {
    const run: Edge[] = []
    let i: number | undefined = start
    while (i !== undefined && !used.has(i)) { used.add(i); run.push(list[i]); i = from.get(key(list[i].bx, list[i].bz)) }
    if (run.length) out.push(new Chain(run, i === start))
  }
  list.forEach((e, i) => { if (!into.has(key(e.ax, e.az))) walk(i) })
  list.forEach((_, i) => { if (!used.has(i)) walk(i) })
  return out
}

export function buildShore(edges: Edge[], opts: ShoreOpts): ShoreData {
  let h = (Math.imul((opts.seed * 1000003) | 0, 2654435761) ^ 0x9e3779b9) >>> 0 // whole numbers and fractions are both fine as a seed
  const rnd = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296 }
  const o = new Out(), lp: number[] = [], luv: number[] = [], li: number[] = []
  const covered = opts.covered ?? (() => false), style = opts.style ?? 'brick', { wall: WALL, edge: EDGE, rows: ROWS } = STYLES[style]

  /** Ribbon on the water between two places; d is where the shore meets the water. */
  const ribbon = (c: Chain, s0: number, s1: number, d0: number, d1: number, wide: number, v: number) => {
    const m = c.point((s0 + s1) / 2, Math.max(d0, d1) + wide * 0.8, 0)
    if (!opts.inWater(m[0], m[2])) return
    const b = lp.length / 3, y = LEVEL + 0.012
    lp.push(...c.point(s0, d0, y), ...c.point(s1, d1, y), ...c.point(s1, d1 + wide, y), ...c.point(s0, d0 + wide, y))
    luv.push(s0, v, s1, v, s1, v + 1, s0, v + 1)
    li.push(b, b + 2, b + 1, b, b + 3, b + 2)
  }

  /* ---- masonry ---- */

  /** `far` and `near` say whether the coping ends here, so that its cut face has to be shown. */
  function stone(c: Chain, s0: number, s1: number, open0: boolean, open1: boolean) {
    const l = dim(EDGE, 0.78 + rnd() * 0.4), up = 0.1 + (rnd() - 0.5) * 0.009, out = 0.07 + (rnd() - 0.5) * 0.008, u0 = s0 + 1, u1 = s1 + 1, g = 0.006
    const a = s0 + (open0 ? 0 : g), b = s1 - (open1 ? 0 : g), P = c.point.bind(c)
    const rim: [number, number][] = [[-0.02, RIM], [out, RIM], [out, up - 0.028], [out - 0.028, up], [-0.42, up], [-0.42, -0.01]]
    for (let i = 0; i + 1 < rim.length; i++) {
      const [d0, y0] = rim[i], [d1, y1] = rim[i + 1]
      o.quad(P(a, d0, y0), P(b, d0, y0), P(b, d1, y1), P(a, d1, y1), i === 2 ? dim(l, 1.25) : l, u0, u1)
    }
    // Mortar: reaches a little under both stones, whose ends are left open, so that one never looks through the gap.
    if (!open1) for (let i = 1; i < 5; i++) {
      const w = 0.005, [d0, y0] = rim[i], [d1, y1] = rim[i + 1], q = i < 4 ? w : -w
      o.quad(P(b - 0.04, d0 - q, y0 - w), P(s1 + 0.05, d0 - q, y0 - w), P(s1 + 0.05, d1 - (i < 3 ? w : -w), y1 - w), P(b - 0.04, d1 - (i < 3 ? w : -w), y1 - w), JOINT)
    }
    if (open0) o.quad(P(s0, -0.42, -0.01), P(s0, out, RIM), P(s0, out, up), P(s0, -0.42, up), l)
    if (open1) o.quad(P(s1, out, RIM), P(s1, -0.42, -0.01), P(s1, -0.42, up), P(s1, out, up), l)
  }

  /** Brickwork, leaning back a little. A drain leaves a dark run below it. */
  function wall(c: Chain, s0: number, s1: number, top: number, drain?: number) {
    const lean = (y: number) => 0.05 * (top - y) / (top - FOOT), P = (s: number, y: number) => c.point(s, lean(y), y)
    if (drain === undefined) return ROWS ? blocks(c, s0, s1, top) : o.quad(P(s0, FOOT), P(s1, FOOT), P(s1, top), P(s0, top), WALL, s0 + 1, s1 + 1)
    const xs = [s0, Math.max(s0 + 0.02, drain - 0.26), drain, Math.min(s1 - 0.02, drain + 0.22), s1], ys = [FOOT, -0.84, top]
    const k = (i: number, j: number) => (i === 2 ? [0.26, 0.4, 0.95][j] : 1)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++)
      o.quad(P(xs[i], ys[j]), P(xs[i + 1], ys[j]), P(xs[i + 1], ys[j + 1]), P(xs[i], ys[j + 1]), WALL, xs[i] + 1, xs[i + 1] + 1, [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)])
  }

  /** Squared or rough blocks, each a little different in tone and depth, over a dark bed of mortar. */
  function blocks(c: Chain, s0: number, s1: number, top: number) {
    const rough = style === 'rubble', low = -1.42, h = (top - low) / ROWS, back = 0.012, lean = (y: number) => 0.05 * (top - y) / (top - FOOT)
    o.quad(c.point(s0, lean(FOOT) + 0, FOOT), c.point(s1, lean(FOOT) + 0, FOOT), c.point(s1, 0, top), c.point(s0, 0, top), JOINT)
    for (let r = 0; r < ROWS; r++) {
      const y0 = low + r * h + 0.007, y1 = low + (r + 1) * h - 0.007, long = rough ? 0.72 : 1.15, n = Math.max(1, Math.round((s1 - s0) / long)), off = r % 2 ? 0.5 / n : 0
      for (let i = 0; i <= (off ? n : n - 1); i++) {
        const a = s0 + (s1 - s0) * Math.max(0, i / n - off) + 0.007, b = s0 + (s1 - s0) * Math.min(1, (i + 1) / n - off) - 0.007
        if (b - a < 0.06) continue
        const d = back + rnd() * (rough ? 0.05 : 0.014), k = 0.72 + rnd() * 0.5, e = rough ? 0.035 : 0.018, P = c.point.bind(c), w = dim(WALL, k), j0 = y0 + (rough ? rnd() * 0.02 : 0), j1 = y1 - (rough ? rnd() * 0.02 : 0), l0 = lean(j0), l1 = lean(j1)
        // Front, and the upper edge that catches the light
        o.quad(P(a + e * 0.5, l0 + d, j0), P(b - e * 0.5, l0 + d, j0), P(b - e * 0.5, l1 + d, j1 - e), P(a + e * 0.5, l1 + d, j1 - e), w, a + 1, b + 1)
        if (r) o.quad(P(a + e * 0.5, l1 + d, j1 - e), P(b - e * 0.5, l1 + d, j1 - e), P(b, l1, j1), P(a, l1, j1), dim(w, 1.12), a + 1, b + 1)
      }
    }
  }

  /** Timber that boats rub against, on a concrete wall. */
  function fenderBeam(c: Chain, s0: number, s1: number) {
    const l = dim(TIMBER, 0.8 + rnd() * 0.4), P = c.point.bind(c), a = s0 + 0.015, b = s1 - 0.015
    o.quad(P(a, 0.13, -0.7), P(b, 0.13, -0.7), P(b, 0.13, -0.52), P(a, 0.13, -0.52), l); o.quad(P(a, 0.13, -0.52), P(b, 0.13, -0.52), P(b, 0.0, -0.52), P(a, 0.0, -0.52), dim(l, 1.3))
    o.quad(P(a, 0.0, -0.7), P(b, 0.0, -0.7), P(b, 0.13, -0.7), P(a, 0.13, -0.7), l)
  }

  /** Place small parts in a wall's own directions: along it, up, and out. */
  const frame = (c: Chain, s: number, y: number) => {
    const e = c.edges[c.find(s)], q = c.point(s, 0, y), r: [number, number] = [e.nz, -e.nx]
    return {
      at: (x: number, v: number, d: number): P3 => [q[0] + r[0] * x + e.nx * d, q[1] + v, q[2] + r[1] * x + e.nz * d],
      dir: (x: number, v: number, d: number): P3 => [r[0] * x + e.nx * d, v, r[1] * x + e.nz * d],
    }
  }
  type Frame = ReturnType<typeof frame>
  /** The three sides of a bar that can be seen, and its ends if asked. */
  function bar(f: Frame, x0: number, x1: number, y0: number, y1: number, d0: number, d1: number, l: Look, caps = true) {
    o.quad(f.at(x0, y0, d1), f.at(x1, y0, d1), f.at(x1, y1, d1), f.at(x0, y1, d1), l)
    if (caps || y1 - y0 < x1 - x0) {
      o.quad(f.at(x0, y1, d1), f.at(x1, y1, d1), f.at(x1, y1, d0), f.at(x0, y1, d0), l)
      o.quad(f.at(x0, y0, d0), f.at(x1, y0, d0), f.at(x1, y0, d1), f.at(x0, y0, d1), l)
    }
    if (caps || y1 - y0 > x1 - x0) {
      o.quad(f.at(x1, y0, d1), f.at(x1, y0, d0), f.at(x1, y1, d0), f.at(x1, y1, d1), l)
      o.quad(f.at(x0, y0, d0), f.at(x0, y0, d1), f.at(x0, y1, d1), f.at(x0, y1, d0), l)
    }
  }
  function mooring(f: Frame) {
    bar(f, -0.045, 0.045, -0.05, 0.05, 0, 0.035, IRON)
    const R = 0.088, r = 0.013, n = 10, m = 3, tilt = 0.12, b = o.p.length / 3
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = (i / n) * 6.2832, t = (j / m) * 6.2832, q = R + r * Math.cos(t)
      o.vert(f.at(Math.sin(a) * q, Math.cos(a) * q - R + 0.01, 0.05 + r * Math.sin(t) + tilt * R * (1 - Math.cos(a)) * 0.5), f.dir(Math.sin(a) * Math.cos(t), Math.cos(a) * Math.cos(t), Math.sin(t)), IRON)
      const i1 = (i + 1) % n, j1 = (j + 1) % m, A = b + i * m + j, B = b + i1 * m + j, C = b + i1 * m + j1, D = b + i * m + j1
      o.i.push(A, D, B, B, D, C)
    }
  }
  function ladder(f: Frame) {
    for (const x of [-0.2, 0.2]) {
      bar(f, x - 0.022, x + 0.022, FOOT, 0.1, 0.125, 0.15, IRON, false)
      bar(f, x - 0.022, x + 0.022, 0.1, 0.125, -0.3, 0.15, IRON)
    }
    for (let y = -1.35; y < 0; y += 0.27) bar(f, -0.2, 0.2, y - 0.012, y + 0.012, 0.122, 0.148, IRON, false)
  }
  function post(f: Frame) {
    const w = 0.1 + rnd() * 0.025, top = 0.02 - rnd() * 0.16, l = dim(TIMBER, 0.75 + rnd() * 0.5), q = w * 0.45
    const ring: [number, number][] = [[-w, 0.02], [-w, 0.17], [-q, 0.23], [q, 0.23], [w, 0.17], [w, 0.02]]
    for (let i = 0; i < 5; i++) o.quad(f.at(ring[i][0], FOOT, ring[i][1]), f.at(ring[i + 1][0], FOOT, ring[i + 1][1]), f.at(ring[i + 1][0] * 0.93, top, ring[i + 1][1]), f.at(ring[i][0] * 0.93, top, ring[i][1]), l)
    const t = ring.map(([x, d]) => o.vert(f.at(x * 0.93, top + (d > 0.2 ? -0.02 : 0), d), [0, 1, 0], dim(l, 1.5)))
    for (let i = 1; i < 5; i++) o.i.push(t[0], t[i], t[i + 1])
  }
  function outlet(f: Frame) {
    const r = 0.078, n = 9, pipe = dim(IRON, 0.8), hole: Look = { c: [0.004, 0.004, 0.004], layer: -1, rough: 1 }
    const b = o.p.length / 3
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.2832, x = Math.sin(a), y = Math.cos(a)
      o.vert(f.at(x * r, y * r, 0), f.dir(x, y, 0), pipe); o.vert(f.at(x * r, y * r, 0.1), f.dir(x, y, 0.3), pipe); o.vert(f.at(x * r * 0.84, y * r * 0.84, 0.095), f.dir(-x * 0.4, -y * 0.4, 1), pipe)
      if (i < n) { const q = b + i * 3; o.i.push(q, q + 1, q + 4, q, q + 4, q + 3, q + 1, q + 2, q + 5, q + 1, q + 5, q + 4) }
    }
    const m = o.p.length / 3
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832; o.vert(f.at(Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86, 0.06), f.dir(0, 0, 1), hole) }
    for (let i = 1; i + 1 < n; i++) o.i.push(m, m + i + 1, m + i)
  }
  /** Ferns and toadflax rooted in a joint. */
  function tuft(f: Frame, size: number, out: number) {
    const n = 6 + Math.floor(rnd() * 4), tone = rnd()
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - 0.5) * 2.4 + (rnd() - 0.5) * 0.5, l = size * (0.55 + rnd() * 0.6), w = l * (0.13 + rnd() * 0.1), hang = 0.2 + rnd() * 0.8
      const x = Math.sin(a) * l, d = out + l * (0.35 + rnd() * 0.5), y = Math.cos(a) * l * 0.35 - hang * l * 0.75
      const leaf: Look = { c: [0.035 + tone * 0.05 + rnd() * 0.02, 0.085 + rnd() * 0.06, 0.018], layer: -1, rough: 0.75 }
      const n1 = f.dir(x * 0.6, 0.6, 0.8), b = o.vert(f.at(x * 0.12 - w * 0.2, 0, out), n1, dim(leaf, 0.5))
      o.vert(f.at(x * 0.5 - Math.cos(a) * w, y * 0.25 + 0.01, d * 0.72), n1, leaf); o.vert(f.at(x, y, d), n1, dim(leaf, 1.3)); o.vert(f.at(x * 0.5 + Math.cos(a) * w, y * 0.25 + 0.01, d * 0.72), n1, leaf)
      o.i.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
  }

  function masonry(c: Chain) {
    const cuts = c.cuts(2, rnd), hid = cuts.slice(1).map((s, i) => { const m = c.point((s + cuts[i]) / 2, 0.15, 0), k = c.point((s + cuts[i]) / 2, -0.25, 0); return covered(m[0], m[2]) || covered(k[0], k[2]) })
    const n = hid.length
    // Things come round at their own rhythm, so that no stretch looks like the next.
    let ringAt = 3 + rnd() * 8, ladderAt = 12 + rnd() * 25, drainAt = 5 + rnd() * 14, postAt = 6 + rnd() * 12, tuftAt = rnd() * 4
    for (let i = 0; i < n; i++) {
      const s0 = cuts[i], s1 = cuts[i + 1], m = (s0 + s1) / 2, roomy = s1 - s0 > 0.9 && !hid[i]
      let drain: number | undefined
      if (roomy && m > drainAt) { drain = m; drainAt = m + 16 + rnd() * 22; outlet(frame(c, m, -0.8)) }
      wall(c, s0, s1, hid[i] ? -0.01 : RIM, drain)
      ribbon(c, s0, s1, 0.035, 0.035, 0.95, 0)
      if (hid[i]) continue
      stone(c, s0, s1, i > 0 ? hid[i - 1] : !c.closed, i < n - 1 ? hid[i + 1] : !c.closed)
      if (style === 'concrete') fenderBeam(c, s0, s1)
      if (!roomy) continue
      if (m > ladderAt) { ladderAt = m + 45 + rnd() * 50; ladder(frame(c, m, 0)) }
      else if (m > postAt) {
        postAt = m + (rnd() < 0.55 ? 1.6 : 16 + rnd() * 20)
        post(frame(c, m, 0))
      } else if (m > ringAt) { ringAt = m + 13 + rnd() * 12; mooring(frame(c, m, -0.3)) }
      while (!opts.dry && tuftAt < s1) {
        const low = rnd() < 0.5
        if (tuftAt > s0 + 0.1) tuft(frame(c, tuftAt, low ? -0.45 : RIM - 0.01 - rnd() * 0.1), 0.07 + rnd() ** 2 * 0.17, low ? 0.035 : 0.01)
        // In clumps: a few close together, then a clean stretch.
        tuftAt += rnd() < 0.5 ? 0.25 + rnd() * 0.6 : 4 + rnd() * 7
      }
    }
  }

  /* ---- a natural bank ---- */

  function rock(p: P3, r: number, spin: number) {
    const l: Look = { ...dim(STONE, 0.5 + rnd() * 0.6), rough: 0.85 }, b = o.p.length / 3, sq = 0.55 + rnd() * 0.2, g = 1.618
    const V: P3[] = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]]
    const cs = Math.cos(spin), sn = Math.sin(spin), sx = 0.8 + rnd() * 0.7
    for (const v of V) {
      const k = (r / 1.9) * (0.72 + rnd() * 0.5), x = v[0] * k * sx, y = v[1] * k * sq, z = v[2] * k
      o.vert([p[0] + x * cs - z * sn, p[1] + y, p[2] + x * sn + z * cs], unit(v[0] * cs - v[2] * sn, v[1] / sq, v[0] * sn + v[2] * cs), l)
    }
    for (const [i, j, k] of [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]) o.i.push(b + i, b + j, b + k)
  }
  const PROFILE: [number, number][] = [[-0.3, 0.015], [0.12, -0.04], [0.5, -0.5], [1.02, -1.02], [1.75, -1.5]]
  function bank(c: Chain) {
    const cuts = c.cuts(1, rnd), rows = PROFILE.length, base = o.p.length / 3, meet: number[] = [], thin: number[] = []
    const wobble = Array.from({ length: 5 }, () => rnd() * 40)
    const wave = (s: number, k: number) => Math.sin(s * 0.9 + wobble[k]) * 0.6 + Math.sin(s * 2.3 + wobble[k + 1]) * 0.4
    cuts.forEach((s, i) => {
      // A ditch has no room for a long slope.
      const w = c.point(s, 3.4, 0), narrow = opts.inWater(w[0], w[2]) ? 1 : 0.35
      thin.push(narrow)
      const last = i === cuts.length - 1 && c.closed, S = last ? 0 : s
      const at = PROFILE.map(([d, y], k): [number, number] => [(d + (k > 0 ? wave(S, 0) * 0.16 * k * 0.6 : 0)) * (d > 0 ? narrow : 1), y + (k > 1 && k < 4 ? wave(S * 1.7, 2) * 0.09 : 0)])
      for (const [d, y] of at) o.vert(c.point(s, d, y), [0, 1, 0], dim(MUD, 0.85 + 0.3 * Math.abs(wave(S * 3, 1))))
      const [d2, y2] = at[3], [d3, y3] = at[4]
      meet.push(d2 + ((d3 - d2) * (y2 - LEVEL)) / (y2 - y3))
    })
    const vec = (a: number, b: number): P3 => [0, 1, 2].map((k) => o.p[b * 3 + k] - o.p[a * 3 + k]) as P3
    for (let i = 0; i + 1 < cuts.length; i++) {
      for (let j = 0; j + 1 < rows; j++) { const a = base + i * rows + j, b = a + rows; o.i.push(a, a + 1, b + 1, a, b + 1, b) }
      ribbon(c, cuts[i], cuts[i + 1], meet[i] - 0.1, meet[i + 1] - 0.1, 1.6 * Math.min(thin[i], thin[i + 1]), 2)
      const s = cuts[i] + rnd() * (cuts[i + 1] - cuts[i])
      if (rnd() < 0.42) for (let k = rnd() < 0.3 ? 2 : 1; k > 0; k--) {
        const r = 0.08 + rnd() ** 2 * 0.24, d = meet[i] + (rnd() - 0.6) * 0.5
        rock(c.point(Math.min(c.length, s + k * 0.3), d, LEVEL + 0.02 + Math.max(0, meet[i] - d) * 0.6), r, rnd() * 6)
      }
      // Plants come in stretches, so that the water stays in view in between.
      const lush = Math.sin(s * 0.21 + wobble[0]) + 0.5 * Math.sin(s * 0.057 + wobble[1])
      if (lush > 0.35 && rnd() < 0.27) reeds(c, s, meet[i] + 0.05 + rnd() * 0.35, 0.75 + rnd() * 0.7)
      if (lush < -0.55 && !opts.dry && rnd() < 0.3 && thin[i] === 1) lilies(c, s, meet[i] + 0.9)
    }
    for (let i = 0; i < cuts.length; i++) for (let j = 0; j < rows; j++) {
      const v = base + i * rows + j, l = vec(i ? v - rows : v, i + 1 < cuts.length ? v + rows : v), u = vec(j + 1 < rows ? v + 1 : v, j ? v - 1 : v)
      const n = unit(l[1] * u[2] - l[2] * u[1], l[2] * u[0] - l[0] * u[2], l[0] * u[1] - l[1] * u[0])
      o.n[v * 3] = n[0]; o.n[v * 3 + 1] = n[1]; o.n[v * 3 + 2] = n[2]
    }
  }

  /** Reeds stand in clumps where the bank is wet, with their feet in the water. */
  function reeds(c: Chain, s: number, d: number, size: number) {
    const n = 6 + Math.floor(rnd() * 5), dead = rnd() * 0.5
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.34 * size, h = size * (0.75 + rnd() * 0.6), b0 = c.point(Math.max(0, Math.min(c.length, s + Math.cos(a) * r)), d + Math.sin(a) * r, LEVEL - 0.06), w = 0.011 + rnd() * 0.008, t = rnd() * 6.283, bend = 0.12 + rnd() * 0.42, cx = Math.cos(t), sx = Math.sin(t)
      const y = rnd() < dead, l: Look = { c: y ? [0.16, 0.12, 0.05] : [0.045 + rnd() * 0.03, 0.085 + rnd() * 0.04, 0.02], layer: -1, rough: 0.7 }, nn = unit(sx, 0.35, -cx), at = (u: number, e: number): P3 => [b0[0] + cx * bend * h * u * u + -sx * w * e, b0[1] + h * u * (1 - bend * 0.25 * u), b0[2] + sx * bend * h * u * u + cx * w * e]
      const q = o.vert(at(0, -1), nn, dim(l, 0.45), PLANT); o.vert(at(0, 1), nn, dim(l, 0.45), PLANT); o.vert(at(0.55, 1), nn, l, PLANT); o.vert(at(0.55, -1), nn, l, PLANT); o.vert(at(1, 0), nn, dim(l, 1.25), PLANT)
      o.i.push(q, q + 1, q + 2, q, q + 2, q + 3, q + 3, q + 2, q + 4)
    }
  }
  /** Round leaves with a slit, lying on the water. */
  function lilies(c: Chain, s: number, d: number) {
    for (let k = 4 + Math.floor(rnd() * 5); k > 0; k--) {
      const p = c.point(Math.max(0, Math.min(c.length, s + (rnd() - 0.5) * 1.9)), d + (rnd() - 0.3) * 1.1, LEVEL + 0.014 + rnd() * 0.006)
      if (!opts.inWater(p[0], p[2])) continue
      const r = 0.09 + rnd() * 0.08, a0 = rnd() * 6.283, n = 7, l: Look = { c: [0.04 + rnd() * 0.03, 0.09 + rnd() * 0.035, 0.022], layer: -1, rough: 0.35 }, m = o.vert(p, [0, 1, 0], dim(l, 1.35), PLANT)
      for (let i = 0; i <= n; i++) { const a = a0 + 0.25 + (i / n) * 5.78; o.vert([p[0] + Math.cos(a) * r, p[1] + 0.004 * Math.sin(a * 3), p[2] + Math.sin(a) * r], unit(Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12), l, PLANT); if (i) o.i.push(m, m + i + 1, m + i) }
    }
  }

  /* ---- bridges ---- */

  /** Arches of cut stone, or a flat girder on piers where the way over is long. Built from the outer edge of the deck inwards. */
  function bridge(c: Chain) {
    const L = c.length
    if (L < 1.2) return
    const P = c.point.bind(c), flat = style === 'concrete' || L > 70, rise = 0.84, spring = -1.17, pier = flat ? 0.8 : 0.95, k = Math.max(1, Math.round((L + pier) / (flat ? 15 : 7.2))), w = (L - (k - 1) * pier) / k
    const ring: Look = style === 'brick' ? dim(STONE, 0.95) : dim(EDGE, 0.95), face = flat ? CONCRETE : WALL, top = 0.02
    // How wide is the deck? Each side builds its half of the vault.
    const mid = P(L / 2, 0, 0), e = c.edges[c.find(L / 2)]
    let deep = 0.5
    while (deep < 40 && covered(mid[0] - e.nx * deep, mid[2] - e.nz * deep)) deep += 0.5
    deep = Math.max(1, deep / 2)
    for (let i = 0; i < k; i++) {
      const s0 = i * (w + pier), n = flat ? 2 : Math.max(8, Math.round(w * 1.9)) | 1, crown = spring + Math.min(rise, w * 0.36)
      const y = (t: number) => (flat ? -0.5 : spring + (crown - spring) * Math.max(0, 1 - Math.abs(2 * t - 1) ** 2.3) ** 0.62), thick = Math.min(0.27, -0.05 - crown)
      for (let j = 0; j < n; j++) {
        const t0 = j / n, t1 = (j + 1) / n, a = s0 + w * t0, b = s0 + w * t1, ya = y(t0), yb = y(t1), key = !flat && j === (n - 1) / 2, d = key ? 0.075 : 0.035, tone = dim(ring, 0.78 + rnd() * 0.42), g = 0.005
        // The stones of an arch stand at right angles to its curve, so their upper ends lean outwards.
        const fan = flat ? 0 : 0.2, la = a + (t0 - 0.5) * fan * thick * 2, lb = b + (t1 - 0.5) * fan * thick * 2, up = thick + (key ? 0.05 : 0)
        if (!flat) {
          o.quad(P(a + g, d, ya), P(b - g, d, yb), P(lb - g, d, yb + up), P(la + g, d, ya + up), tone, a + 1, b + 1)
          o.quad(P(la + g, d, ya + up), P(lb - g, d, yb + up), P(lb - g, 0, yb + up + 0.01), P(la + g, 0, ya + up + 0.01), dim(tone, 1.15))
          o.quad(P(la, 0, ya + thick * 0.6), P(lb, 0, yb + thick * 0.6), P(lb, 0, top - 0.1), P(la, 0, top - 0.1), face, la + 1, lb + 1)
          if (key) { o.quad(P(a + g, 0, ya), P(a + g, d, ya), P(la + g, d, ya + up), P(la + g, 0, ya + up), tone); o.quad(P(b - g, d, yb), P(b - g, 0, yb), P(lb - g, 0, yb + up), P(lb - g, d, yb + up), tone) }
        } else o.quad(P(a, 0.02, -0.5), P(b, 0.02, -0.5), P(b, 0.02, top - 0.1), P(a, 0.02, top - 0.1), face, a + 1, b + 1)
        // Underside, darker the further in
        for (const [q0, q1, k0, k1] of [[d, -Math.min(1.2, deep * 0.5), 0.6, 0.3], [-Math.min(1.2, deep * 0.5), -deep, 0.3, 0.16]]) o.quad(P(a, q0, ya), P(a, q1, ya), P(b, q1, yb), P(b, q0, yb), flat ? face : style === 'brick' ? { ...BRICK, layer: LAYER.quay } : WALL, 0, 0, [k0, k1, k1, k0])
      }
      // Pier with a pointed nose against the current, and the inner faces that carry the vault
      if (i + 1 < k) {
        const a = s0 + w, b = a + pier, m = (a + b) / 2, h = flat ? -0.5 : spring + 0.42, nose = flat ? 0.12 : 0.5, l = dim(ring, 0.85)
        o.quad(P(a, 0, FOOT), P(m, nose, FOOT), P(m, nose, h), P(a, 0, h), l, a + 1, m + 1.2); o.quad(P(m, nose, FOOT), P(b, 0, FOOT), P(b, 0, h), P(m, nose, h), l, m + 1.2, b + 1.4)
        const v = o.vert(P(a, 0.02, h), unit(0, 1, 0), dim(l, 1.2)); o.vert(P(m, nose + 0.03, h), [0, 1, 0], dim(l, 1.2)); o.vert(P(b, 0.02, h), [0, 1, 0], dim(l, 1.2)); o.vert(P(m, 0, h + (flat ? 0 : 0.22)), [0, 1, 0], l); o.i.push(v, v + 1, v + 3, v + 1, v + 2, v + 3)
        if (!flat) o.quad(P(a, 0, h - 0.4), P(b, 0, h - 0.4), P(b, 0, top - 0.1), P(a, 0, top - 0.1), face, a + 1, b + 1)
        for (const [q, z] of [[a, 1], [b, -1]]) { const r0 = P(q, 0, FOOT), r1 = P(q, -deep, FOOT), r2 = P(q, -deep, flat ? -0.5 : spring + 0.02), r3 = P(q, 0, flat ? -0.5 : spring + 0.02); z > 0 ? o.quad(r1, r0, r3, r2, l, 1, 1 + deep, [0.2, 0.6, 0.6, 0.2]) : o.quad(r0, r1, r2, r3, l, 1, 1 + deep, [0.6, 0.2, 0.2, 0.6]) }
      }
    }
    // Moulding along the edge of the deck, and a parapet where that is the custom
    const wall = opts.parapet, slab = 1.5, m = Math.max(1, Math.round(L / slab))
    for (let i = 0; i < m; i++) {
      const a = (L * i) / m, b = (L * (i + 1)) / m, l = dim(flat ? CONCRETE : ring, 0.85 + rnd() * 0.3), g = 0.004, x0 = a + g, x1 = b - g, h = 0.1
      const rim: [number, number][] = [[0, -0.13], [0.075, -0.09], [0.085, h - 0.02], [0.065, h], [-0.34, h], [-0.34, -0.01]]
      for (let j = 0; j + 1 < rim.length; j++) o.quad(P(x0, ...rim[j]), P(x1, ...rim[j]), P(x1, ...rim[j + 1]), P(x0, ...rim[j + 1]), j === 2 ? dim(l, 1.2) : l, a + 1, b + 1)
      if (!wall) continue
      const t = 0.26, y1 = 0.92, cap = dim(ring, 0.95 + rnd() * 0.25), WALL = dim(STYLES[style].wall, 0.85 + rnd() * 0.3), inn = -0.3, out = inn + t + 0.02
      o.quad(P(a, out, h), P(b, out, h), P(b, out, y1), P(a, out, y1), WALL, a + 1, b + 1); o.quad(P(b, inn, h), P(a, inn, h), P(a, inn, y1), P(b, inn, y1), WALL, a + 1, b + 1)
      const lid: [number, number][] = [[out, y1 - 0.004], [out + 0.05, y1], [out + 0.05, y1 + 0.09], [(out + inn) / 2, y1 + 0.125], [inn - 0.05, y1 + 0.09], [inn - 0.05, y1], [inn, y1 - 0.004]]
      for (let j = 0; j + 1 < lid.length; j++) o.quad(P(x0, ...lid[j]), P(x1, ...lid[j]), P(x1, ...lid[j + 1]), P(x0, ...lid[j + 1]), cap, a + 1, b + 1)
      // Cut ends
      if (i === 0 && !c.closed) o.quad(P(a, inn, h), P(a, out, h), P(a, out, y1), P(a, inn, y1), WALL); if (i === m - 1 && !c.closed) o.quad(P(b, out, h), P(b, inn, h), P(b, inn, y1), P(b, out, y1), WALL)
    }
  }

  for (const c of chains(edges)) opts.natural ? bank(c) : masonry(c)
  if (opts.spans?.length) for (const c of chains(opts.spans)) bridge(c)
  return {
    quay: { position: new Float32Array(o.p), normal: new Float32Array(o.n), color: new Float32Array(o.c), surf: new Float32Array(o.s), index: new Uint32Array(o.i) },
    lap: { position: new Float32Array(lp), uv: new Float32Array(luv), index: new Uint32Array(li) },
  }
}
