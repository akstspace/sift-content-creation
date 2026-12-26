import * as THREE from 'three'
import { expect, it } from 'vitest'
import { animal, type AnimalId } from '../src/meshes/animals'
import { COVER } from '../src/meshes/animals/flesh'
import { B, CAT_EYE, skinOf } from '../src/meshes/animals/skin'
import { env } from '../src/world/materials'

it('keeps the rest pose for surface detail and the animated pose for lighting', () => {
  const { look } = skinOf(new THREE.Texture())
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof look.onBeforeCompile>[0]
  look.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  expect(shader.uniforms.uNoise).toBe(env.uNoise)
  expect(shader.uniforms.uWetness).toBe(env.uWetness)
  expect(shader.vertexShader).toContain('vRest = position;')
  expect(shader.vertexShader).toContain('vGround = transformed;')
  const fs = shader.fragmentShader
  expect(fs).toContain('texture2D(uNoise, vRest.')
  expect(fs).not.toMatch(/texture2D\(uNoise,[^)]*(vGround|vInk|gl_FragCoord)/)
  expect(fs).toContain(`bool cornea = cover == ${COVER.eye} || cover == ${CAT_EYE};`)
  expect(fs).toContain('wet = cornea ? 0.')
  expect(fs).toContain('reflectedLight.indirectSpecular *= specularReturn;')
})

it('distinguishes bills from noses using the authored bare head surfaces at both resolutions', () => {
  const ids: AnimalId[] = ['pigeon', 'duck', 'cat']
  for (const id of ids) {
    const { near, far } = animal(id)
    for (const geometry of [near, far]) {
      const hide = geometry.getAttribute('hide'), bone = geometry.getAttribute('bone')
      const sizes = new Set<number>(), covers = new Set<number>()
      for (let i = 0; i < hide.count; i++) {
        covers.add(hide.getX(i))
        if (bone.getX(i) === B.head && hide.getX(i) === COVER.bare && hide.getZ(i) <= .401)
          sizes.add(Math.round(hide.getY(i) * 1000))
      }
      expect(sizes).toEqual(new Set([id === 'cat' ? 10 : 20]))
      expect(covers.has(id === 'cat' ? CAT_EYE : COVER.eye)).toBe(true)
    }
  }
})
