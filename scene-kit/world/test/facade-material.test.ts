import * as THREE from 'three'
import { expect, it } from 'vitest'
import { open } from '../src/textures/openings'
import { facade, grime } from '../src/world/facade'
import { env } from '../src/world/materials'

function patched() {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof facade.onBeforeCompile>[0]
  facade.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  return shader
}

it('applies reveal shadows before optional sun shadows and lights the exposed jamb normal', () => {
  const { fragmentShader: frag, uniforms } = patched()
  expect(uniforms.uGrime).toBe(grime)
  expect(uniforms.uWetness).toBe(env.uWetness)
  expect(frag).toMatch(/getSunLightInfo\([^;]+;\s*directLight.color \*= gSun;\s*#if defined\( USE_SHADOWMAP \)/)
  expect(frag).toContain('lampLight(vPos, gSide == vec2(0.) ? normalize(vNw) : gFace)')
})

it('combines one perspective room sample with a pane reflection before standard emission and tone mapping', () => {
  const { fragmentShader: frag, uniforms } = patched()
  expect(uniforms.uRooms).toBe(open.uRooms)
  expect(uniforms.uShopTrade).toBe(open.uShopTrade)
  expect(uniforms.uNight).toBe(env.uNight)
  expect(frag.match(/textureGrad\(uRooms,/g)).toHaveLength(1)
  const order = ['scale *= 1. + s / eyeDepth', 'textureGrad(uRooms,', 'in3 *= ambient + lamp * power',
    'mix(in3, reflection, fres) * gGlass', 'totalEmissiveRadiance += gGlow', 'vec3 outgoingLight =', '#include <tonemapping_fragment>']
  let previous = -1
  for (const token of order) {
    const index = frag.indexOf(token)
    expect(index, token).toBeGreaterThan(previous)
    previous = index
  }
})

it('projects the same street across sashes and filters it without derivatives inside opening branches', () => {
  const { fragmentShader: frag } = patched()
  const glass = frag.slice(frag.indexOf('vec3 across('), frag.indexOf('void main()'))
  expect(glass).toContain('dot(vPos.xz,')
  expect(glass).toContain('across(t * glassDepth, mir, L, glassDepth, eyeDepth)')
  expect(glass).toContain('sash(layer, through,')
  expect(glass).not.toMatch(/\b(?:fwidth|dFdx|dFdy)\(/)
  expect(frag.slice(0, frag.indexOf('done = opening('))).toContain('gDx = dFdx(vFac); gDy = dFdy(vFac);')
})

it('uses the glazed area, shared weather and camera height for daylight, reflections and haze', () => {
  const { fragmentShader: frag, uniforms } = patched()
  expect(uniforms.uOpenT).toBe(open.uOpenT)
  expect(uniforms.uHorizon).toBe(env.uHorizon)
  expect(uniforms.uZenith).toBe(env.uZenith)
  expect(uniforms.uSunCol).toBe(env.uSunCol)
  expect(frag).toContain('aperture = openA(layer).z')
  expect(frag).toContain('skyGradient(r.y)')
  expect(frag).toContain('vPos.y - cameraPosition.y')
  expect(frag).toContain('skyGradient(up), smoothstep(fogNear, fogFar, dist)')
})
