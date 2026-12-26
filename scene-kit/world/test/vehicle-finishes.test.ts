import * as THREE from 'three'
import { expect, it } from 'vitest'
import { hullCoat } from '../src/meshes/boats/skin'
import { coat } from '../src/meshes/vehicles/coat'
import { driveVertex } from '../src/meshes/vehicles/motion'

function finishShader(material: THREE.MeshPhysicalMaterial, moving = false, maxTextures = 10) {
  const shader = {
    ...THREE.ShaderLib.physical, uniforms: {}, defines: moving ? { MOVING: '', VEHICLE_PROBE: 1 } : {},
    numSunLightShadows: 1, numDirLightShadows: 0, numPointLightShadows: 0, numSpotLightShadows: 0,
    numSpotLightMaps: 0, numLightProbeGrids: 0, numRectAreaLights: 0,
  } as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader, { capabilities: { maxTextures } } as THREE.WebGLRenderer)
  if (moving) shader.vertexShader = driveVertex(shader.vertexShader)
  return shader
}

it('projects grain before articulation while road contact uses the live wheel position', () => {
  const { vertexShader: vertex, fragmentShader: fragment } = finishShader(coat, true)
  expect(vertex).toContain('vRestP = position; vRestN = normal;')
  expect(fragment).toContain('vec3 p = vRestP, a = abs(vRestN);')
  expect(vertex).toContain('transformed.yz = rollWheel')
  expect(vertex.indexOf('vOp = transformed')).toBeGreaterThan(vertex.indexOf('transformed.yz = rollWheel'))
  expect(fragment).toContain('fx == -6 ? vColor.rg')
  expect(fragment).toContain('smoothstep(0., .055, vOp.y)')
  expect(fragment).not.toContain('uVehicleCube')
})

it.each([false, true])('keeps rain on lacquer separate from glass, trim and shut lines (moving: %s)', moving => {
  const { fragmentShader: fragment } = finishShader(coat, moving)
  expect(fragment).toContain('bool lacquer = paint && fx < 0;')
  expect(fragment).toContain('float damp = lacquer ? uWetness')
  expect(fragment).toContain('float bend = wet * (fx == -2 ?')
  const start = fragment.indexOf('if (lacquer) {', fragment.indexOf('float drops ='))
  expect(start).toBeGreaterThan(0)
  const rain = fragment.slice(start, fragment.indexOf('} else {', start))
  expect(rain).toContain('mix(run, water.r,')
  expect(rain).toContain('waterCover = wet *')
  expect(rain).toContain('rainRoughness =')
  expect(rain).not.toMatch(/\b(cCoat|cAlpha|vPaint)\b/)
  const lighting = fragment.indexOf('#include <lights_fragment_begin>')
  const finish = fragment.slice(fragment.indexOf('#include <lights_physical_fragment>'), lighting)
  expect(finish).toContain('mix(cCoatR, rainRoughness, wetFace * polish)')
  expect(finish).toContain('material.clearcoat = cCoat;')
  expect(finish).toContain('mix(material.clearcoatF0, vec3(.024), waterCover)')
  expect(fragment).toContain('gl_FragColor.a = 1. - through * (1. - cAlpha);')
})

it('filters the existing cube with ray derivatives taken before the local probe branch', () => {
  const { fragmentShader: fragment } = finishShader(coat, true, 16)
  const rays = fragment.indexOf('dFdx(panelRay)')
  const branch = fragment.indexOf('if (uVehicleProbe.w > 0.')
  expect(rays).toBeGreaterThan(0)
  expect(branch).toBeGreaterThan(rays)
  expect(fragment.indexOf('max(pow2(material.clearcoatRoughness), rayFootprint)')).toBeGreaterThan(branch)
  expect(fragment.match(/textureLod\(uVehicleCube,/g)).toHaveLength(1)
})

it('keeps rider selection and dedicated print and lamp paths separate from plain trim', () => {
  const { fragmentShader: fragment } = finishShader(coat, true)
  expect(fragment).toContain('fx == -1 && cGlow == 0.')
  expect(fragment).toContain('fitting = vPerson < 0.')
  const cloth = fragment.slice(fragment.indexOf('else if (fx == -5)'), fragment.indexOf('else if (fx == -6)'))
  expect(cloth).toContain('yarn')
  expect(cloth).not.toContain('cRough')
  expect(fragment).toContain('fx == -5 && cRough < .89')
  expect(fragment).toContain('plateAt(vColor.rg, vColor.b, cSeed)')
  expect(fragment).toContain('vBrake >= 0. && fx == -10')
})

it('applies shared fitting detail before hull artwork and waterline weathering', () => {
  const { fragmentShader: fragment } = finishShader(hullCoat)
  const fitting = fragment.indexOf('float brush = texture2D(uNoise,')
  const art = fragment.indexOf('texture2D(uArt,')
  const tide = fragment.indexOf('vTide.y > .01')
  expect(fitting).toBeGreaterThan(0)
  expect(art).toBeGreaterThan(fitting)
  expect(tide).toBeGreaterThan(art)
  expect(fragment.indexOf('diffuseColor = vec4(cb, cAlpha);')).toBeGreaterThan(tide)
})
