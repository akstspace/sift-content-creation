import { expect, it } from 'vitest'
import catalog from '../../kit/library/index.json'
import { ANIMALS } from '../src/meshes/animals'
import { BENCHES, BINS, BOATS, LAMPS, LOCALS, SIGNALS, STOPS, TREES, VEHICLES } from '../src/meshes/ids'
import { PLANTS } from '../src/meshes/plants'
import { catalogFor } from '../src/meshes/catalog'
import { countryFor } from '../src/world/looks'

it('routes every catalog asset through a supported rendering family', () => {
  const stage = catalogFor(countryFor('in'))
  const families: Record<string, readonly string[]> = {
    street:[...LAMPS, ...BENCHES, ...BINS, ...SIGNALS, ...STOPS, ...LOCALS],
    vehicle:VEHICLES, boat:BOATS, plant:PLANTS, tree:TREES.map(id => `tree:${id}`), animal:ANIMALS,
  }
  expect(new Set(catalog.map(asset => asset.id)).size).toBe(386)
  for (const asset of catalog) {
    if ('file' in asset) {
      expect(['model','landmark','animal']).toContain(asset.kind)
      continue
    }
    expect(families[asset.kind],asset.id).toContain(asset.id)
    if (asset.kind !== 'animal') expect(stage.shapes(asset.id),asset.id).toBeGreaterThan(0)
  }
  for (const [kind,ids] of Object.entries(families)) {
    const expected = catalog.filter(a => a.kind === kind && (kind === 'animal' ? ids.includes(a.id) : true))
    expect(new Set(expected.map(a => a.id))).toEqual(new Set(ids))
  }
})
