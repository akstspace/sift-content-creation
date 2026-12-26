// The stage and its door: a small server on this computer, the browser, and the page with the world in it.
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = dirname(fileURLToPath(import.meta.url)), KIT = resolve(process.env.SCENE_KIT ?? dirname(HERE))
export const STAGE = resolve(process.env.STAGE ?? join(KIT, 'stage')), LIB = join(HERE, 'library'), MODELS = join(KIT, 'models'), MATERIALS = join(KIT, 'materials'), THREE = join(KIT, 'node_modules', 'three')
/** Where the studio is, so that everybody in it has a country */ export const STUDIO = '52.3702,4.8952'
const AGENT = { 'user-agent': 'scene-kit/0.1' }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.gltf': 'model/gltf+json', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
const inside = (root, path) => { const f = join(root, normalize('/' + path)); return f === root || f.startsWith(root + sep) ? f : null }
const save = (f, data) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(`${f}.part`, data); renameSync(`${f}.part`, f) }

/** Fetch once, however many ask at the same time. */
const asking = new Map()
const once = (key, make) => { if (!asking.has(key)) asking.set(key, make().catch((e) => { asking.delete(key); throw e })); return asking.get(key) }

/** Serves the stage, the director, the library and, if there is one, the folder of the film. */
export async function serve(film) {
  const home = film && dirname(film)
  // The generated files have the same URLs as the portable GLB exports.
  // Build on demand and share recent files between shots on this server.
  const built = new Map()
  let retained = 0
  async function building(id) {
    const { recipes, landmark } = await import('../tools/landmarks/recipes.mjs')
    if (!Object.hasOwn(recipes,id)) return null
    // Synchronous assembly: concurrent requests see the same finished buffer.
    if (built.has(id)) return built.get(id)
    const { data } = landmark(id)
    const budget = 32 * 1024 * 1024
    while (built.size && retained + data.length > budget) {
      const first = built.keys().next().value
      retained -= built.get(first).length
      built.delete(first)
    }
    if (data.length <= budget) { built.set(id,data); retained += data.length }
    return data
  }
  const server = createServer(async (q, r) => {
    try {
      const p = decodeURIComponent(new URL(q.url, 'http://x').pathname), [, top, ...rest] = p.split('/'), tail = rest.join('/')
      let f = null
      if (top === 'film' && home) f = inside(home, tail)
      else if (top === 'kit') f = inside(HERE, tail)
      else if (top === 'library') f = inside(LIB, tail)
      else if (top === 'three') f = inside(THREE, tail)
      else if (p === '/physics/rapier.mjs') f = join(KIT, 'node_modules/@dimforge/rapier3d-compat/dist/rapier.mjs')
      else if (top === 'models') {
        const id = /^landmarks\/([a-z0-9-]+)\.glb$/.exec(tail)?.[1]
        if (id) {
          const bytes = await building(id)
          if (bytes) {
            r.writeHead(200, { 'content-type': TYPES['.glb'], 'content-length': bytes.length })
            return r.end(bytes)
          }
        }
        f = inside(MODELS, tail)
      }
      else if (top === 'tex') f = inside(MATERIALS, tail)
      else f = inside(STAGE, p === '/' ? 'index.html' : p)
      if (!f || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end() }
      r.writeHead(200, { 'content-type': TYPES[extname(f).toLowerCase()] ?? 'application/octet-stream' })
      // Browsers cannot find a module by its bare name.
      if (top === 'three' && f.includes('jsm')) return r.end(readFileSync(f, 'utf8').replace(/from 'three'/g, "from '/three/build/three.module.js'"))
      createReadStream(f).pipe(r)
    } catch (e) { r.writeHead(502, { 'content-type': 'text/plain' }); r.end(e.message) }
  }).listen(0, '127.0.0.1')
  await new Promise((ok) => server.once('listening', ok))
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

/**
 * Map data is kept in `map`: the same street every time, and no needless calls to the public map servers.
 * Surveyed trees and lamps are never asked for. That server answers when it likes, and the street would differ from
 * render to render; without it the stage puts them where they usually are.
 */
async function mapped(route, map) {
  const url = route.request().url(), f = join(map, createHash('sha1').update(url).digest('hex').slice(0, 20))
  if (/interpreter/.test(url)) return route.fulfill({ status: 503, body: '' })
  if (!existsSync(f)) await once(f, async () => { const r = await fetch(url, { headers: AGENT, signal: AbortSignal.timeout(20000) }); if (r.ok) save(f, Buffer.from(await r.arrayBuffer())) }).catch(() => {})
  if (!existsSync(f)) return route.fulfill({ status: 503, body: '' })
  return route.fulfill({ status: 200, body: readFileSync(f), headers: { 'access-control-allow-origin': '*', 'content-type': /planet$/.test(url) ? 'application/json' : 'application/octet-stream' } })
}

/** Famous places by the name they have in the library: 'taj-mahal' is a spot in front of it. Everything else stays as it is. */
export const landmarks = () => JSON.parse(readFileSync(join(LIB, 'landmarks.json'), 'utf8'))
export function spot(place) {
  const l = typeof place === 'string' && !/^-?\d/.test(place) && landmarks()[place]; if (!l) return place
  const a = (l.turn * Math.PI) / 180, far = Math.min(400, 25 + Math.max(...l.clear.map((r) => (r.length < 4 ? r[2] : r[3] / 2)))), lat = l.at[0] + (Math.cos(a) * far) / 111320
  return `${lat.toFixed(5)},${(l.at[1] + (Math.sin(a) * far) / 111320 / Math.cos((lat * Math.PI) / 180)).toFixed(5)}`
}
export const launch = () => chromium.launch({ headless: true })
// WebGL can reject an individual material while the rest of the scene,
// including the encoder, continues normally. Record the first failure, even
// if the renderer later selects a working variant with a different sky.
const shaderErrors = new WeakMap()
export function watchShaders(page, name) {
  page.on('console', message => {
    if (shaderErrors.has(page)) return
    const text = message.text()
    if (text.startsWith('No room on the street sheet')) shaderErrors.set(page, new Error(`${name}: ${text}`))
    else if (message.type() === 'error' && /THREE\.WebGLProgram: Shader Error|VALIDATE_STATUS false/.test(text)) {
      shaderErrors.set(page, new Error(`${name}: shader compilation failed. ${text.slice(0, 1500)}`))
    }
  })
}
export function checkShaders(page) {
  const error = shaderErrors.get(page)
  if (error) throw error
}

/** A page with the world at `place`, landed and with its people. `month` 1 to 12 decides what they wear. */
export async function open(browser, base, { place = STUDIO, size: [width, height], map, month = 6, name = '', film = false, studio = false, foliage = true, cast, range, quality = 'high' }) {
  place = spot(place)
  const p = await browser.newPage({ viewport: { width, height } }), tell = (t) => console.error(name ? `[${name}] ${t}` : t)
  if (film) watchShaders(p, name || 'film')
  p.on('pageerror', (e) => tell(e.message)); p.on('console', (m) => m.type() === 'error' && !/503/.test(m.text()) && tell(m.text().slice(0, 1500)))
  // The same luck and the same month every time, so that a frame can be made again, also next year.
  await p.addInitScript((month) => {
    let a = 20261225; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    // Three uses Math.random for UUIDs. Keep optional render caches on
    // their own stream so adding one cannot reshuffle street traffic.
    let cacheSeed = 122945
    Math.random.renderCache = make => {
      const state = a; a = cacheSeed
      try { return make() } finally { cacheSeed = a; a = state }
    }
    const then = new Date(2026, month - 1, 15).getTime(); globalThis.Date = class extends Date { constructor(...v) { v.length ? super(...v) : super(then) } }
  }, month)
  await p.route(/openfreemap\.org|interpreter/, (r) => mapped(r, map))
  await p.goto(`${base}/?debug&quality=${quality}&range=${range ?? ''}${film ? '&film' : ''}${studio ? '&studio' : ''}${studio && foliage === false ? '&noPlants' : ''}${film && cast ? `&cast=${cast}` : ''}#${place},run`, { timeout: 60000 })
  if (film) {
    // Let map and cast loading advance without queuing expensive GPU draws.
    await p.waitForFunction('window.gt', null, { timeout: 60000 })
    await p.waitForFunction((studio) => {
      // The studio lands without a map update; loading time must not advance
      // the animation clock or give the cast a different number of steps.
      if (!studio && !gt.landed) gt.prepareMap()
      return gt.landed && gt.crowd.ready
    }, studio, { polling: 25, timeout: 120000 })
    p.setDefaultTimeout(120000)
  } else await p.waitForFunction('window.gt?.landed && gt.crowd.ready', null, { timeout: 60000 })
  return p
}
