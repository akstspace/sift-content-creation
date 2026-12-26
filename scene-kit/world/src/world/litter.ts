// What lies on the ground: manhole covers, drains, repaired asphalt, leaves. Laid out in the web worker: plain arrays only.
import { habitsOf } from './looks/habits'
import type { Country } from './looks/types'
import type { Lane } from './place'
import { CELLS, Cell, Kind, type Raster } from './shapes'
import { SCRAPS, type Scrap } from './scraps'
import { Cls } from './types'
import { streetLuck, type Upkeep } from './upkeep'

/** The pictures, in the order of their layers; from `patch-square` to `patch-cracks` they darken what is below instead of covering it. */
export const DECALS = [
  'cover-studs', 'cover-comb', 'cover-fan', 'cover-concrete', 'drain-slots', 'drain-waves', 'lid-valve', 'lid-plate',
  'patch-square', 'patch-trench', 'patch-tar', 'patch-cracks', 'leaves-autumn', 'leaves-drift', 'leaves-green', 'leaves-petals', ...SCRAPS,
] as const
export const isScrap = (n: string): n is Scrap => (SCRAPS as readonly string[]).includes(n)
export type Decal = (typeof DECALS)[number]
/** Part of the picture that is used: left, top, right, bottom */
const CROP: Partial<Record<Decal, [number, number, number, number]>> = {
  'cover-studs': [0.037, 0.035, 0.953, 0.957], 'cover-comb': [0.037, 0.035, 0.957, 0.957], 'cover-fan': [0.037, 0.037, 0.955, 0.957], 'cover-concrete': [0.036, 0.037, 0.953, 0.958],
  'drain-slots': [0.092, 0.213, 0.906, 0.785], 'drain-waves': [0.092, 0.09, 0.906, 0.906], 'lid-valve': [0.094, 0.201, 0.904, 0.814], 'lid-plate': [0.092, 0.092, 0.906, 0.906],
  'patch-square': [0.055, 0.055, 0.945, 0.945], 'patch-trench': [0.055, 0.055, 0.945, 0.945], 'patch-tar': [0.055, 0.055, 0.945, 0.945], 'patch-cracks': [0.055, 0.055, 0.945, 0.945],
}
const isStain = (d: Decal) => d.startsWith('patch-')

/** `cut` indices belong to things that cover the ground, the rest to stains. */
export interface DecalData { position: Float32Array; uv: Float32Array; layer: Float32Array; index: Uint32Array; cut: number }

class Sheet {
  private p: number[] = []; private t: number[] = []; private l: number[] = []; private a: number[] = []; private b: number[] = []
  /** Centre, direction of its width, size in metres */
  put(d: Decal, x: number, z: number, ux: number, uz: number, w: number, h: number) {
    const [x0, y0, x1, y1] = CROP[d] ?? [0.05, 0.05, 0.95, 0.95], layer = DECALS.indexOf(d), i = this.l.length, to = isStain(d) ? this.b : this.a
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.p.push(x + (ux * s * w - uz * t * h) / 2, 0, z + (uz * s * w + ux * t * h) / 2)
      this.t.push(s < 0 ? x0 : x1, 1 - (t < 0 ? y0 : y1)); this.l.push(layer)
    }
    to.push(i, i + 2, i + 1, i, i + 3, i + 2)
  }
  done(): DecalData { return { position: new Float32Array(this.p), uv: new Float32Array(this.t), layer: new Float32Array(this.l), index: new Uint32Array([...this.a, ...this.b]), cut: this.a.length } }
}

export interface LitterInput {
  size: number; country: Country; lanes: (Lane & { low: boolean; kind: number })[]; cells: Raster
  /** Trees that drop leaves: position */ trees: { x: number; z: number; id: string }[]
  upkeep: Upkeep
  /** Shops, stalls and cafes, where more gets dropped */ busy: { x: number; z: number }[]
  /** Heaps and bags that stand in the street */ heaps: { x: number; z: number; big: boolean }[]
  hash(a: number, b: number, c?: number): number
}

/** Returns what lies on the pavement and what lies a step lower, on carriageways. */
export function litter({ size, country, lanes, cells, trees, upkeep, busy, heaps, hash }: LitterInput): { flat: DecalData; low: DecalData } {
  const flat = new Sheet(), low = new Sheet(), k = CELLS / size, { wear, cover, other, drain, betel } = habitsOf(country.code)
  const cell = (x: number, z: number) => (x < 0 || z < 0 || x >= size || z >= size ? -1 : cells.d[Math.floor(z * k) * CELLS + Math.floor(x * k)])
  const H = (x: number, z: number, c: number) => hash(Math.round(x * 5), Math.round(z * 5), 300 + c)
  /** Put it on whichever level is there; nothing on grass, water or under walls. */
  const lay = (d: Decal, x: number, z: number, ux: number, uz: number, w: number, h: number, only?: boolean) => {
    const c = cell(x, z)
    if (c < 0 || (c & 7) !== Cell.Open) return
    const down = (c & Cell.Low) > 0
    if (only === undefined || only === down) (down ? low : flat).put(d, x, z, ux, uz, w, h)
  }
  /** Follow the kerb, with the raised side in the direction (-uz, ux). */
  const drift = (x: number, z: number, ux: number, uz: number) => {
    if (cell(x - uz * 0.65, z + ux * 0.65) & Cell.Low) return
    const turn = (H(x, z, 90) - 0.5) * 0.55, flip = H(x, z, 91) < 0.5 ? 1 : -1
    const c = Math.cos(turn) * flip, s = Math.sin(turn) * flip, w = 0.68 + H(x, z, 92) * 0.38
    lay('sweepings', x, z, ux * c - uz * s, uz * c + ux * s, w, w * (0.72 + H(x, z, 93) * 0.26), true)
  }
  const along = (pts: number[], step: number, from: number, fn: (x: number, z: number, ux: number, uz: number) => void) => {
    let next = from, d = 0
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dz)
      if (l < 0.01) continue
      while (next < d + l) { const t = (next - d) / l; fn(pts[i] + dx * t, pts[i + 1] + dz * t, dx / l, dz / l); next += step }
      d += l
    }
  }
  for (const l of lanes) {
    if (l.cls > Cls.Service || l.cls < Cls.Primary) continue
    const tar = l.kind === Kind.Asphalt || l.kind === Kind.AsphaltOld || l.kind === Kind.ConcreteRoad, seed = hash(l.key, 41)
    // Sewers run down the middle of one lane.
    along(l.pts, 38, 6 + seed * 25, (x, z, ux, uz) => {
      if (H(x, z, 1) > 0.8) return
      const o = l.w * (seed < 0.5 ? 0.2 : -0.23), d = H(x, z, 2) < 0.75 ? cover : other, w = d === 'lid-valve' ? 0.34 : d === 'lid-plate' ? 0.75 : 0.66, turn = d.startsWith('cover-') ? H(x, z, 3) * 6.28 : 0
      const c = Math.cos(turn), s = Math.sin(turn)
      lay(d, x - uz * o, z + ux * o, ux * c - uz * s, uz * c + ux * s, w, d === 'lid-valve' ? 0.26 : w, l.low)
    })
    if (l.low) for (const s of [1, -1]) along(l.pts, 24, 9 + s * 3 + seed * 6, (x, z, ux, uz) => {
      const o = l.w / 2 - 0.21, px = x - uz * o * s, pz = z + ux * o * s
      lay(drain, px, pz, ux * s, uz * s, drain === 'drain-waves' ? 0.42 : 0.52, drain === 'drain-waves' ? 0.42 : 0.36, true)
      // Runoff catches at one lip, leaving the grate readable.
      if (!l.bridge && cell(px, pz) === Cell.Low && H(px, pz, 94) < 0.3 + upkeep.dust * 0.65) {
        const d = (H(px, pz, 95) < 0.5 ? -1 : 1) * (0.32 + H(px, pz, 96) * 0.16)
        drift(px + ux * d, pz + uz * d, ux * s, uz * s)
      }
    })
    if (tar) along(l.pts, 7.5, 3 + seed * 5, (x, z, ux, uz) => {
      const r = H(x, z, 4)
      if (r > wear * 0.75) return
      const o = (H(x, z, 5) - 0.5) * (l.w - 1.6), q = H(x, z, 6), px = x - uz * o, pz = z + ux * o, wob = (H(x, z, 7) - 0.5) * 0.2, vx = ux - uz * wob, vz = uz + ux * wob
      if (q < 0.3) lay('patch-square', px, pz, vx, vz, 1 + H(x, z, 8) * 1.5, 0.9 + H(x, z, 9) * 0.9, l.low)
      // Trenches cross the street from house to house, or run along it for a while.
      else if (q < 0.45) for (let a = -l.w / 2 + 0.75; a < l.w / 2 - 0.3; a += 1.45) lay('patch-trench', x - uz * a, z + ux * a, ux, uz, 1.5, 1.5, l.low)
      else if (q < 0.55) for (let a = 0; a < 4; a++) lay('patch-trench', px + ux * a * 1.5, pz + uz * a * 1.5, -uz, ux, 1.5, 1.52, l.low)
      else if (q < 0.8) lay('patch-tar', px, pz, vx, vz, 2 + H(x, z, 10), 2 + H(x, z, 11), l.low)
      else lay('patch-cracks', px, pz, vx, vz, 1.4 + H(x, z, 12), 1.3 + H(x, z, 13), l.low)
    })
    // Small lids for water and gas in the pavement
    if (l.low) for (const s of [1, -1]) along(l.pts, 17, 4 + s * 2 + seed * 9, (x, z, ux, uz) => {
      if (H(x, z, 14 + s) > 0.55) return
      const o = l.w / 2 + 0.6 + H(x, z, 16) * 0.6, big = H(x, z, 17) < 0.3
      lay(big ? 'lid-plate' : 'lid-valve', x - uz * o * s, z + ux * o * s, ux, uz, big ? 0.6 : 0.3, big ? 0.6 : 0.23, false)
    })
  }
  for (const t of trees) {
    const pink = /cherry|jacaranda|plum/.test(t.id), dry = /pine|palm|cypress|spruce|cactus|saguaro|bamboo/.test(t.id)
    if (dry) continue
    for (let i = 0; i < 4; i++) {
      const r = H(t.x, t.z, 20 + i)
      if (r > 0.62) continue
      const a = H(t.x, t.z, 30 + i) * 6.28, d = 0.8 + H(t.x, t.z, 40 + i) * 2.6, turn = r * 40
      lay(pink ? 'leaves-petals' : r < 0.28 ? 'leaves-green' : r < 0.46 ? 'leaves-autumn' : 'leaves-drift', t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, Math.cos(turn), Math.sin(turn), pink ? 0.9 : 1.1, pink ? 0.9 : 1.1)
    }
  }
  /* what people drop, and nobody has swept up yet */
  const crowd = new Map<string, number>()
  for (const b of busy) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(b.x / 12) + i},${Math.floor(b.z / 12) + j}`; crowd.set(k, (crowd.get(k) ?? 0) + (i || j ? 0.35 : 1)) }
  const bustle = (x: number, z: number) => Math.min(1, (crowd.get(`${Math.floor(x / 12)},${Math.floor(z / 12)}`) ?? 0) / 2)
  /** From butts to whole bags: the dirtier it is, the bigger the things that lie about. */
  const scrap = (r: number, much: number): Decal => (r < 0.36 - much * 0.12 ? 'butts' : r < 0.62 - much * 0.1 ? 'wrappers' : r < 0.74 - much * 0.08 ? 'paper' : r < 0.86 - much * 0.12 ? 'cups' : r < 0.95 - much * 0.03 ? 'plastic' : much > 0.35 ? 'sweepings' : 'wrappers')
  for (const l of lanes) {
    if (l.cls < Cls.Primary || l.cls > Cls.Footway || l.cls === Cls.Track || l.bridge) continue
    const luck = streetLuck(hash(l.key, 61)), quiet = l.cls >= Cls.Pedestrian, half = l.w / 2
    const dirt = upkeep.litter * luck * (l.cls <= Cls.Secondary ? 0.8 : 1)
    for (const s of [1, -1]) {
      along(l.pts, 2.1, 1 + s * 0.5 + hash(l.key, 62) * 2, (x, z, ux, uz) => {
        const near = bustle(x, z), r = H(x + s, z, 63)
        if (r > dirt * (0.62 + near * 0.6)) return
        // Wind and brooms leave most of it along the kerb, some on the pavement.
        const q = H(x, z + s, 64), o = q < 0.7 ? half - 0.16 - q * 0.38 : q < 0.94 ? half + 0.3 + (q - 0.7) * 6 : half * (q - 0.94) * 13
        const shift = (H(x + s, z, 69) - 0.5) * 1.2, px = x + ux * shift, pz = z + uz * shift
        if (l.low && q < 0.7 && (cell(px - uz * (half + 0.45) * s, pz + ux * (half + 0.45) * s) & Cell.Low)) return
        const turn = H(x, z, 65 + s) * 6.283, size = 0.68 + H(x + s, z, 67) * 0.22
        lay(scrap(H(x, z + s, 68), dirt), px - uz * o * s, pz + ux * o * s, Math.cos(turn), Math.sin(turn), size, size, l.low && q < 0.7 ? true : undefined)
      })
      if (!quiet) along(l.pts, 1.7, 0.8 + s * 0.4, (x, z, ux, uz) => {
        if (H(x, z + s, 70) > upkeep.dust * (0.5 + luck * 0.45)) return
        // A lane end can continue across a junction. The gutter only traps
        // dust where there is still a raised edge on this side of the road.
        if (l.low && (cell(x - uz * (half + .45) * s, z + ux * (half + .45) * s) & Cell.Low)) return
        const o = half - 0.3 + H(x + s, z, 71) * 0.24, flip = H(x, z, 72 + s) < 0.5 ? 1 : -1
        lay('dust', x - uz * o * s, z + ux * o * s, ux * flip, uz * flip, 2.1, 0.42 + upkeep.dust * 0.48)
        if (l.low && H(x + s, z, 97) < 0.3) {
          const d = (H(x, z + s, 98) - 0.5) * 1.2
          drift(x - uz * o * s + ux * d, z + ux * o * s + uz * d, ux * s, uz * s)
        }
      })
      along(l.pts, 2.6, 1.1 + s * 0.6, (x, z, ux, uz) => {
        const near = bustle(x, z), r = H(x + s, z, 74), o = half + 0.55 + H(x, z + s, 75) * 1.3, turn = H(x, z, 76 + s) * 6.283
        if (r < upkeep.gum * (0.2 + near * 0.75)) lay('gum', x - uz * o * s, z + ux * o * s, Math.cos(turn), Math.sin(turn), 1.5, 1.5, l.low ? false : undefined)
        // Where betel is chewed it is mostly spat where people stand and wait.
        else if (betel && r > 1 - upkeep.walls * (0.02 + near * 0.07)) lay('spit', x - uz * o * s, z + ux * o * s, Math.cos(turn), Math.sin(turn), 0.8, 0.8)
      })
    }
  }
  for (const h of heaps) {
    const n = h.big ? 11 : 4, a0 = H(h.x, h.z, 80) * 6.283
    lay('seep', h.x + 0.1, h.z, Math.cos(a0), Math.sin(a0), h.big ? 3 : 1.5, h.big ? 2.6 : 1.4)
    for (let i = 0; i < n; i++) {
      const a = a0 + i * 2.4, d = (h.big ? 0.9 : 0.5) + H(h.x + i, h.z, 81) * (h.big ? 1.7 : 0.8), turn = H(h.x, h.z + i, 82) * 6.283, w = 0.8 + H(h.x + i, h.z + i, 83) * 0.3
      lay((['sweepings', 'plastic', 'wrappers', 'sweepings', 'paper', 'cups', 'cartons'] as const)[Math.floor(H(h.x - i, h.z, 84) * 6.99)], h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, Math.cos(turn), Math.sin(turn), w, w)
    }
  }
  return { flat: flat.done(), low: low.done() }
}
