import * as THREE from 'three'
import { afterEach, expect, it, vi } from 'vitest'
import { advanceWaves, configureWaves, swellGrid, swellHeight, swellUniforms } from '../src/world/swell'
import { PlanarSurface } from '../src/effects/planar'
import { lap, quay, water } from '../src/world/water'
import { hullCoat } from '../src/meshes/boats/skin'

vi.mock('../src/textures/load', async importOriginal => ({
  ...await importOriginal<typeof import('../src/textures/load')>(), texture: () => new THREE.Texture(),
}))
afterEach(() => { configureWaves({}); advanceWaves(-10, .25) })

it('preserves wave phase across pauses, changes in playback speed and repeated draws', () => {
  configureWaves({waveSpeed:1})
  advanceWaves(1,.8)
  const sample = () => swellHeight(3.2,-2.1)
  const start = sample()
  configureWaves({waveSpeed:0})
  for(let i=0;i<24;i++) advanceWaves(1+(i+1)/24,.8)
  expect(sample()).toBe(start)
  configureWaves({waveSpeed:2})
  advanceWaves(2.25,.8)
  const moved = sample()
  expect(moved).not.toBeCloseTo(start,4)
  advanceWaves(2.25,.8); expect(sample()).toBe(moved)
  configureWaves({}); advanceWaves(1.5,.8)
  expect(sample()).toBeCloseTo(moved,10)
})

it('turns the same swell from north to east and leaves calm water flat', () => {
  configureWaves({waveDirection:0}); advanceWaves(3,1)
  const north = swellHeight(3,-9)
  configureWaves({waveDirection:90,waveStrength:2}); advanceWaves(3,1)
  expect(swellHeight(9,3)).toBeCloseTo(2*north,9)
  configureWaves({waveStrength:0}); advanceWaves(4,1)
  expect(swellHeight(3,-9)).toBe(0)
})

it('shares the same displacement and time for banks, moorings, pools and open water', () => {
  const scene = new THREE.Scene()
  const pool = new PlanarSurface(scene,0,0,0,20,20,0,0x354654,.7,.14,1)
  const dry = new PlanarSurface(scene,0,0,0,20,20,0,0x354654,.7,.14)
  const [a,b] = scene.children as THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>[]
  expect(a.geometry.attributes.position.count).toBeGreaterThan(1000)
  expect(b.geometry.attributes.position.count).toBe(4)
  for (const m of [water, lap, a.material]) {
    expect(m.uniforms.uSwell).toBe(swellUniforms.uSwell)
    expect(m.vertexShader).toContain('swellAt(')
    expect(m.fragmentShader).toContain('swellAt(')
  }
  for (const material of [quay,hullCoat]) {
    const s = {...THREE.ShaderLib.physical, uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(s,{} as THREE.WebGLRenderer)
    expect(s.uniforms.uSwell).toBe(swellUniforms.uSwell)
    expect(material===quay?s.fragmentShader:s.vertexShader).toContain('swellAt(')
  }
  pool.dispose(); dry.dispose()
})

it('keeps one continuous, bounded grid aligned to quarter metres in the foreground', () => {
  const g = swellGrid(), p = g.attributes.position
  expect(p.count).toBeLessThan(65536)
  expect(Math.max(...Array.from({length:p.count},(_,i)=>p.getX(i)))).toBeGreaterThan(1800)
  const n = Math.sqrt(p.count), centre = (p.count-1)/2
  expect(p.getX(centre)).toBe(0)
  expect(p.getX(centre+1)).toBe(.25)
  expect(p.getZ(centre+n)).toBe(.25)
  expect(g.index!.count).toBe(6*(n-1)**2)
  g.dispose()
})
