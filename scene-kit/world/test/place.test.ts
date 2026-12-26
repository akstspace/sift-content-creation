import { expect, test } from 'vitest'
import { countryFor } from '../src/world/looks'
import { BARE } from '../src/world/looks/shared'
import { BOAT_SIZE, VEHICLES } from '../src/meshes/ids'
import { furnish, type Lane } from '../src/world/place'
import { CELLS, Cell, Raster } from '../src/world/shapes'
import { Cls } from '../src/world/types'
import { upkeepAt } from '../src/world/upkeep'
import { waterEdge, type Edge } from '../src/world/shore'

function moor(cells: Raster, edges: Edge[]) {
  const placed = furnish({ size: 120, cells, country: countryFor('nl'), edges, lanes: [], fronts: [], spots: [], left: false,
    upkeep: upkeepAt('nl', 'nl', 52, 4), junctions: [], cable() {}, bay() {}, nearJunction: () => false, hash: () => .1 })
  return placed.flatMap(({ id, list }) => Array.from({ length: list.length / 5 }, (_, i) => ({ id, x: list[i * 5], z: list[i * 5 + 1], yaw: list[i * 5 + 2] })))
}

test('moorings follow the wet side of both banks, with their lines facing land', () => {
  const cells = new Raster(120)
  cells.d.fill(Cell.Open)
  cells.poly([[10,40,110,40,110,80,10,80]], Cell.Water)
  for (const sign of [-1,1]) {
    const edges = [waterEdge(60-sign*50,40,60+sign*50,40,sign), waterEdge(60+sign*50,80,60-sign*50,80,sign)]
    const banks = new Set<number>()
    for (const { id, z, yaw } of moor(cells, edges)) {
      const rightZ = -Math.sin(yaw)
      expect(id).toMatch(/^boat-/)
      expect(z).toBeGreaterThan(40); expect(z).toBeLessThan(80)
      expect(rightZ * (z-60)).toBeGreaterThan(0)
      banks.add(Math.sign(z-60))
    }
    expect(banks.size).toBe(2)
  }
})

test('opposing berths reserve hulls and share passing space without changing the water', () => {
  const cells = new Raster(120), bank = waterEdge(20, 40, 32, 40, 1)
  cells.poly([[20, 40, 32, 40, 32, 45.25, 20, 45.25]], Cell.Water)
  const before = cells.d.slice(), opposite = waterEdge(32, 45.25, 20, 45.25, 1)
  // Both sloops fit individually, but their hulls would overlap by 15 cm.
  const first = moor(cells, [bank])
  expect(first).toHaveLength(1)
  expect(moor(cells, [opposite])).toHaveLength(1)
  expect(moor(cells, [bank, opposite])).toEqual(first)
  expect(cells.d.every((c, i) => c === before[i])).toBe(true)

  cells.poly([[10, 40, 110, 40, 110, 46, 10, 46]], Cell.Water)
  const edges = [waterEdge(10, 40, 110, 40, 1), waterEdge(110, 46, 10, 46, 1)]
  const boats = moor(cells, edges)
  for (const side of [-1, 1]) expect(boats.filter(b => Math.sign(b.z - 43) === side).length).toBeGreaterThanOrEqual(9)
  expect(moor(cells, edges)).toEqual(boats)
})

test('rejects a corner collision but keeps nearby parallel diagonal hulls', () => {
  const cells = new Raster(120)
  cells.d.fill(Cell.Water)
  const bank = waterEdge(20, 40, 32, 40, 1), corner = waterEdge(20, 40, 20, 52, -1)
  expect(moor(cells, [bank, corner])).toHaveLength(1)
  const diagonal = waterEdge(20, 40, 28, 48, 1)
  expect(moor(cells, [diagonal, waterEdge(18, 42, 26, 50, 1)])).toHaveLength(2)
})

test.each([0.5, 1.7, 4.85])('checks even a single dry cell %s metres from the quay', (distance) => {
  const cells = new Raster(120), edges = [waterEdge(20, 40, 32, 40, 1)]
  cells.d.fill(Cell.Water)
  expect(moor(cells, edges)).toHaveLength(1)
  cells.d[Math.floor((40 + distance) * CELLS / 120) * CELLS + Math.floor(23 * CELLS / 120)] = Cell.Solid
  expect(moor(cells, edges)).toHaveLength(0)
})

test('short edges merge with a perpendicular water normal, but longer bends keep separate berths', () => {
  const cells = new Raster(120), [length, width] = BOAT_SIZE['boat-sloop']
  cells.d.fill(Cell.Water)
  for (const sign of [-1, 1]) {
    const [boat] = moor(cells, [waterEdge(20, 40, 26, 40, sign), waterEdge(26, 40, 32, 40.24, sign)])
    const chord = waterEdge(20, 40, 32, 40.24, sign)
    expect(boat.id).toBe('boat-sloop')
    expect((boat.x - 20) * chord.nx + (boat.z - 40) * chord.nz).toBeCloseTo(width / 2 + 0.35, 4)
    expect(((boat.x - 20) * chord.nz - (boat.z - 40) * chord.nx) * sign).toBeCloseTo(2.6 + length / 2, 4)
  }
  cells.d.fill(Cell.Open)
  cells.poly([[20, 40, 32, 40, 44, 39, 44, 60, 20, 60]], Cell.Water)
  const boats = moor(cells, [waterEdge(20, 40, 32, 40, 1), waterEdge(32, 40, 44, 39, 1)])
  expect(boats).toHaveLength(2)
  expect(boats[0].yaw).not.toEqual(boats[1].yaw)
})

/** Two streets that cross in a wide open space, with houses only along part of one of them. */
function square(code: string) {
  const size = 300, cells = new Raster(size), country = countryFor(code), bare = BARE[code]
  cells.d.fill(Cell.Open)
  for (const z of [10, 60, 200, 250]) for (const [a, b] of [[130, 145], [155.4, 170]]) cells.poly([[a, z, b, z, b, z + 40, a, z + 40]], Cell.Solid)
  const lane = (pts: number[], key: number): Lane => ({ pts, w: 5.2, side: 1.7, cls: Cls.Minor, oneway: 0, bridge: 0, built: true, bare: !!bare, key })
  const lanes = [lane([150, 0, 150, 300], 11), lane([0, 150, 300, 150], 12), lane([0, 60, 300, 240], 13)]
  const hash = (a: number, b = 0, c = 0) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v) }
  const placed = furnish({ size, country, left: true, lanes, edges: [], fronts: [], spots: [], cells, bare, upkeep: upkeepAt(code, code, 0, 0), junctions: [[150, 150]], cable: () => {}, bay: () => {}, nearJunction: (x, z, r) => Math.hypot(x - 150, z - 150) < r, hash })
  return { lanes, things: placed.flatMap((p) => Array.from({ length: p.list.length / 5 }, (_, i) => ({ id: p.id, x: p.list[i * 5], z: p.list[i * 5 + 1] }))) }
}
const off = (l: Lane, x: number, z: number) => { const [ax, az, bx, bz] = l.pts, dx = bx - ax, dz = bz - az; return Math.abs((x - ax) * dz - (z - az) * dx) / Math.hypot(dx, dz) }

test.each(['in', 'th', 'nl', 'us', 'jp'])('%s: nothing is parked or put up where one drives', (code) => {
  const { lanes, things } = square(code), solid = things.filter((t) => (VEHICLES as readonly string[]).includes(t.id) || /^(pole-|lamp-|tree:|bin-)/.test(t.id))
  expect(solid.length).toBeGreaterThan(3)
  for (const t of solid) for (const l of lanes) expect(off(l, t.x, t.z), `${t.id} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).toBeGreaterThan(1.7)
})
test('where streets have no pavement, vehicles only stand against walls', () => {
  const { things } = square('in'), parked = things.filter((t) => (VEHICLES as readonly string[]).includes(t.id))
  expect(parked.length).toBeGreaterThan(2)
  // The houses line the street that runs along x = 150.
  for (const t of parked) expect(Math.abs(t.x - 150), `${t.id} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`).toBeLessThan(5)
})
