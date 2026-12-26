// Measures and photographs everything the stage can build, and writes the index that `kit search` reads.
//   node tools/build-library.mjs [--only id,id]     names and tags are in tools/words.txt: id | name | tags | where
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { checkShaders, KIT, LIB, STUDIO, launch, open, serve } from '../kit/stage.mjs'
import { benchSeats } from '../kit/bench.mjs'

const file = join(LIB, 'index.json'), old = existsSync(file) ? JSON.parse(readFileSync(file)) : [], only = process.argv[process.argv.indexOf('--only') + 1]?.split(','), some = process.argv.includes('--only')
const seats = JSON.parse(readFileSync(join(KIT, 'tools/seats.json'))), list = readFileSync(join(KIT, 'tools/words.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'))
const swaps = JSON.parse(readFileSync(join(KIT, 'tools/swaps.json')))
seats['bench-modular'] = benchSeats
const sites = JSON.parse(readFileSync(join(KIT, 'tools/landmarks/places.json')))
let kind = ''; const all = []
for (const l of list) { if (l.startsWith('[')) { kind = l.slice(1, -1); continue } const [id, name = id, tags = '', where = ''] = l.split('|').map((v) => v.trim()); const swap = swaps.files[id]; all.push({ id, name, kind, ...(kind === 'model' && { file: `${id}/model.gltf` }), ...(kind === 'landmark' && { file: `landmarks/${id}.glb`, origin: true, ...(sites[id] && { at: sites[id].at, facing: sites[id].turn }) }), ...(swap && { file: swap[0], tall: swap[1], soft: true, ...(swaps.walk.includes(id) && { moves: true }) }), ...(swaps.closeup[id] && { closeup: swaps.closeup[id] }), tags: tags.split(/,\s*/).filter(Boolean), ...(where && { where: where.split(/,\s*/) }), ...(seats[id] && { seats: seats[id] }) }) }
const todo = all.filter((q) => !some || only.includes(q.id)), THUMBS = join(LIB, 'thumbs'); mkdirSync(THUMBS, { recursive: true })
const s = await serve(), b = await launch(), t0 = Date.now()
try {
// Clear imported models and decoded textures between batches. Run through
// the same manual film step as production so an idle frame never replaces a thumbnail.
for (let start=0; start<todo.length; start+=12) {
  const batch = todo.slice(start,start+12)
  const p = await open(b, s.url, { place: STUDIO, size: [480, 360], map: join(LIB, 'studio-map'), film:true, studio:true,
    cast:2, foliage:batch.some(q=>['plant','tree'].includes(q.kind)) })
  await p.evaluate(async (l) => { const { Set } = await import('/kit/director.mjs'); window.S = new Set({ studio: true, hour: 11, captions: false }, 12, l); await S.start() }, all)
  for (const q of batch) {
    const got = await p.evaluate(async (id) => {
      try {
        window.T && (T.show = false, T.beast && ((T.beast.film = null), (T.beast.on = false)), T.group.removeFromParent(), (S.things = []))
        const t = (window.T = S.put(id, 0, 0, { turn: 0 })); await S.ready(); if (t.clips) { for (let i = 0; i < 6; i++) S.step(false) }
        const animal = !!t.beast, filed = !t.beast && !t.group.children[0]?.isInstancedMesh, shapes = animal || filed ? 0 : gt.world.copies.catalog.shapes(id)
        let tris = 0; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], eat = (g) => { g.computeBoundingBox(); const b = g.boundingBox; tris += (g.index?.count ?? g.attributes.position.count) / 3; 'xyz'.split('').forEach((k, i) => { lo[i] = Math.min(lo[i], b.min[k]); hi[i] = Math.max(hi[i], b.max[k]) }) }
        if (!filed) t.group.children.forEach((m) => eat(m.geometry)); else { t.size.forEach((v, i) => { lo[i] = i === 1 ? 0 : -v / 2; hi[i] = i === 1 ? v : v / 2 }); t.group.traverse((o) => { if (o.isMesh) tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 }) } S.step(false)
        if (animal) for (const g of gt.fauna.herd.group.children) if (g.visible && g.count) { eat(g.geometry); break }
        const size = lo.map((v, i) => Math.round((hi[i] - v) * 100) / 100), low = lo[1], k = Math.min(1, 5 / Math.max(...size)); if (k < 1) { t.scale = k; for (const l of [lo, hi]) l.forEach((v, i) => (l[i] = v * k)) } const shown = size.map((v) => v * k), big = Math.max(shown[1], Math.hypot(shown[0], shown[2]) * 0.8), far = Math.max(0.6, big * 2.1), mid = lo[1] + shown[1] / 2
        gt.sky.setShadow(768,Math.max(14,far*2)); gt.resetExposure(1.13)
        const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2
        const view = { 'national-martyrs-memorial':[.11,.07], 'vidhana-soudha':[.19,.1], 'huaca-pucllana':[1.18,.16] }[id] ?? [.62,.28]
        for (let i = 0; i < 8; i++) { const h = S.o.h, a = h + view[0], x = t.x + Math.cos(h) * cx - Math.sin(h) * cz, z = t.z + Math.sin(h) * cx + Math.cos(h) * cz; S.shoot({ x: x + Math.sin(a) * far, y: mid + far * view[1], z: z - Math.cos(a) * far }, { x, y: mid, z }, 34); S.step(i === 7) }
        S.tags.length = 0
        return { size, tris: Math.round(tris), shapes, base: Math.round(low * 100) / 100 }
      } catch (e) { return { bad: e.message } }
    }, q.id)
    if (got.bad) throw new Error(`${q.id}: ${got.bad}`)
    checkShaders(p)
    Object.assign(q, { size: got.size, triangles: got.tris }, got.shapes > 1 && { shapes: got.shapes }, Math.abs(got.base) > 0.3 && { base: got.base })
    await p.screenshot({ path: join(THUMBS, `${q.id.replace(':', '-')}.jpg`), type: 'jpeg', quality: 82 })
  }
  await p.close()
  console.log(`Measured ${start+batch.length}/${todo.length}`)
}
} finally { await b.close(); s.close() }
for (const q of all) if (!q.size) Object.assign(q, { ...old.find((o) => o.id === q.id), ...q })
if (all.some(q=>!q.size)) throw new Error(`Missing measurements for ${all.filter(q=>!q.size).map(q=>q.id).join(', ')}`)
writeFileSync(file, `[\n${all.map((q) => JSON.stringify(q)).join(',\n')}\n]\n`)
console.log(all.length, 'things,', todo.length, 'looked at in', ((Date.now() - t0) / 1000).toFixed(0), 's; without a size:', all.filter((q) => !q.size).map((q) => q.id).join(' ') || 'none')
