import { countryFor } from '.'
import { haversine } from '../../geo'
import type { Country, Hood, Look, Pick, Street, WallChoice } from './types'
import { isoAt } from './where'

type ByHood<T> = Partial<Record<Hood, Pick<T>>>
/** A part of a country with a look of its own. What it lists is added to the country's tables; the rest stays as it is there. */
export interface Region {
  id: string; name: string
  /** Circles it covers: latitude, longitude, radius in km */ near: [number, number, number][]
  windows: ByHood<string>; doors: ByHood<string>
  walls?: ByHood<WallChoice>; roofs?: ByHood<WallChoice>; shops?: ByHood<string>
  /** How much is left of the country's own lists where the region brings its own: 0 replaces them, see REST */ keep?: number
  /** Storeys, bays, roof shapes, shop share and extras that differ; extras are laid over the country's */ looks?: Partial<Record<Hood, Partial<Look>>>
  /** Trees, vehicles, lamps, paving and whatever else is different in the street */ street?: Partial<Street>
}

/* Cities of the Deccan: emulsion paint on cement plaster, one house cream, the next one pale green, most of them stained by a few monsoons. */
// Every colour is equally likely, so the pale ones that more than half of the houses have come in several shades.
const DECCAN_PAINT = [0xf0e6cc, 0xf2f0e9, 0xe9dfc6, 0xd8c3a1, 0xf1e2b8, 0xe4d9c4, 0xc9c5bb, 0xefdca0, 0xe6c679, 0xd0dcbc, 0xbdd3c4, 0xeccabd, 0xdfa78f, 0xc2d3dc, 0xd2cad8]
const deccanWalls = (stained: number, fresh: number): Pick<WallChoice> => [[{ surface: 'in-dk-plaster', tints: DECCAN_PAINT }, stained], [{ surface: 'stucco', tints: DECCAN_PAINT }, fresh], [{ surface: 'plaster-worn', tints: DECCAN_PAINT }, stained * 0.35]]
const DECCAN_TERRACE: Pick<WallChoice> = [[{ surface: 'roof-flat', tints: [0xa9a397, 0x8f8a81, 0xb9b2a4] }, 5], [{ surface: 'concrete', tints: [0x9c988f, 0x7f7c75] }, 3]]

/** By the code of the country whose table is used. The first region that covers a place counts. Pictures: src/textures/<code>. */
export const REGIONS: Record<string, Region[]> = {
  us: [
    {
      id: 'ny', name: 'New York', near: [[40.74, -73.95, 17]], windows: {}, doors: {},
      street: {
        lamp: [['lamp-bishop', 5], ['lamp-cobra', 4]], vehicles: [['suv', 4.5], ['sedan', 4], ['taxi-us', 2.2], ['hatch', 1.2], ['van', 1.4], ['delivery-us', 0.8], ['truck-box', 0.7], ['bus-us', 0.2], ['city-ev', 0.3]],
        local: [['hydrant-us', 5], ['sign-traffic', 3.5], ['parking-meter', 2.5], ['postbox-us', 1.6], ['news-boxes', 1.8], ['shed-scaffold', 1.5], ['rack-bike', 1.2], ['street-food', 1], ['dock-bike', 0.7], ['planter', 0.8], ['steam-stack', 0.4], ['metro-entrance', 0.3], ['news-kiosk', 0.4], ['cones-bar', 0.5]],
      },
    },
    {
      id: 'ne', name: 'New England', near: [[42.8, -71.5, 260], [44.5, -70, 260]],
      windows: { old: [['us-ne-saltbox', 1], ['us-ne-brickbay', 6]], row: [['us-ne-saltbox', 3], ['us-ne-shutter', 4], ['us-ne-brickbay', 2]], villa: [['us-ne-saltbox', 5], ['us-ne-shutter', 5]], works: [['us-ne-mill', 5]] },
      doors: { old: [['us-ne-door', 4]], row: [['us-ne-door', 4]], villa: [['us-ne-door', 4], ['us-ne-door-red', 3]] },
      walls: { villa: [[{ surface: 'us-ne-shingle' }, 6]], row: [[{ surface: 'us-ne-shingle' }, 3]] },
    },
    {
      id: 'sw', name: 'Southwest', near: [[33.6, -111.9, 420], [35.4, -106.2, 330], [32.2, -110.9, 200]], keep: 0.02,
      street: { trees: [['palm-fan', 4], ['saguaro', 1.5], ['acacia', 3], ['olive', 1], ['palm-date', 1]] },
      windows: { old: [['us-sw-adobe', 6], ['us-sw-viga', 3]], row: [['us-sw-adobe', 5], ['us-sw-slider', 4]], villa: [['us-sw-adobe', 5], ['us-sw-slider', 5], ['us-sw-viga', 2], ['us-sw-arch', 3]], flats: [['us-sw-slider', 3], ['us-sw-arch', 3]] },
      doors: { old: [['us-sw-door', 5], ['us-sw-door-blue', 3]], row: [['us-sw-door', 3], ['us-sw-door-blue', 3]], villa: [['us-sw-door', 3]] },
      walls: { old: [[{ surface: 'us-adobe', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 7], [{ surface: 'concrete', tints: [0xd3cdbf, 0xbeb9ac] }, 2]], row: [[{ surface: 'us-adobe', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 6], [{ surface: 'concrete', tints: [0xd3cdbf, 0xbeb9ac] }, 2]], villa: [[{ surface: 'us-adobe', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 6], [{ surface: 'stucco', tints: [0xe8dfce, 0xd8c3a0, 0xefe6d4, 0xcfae88] }, 2]], flats: [[{ surface: 'us-adobe', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 4]], works: [[{ surface: 'stucco', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 6], [{ surface: 'concrete', tints: [0xd3cdbf, 0xbeb9ac] }, 3]], biz: [[{ surface: 'stucco', tints: [0xd4c09a, 0xe7d9bb, 0xc98d68, 0xeee7d6] }, 4], [{ surface: 'concrete', tints: [0xd3cdbf, 0xbeb9ac] }, 3]] },
      roofs: { old: [[{ surface: 'roof-flat', tints: [0xa8a298, 0x96918a, 0xb8b0a2] }, 3]], row: [[{ surface: 'roof-flat', tints: [0xa8a298, 0x96918a, 0xb8b0a2] }, 3]], villa: [[{ surface: 'roof-flat', tints: [0xa8a298, 0x96918a, 0xb8b0a2] }, 3]] },
      looks: { old: { shapes: [['flat', 8], ['gable', 1]], floors: [1, 3] }, row: { shapes: [['flat', 7], ['gable', 2]], floors: [1, 2] }, villa: { shapes: [['flat', 6], ['hip', 1]], floors: [1, 2] } },
    },
    {
      id: 'south', name: 'Gulf and Florida', near: [[29.95, -90.07, 260], [27.2, -81.2, 330], [31.5, -88, 260], [32.1, -81.1, 160]],
      street: { trees: [['live-oak', 6], ['palm-fan', 3], ['palm-royal', 1.5], ['oleander', 0.8]] },
      windows: { old: [['us-so-french', 7], ['us-so-gallery', 5]], row: [['us-so-french', 3], ['us-so-jalousie', 3]], villa: [['us-so-jalousie', 4]], flats: [['us-so-deco', 5]], biz: [['us-so-deco', 1]] },
      doors: { old: [['us-so-door', 3]], row: [['us-so-door', 5]], villa: [['us-so-door-white', 4]] },
      walls: { row: [[{ surface: 'us-so-boards', tints: [0xdfe5cf, 0xf0d9b8, 0xbfd6d8, 0xe8c4b8, 0xf2efe4] }, 6]], old: [[{ surface: 'us-so-boards', tints: [0xdfe5cf, 0xf0d9b8, 0xbfd6d8, 0xe8c4b8, 0xf2efe4] }, 3]], villa: [[{ surface: 'us-so-boards', tints: [0xdfe5cf, 0xf0d9b8, 0xbfd6d8, 0xe8c4b8, 0xf2efe4] }, 3]] },
    },
  ],
  in: [
    { id: 'kashmir', name: 'Vale of Kashmir', near: [[34.1, 74.85, 45]], windows: {}, doors: {}, street: { boats: [['boat-shikara', 6], ['boat-house', 3]] } },
    {
      id: 'raj', name: 'Rajasthan and the north-west', near: [[26.9, 73.8, 330]],
      windows: { old: [['in-raj-jali', 8], ['in-raj-jharokha', 6], ['in-raj-blue', 4], ['in-raj-haveli', 5]], row: [['in-raj-jali', 2], ['in-raj-blue', 5]], villa: [['in-raj-haveli', 2]] },
      doors: { old: [['in-raj-door', 7], ['in-raj-door-blue', 3]], row: [['in-raj-door-blue', 6]], villa: [['in-raj-door', 2]] },
      walls: { old: [[{ surface: 'in-jaipur', tints: [0xc97f63, 0xd59a78, 0xd8b27f, 0x7f9fc4] }, 10]], row: [[{ surface: 'in-jaipur', tints: [0xc97f63, 0xd59a78, 0xd8b27f, 0x7f9fc4] }, 6]], villa: [[{ surface: 'in-jaipur', tints: [0xc97f63, 0xd59a78, 0xd8b27f, 0x7f9fc4] }, 3]], flats: [[{ surface: 'in-jaipur', tints: [0xc97f63, 0xd59a78, 0xd8b27f, 0x7f9fc4] }, 2]] },
    },
    {
      // Plots of 30 by 40 and 20 by 30 feet built nearly wall to wall. Before `south`, whose tiled roofs and teak belong to the coast.
      id: 'deccan', name: 'Cities of the Deccan plateau', near: [[17.4, 78.47, 32], [18.53, 73.86, 24], [12.97, 77.6, 34], [12.3, 76.65, 12], [15.36, 75.12, 14]], keep: 0,
      windows: {
        old: [['in-dk-grille', 5], ['in-dk-slider', 5], ['in-box-grille', 3], ['in-dk-balcony', 2], ['in-wood-bars', 1.5], ['in-tinted', 2], ['slide-alu', 1.2], ['in-uPVC', 1.5], ['in-office-old', 0.7]],
        row: [['in-dk-grille', 7], ['in-dk-slider', 5], ['in-box-grille', 3], ['in-dk-balcony', 3], ['in-wood-bars', 2.5], ['grille-teak', 1.5], ['in-corner-grille', 0.8], ['in-planter-box', 0.8], ['in-uPVC', 1], ['in-duct', 0.4]],
        villa: [['in-dk-grille', 4], ['in-dk-slider', 4], ['in-uPVC', 3], ['in-wood-bars', 2.5], ['in-tinted', 2.5], ['in-balcony-glass', 1.5], ['in-dk-balcony', 2]],
        flats: [['in-dk-slider', 6], ['in-uPVC', 3.5], ['in-box-grille', 2.5], ['in-tinted', 3], ['in-balcony-glass', 2.5], ['in-dk-balcony', 2.5], ['slide-alu', 1.5], ['in-stair', 0.3], ['in-duct', 0.5]],
      },
      doors: {
        old: [['in-dk-stair', 5], ['in-door-shutter', 2.5], ['in-dk-door', 2], ['in-dk-gate', 1]], row: [['in-dk-door', 4], ['in-dk-gate', 3], ['in-door-gate', 2], ['in-dk-stair', 3], ['door-teak', 1.2]],
        villa: [['in-dk-gate', 2], ['door-teak', 3], ['in-door-gate', 2], ['in-door-carved', 1]], flats: [['in-dk-stair', 3], ['in-dk-gate', 3], ['in-door-lobby', 2]],
      },
      walls: {
        old: [...deccanWalls(6, 4), [{ surface: 'granite', tints: [0x8c8078, 0x6b625c] }, 0.3]], row: [...deccanWalls(6, 5), [{ surface: 'concrete', tints: [0xa09c94] }, 0.3], [{ surface: 'brick-red', tints: [0x9a5a45] }, 0.08]],
        villa: [...deccanWalls(3, 6), [{ surface: 'granite', tints: [0x9c9086] }, 0.4]], flats: deccanWalls(4, 6),
        biz: [[{ surface: 'metal-panels', tints: [0xb7bcbf, 0x5a6167, 0xd2d4d3] }, 4], [{ surface: 'stucco', tints: [0xe9e4d8, 0xcfc8ba, 0xd8b48c] }, 3], [{ surface: 'granite', tints: [0x8a8784, 0x5d5b5a] }, 1.5]],
      },
      roofs: { old: DECCAN_TERRACE, row: DECCAN_TERRACE, villa: DECCAN_TERRACE, flats: DECCAN_TERRACE },
      shops: { old: [['in-shop-store', 5], ['in-shop-closed', 2.5], ['in-shop-chai', 2.5], ['in-shop-medical', 2.5], ['in-shop-cloth', 1.5], ['in-shop-granite', 0.8], ['in-shop-sari', 0.5], ['shutter-steel', 1.2]] },
      looks: {
        old: { shapes: [['flat', 1]], storey: 3, bay: 2.5, floors: [2, 4], shopOdds: 0.8, extras: { balcony: 0.7, tank: 0.92, ac: 0.15, awning: 0.3, boards: 0.92, clutter: 0.6, bands: 0.35, cornice: 0, solar: 0.15 } },
        row: { storey: 3, bay: 2.6, floors: [2, 4], shopOdds: 0.12, extras: { balcony: 0.9, tank: 0.95, ac: 0.1, clutter: 0.65, fence: 0.7, solar: 0.35, bands: 0.3, green: 0.25, boards: 0.1 } },
        villa: { shapes: [['flat', 1]], storey: 3.05, floors: [2, 3], extras: { balcony: 0.85, tank: 0.95, ac: 0.25, solar: 0.5, garage: 0 } },
        flats: { floors: [4, 5], extras: { balcony: 0.95, tank: 0.9, ac: 0.3, clutter: 0.7, solar: 0.25 } },
        biz: { floors: [4, 8] },
      },
      street: {
        lamp: [['lamp-cobra', 5], ['lamp-arm', 3]],
        // Cables above all, then vegetable carts, tea and what shops put outside
        local: [['pole-wires', 9], ['cart-thela', 2.2], ['stall-chai', 1.4], ['sign-traffic', 1.2], ['fruit-stall', 1.5], ['street-food', 1.2], ['chair-plastic', 2], ['crates', 2], ['shrine-small', 0.25], ['cabinet', 2], ['barrier-police', 0.5], ['postbox-in', 0.3], ['board-notice', 0.5]],
        sidewalk: [[{ surface: 'in-dk-slab', tints: [0x827d76, 0x8f867b] }, 5], [{ surface: 'in-paver', tints: [0x9a9083, 0xa5806c] }, 3]],
        lane: [[{ surface: 'asphalt-old', tints: [0x7d7871, 0x6f6b65] }, 6], [{ surface: 'concrete-road', tints: [0x9b958a, 0x8b867d] }, 2.5]], centreLine: 0xe6e2d6,
        // Cabs are plain white saloons and hatchbacks here, the black and yellow ones belong to Mumbai and Kolkata.
        vehicles: [['scooter', 8], ['motorbike', 7.5], ['hatch', 4], ['suv', 2.2], ['sedan', 2], ['tuktuk-in', 2.5], ['truck-box', 0.5], ['van', 0.6]],
        trees: [['neem', 2.5], ['gulmohar', 3], ['banyan', 2.5], ['ipe', 1.8], ['jacaranda', 1.5], ['acacia', 2], ['plumeria', 0.6], ['eucalyptus', 0.5]],
      },
    },
    {
      id: 'south', name: 'Kerala, Tamil Nadu and the coast', near: [[10.2, 76.6, 260], [12.6, 78.4, 330]],
      street: { boats: [['boat-kettuvallam', 4], ['boat-row', 3], ['boat-longtail', 1]] },
      windows: { old: [['in-ka-monkey', 6], ['in-ka-grill', 5], ['in-ka-louver', 3]], row: [['in-ka-grill', 6], ['in-ka-concrete', 5]], villa: [['in-ka-monkey', 3], ['in-ka-grill', 3], ['in-ka-concrete', 3], ['in-ka-louver', 5]] },
      doors: { old: [['in-ka-door', 6]], row: [['in-ka-door', 4], ['in-ka-door-grille', 5]], villa: [['in-ka-door', 4]], flats: [['in-ka-door-grille', 4]] },
      roofs: { old: [[{ surface: 'in-mangalore' }, 8]], villa: [[{ surface: 'in-mangalore' }, 8]], row: [[{ surface: 'in-mangalore' }, 3]] },
    },
    {
      id: 'west', name: 'Mumbai, Goa and Gujarat', near: [[19.05, 72.95, 130], [15.4, 73.9, 110], [22.8, 71.8, 270]],
      windows: { old: [['in-goa-oyster', 5], ['in-mum-chawl', 7], ['in-mum-gothic', 1.5]], villa: [['in-goa-oyster', 5]], flats: [['in-mum-chawl', 2], ['in-mum-tower', 7]], biz: [['in-mum-gothic', 1.5]] },
      doors: { old: [['in-goa-door', 4], ['in-mum-door', 5]], villa: [['in-goa-door', 5]], flats: [['in-mum-door', 4]] },
      walls: { villa: [[{ surface: 'in-laterite', tints: [0xa98d72, 0xb69b7a, 0xc4aa88] }, 2]], old: [[{ surface: 'in-laterite', tints: [0xa98d72, 0xb69b7a, 0xc4aa88] }, 1]], row: [[{ surface: 'in-laterite', tints: [0xa98d72, 0xb69b7a, 0xc4aa88] }, 0.8]] },
    },
  ],
  fr: [
    {
      id: 'paris', name: 'Paris', near: [[48.86, 2.345, 9]], windows: {}, doors: {},
      street: { local: [['bollard-steel', 6], ['cafe-set', 5], ['sign-traffic', 2.5], ['rack-bike', 2], ['cafe-parasol', 1.5], ['morris-column', 1], ['postbox-fr', 1], ['planter', 1], ['parking-meter', 0.9], ['container-glass', 0.6], ['news-kiosk', 0.6], ['hydrant-eu', 0.6], ['dock-bike', 1.2], ['fountain-wallace', 0.5], ['metro-entrance', 0.3]], boats: [['boat-house', 3], ['boat-barge', 2], ['boat-bateau', 1.2], ['boat-canal', 1]] },
    },
    {
      id: 'alsace', name: 'Alsace', near: [[48.3, 7.6, 75]],
      windows: { old: [['fr-al-shutter', 8], ['fr-al-timber', 5], ['fr-al-stone', 5]], row: [['fr-al-shutter', 6], ['fr-al-sash', 5]], villa: [['fr-al-shutter', 5], ['fr-al-sash', 5]], flats: [['fr-al-stone', 1]] },
      doors: { old: [['fr-al-door', 6]], row: [['fr-al-door-row', 5]], villa: [['fr-al-door', 2], ['fr-al-door-row', 4]] },
      roofs: { old: [[{ surface: 'fr-biber' }, 9]], row: [[{ surface: 'fr-biber' }, 7]], villa: [[{ surface: 'fr-biber' }, 7]] },
    },
    {
      id: 'midi', name: 'Provence and the Mediterranean', near: [[43.7, 5.2, 170], [43.6, 7.2, 90], [43.4, 3.2, 120]],
      windows: { old: [['fr-mi-lavande', 8], ['fr-mi-nice', 6], ['fr-mi-fer', 5]], row: [['fr-mi-lavande', 7], ['fr-mi-mas', 2]], villa: [['fr-mi-lavande', 6], ['fr-mi-mas', 6]], flats: [['fr-mi-nice', 3]] },
      doors: { old: [['fr-mi-door', 6]], row: [['fr-mi-door-blue', 5]], villa: [['fr-mi-door', 3], ['fr-mi-door-blue', 4]] },
      walls: { old: [[{ surface: 'fr-ocre', tints: [0xd9a45f, 0xe2bd82, 0xcf8a5a, 0xead2a4] }, 9]], row: [[{ surface: 'fr-ocre', tints: [0xd9a45f, 0xe2bd82, 0xcf8a5a, 0xead2a4] }, 8]], villa: [[{ surface: 'fr-ocre', tints: [0xd9a45f, 0xe2bd82, 0xcf8a5a, 0xead2a4] }, 7]], flats: [[{ surface: 'fr-ocre', tints: [0xd9a45f, 0xe2bd82, 0xcf8a5a, 0xead2a4] }, 2]] },
      roofs: { old: [[{ surface: 'tiles-clay', tints: [0xae7456, 0x9e5e43, 0xc18a6b] }, 12]] },
      street: { trees: [['plane', 6], ['linden', 3], ['maple', 1], ['cherry', 0.6], ['poplar', 0.4]] },
      looks: { old: { shapes: [['gable', 6], ['hip', 4]], pitch: 25, extras: { dormer: 0.05 } } },
    },
    {
      id: 'nord', name: 'Brittany and Normandy', near: [[48.2, -3, 190], [49.2, 0.2, 120]],
      windows: { old: [['fr-br-granite', 6], ['fr-br-dormer', 3], ['fr-no-timber', 5], ['fr-no-brick', 3]], row: [['fr-br-granite', 7], ['fr-no-brick', 5]], villa: [['fr-br-granite', 8], ['fr-br-dormer', 3], ['fr-no-timber', 2]] },
      doors: { old: [['fr-br-door', 5]], row: [['fr-br-door', 6], ['fr-no-door', 4]], villa: [['fr-br-door', 6], ['fr-no-door', 2]] },
      walls: { old: [[{ surface: 'fr-granit' }, 6]], row: [[{ surface: 'fr-granit' }, 7]], villa: [[{ surface: 'fr-granit' }, 7]] },
    },
  ],
  de: [
    {
      id: 'south', name: 'Bavaria and Swabia', near: [[48.1, 11.4, 170], [48.5, 9.2, 100], [47.6, 10.4, 90]],
      windows: { old: [['de-by-luftl', 6], ['de-by-munich', 7], ['de-sw-fachwerk', 5]], row: [['de-by-luftl', 3], ['de-by-balkon', 3]], villa: [['de-by-luftl', 6], ['de-by-balkon', 6]], flats: [['de-by-munich', 2]] },
      doors: { old: [['de-by-door', 5]], row: [['de-by-door', 3], ['de-by-door-green', 4]], villa: [['de-by-door', 5], ['de-by-door-green', 4]] },
      roofs: { old: [[{ surface: 'de-biber' }, 9]], row: [[{ surface: 'de-biber' }, 6]], villa: [[{ surface: 'de-biber' }, 7]] },
    },
    {
      id: 'north', name: 'Hamburg, Bremen and the coast', near: [[53.6, 9.8, 160], [54.1, 12.1, 120]],
      windows: { old: [['de-hh-white', 5], ['de-hh-klinker', 3], ['de-hh-speicher', 2]], row: [['de-hh-klinker', 4], ['de-hh-reet', 4]], villa: [['de-hh-white', 3], ['de-hh-reet', 5]], flats: [['de-hh-klinker', 7]], biz: [['de-hh-speicher', 1.5]], works: [['de-hh-speicher', 5]] },
      doors: { old: [['de-hh-door-old', 6]], row: [['de-hh-door', 4]], villa: [['de-hh-door', 5]], flats: [['de-hh-door-old', 2]] },
      walls: { old: [[{ surface: 'de-backstein' }, 6]], row: [[{ surface: 'de-backstein' }, 8]], villa: [[{ surface: 'de-backstein' }, 7]], flats: [[{ surface: 'de-backstein' }, 5]], works: [[{ surface: 'de-backstein' }, 4]] },
    },
  ],
  it: [
    {
      id: 'rome', name: 'Rome', near: [[41.9, 12.48, 14]], windows: {}, doors: {},
      street: { local: [['cafe-set', 5], ['cafe-parasol', 4], ['planter', 4], ['sign-traffic', 2.5], ['bollard-stone', 2], ['news-kiosk', 1.2], ['postbox-it', 1.2], ['cabinet', 1], ['fruit-stall', 0.8], ['container-glass', 0.6], ['parking-meter', 0.6], ['hydrant-eu', 0.5], ['fountain-nasone', 1.2]], trees: [['pine-umbrella', 5], ['plane', 3], ['cypress', 1.2], ['oleander', 1.5], ['orange', 0.8], ['linden', 0.8]] },
    },
    {
      id: 'venice', name: 'Venice and the north-east', near: [[45.45, 12.2, 90]],
      street: { boats: [['boat-gondola', 5], ['boat-topo', 4], ['boat-vaporetto', 0.8], ['boat-row', 1.5], ['boat-dinghy', 1.5]] },
      windows: { old: [['it-ve-gothic', 8], ['it-ve-green', 9], ['it-ve-altana', 4], ['it-ve-burano', 2]], row: [['it-ve-green', 6], ['it-ve-burano', 5]] },
      doors: { old: [['it-ve-door', 7], ['it-ve-door-water', 3]], row: [['it-ve-door', 4]] },
      walls: { old: [[{ surface: 'plaster-worn', tints: [0xc98a72, 0xd9b98c, 0xc77f5f, 0xe0cfae, 0xb9705a, 0xd3a878] }, 8], [{ surface: 'it-ve-intonaco' }, 0.8]], row: [[{ surface: 'plaster-worn', tints: [0xd9b98c, 0xc98a72, 0xe0cfae, 0xd3a878] }, 6]] },
    },
    {
      id: 'south', name: 'Puglia, Naples and Sicily', near: [[40.8, 17, 170], [40.85, 14.3, 80], [37.6, 14.3, 190]],
      windows: { old: [['it-so-lecce', 7], ['it-so-napoli', 7], ['it-so-white', 3], ['it-so-sicily', 6]], row: [['it-so-white', 7], ['it-so-sicily', 2]], villa: [['it-so-white', 5]], flats: [['it-so-napoli', 2]] },
      doors: { old: [['it-so-door', 7]], row: [['it-so-door-bead', 6]] },
      walls: { old: [[{ surface: 'it-tufo' }, 9]], row: [[{ surface: 'it-tufo' }, 5]], villa: [[{ surface: 'it-tufo' }, 4]] },
    },
  ],
  es: [
    {
      id: 'andalucia', name: 'Andalusia', near: [[37.2, -4.8, 230]],
      street: { bench: [['bench-tiled', 4], ['bench-slat', 2]], trees: [['orange', 7], ['plane', 4], ['jacaranda', 1], ['palm', 1], ['olive', 1]] },
      windows: { old: [['es-an-reja', 8], ['es-an-cierro', 7], ['es-an-arch', 1.5], ['es-an-esparto', 5]], row: [['es-an-reja', 8], ['es-an-esparto', 3]], villa: [['es-an-reja', 5], ['es-an-arch', 1]] },
      doors: { old: [['es-an-door', 7], ['es-an-cancela', 5]], row: [['es-an-door', 5]], villa: [['es-an-cancela', 3]] },
      walls: { old: [[{ surface: 'es-azulejo' }, 0.7]] },
    },
    {
      id: 'north', name: 'Basque Country, Galicia and Asturias', near: [[43.2, -2.7, 90], [43, -8, 130], [43.3, -5.8, 100]],
      windows: { old: [['es-no-galeria', 9], ['es-no-granito', 5], ['es-no-bilbao', 6]], row: [['es-no-caserio', 5], ['es-no-granito', 6]], villa: [['es-no-caserio', 7], ['es-no-granito', 4]], flats: [['es-no-bilbao', 2]] },
      doors: { old: [['es-no-door', 5], ['es-no-portal', 5]], row: [['es-no-door', 5]], villa: [['es-no-door', 5]], flats: [['es-no-portal', 4]] },
      walls: { old: [[{ surface: 'es-granito' }, 7]], row: [[{ surface: 'es-granito' }, 7]], villa: [[{ surface: 'es-granito' }, 6]] },
    },
  ],
  gb: [
    {
      id: 'cotswold', name: 'Cotswolds and Bath', near: [[51.75, -1.95, 75], [51.38, -2.36, 20]],
      windows: { old: [['gb-co-mullion', 8], ['gb-bath-sash', 8]], row: [['gb-co-mullion', 8], ['gb-co-dormer', 6], ['gb-co-oak', 2]], villa: [['gb-co-mullion', 7], ['gb-co-dormer', 6], ['gb-co-oak', 3]] },
      doors: { old: [['gb-co-door', 4], ['gb-bath-door', 7]], row: [['gb-co-door', 7]], villa: [['gb-co-door', 7]] },
      walls: { old: [[{ surface: 'gb-cotswold' }, 12]], row: [[{ surface: 'gb-cotswold' }, 12]], villa: [[{ surface: 'gb-cotswold' }, 10]], flats: [[{ surface: 'gb-cotswold' }, 5]] },
    },
    {
      id: 'scotland', name: 'Scotland', near: [[56.4, -4, 210]],
      windows: { old: [['gb-sc-tenement', 9], ['gb-sc-edinburgh', 9], ['gb-sc-bay', 4]], row: [['gb-sc-tenement', 3], ['gb-sc-bay', 6], ['gb-sc-harl', 5]], villa: [['gb-sc-bay', 4], ['gb-sc-harl', 7]], flats: [['gb-sc-tenement', 5]] },
      doors: { old: [['gb-sc-door', 6]], row: [['gb-sc-door-house', 6]], villa: [['gb-sc-door-house', 5]], flats: [['gb-sc-door', 5]] },
      walls: { old: [[{ surface: 'gb-sandstone', tints: [0xa89a84, 0x94604e, 0x8b857a, 0xb5a78c] }, 12]], row: [[{ surface: 'gb-sandstone', tints: [0xa89a84, 0x94604e, 0x8b857a, 0xb5a78c] }, 8]], villa: [[{ surface: 'gb-sandstone', tints: [0xa89a84, 0x94604e, 0x8b857a, 0xb5a78c] }, 4]], flats: [[{ surface: 'gb-sandstone', tints: [0xa89a84, 0x94604e, 0x8b857a, 0xb5a78c] }, 4]] },
    },
  ],
  jp: [
    {
      id: 'kansai', name: 'Kyoto and Nara', near: [[35, 135.77, 28], [34.68, 135.83, 14]],
      looks: { old: { shapes: [['gable', 6], ['hip', 1], ['flat', 2]], floors: [2, 3], bay: 2.05, shopOdds: 0.48 } },
      roofs: { old: [[{ surface: 'jp-kawara', tints: [0x55585e, 0x48494c, 0x656567] }, 8]] },
      shops: { old: [['jp-shop-machiya', 8]], row: [['jp-shop-machiya', 4]] },
      windows: { old: [['jp-ky-machiya', 10], ['jp-ky-sudare', 8], ['jp-ky-mushiko', 5]], row: [['jp-ky-machiya', 5], ['jp-ky-sudare', 4], ['jp-ky-modern', 3]], villa: [['jp-ky-modern', 4]], flats: [['jp-ky-modern', 5]] },
      doors: { old: [['jp-ky-door', 10], ['jp-ky-gate', 2]], row: [['jp-ky-door', 5]], villa: [['jp-ky-gate', 6]] },
      walls: { old: [[{ surface: 'jp-juraku', tints: [0xb79f74, 0xc9b48a, 0xa58d68] }, 8], [{ surface: 'jp-yakisugi' }, 4]], row: [[{ surface: 'jp-juraku', tints: [0xb79f74, 0xc9b48a, 0xa58d68] }, 5]], villa: [[{ surface: 'jp-juraku', tints: [0xb79f74, 0xc9b48a, 0xa58d68] }, 5]] },
    },
    {
      id: 'north', name: 'Hokkaido and Tohoku', near: [[43.1, 142, 260], [39.6, 140.8, 200]],
      windows: { old: [['jp-ho-brick', 3]], row: [['jp-ho-double', 7], ['jp-ho-tall', 5]], villa: [['jp-ho-double', 7], ['jp-ho-tall', 6]], flats: [['jp-ho-double', 3], ['jp-ho-flat', 6]], biz: [['jp-ho-brick', 1]] },
      doors: { row: [['jp-ho-door', 8], ['jp-ho-door-red', 4]], villa: [['jp-ho-door', 7], ['jp-ho-door-red', 4]] },
      walls: { row: [[{ surface: 'jp-ribmetal', tints: [0x3a3d40, 0x5a4a3c, 0x8a8f8c, 0x46566a, 0xc9c4b4] }, 7]], villa: [[{ surface: 'jp-ribmetal', tints: [0x3a3d40, 0x5a4a3c, 0x8a8f8c, 0x46566a, 0xc9c4b4] }, 7]], works: [[{ surface: 'jp-ribmetal', tints: [0x3a3d40, 0x5a4a3c, 0x8a8f8c, 0x46566a, 0xc9c4b4] }, 4]] },
    },
  ],
  cn: [
    {
      id: 'jiangnan', name: 'Shanghai, Suzhou and Hangzhou', near: [[31, 120.6, 150]],
      windows: { old: [['cn-jn-lattice', 7], ['cn-jn-white', 7], ['cn-sh-lane', 6], ['cn-sh-deco', 4]], row: [['cn-jn-white', 7], ['cn-sh-lane', 4]], villa: [['cn-jn-lattice', 4]], flats: [['cn-sh-deco', 2]] },
      doors: { old: [['cn-jn-door', 6], ['cn-sh-door', 6]], row: [['cn-jn-door', 5]] },
      walls: { old: [[{ surface: 'cn-whitewall' }, 9]], row: [[{ surface: 'cn-whitewall' }, 8]], villa: [[{ surface: 'cn-whitewall' }, 5]] },
    },
    {
      id: 'south', name: 'Guangdong and Fujian', near: [[23, 113.3, 230], [24.6, 118.3, 130]],
      windows: { old: [['cn-gd-manchu', 8], ['cn-gd-arcade', 9]], row: [['cn-gd-cage', 9], ['cn-gd-tile', 5]], flats: [['cn-gd-cage', 5], ['cn-gd-tile', 6]] },
      doors: { old: [['cn-gd-door', 7], ['cn-fj-door', 4]], villa: [['cn-fj-door', 4]] },
      walls: { old: [[{ surface: 'cn-fjbrick' }, 5]], row: [[{ surface: 'cn-fjbrick' }, 4]], villa: [[{ surface: 'cn-fjbrick' }, 3]] },
    },
  ],
  gr: [
    {
      id: 'cyclades', name: 'Cyclades and Dodecanese', near: [[36.9, 25.4, 95], [36.3, 28, 50], [37.4, 25.1, 60]],
      windows: { old: [['gr-cy-blue', 12], ['gr-cy-small', 5], ['gr-cy-balcony', 5], ['gr-cy-arch', 4]], row: [['gr-cy-blue', 12], ['gr-cy-small', 5]], villa: [['gr-cy-blue', 10], ['gr-cy-small', 4], ['gr-cy-arch', 6]], flats: [['gr-cy-blue', 6], ['gr-cy-balcony', 4]] },
      doors: { old: [['gr-cy-door', 12], ['gr-cy-door-grey', 5]], row: [['gr-cy-door', 12]], villa: [['gr-cy-door', 10], ['gr-cy-door-grey', 4]] },
      walls: { old: [[{ surface: 'gr-asvesti' }, 25]], row: [[{ surface: 'gr-asvesti' }, 25]], villa: [[{ surface: 'gr-asvesti' }, 22]], flats: [[{ surface: 'gr-asvesti' }, 15]] },
    },
  ],
  mx: [
    { id: 'lakes', name: 'Canals of the old lake south of Mexico City', near: [[19.27, -99.1, 9]], windows: {}, doors: {}, street: { boats: [['boat-trajinera', 6], ['boat-row', 1.5]] } },
    {
      id: 'yucatan', name: 'Yucatan', near: [[20.4, -88.9, 270]],
      windows: { old: [['mx-yu-merida', 9]], row: [['mx-yu-wood', 9], ['mx-yu-jal', 6]], villa: [['mx-yu-wood', 4], ['mx-yu-hotel', 4]], flats: [['mx-yu-hotel', 4], ['mx-yu-jal', 4]] },
      doors: { old: [['mx-yu-door', 9]], row: [['mx-yu-door', 4], ['mx-yu-door-hut', 6]], villa: [['mx-yu-door-hut', 4]] },
      walls: { old: [[{ surface: 'mx-chukum', tints: [0xe2cda2, 0xe8d58a, 0xd9b0a0, 0xb8d0c4, 0xf0e6d2] }, 6]], row: [[{ surface: 'mx-chukum', tints: [0xe2cda2, 0xe8d58a, 0xd9b0a0, 0xb8d0c4, 0xf0e6d2] }, 5]], villa: [[{ surface: 'mx-chukum', tints: [0xe2cda2, 0xe8d58a, 0xd9b0a0, 0xb8d0c4, 0xf0e6d2] }, 7]], flats: [[{ surface: 'mx-chukum', tints: [0xe2cda2, 0xe8d58a, 0xd9b0a0, 0xb8d0c4, 0xf0e6d2] }, 5]] },
    },
  ],
  tr: [
    {
      id: 'aegean', name: 'Aegean and Mediterranean coast', near: [[38, 27.3, 170], [36.8, 29.8, 150]],
      windows: { old: [['tr-eg-blue', 10], ['tr-eg-stone', 9], ['tr-eg-cumba', 6]], row: [['tr-eg-blue', 8], ['tr-eg-stone', 4]], villa: [['tr-eg-blue', 9], ['tr-eg-stone', 4], ['tr-eg-site', 3]], flats: [['tr-eg-site', 6]] },
      doors: { old: [['tr-eg-door', 9]], row: [['tr-eg-door', 6], ['tr-eg-door-wood', 4]], villa: [['tr-eg-door', 5], ['tr-eg-door-wood', 5]] },
      walls: { old: [[{ surface: 'tr-alacati' }, 9]], row: [[{ surface: 'tr-alacati' }, 6]], villa: [[{ surface: 'tr-alacati' }, 7]] },
    },
  ],
  br: [
    {
      id: 'bahia', name: 'Bahia and the north-east', near: [[-12.9, -38.5, 240], [-8.05, -34.9, 260]],
      windows: { old: [['br-ba-pelo', 12], ['br-ba-sash', 8], ['br-ba-azulejo', 6]], row: [['br-ba-pelo', 3], ['br-ba-sash', 6], ['br-ba-cobogo', 4]], flats: [['br-ba-cobogo', 4]] },
      doors: { old: [['br-ba-door', 12], ['br-ba-door-green', 4]], row: [['br-ba-door', 5], ['br-ba-door-green', 6]] },
      walls: { old: [[{ surface: 'br-azulejo' }, 2.5]] },
    },
  ],
  ke: [
    {
      id: 'west', name: 'Lagos and Accra', near: [[6.45, 3.4, 38], [5.56, -0.18, 30]], keep: 0.25, windows: {}, doors: {},
      walls: { old: [[{ surface: 'concrete', tints: [0xb7afa0, 0xaaa397, 0xc3b9a7] }, 4], [{ surface: 'plaster-worn', tints: [0xd4c4a8, 0xc4b49b, 0xb9baa9] }, 3]], row: [[{ surface: 'concrete', tints: [0xb7afa0, 0xaaa397, 0xc3b9a7] }, 5]], villa: [[{ surface: 'concrete', tints: [0xb7afa0, 0xaaa397, 0xc3b9a7] }, 3]] },
      roofs: { old: [[{ surface: 'metal-ribbed', tints: [0x8c5140, 0x8a8880, 0xb0aaa0] }, 5]], row: [[{ surface: 'metal-ribbed', tints: [0x8c5140, 0x8a8880, 0xb0aaa0] }, 6]], villa: [[{ surface: 'metal-ribbed', tints: [0x8c5140, 0x8a8880, 0xb0aaa0] }, 4]] },
      looks: { old: { storey: 3.1, bay: 2.8, floors: [1, 3] }, row: { storey: 2.9, bay: 3, floors: [1, 2] }, villa: { storey: 3, floors: [1, 2] } },
      street: { trees: [['palm', 3], ['palm-royal', 2], ['acacia', 1], ['banana', 1]], vehicles: [['sedan', 3], ['suv', 2], ['van', 5], ['motorbike', 2]], local: [['pole-wires', 5], ['fruit-stall', 3], ['crates', 2], ['chair-plastic', 2], ['sign-traffic', 1]] },
    },
    {
      id: 'south', name: 'Southern Africa', near: [[-26.2, 28.0, 220], [-33.9, 18.4, 140], [-29.8, 30.9, 120]], keep: 0.35, windows: {}, doors: {},
      walls: { old: [[{ surface: 'brick-red', tints: [0x9b624c, 0x80584a] }, 3]], row: [[{ surface: 'brick-red', tints: [0x9b624c, 0x80584a] }, 4]], villa: [[{ surface: 'brick-red', tints: [0x9b624c, 0x80584a] }, 3]] },
      roofs: { row: [[{ surface: 'metal-ribbed', tints: [0x8a8880, 0x996c53, 0xa59f94] }, 5]], villa: [[{ surface: 'tiles-clay', tints: [0xa3563c, 0x8b4632] }, 4]] },
      looks: { row: { storey: 2.9, bay: 3, floors: [1, 2] }, villa: { storey: 3, floors: [1, 2] } },
      street: { trees: [['jacaranda', 3], ['acacia', 2], ['palm', 1], ['eucalyptus', 1]], vehicles: [['hatch', 3], ['sedan', 3], ['suv', 2], ['pickup', 1], ['van', 1]] },
    },
  ],
  th: [
    {
      id: 'north', name: 'Chiang Mai and the north', near: [[18.8, 99, 190]],
      windows: { old: [['th-cm-teak', 9], ['th-cm-lattice', 6], ['th-cm-shop', 9], ['th-cm-cafe', 3]], row: [['th-cm-teak', 6], ['th-cm-lattice', 4]], villa: [['th-cm-teak', 9], ['th-cm-lattice', 6]], flats: [['th-cm-cafe', 3]] },
      doors: { old: [['th-cm-door', 7], ['th-cm-door-fold', 7]], row: [['th-cm-door', 4]], villa: [['th-cm-door', 7]] },
      walls: { old: [[{ surface: 'th-teakwall' }, 9]], villa: [[{ surface: 'th-teakwall' }, 9]], row: [[{ surface: 'th-teakwall' }, 5]] },
    },
  ],
  nl: [
    {
      id: 'zaan', name: 'Zaan region and Waterland', near: [[52.475, 4.8, 8], [52.44, 5.02, 6], [52.6, 4.95, 16]],
      windows: { old: [['nl-za-green', 9], ['nl-za-gable', 5]], row: [['nl-za-green', 8], ['nl-za-shutter', 6]], villa: [['nl-za-green', 8], ['nl-za-shutter', 7], ['nl-za-shed', 2], ['nl-za-gable', 3]], works: [['nl-za-shed', 3]] },
      doors: { old: [['nl-za-door', 9]], row: [['nl-za-door', 8]], villa: [['nl-za-door', 8], ['nl-za-door-barn', 2]] },
      walls: { old: [[{ surface: 'nl-zaanhout', tints: [0x2c4a3c, 0x3a5b4a, 0x24403a, 0x4b5f52] }, 10]], row: [[{ surface: 'nl-zaanhout', tints: [0x2c4a3c, 0x3a5b4a, 0x24403a, 0x4b5f52] }, 9]], villa: [[{ surface: 'nl-zaanhout', tints: [0x2c4a3c, 0x3a5b4a, 0x24403a, 0x4b5f52] }, 9]] },
    },
    {
      id: 'limburg', name: 'Limburg', near: [[50.87, 5.85, 28]],
      windows: { old: [['nl-li-mergel', 10]], row: [['nl-li-mergel', 5], ['nl-li-vakwerk', 3], ['nl-li-shutter', 3], ['nl-li-flat', 6]], villa: [['nl-li-vakwerk', 5], ['nl-li-shutter', 4]], flats: [['nl-li-flat', 4]] },
      doors: { old: [['nl-li-door', 9]], row: [['nl-li-door', 4]], villa: [['nl-li-gate', 3]] },
      walls: { old: [[{ surface: 'nl-mergel' }, 8]], row: [[{ surface: 'nl-mergel' }, 3]], villa: [[{ surface: 'nl-mergel' }, 5]] },
    },
  ],
  ae: [
    {
      id: 'old', name: 'Historic quarters and the northern emirates', near: [[25.35, 55.4, 9], [25.79, 55.95, 24], [25.12, 56.33, 26]],
      windows: { old: [['ae-ol-gypsum', 9], ['ae-ol-majlis', 8], ['ae-ol-arcade', 5], ['ae-ol-flat', 3]], row: [['ae-ol-gypsum', 5], ['ae-ol-majlis', 5]], villa: [['ae-ol-gypsum', 5]], flats: [['ae-ol-flat', 7]] },
      doors: { old: [['ae-ol-door', 10]], row: [['ae-ol-door', 4], ['ae-ol-gate', 7]], villa: [['ae-ol-door', 4], ['ae-ol-gate', 6]] },
      walls: { old: [[{ surface: 'ae-gypsum' }, 10]], row: [[{ surface: 'ae-gypsum' }, 6]], villa: [[{ surface: 'ae-gypsum' }, 4]] },
    },
  ],
}

/** How much is left of what the whole country has where a region brings its own. */
const REST = 0.4
const mix = <T>(all: Pick<T>, own: Pick<T> | undefined, keep: number): Pick<T> => (own ? [...(keep > 0 ? all.map(([x, w]): [T, number] => [x, w * keep]) : []), ...own] : all)

export function withRegion(c: Country, r: Region): Country {
  const k = r.keep ?? REST
  const hoods = Object.fromEntries((Object.entries(c.hoods) as [Hood, Look][]).map(([h, l]) => [h, {
    ...l, ...r.looks?.[h], extras: { ...l.extras, ...r.looks?.[h]?.extras },
    windows: mix(l.windows, r.windows[h], k), doors: mix(l.doors, r.doors[h], k), walls: mix(l.walls, r.walls?.[h], k), roofs: mix(l.roofs, r.roofs?.[h], k), shops: mix(l.shops, r.shops?.[h], k),
  }])) as Record<Hood, Look>
  return { ...c, hoods, street: { ...c.street, ...r.street }, region: r.id }
}

const made = new Map<Region, Country>()
/** What buildings look like at a place. Asking twice in one region gives the same object. */
export function countryAt(lat: number, lon: number): Country {
  const c = countryFor(isoAt(lat, lon)), r = REGIONS[c.code]?.find((r) => r.near.some(([a, b, km]) => haversine({ lat, lon }, { lat: a, lon: b }) < km * 1000))
  if (!r) return c
  let m = made.get(r)
  if (!m) made.set(r, (m = withRegion(c, r)))
  return m
}
