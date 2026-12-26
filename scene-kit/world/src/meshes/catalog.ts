import * as THREE from 'three'
import type { Catalog, Model } from '../world/copies'
import type { Country } from '../world/looks/types'
import { boat, hullCoat, variants as boatVariants } from './boats'
import { BOATS, TREES, VEHICLES, type BoatId, type StreetId, type TreeId, type VehicleId } from './ids'
import { PLANTS, plant, type PlantId } from './plants'
import { street, streetGlass, streetSolid, variants as streetVariants } from './street'
import { VARIANTS, foliage, foliageDepth, tree, treeTint } from './trees'
import { coat, variants as vehicleVariants, vehicle } from './vehicles'

const has = (l: readonly string[], id: string) => l.includes(id)
const FAR = 9999
/** Cloth and plastic that comes in several colours; everything else keeps its own. */
const COLOURS: Partial<Record<StreetId, number[]>> = {
  'cafe-parasol': [0xf1e8d6, 0x2f5242, 0x8a2f2b, 0xf4f1ea, 0x27384f], 'chair-plastic': [0xf2f1ec, 0xb23a2e, 0x2d6aa3, 0x3b7d4f], 'bin-wheelie': [0x3b3f42, 0x2f5a3a, 0x2f4c7a, 0x5a4634],
  'fruit-stall': [0x2f6b45, 0xb5382c, 0xf0ead9, 0x2f5f94], 'street-food': [0xc2402f, 0xe6b13d, 0x2f6b8f, 0xf0ead9],
}

/** Where one can sit on it: x, z, yaw, height of the seat, in its own space */
export const SEATS: Partial<Record<string, [x: number, z: number, yaw: number, height: number][]>> = {
  'bench-slat': [[-0.45, -0.02, 0, 0.45], [0.4, -0.02, 0, 0.45]], 'bench-iron': [[-0.4, -0.02, 0, 0.45], [0.45, -0.02, 0, 0.45]], 'bench-stone': [[-0.42, 0, 0, 0.45], [0.4, 0, 0, 0.45]],
  'bench-paris': [[-0.5, -0.2, 0, 0.46], [0.35, -0.2, 0, 0.46], [0.45, 0.2, Math.PI, 0.46]], 'bench-tiled': [[-0.5, -0.06, 0, 0.44], [0.55, -0.06, 0, 0.44]],
  'cafe-set': [[-0.54, 0.11, -1.45, 0.46], [0.52, 0.16, 1.25, 0.46]], 'cafe-parasol': [[-0.62, 0.05, -1.5, 0.46], [0.64, -0.04, 1.62, 0.46], [0.05, 0.63, 0.06, 0.46]],
  'table-stools': [[-0.24, -0.62, Math.PI, 0.45], [0.28, -0.58, Math.PI, 0.45], [-0.2, 0.64, 0, 0.45]], 'tea-stools': [[-0.57, -0.05, -1.5, 0.36], [0.56, 0.12, 1.4, 0.36]],
  'stall-tacos': [[0.05, -0.97, Math.PI, 0.49]], 'stall-chai': [[-0.35, -1.05, 0, 0.44], [0.4, -1.05, 0, 0.44]], 'chair-bolero': [[0, 0.1, 0, 0.7]], 'stop-shelter': [[0.3, 0.32, 0, 0.485]], 'stop-cabin': [[-0.81, 0.48, 0, 0.49], [0.81, 0.48, 0, 0.49]],
}

/** Everything the world builder can place, by id. `tree:` ids are trees, the rest are named in ids.ts. */
export function catalogFor(country: Country): Catalog {
  const paints = country.street.paints, total = paints.reduce((s, [, w]) => s + w, 0)
  const paint = (tint: number, out: THREE.Color) => {
    let at = tint * total
    for (const [hex, w] of paints) if ((at -= w) <= 0) return void out.set(hex)
    out.set(paints[0][0])
  }
  return {
    shapes: (id) => id.startsWith('tree:') ? VARIANTS[id.slice(5) as TreeId] ?? 0
      : has(VEHICLES, id) ? vehicleVariants(id as VehicleId) : has(BOATS, id) ? boatVariants(id as BoatId) : has(PLANTS, id) ? 1 : streetVariants(id as StreetId, country.code),
    models(id, shape, authored = false): Model[] {
      if (id.startsWith('tree:')) {
        const kind = id.slice(5)
        if (!has(TREES, kind)) return []
        const t = tree(kind as TreeId, shape)
        return [{ lods: t.lods.map((geo, i) => ({ geo, upTo: t.swap[i] ?? FAR })), material: foliage, depth: foliageDepth, shadow: 150, paint: treeTint }]
      }
      if (has(PLANTS, id)) {
        const p = plant(id as PlantId)
        return [{ lods: [{ geo: p.near, upTo: p.swap }, { geo: p.far, upTo: p.cull }], material: foliage, depth: foliageDepth, shadow: 40, paint: treeTint }]
      }
      if (has(VEHICLES, id) || has(BOATS, id)) {
        const afloat = has(BOATS, id), v = afloat ? boat(id as BoatId, shape, !authored) : vehicle(id as VehicleId, shape)
        return [{
          lods: [...(v.mid ? [{ geo: v.near, upTo: v.midAt! }, { geo: v.mid, upTo: v.swap }] : [{ geo: v.near, upTo: v.swap }]), { geo: v.far, upTo: v.cull }],
          material: afloat ? hullCoat : coat, shadow: 90, paint, y: afloat ? -1.25 : 0,
        }]
      }
      const s = street(id as StreetId, country.code, shape), dyes = COLOURS[id as StreetId]
      const tone = dyes && ((tint: number, out: THREE.Color) => void out.set(dyes[Math.floor(tint * dyes.length) % dyes.length]))
      // Signals stay white: they take their phase from the way they face, so crossing streets alternate.
      const out: Model[] = [{ lods: [...(s.mid ? [{ geo: s.near, upTo: s.midAt! }, { geo: s.mid, upTo: s.swap }] : [{ geo: s.near, upTo: s.swap }]), { geo: s.far, upTo: s.cull }], material: streetSolid, shadow: 60, paint: tone }]
      if (s.glass) out.push({ lods: [{ geo: s.glass, upTo: s.cull }], material: streetGlass, shadow: 0 })
      return out
    },
  }
}
