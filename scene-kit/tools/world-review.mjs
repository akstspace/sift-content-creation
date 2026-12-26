// Compare frame zero of fixed cameras across renderer builds. Each study is
// both film and shot: one second, no cues, synchronous frame(), locked streets.
// The source hash covers loaded film JS. Keep map caches, materials, library
// and browser fixed separately; the reference image is never a render input.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { createHash } from 'node:crypto'
import { checkShaders, launch, LIB, open, serve, STAGE } from '../kit/stage.mjs'

export function selection(studies, only) {
  const ids = only === undefined ? Object.keys(studies) : only.split(',')
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error('Expected distinct camera IDs')
  for (const id of ids) {
    if (!/^[\w-]+$/.test(id) || !Object.hasOwn(studies, id)) throw new Error(`Unknown camera: ${id}`)
    const film = studies[id]
    if (!film || !(film.studio || film.place) || typeof film.frame !== 'function') throw new Error(`${id}: provide a studio or place and frame(S)`)
    if (!film.studio && film.lockScene === false) throw new Error(`${id}: street studies require a locked scene`)
    const fps = film.fps ?? 24, pre = film.preRoll ?? 1.5
    if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(pre) || pre < 0 || !Number.isSafeInteger(Math.round(fps * pre)) ||
        !Number.isFinite(film.startTime ?? 0)) throw new Error(`${id}: invalid fps, preRoll or startTime`)
  }
  return ids
}

export function compareCamera(previous, next) {
  for (const key of Object.keys({ ...previous, ...next })) {
    // Paths and transient loader statistics can vary. Compare the sorted
    // surveyed/generated detail IDs, which describe the settled street.
    if (['stage', 'reference', 'map'].includes(key)) continue
    if (!isDeepStrictEqual(previous[key], next[key])) throw new Error(`${next.id}: ${key} differs from baseline`)
  }
}

// Both functions run in the page. The handle keeps the live set there.
export async function prepare([file, id]) {
  const { Set } = await import('/kit/director.mjs')
  const film = (await import(`/film/${file}`)).default[id]
  const S = new Set(film, film.fps ?? 24, await (await fetch('/library/index.json')).json())
  await S.start()
  S.cues = []; S.cue = () => 0; S.long = 1; S.shot = film
  await document.fonts.ready
  await film.setup?.(S)
  await S.ready()
  S.setupComplete = true
  return { S, gt }
}

export async function pose({ S, gt }) {
  // Mirror kit/render.mjs's inline rehearsal. Only the world clock gets
  // startTime; frame callbacks use shot-relative time, including the scout.
  const { film, fps } = S, preRoll = film.preRoll ?? 1.5, startTime = film.startTime ?? 0
  const pre = Math.round(fps * preRoll), settle = fps * (film.studio ? .5 : 5)
  film.frame(S, -pre / fps, 0)
  const camera = { ...S.cam }
  if (!Object.values(camera).every(Number.isFinite)) throw new Error('Non-finite camera')
  const world = gt.world
  let details
  if (!film.studio) {
    const until = performance.now() + 60000
    for (;;) {
      gt.prepareMap(camera)
      if (world.isReady(camera.x, camera.z) && !world.status.loading && !world.detailBusy && !world.workers.some(w => w.busy)) break
      if (performance.now() > until) throw new Error(`Map did not settle: ${JSON.stringify(world.status)}`)
      await new Promise(resolve => setTimeout(resolve, 40))
    }
    if ([...world.chunks.values()].some(c => c.state === 'failed')) throw new Error(`Incomplete map: ${world.status.error}`)
    // The film server deliberately declines the optional survey request. A
    // queued retry with a failed attempt means generated street dressing;
    // waiting for survey success here would never terminate.
    const side = 2 * world.frame.chunkSize
    details = [...world.details.values()].filter(({ x, z }) => Math.hypot(
      Math.max(x-camera.x, 0, camera.x-x-side), Math.max(z-camera.z, 0, camera.z-z-side)) < Math.min(world.range, 330)
    ).map(({ id, state, tries }) => {
      if (state !== 'ready' && !tries) throw new Error(`Unresolved survey: ${id}`)
      return `${id}:${state === 'ready' ? 'surveyed' : 'generated'}`
    }).sort()
    world.copies.snapshot(camera.x, camera.z)
  }
  function step(draw, time) {
    S.step(draw, time)
    if (JSON.stringify(camera) !== JSON.stringify(S.cam)) throw new Error('Camera moved during setup')
  }
  for (let i = 0; i < settle; i++) {
    step(false, startTime - (pre + settle - i) / fps)
    if (i % 6 === 5) await new Promise(resolve => setTimeout(resolve, 0))
  }
  if (!film.studio && !film.keep) S.strike(film)
  for (let i = pre; i; i--) {
    film.frame(S, -i / fps, 0)
    step(i === 1 && film.wetness > 0, startTime - i / fps)
  }
  if (pre) S.simulation?.runtime?.rehearse(1 / fps)
  if (!film.studio && !gt.lockScene()) throw new Error('Could not lock scene')
  gt.resetExposure(film.exposure)
  S.live = true; S.speechTime = 0
  film.frame(S, 0, 0)
  S.say('')
  step(true, startTime)
  return { camera, fps, preRoll, startTime, focus: S.focus, aperture: S.aperture ?? film.aperture ?? 0,
    studio: film.studio, lighting: film.lighting, compass: film.compass, keep: film.keep, landmarks: film.landmarks,
    traffic: film.traffic, crowd: film.crowd, clearCrowd: film.clearCrowd, animals: film.animals,
    hour: S.hour ?? film.hour ?? 9.5, exposure: film.exposure, effects: { ...film.effects, ...S.effects },
    wetness: S.wetness, wind: S.wind, details, map: film.studio ? undefined : world.status }
}

async function main() {
  const { positionals, values: { only, baseline, width } } = parseArgs({ allowPositionals: true, options: {
    only: { type:'string' }, baseline: { type:'string' }, width: { type:'string', default:'1280' },
  } })
  if (positionals.length !== 2) throw new Error('world-review.mjs cameras.mjs output [--only id,id] [--baseline folder] [--width 1280]')
  const [file, out] = positionals.map(s => resolve(s)), home = dirname(file)
  if (!Number.isInteger(+width / 16) || +width < 160 || +width > 7680) throw new Error('Expected a width divisible by 16, from 160 to 7680')
  const studies = (await import(pathToFileURL(file))).default, ids = selection(studies, only)
  mkdirSync(out, { recursive:true })
  const server = await serve(file)
  try {
    for (const id of ids) {
      // Leave range and cast unset by default, just as kit/render.mjs does.
      const { studio, place, range, month = 6, foliage = true, quality = 'high', castSlots } = studies[id]
      const size = [+width, +width * 9 / 16], path = join(out, `${id}.png`), meta = join(out, `${id}.json`)
      if (existsSync(path) || existsSync(meta)) throw new Error(`Preserve ${id}: choose another output folder or --only the missing cameras`)
      const reference = join(home, 'reference', `${id}.png`)
      const prev = baseline && JSON.parse(readFileSync(join(baseline, `${id}.json`), 'utf8'))
      const browser = await launch()
      try {
        const page = await open(browser, server.url, { name:id, film:true, size, month, studio:!!studio, place, foliage, quality, range,
          cast:castSlots, map: studio && !place ? join(LIB, 'studio-map') : join(home, 'map') })
        const errors = [], modules = new Map()
        page.on('response', response => {
          const url = new URL(response.url())
          if (url.origin === server.url && url.pathname.startsWith('/film/') && /\.m?js$/.test(url.pathname)) {
            modules.set(url.pathname, response)
          }
        })
        page.on('pageerror', e => errors.push(e.message))
        page.on('console', m => { if (m.type() === 'error' && !/503/.test(m.text())) errors.push(m.text().slice(0, 500)) })
        const scene = await page.evaluateHandle(prepare, [encodeURIComponent(basename(file)), id])
        const shot = await scene.evaluate(pose)
        const source = createHash('sha256')
        if (!modules.size) throw new Error('No camera module loaded')
        for (const name of [...modules.keys()].sort()) source.update(name).update(await modules.get(name).body())
        const record = { id, place, range, castSlots, foliage, size, quality, month, stage: STAGE, ...shot, source:source.digest('hex'),
          reference: existsSync(reference) ? relative(out, reference) : undefined }
        const json = JSON.stringify(record, null, 2)
        if (prev) compareCamera(prev, JSON.parse(json))
        checkShaders(page)
        const pixels = await page.screenshot({ type:'png' })
        checkShaders(page)
        if (errors.length) throw new Error(`${id}: ${errors.join('; ')}`)
        writeFileSync(path, pixels, { flag:'wx' })
        writeFileSync(meta, json, { flag:'wx' })
        console.log(path)
      } finally { await browser.close() }
    }
  } finally { server.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
