import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshStandardMaterial } from 'three'
import { prepareStreet, clearOpening } from './continuity.mjs'
import { Set as FilmSet } from './director.mjs'

function street() {
  const person = () => ({ on: true, x: 0, z: 5 })
  const walkers = {
    people: [person()], riders: [person()], free(p) { p.on = false },
    clear() { for (const p of [...this.people, ...this.riders]) this.free(p) }
  }
  return {
    crowd: { density: 1, walkers },
    fauna: { amount: 1, all: [person()], clear() { for (const b of this.all) b.on = false },
      get density() { return this.amount }, set density(v) { this.amount = v; if (!v) this.clear() } },
    traffic: { group: { visible: true }, cars: Array.from({ length: 10 }, person) }
  }
}

test('a clipboard uses the reading grip and suppresses the built-in handset', () => {
  const set = Object.assign(Object.create(FilmSet.prototype), { props: [], mesh: () => ({}) })
  const a = { act: {} }, board = set.clipboard(a)
  assert.equal(set.props[0].mesh, board)
  assert.equal(a.act.phone, 1)
  assert.equal(a.act.holdingProp, true)
})

test('studio waits for surface textures once when adding library props', async t => {
  let requests = 0, loaded = false
  globalThis.gt = {
    scene: { add() {} }, traffic: {},
    prepareProps() { requests++; return Promise.resolve().then(() => { loaded = true }) },
    world: { copies: { catalog: { models: () => [{ material:new MeshStandardMaterial(), lods: [{ geo: { attributes: {} } }] }], shapes: () => 1 } } },
  }
  t.after(() => { delete globalThis.gt })
  const set = Object.assign(Object.create(FilmSet.prototype), {
    film: { studio: true }, library: new Map([['bench', { kind: 'street', id: 'bench' }]]),
    waiting: [], things: [], o: { x: 0, z: 0, h: 0 },
    T: { Group: class { children = []; add(q) { this.children.push(q) } }, Inst: class { instanceMatrix = { array: new Float32Array(16) } }, InstAttr: class {}, Color: class {} },
  })
  set.put('bench'); set.put('bench', 4)
  assert.equal(requests, 1)
  assert.equal(loaded, false)
  assert.equal(set.waiting.length, 1)
  await set.ready()
  assert.equal(loaded, true)
})

test('zero settings and studio retire existing street life before setup', () => {
  for (const film of [{ traffic: 0, crowd: 0, animals: 0 }, { studio: true, traffic: 1, crowd: 1, animals: 1 }]) {
    const gt = street(), { crowd, traffic, fauna } = gt
    prepareStreet(gt, film)
    assert.deepEqual([crowd.density, traffic.count, fauna.density], [0, 0, 0])
    assert.equal(traffic.group.visible, false)
    for (const p of [...crowd.walkers.people, ...crowd.walkers.riders, ...traffic.cars, ...fauna.all]) assert.equal(p.on, false)
  }
})

test('defaults and reduced densities apply to a warm stage', () => {
  const gt = street(), { crowd, traffic, fauna } = gt
  prepareStreet(gt, {})
  assert.deepEqual([crowd.density, traffic.count, fauna.density], [0.4, 12, 1])
  assert.equal(traffic.cars.filter(c => c.on).length, 10)
  prepareStreet(gt, { traffic: 0.25, crowd: 0.2, animals: 0.3 })
  assert.equal(traffic.cars.filter(c => c.on).length, 3)
  assert.equal(traffic.group.visible, true)
  assert.equal(fauna.all[0].on, false)
  assert.equal(crowd.walkers.people[0].on, false)
})

test('sightline clearing is optional and ends before the first live frame', () => {
  const { walkers } = street().crowd
  const set = { film: {}, cam: { x: 0, z: 0, tx: 0, tz: 10 }, actors: new Map() }
  for (const [live, clearCrowd, expected] of [[true, undefined, true], [false, false, true], [false, undefined, false]]) {
    set.live = live; set.film.clearCrowd = clearCrowd
    clearOpening(set, walkers, 3.2)
    assert.equal(walkers.people[0].on, expected)
    assert.equal(walkers.riders[0].on, expected)
  }
})

test('director uses timed speech without gestures and respects explicit zero', (t) => {
  globalThis.gt = { crowd: { self() {} } }
  t.after(() => { delete globalThis.gt })
  const a = { name: 'A', show: true, x: 0, z: 0, heading: 0, face: null, dressed: 'ready', act: {}, p: { act: {} } }
  const set = { actors: [a], level: () => 0, fps: 24, cues: [{ by: 'A', at: 0, long: 1, mouth: [0.8], lipRound: [-.31] }] }
  const step = () => { FilmSet.prototype.act_.call(set, 1 / 24); return a.p.act.mouth }
  assert.equal(step(), 0)
  set.speechTime = 0
  assert.equal(step(), 0.8)
  assert.equal(a.p.act.lipRound, -.31)
  a.act.lipRound = 0
  assert.equal(step(), .8)
  assert.equal(a.p.act.lipRound, 0)
  delete a.act.lipRound
  a.act.mouth = 0
  assert.equal(step(), 0)
  assert.equal(a.p.act.lipRound, 0)
  delete a.act.mouth; a.act.talk = 1; set.speechTime = 1
  assert.equal(step(), 0)
})

test('releasing expression and gesture tracks restores the automatic controls', t => {
  globalThis.gt = { crowd: { self() {} } }
  t.after(() => { delete globalThis.gt })
  const a = { name: 'A', show: true, x: 0, z: 0, heading: 0, face: null, dressed: 'ready', act: {}, p: { act: {} } }
  const set = { actors: [a], level: () => 0, fps: 24 }
  const step = () => FilmSet.prototype.act_.call(set, 1 / 24)
  const pose = { offer: .65, offerLeft: .25, shrug: .1, tilt: -.04, turn: .18, smile: .4, blink: 0, eyeX: .25, eyeY: -.2, converge: .63, lipRound: .45 }
  Object.assign(a.act, pose); step()
  for (const [k,v] of Object.entries(pose)) assert.equal(a.p.act[k], v)
  a.act = {}; step()
  for (const k of Object.keys(pose)) assert.equal(a.p.act[k], ['blink','eyeX','eyeY','converge'].includes(k) ? undefined : 0)
})
