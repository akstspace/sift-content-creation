import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { physicsProfile } from './physics-profiles.mjs'
import { collisionShapes } from './physics-shapes.mjs'

const sites = JSON.parse(readFileSync(new URL('../tools/landmarks/attractions.json', import.meta.url)))
const library = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url)))
const entries = new Map(library.map(entry => [entry.id, entry]))

test('attractions use the authored mass and material, including for miniatures', () => {
  for (const [id, { mass, material }] of Object.entries(sites)) {
    const entry = entries.get(id), scale = .017
    assert.equal(entry?.kind, 'landmark', id)
    const parts = collisionShapes(entry, scale)
    assert.ok(parts.length > 1 && parts.length <= 18, id)
    const p = physicsProfile(entry, scale)
    assert.equal(p.mass, mass * scale ** 3, id)
    assert.equal(p.material, material, id)
    assert.equal(p.mode, 'fixed', id)
    assert.equal(p.response, material === 'metal' ? 'dent' : 'fracture', id)
  }
})

// Test recipe coordinates against the scaled compounds, including tilted beams.
function hits(id, x, y, z) {
  const scale = .01
  return collisionShapes(entries.get(id), scale).some(p => {
    const v = new Vector3(x, y, z).multiplyScalar(scale).sub(new Vector3(...p.center))
    if (p.rotation) v.applyQuaternion(new Quaternion(...p.rotation).invert())
    if (p.type === 'box') return p.size.every((d, i) => Math.abs(v.getComponent(i)) <= d / 2 + 1e-8)
    const dy = Math.max(0, Math.abs(v.y) - (p.height ?? 0) / 2)
    if (p.type === 'cylinder' && dy > 1e-8) return false
    return Math.hypot(v.x, dy, v.z) <= p.radius + 1e-8
  })
}

test('gateways have clear bays, intervening piers and overhead contact', () => {
  for (const [id, z, bays, pier, lintel] of [
    ['sungnyemun', 0, [0], 4, 6], ['tiananmen', 0, [-21, -11, 0, 11, 21], 6, 10],
    ['puerta-de-alcala', 0, [-17, -9, 0, 9, 17], 4.6, 12], ['azadi-tower', 10, [0], 21, 31],
    ['blue-mosque', -67, [0], 4, 10], ['sheikh-zayed-mosque', -128, [0], 8, 18],
    ['ulugh-beg-madrasa', -34.5, [0], 4, 11], ['ulugh-beg-madrasa', 34.5, [0], 4, 11],
  ]) {
    for (const x of bays) for (const dx of [-1, 0, 1]) assert.ok(!hits(id, x + dx, 2, z), `${id} at ${x + dx}`)
    assert.ok(hits(id, pier, 2, z) && hits(id, 0, lintel, z), id)
  }
  assert.ok(!hits('azadi-tower', 21, 2, 0))
  assert.ok(!hits('ulugh-beg-madrasa', 0, 2, 0) && hits('ulugh-beg-madrasa', 22, 2, 0))
  assert.ok(!hits('sanchi-stupa', 0, 2, -25) && hits('sanchi-stupa', 2.15, 2, -25))
  assert.ok(!hits('pantheon', 0, 2, -47) && hits('pantheon', 2.14, 2, -47))
})

test('towers, wheel and skybridges keep their original pivots and open spans', () => {
  const twin = 'petronas-twin-towers', sands = 'marina-bay-sands', eye = 'london-eye'
  assert.ok(hits(twin, -47, 2, 0) && !hits(twin, 0, 2, 0) && hits(twin, 0, 170, 0))
  assert.ok(hits(sands, 0, 2, -41) && hits(sands, 0, 2, 17) && !hits(sands, 0, 2, 0))
  assert.ok(!hits(sands, 46, 120, 0) && hits(sands, 46, 199, 0))
  assert.ok(hits(eye, 0, 72, -4) && hits(eye, 59, 72, 0) && !hits(eye, 35, 72, 0))
  assert.ok(hits('burj-al-arab', 0, 223.4, -59) && !hits('burj-al-arab', 0, 223.4, 59))
  assert.ok(hits('tokyo-tower', 38, 2, 38) && !hits('tokyo-tower', 0, 2, 38))
  assert.ok(hits('monument-to-the-revolution', 0, 2, 0) && !hits('monument-to-the-revolution', 5, 2, -14.5))
})
