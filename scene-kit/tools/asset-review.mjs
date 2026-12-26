// Fresh, labelled studio renders of the catalog, including the procedural meshes.
//   node tools/asset-review.mjs [out] [--kind tree,plant] [--only tree:oak,ivy]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { checkShaders, KIT, LIB, launch, open, serve } from '../kit/stage.mjs'

const size = [320, 256]
const usage = `node tools/asset-review.mjs [--out DIR | DIR] [--kind KIND,...] [--only ID,...]
  Default: all kinds in kit/library/index.json, output in out/asset-review.
  Kinds: street, vehicle, boat, tree, plant, animal, model, landmark.
  Writes numbered PNG sheets and report.json. Inspect flagged tiles; missing renders fail the run.`

// The stage caches generated LODs and decoded glTFs for the life of a page.
// Reuse the leaf atlas for trees and plants; keep texture-heavy imports in
// smaller batches. Each page has only one active subject.
export function batches(library, kinds = [], ids = []) {
  const allKinds = [...new Set(library.map(q => q.kind))]
  for (const kind of kinds) if (!allKinds.includes(kind)) throw new Error(`Unknown kind: ${kind}`)
  const chosen = library.filter(q => !kinds.length || kinds.includes(q.kind))
  for (const id of ids) if (!chosen.some(q => q.id === id)) throw new Error(`No asset ${id} in the selected kinds`)
  const result = []
  for (const kind of allKinds) {
    const items = chosen.filter(q => q.kind === kind && (!ids.length || ids.includes(q.id)))
    if (!items.length) continue
    const limit = { model: 9, landmark: 14 }[kind] ?? 24
    const perSheet = Math.ceil(items.length / Math.ceil(items.length / limit))
    const foliage = kind === 'tree' || kind === 'plant'
    const perPage = foliage ? 4 : ['street', 'animal'].includes(kind) ? 2 : 1
    for (let i = 0, n = 0; i < items.length; i += perSheet, n++) {
      const name = foliage ? 'foliage' : kind, last = result.at(-1)
      if (last?.name !== name || last.sheets.length === perPage) result.push({ name, foliage, sheets: [] })
      result.at(-1).sheets.push({ file: `${kind}-${String(n + 1).padStart(2, '0')}.png`, items: items.slice(i, i + perSheet) })
    }
  }
  if (!result.length) throw new Error('Empty catalog')
  return result
}

// WebGL readback starts at the bottom, canvas pixels at the top. Even a
// single covered sample can be a wire or a twig touching the frame edge.
export function measure(data, mask, w, h, empty) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0, light = 0
  let visible = false
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    if (!mask[((h - 1 - y) * w + x) * 4 + 3]) continue
    if (empty && !visible) for (let c = i; c < i + 3; c++) if (Math.abs(data[c] - empty[c]) > 8) visible = true
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    light += .213 * data[i] + .715 * data[i+1] + .072 * data[i+2]; count++
  }
  if (count && empty && !visible) throw new Error('No visible change from empty studio within subject')
  return { coverage: +(count / (w * h)).toFixed(5), bounds: count ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null,
    luma: count ? Math.round(light / count) : null }
}

// Runs in the film page. Read the canvas in the same task as the draw: WebGL
// can discard it on return to the compositor. Only completed sheets cross IPC.
async function setup(library) {
  const { Set } = await import('/kit/director.mjs')
  const { Vector3, Matrix4, WebGLRenderTarget } = await import('/three/build/three.module.js')
  // Use the studio floor for contact shadows; omit the cars' painted shadow quads.
  const S = new Set({ studio: 0xc9d2d6, paintView: true, hour: 11.25, captions: false, wind: 0,
    effects: { grain: 0, fogDensity: 0, bloom: 0, reflections: 0, shadows: .12 } }, 24, library)
  await S.start()
  const view = gt.renderer.domElement, w = innerWidth, h = innerHeight
  const tile = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })
  const pixels = () => {
    if (gt.renderer.getContext().isContextLost()) throw new Error('WebGL context lost')
    tile.drawImage(view, 0, 0, w, h)
    return tile.getImageData(0, 0, w, h).data
  }
  // Keep the studio's key, environment panels, contact occlusion and floor.
  // A short shadow range at tile resolution saves two large maps per draw.
  gt.sky.setShadow(512, 20)
  gt.resetExposure(1.13)
  S.step(true, 0)
  const empty = pixels()

  // Repeat just the scene draw at the same pose, without the shadow receiver
  // or postprocessing. Original materials preserve cutouts and GPU skinning.
  const { scene, renderer } = gt, floor = scene.children.find(o => o.material?.isShadowMaterial)
  if (!floor) throw new Error('Missing studio floor')
  const target = new WebGLRenderTarget(w, h, { samples: 4 }), mask = new Uint8Array(w * h * 4)
  function foreground() {
    const { background } = scene, previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha()
    const visible = floor.visible
    try {
      floor.visible = false; scene.background = null
      renderer.setClearAlpha(0)
      renderer.setRenderTarget(target)
      renderer.render(scene, gt.camera)
      renderer.readRenderTargetPixels(target, 0, 0, w, h, mask)
      return mask
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearAlpha(alpha)
      scene.background = background; floor.visible = visible
    }
  }

  // The herd uses a bone texture instead of Three's SkinnedMesh. Read the
  // current pose (especially folded wings) just as meshes/animals/skin.ts does.
  function herdVertex(geometry) {
    const { bone, row, position } = geometry.attributes, { bones, size } = gt.fauna.herd
    const offset = row.getX(0) * (bones.length / size), transforms = [], second = new Vector3()
    function at(index) {
      const start = offset + 12 * index
      return transforms[index] ??= new Matrix4().set(...bones.subarray(start, start + 12), 0, 0, 0, 1)
    }
    return (i, v) => {
      v.fromBufferAttribute(position, i).applyMatrix4(at(bone.getX(i)))
      if (bone.getZ(i) >= .004) v.lerp(second.fromBufferAttribute(position, i).applyMatrix4(at(bone.getY(i))), bone.getZ(i))
    }
  }

  function frame(t, kind) {
    // The studio faces +Z. Approach from the lit side; give long hulls and
    // vehicles more profile, and low objects a clearer view from above.
    // Both paper layers have +Z winding; view the printed side of the bunting.
    const aspect = { 'papel-picado':170, 'huaca-pucllana':68, 'national-martyrs-memorial':6, 'vidhana-soudha':12 }
    const angle = aspect[t.id] ?? { boat: 58, vehicle: 49, animal: 54, landmark: 26 }[kind] ?? 32
    const low = t.size[1] < .4 * Math.max(...t.size)
    const elevation = t.id === 'papel-picado' ? 8 : t.id === 'litter-loose' ? 42 :
      { tree: 8, animal: 10, vehicle: 12, boat: 19, landmark:aspect[t.id] ? 7 : 14 }[kind] ?? (low ? 23 : 14)
    const rad = Math.PI / 180, fov = 26
    const back = new Vector3().setFromSphericalCoords(1, (90 - elevation) * rad, Math.PI - t.heading + angle * rad)
    const right = new Vector3(back.z, 0, -back.x).normalize(), up = new Vector3().crossVectors(back, right)
    const ky = .85 * Math.tan(fov * rad / 2), kx = ky * w / h
    // Fit the four perspective planes in one pass. In camera axes every
    // vertex must satisfy |x - aimX| <= (distance - z) * kx, and likewise y.
    let left = Infinity, bottom = Infinity, base = Infinity, rear = Infinity
    let top = -Infinity, rightEdge = -Infinity, front = -Infinity
    const group = t.beast ? gt.fauna.herd.group : t.group, v = new Vector3()
    group.updateMatrixWorld(true)
    group.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.count === 0) return
      const g = mesh.geometry, { index, drawRange, attributes: a } = g
      const pose = t.beast && herdVertex(g), seen = new Uint8Array(a.position.count)
      // Respect the index and draw range: swept ground patches and hidden
      // riders can still be present in the position buffer.
      const end = Math.min(index?.count ?? seen.length, drawRange.start + drawRange.count)
      for (let j = drawRange.start; j < end; j++) {
        const i = index ? index.getX(j) : j
        if (seen[i]) continue
        seen[i] = 1
        if (kind === 'vehicle' && a.surf?.getX(i) === -8) continue // soft tyre shadow
        // The stairwell extends below grade. Its shader clips the basement
        // to the opening, so frame the entrance at the paving, above the shaft.
        if (t.id === 'metro-entrance' && a.position.getY(i) < -.002) continue
        if (pose) pose(i, v)
        else mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
        const x = v.dot(right), y = v.dot(up), z = v.dot(back)
        base = Math.min(base, v.y); rear = Math.min(rear, z); front = Math.max(front, z)
        left = Math.min(left, x - z * kx); rightEdge = Math.max(rightEdge, x + z * kx)
        bottom = Math.min(bottom, y - z * ky); top = Math.max(top, y + z * ky)
      }
    })
    const distance = Math.max((rightEdge - left) / (2 * kx), (top - bottom) / (2 * ky), front + .3)
    if (!Number.isFinite(distance - rear)) throw new Error('No finite geometry in frame')
    const eye = right.multiplyScalar((left + rightEdge) / 2).addScaledVector(up, (top + bottom) / 2).addScaledVector(back, distance)
    // Put even a submerged keel or a wall-mounted prop on the shadow floor.
    t.up = -base
    eye.y += t.up
    gt.sky.setShadow(512, distance - rear + 3)
    S.shoot(eye, eye.clone().sub(back), fov)
    return { angle: -angle, elevation, scale: t.scale, lift: t.up }
  }

  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'), gap = 4, label = 28
  let columns
  const cell = i => [gap + i % columns * (w + gap), gap + Math.floor(i / columns) * (h + gap + label)]
  window.beginSheet = ids => {
    columns = Math.min(ids.length, ids.length <= 9 ? 3 : 4)
    sheet.width = columns * (w + gap) + gap
    sheet.height = Math.ceil(ids.length / columns) * (h + gap + label) + gap
    pen.fillStyle = '#1c262e'; pen.fillRect(0, 0, sheet.width, sheet.height)
    pen.fillStyle = '#f2f5f6'; pen.font = '16px monospace'; pen.textAlign = 'center'
    ids.forEach((id, i) => { const [x, y] = cell(i); pen.fillText(id, x + w / 2, y + h + 20, w - 12) })
    return columns
  }
  window.endSheet = () => sheet.toDataURL('image/png').split(',')[1]
  window.capture = async (id, i) => {
    const { kind, size, file } = S.library.get(id), length = Math.max(...size)
    // Keep near clipping, the floor's shadow fade and contact AO in a useful
    // range from a sparrow to the Golden Gate Bridge.
    const scale = Math.max(1.2, Math.min(5, length)) / length
    const t = S.put(id, 0, 0, { turn: 0, scale, tint: kind === 'vehicle' ? .98 : .35 })
    try {
      await S.ready()
      if (t.beast) { t.beast.lookFor = 1e9; t.beast.look = -.22 } // keep the head turned towards the lens
      S.shoot({ d: 2, s: 0, y: 1 }, { d: 0, s: 0, y: .5 })
      for (let k = 0; k < (kind === 'animal' ? 6 : 1); k++) S.step(false, 0)
      const camera = frame(t, kind)
      S.step(true, 0)
      const data = pixels()
      pen.drawImage(tile.canvas, ...cell(i))
      const stats = window.measure(data, foreground(), w, h, empty)
      return { ...stats, camera }
    } finally {
      if (t.beast) { t.beast.on = false; t.beast.film = null }
      t.group.removeFromParent()
      S.things.length = 0
      t.group.traverse(m => {
        if (!m.isMesh) return
        m.geometry.dispose()
        if (m.isInstancedMesh) m.dispose()
        // The glTF cache retains CPU data until the next page. Release the
        // GPU copies now, leaving shared stage atlases and shader programs.
        if (file) for (const mat of [m.material].flat()) for (const value of Object.values(mat)) if (value?.isTexture) value.dispose()
      })
    }
  }
}

export function checkFrame({ bounds, coverage, luma }) {
  if (!bounds) return ['empty']
  const [x, y, w, h] = bounds, [W, H] = size, flags = []
  if (Math.min(x, y, W - x - w, H - y - h) < 3) flags.push('edge')
  if (Math.max(w / W, h / H) < .6) flags.push('small')
  if (Math.max(Math.abs((x + w / 2) / W - .5), Math.abs((y + h / 2) / H - .5)) > .13) flags.push('off-center')
  if (coverage < .005) flags.push('sparse')
  if (luma < 20 || luma > 245) flags.push('exposure')
  return flags
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string' }, kind: { type: 'string', multiple: true }, only: { type: 'string', multiple: true }, help: { type: 'boolean', short: 'h' }
  } })
  if (values.help) return console.log(usage)
  if (positionals.length > (values.out === undefined ? 1 : 0)) throw new Error(usage)
  const out = resolve(values.out ?? positionals[0] ?? join(KIT, 'out/asset-review'))
  const library = JSON.parse(readFileSync(join(LIB, 'index.json'), 'utf8'))
  const list = (args = []) => args.flatMap(v => v.split(',').map(s => s.trim()))
  const plan = batches(library, list(values.kind), list(values.only))
  const total = plan.flatMap(b => b.sheets).reduce((n, s) => n + s.items.length, 0)
  const report = { total, size, failed: 0, flagged: 0, assets: [] }, start = Date.now()
  mkdirSync(out, { recursive: true })
  const server = await serve()
  let browser
  try {
    browser = await launch()
    for (const { name, foliage, sheets } of plan) {
      const p = await open(browser, server.url, { size, name, film: true, studio: true, cast: 2, range: 60,
        foliage, map: join(LIB, 'studio-map') })
      const errors = []
      p.on('pageerror', e => errors.push(e.message))
      p.on('console', m => { if (m.type() === 'error' || m.text().startsWith('No room on the street sheet')) errors.push(m.text().slice(0, 500)) })
      try {
        await p.addScriptTag({ content: `window.measure = ${measure}` })
        await p.evaluate(setup, sheets.flatMap(s => s.items))
        checkShaders(p)
        for (const { file, items } of sheets) {
          const columns = await p.evaluate(ids => beginSheet(ids), items.map(q => q.id))
          for (const [i, { id, kind }] of items.entries()) {
            const asset = { id, kind, sheet: file, row: 1 + Math.floor(i / columns), column: 1 + i % columns, flags: [] }
            try {
              Object.assign(asset, await p.evaluate(([id, i]) => capture(id, i), [id, i]))
              asset.flags = checkFrame(asset)
              if (!asset.bounds) errors.push('No foreground detected')
              if (asset.coverage > .95) errors.push('No studio background detected')
            } catch (e) { errors.push(e.message.slice(0, 800)) }
            if (errors.length) { asset.errors = errors.splice(0); report.failed++ }
            else if (asset.flags.length) report.flagged++
            if (asset.errors || asset.flags.length) console.warn(`${id}: ${(asset.errors ?? asset.flags).join('; ')}`)
            report.assets.push(asset)
          }
          writeFileSync(join(out, file), Buffer.from(await p.evaluate(() => endSheet()), 'base64'))
          writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n')
          console.log(`${report.assets.length}/${total}  ${file}  ${((Date.now() - start) / 1000).toFixed(1)}s`)
        }
      } finally { await p.close() }
    }
    console.log(`${report.failed} failed, ${report.flagged} flagged for review. ${out}`)
    if (report.failed) process.exitCode = 1
  } finally { await browser?.close(); server.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e.message); process.exitCode = 1 })
}
