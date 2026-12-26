import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { collisionShapes } from './physics-shapes.mjs'

const library = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url), 'utf8'))
const byId = new Map(library.map(entry => [entry.id, entry]))
const shapes = id => collisionShapes(byId.get(id))
const eps = 1e-8

// Independent projections of the actual primitives, including non-Y axles
// and the spherical end caps. Rotation matrix rows are world axes in local space.
function rows([x, y, z, w] = [0, 0, 0, 1]) {
  return [
    [1 - 2 * (y*y + z*z), 2 * (x*y - z*w), 2 * (x*z + y*w)],
    [2 * (x*y + z*w), 1 - 2 * (x*x + z*z), 2 * (y*z - x*w)],
    [2 * (x*z - y*w), 2 * (y*z + x*w), 1 - 2 * (x*x + y*y)],
  ]
}
function bounds(p) {
  return rows(p.rotation).map((axis, i) => {
    const r = p.type === 'box' ? p.size.reduce((n, size, j) => n + size / 2 * Math.abs(axis[j]), 0) :
      (p.height ?? 0) / 2 * Math.abs(axis[1]) + p.radius * (p.type === 'cylinder' ? Math.hypot(axis[0], axis[2]) : 1)
    return [p.center[i] - r, p.center[i] + r]
  })
}
function contains(p, point) {
  const m = rows(p.rotation), local = [0, 1, 2].map(j => point.reduce((v, n, i) => v + m[i][j] * (n - p.center[i]), 0))
  if (p.type === 'box') return local.every((v, i) => Math.abs(v) <= p.size[i] / 2 + eps)
  const [x, y, z] = local, dy = Math.max(0, Math.abs(y) - (p.height ?? 0) / 2)
  if (p.type === 'cylinder') return dy <= eps && Math.hypot(x, z) <= p.radius + eps
  return Math.hypot(x, dy, z) <= p.radius + eps
}
const hits = (id, ...point) => shapes(id).some(p => contains(p, point))

test('every catalogue entry yields valid independent primitives in scaled Thing coordinates', () => {
  assert.ok(byId.size >= 386)
  for (const entry of library) {
    const { id, kind, size, base } = entry, scale = .017, parts = shapes(id)
    assert.ok(parts.length > 0 && parts.length <= 18, id)
    const scaled = collisionShapes({ id, kind, size, base }, scale)
    assert.equal(scaled.length, parts.length, id)
    for (const [i, p] of parts.entries()) {
      const q = scaled[i], label = `${id} part ${i}`
      assert.ok(['ball', 'box', 'capsule', 'cylinder'].includes(p.type), label)
      assert.equal(p.type, q.type, label)
      assert.equal(p.center.length, 3, label)
      assert.ok(p.center.every(Number.isFinite), label)
      assert.deepEqual(q.center, p.center.map(n => n * scale), label)
      assert.notEqual(q.center, p.center, label)
      if (p.rotation) {
        assert.equal(p.rotation.length, 4, label)
        assert.ok(Math.abs(Math.hypot(...p.rotation) - 1) < eps, label)
        assert.deepEqual(p.rotation, q.rotation, label)
        assert.notEqual(p.rotation, q.rotation, label)
      }
      if (p.type === 'box') {
        assert.equal(p.size.length, 3, label)
        assert.ok(p.size.every(n => n > 0 && Number.isFinite(n)), label)
        assert.deepEqual(q.size, p.size.map(n => n * scale), label)
      } else {
        assert.ok(Number.isFinite(p.radius) && p.radius > 0, label)
        assert.equal(q.radius, p.radius * scale, label)
        if (p.type !== 'ball') {
          assert.ok(Number.isFinite(p.height) && p.height > 0, label)
          assert.equal(q.height, p.height * scale, label)
        }
      }
    }
    if (parts.length === 1 && parts[0].type === 'box' && !['utility-box', 'crate-chest', 'payphone'].includes(id)) {
      assert.notDeepEqual(parts[0].size, size, `${id} fell back to the full bounds`)
    }
  }
})

test('support reaches the specified base and every part connects to a grounded group', () => {
  const problems = []
  for (const { id, size, base = 0 } of library) {
    const extents = shapes(id).map(bounds)
    const supported = new Set(extents.filter(b => Math.abs(b[1][0] - base) < eps))
    for (const b of supported) for (const c of extents) {
      if (b.every(([low, high], j) => low <= c[j][1] + eps && high >= c[j][0] - eps)) supported.add(c)
    }
    extents.forEach((b, i) => {
      if (!supported.has(b)) problems.push(`${id} ${i}: disconnected`)
      if (b[1][0] < base - eps || b[1][1] > base + size[1] + eps) problems.push(`${id} ${i}: vertical extent ${b[1]}`)
    })
    for (const j of [0, 2]) {
      const span = Math.max(...extents.map(b => b[j][1])) - Math.min(...extents.map(b => b[j][0]))
      if (span > size[j] * 1.05 + .01) problems.push(`${id}: axis ${j} span ${span} vs ${size[j]}`)
    }
  }
  assert.deepEqual(problems, [])
})

test('foot origin, authored seats, backs and open spaces between supports', () => {
  for (const { id, seats = [] } of library) for (const [x, z, , height] of seats) {
    assert.ok(hits(id, x, height - .01, z), `${id} lacks seat at [${x},${z}]`)
    assert.ok(!hits(id, x, height + .07, z), `${id} obstructs seated occupant`)
  }
  for (const id of ['armchair', 'chair-monobloc', 'bench-slat', 'bench-iron']) {
    assert.ok(!hits(id, 0, .1, 0) && !hits(id, 0, .71, -.13), id)
    assert.ok(hits(id, 0, .435, 0) && hits(id, 0, .71, id === 'armchair' ? .29 : .242), id)
  }
  assert.ok(!hits('stop-shelter', 0, 1.6, 0) && hits('stop-shelter', 0, 1.6, .66))
  assert.ok(hits('bench-modular', 1, .72, .29) && !hits('bench-modular', -1, .72, .29))
  assert.ok(hits('bench-modular', 0, .05, 0) && !hits('bench-modular', 1, .05, 0))
  assert.ok(hits('lamp-wall', 0, 3, -.45) && !hits('lamp-wall', 0, 1, -.45))
  assert.ok(hits('signal-us', 5.2, 6, -.21) && !hits('signal-us', 5.2, 2, -.21))
  assert.ok(hits('signal-jp', -2.95, 5.28, -.18) && !hits('signal-jp', 2.95, 5.28, -.18))
  assert.ok(!hits('metro-entrance', 0, 1.1, 0) && hits('metro-entrance', 1.043, 1, 0))
})

test('landmark gateways, roadways and river crossings stay passable', () => {
  for (const id of ['arc-de-triomphe', 'brandenburg-gate', 'india-gate', 'gateway-of-india', 'meenakshi-gopuram', 'itsukushima-gate', 'charminar', 'eiffel-tower']) {
    for (const x of [-1, 0, 1]) for (const z of [-5, 0, 5]) assert.ok(!hits(id, x, 2.1, z), id)
    assert.ok(shapes(id).some(p => contains(p, [0, p.center[1], 0])), `${id}: missing lintel or tower`)
  }
  for (const z of [-4, 0, 4]) assert.ok(!hits('charminar', 8, 2, z))
  assert.ok(hits('eiffel-tower', 50, 1, 50) && !hits('eiffel-tower', 0, 1, 50))
  assert.ok(hits('tower-bridge', 0, 8.53, 0) && !hits('tower-bridge', 0, 4, 0) && !hits('tower-bridge', 41, 12, 0))
  assert.ok(hits('golden-gate-bridge', 0, 65, 0) && !hits('golden-gate-bridge', 0, 38, 0))
  assert.ok(!hits('colosseum', 0, 2, 0) && !hits('stonehenge', 0, 2, 0))
})

test('road contact lies on tyres on both axles and leaves chassis clearance', () => {
  for (const { kind, id } of library) if (kind === 'vehicle') {
    const parts = shapes(id), wheels = parts.filter(p => bounds(p)[1][0] < eps)
    assert.equal(wheels.length, /^(bike-|motorbike|scooter)/.test(id) ? 2 : /^(tuktuk|rickshaw)/.test(id) ? 3 : 4, id)
    for (const p of wheels) {
      assert.equal(p.type, 'cylinder', id)
      assert.ok(Math.abs(Math.abs(rows(p.rotation)[0][1]) - 1) < eps, id)
      assert.ok(Math.abs(p.center[1] - p.radius) < eps, id)
    }
    assert.ok(wheels.some(p => p.center[2] < 0) && wheels.some(p => p.center[2] > 0), id)
    assert.ok(!hits(id, 0, .07, 0), id)
  }
  assert.ok(hits('pickup', 0, 1.55, -.5) && !hits('pickup', 0, 1.55, 1.7))
  assert.ok(hits('pickup', 0, .71, 1.7) && !hits('pickup', 0, .9, 1.7) && hits('pickup', .9, .9, 1.7))
  assert.ok(hits('keitruck', 0, .65, .9) && !hits('keitruck', 0, .84, .9))
  assert.ok(hits('truck-box', 0, 2.85, 2) && !hits('truck-box', 0, 2.85, -2.2))
})

test('trunks and keels are separate from crowns and masts', () => {
  for (const { kind, id, size, base = 0 } of library) {
    if (kind === 'tree') {
      const trunk = shapes(id)[0]
      assert.equal(trunk.type, 'cylinder', id)
      assert.ok(trunk.radius < size[0] * .18 && hits(id, 0, base + .18, 0), id)
    }
    if (kind === 'boat') assert.ok(hits(id, 0, base + .1, 0), id)
  }
  assert.ok(!hits('tree:oak', 1, 1, 0) && hits('tree:oak', .2, 1, 0))
  assert.ok(hits('boat-yacht', 0, 11, -.65) && !hits('boat-yacht', .5, 11, -.65))
  assert.ok(!hits('boat-longtail', 0, 1.5, 0) && hits('boat-longtail', 0, 2.26, 0))
})

test('sliding debris follows the bonnet, sloped glass and roof below roof fittings',()=>{
  for (const [id, samples] of [
    ['sedan',[[-2.15,.77],[-1.6,.87],[-.8,1.13],[-.5,1.29],[.3,1.43],[1.3,1.2],[2,1.0]]],
    ['estate',[[-2.15,.77],[-.8,1.13],[.3,1.44],[1.35,1.42],[2.1,1.13]]],
    ['hatch',[[-1.8,.82],[-.65,1.20],[.35,1.45],[1.9,1.14]]],
    ['suv',[[-2,.96],[-.65,1.36],[.3,1.65],[1.9,1.42]]],
    ['taxi-tr',[[-1.95,.83],[-.75,1.19],[.5,1.46],[1.48,1.08]]],
  ]) for (const [z,y] of samples) {
    assert.ok(hits(id,0,y-.025,z),`${id} missing support at ${z}`)
    assert.ok(!hits(id,0,y+.025,z),`${id} floating support at ${z}`)
  }
})

test('living contact uses smooth shapes and excludes outstretched wings', () => {
  for (const { kind, id } of library) if (kind === 'animal') {
    assert.ok(shapes(id).every(p => p.type === 'ball' || p.type === 'capsule'), id)
    assert.ok(shapes(id).some(p => p.center[2] < 0), id)
  }
  assert.ok(!hits('gull', .47, .24, 0) && hits('gull', 0, .24, 0))
  const [body] = collisionShapes({ kind: 'person', size: [.54, 1.76, .46] }, 1.5)
  assert.equal(body.type, 'capsule')
  assert.ok(Math.abs(body.height + 2 * body.radius - 1.76 * 1.5) < eps)
})

test('custom props use full dimensions, scale once and preserve positive or negative base', () => {
  for (const base of [-.5, 0, 2.73]) {
    const entry = { id: 'my-prop', size: [2, 3, 4], base }
    assert.deepEqual(collisionShapes(entry, 2), [{ type: 'box', size: [4, 6, 8], center: [0, 2 * (base + 1.5), 0] }])
  }
  for (const scale of [0, -1, Infinity, NaN]) assert.throws(() => collisionShapes({}, scale), RangeError)
})
