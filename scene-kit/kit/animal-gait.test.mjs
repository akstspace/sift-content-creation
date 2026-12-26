import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AnimationClip, VectorKeyframeTrack, PropertyBinding, AnimationMixer, Group } from 'three'
import { aimAnimal, Set as FilmSet } from './director.mjs'

test('a moving animal tracks low and high targets independently of the feet', () => {
  const stage = Object.assign(Object.create(FilmSet.prototype), { o: { x: 7, z: 12, h: Math.PI / 2 } })
  const pet = { beast: {}, x: 7, z: 12, size: [.13, .36, .7], heading: Math.PI / 2 }
  const act = { y: 0, sit: 1, head: 0, neck: 0, side: 0, stride: .42 }
  stage.watch(pet, { d: .5, s: .1, y: 0 })
  aimAnimal(pet, act)
  assert.ok(act.head > .3 && act.neck > 0 && act.side > 0)
  assert.equal(act.stride, .42)
  stage.watch(pet, { x: 8, y: 3, z: 12 })
  aimAnimal(pet, act)
  assert.ok(act.head < 0 && act.neck < 0 && Math.abs(act.side) < 1e-6)
  assert.equal(pet.heading, Math.PI / 2)
  stage.watch(pet, null)
  assert.equal(pet.attention, undefined)
  assert.throws(() => stage.watch(pet, { d: 1, s: 0 }), /height/)
  assert.throws(() => stage.watch({}, { d: 1, s: 0, y: 1 }), /procedural/)
})

// Exercise the page-private class without loading browser-only dependencies.
const source = readFileSync(new URL('./director.mjs', import.meta.url), 'utf8')
const Model = Function('Thing', `return ${source.slice(source.indexOf('class Model extends'), source.indexOf('const DOES ='))}`)(class {})
const catalog = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url)))
for (const { id, file, moves } of catalog.filter(q => q.kind === 'animal' && q.file)) test(id, () => {
  const data = readFileSync(new URL(`../models/${file}`, import.meta.url)), end = 20 + data.readUInt32LE(12)
  const doc = JSON.parse(data.subarray(20, end))
  if (!moves) return assert.equal(doc.animations?.length ?? 0, 0)
  const values = i => {
    const a = doc.accessors[i], v = doc.bufferViews[a.bufferView]
    return new Float32Array(data.buffer, data.byteOffset + end + 8 + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * (a.type === 'VEC3' ? 3 : 1))
  }
  const model = Object.create(Model.prototype), root = new Group()
  model.clips = doc.animations.filter(a => ['Walk', 'Gallop', 'Idle'].includes(a.name)).map(a => new AnimationClip(a.name, -1, a.channels.flatMap(({ target, sampler }) => {
    const name = PropertyBinding.sanitizeNodeName(doc.nodes[target.node].name)
    if (!name.startsWith('IK') || target.path !== 'translation') return []
    if (!root.getObjectByName(name)) root.add(Object.assign(new Group(), { name }))
    const s = a.samplers[sampler]
    return [new VectorKeyframeTrack(`${name}.position`, values(s.input), values(s.output))]
  })))
  model.mixer = new AnimationMixer(root)
  model.prepareGaits(1)
  const [, walk, gallop] = model.gaits
  assert.ok(walk.pace > 0 && gallop.pace > walk.pace)
  model.scale = 2; model.v = walk.pace; model.animalStep(1 / 30)
  assert.equal(walk.action.getEffectiveTimeScale(), 0.5)
  model.animalStep(1 / 30,-1)
  assert.equal(walk.action.getEffectiveTimeScale(), -0.5)
  model.v *= 5; model.animalStep(1 / 30)
  assert.equal(model.now.name, 'Gallop')
  assert.ok(walk.weight > 0 && gallop.weight > 0)
  model.play('Walk')
  assert.equal(walk.action.getEffectiveTimeScale(), 1)
  assert.equal(walk.action.getEffectiveWeight(), 1)
})
