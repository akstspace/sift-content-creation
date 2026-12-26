import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { DEG } from '../src/geo'
import { env } from '../src/world/materials'
import { Sky, sunDirection } from '../src/world/sky'

vi.mock('../src/textures/load', async importOriginal => ({
  ...await importOriginal<typeof import('../src/textures/load')>(), texture: () => new THREE.Texture(),
}))

function solarAxis(sky: Sky): THREE.Vector3 {
  return (sky.dome.material as THREE.ShaderMaterial).uniforms.uSunDir.value
}

it.each([0, 52.37, -33.87])('keeps the dome and key continuous through −3° at latitude %s', lat => {
  const sky = new Sky(new THREE.Scene(), 256)
  const p = Math.abs(lat) * DEG, dec = 10 * DEG
  const offset = Math.acos((Math.sin(-3 * DEG) - Math.sin(p) * Math.sin(dec)) / (Math.cos(p) * Math.cos(dec))) / (15 * DEG)
  for (const hour of [12 - offset, 12 + offset]) {
    sky.set(lat, hour - .001)
    const key = sky.sun.position.clone(), solar = solarAxis(sky).clone(), power = sky.sun.intensity
    sky.set(lat, hour + .001)
    expect(solarAxis(sky).distanceTo(solar)).toBeLessThan(.001)
    expect(solarAxis(sky).distanceTo(sunDirection(lat, hour + .001))).toBeLessThan(1e-8)
    expect(sky.sun.position.distanceTo(key)).toBeLessThan(.01)
    expect(sky.sun.position.y).toBeGreaterThan(0)
    expect(sky.sun.position).toEqual(env.uSunDir.value)
    expect(sky.sun.intensity).toBeCloseTo(power, 2)
  }
})

it('retains a blue sky above the afterglow, then lets practical lights dominate at night', () => {
  const sky = new Sky(new THREE.Scene(), 256)
  sky.set(52.37, 19.18)
  expect(env.uZenith.value.b).toBeGreaterThan(3 * env.uZenith.value.g)
  expect(env.uHorizon.value.r).toBeGreaterThan(env.uHorizon.value.g)
  expect(sky.sun.color.b).toBeGreaterThan(sky.sun.color.r)
  expect(sky.sun.intensity).toBeLessThan(.2)

  sky.direct({ overcast: .34, skyLight: 1.15 })
  sky.set(12.97, 18.48)
  const blue = env.uZenith.value.clone(), horizon = sky.fog.color.clone()
  expect(blue.b).toBeGreaterThan(2 * blue.g)
  expect(env.uSunCol.value.b).toBeLessThan(.03)
  expect(sky.night).toBeGreaterThan(.8)
  sky.set(12.97, 0)
  expect(sky.night).toBe(1)
  expect(sky.sun.intensity).toBeLessThan(.05)
  expect(env.uZenith.value.b).toBeLessThan(blue.b / 10)
  expect(sky.fog.color.b).toBeLessThan(horizon.b / 10)
  sky.set(12.97, 24 - 18.48)
  expect(solarAxis(sky).x).toBeGreaterThan(0)
  expect(env.uZenith.value.b).toBeCloseTo(blue.b, 8)
  expect(sky.fog.color.r).toBeCloseTo(horizon.r, 8)
})

it('preserves the late-afternoon rig and keeps outdoor cloud cover out of the studio', () => {
  const scene = new THREE.Scene(), sky = new Sky(scene, 256)
  sky.set(12.97, 16.58)
  sky.direct({ sunRotation: 53, keyLight: 1.35, skyLight: .84 })
  const axis = sunDirection(12.97, 16.58).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -53 * DEG)
  expect(solarAxis(sky).distanceTo(axis)).toBeLessThan(1e-8)
  expect(sky.sun.position.distanceTo(axis)).toBeLessThan(1e-8)
  expect(sky.sun.intensity).toBeCloseTo(7.58, 1)
  expect(scene.environmentIntensity).toBeCloseTo(.714, 3)
  expect(sky.night).toBe(0)
  sky.direct({ overcast: 1 })
  expect(sky.sun.intensity).toBe(0)
  expect(env.uZenith.value.g).toBeCloseTo(2.45 * env.uHorizon.value.g)
  sky.set(12.97, 16.58, true)
  expect(env.uHorizon.value.toArray()).toEqual([.135, .14, .15])
  expect(scene.environmentIntensity).toBeCloseTo(.92)
  expect(sky.sun.intensity).toBeGreaterThan(2)
})
