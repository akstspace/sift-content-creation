import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { physicsProfile } from './physics-profiles.mjs'

const catalog = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url)))
const entries = new Map(catalog.map(e => [e.id, e]))
const profile = (id, scale) => physicsProfile(entries.get(id), scale)
const materials = ['wood', 'metal', 'glass', 'plastic', 'stone', 'rubber', 'cloth', 'ceramic', 'organic']

function valid(p, id) {
  assert.deepEqual(Object.keys(p).sort(), ['friction', 'mass', 'material', 'mode', 'response', 'restitution', 'threshold'], id)
  assert.ok(Number.isFinite(p.mass) && p.mass >= 1e-6 && p.mass <= 1e15, `${id}: kg`)
  assert.ok(Number.isFinite(p.threshold) && p.threshold > 0 && p.threshold <= 1e18, `${id}: J`)
  for (const key of ['friction', 'restitution']) {
    assert.ok(Number.isFinite(p[key]) && p[key] >= 0 && p[key] <= 1, `${id}: ${key}`)
  }
  assert.ok(materials.includes(p.material), `${id}: material`)
  assert.ok(['dynamic', 'fixed', 'kinematic'].includes(p.mode), `${id}: mode`)
  assert.ok(['topple', 'fracture', 'dent', 'none'].includes(p.response), `${id}: response`)
}

test('all catalog IDs have authored profiles independent of custom volume estimates', () => {
  assert.equal(entries.size, 386)
  assert.equal(entries.size, catalog.length)
  for (const entry of catalog) {
    const { id } = entry, p = physicsProfile(entry)
    valid(p, id)
    assert.notDeepEqual(p, physicsProfile({ ...entry, id: './custom.glb' }), `${id} used a fallback`)
    assert.deepEqual(p, physicsProfile({ id }), `${id}: nominal mass should be available by ID`)
    if (entry.kind !== 'animal') assert.notEqual(p.response, 'none', id)
  }
})

test('scale changes mass and incident energy while preserving surface, mode and response', () => {
  for (const { id } of catalog) {
    const p = profile(id)
    const power = p.response === 'none' ? 0 : p.response === 'fracture' ? 2 :
      p.mode === 'dynamic' && p.response === 'topple' ? 4 : 3
    for (const s of [.5, 2]) {
      assert.deepEqual(profile(id, s), { ...p, mass: p.mass * s ** 3, threshold: p.threshold * s ** power }, id)
    }
  }
  // A miniature is much lighter even when the real structure weighs thousands of tonnes.
  const tower = profile('eiffel-tower', .0009)
  assert.ok(tower.mass > .005 && tower.mass < .01)
  assert.equal(tower.mode, 'fixed')
})

test('people and animals always follow animation without damage, including custom names shared with props', () => {
  const custom = ['person', 'people', 'actor', 'human', 'character', 'animal'].flatMap(kind =>
    ['new', 'crates', 'tree:banana', 'dog'].map(id => ({ id, kind, size: [.46, 1.73, .34] })))
  for (const entry of [...catalog.filter(e => e.kind === 'animal'), ...custom]) {
    const p = physicsProfile(entry)
    assert.deepEqual([p.mode, p.response, p.material], ['kinematic', 'none', 'organic'], entry.id)
    assert.ok(p.restitution < .1, entry.id)
  }
  assert.ok(profile('sparrow').mass < .04)
  assert.ok(profile('dog-pug').mass < profile('dog-husky').mass)
  assert.ok(profile('bull').mass > 800)
  const adult = physicsProfile({ id: 'crates', kind: 'person', size: [.46, 1.73, .34] })
  assert.ok(adult.mass > 60 && adult.mass < 85)
})

test('vehicles and boats dent while driven, including the covered car', () => {
  const fleet = catalog.filter(e => e.kind === 'vehicle' || e.kind === 'boat' || e.id === 'car-covered')
  assert.equal(fleet.length, 68)
  for (const { id } of fleet) {
    const p = profile(id)
    assert.deepEqual([p.mode, p.response], ['kinematic', 'dent'], id)
  }
  assert.equal(profile('boat-gondola').material, 'wood')
  assert.equal(profile('boat-barge').material, 'metal')
  assert.equal(profile('boat-dinghy').material, 'plastic')
  for (const ids of [['bike-road', 'bike-cargo', 'motorbike', 'sedan', 'bus-gb'], ['boat-row', 'boat-gondola', 'boat-barge']]) {
    for (let i = 1; i < ids.length; ++i) {
      for (const key of ['mass', 'threshold']) assert.ok(profile(ids[i - 1])[key] < profile(ids[i])[key], ids[i])
    }
  }
})

test('landmarks, rooted plants and installed fixtures stay anchored; loose objects can move', () => {
  const loose = new Set([
    'bench-iron', 'bin-round', 'bin-wheelie', 'bin-mesh', 'bin-litter', 'cafe-set', 'cafe-parasol',
    'table-stools', 'tea-stools', 'chair-plastic', 'chair-bolero', 'planter', 'pots-olive', 'pots-water',
    'crates', 'fruit-stall', 'news-boxes', 'tray-lottery', 'street-food', 'stall-tacos', 'stall-coco',
    'stall-chai', 'cart-simit', 'cart-thela', 'barrier-police', 'cones-bar', 'steam-stack', 'flags-nobori',
    'container-glass', 'bin-grit', 'cat-house', 'bags-kerb', 'bags-dumped', 'heap-corner', 'litter-loose',
    'armchair', 'table-garden', 'garbage-bag', 'bench-painted', 'chair-monobloc', 'crate-chest',
    'barrier-concrete', 'wine-bottles', 'trash-can-metal',
  ])
  for (const { kind, id } of catalog) {
    if (['animal', 'boat', 'vehicle'].includes(kind) || id === 'car-covered') continue
    const movable = loose.has(id) || id.startsWith('pot-')
    assert.equal(profile(id).mode, movable ? 'dynamic' : 'fixed', id)
  }
  assert.equal(profile('lamp-classic').response, 'topple')
  assert.equal(profile('tree:oak').response, 'topple')
  assert.equal(profile('eiffel-tower').material, 'metal')
  assert.equal(profile('great-pyramid').material, 'stone')
  assert.ok(profile('great-pyramid').mass > 5e9)
})

test('breakage and deformation distinguish materials, assemblies and loose contents', () => {
  for (const [id, material, response] of [
    ['wine-bottles', 'glass', 'fracture'], ['stop-shelter', 'glass', 'fracture'],
    ['container-glass', 'plastic', 'dent'], ['pot-flowers', 'ceramic', 'fracture'],
    ['pot-topiary', 'metal', 'dent'], ['crate-chest', 'wood', 'fracture'],
    ['trash-can-metal', 'metal', 'dent'], ['cones-bar', 'rubber', 'topple'],
  ]) {
    const p = profile(id)
    assert.deepEqual([p.material, p.response], [material, response], id)
  }
  assert.equal(profile('chair-plastic').mass, 5 * profile('chair-monobloc').mass)
  assert.ok(profile('garbage-bag').restitution < profile('cones-bar').restitution)
  const dropHeight = id => profile(id).threshold / (9.81 * profile(id).mass)
  assert.ok(dropHeight('wine-bottles') < .2)
  assert.ok(dropHeight('pot-plant') < dropHeight('crate-chest'))
  assert.ok(dropHeight('crate-chest') < dropHeight('barrier-concrete'))
})

test('custom entries have bounded fallback profiles, including unusual IDs, size and scale', () => {
  const prop = { id: './toy.glb', kind: 'custom', size: [.2, .5, .3] }
  const p = physicsProfile(prop)
  assert.deepEqual([p.mode, p.response], ['dynamic', 'none'])
  assert.equal(physicsProfile({ ...prop, size: [.4, .5, .3] }).mass, 2 * p.mass)
  assert.equal(physicsProfile(prop, 2).mass, 8 * p.mass)
  for (const id of ['__proto__', 'constructor', 'toString', undefined]) {
    assert.deepEqual(physicsProfile({ ...prop, id }), p)
  }
  for (const kind of ['animal', 'vehicle', 'boat', 'tree', 'plant', 'landmark', 'structure', 'custom']) {
    for (const scale of [undefined, 0, -1, Infinity, NaN, 1e-50, 1e100]) {
      valid(physicsProfile({ kind, size: [NaN, -2, Infinity] }, scale), kind)
    }
  }
  valid(physicsProfile(), 'missing entry')
  valid(physicsProfile(null), 'null entry')
})

test('edits to an instance cannot change catalog data, later instances or shared surfaces', () => {
  const entry = Object.freeze({ ...entries.get('lamp-wall') })
  const original = physicsProfile(entry), other = profile('wine-bottles')
  const p = physicsProfile(entry)
  Object.assign(p, { friction: 0, mode: 'dynamic', mass: 100 })
  assert.deepEqual(physicsProfile({ ...entry, base: -5 }), original)
  assert.deepEqual(profile('wine-bottles'), other)
})
