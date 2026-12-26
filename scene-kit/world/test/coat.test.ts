import * as THREE from 'three'
import { expect, it } from 'vitest'
import { hullCoat } from '../src/meshes/boats/skin'
import { coat, town } from '../src/meshes/vehicles/coat'
import { env } from '../src/world/materials'
import { catalogFor } from '../src/meshes/catalog'
import { countryAt } from '../src/world/looks/regions'

function shaderFor(material: THREE.MeshPhysicalMaterial, maxTextures = 0) {
  const shader = {
    ...THREE.ShaderLib.physical, uniforms: {}, defines: maxTextures ? { VEHICLE_PROBE: 1 } : {},
    numSunLightShadows: 1, numDirLightShadows: 0, numPointLightShadows: 0, numSpotLightShadows: 0,
    numSpotLightMaps: 0, numLightProbeGrids: 0, numRectAreaLights: 0,
  } as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader, { capabilities: { maxTextures } } as THREE.WebGLRenderer)
  return shader
}

it.each([['car', coat], ['boat', hullCoat]] as const)('%s shares the outer Fresnel response across lighting and glass transmission', (_, material) => {
  const { fragmentShader: fragment, uniforms } = shaderFor(material)
  expect(uniforms.uTown).toBe(town)
  expect(uniforms.uNight).toBe(env.uNight)
  expect(uniforms.uWetness).toBe(env.uWetness)
  const init = fragment.indexOf('#include <lights_physical_fragment>')
  const surface = fragment.indexOf('material.clearcoatF0 =')
  const lighting = fragment.indexOf('#include <lights_fragment_begin>')
  const fresnel = fragment.indexOf('vec3 Fcc = F_Schlick( material.clearcoatF0')
  expect(init).toBeGreaterThan(0)
  expect(surface).toBeGreaterThan(init)
  expect(lighting).toBeGreaterThan(surface)
  expect(fresnel).toBeGreaterThan(lighting)
  expect(fragment.indexOf('float through = 1. - Fcc.r')).toBeGreaterThan(fresnel)
  expect(fragment).not.toContain('#include <premultiplied_alpha_fragment>')
  if (material === hullCoat) expect(fragment).toContain('texture2D(uArt,')
})

it('uses the tide-aware material on moored hulls at every distance', () => {
  const catalog = catalogFor(countryAt(52.3687, 4.8848))
  const [boat] = catalog.models('boat-row', 0)
  expect(boat.material).toBe(hullCoat)
  expect(boat.y).toBe(-1.25)
  for (const { geo } of boat.lods) expect(geo.attributes.tide.count).toBe(geo.attributes.position.count)
  expect(catalog.models('sedan', 0)[0].material).toBe(coat)
})

it('filters a local reflection at the actual cube resolution only when the sampler fits', () => {
  const fragment = shaderFor(coat, 16).fragmentShader
  const lookup = fragment.indexOf('textureLod(uVehicleCube, panelRay,')
  const size = fragment.indexOf('textureSize(uVehicleCube, 0)')
  expect(size).toBeGreaterThan(0)
  expect(lookup).toBeGreaterThan(size)
  expect(fragment.indexOf('#include <lights_fragment_end>')).toBeGreaterThan(lookup)
  expect(shaderFor(coat, 10).fragmentShader).not.toContain('uVehicleCube')
})
