import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Leafage } from '../src/meshes/trees/leafage'
import { foliage, foliageDepth } from '../src/meshes/trees/material'
import { barkDetail, type Cell } from '../src/meshes/trees/pictures'
import { SPECS } from '../src/meshes/trees/species'
import { wood } from '../src/meshes/trees/wood'
import { env } from '../src/world/materials'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const up = v(0, 1, 0), side = v(1, 0, 0), front = v(0, 0, 1), color = new THREE.Color(0x587540)
const cell: Cell = { x0: 0, x1: 1, y0: 0, y1: 1, base: .5, layer: 1, mean: color, w: 1, h: 1 }

function shader(m: typeof foliage | typeof foliageDepth) {
  const s = { ...(m === foliage ? THREE.ShaderLib.standard : THREE.ShaderLib.depth), uniforms: {} } as Parameters<typeof m.onBeforeCompile>[0]
  m.onBeforeCompile(s, {} as THREE.WebGLRenderer)
  return s
}

describe('close vegetation', () => {
  it('bends a leaf along the rib from a point on the same triangle as the parent spray', () => {
    const g = new Leafage()
    const base = g.card({ cell, at: v(0, 1, 0), up, side, n: front, size: 1, color, ao: 1, phase: .4, branch: .02, flutter: .01 }, .12)
    const stem = g.onSpray(base, .75, .25)
    g.leaf(cell, stem, up, side, .1, front, color, 1, .2, .3, .4, .02, .01, .0025)
    const mesh = g.done(), position = mesh.getAttribute('position'), sway = mesh.getAttribute('sway')
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(position, i)
    expect(stem.distanceTo(at(0).multiplyScalar(.25).addScaledVector(at(1), .25).addScaledVector(at(3), .5))).toBeLessThan(1e-6)
    expect(at(7).distanceTo(stem)).toBeLessThan(1e-6)
    expect(at(10).z).toBeGreaterThan((at(7).z + at(13).z) / 2)
    expect(sway.getW(7)).toBeCloseTo(.0025, 4)
    expect(sway.getW(13)).toBeGreaterThan(sway.getW(7))
    expect(mesh.index!.count / 3).toBe(12)
  })

  it('anchors ceramic and soil even when the plant has wind weights', () => {
    const g = new Leafage((y) => y * .1)
    g.tube([v(0, 0, 0), v(0, .4, 0)], [.2, .22], 8, 'plaster-worn', color, { rigid: true })
    g.slab(.2, .4, .3, 0, 0, 0, 'earth', color)
    expect(g.done().getAttribute('sway').array.every((x) => x === 0)).toBe(true)
  })

  it('takes a narrow trunk without a root flare all the way into the ground', () => {
    const g = new Leafage()
    wood(g, [{ pts: [v(0, 0, 0), v(0, .5, 0), v(0, 2, 0)], r: [.06, .05, .025], phase: 0, sway: [0, 0, .01], trunk: true }],
      { ...SPECS.oleander, bark: 'bark' }, 0, 42)
    const mesh = g.done()
    expect(mesh.boundingBox!.min.y).toBeLessThan(0)
    expect(mesh.getAttribute('position').array.every(Number.isFinite)).toBe(true)
  })

  it('generates repeatable relief with distinct fissures and sparse lichen', () => {
    const a = barkDetail(), b = barkDetail()
    const data = a.image.data as Uint8Array
    expect(data.every((x, i) => x === b.image.data![i])).toBe(true)
    expect(a.wrapS).toBe(THREE.RepeatWrapping)
    expect(a.wrapT).toBe(THREE.RepeatWrapping)
    let lichen = 0, deep = 0, seams = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 2] > 127) lichen++
      if (data[i + 3] < 192) deep++
      if (data[i + 3] < 128) seams++
    }
    expect(lichen).toBeGreaterThan(100)
    expect(lichen).toBeLessThan(data.length / 16)
    expect(deep).toBeGreaterThan(100)
    expect(seams).toBeGreaterThan(100)
    expect(seams).toBeLessThan(deep)
    a.dispose(); b.dispose()
  })

  it('uses the same wind, time and deformation for foliage and its depth pass', () => {
    const shaders = [shader(foliage), shader(foliageDepth)]
    for (const s of shaders) {
      expect(s.uniforms.uTime).toBe(env.uTime)
      expect(s.uniforms.uWind).toBe(env.uWind)
      expect(s.vertexShader).toContain('windBlow(position)')
    }
    expect(shaders[0].fragmentShader).toContain('textureGrad(uBarkDetail')
    const deformation = shaders.map((s) => s.vertexShader.match(/vec3 windBlow[\s\S]*?return p;/)?.[0])
    expect(deformation[0]).toBeTruthy()
    expect(deformation[0]).toBe(deformation[1])
  })

  it('keeps reflection probe cutouts crisp and restores partial coverage for the main pass', () => {
    const s = shader(foliage)
    const target = new THREE.WebGLRenderTarget(1, 1)
    const renderer = { getRenderTarget: () => target } as THREE.WebGLRenderer
    const scene = new THREE.Scene(), camera = new THREE.Camera(), mesh = new THREE.Mesh(new THREE.BufferGeometry(), foliage)
    const cutoff = (samples: number) => {
      target.samples = samples
      foliage.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh, new THREE.Group())
      return s.uniforms.uLeafCutoff.value
    }
    expect(foliage.alphaToCoverage).toBe(true)
    expect(s.fragmentShader.match(/t\.a < uLeafCutoff/g)).toHaveLength(2)
    const main = cutoff(4)
    expect(main).toBeLessThan(.25)
    expect(cutoff(0)).toBe(.5)
    expect(cutoff(2)).toBe(main)
    target.dispose(); mesh.geometry.dispose()
  })

  it('filters partial leaf cover in spray space and blends both baked views for the sun', () => {
    const sun = shader(foliageDepth), eye = shader(foliage)
    expect(sun.uniforms.uNoise).toBe(env.uNoise)
    expect(sun.vertexShader).toContain('#define SUN_PASS')
    for (const s of [sun, eye]) {
      expect(s.fragmentShader).toContain('textureGrad(uLeaf, vec3(vLuv, floor(vMat))')
      expect(s.fragmentShader).toContain('farTree(vLuv,')
      expect(s.fragmentShader).toContain('mix(t.a, tb.a, f)')
    }
    expect(sun.fragmentShader).toContain('a < shadowCut(vLuv, vPhase)')
    expect(sun.fragmentShader).toContain('mix(.37, cut, m.a)')
    expect(sun.fragmentShader).not.toMatch(/gl_FragCoord|uTime|gap\s*</)
  })

  it('uses sun visibility and the baked leaf mask for diffuse scatter without adding an unshadowed beam', () => {
    const { fragmentShader: frag } = shader(foliage)
    expect(frag).toMatch(/plantShade\(\s*getSunShadow\([^)]+\), sunLight\.color/)
    expect(frag).toContain('gTransmission = m.a')
    expect(frag).toMatch(/leafScatter \+= incident .*fringe \* gTransmission/)
    expect(frag).toContain('irradiance + leafScatter')
    expect(frag).not.toContain('uSunCol')
  })
})
