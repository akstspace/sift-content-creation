import * as THREE from 'three'
import type { Country } from '../world/looks/types'
import type { Atlas } from '../world/types'
import base from './base.json'
import extra from './extra.json'
import type { Meta, OpeningMeta, SurfaceMeta } from './load'
import { PICTURED } from '../world/details/trades'
import { OPENINGS, SHOPS, baseOpening, loadOpenings, loadShops, open, type OpeningPic } from './openings'
import { LOCAL_SLOTS, SURFACES, loadLocal } from './surfaces'

interface Pack { meta: Meta; pics: Record<string, string> }
const loaded = new Map<string, Promise<Pack | null>>()

/** A country's pictures come as a script next to the page: unlike fetch, that also works when it is opened from disk. */
function pack(code: string) {
  let p = loaded.get(code)
  if (!p) loaded.set(code, (p = new Promise((ok) => {
    const s = document.createElement('script')
    s.src = new URL(`packs/${code}.js`, document.baseURI).href
    s.onload = () => {
      const { GT_PACKS, GT_WEBP } = globalThis as { GT_PACKS?: Record<string, Pack>; GT_WEBP?: Record<string,string> }
      const data = GT_PACKS?.[code]
      if (!data || !data.pics || !data.meta) { loaded.delete(code); return ok(null) }
      if (code==='shared') {
        if (Object.values(data.pics).some(v=>!GT_WEBP?.[v])) { loaded.delete(code); return ok(null) }
        return ok(data)
      }
      if (!Object.values(data.pics).some(v=>v.startsWith('webp:shared/'))) return ok(data)
      pack('shared').then(shared=>{
        if (!shared) loaded.delete(code)
        ok(shared ? data : null)
      })
    }
    s.onerror = () => { loaded.delete(code); ok(null) }
    document.head.append(s)
  })))
  return p
}

/** Pictures any country may use but few do. Each is a script of its own, so that only the ones needed are fetched. */
const X = extra as unknown as Meta

/** Names of a kind the looks use, the most common ones first */
function ranked(lists: [string, number][][]) {
  const sum = new Map<string, number>()
  for (const l of lists) { const all = l.reduce((s, [, w]) => s + w, 0) || 1; for (const [n, w] of l) sum.set(n, (sum.get(n) ?? 0) + w / all) }
  return [...sum].sort((a, b) => b[1] - a[1]).map(([n]) => n)
}

/** Load what this country's looks refer to and tell the world builder where everything ended up. */
export async function loadCountry(gl: THREE.WebGLRenderer, c: Country, size: number, shopSize = size * 2): Promise<Atlas> {
  const own = await pack(c.code), M = base as unknown as Meta
  const looks = Object.values(c.hoods), bySurface = (l: [{ surface: string }, number][]) => l.map(([w, k]): [string, number] => [w.surface, k])
  /** Meta and picture by name, wherever it is kept */
  const find = async <T>(n: string): Promise<{ name: string; url: string; meta: T } | null> => {
    if (own?.pics[n]) return { name: n, url: own.pics[n], meta: own.meta[n] as T }
    if (!X[n]) return null
    const p = await pack(`x-${n}`)
    return p && { name: n, url: p.pics[n], meta: p.meta[n] as T }
  }
  const known = (n: string) => !!own?.pics[n] || !!X[n]

  const surfaces: Atlas['surfaces'] = {}
  SURFACES.forEach((n, layer) => { surfaces[n] = { layer, mean: (M[n] as SurfaceMeta).mean } })
  const paving = [...bySurface(c.street.sidewalk), ...bySurface(c.street.lane)]
  // Paving is under your feet everywhere: it always gets a place.
  const walls = [...new Set([...paving.map(([n]) => n), ...ranked(looks.flatMap((l) => [bySurface(l.walls), bySurface(l.roofs)]))])].filter((n) => !surfaces[n] && known(n)).slice(0, LOCAL_SLOTS)
  const mine = (await Promise.all(walls.map((n) => find<SurfaceMeta>(n)))).filter((p) => p !== null)
  if (mine.length) for (const [n, layer] of await loadLocal(gl, mine)) surfaces[n] = { layer, mean: mine.find((m) => m.name === n)!.meta.mean }

  const pics = async (names: string[], most: number, plain: string[]) => {
    const l = (await Promise.all(names.filter((n) => known(n) || baseOpening(n)).slice(0, most).map(async (n) => (await find<OpeningMeta>(n)) ?? baseOpening(n)))).filter((p): p is OpeningPic => p !== null)
    // Without the pack there is still a plain window, door and shopfront.
    return l.length ? l : plain.map((n) => baseOpening(n)!)
  }
  // Garage doors are put in by the details, not by a table.
  const doors = looks.some((l) => l.extras.garage) ? Object.keys(X).filter((n) => n.startsWith('garage-')) : []
  const wins = await pics([...doors, ...ranked(looks.flatMap((l) => [l.windows, l.windows, l.doors]))], OPENINGS, ['casement-white', 'door-wood'])
  const fronts = await pics(ranked(looks.map((l) => l.shops)), SHOPS, ['shop-steel'])
  open.uShopTrade.value = Array.from({ length: SHOPS }, (_, i) => PICTURED[fronts[i]?.name] ?? -1)
  await Promise.all([loadOpenings(gl, wins, size), loadShops(gl, fronts, shopSize)])
  const at = (l: OpeningPic[], first: number) => l.map((p, i) => [p.name, { layer: first + i, size: p.meta.size }] as const)
  return { surfaces, openings: Object.fromEntries([...at(wins, 0), ...at(fronts, OPENINGS)]) }
}
