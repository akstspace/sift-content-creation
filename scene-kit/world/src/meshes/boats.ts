import { BOAT_SIZE, type BoatId } from './ids'
import type { VehicleProto } from './vehicles'
import { barge, narrowboat } from './boats/barges'
import { abra, dhow, kettuvallam, sampan, shikara, trajinera, yakata } from './boats/east'
import { launch } from './boats/skin'
import { QUAY, boatFar, canalBoat, dinghy, gondola, houseboat, longtail, rowBoat, sloop } from './vehicles/boats'
import type { Form } from './vehicles/form'
import { bateau, caique, fishing, yacht } from './boats/sea'
import { topo, vaporetto } from './boats/venice'
export { coat } from './vehicles/coat'
/** What boats are drawn with: like `coat`, but it rocks them and shows names, flags and marks of the water. */
export { hullCoat, setBoatPlace } from './boats/skin'
export { QUAY } from './vehicles/boats'

type Builder = (q: number, variant: number, moored: boolean) => Form
/** `lively`: how much it rocks, 1 for something one steps into with care */
interface Kind { near: Builder; midAt: number; swap: number; lively: number; shapes: number; far?: Builder }
const BUILD: Record<BoatId, Kind> = {
  'boat-sloop': { near: sloop, midAt: 14, swap: 45, lively: 0.7, shapes: 3 }, 'boat-canal': { near: canalBoat, midAt: 22, swap: 80, lively: 0.18, shapes: 2 }, 'boat-house': { near: houseboat, midAt: 24, swap: 80, lively: 0.06, shapes: 3 }, 'boat-row': { near: rowBoat, midAt: 12, swap: 35, lively: 1, shapes: 3 },
  'boat-gondola': { near: gondola, midAt: 15, swap: 50, lively: 0.9, shapes: 2 }, 'boat-longtail': { near: longtail, midAt: 17, swap: 60, lively: 0.7, shapes: 2 }, 'boat-dinghy': { near: dinghy, midAt: 11, swap: 35, lively: 1, shapes: 3 },
  'boat-narrow': { near: narrowboat, midAt: 18, swap: 60, lively: 0.35, shapes: 2, far: narrowboat }, 'boat-barge': { near: barge, midAt: 24, swap: 85, lively: 0.08, shapes: 2, far: barge },
  'boat-vaporetto': { near: vaporetto, midAt: 24, swap: 85, lively: 0.12, shapes: 1, far: vaporetto }, 'boat-topo': { near: topo, midAt: 14, swap: 48, lively: 0.7, shapes: 2, far: topo },
  'boat-caique': { near: caique, midAt: 14, swap: 48, lively: 0.8, shapes: 3, far: caique }, 'boat-fishing': { near: fishing, midAt: 16, swap: 60, lively: 0.6, shapes: 2, far: fishing }, 'boat-yacht': { near: yacht, midAt: 18, swap: 70, lively: 0.5, shapes: 2, far: yacht }, 'boat-bateau': { near: bateau, midAt: 26, swap: 90, lively: 0.06, shapes: 1, far: bateau },
  'boat-dhow': { near: dhow, midAt: 24, swap: 80, lively: 0.15, shapes: 2, far: dhow }, 'boat-abra': { near: abra, midAt: 16, swap: 55, lively: 0.6, shapes: 2, far: abra }, 'boat-trajinera': { near: trajinera, midAt: 15, swap: 55, lively: 0.4, shapes: 3, far: trajinera }, 'boat-sampan': { near: sampan, midAt: 14, swap: 45, lively: 0.8, shapes: 2, far: sampan },
  'boat-yakata': { near: yakata, midAt: 20, swap: 70, lively: 0.3, shapes: 2, far: yakata }, 'boat-kettuvallam': { near: kettuvallam, midAt: 22, swap: 75, lively: 0.15, shapes: 2, far: kettuvallam }, 'boat-shikara': { near: shikara, midAt: 14, swap: 48, lively: 0.8, shapes: 3, far: shikara },
}
/** Height above the water, without flag and lines */
const HEIGHT: Record<BoatId, number> = { 'boat-sloop': 1.95, 'boat-canal': 1.8, 'boat-house': 4.05, 'boat-row': 0.68, 'boat-gondola': 1.72, 'boat-longtail': 2.15, 'boat-dinghy': 0.85, 'boat-narrow': 2.3, 'boat-barge': 2.95, 'boat-vaporetto': 4.0, 'boat-topo': 1.1, 'boat-caique': 1.8, 'boat-fishing': 2.9, 'boat-yacht': 2.6, 'boat-bateau': 4.8, 'boat-dhow': 4.4, 'boat-abra': 2.9, 'boat-trajinera': 3.1, 'boat-sampan': 1.3, 'boat-yakata': 2.95, 'boat-kettuvallam': 3.2, 'boat-shikara': 2.1 }
/** Outer size in metres without mooring lines, oars and gangways; known without building the mesh. */
export function size(id: BoatId): { length: number; width: number; height: number } { const [length, width] = BOAT_SIZE[id]; return { length, width, height: HEIGHT[id] } }

/** How many shapes a kind comes in; the harbour mixes all of them */
export const variants = (id: BoatId) => BUILD[id].shapes

const made = new Map<string, VehicleProto>()
/** Origin on the waterline (y = 0 is the water), bow towards -z. Built on first use and kept. Draw with `hullCoat`. */
export function boat(id: BoatId, variant = 0, moored = true): VehicleProto {
  // The same hull can appear both at a mapped berth and as a free-standing prop.
  const key = `${id}/${variant}/${moored}`
  let p = made.get(key)
  if (!p) {
    const b = BUILD[id], [long, wide] = BOAT_SIZE[id], end = (f: Form) => launch(f.done(false), long, wide, QUAY.gap, b.lively)
    p = { near: end(b.near(1, variant, moored)), mid: end(b.near(0.4, variant, moored)), midAt: b.midAt, far: end(b.far ? b.far(0.2, variant, moored) : boatFar(id, variant)), swap: b.swap, cull: 450 }
    made.set(key, p)
  }
  return p
}
