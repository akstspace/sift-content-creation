import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { env } from '../src/world/materials'
import { poolDistanceSq } from '../src/world/shapes'
import { LEVEL, Mirror, lap, quay, water, settle, setWaterPlace, waterLook, stir } from '../src/world/water'
import { swellUniforms } from '../src/world/swell'

vi.mock('../src/textures/load', async importOriginal => ({
  ...await importOriginal<typeof import('../src/textures/load')>(), texture: () => new THREE.Texture(),
}))

it('reuses held wave maps and redraws after a phase change or context restoration', () => {
  const domElement = new EventTarget(), render=vi.fn()
  const gl = {domElement,render,getRenderTarget:()=>null,setRenderTarget:vi.fn()} as unknown as THREE.WebGLRenderer
  const phase=swellUniforms.uWaveTime, was=phase.value
  try {
    stir(gl); stir(gl)
    expect(render).toHaveBeenCalledTimes(1)
    phase.value+=.01; stir(gl)
    domElement.dispatchEvent(new Event('webglcontextrestored')); stir(gl)
    expect(render).toHaveBeenCalledTimes(3)
  } finally { phase.value=was }
})

it('finds water inside wide pools and beside long banks, including the closing edge', () => {
  const pool = new Float32Array([0,0,500,0,500,0,500,800,0,800])
  expect(poolDistanceSq(pool,210,310)).toBe(0)
  expect(poolDistanceSq(pool,502,310)).toBe(4)
  expect(poolDistanceSq(pool,-3,310)).toBe(9)
  expect(poolDistanceSq(pool,-3,-4)).toBe(25)
})

it('selects the local water at a cut and converges independently of the frame interval', () => {
  setWaterPlace('IT',45.4); settle('canal',1)
  const venice = waterLook.murk.clone()
  const crossing = (fps:number) => {
    setWaterPlace('nl',52.4); settle('canal',1)
    expect(waterLook.murk.equals(venice)).toBe(false)
    for(let i=0;i<fps;i++) settle('river',1-Math.exp(-.8/fps))
    return [...waterLook.murk.toArray(),...waterLook.flow.toArray(),waterLook.rough.value]
  }
  const a = crossing(24), b = crossing(60)
  a.forEach((v,i)=>expect(b[i]).toBeCloseTo(v,9))
})

it('refreshes water on the first frame of a cut even when the previous view drew no water', () => {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 16 / 9, .1, 250)
  const mirror = new Mirror(320, 180, 0), captures: number[] = []
  const gl = {
    getRenderTarget: () => null, shadowMap: {}, xr: {}, autoClear: true,
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget() {}, clear() {}, state: { buffers: { depth: { setMask() {} } } },
    render(_: THREE.Scene, cam: THREE.Camera) {
      expect(water.visible || lap.visible).toBe(false)
      expect(cam.position.y).toBeCloseTo(2 * LEVEL - camera.position.y)
      captures.push(cam.position.x)
    },
  } as unknown as THREE.WebGLRenderer
  try {
    for (const x of [3, 21, 3]) {
      camera.position.set(x, 2, 12); camera.lookAt(x, LEVEL, 0)
      mirror.update(gl, scene, camera, [])
      expect(water.uniforms.uHasMirror.value).toBe(1)
      expect(water.uniforms.uMirrorZ.value).toBeInstanceOf(THREE.DepthTexture)
      const uv = new THREE.Vector3(x, LEVEL, 0).applyMatrix4(water.uniforms.uMirrorM.value)
      expect(uv.x).toBeCloseTo(.5); expect(uv.y).toBeCloseTo(.5)
    }
    expect(captures).toEqual([3, 21, 3])
  } finally { mirror.dispose() }
  expect(water.uniforms.uHasMirror.value).toBe(0)
  expect(water.uniforms.uMirrorZ.value).toBeNull()
})

it('shares the surface clock, current and waves with the wall and shoreline and exposes weather to the quay', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof quay.onBeforeCompile>[0]
  quay.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  expect(shader.uniforms.uWetness).toBe(env.uWetness)
  for (const key of ['uTime', 'uFlow', 'uWaveA', 'uWaveB', 'uRough']) {
    expect(shader.uniforms[key]).toBe(water.uniforms[key])
    expect(lap.uniforms[key]).toBe(water.uniforms[key])
  }
})
