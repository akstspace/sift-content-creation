import * as THREE from 'three'
import { expect, it } from 'vitest'
import { decals, streetGlass, streetSolid } from '../src/meshes/street/material'
import { env } from '../src/world/materials'

function patched(material: THREE.MeshStandardMaterial) {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  return shader
}

it('keeps scripted wear local and leaves batched variation tied to map coordinates', () => {
  for (const source of [streetSolid, streetGlass]) {
    const material = source.clone()
    material.onBeforeCompile = source.onBeforeCompile
    material.userData.streetSeed = 17
    const { uniforms, vertexShader } = patched(material)
    expect(uniforms.uStreetSeed.value).toBe(17)
    expect(patched(source).uniforms.uStreetSeed.value).toBe(0)
    const wear = vertexShader.split('vec3 streetWear() {')[1].split('}')[0]
    expect(wear).toContain('instanceMatrix[3].xz')
    expect(wear).toContain('uStreetSeed')
    expect(wear).not.toMatch(/modelMatrix|gl_InstanceID|uTime/)
  }
})

it('keeps the atlas, signal lights and authored glow outside surface weathering', () => {
  const { uniforms, fragmentShader: frag } = patched(streetSolid)
  expect(uniforms.uDecal).toBe(decals.uDecal)
  expect(uniforms.uWetness).toBe(env.uWetness)
  expect(frag).toContain('bool weathered = abs(vExtra.w) < .5 && vSurf.w <= 0.;')
  expect(frag).toContain('vLit * 5.')
  expect(frag).toContain('totalEmissiveRadiance += vColor.rgb')
  expect(frag).toContain('totalEmissiveRadiance += shine;')
  const order = ['float oxide =', 'float roughnessFactor =', 'float soak =', 'float wetRough =', '#include <normal_fragment_begin>', 'vExtra.z * contactShade']
  let last = -1
  for (const token of order) {
    const index = frag.indexOf(token)
    expect(index, token).toBeGreaterThan(last)
    last = index
  }
})

it('uses the existing noise sheet for glass rain while keeping the lamp tint and glow', () => {
  const { uniforms, vertexShader, fragmentShader: frag } = patched(streetGlass)
  expect(uniforms.uWetness).toBe(env.uWetness)
  expect(uniforms.uNoise).toBe(env.uNoise)
  expect(vertexShader).toContain('vColor = color;')
  const builtIn: string[] = THREE.ShaderLib.standard.fragmentShader.match(/uniform sampler2D [^;]+;/g) ?? []
  expect(frag.match(/uniform sampler2D [^;]+;/g)?.filter(s => !builtIn.includes(s))).toEqual(['uniform sampler2D uNoise;'])
  expect(frag).toContain('float rain = uWetness')
  expect(frag).toContain('diffuseColor.rgb * vGlow * uNight * 6.')
  expect(frag).toContain('reflectedLight.directSpecular + reflectedLight.indirectSpecular')
})
