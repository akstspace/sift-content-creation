import * as THREE from 'three'
import { expect, it } from 'vitest'
import { LampLights } from '../src/world/lamps'
import { env, LAMPS } from '../src/world/materials'

const bulb = (x: number) => ({ x, y: 4, z: 0, color: 0xffddaa, power: 1 })

it('lights authored lamps through the same bounded pool in a studio or street', () => {
  const lights = new LampLights(1), scene = new THREE.Scene(), lamp = new THREE.Group()
  lamp.position.set(1, .3, -1); lamp.rotation.y = Math.PI / 2; lamp.scale.setScalar(.5)
  scene.add(lamp)
  lights.attach(lamp, [{ x:0, y:4, z:-2, color:0xffddaa, power:2 }])
  const step = (night:number, time:number) => lights.update(1/24, time, night, 0, 0, () => [])
  step(1, 0)
  const source = lights.group.children[0] as THREE.PointLight
  expect(source.position.x).toBeCloseTo(0); expect(source.position.y).toBeCloseTo(2.18)
  expect(source.position.z).toBeCloseTo(-1); expect(source.intensity).toBeGreaterThan(0)
  expect(env.uLampN.value).toBe(1)
  expect(source.intensity + env.uLamp.value[0].w).toBeCloseTo(26)
  lamp.position.x += 3; step(1, .04)
  expect(source.position.x).toBeCloseTo(3)
  lamp.position.x += .03; step(1, .08)
  expect(source.position.x).toBeCloseTo(3.03)
  lamp.visible = false; step(1, .09)
  expect(source.intensity).toBe(0); expect(env.uLampN.value).toBe(0)
  step(0, .1); expect(source.intensity).toBe(0)
  lamp.visible = true; lamp.removeFromParent(); step(1, .2)
  expect(source.intensity).toBe(0); expect(env.uLampN.value).toBe(0)
})

it('eases both real and shader lighting through twilight without a warm-up frame', () => {
  const lights = new LampLights(1), source = lights.group.children[0] as THREE.PointLight
  const step = (night: number) => lights.update(0, 0, night, 0, 0, () => [bulb(1), bulb(2)])
  step(.121)
  expect(source.intensity).toBeGreaterThan(0)
  expect(source.intensity).toBeLessThan(.01)
  step(.42)
  expect(source.intensity).toBeCloseTo(26)
  expect(env.uLamp.value[1].w).toBeCloseTo(26)
  step(.72)
  expect(source.intensity).toBeCloseTo(52)
  step(.12)
  expect(source.intensity).toBe(0); expect(env.uLampN.value).toBe(0)
})

it('refreshes mapped light on cuts and seeks, clearing vanished sources immediately', () => {
  const lights = new LampLights(1), source = lights.group.children[0] as THREE.PointLight
  const step = (time: number, x: number, spots: ReturnType<typeof bulb>[]) =>
    lights.update(.04, time, 1, x, 0, () => spots)
  step(1, 0, [bulb(1)])
  step(1.04, 150, [bulb(152)])
  expect(source.position.x).toBe(152); expect(source.intensity).toBeCloseTo(52)
  step(1.2, 150, [{ ...bulb(152), color: 0xff8800, power: 2 }])
  expect(source.color.getHex()).toBe(0xff8800); expect(source.intensity).toBeCloseTo(104)
  step(1.15, 150, [])
  expect(source.intensity).toBe(0); expect(env.uLampN.value).toBe(0)
})

it('reuses a hidden fixture’s slot and conserves mapped power through the distance fade', () => {
  const lights = new LampLights(1), source = lights.group.children[0] as THREE.PointLight
  const scene = new THREE.Scene(), parent = new THREE.Group(), lamp = new THREE.Group()
  scene.add(parent); parent.add(lamp)
  lights.attach(lamp, [bulb(1)])
  const step = (time: number, x: number) => lights.update(.04, time, 1, x, 0, () => [bulb(35)])
  step(0, 0)
  expect(source.position.x).toBe(1); expect(env.uLamp.value[1].w).toBeCloseTo(52)
  parent.visible = false
  step(.04, 0)
  expect(env.uLampN.value).toBe(1); expect(source.position.x).toBe(35)
  expect(source.intensity).toBeCloseTo(26); expect(env.uLamp.value[0].w).toBeCloseTo(26)
  step(.08, -5)
  expect(source.intensity).toBe(0); expect(env.uLamp.value[0].w).toBeCloseTo(52)
})

it('caps the shared pool at four unshadowed lights and fills the remaining shader slots', () => {
  const lights = new LampLights(8), scene = new THREE.Scene(), lamp = new THREE.Group()
  scene.add(lamp); lights.attach(lamp, [bulb(0)])
  const mapped = Array.from({ length: LAMPS + 1 }, (_, i) => bulb(i + 1))
  lights.update(0, 0, 1, 0, 0, () => mapped)
  const sources = lights.group.children as THREE.PointLight[]
  expect(sources).toHaveLength(4)
  expect(sources.every(l => !l.castShadow && l.intensity === 52)).toBe(true)
  expect(env.uLampN.value).toBe(LAMPS)
  for (let i = 0; i < LAMPS; i++) {
    expect(env.uLamp.value[i].x).toBe(i)
    expect(env.uLamp.value[i].w).toBe(i < 4 ? 0 : 52)
  }
})
