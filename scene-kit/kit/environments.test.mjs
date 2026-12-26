import test from 'node:test'
import assert from 'node:assert/strict'
import { Set as Stage } from './director.mjs'
import { effectsFor } from './effects.mjs'
import { materialRepeat, validateFinish } from './paint.mjs'
import { statSync } from 'node:fs'
import materials from './library/materials.json' with { type: 'json' }

test('library materials load at their catalog scale even on stages with only the model index', () => {
  const stage = new Map()
  assert.equal(new Set(materials.map(m => m.id)).size, materials.length)
  for (const { id, size } of materials) {
    assert.equal(materialRepeat(id, stage), size[0])
    for (const map of ['color', 'normal', 'rough']) {
      const file = new URL(`../materials/${id.slice(4)}/${map}.jpg`, import.meta.url)
      assert.ok(statSync(file).size > 0, file.href)
    }
  }
  assert.equal(materialRepeat('tex:flagstone', new Map([['tex:flagstone', { size: [3,3] }]])), 3)
})

test('softbox dimensions and aim follow the local stage axes', t => {
  const light = { position: { set(...xyz) { this.xyz = xyz } }, lookAt(...xyz) { this.target = xyz } }
  let mounted
  globalThis.gt = { areaLight(...args) { light.args = args; return light }, scene: { add(source) { mounted = source } } }
  t.after(() => { delete globalThis.gt })
  const stage = Object.assign(Object.create(Stage.prototype), { T: {}, o: { x: 4, z: 8, h: Math.PI/2 } })
  assert.equal(stage.softbox(2, 1, 2.5, { aim: [3,-2,1.6], width: .85, height: 1.1, colour: 0xffeeee, lumens: 24 }), light)
  assert.equal(mounted, light)
  assert.deepEqual(light.position.xyz, [6, 2.5, 9])
  assert.deepEqual(light.target, [7, 1.6, 6])
  assert.deepEqual(light.args, [0xffeeee,24,.85,1.1])
  for (const options of [{ aim: [2,1,2.5] }, { aim: [1,2] }, { height: 0 }, { width: NaN }, { lumens: -3 }, { colour: -1 }]) {
    assert.throws(() => stage.softbox(2,1,2.5,options), /softbox/)
  }
})

test('surface controls allow neutral layers and reject invalid inputs before loading images', () => {
  validateFinish({ rough: 0, metal: 1, bump: 2, amount: 0 })
  assert.deepEqual(validateFinish({finish:'brass', rough: 0}), {finish:'brass', rough:0, metal:1})
  assert.ok(validateFinish({finish:'paper'}).rough > validateFinish({finish:'satin'}).rough)
  assert.throws(() => validateFinish({finish:'unknown'}), /finish/)
  for (const look of [{ rough: 2 }, { metal: -1 }, { bump: Infinity }, { amount: NaN }, { size: 0 }]) assert.throws(() => validateFinish(look))
})

test('a plain finish can use the existing material without loading projection maps', () => {
  const stage = Object.assign(Object.create(Stage.prototype), {
    T:{}, o:{x:0,z:0,h:0},
    mesh: (_rows, _glow, bevel) => ({ material: { roughness: .6, metalness: 0 }, position: { set() {} }, rotation: {}, bevel }),
  })
  const block = [[1,.02,1,0,0,.01,0xbba56a]]
  const steel = stage.structure(block, {finish:'steel', rough:.22}, {bevel:0})
  assert.deepEqual(steel.material, {roughness:.22,metalness:1})
  assert.equal(steel.bevel,0)
  const paper = stage.structure(block,{finish:'paper'})
  assert.equal(paper.material.roughness,.93)
  assert.equal(paper.bevel,.003)
})

test('the solar hour can be animated, overridden by shot, and reset at midnight', () => {
  const stage = Object.assign(Object.create(Stage.prototype), {film:{hour:9},shot:{hour:18.75}})
  assert.equal(stage.hour,18.75)
  stage.hour = 24; assert.equal(stage.hour,0)
  stage.hour = 5.25; assert.equal(stage.hour,5.25)
  stage.hour = undefined; assert.equal(stage.hour,18.75)
  delete stage.shot; assert.equal(stage.hour,9)
  for (const bad of [NaN,-.01,24.01,null]) assert.throws(()=>{stage.hour=bad},/hour/)
})

test('wave controls are independent of wetness and rain and accept a still surface', () => {
  const film = {waveStrength:.9,waveSpeed:1.6,waveDirection:-120,waterRain:.7}
  assert.deepEqual(effectsFor(film,{waveStrength:0,waveSpeed:0}),{...film,waveStrength:0,waveSpeed:0})
  for (const o of [{waveStrength:-.1},{waveStrength:3.1},{waveSpeed:4},{waveSpeed:NaN},{waveDirection:361}]) {
    assert.throws(()=>effectsFor(o),/wave/)
  }
})

test('grading and atmosphere inherit by field and respect explicit zero', () => {
  const layer = { contrast: 1.15, fogDensity: .01, bloom: .65 }
  assert.deepEqual(effectsFor(layer, { bloom: 0 }, { temperature: -.2 }), { contrast: 1.15, fogDensity: .01, bloom: 0, temperature: -.2 })
  assert.equal(layer.bloom, .65)
  assert.deepEqual(effectsFor({ sunRotation: 90, skyLight: .85 }, { sunRotation: -60 }, { keyLight: 0 }), { sunRotation: -60, skyLight: .85, keyLight: 0 })
  assert.deepEqual(effectsFor({ overcast:.82, waterRain:.3 }, { waterRain:0 }), { overcast:.82, waterRain:0 })
  for (const settings of [{ overcast:-.01 }, { waterRain:1.01 }]) assert.throws(()=>effectsFor(settings),/effect/)
  for (const settings of [false, null, [], { fog: true }, { grain: NaN }, { fogDensity: -.4 }, { aoRadius: 0 }, { shadowSoftness: 4 }, { sunRotation: -181 }, { keyLight: 4.1 }, { skyLight: -.01 }]) {
    assert.throws(() => effectsFor(settings), /effect/)
  }
})

test('planar reflections, emission and moving vehicle probes have bounded inputs', t => {
  const calls = []
  globalThis.gt = { planar: (...args) => { calls.push(args) } }
  t.after(() => { delete globalThis.gt })
  const stage = Object.assign(Object.create(Stage.prototype), { T: {}, o: { x: 5, z: 8, h: 0 } })
  stage.planar(3, -1, .2, 4, 6, { turn: 90, colour: 0x112233, reflectivity: .34, roughness: .12, waterDepth: .8 })
  assert.deepEqual(calls, [[4,.2,5,4,6,Math.PI / 2,0x112233,.34,.12,.8]])
  assert.throws(() => stage.planar(0,0,0,4,2,{ roughness: 1.5 }), /planar/)
  assert.throws(() => stage.planar(0,0,0,4,2,{ waterDepth: -1 }), /planar/)
  const subject = { group: {} }
  stage.reflect(subject, .6, .9)
  assert.equal(stage.probe.subject, subject)
  assert.throws(() => stage.reflect(subject, 2), /strength/)
  stage.reflect(null)
  assert.equal(stage.probe, null)
  const prop = { material: { emissive: { setHex(hex) { this.hex = hex } } } }
  assert.equal(stage.emit(prop, 0x66ccff, 6), prop)
  assert.equal(prop.material.emissiveIntensity, 6)
  assert.equal(prop.material.emissive.hex, 0x66ccff)
  assert.throws(() => stage.emit(prop, 0xffcdaa, -2), /intensity/)
})

test('focus follows optical depth through pans and reciprocal-distance pulls', () => {
  const stage = Object.assign(Object.create(Stage.prototype), { o: { x: 21, z: -13, h: 1.2 }, cam: {} })
  const eye = { d: 0, s: 0, y: 1 }, close = { d: 2, s: 3, y: 1 }, far = { d: 6, s: -1, y: 3 }
  stage.shoot(eye, { d: 1, s: 0, y: 1 }, 35, .1)
  assert.ok(Math.abs(stage.focusAt(close) - 2) < 1e-10)
  assert.ok(Math.abs(stage.focusAt(close, far, .5) - 3) < 1e-10)
  const world = { ...stage.at(far.d,far.s), y: far.y }
  assert.ok(Math.abs(stage.focusAt(eye, world, 1) - 6) < 1e-10)
  stage.shoot(eye, { d: 0, s: 1, y: 2 })
  assert.ok(Math.abs(stage.focusAt(close) - 3/Math.sqrt(2)) < 1e-10)
  assert.throws(() => stage.focusAt(eye), /in front/)
  assert.throws(() => stage.focusAt({ d: 1, s: 1 }), /height/)
  for (const pull of [-1, NaN, 1.1]) assert.throws(() => stage.focusAt(close,far,pull), /pull/)
  stage.shoot(eye, eye)
  assert.throws(() => stage.focusAt(close), /Aim/)
})

test('structures follow the same local axes as actors and batch a shared material', () => {
  let boxes, painted
  const stage = Object.assign(Object.create(Stage.prototype), {
    o: { x: 10, z: 30, h: Math.PI / 2 },
    mesh(rows) {
      boxes = rows
      return { position: { set(...xyz) { this.xyz = xyz } }, rotation: {} }
    },
    paint(thing, look) { painted = { thing, look } },
  })
  const look = { material: 'tex:marble', size: 2 }
  const slab = stage.structure([[5,.12,6,0,0,-.06],[1,2,.15,2,-1,1]], look, { d: 2, s: 3, y: .5, turn: 90 })
  assert.deepEqual(boxes[1], [1,2,.15,-1,1,-2,0xffffff])
  assert.deepEqual(slab.position.xyz, [12,.5,33])
  assert.equal(slab.rotation.y, -Math.PI)
  assert.equal(painted.thing.group, slab)
  assert.equal(painted.look, look)
  assert.throws(() => stage.structure([[0,1,1,1,1,1]]), /metres/)
  assert.throws(() => stage.structure([[1,1,1,1,1,1]], { size: 0 }), /positive/)
  assert.throws(() => stage.structure([[1,1,1,1,1,1]], {}, { bevel: -.003 }), /bevel/)
  assert.throws(() => stage.light(1,0,2,{lumens:-1}), /power/)
})
