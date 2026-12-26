import { VectorTile, classifyRings } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { dress } from './details'
import type { Country, Hood, WallChoice } from './looks/types'
import type { TreeId } from '../meshes/ids'
import { Hollow, Kerbs, corners, type Arm } from './kerbs'
import { habitsOf } from './looks/habits'
import { BARE, KERBS, PLANTED } from './looks/shared'
import { choose, furnish, Things, type Front, type Lane, type Spot } from './place'
import { compounds, pieces, raise } from './compounds'
import { litter } from './litter'
import { TILE_Z, unmercX, unmercY } from '../geo'
import { upkeepAt } from './upkeep'
import { revealOf } from './plot'
import type { Plot, PlotWall } from './plot'
import { buildRoof, planRoof } from './roofs'
import { buildShore, shoreStyle, waterEdge, type Edge } from './shore'
import {
  CELLS, Cell, FacadeBuilder, FlatBuilder, Kind, NO_BAYS, Raster, SegGrid, Skin, SolidBuilder, cleanRing, clipLine, clipRing, inPoly, orientedBox,
  reverseRing, rgb, ringArea, segDist, shade, type RGB, type Ring, SQUARES
} from './shapes'
import { marksOn } from './landmarks'
import { Cls, type Atlas, type ChunkData, type DetailData, type Sign, type SmallWork, type Wet } from './types'

type Props = Record<string, string | number | boolean | undefined>
interface Poly { rings: Ring[]; box: [number, number, number, number]; p: Props }
interface Line { pts: number[]; box: [number, number, number, number]; p: Props }
interface Pt { x: number; y: number; p: Props }
export interface ParsedTile {
  tx: number; ty: number
  buildings: (Poly & { home: number })[]
  cover: Poly[]; use: Poly[]; water: Poly[]; bridges: Poly[]; plazas: Poly[]
  roads: Line[]; rails: Line[]; names: Line[]; streams: Line[]
  pois: Pt[]
  /** Famous buildings with a model of their own: outlines nobody can walk through */ marks: Ring[]
  /** Around them nothing modern stands */ quiet: { x: number; y: number; r: number; stone?: number }[]
  /** The way most streets run here (or cross each other), as an angle within a quarter turn */ grain: number
}

const EXT = 4096
const SUB = EXT / 4 // tile units per z16 chunk

const boxOf = (a: number[]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < a.length; i += 2) {
    if (a[i] < x0) x0 = a[i]; if (a[i] > x1) x1 = a[i]
    if (a[i + 1] < y0) y0 = a[i + 1]; if (a[i + 1] > y1) y1 = a[i + 1]
  }
  return [x0, y0, x1, y1]
}
const hits = (b: number[], x0: number, y0: number, x1: number, y1: number) => b[0] <= x1 && b[2] >= x0 && b[1] <= y1 && b[3] >= y0

/** Deterministic hash so a building looks the same every time it is rebuilt. */
export const hash = (a: number, b = 0, c = 0) => {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export function parseTile(buf: ArrayBuffer, tx: number, ty: number): ParsedTile {
  const vt = new VectorTile(new PbfReader(new Uint8Array(buf)))
  const t: ParsedTile = { tx, ty, buildings: [], cover: [], use: [], water: [], bridges: [], plazas: [], roads: [], rails: [], names: [], streams: [], pois: [], marks: [], quiet: [], grain: 0 }
  const marks = marksOn(tx, ty, EXT)
  t.marks = marks.flatMap((q) => q.solid)
  t.quiet = marks.filter((q) => q.quiet).map((q) => ({ x: q.x, y: q.y, r: q.quiet, stone: q.stone }))
  const each = (name: string, fn: (type: number, geom: { x: number; y: number }[][], p: Props) => void) => {
    const l = vt.layers[name]
    if (!l) return
    const k = EXT / l.extent
    for (let i = 0; i < l.length; i++) {
      const f = l.feature(i)
      const g = f.loadGeometry()
      if (k !== 1) for (const r of g) for (const q of r) { q.x *= k; q.y *= k }
      fn(f.type, g as never, f.properties as Props)
    }
  }
  const flat = (r: { x: number; y: number }[], closed: boolean) => {
    const o: number[] = []
    for (const q of r) o.push(q.x, q.y)
    if (closed && o.length > 2 && o[0] === o[o.length - 2] && o[1] === o[o.length - 1]) o.length -= 2
    return o
  }
  const polys = (g: { x: number; y: number }[][], p: Props, out: Poly[]) => {
    for (const poly of classifyRings(g as never) as unknown as { x: number; y: number }[][][]) {
      const rings = poly.map((r) => clipRing(flat(r, true), 0, 0, EXT, EXT)).filter((r) => r.length >= 6)
      if (rings.length) out.push({ rings, box: boxOf(rings[0]), p })
    }
  }
  const lines = (g: { x: number; y: number }[][], p: Props, out: Line[]) => {
    for (const r of g) for (const piece of clipLine(flat(r, false), 0, 0, EXT, EXT)) out.push({ pts: piece.pts, box: boxOf(piece.pts), p })
  }

  const raw: Poly[] = []
  each('building', (type, g, p) => { if (type === 3 && !p.hide_3d) polys(g, p, raw) })
  for (const b of raw) {
    const cx = Math.min(EXT - 1, (b.box[0] + b.box[2]) / 2), cy = Math.min(EXT - 1, (b.box[1] + b.box[3]) / 2)
    if (marks.some((q) => q.clears(cx, cy))) continue
    t.buildings.push({ ...b, home: Math.floor(cx / SUB) + 4 * Math.floor(cy / SUB) })
  }
  each('landcover', (type, g, p) => { if (type === 3) polys(g, p, t.cover) })
  each('landuse', (type, g, p) => { if (type === 3) polys(g, p, t.use) })
  each('water', (type, g, p) => { if (type === 3 && p.brunnel !== 'tunnel') polys(g, p, t.water) })
  each('waterway', (type, g, p) => { if (type === 2 && p.brunnel !== 'tunnel') lines(g, p, t.streams) })
  each('transportation', (type, g, p) => {
    if (type === 3) polys(g, p, p.class === 'bridge' ? t.bridges : t.plazas)
    else if (type === 2 && p.brunnel !== 'tunnel' && !String(p.class).includes('construction')) {
      const c = p.class
      if (c === 'rail' || c === 'transit') { if (p.subclass !== 'subway') lines(g, p, t.rails) }
      else if (c !== 'ferry' && c !== 'aerialway') lines(g, p, t.roads)
    }
  })
  each('transportation_name', (type, g, p) => { if (type === 2 && p.name) lines(g, p, t.names) })
  each('poi', (type, g, p) => { if (type === 1) for (const r of g) for (const q of r) t.pois.push({ x: q.x, y: q.y, p }) })
  // Four times the angle makes streets that cross at right angles count as the same direction.
  let c4 = 0, s4 = 0
  for (const { pts, p } of t.roads) if (roadStyle(p)?.side) for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dy = pts[i + 3] - pts[i + 1], a = Math.atan2(dy, dx) * 4, l = Math.hypot(dx, dy)
    c4 += Math.cos(a) * l; s4 += Math.sin(a) * l
  }
  t.grain = Math.atan2(s4, c4) / 4
  return t
}

/* ------------------------------------------------------------------ roads */

interface RoadStyle { cls: Cls; w: number; oneway: number; color: RGB; kind: Kind; side: number; order: number }
const ASPHALT = rgb(0x5a5c5e), ASPHALT_OLD = rgb(0x767676), KLINKER = rgb(0x8a5f50), RED = rgb(0x9a4a3c)
const CABLE = rgb(0x17181a), PAVER = rgb(0xa8a39a), GUTTER = rgb(0x6b6862), BAY = rgb(0x6d6a66), GRAVEL = rgb(0xa89878), DIRT = rgb(0x8d7a5c), PAINT = rgb(0xece9de)

function roadStyle(p: Props, pedestrian?: { color: RGB; kind: Kind }): RoadStyle | null {
  const oneway = p.oneway === 1 || p.oneway === -1 ? 1 : 0
  const unpaved = p.surface === 'unpaved'
  const s = (cls: Cls, w: number, side: number, order: number, color = ASPHALT, kind: Kind = Kind.Asphalt): RoadStyle =>
    unpaved ? { cls, w, oneway, color: GRAVEL, kind: Kind.Earth, side: 0, order } : { cls, w, oneway, color, kind, side, order }
  const ramp = p.ramp === 1
  switch (p.class) {
    case 'motorway': return s(Cls.Motorway, ramp ? 5 : 11, 0, 9)
    case 'trunk': return s(Cls.Trunk, ramp ? 5 : oneway ? 7.5 : 11, 0, 8)
    case 'primary': return s(Cls.Primary, ramp ? 5 : oneway ? 7 : 10, 2.4, 7)
    case 'secondary': return s(Cls.Secondary, oneway ? 6 : 8.4, 2.2, 6)
    case 'tertiary': return s(Cls.Tertiary, oneway ? 4.6 : 7.2, 2.1, 5)
    case 'minor': return s(Cls.Minor, oneway ? 3.8 : 5.2, 1.7, 4, ASPHALT_OLD, Kind.AsphaltOld)
    case 'busway': return s(Cls.Busway, 3.6, 0, 5)
    case 'service': return s(Cls.Service, 3.4, 0, 3, ASPHALT_OLD, Kind.AsphaltOld)
    case 'track': return { cls: Cls.Track, w: 2.6, oneway: 0, color: DIRT, kind: Kind.Earth, side: 0, order: 2 }
    case 'raceway': return s(Cls.Service, 8, 0, 3)
    case 'path':
      switch (p.subclass) {
        case 'cycleway': return s(Cls.Cycleway, 2.5, 0, 3.5, RED)
        case 'pedestrian': return s(Cls.Pedestrian, 4.6, 0, 2.5, pedestrian?.color ?? KLINKER, pedestrian?.kind ?? Kind.Brick)
        case 'steps': return s(Cls.Steps, 2, 0, 1, PAVER, Kind.Paver)
        case 'platform': return s(Cls.Footway, 2.4, 0, 1, PAVER, Kind.Paver)
        case 'footway': case 'corridor': return s(Cls.Footway, 1.9, 0, 1, PAVER, Kind.Paver)
        default: return { cls: Cls.Path, w: 1.5, oneway: 0, color: p.surface === 'paved' ? PAVER : DIRT, kind: p.surface === 'paved' ? Kind.Paver : Kind.Earth, side: 0, order: 1 }
      }
  }
  return null
}

/** Streets with a pavement on either side: those that have houses along them. Their carriageway lies lower. */
const lowStreets = new WeakMap<ParsedTile, Set<unknown>>()
function lowOf(t: ParsedTile, unit: number, bare: boolean) {
  let set = lowStreets.get(t)
  if (set) return set
  lowStreets.set(t, (set = new Set()))
  const m = 16 / unit
  for (const r of t.roads) {
    const st = roadStyle(r.p)
    if (!st?.side || (bare && st.cls === Cls.Minor)) continue
    if (r.p.brunnel === 'bridge') { set.add(r); continue }
    const n = r.pts.length / 2, at = [0, Math.floor(n / 2), n - 1].map((i) => [r.pts[i * 2], r.pts[i * 2 + 1]])
    if (n === 2) at[1] = [(at[0][0] + at[2][0]) / 2, (at[0][1] + at[2][1]) / 2]
    if (t.buildings.some((b) => at.some(([x, y]) => x > b.box[0] - m && x < b.box[2] + m && y > b.box[1] - m && y < b.box[3] + m))) set.add(r)
  }
  return set
}

/* -------------------------------------------------------------- buildings */

const CSS: Record<string, number> = {
  white: 0xeeeae0, black: 0x33312f, red: 0x9a4335, brown: 0x7b5440, grey: 0x8f8f8c, gray: 0x8f8f8c, silver: 0xb9bcbd, yellow: 0xd9b95c,
  orange: 0xc87f45, green: 0x71855f, blue: 0x5f7f9c, beige: 0xdccdaa, cream: 0xe9dfc4, pink: 0xd3a49b, maroon: 0x6e3530, tan: 0xc4a77d,
  lightgrey: 0xc6c6c2, lightgray: 0xc6c6c2, darkgrey: 0x5d5e60, darkgray: 0x5d5e60, purple: 0x7a6486, sandybrown: 0xc99b6b, lightbrown: 0xa98364,
}
function parseColour(v: unknown): RGB | null {
  if (typeof v !== 'string') return null
  const s = v.trim().toLowerCase()
  if (s in CSS) return rgb(CSS[s])
  let m = /^#?([0-9a-f]{6})$/.exec(s)
  if (m) return rgb(parseInt(m[1], 16))
  m = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s)
  return m ? rgb(parseInt(m[1] + m[1] + m[2] + m[2] + m[3] + m[3], 16)) : null
}

const bright = (c: RGB) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722
/** Nothing outdoors gives back more than part of the light: hold what is brighter than `top` back, keeping its hue. */
const worn = (c: RGB, top: number, k = 0.45): RGB => { const l = bright(c); return l > top ? shade(c, (top + (l - top) * k) / l) : c }
/** Building colours in the map are often pure paint-box colours. Facades are never that strong. */
const faded = (c: RGB): RGB => {
  const l = bright(c), hi = Math.max(...c), low = Math.min(...c), k = hi > 0 ? Math.min(1, 0.55 / ((hi - low) / hi + 1e-6)) : 1
  return c.map((v) => l + (v - l) * k * 0.9) as RGB
}

const SHOPS = new Set(['shop', 'clothing_store', 'restaurant', 'cafe', 'fast_food', 'bar', 'beer', 'bakery', 'grocery', 'bank', 'art_gallery', 'ice_cream', 'pharmacy', 'music', 'laundry', 'alcohol_shop', 'butcher', 'lodging', 'post', 'library', 'cinema', 'theatre', 'museum'])

/** Land that is open in reality too: nobody walls it in */
const OPEN = new Set(['park', 'recreation_ground', 'garden', 'golf_course', 'flowerbed', 'allotments', 'vineyard', 'orchard', 'scrub', 'heath', 'village_green', 'pitch', 'track', 'playground', 'cemetery', 'stadium', 'zoo', 'theme_park', 'railway', 'quarry'])
const CAFES = new Set(['restaurant', 'cafe', 'bar', 'beer', 'ice_cream'])
const FOOD = new Set(['grocery', 'bakery', 'butcher'])

export interface Ctx { unit: number; lat: number; iso: string; country: Country; atlas: Atlas; left: boolean }

/** Everything in one block. The small work on its buildings is a lot of geometry, so it is only made for the squares asked for, */
export const buildChunk = (t: ParsedTile, sx: number, sy: number, ctx: Ctx, small: number[]) => build(t, sx, sy, ctx, small, true) as ChunkData
/** or afterwards, once somebody comes near. */
export const buildSmall = (t: ParsedTile, sx: number, sy: number, ctx: Ctx, small: number[]) => build(t, sx, sy, ctx, small, false) as SmallWork[]

function build(t: ParsedTile, sx: number, sy: number, { unit, lat, iso, country, atlas, left }: Ctx, squares: number[], all: boolean): ChunkData | SmallWork[] {
  const X0 = sx * SUB, Y0 = sy * SUB, X1 = X0 + SUB, Y1 = Y0 + SUB
  const size = SUB * unit
  const M = (r: number[]) => {
    const o = new Array<number>(r.length)
    for (let i = 0; i < r.length; i += 2) { o[i] = (r[i] - X0) * unit; o[i + 1] = (r[i + 1] - Y0) * unit }
    return o
  }
  const PAD = 30 / unit
  const inChunk = (b: number[], pad = 0) => hits(b, X0 - pad, Y0 - pad, X1 + pad, Y1 + pad)

  const apron = new FlatBuilder(), cover = new FlatBuilder(), water = new FlatBuilder()
  const walk = new FlatBuilder(), road = new FlatBuilder(), marks = new FlatBuilder(), low = new FlatBuilder(), lowMarks = new FlatBuilder()
  const misc = new SolidBuilder(), fac = new FacadeBuilder(SQUARES), small = new Map(squares.map((k) => [k, new FacadeBuilder()]))

  const grain = { ux: Math.cos(t.grain), uz: Math.sin(t.grain), x: sx * size, z: sy * size }
  apron.grain = grain

  /* Paving is selected before roads are styled. */
  const zone = (k: number) => hash(Math.floor((t.tx * 4 + sx) / 2), Math.floor((t.ty * 4 + sy) / 2), k)
  const laid = (c: WallChoice, r: number) => {
    const m = atlas.surfaces[c.surface] ?? atlas.surfaces.pavers
    return { kind: m.layer as Kind, color: worn(c.tints?.length ? rgb(c.tints[Math.floor(r * c.tints.length) % c.tints.length]) : m.mean, 0.26) }
  }
  const side = laid(choose(country.street.sidewalk, zone(1)), zone(2)), lane = laid(choose(country.street.lane, zone(3)), zone(4))
  const square = country.street.square ? laid(choose(country.street.square, zone(5)), zone(6)) : side

  /* --- road network: styled lines and a lookup grid --- */
  type Way = { pts: number[]; st: RoadStyle; bridge: number; layer: number; key: number; /** has pavements, and lies a step below them */ low: boolean }
  const pools: Float32Array[] = []
  type S = { ax: number; az: number; bx: number; bz: number; w: number; cls: Cls; bridge: number; low: boolean }
  const ways: Way[] = []
  const grid = new SegGrid<S>()
  const nodeDeg = new Map<number, number>()
  const nodeKey = (x: number, y: number) => Math.round(x) * 8192 + Math.round(y)
  const segs: number[] = [], sunk = lowOf(t, unit, !!BARE[country.code]), arms = new Map<number, Arm[]>()
  for (const r of t.roads) {
    if (!inChunk(r.box, PAD)) continue
    const key = hash(t.tx * EXT + r.pts[0], t.ty * EXT + r.pts[1], r.pts.length)
    const paving = country.street.square ? laid(choose(country.street.square, key), hash(key * 1e9, 17)) : side
    const st = roadStyle(r.p, paving)
    if (!st) continue
    const pts = M(r.pts)
    const bridge = r.p.brunnel === 'bridge' ? 1 : 0
    ways.push({ pts, st, bridge, layer: Number(r.p.layer ?? 0) || (bridge ? 1 : 0), key: hash(t.tx * EXT + r.pts[0], t.ty * EXT + r.pts[1], r.pts.length) * 1e6 | 0, low: sunk.has(r) })
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = { ax: pts[i], az: pts[i + 1], bx: pts[i + 2], bz: pts[i + 3], w: st.w + st.side * 2, cls: st.cls, bridge, low: sunk.has(r) }
      grid.add(s)
      for (const j of [i, i + 2]) { const k = nodeKey(r.pts[j], r.pts[j + 1]); nodeDeg.set(k, (nodeDeg.get(k) ?? 0) + 1) }
      const l = Math.hypot(s.bx - s.ax, s.bz - s.az)
      if (s.low && l > 0.5) for (const [j, d] of [[i, 1], [i + 2, -1]]) {
        const k = nodeKey(r.pts[j], r.pts[j + 1]), a: Arm = { ux: ((s.bx - s.ax) / l) * d, uz: ((s.bz - s.az) / l) * d, h: st.w / 2, l }, o = arms.get(k)
        o ? o.push(a) : arms.set(k, [a])
      }
      const mx = (r.pts[i] + r.pts[i + 2]) / 2, my = (r.pts[i + 1] + r.pts[i + 3]) / 2
      if (mx >= X0 && mx < X1 && my >= Y0 && my < Y1) segs.push(s.ax, s.az, s.bx, s.bz, st.w, st.cls, st.oneway, bridge)
    }
  }
  const nearRoad = (x: number, z: number, margin: number) => {
    for (const s of grid.near(x, z, margin + 8)) if (segDist(x, z, s.ax, s.az, s.bx, s.bz).d < s.w / 2 + margin) return true
    return false
  }

  /* --- buildings --- */
  const mine = t.buildings.filter((b) => b.home === sx + 4 * sy)
  const size2 = (b: Poly) => Math.abs(ringArea(b.rings[0]))
  /** Outlines and parts often share walls. Drop near-duplicates, nudge contained parts out so walls never coincide. */
  const nested = (b: Poly) => {
    const cx = (b.box[0] + b.box[2]) / 2, cy = (b.box[1] + b.box[3]) / 2, a = size2(b), h = Number(b.p.render_height)
    let inside = false
    for (const o of t.buildings) {
      if (o === b || !hits(o.box, cx, cy, cx, cy) || !inPoly(o.rings, cx, cy)) continue
      const oa = size2(o), oh = Number(o.p.render_height)
      if (a / oa > 0.85 && a / oa < 1.18 && Number(b.p.render_min_height ?? 0) === Number(o.p.render_min_height ?? 0) && (h < oh || (h === oh && t.buildings.indexOf(o as never) < t.buildings.indexOf(b as never)))) return 'drop'
      if (a < oa) inside = true
    }
    return inside ? 'part' : 'own'
  }
  const nearB = t.buildings.filter((b) => inChunk(b.box, PAD)).map((b) => ({ rings: b.rings.map(M), box: M(b.box), top: b.p.render_height === undefined || Number(b.p.render_height) === 5 ? (size2(b) * unit * unit < 34 ? 3.3 : Infinity) : Number(b.p.render_height) }))
  /** Top of the highest building at a point, 0 in the open, Infinity where the map does not say how high it is. */
  const roofAt = (x: number, z: number) => { let top = 0; for (const b of nearB) if (b.top > top && x > b.box[0] && x < b.box[2] && z > b.box[1] && z < b.box[3] && inPoly(b.rings, x, z)) top = b.top; return top }
  const insideBuilding = (x: number, z: number) => roofAt(x, z) > 0

  const pois = t.pois.filter((q) => q.x > X0 - PAD && q.x < X1 + PAD && q.y > Y0 - PAD && q.y < Y1 + PAD)
  const shops = pois.filter((q) => q.p.name && SHOPS.has(String(q.p.class))).map((q) => ({ x: (q.x - X0) * unit, z: (q.y - Y0) * unit, p: q.p, used: false }))
  const signs: Sign[] = []
  /** The words over the shops go with the small work of their square. */
  const words = new Map(squares.map((k) => [k, [] as Sign[]]))
  /** Small streets that are asphalt from wall to wall here */
  const bare = BARE[country.code], isBare = (s: { cls: Cls; low: boolean }) => !!bare && !s.low && (s.cls === Cls.Minor || s.cls === Cls.Service)
  const sight: number[] = []
  const solidRings: Ring[][] = []

  /* what kind of neighbourhood is this? */
  const uses = t.use.filter((u) => inChunk(u.box, PAD))
  const useAt = (tx: number, ty: number) => { for (const u of uses) if (tx > u.box[0] && tx < u.box[2] && ty > u.box[1] && ty < u.box[3] && inPoly(u.rings, tx, ty)) return String(u.p.class); return '' }
  const bustle = (x: number, z: number) => { let n = 0; for (const s of shops) if (Math.abs(s.x - x) < 75 && Math.abs(s.z - z) < 75) n++; return n }
  /** Share of the ground around here that is built on, counted per 60 m square. */
  const shares = new Map<string, number>()
  const packed = (x: number, z: number) => {
    const i = Math.round(x / 60), j = Math.round(z / 60), key = `${i},${j}`
    let sum = shares.get(key)
    if (sum === undefined) {
      sum = 0
      for (const b of nearB) { const X = (b.box[0] + b.box[2]) / 2 - i * 60, Z = (b.box[1] + b.box[3]) / 2 - j * 60; if (X * X + Z * Z < 6400) sum += Math.abs(ringArea(b.rings[0])) }
      shares.set(key, (sum /= Math.PI * 6400))
    }
    return sum
  }
  const { gaps, bollard = 'bollard-steel', enclosure = ['wall', 2.1] } = habitsOf(country.code)
  const hoodOf = (use: string, x: number, z: number, area: number, H: number, attached: number): Hood => {
    if (use === 'industrial' || use === 'railway' || use === 'garages') return 'works'
    if (H > 34) return use === 'residential' && H < 60 ? 'flats' : 'biz'
    const busy = bustle(x, z), dense = packed(x, z) > 0.36
    // Built wall to wall and of middling height: that is an old centre, whatever the land is zoned for.
    if (dense && H < 33 && area < 2600 && (attached > 0 ? H > 11 || busy >= 4 : busy >= 6)) return 'old'
    if (area > 1400 && H < 13 && use !== 'residential') return 'works'
    if (use === 'commercial' && area > 260) return 'biz'
    if (busy >= 9 || use === 'retail') return area > 900 && H > 14 ? 'biz' : 'old'
    if (area > 420 && H > 8.5) return 'flats'
    if (attached > 0) return busy >= 4 ? 'old' : 'row'
    return area < 320 && H < 12 ? 'villa' : 'flats'
  }
  const surfaceOf = (name: string) => atlas.surfaces[name]?.layer ?? -1
  /** Texture layer and the colour it should have. */
  const finish = (c: WallChoice, r: number) => {
    const s = atlas.surfaces[c.surface] ?? atlas.surfaces.stucco
    const tone = 0.9 + ((r * 17.3) % 1) * 0.2
    return { surface: s.layer, color: shade(worn(c.tints?.length ? rgb(c.tints[Math.floor(r * c.tints.length) % c.tints.length]) : s.mean, 0.42), tone) }
  }
  const spareOpening = Object.values(atlas.openings)[0] ?? { layer: 0, size: [1.2, 1.6] as [number, number] }
  const opening = (name: string) => atlas.openings[name] ?? spareOpening
  const fronts: Front[] = []

  for (const b of mine) {
    const wx = t.tx * EXT + Math.round((b.box[0] + b.box[2]) / 2), wy = t.ty * EXT + Math.round((b.box[1] + b.box[3]) / 2)
    const seed = hash(wx, wy), rand = (k: number) => hash(wx, wy, 100 + k)
    /** The same for a whole stretch of street, so terraces share their looks. */
    const block = (k: number) => hash(Math.floor(wx / 300), Math.floor(wy / 300), 200 + k)
    const rings = b.rings.map((r, i) => {
      const m = cleanRing(M(r))
      return ringArea(m) > 0 === (i === 0) ? m : reverseRing(m)
    }).filter((r) => r.length >= 6)
    if (!rings.length) continue
    const area = Math.abs(ringArea(rings[0]))
    if (area < 4) continue
    const role = nested(b)
    if (role === 'drop') continue
    if (role === 'part') {
      const mx = ((b.box[0] + b.box[2]) / 2 - X0) * unit, mz = ((b.box[1] + b.box[3]) / 2 - Y0) * unit, k = 1 + 0.14 / Math.sqrt(area)
      for (const r of rings) for (let i = 0; i < r.length; i += 2) { r[i] = mx + (r[i] - mx) * k; r[i + 1] = mz + (r[i + 1] - mz) * k }
    }
    const box = orientedBox(rings[0]), square = (v: number) => Math.max(0, Math.min(SQUARES - 1, Math.floor((v / size) * SQUARES)))
    const cell = square(box.cz) * SQUARES + square(box.cx), near = small.get(cell), real: Sign[] = []
    if (!all && !near) continue

    /* walls: which way they face, what is in front of them */
    type Side = PlotWall & { run: number; u: number; skip: boolean; /** How far up the neighbour reaches */ behind: number }
    const edges: Side[] = [], runs: { len: number; street: number; party: boolean }[] = []
    let attached = 0
    for (const r of rings) {
      const n = r.length / 2, first = edges.length
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1], l = Math.hypot(bx - ax, bz - az) || 1e-6
        const nx = (bz - az) / l, nz = -(bx - ax) / l
        // Edges created by cutting at the tile border are not real walls.
        const on = (p: number, q: number, o: number, lim: number) => Math.abs(p / unit + o - lim) < 0.02 && Math.abs(q / unit + o - lim) < 0.02
        const skip = on(ax, bx, X0, 0) || on(ax, bx, X0, EXT) || on(az, bz, Y0, 0) || on(az, bz, Y0, EXT)
        let street = Infinity, behind = 0
        if (l > 1.2 && !skip) {
          const mx = (ax + bx) / 2, mz = (az + bz) / 2
          // Covered up to where at least two of three points along it are.
          const cover = (d: number) => [0.25, 0.5, 0.75].map((k) => roofAt(ax + (bx - ax) * k + nx * d, az + (bz - az) * k + nz * d)).sort((a, b) => a - b)[1]
          behind = cover(0.45)
          // A lean-to or a sliver between two outlines is no neighbour: the wall behind it has windows.
          if (behind > 4 && l > 3 && !cover(2.6)) behind = 0
          if (!behind) for (const g of grid.near(mx, mz, 26)) {
            const d = segDist(mx, mz, g.ax, g.az, g.bx, g.bz)
            if (d.d < street && ((d.x - mx) * nx + (d.z - mz) * nz) / (d.d || 1) > 0.5) street = d.d
          }
        }
        // In some countries mappers leave a hand's breadth to a metre between houses that touch.
        if (behind || (gaps && l > 3 && !skip && [0.3, 0.7].every((k) => roofAt(ax + (bx - ax) * k + nx * 1.15, az + (bz - az) * k + nz * 1.15)))) attached++
        edges.push({ ax, az, bx, bz, l, nx, nz, street, party: false, behind, run: 0, u: 0, skip })
      }
      // Join gently bending edges into one run so curved facades get continuous windows.
      const bend = (i: number) => { const a = edges[first + i], q = edges[first + ((i + n - 1) % n)]; return Math.hypot(a.nx - q.nx, a.nz - q.nz) }
      let start = 0
      for (let i = 0; i < n; i++) if (bend(i) > 0.4) { start = i; break }
      for (let q = 0; q < n; q++) {
        const e = edges[first + ((start + q) % n)]
        if (q === 0 || bend((start + q) % n) > 0.4) runs.push({ len: 0, street: Infinity, party: true })
        const run = runs[runs.length - 1]
        e.run = runs.length - 1; e.u = run.len
        run.len += e.l; run.street = Math.min(run.street, e.street)
      }
    }

    const cx = box.cx, cz = box.cz
    const min = Number(b.p.render_min_height ?? 0)
    let H = Number(b.p.render_height ?? 5)
    const unknown = H === 5 && min === 0, use = useAt((b.box[0] + b.box[2]) / 2, (b.box[1] + b.box[3]) / 2)
    // A tall building that somebody mapped as blue is one of glass, not one painted blue.
    const painted = parseColour(b.p.colour), glassy = !!painted && H - min > 16 && painted[2] > painted[0] * 1.5
    const bx = (b.box[0] + b.box[2]) / 2, by = (b.box[1] + b.box[3]) / 2, calm = t.quiet.find((q) => Math.hypot(bx - q.x, by - q.y) < q.r), old = calm?.stone !== undefined
    const hood = calm ? (area > 260 ? 'old' : 'villa') : glassy ? 'biz' : hoodOf(use, cx, cz, area, unknown ? 9 : H, attached), look = country.hoods[hood]
    // The tile schema writes 5 m when OSM has no height: use what is usual in this neighbourhood.
    if (unknown && calm) H = area < 34 ? 2.4 + seed : 3.2 + seed * 2.6
    else if (unknown) H = area < 34 ? 2.6 + seed * 0.7 : (look.floors[0] + Math.floor((rand(1) * 0.5 + block(1) * 0.5) * (look.floors[1] - look.floors[0] + 0.99))) * look.storey + (hood === 'works' ? 1 : 1.6 + rand(2) * 1.4)
    if (H <= min + 0.3) continue
    // A tower has windows above the roof of a lower neighbour; the ones behind it cannot be seen anyway.
    for (const e of edges) { e.party = e.behind > H - 3.5; runs[e.run].party &&= e.party || e.l < 0.6 }

    const tower = area < 34 && H - min > 9
    const shed = old || !tower && (area < 34 || H - min < 2.9)
    const here = shops.filter((s) => !s.used && s.x > cx - box.hl - 14 && s.x < cx + box.hl + 14 && s.z > cz - box.hl - 14 && s.z < cz + box.hl + 14 && inPoly(rings, s.x, s.z))
    const main = edges.reduce<Side | null>((m, e) => (e.street < 26 && e.l > 2 && (!m || e.l - e.street * 0.35 > m.l - m.street * 0.35) ? e : m), null)
    const shop = !shed && min === 0 && H > 4 && !!main && (here.length > 0 || rand(3) < (look.shopOdds ?? 0) * (main.street < 14 ? 1 : 0.2))
    const same = hood === 'row' || hood === 'flats' ? 0.75 : 0.25
    const pickOne = (k: number) => (rand(k) < same ? block(k) : rand(k + 50))
    const curtains = look.windows.filter(([n]) => opening(n).size[0] > 2.9)
    const windowId = choose(glassy && curtains.length ? curtains : look.windows, pickOne(4)), doorId = choose(look.doors, pickOne(5)), shopId = choose(look.shops, rand(6))
    const wall = finish(old ? { surface: 'limestone', tints: [calm!.stone!] } : choose(look.walls, pickOne(7)), rand(8))
    if (painted && !glassy) wall.color = worn(faded(painted), 0.42)
    const roof = finish(choose(look.roofs, pickOne(9)), rand(10))
    const win = opening(windowId), door = opening(doorId), shopFront = opening(shopId)
    const office = win.size[0] > 2.9
    const kind = shed ? Skin.Wall : (office ? 1 : 0) + (shop ? 2 : 0)

    const plan: Plot['plan'] = (len, h, w) => {
      const facing = !!w && w.street < 26, party = !!w && w.party
      if (shed || party || len < 1.5) return NO_BAYS
      const ground = shop && facing && len > 2.6 && h > 4 ? 3.6 : 0
      const rows = Math.max(1, Math.round((h - ground) / (office ? 3.7 : look.storey)))
      const pitch = office ? win.size[0] : Math.max(win.size[0] + 0.35, look.bay) * (facing ? 1 : 1.35)
      const bays = office ? Math.max(1, Math.round(len / pitch)) : Math.floor((len - 0.4) / pitch + 0.3)
      const front = main && w && w.ax === main.ax && w.az === main.az
      return { bays, floors: rows, ground, doorAt: front && !ground && bays ? Math.floor(rand(11) * Math.min(bays, 3)) : -1, open: win.layer, door: door.layer, shop: shopFront.layer, reveal: office ? 0 : revealOf(plot) }
    }
    const plot: Plot = {
      rings, walls: edges.filter((e) => !e.skip), box, boxy: rings.length === 1 && rings[0].length <= 24 && area / box.area > 0.8, area, min, height: H,
      code: country.code, iso, hood, look, rand, seed, wall, roof, surface: surfaceOf, opening: (n) => atlas.openings[n]?.layer ?? -1, openingSize: (n) => opening(n).size, shop, addSign: (s) => { if (!real.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < (o.max + s.max) / 2 && Math.abs(o.y - s.y) < 0.8)) words.get(cell)?.push(s) }, windowId, kind, plan,
    }
    fac.at(cx / size, cz / size)
    const top = planRoof(plot), eaves = Math.max(min + 0.3, top.eaves)
    const walls = edges.filter((e) => !e.skip && !e.party && e.l > 2.4)
    /* shop signs: put each named place on the wall that faces a street */
    if (min === 0 && H > 3.2 && here.length) {
      const used = new Map<object, [number, number][]>()
      for (const s of here) {
        s.used = true
        let best: { w: Side; score: number; u: number } | null = null
        for (const w of walls) {
          const d = segDist(s.x, s.z, w.ax, w.az, w.bx, w.bz), score = d.d * 0.6 + Math.min(30, w.street)
          if (!best || score < best.score) best = { w, score, u: d.t * w.l }
        }
        if (!best || signs.length >= 210) continue
        const { w } = best
        let want = Math.min(3.6, w.l * 0.86), u = Math.max(want / 2 + 0.1, Math.min(w.l - want / 2 - 0.1, best.u)), y = Math.min(shop ? 3.24 : 3.05, H - 0.4), h = 0.68
        const run = runs[w.run], bays = plan(run.len, eaves - min, { ...w, l: run.len, street: run.street, party: run.party })
        if (bays.ground) {
          // In the middle of one shop's board, not across two
          const n = Math.max(1, Math.floor(run.len / shopFront.size[0] + 0.4)), one = run.len / n, at = (Math.floor((w.u + best.u) / one) + 0.5) * one - w.u, low = Math.min(shopFront.size[1], bays.ground - 0.55)
          if (at - one / 2 > -0.3 && at + one / 2 < w.l + 0.3) { u = at; want = one - 0.6; y = (low + bays.ground) / 2 - 0.09; h = Math.min(0.6, bays.ground - low - 0.2) }
        }
        const taken = used.get(w) ?? []
        if (taken.some(([a, c]) => u - want / 2 < c && u + want / 2 > a)) continue
        taken.push([u - want / 2, u + want / 2]); used.set(w, taken)
        const named: Sign = {
          text: String(s.p['name:latin'] || s.p.name).slice(0, 34), max: want, nx: w.nx, nz: w.nz, tint: hash(Math.round(s.x * 10), Math.round(s.z * 10), 2), h,
          x: w.ax + ((w.bx - w.ax) * u) / w.l + w.nx * 0.09, y, z: w.az + ((w.bz - w.az) * u) / w.l + w.nz * 0.09,
        }
        real.push(named)
        if (all) signs.push(named)
      }
    }
    if (near) dress(near, plot, top)
    if (!all) continue
    /** A wall without openings, seen from outside */
    const plain = (e: Side) => fac.face([[e.bx, min, e.bz], [e.ax, min, e.az], [e.ax, eaves, e.az], [e.bx, eaves, e.bz]], wall.color, Skin.Wall, wall.surface, seed)
    for (const e of edges) {
      // Cut at the border of the map tile: closed with a plain wall, in case the other half is missing over there.
      if (e.skip) { plain(e); continue }
      const run = runs[e.run]
      if (kind < 0) { plain(e); continue }
      const bays = plan(run.len, eaves - min, { ...e, l: run.len, street: run.street, party: run.party })
      fac.windows(e.ax, e.az, e.bx, e.bz, min, eaves, wall.color, bays.ground ? kind : kind & 1, seed, wall.surface, bays, e.u, run.len)
    }
    buildRoof(fac, plot, top)
    if (min === 0 && eaves > 2.2) for (const e of edges) if (!e.skip && e.l > 0.3) sight.push(e.ax, e.az, e.bx, e.bz, eaves - 0.15)
    if (min === 0) for (const e of walls) if (e.street < 30) {
      const planted = hood === 'villa' || (hood === 'row' && rand(60) < (PLANTED[country.code] ?? .5))
      const shopPlants = hood === 'old' && e === main && e.l < 18 && rand(61) < (country.region === 'kansai' ? .68 : .27)
      fronts.push({ ...e, green: planted || shopPlants, door: e === main })
    }

    if (min < 2.2) solidRings.push(rings)

    // Paved ground hugging each building; overlapping aprons merge into continuous city paving.
    if (area > 34) {
      const g = hood === 'villa' ? 1.4 : Math.min(7, 2.5 + H * 0.3)
      const { ux, uz, hl, hw } = box
      let floor = side
      if (bare && hood !== 'biz') {
        let best = Infinity
        for (const s of grid.near(cx, cz, hl + 14)) if (s.cls <= Cls.Service) { const d = segDist(cx, cz, s.ax, s.az, s.bx, s.bz).d - s.w / 2; if (d < best) { best = d; floor = isBare(s) ? lane : side } }
      }
      apron.quad(cx - ux * (hl + g), cz - uz * (hl + g), cx + ux * (hl + g), cz + uz * (hl + g), (hw + g) * 2, floor.color, floor.kind)
    }
  }
  const work = [...small].map(([cell, f]) => ({ cell, f: f.facades(), signs: words.get(cell)! }))
  if (!all) return work

  /* --- ground cover --- */
  const clipPoly = (p: Poly) => p.rings.map((r) => clipRing(r, X0, Y0, X1, Y1)).filter((r, i, a) => a[0].length && r.length).map(M)
  const paint = (list: Poly[], look: (p: Props, q: Poly) => [RGB, Kind] | null) => {
    for (const p of list) {
      if (!inChunk(p.box)) continue
      const l = look(p.p, p)
      if (!l) continue
      const r = clipPoly(p)
      if (r.length) cover.poly(r, l[0], l[1])
    }
  }
  const area = (p: Poly) => Math.abs(ringArea(p.rings[0]))
  paint([...t.cover].sort((a, b) => area(b) - area(a)), (p) => {
    switch (p.class) {
      case 'wood': return [rgb(0x5d5138), Kind.Forest]
      case 'grass':
        if (p.subclass === 'park' || p.subclass === 'recreation_ground') return [rgb(0x697d47), Kind.Grass]
        if (p.subclass === 'garden' || p.subclass === 'flowerbed' || p.subclass === 'shrubbery') return [rgb(0x637745), Kind.Grass]
        if (p.subclass === 'scrub' || p.subclass === 'heath') return [rgb(0x7a7f4a), Kind.Meadow]
        return [rgb(0x74814a), Kind.Meadow]
      case 'farmland': return [rgb(0x9c9554), Kind.Meadow]
      case 'wetland': return [rgb(0x68794f), Kind.Meadow]
      case 'sand': return [rgb(0xc4ac7c), Kind.Sand]
      case 'rock': return [rgb(0x93908a), Kind.Earth]
      case 'ice': return [rgb(0xe8eef2), Kind.Plain]
    }
    return null
  })
  paint(t.use, (p, q) => {
    switch (p.class) {
      case 'pitch': return area(q) * unit * unit < 1100 ? [[rgb(0x4a7254), rgb(0x8c4f3a), rgb(0x46698a)][Math.floor(hash(q.box[0], q.box[1]) * 3)], Kind.Court] : [rgb(0x5c7f4c), Kind.Grass]
      case 'track': return [rgb(0x9a4f3b), Kind.Court]
      case 'playground': return [rgb(0xb49a70), Kind.Sand]
      case 'cemetery': return [rgb(0x6d8a52), Kind.Grass]
      case 'railway': return [rgb(0x857d73), Kind.Ballast]
    }
    return null
  })

  /* --- water, seen through a hole in the ground --- */
  const waterHere = t.water.filter((w) => inChunk(w.box, PAD)).map((w) => {
    const rings = w.rings.map(M)
    return { rings, box: boxOf(rings[0]), src: w }
  })
  const inWater = (x: number, z: number) => waterHere.some((w) => x > w.box[0] && x < w.box[2] && z > w.box[1] && z < w.box[3] && inPoly(w.rings, x, z))
  const edgeList: Edge[] = [], bankList: Edge[] = []
  let wet: Wet | undefined, widest = 0
  for (const w of waterHere) {
    if (!inChunk(w.src.box)) continue
    const clipped = clipPoly(w.src)
    if (!clipped.length) continue
    water.poly(clipped, [0, 0, 0], Kind.Plain)
    for (const r of clipped) pools.push(new Float32Array(r))
    const extent = Math.abs(ringArea(w.rings[0])), across = (2 * extent) / ringLength(w.rings[0]), cls = String(w.src.p.class)
    if (extent > widest) { widest = extent; wet = cls === 'ocean' || cls === 'dock' ? 'harbour' : cls === 'canal' ? 'canal' : cls === 'river' ? (across < 28 ? 'canal' : 'river') : 'pond' }
    for (const r of clipped) {
      const out = ringArea(r) > 0 ? 1 : -1
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length
        const ax = r[i], az = r[i + 1], bx = r[j], bz = r[j + 1]
        const l = Math.hypot(bx - ax, bz - az)
        if (l < 0.05) continue
        const e = waterEdge(ax, az, bx, bz, r === clipped[0] ? out : -out)
        // Test the dry side for an adjoining polygon. Geometry and berths
        // use the opposite direction, from the coping into the water.
        const mx = (ax + bx) / 2 - e.nx * 0.6, mz = (az + bz) / 2 - e.nz * 0.6
        // No wall along the chunk border or where two water areas touch.
        const edge = (a: number, b: number, v: number) => Math.abs(a - v) < 0.01 && Math.abs(b - v) < 0.01
        if (edge(ax, bx, 0) || edge(ax, bx, size) || edge(az, bz, 0) || edge(az, bz, size) || inWater(mx, mz)) continue
        // Ponds and lakes away from any paving keep a natural bank.
        if (nearRoad(mx, mz, 7) || insideBuilding(mx - e.nx * 6, mz - e.nz * 6)) edgeList.push(e)
        else bankList.push(e)
      }
    }
  }
  for (const s of t.streams) {
    if (!inChunk(s.box)) continue
    const w = s.p.class === 'river' ? 6 : s.p.class === 'canal' ? 4 : s.p.class === 'stream' ? 1.8 : 1.1
    for (const c of clipLine(s.pts, X0, Y0, X1, Y1)) {
      const p = M(c.pts)
      if (inWater(p[0], p[1]) || inWater(p[p.length - 2], p[p.length - 1])) continue
      cover.ribbon(p, w, rgb(0x4d6a6e), Kind.Plain)
    }
  }

  /* --- paint roads --- */
  walk.grain = grain
  paint2(t.plazas, (p) => (p.subclass === 'platform' ? [PAVER, Kind.Paver] : p.class === 'path' ? [square.color, square.kind] : [ASPHALT_OLD, Kind.AsphaltOld]))
  paint2(t.bridges, () => [rgb(0x8d8a84), Kind.Paver])
  function paint2(list: Poly[], look: (p: Props) => [RGB, Kind]) {
    for (const p of list) {
      if (!inChunk(p.box)) continue
      const r = clipPoly(p)
      if (r.length) walk.poly(r, ...look(p.p))
    }
  }
  ways.sort((a, b) => a.layer - b.layer || a.st.order - b.st.order)
  const local = ways.map((w) => ({ w, pieces: clipLine(w.pts, 0, 0, size, size) })).filter((l) => l.pieces.length)
  // Sidewalks only where there are buildings close to the street.
  const built = (x: number, z: number) => nearB.some((b) => x > b.box[0] - 16 && x < b.box[2] + 16 && z > b.box[1] - 16 && z < b.box[3] + 16)
  const follows = (p: number[]) => {
    for (let i = 0; i + 3 < p.length; i += 2) { const a = Math.atan2(p[i + 3] - p[i + 1], p[i + 2] - p[i]) - t.grain; if (Math.abs(Math.sin(a * 2)) > 0.09) return false }
    return true
  }
  for (const { w, pieces } of local) for (const c of pieces) {
    const wide = isBare({ cls: w.st.cls, low: w.low }) && w.st.side > 0
    if (wide && built(c.pts[0], c.pts[1])) apron.ribbon(c.pts, 9.5, lane.color, lane.kind, true, c.start)
    if (!w.low) continue
    // Where the street runs with the grain the slabs carry on across the whole pavement.
    walk.grain = follows(c.pts) ? grain : null
    walk.ribbon(c.pts, w.st.w + w.st.side * 2, side.color, side.kind, true, c.start)
    // City streets are paved out to the quay or the next block, not edged with lawn.
    apron.ribbon(c.pts, w.st.w + w.st.side * 2 + 11, side.color, side.kind, true, c.start)
  }
  /* --- what the ground is, cell by cell --- */
  const cells = new Raster(size)
  cells.d.fill(Cell.Grass)
  const soft = (k: number) => (k === Kind.Grass || k === Kind.Meadow || k === Kind.Forest ? Cell.Grass : Cell.Open)
  cells.flat(apron, () => Cell.Open); cells.flat(cover, soft); cells.flat(water, () => Cell.Water); cells.flat(walk, soft)
  const cellAt = (x: number, z: number) => cells.d[Math.min(CELLS - 1, Math.max(0, Math.floor((z / size) * CELLS))) * CELLS + Math.min(CELLS - 1, Math.max(0, Math.floor((x / size) * CELLS)))]

  // Where a footpath crosses paving it is part of it; only over grass and earth is it a strip of its own.
  walk.grain = grain
  const paths = new Map<Way, { pts: number[]; start: number }[]>()
  for (const { w, pieces } of local) {
    if (w.st.cls !== Cls.Footway || w.st.kind !== Kind.Paver || w.bridge) continue
    const own: { pts: number[]; start: number }[] = []
    paths.set(w, own)
    for (const { pts, start } of pieces) {
      let cur: { pts: number[]; start: number } | null = null, s = start
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const [ax, az, bx, bz] = pts.slice(i, i + 4), paved = [0.1, 0.3, 0.5, 0.7, 0.9].filter((k) => cellAt(ax + (bx - ax) * k, az + (bz - az) * k) === Cell.Open).length > 3
        if (paved) { walk.ribbon([ax, az, bx, bz], w.st.w, side.color, side.kind); cur = null } else if (cur) cur.pts.push(bx, bz); else own.push((cur = { pts: [ax, az, bx, bz], start: s }))
        s += Math.hypot(bx - ax, bz - az)
      }
    }
  }
  walk.grain = null
  const lanes: Lane[] = local.flatMap(({ w, pieces }) => pieces.map((c) => {
    const m = Math.floor(c.pts.length / 4) * 2
    return { pts: c.pts, w: w.st.w, side: w.st.side, cls: w.st.cls, oneway: w.st.oneway, bridge: w.bridge, bare: isBare({ cls: w.st.cls, low: w.low }), built: (w.low || !!bare) && built(c.pts[m], c.pts[m + 1]), key: w.key }
  }))
  /* Carriageways between pavements lie a step lower: first a strip of gutter along the edge, then the asphalt. */
  const hollow = new Hollow(), GUTTER_W = 0.3
  for (const w of ways) if (w.low) for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [ax, az, bx, bz] = w.pts.slice(i, i + 4)
    hollow.strip(ax, az, bx, bz, w.st.w)
    const bend = i > 0 ? Math.abs(Math.sin((Math.atan2(bz - az, bx - ax) - Math.atan2(az - w.pts[i - 1], ax - w.pts[i - 2])) / 2)) : 1
    if (bend >= 0.02) hollow.disc(ax, az, w.st.w / 2)
    if (i + 5 > w.pts.length) hollow.disc(bx, bz, w.st.w / 2)
  }
  const laneOf = (w: Way) => (w.st.kind === Kind.AsphaltOld && w.st.cls === Cls.Minor ? lane : { color: w.st.color, kind: w.st.kind })
  for (const { w, pieces } of local) if (w.low) for (const c of pieces) low.ribbon(c.pts, w.st.w, GUTTER, Kind.ConcreteRoad, true, c.start)
  const curves: { tri: Ring; w: number }[] = []
  for (const [k, list] of arms) {
    const x = (Math.floor(k / 8192) - X0) * unit, z = (k % 8192 - Y0) * unit
    if (x < -14 || z < -14 || x > size + 14 || z > size + 14) continue
    corners(x, z, list, (tri) => { hollow.add(tri); low.poly([tri], GUTTER, Kind.ConcreteRoad) }, GUTTER_W, (tri) => curves.push({ tri, w: 0 }))
  }
  for (const { tri } of curves) low.poly([tri], lane.color, lane.kind)
  for (const { w, pieces } of local) for (const c of paths.get(w) ?? pieces) {
    const l = laneOf(w)
    ;(w.low ? low : road).ribbon(c.pts, w.st.w - (w.low ? GUTTER_W * 2 : 0), l.color, l.kind, true, c.start)
  }

  /* lane markings, stopping short of junctions */
  const junctions: [number, number][] = []
  for (const [k, n] of nodeDeg) if (n >= 3) junctions.push([(Math.floor(k / 8192) - X0) * unit, (k % 8192 - Y0) * unit])
  const nearJunction = (x: number, z: number, r: number) => junctions.some(([a, b]) => Math.abs(a - x) < r && Math.abs(b - z) < r)
  const dashes = (pts: number[], start: number, on: number, gap: number, w: number, off: number, clear: number, to: FlatBuilder, ink = PAINT) => {
    let d = start
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const ax = pts[i], az = pts[i + 1], l = Math.hypot(pts[i + 2] - ax, pts[i + 3] - az)
      if (l < 0.01) continue
      const ux = (pts[i + 2] - ax) / l, uz = (pts[i + 3] - az) / l
      for (let s = Math.floor(d / (on + gap)) * (on + gap); s < d + l; s += on + gap) {
        const a = Math.max(0, s - d), b = Math.min(l, s - d + on)
        if (b - a < 0.15) continue
        const x = ax + (ux * (a + b)) / 2 - uz * off, z = az + (uz * (a + b)) / 2 + ux * off
        if (nearJunction(x, z, clear)) continue
        to.quad(ax + ux * a - uz * off, az + uz * a + ux * off, ax + ux * b - uz * off, az + uz * b + ux * off, w, ink, Kind.Paint)
      }
      d += l
    }
  }
  for (const { w, pieces } of local) for (const c of pieces) {
    const { cls, oneway, w: width, kind } = w.st, to = w.low ? lowMarks : marks
    if (bare?.lines && cls === Cls.Minor && !w.low) for (const s of [1, -1]) dashes(c.pts, c.start, 12, 0, 0.13, s * (width / 2 - 0.1), 3.2, to)
    if (kind !== Kind.Asphalt) continue
    const centre = rgb(country.street.centreLine)
    if (cls <= Cls.Tertiary && (!oneway || cls <= Cls.Primary)) dashes(c.pts, c.start, 3, 5, 0.13, 0, width * 0.75 + 2, to, centre)
    if (cls === Cls.Cycleway && !oneway) dashes(c.pts, c.start, 0.5, 2.2, 0.08, 0, 4, to)
    if (cls <= Cls.Trunk) for (const s of [1, -1]) dashes(c.pts, c.start, 8, 0, 0.14, s * (width / 2 - (w.low ? 0.55 : 0.4)), 2, to)
  }

  /* rails */
  for (const r of t.rails) {
    if (!inChunk(r.box)) continue
    const street = r.p.subclass === 'tram' || r.p.class === 'transit'
    for (const c of clipLine(r.pts, X0, Y0, X1, Y1)) {
      const p = M(c.pts)
      if (!street) {
        road.ribbon(p, 3.4, rgb(0x857d73), Kind.Ballast, false)
        for (let i = 0; i + 3 < p.length; i += 2) {
          const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), ux = (p[i + 2] - p[i]) / l, uz = (p[i + 3] - p[i + 1]) / l
          for (let s = 0.3; s < l; s += 0.75) {
            const x = p[i] + ux * s, z = p[i + 1] + uz * s
            marks.quad(x + uz * 1.25, z - ux * 1.25, x - uz * 1.25, z + ux * 1.25, 0.24, rgb(0x4f4841), Kind.Plain)
          }
        }
      }
      for (const o of [0.72, -0.72]) for (let i = 0; i + 3 < p.length; i += 2) {
        const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) || 1, nx = (-(p[i + 3] - p[i + 1]) / l) * o, nz = ((p[i + 2] - p[i]) / l) * o
        // Where a tram runs in the carriageway its rails lie as low as that.
        const m = Math.max(1, street ? Math.ceil(l / 4) : 1)
        for (let q = 0; q < m; q++) {
          const a = q / m, b = (q + 1) / m, dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], down = street && hollow.has(p[i] + dx * (a + b) / 2 + nx, p[i + 1] + dz * (a + b) / 2 + nz)
          ;(down ? lowMarks : marks).quad(p[i] + dx * a + nx, p[i + 1] + dz * a + nz, p[i] + dx * b + nx, p[i + 1] + dz * b + nz, 0.07, rgb(0x9aa0a4), Kind.Plain)
        }
      }
    }
  }

  /* --- bridge edges: a deck skirt over the water and a railing on top --- */
  const RAIL = rgb(0x2f4038)
  const shore = shoreStyle(iso), spans: Edge[] = []
  const deck = t.bridges.filter((b) => inChunk(b.box, PAD)).map((b) => b.rings.map(M))
  const onDeck = (x: number, z: number, self: Ring[] | null) => deck.some((d) => d !== self && inPoly(d, x, z)) || nearRoad(x, z, -0.35)
  const edgeRun = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, self: Ring[] | null) => {
    const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 2.2))
    for (let i = 0; i < n; i++) {
      const x0 = ax + ((bx - ax) * i) / n, z0 = az + ((bz - az) * i) / n, x1 = ax + ((bx - ax) * (i + 1)) / n, z1 = az + ((bz - az) * (i + 1)) / n
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
      if (mx < 0 || mz < 0 || mx >= size || mz >= size) continue
      if (!inWater(mx + nx * 0.7, mz + nz * 0.7) || onDeck(mx + nx * 0.7, mz + nz * 0.7, self)) continue
      if (l / n < 1.2) misc.wall(x0, z0, x1, z1, -0.62, 0, rgb(0x8a7f72))
      else spans.push({ ax:x0, az:z0, bx:x1, bz:z1, nx, nz })
      if (!shore.parapet || l / n < 1.2) misc.railing(x0 - nx * 0.12, z0 - nz * 0.12, x1 - nx * 0.12, z1 - nz * 0.12, 1.02, RAIL)
    }
  }
  for (const d of deck) for (const r of d) {
    const s = (ringArea(r) > 0 ? 1 : -1) * (r === d[0] ? 1 : -1)
    for (let i = 0; i < r.length; i += 2) {
      const j = (i + 2) % r.length, l = Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1])
      if (l > 0.3) edgeRun(r[i], r[i + 1], r[j], r[j + 1], ((r[j + 1] - r[i + 1]) / l) * s, (-(r[j] - r[i]) / l) * s, d)
    }
  }
  for (const w of ways) {
    const hw = w.st.w / 2 + w.st.side
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const ax = w.pts[i], az = w.pts[i + 1], bx = w.pts[i + 2], bz = w.pts[i + 3], l = Math.hypot(bx - ax, bz - az)
      if (!w.bridge || l < 0.3) continue
      const nx = (bz - az) / l, nz = -(bx - ax) / l
      if (deck.some((d) => inPoly(d, (ax + bx) / 2, (az + bz) / 2))) continue
      for (const s of [1, -1]) edgeRun(ax + nx * hw * s, az + nz * hw * s, bx + nx * hw * s, bz + nz * hw * s, nx * s, nz * s, null)
    }
  }

  cells.flat(walk, soft); cells.flat(road, soft); cells.flat(low, () => Cell.Low)
  for (const r of t.marks) { const q = clipRing(r, X0 - 40, Y0 - 40, X1 + 40, Y1 + 40); if (q.length >= 6) solidRings.push([M(q)]) }
  for (const r of solidRings) cells.poly(r, Cell.Solid)

  /* --- walled plots where the map leaves a street without anything beside it --- */
  const known = [...t.cover.filter((c) => c.p.class !== 'grass' || OPEN.has(String(c.p.subclass))), ...t.use.filter((u) => OPEN.has(String(u.p.class)))].filter((p) => inChunk(p.box, PAD))
  const taken = (x: number, z: number) => {
    const c = x < 0 || z < 0 || x >= size || z >= size ? Cell.Grass : cellAt(x, z) & 7
    if (c === Cell.Solid || c === Cell.Water || nearRoad(x, z, 0.6)) return true
    const px = X0 + x / unit, py = Y0 + z / unit
    return known.some((p) => px > p.box[0] && px < p.box[2] && py > p.box[1] && py < p.box[3] && inPoly(p.rings, px, py))
  }
  // Houses of the whole tile in squares of eight metres, because one sees further than this block.
  const EIGHT = 8 / unit, housed = new Set<number>(), square8 = (x: number, y: number) => (Math.floor(x / EIGHT) + 4096) * 16384 + Math.floor(y / EIGHT) + 4096
  for (const o of t.buildings) if (inChunk(o.box, 130 / unit)) for (let x = o.box[0]; x < o.box[2] + EIGHT; x += EIGHT) for (let y = o.box[1]; y < o.box[3] + EIGHT; y += EIGHT) housed.add(square8(Math.min(x, o.box[2]), Math.min(y, o.box[3])))
  const urbanUses = new Set(['residential', 'commercial', 'retail'])
  const urban = (x: number, z: number) => {
    const px = X0 + x / unit, py = Y0 + z / unit
    if (uses.some((u) => urbanUses.has(String(u.p.class)) && px > u.box[0] && px < u.box[2] && py > u.box[1] && py < u.box[3] && inPoly(u.rings, px, py))) return true
    let n = 0
    for (const w of ways) for (let i = 0; i + 3 < w.pts.length; i += 2) if (Math.hypot((w.pts[i] + w.pts[i + 2]) / 2 - x, (w.pts[i + 1] + w.pts[i + 3]) / 2 - z) < 150 && ++n >= 5) return true
    return false
  }
  const plots = compounds(lanes, { size, taken, road: nearRoad, house: (x, z) => housed.has(square8(X0 + x / unit, Y0 + z / unit)), urban, hash })
  const [fencing, high] = enclosure, thin = new FlatBuilder()
  for (const c of plots) {
    const seed = hash(Math.round(c.line[0]), Math.round(c.line[1]), 132)
    if (fencing === 'wall') raise(fac, c, size, high, finish(choose(country.hoods.row.walls, seed), hash(Math.round(c.line[0]), 0, 133)), finish({ surface: 'concrete', tints: [0x9b978d] }, seed), seed)
    for (let i = 0; i + 13 < c.line.length; i += 14) {
      const ax = c.line[i], az = c.line[i + 1], bx = c.line[i + 12], bz = c.line[i + 13], l = Math.hypot(bx - ax, bz - az)
      if (l < 8 || c.depth < 13) continue
      const ux = (bx - ax) / l, uz = (bz - az) / l, nx = c.out[i], nz = c.out[i + 1], x = (ax + bx) / 2 + nx * 8, z = (az + bz) / 2 + nz * 8
      if ([[-l * 0.3, -3], [l * 0.3, -3], [-l * 0.3, 3], [l * 0.3, 3], [0, 0]].some(([a, b]) => taken(x + ux * a + nx * b, z + uz * a + nz * b))) continue
      const wall = finish(choose(country.hoods.row.walls, seed), seed), roof = finish({ surface: 'concrete', tints: [0xaaa79c] }, seed)
      fac.at(x / size, z / size)
      fac.block(x, z, ux, uz, l * 0.6, 6, 0, 2.8, wall.color, Skin.Wall, wall.surface, seed)
      fac.block(x, z, ux, uz, l * 0.6 + 0.2, 6.2, 2.8, 2.95, roof.color, Skin.Top, roof.surface, seed, true)
      apron.quad(x - ux * l * 0.4, z - uz * l * 0.4, x + ux * l * 0.4, z + uz * l * 0.4, 14, side.color, side.kind)
    }
    for (const [ax, az, bx, bz] of pieces(c)) { thin.quad(ax, az, bx, bz, 0.5, [0, 0, 0], Kind.Plain); if (high > 1.8) sight.push(ax, az, bx, bz, high, bx, bz, ax, az, high) }
  }
  cells.flat(thin, () => Cell.Solid)

  /** Bridges and roads run over the edge here, so nothing may stick up. */
  const covered = (x: number, z: number) => ways.some((w) => w.bridge && w.pts.length > 3 && nearWay(w.pts, x, z) < w.st.w / 2 + w.st.side + 0.3) || deck.some((d) => inPoly(d, x, z))

  /* --- trees implied by land cover --- */
  const things = new Things(), maybe = new Things()
  /** Something about every `per` square metres of a green area, always in the same places. */
  const scatter = (p: Poly, per: number, limit: number, salt: number, put: (x: number, z: number, r: (k: number) => number, patch: number) => void) => {
    const du = Math.sqrt(per) / unit
    let n = 0
    const b = [Math.max(p.box[0], X0), Math.max(p.box[1], Y0), Math.min(p.box[2], X1), Math.min(p.box[3], Y1)]
    for (let gx = Math.floor((b[0] + t.tx * EXT) / du); gx * du < b[2] + t.tx * EXT; gx++) for (let gy = Math.floor((b[1] + t.ty * EXT) / du); gy * du < b[3] + t.ty * EXT; gy++) {
      if (n >= limit) return
      const r = (k: number) => hash(gx, gy, k + salt)
      const x = (gx + 0.1 + r(1) * 0.8) * du - t.tx * EXT, y = (gy + 0.1 + r(2) * 0.8) * du - t.ty * EXT
      if (x < X0 || x >= X1 || y < Y0 || y >= Y1 || !inPoly(p.rings, x, y)) continue
      const lx = (x - X0) * unit, lz = (y - Y0) * unit
      if (cellAt(lx, lz) !== Cell.Grass || nearRoad(lx, lz, 1.4)) continue
      put(lx, lz, r, hash(Math.floor(gx / 5), Math.floor(gy / 5), 5 + salt))
      n++
    }
  }
  const woods = (out: Things, conifer: number) => (x: number, z: number, r: (k: number) => number, patch: number) =>
    out.add(`tree:${r(4) < conifer ? (r(8) < 0.5 ? 'pine' : 'spruce') : choose(country.street.trees, patch * 0.6 + r(5) * 0.4)}`, x, z, r(6) * 6.28, 0.7 + r(3) * 0.6, r(7))
  const northern = Math.abs(lat) > 57 ? 0.5 : 0.1
  // Behind the walls of the plots grow trees, a row close by and a looser one further back.
  for (const c of plots) {
    const kind = choose(country.street.trees, hash(Math.round(c.line[0]), Math.round(c.line[1]), 134))
    for (let i = 0; i < c.line.length; i += 2) {
      const x = c.line[i], z = c.line[i + 1], nx = c.out[i], nz = c.out[i + 1], r = (k: number) => hash(Math.round(x * 5), Math.round(z * 5), 140 + k)
      if (fencing === 'hedge' && i + 3 < c.line.length) for (const q of [0.25, 0.75]) things.add('hedge-tall', x + (c.line[i + 2] - x) * q, z + (c.line[i + 3] - z) * q, -Math.atan2(nx, -nz) + (q > 0.5 ? Math.PI : 0), high / 1.9, 0.5)
      for (const [every, from, spread, salt] of [[3, 3.2, 1.6, 0], [4, c.depth * 0.55, 6, 5]]) {
        if ((i / 2) % every !== Math.floor(r(9) * 0.99) || r(salt) > 0.86) continue
        const d = from + r(salt + 1) * spread, tx = x + nx * d, tz = z + nz * d
        if (d < c.depth && cellAt(tx, tz) !== Cell.Solid && tx > 0 && tz > 0 && tx < size && tz < size) things.add(`tree:${r(salt + 2) < 0.7 ? kind : choose(country.street.trees, r(salt + 3))}`, tx, tz, r(salt + 4) * 6.28, 0.7 + r(salt + 2) * 0.5, r(salt + 1))
      }
    }
  }
  // Ground the map says nothing about has a tree here and there, so that no view ends at a bare horizon.
  const FIELD = 26, count = Math.floor(size / FIELD)
  for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
    const r = (k: number) => hash((t.tx * 4 + sx) * 64 + i, (t.ty * 4 + sy) * 64 + j, 150 + k), x = (i + 0.15 + r(1) * 0.7) * FIELD, z = (j + 0.15 + r(2) * 0.7) * FIELD
    if (r(0) < 0.36 && cellAt(x, z) === Cell.Grass && !taken(x, z) && !nearRoad(x, z, 4)) things.add(`tree:${choose(country.street.trees, r(3))}`, x, z, r(4) * 6.28, 0.75 + r(5) * 0.5, r(6))
  }
  for (const c of t.cover) {
    if (!inChunk(c.box)) continue
    if (c.p.class === 'wood') {
      scatter(c, 52, 1100, 0, woods(things, northern))
      scatter(c, 30, 900, 40, (x, z, r) => things.add('shrub-loose', x, z, r(6) * 6.28, 0.6 + r(3) * 0.6, r(7)))
    } else if (c.p.subclass === 'park' || c.p.subclass === 'garden') {
      scatter(c, 330, 1300, 0, woods(maybe, 0.05))
      scatter(c, 150, 500, 40, (x, z, r, patch) => things.add(patch < 0.25 ? BEDS[Math.floor(patch * 4 * BEDS.length)] : r(4) < 0.4 ? 'shrub' : r(4) < 0.8 ? 'shrub-loose' : 'shrub-flower', x, z, r(6) * 6.28, 0.8 + r(3) * 0.5, r(7)))
    }
  }
  // Reeds in patches along natural banks
  for (const e of bankList) {
    const l = Math.hypot(e.bx - e.ax, e.bz - e.az)
    for (let s = 0.4; s < l; s += 0.85) {
      const x = e.ax + ((e.bx - e.ax) * s) / l, z = e.az + ((e.bz - e.az) * s) / l
      if (hash(Math.floor(x / 9), Math.floor(z / 9), 31) < 0.45) things.add('reeds', x - e.nx * 0.15, z - e.nz * 0.15, Math.atan2(-e.nx, -e.nz), 0.75 + hash(Math.round(x * 9), Math.round(z * 9), 32) * 0.5, hash(Math.round(x * 9), Math.round(z * 9), 33))
    }
  }

  /* --- small things straight from the points of interest --- */
  const ownPois = pois.filter((q) => q.x >= X0 && q.x < X1 && q.y >= Y0 && q.y < Y1)
  for (const q of ownPois) {
    const x = (q.x - X0) * unit, z = (q.y - Y0) * unit
    if (q.p.subclass === 'bollard') things.add(bollard, x, z)
    else if (q.p.subclass === 'bus_stop') { const k = kerbside(grid, x, z, left); things.add(country.street.stop, k.x, k.z, k.road) }
    else if (q.p.subclass === 'bicycle_parking' && (cellAt(x, z) & 7) !== Cell.Solid) things.add('rack-bike', x, z, hash(Math.round(x), Math.round(z)) * 3.1)
  }
  const spots: Spot[] = shops.filter((s) => s.x >= 0 && s.z >= 0 && s.x < size && s.z < size).map((s) => ({ x: s.x, z: s.z, kind: CAFES.has(String(s.p.class)) ? 'cafe' : FOOD.has(String(s.p.class)) ? 'food' : 'shop' }))
  const upkeep = upkeepAt(iso, country.code, unmercY((t.ty + (sy + 0.5) / 4) / 2 ** TILE_Z), unmercX((t.tx + (sx + 0.5) / 4) / 2 ** TILE_Z))
  /** Overhead cable that hangs a little, three-sided because nobody can tell */
  const cable = (a: [number, number, number], b: [number, number, number], sag: number, r: number) => {
    const n = 9, dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l, ring: number[] = []
    for (let i = 0; i <= n; i++) {
      const q = i / n, y = a[1] + (b[1] - a[1]) * q - sag * 4 * q * (1 - q)
      for (let k = 0; k < 3; k++) { const w = (k / 3) * 6.2832, s = Math.cos(w), u = Math.sin(w); ring.push(misc.vert(a[0] + dx * q + px * s * r, y + u * r, a[2] + dz * q + pz * s * r, px * s, u, pz * s, CABLE)) }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const p = ring[i * 3 + k], q = ring[i * 3 + ((k + 1) % 3)], s = ring[i * 3 + 3 + k], v = ring[i * 3 + 3 + ((k + 1) % 3)]; misc.i.push(p, s, q, q, s, v) }
  }
  const placed = furnish({ size, country, left, lanes, edges: edgeList, fronts, spots, cells, bare, upkeep, junctions, cable, bay: (ax, az, bx, bz, w) => { low.quad(ax, az, bx, bz, w, BAY, Kind.AsphaltOld); hollow.strip(ax, az, bx, bz, w) }, nearJunction, hash })

  /* --- kerbs: all round what lies low, with sloping stones where drives and paths for vehicles come in --- */
  const ks = KERBS[country.code] ?? KERBS.nl, granite = atlas.surfaces['asphalt-old'].layer, concrete = atlas.surfaces.concrete.layer
  const kerbs = new Kerbs({ layer: ks.granite ? granite : concrete, color: rgb(ks.color), wide: ks.wide, stone: ks.stone, paint: ks.paint && zone(9) < ks.paint[1] ? ks.paint[0] : 0 })
  hollow.edge(size, (ax, az, bx, bz, nx, nz) => {
    const x = (ax + bx) / 2 + nx * 0.4, z = (az + bz) / 2 + nz * 0.4
    let drive = false, best = Infinity, big = false
    for (const s of grid.near(x, z, 8)) {
      const d = segDist(x, z, s.ax, s.az, s.bx, s.bz).d
      if (s.low) { if (d < best) { best = d; big = s.cls <= Cls.Secondary } } else if (s.cls !== Cls.Footway && s.cls !== Cls.Steps && d < s.w / 2 - (s.cls === Cls.Minor ? 1.7 : 0)) drive = true
    }
    // Only along the bigger roads does anybody paint the stones.
    kerbs.piece(ax, az, bx, bz, nx, nz, drive, big)
  })

  const dropped: { x: number; z: number; id: string }[] = []
  for (const p of placed) if (p.id.startsWith('tree:')) for (let i = 0; i < p.list.length; i += 5) dropped.push({ x: p.list[i], z: p.list[i + 1], id: p.id })
  const heaps: { x: number; z: number; big: boolean }[] = []
  for (const p of placed) if (p.id === 'heap-corner' || p.id === 'bags-dumped' || (p.id === 'bags-kerb' && upkeep.litter > 0.3)) for (let i = 0; i < p.list.length; i += 5) heaps.push({ x: p.list[i], z: p.list[i + 1], big: p.id === 'heap-corner' })
  const ground = litter({ size, country, cells, hash, upkeep, busy: spots, heaps, trees: dropped, lanes: local.flatMap(({ w, pieces }) => pieces.map((c) => ({ pts: c.pts, w: w.st.w, side: w.st.side, cls: w.st.cls, oneway: w.st.oneway, bridge: w.bridge, bare: false, built: true, key: w.key, low: w.low, kind: laneOf(w).kind }))) })

  /* --- names --- */
  const names: string[] = [], nameSegs: number[] = [], idx = new Map<string, number>()
  for (const n of t.names) {
    if (!inChunk(n.box, PAD)) continue
    const name = String(n.p.name)
    let k = idx.get(name)
    if (k === undefined) { idx.set(name, (k = names.length)); names.push(name) }
    const p = M(n.pts)
    for (let i = 0; i + 3 < p.length; i += 2) nameSegs.push(p[i], p[i + 1], p[i + 2], p[i + 3], k)
  }

  return {
    size, apron: apron.done(), cover: cover.done(), water: water.done(), walk: walk.done(), road: road.done(), marks: marks.done(), low: low.done(), lowMarks: lowMarks.done(), kerbs: kerbs.done(), litter: ground,
    misc: misc.solid(), buildings: fac.facades(), small: work, walls: new Float32Array(sight), buildingCount: mine.length,
    placed: [...placed, ...things.done(), ...maybe.done(true)],
    quay: buildShore(edgeList, { seed: hash(t.tx * 4 + sx, t.ty * 4 + sy), natural: false, inWater, covered, spans, ...shore }),
    bank: buildShore(bankList, { seed: hash(t.tx * 4 + sx, t.ty * 4 + sy, 2), natural: true, inWater, covered, ...shore }),
    pools, wet, signs, segs: new Float32Array(segs), nameSegs: new Float32Array(nameSegs), names, cells: cells.d,
  }
}

const ringLength = (r: Ring) => { let l = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length; l += Math.hypot(r[j] - r[i], r[j + 1] - r[i + 1]) } return l || 1 }
const BEDS = ['bed-mixed', 'bed-red', 'bed-white', 'bed-gold', 'bed-blue', 'bed-green']
const nearWay = (p: number[], x: number, z: number) => { let d = Infinity; for (let i = 0; i + 3 < p.length; i += 2) d = Math.min(d, segDist(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]).d); return d }

/** Move a point that sits on the carriageway to its edge. `road` is the yaw that faces the road, `traffic` the one that faces the vehicles arriving on that side. */
function kerbside(grid: SegGrid<{ ax: number; az: number; bx: number; bz: number; w: number; cls: Cls }>, x: number, z: number, left: boolean, prefer = left ? -1 : 1) {
  let best: { d: number; x: number; z: number; ux: number; uz: number; w: number } | null = null
  for (const s of grid.near(x, z, 16)) {
    if (s.cls > Cls.Service) continue
    const d = segDist(x, z, s.ax, s.az, s.bx, s.bz), l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1
    if (!best || d.d < best.d) best = { d: d.d, x: d.x, z: d.z, ux: (s.bx - s.ax) / l, uz: (s.bz - s.az) / l, w: s.w }
  }
  if (!best || best.d > 14) return { x, z, road: 0, traffic: 0 }
  const nx = -best.uz, nz = best.ux
  const side = best.d < 0.5 ? prefer : Math.sign((x - best.x) * nx + (z - best.z) * nz) || 1
  const off = Math.max(best.d, best.w / 2 - 0.5), come = side * (left ? -1 : 1)
  return { x: best.x + nx * side * off, z: best.z + nz * side * off, road: Math.atan2(nx * side, nz * side), traffic: Math.atan2(best.ux * come, best.uz * come) }
}

/* --------------------------------------------------- Overpass detail (z15) */

interface OsmEl { type: string; lat?: number; lon?: number; geometry?: { lat: number; lon: number }[]; tags: Record<string, string> }

export function buildDetail(els: OsmEl[], t: ParsedTile, dx: number, dy: number, { unit, country, left }: Ctx, toTile: (lat: number, lon: number) => [number, number]): DetailData {
  const { crossingPost } = habitsOf(country.code)
  const X0 = dx * 2048, Y0 = dy * 2048
  const P = (g: { lat: number; lon: number }): [number, number] => {
    const [x, y] = toTile(g.lat, g.lon)
    return [(x - X0) * unit, (y - Y0) * unit]
  }
  const grid = new SegGrid<{ ax: number; az: number; bx: number; bz: number; w: number; cls: Cls; cw: number; low: boolean }>(), sunk = lowOf(t, unit, !!BARE[country.code])
  for (const r of t.roads) {
    const st = roadStyle(r.p)
    if (!st) continue
    for (let i = 0; i + 3 < r.pts.length; i += 2)
      grid.add({ ax: (r.pts[i] - X0) * unit, az: (r.pts[i + 1] - Y0) * unit, bx: (r.pts[i + 2] - X0) * unit, bz: (r.pts[i + 3] - Y0) * unit, w: st.w + st.side * 2, cw: st.w, cls: st.cls, low: sunk.has(r) })
  }
  const out = new Things()
  let trees = 0, lamps = 0
  const { street } = country
  const tree = (x: number, z: number, scale: number, k: Record<string, string>, h: number) => { out.add(`tree:${treeFor(k, country, h)}`, x, z, h * 6.28, scale, (h * 7.7) % 1); trees++ }
  const marks = new FlatBuilder(), lowMarks = new FlatBuilder(), bar = new SolidBuilder()
  const S = 2048 * unit
  const inside = (x: number, z: number) => x >= 0 && z >= 0 && x < S && z < S
  const WALL = rgb(0x9c8f7f), FENCE = rgb(0x5c5a52)
  for (const e of els) {
    const k = e.tags
    if (e.type === 'node') {
      const [x, z] = P(e as { lat: number; lon: number })
      if (!inside(x, z)) continue
      const h = hash(Math.round(x * 20), Math.round(z * 20))
      if (k.natural === 'tree') {
        const m = parseFloat(k.height ?? '')
        tree(x, z, m > 2 && m < 45 ? Math.min(1.8, Math.max(0.35, m / 11)) : 0.75 + h * 0.45, k, h)
      } else if (k.highway === 'street_lamp') { const at = kerbside(grid, x, z, left, 1); out.add(choose(street.lamp, hash(Math.floor(x / 160), Math.floor(z / 160), 3)), at.x, at.z, at.road); lamps++ }
      else if (k.amenity === 'bench') {
        const dir = parseFloat(k.direction ?? '')
        out.add(choose(street.bench, h), x, z, Number.isFinite(dir) ? -(dir * Math.PI) / 180 : kerbside(grid, x, z, left).road)
      } else if (k.highway === 'traffic_signals') {
        const at = kerbside(grid, x, z, left)
        out.add(street.signal, at.x, at.z, at.traffic)
      }
      else if (k.highway === 'crossing') {
        let best: { d: number; x: number; z: number; ux: number; uz: number; w: number; low: boolean } | null = null
        for (const s of grid.near(x, z, 6)) {
          if (s.cls > Cls.Service) continue
          const d = segDist(x, z, s.ax, s.az, s.bx, s.bz), l = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1
          if (d.d < 4 && (!best || d.d < best.d)) best = { d: d.d, x: d.x, z: d.z, ux: (s.bx - s.ax) / l, uz: (s.bz - s.az) / l, w: s.cw, low: s.low }
        }
        const plain = k.crossing === 'unmarked' || k['crossing:markings'] === 'no'
        if (!best || plain) continue
        const { ux, uz, w } = best, nx = -uz, nz = ux
        for (let o = -w / 2 + 0.3; o < w / 2 - 0.2; o += 1)
          (best.low ? lowMarks : marks).quad(best.x + nx * (o + 0.25) - ux * 1.5, best.z + nz * (o + 0.25) - uz * 1.5, best.x + nx * (o + 0.25) + ux * 1.5, best.z + nz * (o + 0.25) + uz * 1.5, 0.5, PAINT, Kind.Paint)
        // A lit globe on a striped post at either end, unless signals are in charge
        if (crossingPost && k.crossing !== 'traffic_signals') for (const o of [1, -1]) out.add(crossingPost, best.x + nx * (w / 2 + 0.45) * o + ux * 1.9 * o, best.z + nz * (w / 2 + 0.45) * o + uz * 1.9 * o, Math.atan2(ux, uz))
      }
    } else if (e.type === 'way' && e.geometry) {
      const g = e.geometry.filter(Boolean).map(P)
      for (let i = 0; i + 1 < g.length; i++) {
        const [ax, az] = g[i], [bx, bz] = g[i + 1], l = Math.hypot(bx - ax, bz - az)
        if (!inside((ax + bx) / 2, (az + bz) / 2) || l < 0.2) continue
        if (k.natural === 'tree_row') {
          const n = Math.max(1, Math.round(l / 8))
          for (let j = i === 0 ? 0 : 1; j <= n; j++) {
            const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n, h = hash(Math.round(x * 20), Math.round(z * 20))
            tree(x, z, 0.8 + h * 0.4, k, hash(Math.round(ax), Math.round(az)))
          }
        } else if (k.barrier === 'hedge') {
          // Pieces of a metre, every other one turned round so that the row does not repeat.
          const tall = Math.min(3, parseFloat(k.height ?? '') || 1.1), [id, own] = tall < 0.8 ? ['hedge-low', 0.55] : tall > 1.55 ? ['hedge-tall', 1.9] : ['hedge', 1.15], n = Math.max(1, Math.round(l))
          for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; out.add(id as string, ax + (bx - ax) * t, az + (bz - az) * t, -Math.atan2(bz - az, bx - ax) + (i % 2) * Math.PI, Math.min(1.3, tall / (own as number)), 0.5) }
        }
        else if (k.barrier === 'wall') bar.beam(ax, az, bx, bz, 0.28, 0, Math.min(5, parseFloat(k.height ?? '') || 1.3), WALL)
        else if (k.barrier === 'fence') bar.railing(ax, az, bx, bz, 1.15, FENCE, 2.4)
      }
    }
  }
  return { placed: out.done(), marks: marks.done(), lowMarks: lowMarks.done(), barriers: bar.solid(), trees, lamps }
}

const GENUS: Record<string, TreeId> = {
  tilia: 'linden', ulmus: 'elm', platanus: 'plane', acer: 'maple', betula: 'birch', prunus: 'cherry', malus: 'cherry', ginkgo: 'ginkgo', olea: 'olive', citrus: 'orange', jacaranda: 'jacaranda',
  ficus: 'banyan', acacia: 'acacia', robinia: 'acacia', gleditsia: 'acacia', populus: 'poplar', pinus: 'pine', cedrus: 'pine', picea: 'spruce', abies: 'spruce', cupressus: 'cypress', phoenix: 'palm', washingtonia: 'palm', cocos: 'palm', roystonea: 'palm-royal',
  quercus: 'elm', fraxinus: 'linden', aesculus: 'plane', fagus: 'elm', carpinus: 'linden', alnus: 'birch', salix: 'elm',
}
/** Surveyed species when the map has one, otherwise what usually grows here. */
function treeFor(k: Record<string, string>, country: Country, h: number): TreeId {
  const g = GENUS[(k.genus ?? k.species ?? '').split(' ')[0].toLowerCase()]
  if (g) return g
  if (k.leaf_type === 'needleleaved') return h < 0.5 ? 'pine' : 'spruce'
  if (k.leaf_type === 'palm') return 'palm'
  return choose(country.street.trees, h)
}
