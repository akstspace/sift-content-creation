import { BOAT_SIZE, STREET_ROOM, type BoatId, type StreetId, type StreetSpot, type TreeId, type VehicleId } from '../meshes/ids'
import { habitsOf } from './looks/habits'
import type { Country, Pick } from './looks/types'
import { CELLS, Cell, type Raster } from './shapes'
import { waterEdge, type Edge } from './shore'
import { Cls, type Placed } from './types'
import { streetLuck, type Upkeep } from './upkeep'

/** Weighted choice with a random number 0..1. */
export function choose<T>(list: Pick<T>, r: number): T {
  let sum = 0
  for (const [, w] of list) sum += w
  let at = r * sum
  for (const [v, w] of list) if ((at -= w) <= 0) return v
  return list[list.length - 1][0]
}

/** Collects things to put into the world: five numbers each, x z yaw scale tint. */
export class Things {
  private m = new Map<string, number[]>()
  add(id: string, x: number, z: number, yaw = 0, scale = 1, tint = 0) {
    const l = this.m.get(id)
    l ? l.push(x, z, yaw, scale, tint) : this.m.set(id, [x, z, yaw, scale, tint])
  }
  done(guess = false): Placed[] { return [...this.m].map(([id, l]) => ({ id, guess, list: new Float32Array(l) })) }
}

export interface Lane { pts: number[]; w: number; side: number; cls: Cls; oneway: number; bridge: number; built: boolean; /** no pavement: asphalt from wall to wall */ bare: boolean; key: number }
export interface Spot { x: number; z: number; kind: string }

/** `green` ones have plants at their foot, `door` marks the wall with the front door. */
export interface Front { ax: number; az: number; bx: number; bz: number; nx: number; nz: number; l: number; street: number; green: boolean; door: boolean }

export interface PlaceInput {
  size: number; country: Country; left: boolean
  lanes: Lane[]
  /** Quay edges with the direction towards the water */ edges: Edge[]
  /** Street-facing walls */ fronts: Front[]
  spots: Spot[]
  cells: Raster
  /** Shares of the walls along bare streets with two-wheelers and cars in front of them */
  bare?: { bikes: number; cars: number }
  upkeep: Upkeep; junctions: [number, number][]
  /** Hang a cable from a to b (x, y, z), so many metres lower in the middle, r thick */
  cable(a: [number, number, number], b: [number, number, number], sag: number, r: number): void
  /** Lower the ground for a parking bay: a strip from a to b, w wide */
  bay(ax: number, az: number, bx: number, bz: number, w: number): void
  nearJunction(x: number, z: number, r: number): boolean
  hash(a: number, b: number, c?: number): number
}

/** Where cables are tied to a pole: across the street, height, thickness. Matches POLE_TIES in meshes/street/things.ts. */
const TIES: [off: number, y: number, r: number][] = [[1.05, 9.18, 0.008], [0.42, 9.18, 0.008], [-0.42, 9.18, 0.008], [-1.05, 9.18, 0.008], [0.62, 8.18, 0.009], [-0.62, 8.18, 0.009], [-0.17, 6.53, 0.022], [-0.17, 6.22, 0.017]]

/** Join edges that carry on in almost the same direction, so that a long boat finds a long quay. */
function straight(edges: Edge[]) {
  const out: Edge[] = []
  for (let i = 0; i < edges.length;) {
    const start = i, a = edges[i++], dx = a.bx - a.ax, dz = a.bz - a.az
    const winding = dx * a.nz - dz * a.nx > 0 ? 1 : -1
    let run = a
    join: while (i < edges.length) {
      const e = edges[i]
      if (a.nx * e.nx + a.nz * e.nz <= 0.995 || Math.hypot(run.bx - e.ax, run.bz - e.az) >= 0.1) break
      if (dx * (e.bx - e.ax) + dz * (e.bz - e.az) <= 0) break
      // Use the chord's own normal. Even a shallow bend can consume the
      // 35 cm gap between hull and quay, or leave the lines short of land.
      const chord = waterEdge(a.ax, a.az, e.bx, e.bz, winding)
      for (let j = start; j < i; j++) {
        const p = edges[j], q = edges[j + 1]
        if (Math.abs((p.bx - a.ax) * chord.nx + (p.bz - a.az) * chord.nz) > 0.15
          || Math.abs((q.ax - a.ax) * chord.nx + (q.az - a.az) * chord.nz) > 0.15) break join
      }
      run = chord
      i++
    }
    out.push(run)
  }
  return out
}

interface Berth { x: number; z: number; ux: number; uz: number; halfLength: number; halfWidth: number }

/** Two hulls overlap only if their projections overlap on both boats' axes. */
function overlap(a: Berth, b: Berth) {
  const dx = a.x - b.x, dz = a.z - b.z
  const c = Math.abs(a.ux * b.ux + a.uz * b.uz), s = Math.abs(a.ux * b.uz - a.uz * b.ux)
  return Math.abs(dx * a.ux + dz * a.uz) < a.halfLength + c * b.halfLength + s * b.halfWidth
    && Math.abs(dz * a.ux - dx * a.uz) < a.halfWidth + s * b.halfLength + c * b.halfWidth
    && Math.abs(dx * b.ux + dz * b.uz) < b.halfLength + c * a.halfLength + s * a.halfWidth
    && Math.abs(dz * b.ux - dx * b.uz) < b.halfWidth + s * a.halfLength + c * a.halfWidth
}

/** Check the whole hull and one more beam towards open water, in raster units. */
function afloat(cells: Raster, k: number, hull: Berth, edge: Edge) {
  const { ux, uz, halfLength, halfWidth } = hull
  const x = (hull.x + edge.nx * halfWidth) * k, z = (hull.z + edge.nz * halfWidth) * k
  const l = halfLength * k, w = 2 * halfWidth * k, a = Math.abs(ux), b = Math.abs(uz)
  const rx = a * l + b * w, rz = b * l + a * w
  const x0 = Math.floor(x - rx), x1 = Math.ceil(x + rx), z0 = Math.floor(z - rz), z1 = Math.ceil(z + rz)
  if (x0 < 0 || z0 < 0 || x1 > CELLS || z1 > CELLS) return false
  // The bounding box covers the raster axes. On the boat's axes each cell
  // extends half a projected cell beyond its centre, including at the quay.
  const pad = (a + b) / 2
  for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
    if ((cells.d[j * CELLS + i] & 7) === Cell.Water) continue
    const dx = i + 0.5 - x, dz = j + 0.5 - z
    if (Math.abs(dx * ux + dz * uz) < l + pad && Math.abs(dz * ux - dx * uz) < w + pad) return false
  }
  return true
}

/** Fill the street: parked vehicles, bicycles, boats, and guesses for lamps and trees until surveyed ones arrive. */
export function furnish(p: PlaceInput) {
  const sure = new Things(), guess = new Things()
  const { size, country: { street }, cells, hash } = p, k = CELLS / size
  const at = (x: number, z: number) => (x < 0 || z < 0 || x >= size || z >= size ? Cell.Solid : cells.d[Math.floor(z * k) * CELLS + Math.floor(x * k)] & 7)
  /** Walls as they were before anything was parked in front of them */
  const before = cells.d.slice(), houses = (x: number, z: number) => x < 0 || z < 0 || x >= size || z >= size || (before[Math.floor(z * k) * CELLS + Math.floor(x * k)] & 7) === Cell.Solid
  /** Is a rectangle free of walls and water? */
  const free = (x: number, z: number, ux: number, uz: number, l: number, w: number) => {
    for (let a = -l / 2; a <= l / 2 + 0.01; a += l / 6) for (const b of [-w / 2, 0, w / 2]) {
      const c = at(x + ux * a - uz * b, z + uz * a + ux * b)
      if (c === Cell.Solid || c === Cell.Water) return false
    }
    return true
  }
  /** Is this in the carriageway or a parking bay? */
  const inRoad = (x: number, z: number) => x >= 0 && z >= 0 && x < size && z < size && (cells.d[Math.floor(z * k) * CELLS + Math.floor(x * k)] & Cell.Low) > 0
  const each = (x: number, z: number, ux: number, uz: number, l: number, w: number, fn: (i: number) => void) => {
    for (let a = -l / 2; a <= l / 2; a += 0.3) for (let b = -w / 2; b <= w / 2; b += 0.3) {
      const X = Math.floor((x + ux * a - uz * b) * k), Z = Math.floor((z + uz * a + ux * b) * k)
      if (X >= 0 && Z >= 0 && X < CELLS && Z < CELLS) fn(Z * CELLS + X)
    }
  }
  const lower = (x: number, z: number, ux: number, uz: number, l: number, w: number) => each(x, z, ux, uz, l, w, (i) => { cells.d[i] |= Cell.Low })
  const block = (x: number, z: number, ux: number, uz: number, l: number, w: number) => each(x, z, ux, uz, l, w, (i) => { cells.d[i] = Cell.Solid | (cells.d[i] & Cell.Low) })
  const post = (x: number, z: number) => block(x, z, 1, 0, 0.3, 0.3)
  /** Walk along a line, calling back every `step` metres with position, direction and distance. */
  const along = (pts: number[], step: number, from: number, fn: (x: number, z: number, ux: number, uz: number, s: number) => void) => {
    let next = from, d = 0
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dz)
      if (l < 0.01) continue
      while (next < d + l) { const t = (next - d) / l; fn(pts[i] + dx * t, pts[i + 1] + dz * t, dx / l, dz / l, next); next += step }
      d += l
    }
  }
  /** Facing along the direction of travel: models look towards -z. */
  const yaw = (ux: number, uz: number) => Math.atan2(-ux, -uz)
  const H = (x: number, z: number, c: number) => hash(Math.round(x * 7), Math.round(z * 7), c)

  /** Square of the distance to a line */
  const near2 = (pts: number[], x: number, z: number) => {
    let best = Infinity
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], t = Math.max(0, Math.min(1, ((x - pts[i]) * dx + (z - pts[i + 1]) * dz) / (dx * dx + dz * dz || 1)))
      best = Math.min(best, (pts[i] + dx * t - x) ** 2 + (pts[i + 1] + dz * t - z) ** 2)
    }
    return best
  }
  /** How far from the middle of the street the first wall is, or 0 when there is none within `most` */
  const wallAt = (x: number, z: number, nx: number, nz: number, from: number, most: number) => { for (let o = from; o < most; o += 0.2) if (houses(x + nx * o, z + nz * o)) return o; return 0 }
  /** Half the width that has to stay open for traffic: the carriageway, or a lane for one car where the whole street is shared */
  const drive = (l: Lane) => (l.bare ? Math.min(l.w / 2, 1.7) : l.w / 2)
  const driven = p.lanes.filter((l) => l.cls < Cls.Pedestrian).map((l) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < l.pts.length; i += 2) { b[0] = Math.min(b[0], l.pts[i]); b[1] = Math.min(b[1], l.pts[i + 1]); b[2] = Math.max(b[2], l.pts[i]); b[3] = Math.max(b[3], l.pts[i + 1]) } return { l, b } })
  /** Does something of this radius stand in the way on any street? Where streets meet, the edge of one is the middle of another. */
  const inTheWay = (x: number, z: number, radius: number) => driven.some(({ l, b }) => { const d = drive(l) + radius; return x > b[0] - d && x < b[2] + d && z > b[1] - d && z < b[3] + d && near2(l.pts, x, z) < d * d })

  /* parked vehicles in bays beside the carriageway */
  for (const l of p.lanes) {
    if (!l.built || l.bare || l.bridge || l.cls < Cls.Secondary || l.cls > Cls.Minor) continue
    const mood = hash(l.key, 5), sides = l.cls === Cls.Minor && mood < 0.6 ? [mood < 0.3 ? 1 : -1] : [1, -1]
    for (const s of sides) along(l.pts, 6.1, 4, (x, z, ux, uz) => {
      const o = l.w / 2 + 1.02, cx = x - uz * o * s, cz = z + ux * o * s
      if (p.nearJunction(x, z, 9) || inTheWay(cx, cz, 0.9) || !free(cx - uz * 0.9 * s, cz + ux * 0.9 * s, ux, uz, 6, 3.4)) return
      p.bay(cx - ux * 3.05, cz - uz * 3.05, cx + ux * 3.05, cz + uz * 3.05, 2.1)
      lower(cx, cz, ux, uz, 6.1, 2.1)
      // Some streets are full, others half empty; what is parked stands in runs.
      if (hash(Math.floor((cx + cz) / 19), l.key, 1) * 0.6 + H(cx, cz, 1) * 0.4 > 0.3 + hash(l.key, 6) * 0.4) return
      const id: VehicleId = choose(street.vehicles, H(cx, cz, 2)), dir = (p.left ? -s : s) > 0 ? 1 : -1
      const wob = (H(cx, cz, 3) - 0.5) * 0.05
      sure.add(id, cx + (H(cx, cz, 4) - 0.5) * 0.24, cz + (H(cx, cz, 5) - 0.5) * 0.24, yaw(ux * dir, uz * dir) + wob, 1, H(cx, cz, 6))
      block(cx, cz, ux, uz, 4.4, 1.7)
    })
  }

  /* where there is no pavement: two-wheelers in short rows and a car here and there, against a wall, with a lane left open */
  if (p.bare) for (const l of p.lanes) {
    if (!l.built || !l.bare || l.cls !== Cls.Minor) continue
    const two = street.vehicles.filter(([v]) => v === 'scooter' || v === 'motorbike'), four = street.vehicles.filter(([v]) => v !== 'scooter' && v !== 'motorbike' && v !== 'truck-box'), { cars, bikes } = p.bare
    for (const s of [1, -1]) {
      if (four.length) along(l.pts, 7.3, 5 + s, (x, z, ux, uz) => {
        if (H(x + s, z, 21) > cars || p.nearJunction(x, z, 7)) return
        const nx = -uz * s, nz = ux * s, w = wallAt(x, z, nx, nz, 2.4, 6), o = w - 1.15, cx = x + nx * o, cz = z + nz * o
        if (!w || inTheWay(cx, cz, 0.95) || !free(cx, cz, ux, uz, 4.6, 1.7)) return
        sure.add(choose(four, H(cx, cz, 22)), cx, cz, yaw(ux, uz) + (H(cx, cz, 23) < 0.4 ? Math.PI : 0) + (H(cx, cz, 24) - 0.5) * 0.06, 1, H(cx, cz, 25))
        block(cx, cz, ux, uz, 4.4, 1.7)
      })
      if (two.length) along(l.pts, 0.8, 1 + s * 0.3, (x, z, ux, uz, d) => {
        // One row of two to five per stretch of wall, all leaning the same way
        const row = Math.floor(d / 9), at = d / 9 - row, long = (2 + hash(l.key + s * 7, row, 27) * 3.5) * 0.8
        if (hash(l.key + s * 7, row, 26) > bikes || at * 9 < 1 || at * 9 > 1 + long || p.nearJunction(x, z, 6)) return
        const nx = -uz * s, nz = ux * s, w = wallAt(x, z, nx, nz, 1.8, 6), o = w - 1.12, cx = x + nx * o, cz = z + nz * o
        if (!w || inTheWay(cx, cz, 0.85) || !free(cx, cz, nx, nz, 1.7, 0.6)) return
        sure.add(choose(two, H(cx, cz, 29)), cx, cz, yaw(nx, nz) + 0.3 + hash(l.key, row, 28) * 0.4 + (H(cx, cz, 30) - 0.5) * 0.1, 1, H(cx, cz, 31))
        block(cx, cz, nx, nz, 1.5, 0.4)
      })
    }
  }

  /* boats along quays: moored with the quay on their right, which is where their lines run */
  const berths: Berth[] = []
  if (street.boats) for (const e of straight(p.edges)) {
    const l = Math.hypot(e.bx - e.ax, e.bz - e.az)
    if (l < 6) continue
    const ux = (e.bx - e.ax) / l, uz = (e.bz - e.az) / l, dir = uz * e.nx - ux * e.nz > 0 ? 1 : -1
    for (let s = 2; ; ) {
      const cx = e.ax + ux * s, cz = e.az + uz * s
      // A long barge drawn for a short frontage used to leave the entire
      // quay bare, even where a smaller launch would fit.
      const fits = street.boats.filter(([id]) => s + BOAT_SIZE[id][0] + 1.2 <= l)
      if (!fits.length) break
      const id: BoatId = choose(fits, H(cx, cz, 2)), [long, wide] = BOAT_SIZE[id], mid = s + long / 2 + 0.6
      const off = wide / 2 + 0.35, x = e.ax + ux * mid + e.nx * off, z = e.az + uz * mid + e.nz * off
      // Passing space can be shared. Reserve only the hull and leave the water raster intact.
      const hull = { x, z, ux, uz, halfLength: long / 2, halfWidth: wide / 2 }
      if (H(cx, cz, 1) < (p.country.code === 'nl' ? .74 : .5) && !berths.some((b) => overlap(hull, b)) && afloat(cells, k, hull, e)) {
        berths.push(hull)
        sure.add(id, x, z, yaw(ux * dir, uz * dir), 1, H(cx, cz, 4))
      }
      s += long + 2 + H(cx, cz, 5) * 9
    }
  }

  /* bicycles leaning along walls and railings, in small groups */
  if (street.bikes > 0) for (const f of p.fronts) {
    if (f.street > 16 || f.l < 3) continue
    const ux = (f.bx - f.ax) / f.l, uz = (f.bz - f.az) / f.l
    for (let s = 1.2; s < f.l - 1; s += 0.62) {
      const x = f.ax + ux * s + f.nx * 1, z = f.az + uz * s + f.nz * 1
      const group = hash(Math.floor((x + z) / 3.4), Math.floor((x - z) / 3.4), 8)
      if (group * 100 > street.bikes * 3.2 || H(x, z, 1) < 0.22 || !free(x, z, f.nx, f.nz, 1.7, 0.5) || inTheWay(x, z, 0.8)) continue
      sure.add(choose(street.bikeKinds, H(x, z, 2)), x, z, yaw(-f.nx, -f.nz) + (H(x, z, 3) - 0.5) * 0.4, 1, H(x, z, 4))
      block(x, z, f.nx, f.nz, 1.4, 0.3)
    }
  }

  /* shrubs and flowers at the foot of house fronts; the front door is in the first half of its wall */
  for (const f of p.fronts) {
    if (!f.green || f.l < 4) continue
    const ux = (f.bx - f.ax) / f.l, uz = (f.bz - f.az) / f.l
    for (let s = f.door ? f.l * 0.55 : 0.9; s < f.l - 0.6; s += 1.15) {
      const x = f.ax + ux * s + f.nx * 0.6, z = f.az + uz * s + f.nz * 0.6, r = H(x, z, 11)
      if (r > 0.62 || !free(x, z, ux, uz, 0.9, 0.7) || inTheWay(x, z, 0.4)) continue
      sure.add(r < 0.2 ? 'shrub' : r < 0.34 ? 'shrub-flower' : r < 0.44 ? 'topiary' : r < 0.52 ? 'shrub-loose' : 'pot-flowers', x, z, r * 60, 0.65 + H(x, z, 12) * 0.35, H(x, z, 13))
      post(x, z)
    }
  }

  /* things people put in front of shops, cafes and homes */
  const near = (s: Spot, r: number) => {
    let best: { f: (typeof p.fronts)[0]; d: number; t: number } | null = null
    for (const f of p.fronts) {
      const t = Math.max(0.8, Math.min(f.l - 0.8, ((s.x - f.ax) * (f.bx - f.ax) + (s.z - f.az) * (f.bz - f.az)) / f.l))
      const d = Math.hypot(f.ax + ((f.bx - f.ax) * t) / f.l - s.x, f.az + ((f.bz - f.az) * t) / f.l - s.z)
      if (d < r && f.l > 2.4 && f.street < 14 && (!best || d < best.d)) best = { f, d, t }
    }
    return best
  }
  for (const s of p.spots) {
    const b = near(s, 14)
    if (!b) continue
    const { f, t } = b, ux = (f.bx - f.ax) / f.l, uz = (f.bz - f.az) / f.l
    const put = (id: StreetId, off: number, out: number, turn = 0) => {
      const x = f.ax + ux * (t + off) + f.nx * out, z = f.az + uz * (t + off) + f.nz * out
      if (t + off < 0.4 || t + off > f.l - 0.4 || !free(x, z, ux, uz, 1.3, 1.1) || inTheWay(x, z, 0.5)) return
      sure.add(id, x, z, yaw(f.nx, f.nz) + turn, 1, H(x, z, 9)); block(x, z, ux, uz, 1, 0.9)
    }
    if (s.kind === 'cafe') for (let i = -1; i <= 1; i++) put(H(s.x, s.z, 1) < 0.45 ? 'cafe-parasol' : 'cafe-set', i * 2.1, 1.5, H(s.x, s.z, i + 5) * 0.6)
    else if (s.kind === 'food') { put('fruit-stall', -1.1, 0.8); put('crates', 1.3, 0.6) }
    else if (H(s.x, s.z, 2) < 0.3) put('planter', 1.4, 0.55)
  }

  const { poles: lined = 0, sand } = habitsOf(p.country.code)
  /** Poles of these countries stand in lines, see below; a sign belongs to the corner. */
  const local = street.local.filter(([id]) => !(id === 'pole-wires' && lined > 0))
  /** Find room for a thing where it belongs, or none. `s` is the side of the street. */
  function room(l: Lane, id: StreetId, x: number, z: number, ux: number, uz: number, s: number, where?: StreetSpot) {
    const [long, deep, own] = STREET_ROOM[id] ?? [1.3, 0.8, 'kerb'], spot = where ?? own, nx = -uz * s, nz = ux * s, face = yaw(uz * s, -ux * s), kerb = l.w / 2 + (inRoad(x + nx * (l.w / 2 + 0.5), z + nz * (l.w / 2 + 0.5)) ? 2.3 : 0)
    const standing = (o: number) => (inTheWay(x + nx * o, z + nz * o, Math.min(deep, long) / 2) ? null : seat(o)), seat = (o: number, turn = face, solid = true) => ({ x: x + nx * o, z: z + nz * o, yaw: turn, long, deep, solid })
    if (spot === 'over') { const a = wallAt(x, z, nx, nz, 2, 5.4), b = wallAt(x, z, -nx, -nz, 2, 5.4); return a && b && a + b < 10.4 ? { ...seat((a - b) / 2, yaw(ux, uz), false) } : null }
    if (spot === 'road') return l.cls > Cls.Secondary && !p.nearJunction(x, z, 9) ? seat(l.w / 2 - deep / 2 - 0.3) : null
    if (p.nearJunction(x, z, 5 + long / 2)) return null
    if (spot === 'wall') {
      const w = wallAt(x, z, nx, nz, kerb + 0.4, kerb + 7)
      // It must leave room to walk past, except where everybody walks in the street anyway.
      if (!w || w - deep < kerb + (l.bare ? -1.2 : 0.9)) return null
      const o = w - deep / 2 - 0.12
      return free(x + nx * (o - 0.1), z + nz * (o - 0.1), ux, uz, long * 0.85, Math.max(0.3, deep - 0.5)) ? standing(o) : null
    }
    const o = kerb + (l.bare ? 0.1 : 0.3) + deep / 2, spare = deep > 1.1 ? 1.1 : 0.2
    if (inRoad(x + nx * o, z + nz * o) || !free(x + nx * (o + spare / 2), z + nz * (o + spare / 2), ux, uz, long + 0.2, deep + spare)) return null
    return standing(o)
  }

  /** What stands about where it was not collected, or waits to be. */
  function rubbish(l: Lane) {
    const u = p.upkeep, luck = streetLuck(hash(l.key, 61))
    for (const s of [1, -1]) {
      const drop = (id: StreetId, step: number, from: number, chance: number, salt: number, atEnds = 1) => along(l.pts, step, from, (x, z, ux, uz) => {
        const near = p.nearJunction(x, z, 16) ? atEnds : 1
        if (H(x + s, z, salt) > chance * near) return
        // Against a wall, or at the edge of the road where there is none
        const seat = room(l, id, x, z, ux, uz, s) ?? room(l, id, x, z, ux, uz, s, 'kerb')
        if (!seat) return
        sure.add(id, seat.x, seat.z, seat.yaw + (H(x, z, salt + 1) - 0.5) * 0.3, 0.88 + H(x, z + s, salt + 1) * 0.24, H(x, z, salt + 2))
        block(seat.x, seat.z, ux, uz, seat.long * 0.8, seat.deep * 0.7)
      })
      // A dumping corner every few hundred metres in the worst places; people choose junctions and blind walls for it.
      drop('heap-corner', 31, 9 + s * 4, u.heaps * u.heaps * 0.34 * luck, 100, 2.6)
      drop('bags-dumped', 13, 5 + s * 2, u.heaps * 0.16 * luck, 104, 1.8)
      // Collection comes to a street on certain days, and then everybody has put theirs out.
      if (hash(l.key, 71) < 0.45) drop('bags-kerb', 8.5, 4 + s, u.bags * 0.5, 108)
      if (sand || u.dust > 0.5) drop('heap-sand', 47, 21 + s * 6, u.dust * 0.1, 112)
      along(l.pts, 5.3, 2 + s, (x, z, ux, uz) => {
        const r = H(x, z + s, 116)
        if (r > u.litter * luck * 0.3) return
        const q = H(x + s, z, 117), o = (l.w / 2) * (q < 0.55 ? 0.9 : 1) + (q < 0.55 ? -0.1 : 0.25 + q * 1.1), px = x - uz * o * s, pz = z + ux * o * s
        if (free(px, pz, ux, uz, 0.5, 0.4)) sure.add('litter-loose', px, pz, H(x, z, 118) * 6.283, 0.9 + q * 0.2, q)
      })
    }
  }

  /* poles with overhead cables, along one side of the smaller streets */
  if (lined) for (const l of p.lanes) {
    if (!l.built || l.bridge || l.cls < Cls.Secondary || l.cls > Cls.Minor || hash(l.key, 13) > lined) continue
    const s = hash(l.key, 14) < 0.5 ? 1 : -1
    let last: { x: number; z: number; ux: number; uz: number } | null = null
    along(l.pts, 27, 6 + hash(l.key, 15) * 6, (x, z, ux, uz) => {
      const bay = !l.bare && inRoad(x - uz * (l.w / 2 + 0.5) * s, z + ux * (l.w / 2 + 0.5) * s), w = l.bare ? wallAt(x, z, -uz * s, ux * s, 1.6, 6.5) : 0, spots = l.bare ? (w ? [w - 0.35, w - 0.6] : [l.w / 2 + 0.6]) : [l.w / 2 + (bay ? 2.45 : 0.4), l.w / 2 + (bay ? 2.9 : 0.8)]
      for (const o of spots) {
        const px = x - uz * o * s, pz = z + ux * o * s
        if (!free(px, pz, ux, uz, 0.5, 0.5) || inTheWay(px, pz, 0.25) || p.nearJunction(x, z, 3.5)) continue
        sure.add('pole-wires', px, pz, yaw(uz * s, -ux * s), 1, 0.5); post(px, pz)
        const here = { x: px, z: pz, ux, uz }
        if (last && Math.hypot(px - last.x, pz - last.z) < 60) for (const [off, y, r] of TIES) {
          const a = last, k = off * s
          p.cable([a.x - a.uz * k, y, a.z + a.ux * k], [px - uz * k, y, pz + ux * k], y > 7 ? 0.55 : 0.8, r)
        }
        last = here
        return
      }
    })
  }

  // Where cars, walls or water leave only a narrow pavement the usual
  // setback would put a tree in the canal or through a front door. Test a
  // smaller tree pit nearer the kerb, preserving clear walking space.
  const pits: [number,number][] = []
  const planted = (x:number,z:number,r:number) => pits.some(([a,b]) => (x-a)**2 + (z-b)**2 < r*r)
  const lamps: [number,number][] = []
  const lit = (x:number,z:number,r:number) => lamps.some(([a,b]) => (x-a)**2 + (z-b)**2 < r*r)
  /* kerbside: local objects, and lamps and trees where nobody has surveyed them yet */
  for (const l of p.lanes) {
    if (!l.side || l.cls > Cls.Minor) continue
    const riverside = p.country.code === 'nl' && p.edges.length && p.edges.some(e => near2(l.pts,(e.ax+e.bx)/2,(e.az+e.bz)/2) < 100)
    const green = riverside || hash(l.key, 7) < (l.cls === Cls.Minor ? 0.42 : 0.62), kind: TreeId = choose(street.trees, hash(l.key, 9))
    let flip = 1
    along(l.pts, riverside ? 16 : l.built ? 22 : 27, 9, (x, z, ux, uz) => {
      flip = -flip
      // Behind the parking bays where there are any
      const w = l.bare ? wallAt(x, z, -uz * flip, ux * flip, 1.6, 6.5) : 0, near = w ? w - 0.4 : l.w / 2 + 0.5, o = inRoad(x - uz * near * flip, z + ux * near * flip) ? l.w / 2 + 2.45 : near, px = x - uz * o * flip, pz = z + ux * o * flip
      if (free(px, pz, ux, uz, 0.6, 0.5) && !inRoad(px,pz) && !inTheWay(px, pz, 0.25) && !lit(px,pz,9) && !planted(px,pz,1.8)) {
        guess.add(choose(street.lamp, hash(l.key, 11)), px, pz, yaw(uz * flip, -ux * flip))
        lamps.push([px,pz])
      }
    })
    if (green && !l.bridge) for (const s of [1, -1]) along(l.pts, 9.5, 6 + s, (x, z, ux, uz) => {
      if (p.nearJunction(x, z, 8)) return
      for (const offset of l.bare ? [2.75] : [2.75, .83]) {
        const o = l.w / 2 + offset, px = x - uz * o * s, pz = z + ux * o * s
        const small = offset < 1
        if (inRoad(px,pz) || inTheWay(px,pz,.6) || planted(px,pz,5.5) || lit(px,pz,1.8)) continue
        if (!free(px, pz, ux, uz, 2.4, small ? 1.2 : 2.4)) continue
        if (small && !free(px - uz * s * 1.25, pz + ux * s * 1.25, ux, uz, 1.6, 1.05)) continue
        if (H(px,pz,2) < .16) return
        guess.add(`tree:${kind}`, px, pz, H(px,pz,3) * 6.28, (small ? .64 : .72) + H(px,pz,4) * (small ? .23 : .42), H(px,pz,5))
        pits.push([px,pz]); return
      }
    })
    if (l.built) for (const s of [1, -1]) along(l.pts, 23, 14 + s * 4, (x, z, ux, uz) => {
      const edge = l.w / 2 + (l.bare ? 0.35 : l.side - 0.35), o = inRoad(x - uz * edge * s, z + ux * edge * s) ? l.w / 2 + 2.6 : edge, px = x - uz * o * s, pz = z + ux * o * s, r = H(px, pz, 6)
      const bins = p.upkeep.heaps > 0.3 ? 0.06 : 0.11
      if (r > 0.44) return
      if (r < bins) { if (free(px, pz, ux, uz, 1.5, 1) && !inTheWay(px, pz, 0.4)) { sure.add(choose(street.bin, r / bins), px, pz, yaw(uz * s, -ux * s), 1, H(px, pz, 8)); post(px, pz) } return }
      const id = choose(local, (r - bins) / (0.44 - bins)), seat = room(l, id, x, z, ux, uz, s)
      if (!seat) return
      sure.add(id, seat.x, seat.z, seat.yaw, 1, H(px, pz, 8))
      if (seat.solid) block(seat.x, seat.z, ux, uz, seat.long * 0.9, seat.deep * 0.8)
    })
    if (l.built && l.cls >= Cls.Tertiary) rubbish(l)
  }

  // Historic quays often have their own lanterns on the waterside of the
  // footpath. Check the inland pavement independently of the lane centre.
  if (p.country.code === 'nl' && p.lanes.length) for (const e of straight(p.edges)) {
    along([e.ax,e.az,e.bx,e.bz], 19, 6, (x,z,ux,uz) => {
      const px = x - e.nx * .81, pz = z - e.nz * .81
      if (lit(px,pz,9) || planted(px,pz,1.8) || p.nearJunction(px,pz,4) || inRoad(px,pz) || inTheWay(px,pz,.4)) return
      if (!free(px,pz,ux,uz,.9,.75) || !p.lanes.some(l=>l.built && near2(l.pts,px,pz) < 144)) return
      guess.add('lamp-classic',px,pz,yaw(-e.nx,-e.nz))
      lamps.push([px,pz])
    })
  }

  /* street names, one sign at a crossing */
  for (const [jx, jz] of p.junctions) {
    if (jx < 0 || jz < 0 || jx >= size || jz >= size || hash(Math.round(jx), Math.round(jz), 90) > 0.6) continue
    const a0 = hash(Math.round(jx), Math.round(jz), 91) * 6.283
    // The nearest pavement there is, looking all round
    seek: for (let d = 2.5; d < 9; d += 0.5) for (let i = 0; i < 8; i++) {
      const a = a0 + i * 0.785, x = jx + Math.cos(a) * d, z = jz + Math.sin(a) * d
      if (inRoad(x, z) || at(x, z) !== Cell.Open || p.lanes.some((l) => near2(l.pts, x, z) < (l.w / 2 + 0.3) ** 2) || !free(x, z, 1, 0, 0.8, 0.8)) continue
      sure.add('sign-street', x, z, Math.round(a / 1.5708) * 1.5708, 1, 0.5); post(x, z)
      break seek
    }
  }
  return [...sure.done(), ...guess.done(true)]
}
