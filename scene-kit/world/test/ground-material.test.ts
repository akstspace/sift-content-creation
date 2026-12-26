import * as THREE from 'three'
import { expect, it } from 'vitest'
import { env, ground, groundLow, kerb, pavement } from '../src/world/materials'

it('patches both ground passes against the installed standard shader before fog and tone mapping', () => {
  for (const material of [ground, groundLow]) {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    expect(shader.uniforms.uWetness).toBe(env.uWetness)
    expect(shader.uniforms.uNoise).toBe(env.uNoise)
    expect(shader.uniforms.uChips).toBe(pavement.uChips)
    expect(shader.uniforms.uMirror).toBe(pavement.uMirror)
    expect(shader.uniforms.uMirrorM).toBe(pavement.uMirrorM)
    expect(shader.uniforms.uRoadMirrorY).toBe(pavement.uRoadMirrorY)
    expect(shader.uniforms.uStreetDepth).toBe(pavement.uStreetDepth)
    const frag = shader.fragmentShader
    expect(frag).not.toContain('#include <roughnessmap_fragment>')
    expect(frag).not.toContain('#include <normal_fragment_maps>')
    const order = [
      'float pool =', 'float roughnessFactor =', 'vec3 totalDiffuse =', 'vec3 outgoingLight =',
      'vGw.y > uRoadMirrorY', 'textureLod(uStreetDepth', 'proj + ray *', 'textureLod(uMirror',
      '#include <opaque_fragment>', '#include <tonemapping_fragment>',
    ]
    let previous = -1
    for (const token of order) {
      const index = frag.indexOf(token)
      expect(index, token).toBeGreaterThan(previous)
      previous = index
    }
  }
})

it('gates the second aggregate scale on wetness and keeps the waterline independent of road UVs and time', () => {
  const chips = pavement.uChips.value
  expect(chips.generateMipmaps).toBe(true)
  expect(chips.minFilter).toBe(THREE.LinearMipmapLinearFilter)
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof ground.onBeforeCompile>[0]
  ground.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  const frag = shader.fragmentShader
  const guard = frag.indexOf('if (uWetness > 0.)')
  const wet = frag.slice(guard, frag.indexOf('diffuseColor.rgb = g;'))
  expect(frag.slice(0, guard)).toContain('float pool = 0., damp = 0.')
  expect(wet).toContain('texture2D(uChips')
  expect(wet).toContain('pool =')
  expect(wet).not.toMatch(/vGuv|uTime|gl_FragCoord/)
})

it('keeps chipped kerb paint and the road on the same wetness and mineral maps', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof kerb.onBeforeCompile>[0]
  kerb.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  expect(shader.uniforms.uWetness).toBe(env.uWetness)
  expect(shader.uniforms.uChips).toBe(pavement.uChips)
  expect(shader.fragmentShader).toContain('texture2D(uChips')
})
