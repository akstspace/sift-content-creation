import { expect, it } from 'vitest'
import { catalogFor } from '../src/meshes/catalog'
import { countryAt } from '../src/world/looks/regions'

it.each([0, 1, 2])('keeps dinghy shape %i free of quay gear when authored', (shape) => {
  const catalog = catalogFor(countryAt(52.3687, 4.8848))
  const [mapped] = catalog.models('boat-dinghy', shape)
  const [prop] = catalog.models('boat-dinghy', shape, true)
  expect(prop.material).toBe(mapped.material)
  expect(prop.paint).toBe(mapped.paint)
  // Only the quay line and eye extend more than a metre to starboard.
  for (const { geo } of prop.lods) expect(geo.boundingBox!.max.x).toBeLessThan(1)
  for (const { geo } of mapped.lods.slice(0, 2)) expect(geo.boundingBox!.max.x).toBeGreaterThan(1)
  expect(catalog.models('boat-dinghy', shape)[0].lods[0].geo).toBe(mapped.lods[0].geo)
})
