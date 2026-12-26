// Rehearse a fixed study once, then change only the solar clock under a clear sky.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { checkShaders, launch, LIB, open, serve, spot, STAGE, STUDIO } from '../kit/stage.mjs'
import { pose, prepare, selection } from './world-review.mjs'

// Invert sunDirection in world/src/world/sky.ts. The stage uses a 10°
// declination towards the local pole in either hemisphere, regardless of month.
export function solarHours(latitude) {
  const lat = Math.abs(latitude), rad = Math.PI / 180
  if (!Number.isFinite(latitude) || lat >= 80) throw new RangeError(`Expected a latitude with sunrise and sunset: ${latitude}`)
  const base = Math.sin(lat * rad) * Math.sin(10 * rad), span = Math.cos(lat * rad) * Math.cos(10 * rad)
  const fromNoon = altitude => Math.acos((Math.sin(altitude * rad) - base) / span) / (15 * rad)
  // At high latitudes the sun may never reach full darkness before midnight.
  const depth = 80 - lat
  return {
    dawn: 12 - fromNoon(1), noon: 12, gold: 12 + fromNoon(6),
    blue: 12 + fromNoon(-Math.min(5, depth / 2)), night: 12 + fromNoon(-Math.min(20, depth * .95)),
  }
}

// Runs in the page on the handle returned by prepare. Never replay setup or
// the film's frame callback: the locked street and its authored props persist.
export function renderHour({ S, gt }, { hour, camera, startTime, focus, aperture, wetness }) {
  const fixed = JSON.stringify(camera)
  S.hour = hour
  S.effects.overcast = 0
  function step(draw) {
    S.step(draw, startTime)
    if (JSON.stringify(S.cam) !== fixed || S.focus !== focus || (S.aperture ?? S.film.aperture ?? 0) !== aperture) {
      throw new Error(`Camera moved at solar hour ${hour}`)
    }
    if (S.hour !== hour || S.wetness !== wetness) throw new Error(`Clock or wetness changed at solar hour ${hour}`)
  }
  // The lamp pool is evaluated at the current solar hour. Keep the film
  // clock fixed so wind, water and grain stay in phase.
  step(false)
  step(true) // Refresh shadows, probes and wet mirrors before metering this sky.
  gt.resetExposure()
  step(true)
  return { hour: S.hour, effects: { ...S.film.effects, ...S.effects } }
}

function plan(id, film, out) {
  const latitude = Number(spot(film.place ?? STUDIO).split(',')[0])
  const frames = Object.entries(solarHours(latitude)).map(([phase, hour]) => {
    const stem = join(out, `${id}-${phase}`), png = `${stem}.png`, json = `${stem}.json`
    if (existsSync(png) || existsSync(json)) throw new Error(`Preserve ${stem}: choose another output folder`)
    return { phase, hour, png, json }
  })
  return { id, film, frames }
}

async function review(browser, url, file, out, size, { id, film, frames }) {
  const { place, studio, range, castSlots, foliage = true, month = 6 } = film
  const home = dirname(file)
  const settings = { place, range, foliage, month, size, quality: 'high' }
  const page = await open(browser, url, { ...settings, name: id, film: true, studio: !!studio, cast: castSlots,
    map: studio && !place ? join(LIB, 'studio-map') : join(home, 'map') })
  let error
  page.on('pageerror', e => { error ??= e.message })
  page.on('console', m => { if (m.type() === 'error' && !/503/.test(m.text())) error ??= m.text().slice(0, 500) })
  function check() {
    checkShaders(page)
    if (error !== undefined) throw new Error(`${id}: ${error}`)
  }

  // Hash exactly the loaded film modules, in world-review's path order.
  const modules = new Map(), hash = createHash('sha256')
  page.on('response', response => {
    const { origin, pathname } = new URL(response.url())
    if (origin === url && /^\/film\/.*\.m?js$/.test(pathname)) modules.set(pathname, response)
  })
  const scene = await page.evaluateHandle(prepare, [encodeURIComponent(basename(file)), id])
  if (film.quality && film.quality !== settings.quality) await scene.evaluate(({ gt }, quality) => { gt.quality = quality }, settings.quality)
  const shot = await scene.evaluate(pose)
  check()
  if (!modules.size) throw new Error(`${id}: no film modules loaded`)
  for (const path of [...modules.keys()].sort()) hash.update(path).update(await modules.get(path).body())
  const { camera, startTime, focus, aperture, wetness, hour, exposure, effects } = shot
  const record = { id, ...settings, castSlots, stage: STAGE, ...shot, source: hash.digest('hex'),
    authored: { hour, exposure, overcast: effects.overcast }, exposure: 'auto' }
  for (const frame of frames) {
    const light = await scene.evaluate(renderHour, { camera, startTime, focus, aperture, wetness, hour: frame.hour })
    check()
    const pixels = await page.screenshot({ type: 'png' })
    check()
    const reference = join(home,'reference',basename(frame.png))
    const metadata = JSON.stringify({ ...record, phase: frame.phase, ...light,
      reference: existsSync(reference) ? relative(out,reference) : undefined }, null, 2)
    writeFileSync(frame.png, pixels, { flag: 'wx' })
    writeFileSync(frame.json, metadata, { flag: 'wx' })
    console.log(frame.png)
  }
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    only: { type: 'string' }, width: { type: 'string', default: '960' },
  } })
  if (positionals.length !== 2) throw new Error('hour-review.mjs cameras.mjs output [--only id,id] [--width 960]')
  const [file, out] = positionals.map(path => resolve(path)), width = Number(values.width)
  if (width < 160 || width > 7680 || width % 16 !== 0) throw new Error('Expected a width divisible by 16, from 160 to 7680')
  const studies = (await import(pathToFileURL(file))).default
  const plans = selection(studies, values.only).map(id => plan(id, studies[id], out))
  mkdirSync(out, { recursive: true })
  const server = await serve(file)
  try {
    for (const study of plans) {
      const browser = await launch()
      try { await review(browser, server.url, file, out, [width, width * 9 / 16], study) }
      finally { await browser.close() }
    }
  } finally { server.close() }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
