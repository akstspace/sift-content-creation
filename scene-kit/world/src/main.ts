import * as THREE from 'three'
import './style.css'
import { Frame, drivesOnLeft, haversine, wrapPi, type LatLon } from './geo'
import { Controls } from './controls'
import { lampLight, loadStreet } from './meshes/street'
import { flushSheet } from './meshes/street/atlas'
import type { LampId } from './meshes/ids'
import { loadTrees } from './meshes/trees'
import { GrassField, uLawn } from './meshes/grass'
import { Pipeline, TIERS, type Quality } from './render'
import { Chase } from './chase'
import { startAt } from './start'
import { Roamer, type Pose, type Round } from './roam'
import { loadRooms } from './textures/openings'
import { loadCountry } from './textures/pack'
import { loadSurfaces } from './textures/surfaces'
import { World } from './world/world'
import { loadDecals } from './world/decals'
import { Fauna } from './world/fauna'
import { LampLights } from './world/lamps'
import { Traffic } from './world/traffic'
import { countryAt } from './world/looks/regions'
import { isoAt } from './world/looks/where'
import { Sky } from './world/sky'
import { land } from './world/land'
import { env } from './world/materials'
import { Mirror, ripples, settle, setWaterPlace, stir, waterLook } from './world/water'
import { advanceWaves, configureWaves } from './world/swell'
import { configureEffects, effectValue, fx as lighting, type Effects } from './effects/controls'
import { AutoProbe } from './effects/auto-probe'
import { ShadowCache } from './effects/shadow-cache'
import { PlanarSurface } from './effects/planar'
import { ReflectionProbe } from './effects/reflections'
import { town } from './meshes/vehicles/coat'
import { chamfer } from './meshes/vehicles/form'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import type { Mode } from './world/roads'
import { Runner } from './body/runner'
import { Cyclist } from './body/cyclist'
import { LOOKS, loadBody, loadHandPhotos, setLook } from './body/skin'
import { Crowd } from './people/crowd'
import { Afloat } from './world/afloat'
import { Cell } from './world/shapes'
import { LANDMARKS } from './world/landmarks'
import { drawMap } from './minimap'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const store = {
  get(k: string) { try { return localStorage.getItem('scene-kit.' + k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem('scene-kit.' + k, v) } catch { /* private window */ } },
}
const CRUISE: Record<Mode, number> = { run: 1.55, ride: 6 }, TOP: Record<Mode, number> = { run: 6.5, ride: 14 }

/* ---------------------------------------------------------------- scene */

const small = matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 820
const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>('view'), antialias: false, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
renderer.info.autoReset = false

const query = new URLSearchParams(location.search)
const debug = query.has('debug'), film = debug && query.has('film')
const studio = film && query.has('studio')
let indoor = studio, areaReady = false
if (studio) town.value = 0
const foliage = !studio || !query.has('noPlants')
const asked = (query.get('quality') ?? store.get('quality') ?? 'auto') as Quality | 'auto'
/** Where to begin on this machine; tune() goes down from there when it turns out to be too much. */
const fit: Quality = (() => {
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
  if (/SwiftShader|llvmpipe|Basic Render/i.test(gpu)) return 'low'
  return small || /Intel(?!.*Arc)|Radeon\(TM\) Graphics|Vega \d\b|Mali|Adreno|PowerVR/i.test(gpu) ? 'medium' : 'high'
})()
let quality: Quality = asked === 'auto' ? fit : asked
let auto = asked === 'auto'
let tier = TIERS[quality]
let scale = Math.min(devicePixelRatio, tier.maxScale)

const scene = new THREE.Scene()
// Give the 24-bit depth buffer more precision on distant, closely spaced surfaces.
const camera = new THREE.PerspectiveCamera(74, 1, film ? 0.16 : 0.07, 1800)
const player = new THREE.Group(), runner = new Runner(), cyclist = new Cyclist()
player.add(camera, runner.group, cyclist.group)
scene.add(player)
const sky = new Sky(scene, tier.shadow)
const staticShadows = new ShadowCache()
renderer.domElement.addEventListener('webglcontextrestored',staticShadows.reset)
const pipeline = new Pipeline(renderer, film, studio), lamps = new LampLights()
let mirror: Mirror | null = null, roadMirror: Mirror | null = null
let waterX = Infinity, waterZ = Infinity
const receivers = new Set<PlanarSurface>()
let autoProbe = new AutoProbe()
const probePoint = new THREE.Vector3()
let probe: ReflectionProbe | undefined, probeStrength = 0, probeSubject: THREE.Object3D | undefined
let grass: GrassField | null = null, grown = 0, sown = -1
uLawn.value.set(0x697d47) // the parks in world/build.ts
// Small, explicitly bounded studio casts can keep full texture resolution
// without allocating the spare layers and geometry of an entire street.
const capacity = Number(query.get('cast'))
const filmCast = film && Number.isInteger(capacity) && capacity >= 2 && capacity <= 22 ? capacity : undefined
const crowd = new Crowd(small ? 0.5 : 1, filmCast), afloat = new Afloat(), traffic = new Traffic(), fauna = new Fauna()
scene.add(lamps.group, crowd.group, afloat.group, traffic.group, fauna.group)

function resize() {
  renderer.setPixelRatio(scale)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = (camera.aspect < 0.8 ? 86 : 74) - (view === 'third' ? 14 : 0)
  camera.updateProjectionMatrix()
  roadMirror?.setSize(Math.ceil(renderer.domElement.width / 2), Math.ceil(renderer.domElement.height / 2))
  mirror?.setSize(Math.round((renderer.domElement.width * tier.mirror) / 1), Math.round(renderer.domElement.height * tier.mirror))
}
addEventListener('resize', resize)
function applyQuality(q: Quality) {
  quality = q; tier = TIERS[q]
  // A short set for tracking and insert shots. Keep full texture resolution and near geometry.
  const range = Number(query.get('range'))
  if (film && range >= 60 && range < tier.range) {
    tier = { ...tier, range, detail: Math.min(tier.detail, range * .55), shadowFar: Math.min(range * 2, tier.shadowFar) }
    camera.far = range + 5
  }
  if (studio) {
    // Studio takes have no map tiles or distant buildings. Keep the requested
    // camera resolution, and concentrate the shadow map around the set.
    tier = { ...tier, shadow: Math.min(tier.shadow, 2048), shadowFar: Math.min(42, tier.shadowFar), grass: 0 }
    sky.sun.shadow.normalBias = .0028
    sky.sun.shadow.bias = -.000045
  }
  scale = Math.min(devicePixelRatio, tier.maxScale)
  sky.setRange(tier.range, film && !studio)
  sky.setShadow(tier.shadow, tier.shadowFar)
  world?.reach(tier.range, tier.detail)
  crowd.density = tier.life
  fauna.density = tier.life
  traffic.count = Math.round(tier.life * 12)
  if (!tier.mirror) { mirror?.dispose(); mirror = null }
  resize()
}

/* ---------------------------------------------------------------- state */

/** Seen through your own eyes or from behind */
type View = 'first' | 'third'
let view: View = store.get('view') === 'third' ? 'third' : 'first'
/** Speed for a fully pushed stick; Shift goes beyond it */
let pace = 0
let mode: Mode = 'ride'
let world: World | null = null
if (film) {
  sky.sun.shadow.camera.layers.enable(30)
  scene.onBeforeRender = (gl, _scene, view) => world?.culling.begin(view,gl.shadowMap.needsUpdate || gl.shadowMap.autoUpdate,scene)
  scene.onAfterRender = () => world?.culling.restore()
}
let roamer: Roamer | null = null
/** Whether you have been set down in the street yet */
let landed = false
/** Seconds spent on building what is close to the start, and how close that is in metres */
let waited = 0
const CLOSE = 60
let origin: LatLon = { lat: 48, lon: 0 }
let hour = Number(store.get('hour') ?? 9.5)
let bob = store.get('bob') !== null ? store.get('bob') === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches
let seconds = 0
let trail: number[] = []
applyQuality(quality)

/* ---------------------------------------------------------------- world */

let tileUrl: Promise<string> | null = null
/** Where one looked and stood when the shadows were last drawn, and how many frames ago that was */
let shadeFacing = 0, shadeX = Infinity, shadeZ = 0, shadeAge = 9
function tiles() {
  // Setting up the graphics can keep a slow machine busy past the time limit although the answer is there, so ask again before giving up.
  const ask = async (tries: number): Promise<string> => {
    try {
      const r = await fetch('https://tiles.openfreemap.org/planet', { signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return (await r.json()).tiles[0]
    } catch (e) {
      if (tries > 1) { await new Promise((s) => setTimeout(s, 400)); return ask(tries - 1) }
      throw new Error(`Could not reach the map tile server (${(e as Error).message}). Check your connection and try again.`)
    }
  }
  tileUrl ??= ask(4).catch((e) => { tileUrl = null; throw e })
  return tileUrl
}

/** Pictures every place needs, decoded once. */
let ready: Promise<unknown> | null = null
// A studio portrait or a set of imported models can be shot without
// allocating the street's surface stack and sign atlas. Library furniture
// and vehicles request these at setup, before the first rehearsal frame.
let propsReady: Promise<unknown> | undefined
function prepareProps() {
  return propsReady ??= Promise.all([loadSurfaces(renderer, tier.texture, tier.relief, false), loadStreet()])
}
const pictures = () => (ready ??= (async () => {
  if (!studio) await loadSurfaces(renderer, tier.texture, tier.relief)
  else if (foliage) await prepareProps()
  // Street litter and first-person clothes only draw on a mapped stage.
  await Promise.all([
    studio ? null : loadRooms(renderer, small ? 256 : 512),
    studio ? null : loadDecals(renderer, tier.texture >= 1024 ? 512 : 256),
    foliage ? loadTrees() : null, studio ? null : loadStreet(),
    film ? loadHandPhotos(renderer) : loadBody(renderer), crowd.load(renderer), afloat.ready,
  ])
})())

/** Make sure there is a world around this place, starting a fresh one when it is far away. */
async function enter(p: LatLon) {
  const [url] = await Promise.all([studio ? '' : tiles(), pictures()])
  const country = countryAt(p.lat, p.lon)
  if (!world || haversine(world.frame.origin, p) > 15000 || world.country !== country) {
    const atlas = studio ? { surfaces: {}, openings: {} } : await loadCountry(renderer, country, small ? 256 : 512, tier.shopfront)
    world?.dispose()
    autoProbe.dispose(); autoProbe = new AutoProbe()
    probe?.dispose(); probe = probeSubject = undefined
    for (const plane of receivers) plane.dispose()
    receivers.clear()
    world = new World(new Frame(p), url, tier.range, tier.detail, country, atlas)
    scene.add(world.group)
    world.onSeats = (id, list) => (list ? crowd.setSeats(id, list) : crowd.dropSeats(id))
    // Buildings may be borrowed from a neighbour, people and animals are those of the place.
    const iso = isoAt(p.lat, p.lon)
    if (!studio) { setWaterPlace(iso, p.lat); afloat.setPlace(iso) }
    waterX = waterZ = Infinity
    void crowd.setPlace(iso, { lat: p.lat, lon: p.lon })
    fauna.setPlace(iso, country.code)
    traffic.setPlace(country, drivesOnLeft(p), p)
  }
  if (film) world.unlockScene()
  origin = p
  sky.set(p.lat, hour, indoor)
  const w = world
  roamer = new Roamer((x, z) => !studio && (w.solid(x, z) || traffic.hits(x, z)), others)
  landed = false
  seconds = 0
  trail = []
  shown.name = ''
  if (studio) {
    roamer.place({ x: 0, z: 0, heading: Math.PI, speed: 0 })
    w.group.visible = false
    landed = true; shapes(); $('veil').classList.add('away')
  }
}

/** Whoever is about and does not give way like air */
function* others(): Generator<Round> {
  for (const p of crowd.walkers.people) if (p.on && p.fade > 0.4) yield { x: p.x, z: p.z, r: 0.24 }
  for (const p of crowd.walkers.riders) if (p.on && p.fade > 0.4) yield { x: p.x, z: p.z, r: 0.45 }
  for (const b of fauna.inTheWay()) yield { x: b.x, z: b.z, r: b.id === 'cow' ? 0.75 : 0.28 }
}

/** Stand in the nearest street, at rest. */
function setDown(p: LatLon, w: World, r: Roamer) {
  const o = w.frame.toLocal(p), at = startAt(o.x, o.z, w.roads, w.solid, mode, drivesOnLeft(p))
  r.place(at)
  chase.yaw = prevHeading = at.heading
  // The jump to this place is not a movement.
  look.yaw = look.pitch = prevSpeed = yawRate = accel = 0
  ground = land.at(at.x, at.z)
  landed = true
  shapes()
  note('')
  $('veil').classList.add('away')
}

function setView(v: View) {
  view = v
  store.set('view', v)
  chase.yaw = prevHeading - (mode === 'ride' ? look.yaw : 0); look.pitch = 0; chase.dist = 0.8
  document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)))
  shapes(); resize()
}
/** Your own arms and legs are only there when you look through your own eyes. */
function shapes() { const own = landed && view === 'first'; runner.group.visible = own && mode === 'run'; cyclist.group.visible = own && mode === 'ride' }

/** Go to a place. `open` puts it into the address of the page, for passing it on. */
async function explore(p: LatLon, open: boolean) {
  landed = false; waited = 0; shapes()
  $('veil').classList.remove('away')
  await enter(p)
  history.replaceState(null, '', open ? `#${p.lat.toFixed(5)},${p.lon.toFixed(5)},${mode}` : location.pathname + location.search)
  store.set('place', `${p.lat.toFixed(5)},${p.lon.toFixed(5)},${mode}`)
}

/** Ask the device once where it is, and start there. Nothing follows it afterwards, and the address of the page does not tell. */
function here() {
  if (!('geolocation' in navigator)) return say('This browser does not offer location access.', true)
  if (!isSecureContext) return say('Browsers only share your location with pages opened over https or on localhost.', true)
  const btn = $<HTMLButtonElement>('here')
  btn.disabled = true
  say('Finding out where you are…')
  navigator.geolocation.getCurrentPosition(({ coords }) => { btn.disabled = false; void start({ lat: coords.latitude, lon: coords.longitude }, false) }, (e) => {
    btn.disabled = false
    say(e.code === 1 ? 'Location access is blocked. Allow it for this page in the browser, or type a place below.' : 'Your position is not available right now. Try again, or type a place below.', true)
  }, { enableHighAccuracy: true, maximumAge: 60000, timeout: 20000 })
}

/** Leave the start screen for a place in the world. */
async function start(p: LatLon, open = true) {
  say('')
  play()
  try { await explore(p, open) } catch (e) { $('open').click(); say((e as Error).message, true) }
}

/* ------------------------------------------------------------------- ui */

function say(text: string, bad = false) { $('msg').textContent = text; $('msg').classList.toggle('bad', bad) }
let noteUntil = 0
function note(text: string, secs = 6) { $('note').textContent = text; noteUntil = performance.now() + secs * 1000 }
/** A line about the controls that stays until it has served its purpose */
function tip(text: string) { $('tip').textContent = text; $('tip').hidden = !text }
function play() { $('panel').classList.add('away'); document.body.classList.add('playing'); (document.activeElement as HTMLElement | null)?.blur() }
function setMode(m: Mode) {
  mode = m
  shapes()
  document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)))
  $<HTMLInputElement>('target').max = String(TOP[m])
  pace = CRUISE[m]
}
function setHour(h: number) {
  hour = h
  $('hour-o').textContent = `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
  sky.set(origin.lat, h)
}

/** A second search that forgives other spellings; names of places before those of shops and streets. */
async function loosely(q: string): Promise<LatLon | null> {
  const r = await fetch(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(12000) }).catch(() => null)
  if (!r?.ok) return null
  const list = ((await r.json()).features ?? []) as { properties: { osm_key?: string }; geometry: { coordinates: [number, number] } }[], hit = list.find((f) => f.properties.osm_key === 'place') ?? list[0]
  return hit ? { lat: hit.geometry.coordinates[1], lon: hit.geometry.coordinates[0] } : null
}
$('go').addEventListener('submit', async (e) => {
  e.preventDefault()
  const q = $<HTMLInputElement>('where').value.trim()
  if (!q) return say('Type a place name or coordinates first.', true)
  const btn = document.querySelector<HTMLButtonElement>('#go button')!
  btn.disabled = true
  say('Looking it up…')
  try {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q)
    let p: LatLon
    if (m) {
      p = { lat: Number(m[1]), lon: Number(m[2]) }
      if (Math.abs(p.lat) > 85 || Math.abs(p.lon) > 180) throw new Error('Those coordinates are off the map. Use latitude, then longitude.')
    } else {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(12000) }).catch(() => null)
      if (!r?.ok) throw new Error('Place search is not answering. Coordinates like 52.3676, 4.8850 still work.')
      const j = await r.json()
      const at = j.length ? { lat: Number(j[0].lat), lon: Number(j[0].lon) } : await loosely(q)
      if (!at) throw new Error(`Nothing found for “${q}”. Try adding a city, or use coordinates.`)
      p = at
    }
    await start(p)
  } catch (err) { say((err as Error).message, true) } finally { btn.disabled = false }
})
$('here').addEventListener('click', here)
$('close').addEventListener('click', play)
$('open').addEventListener('click', () => { controls.release(); if (document.pointerLockElement) document.exitPointerLock(); $('close').hidden = !landed; $('panel').classList.remove('away'); document.body.classList.remove('playing'); $('where').focus() })
document.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode as Mode)))
$<HTMLInputElement>('hour').addEventListener('input', (e) => { setHour(Number((e.target as HTMLInputElement).value)); store.set('hour', String(hour)) })
$<HTMLInputElement>('bob').addEventListener('change', (e) => { bob = (e.target as HTMLInputElement).checked; store.set('bob', bob ? '1' : '0') })
$<HTMLInputElement>('target').addEventListener('input', (e) => { pace = Number((e.target as HTMLInputElement).value) })

document.querySelectorAll<HTMLElement>('[data-view]').forEach((b) => b.addEventListener('click', () => { setView(b.dataset.view as View); b.blur() }))

/* look: turning the view away from where the body points; yaw drifts back once you let go */
const look = { yaw: 0, pitch: 0, idle: 0 }
const chase = new Chase(Number(store.get('back')) || undefined)
const playing_ = () => document.body.classList.contains('playing')
const controls = new Controls($('view'), $('stick'), {
  playing: playing_,
  movable: () => landed,
  key(k) {
    if (k === 'escape') { if (landed && !$('panel').classList.contains('away')) play(); return false }
    if (!playing_()) return false
    if (k === 'v') setView(view === 'first' ? 'third' : 'first')
    else if (k === 'h') document.body.classList.toggle('bare')
    else if (k === '1' || k === '2') setMode(k === '1' ? 'run' : 'ride')
    else return false
    return true
  },
})
$('view').addEventListener('wheel', (e) => {
  if (view !== 'third' || !playing_()) return
  e.preventDefault()
  store.set('back', chase.zoom(Math.exp(e.deltaY * 0.0012)).toFixed(1))
}, { passive: false })
$<HTMLSelectElement>('quality').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value as Quality | 'auto'
  store.set('quality', v)
  auto = v === 'auto'
  applyQuality(auto ? fit : (v as Quality))
})

const chosen = { skin: 0, kit: 0 }
/** Round buttons to choose a colour from; the choice is remembered. */
function dots(id: string, key: 'skin' | 'kit', list: readonly { name: string }[], colour: (i: number) => string) {
  const box = document.createElement('div')
  box.className = 'dots'
  const choose = (i: number) => { setLook({ [key]: i }); chosen[key] = i; crowd.wear(LOOKS.kit[chosen.kit].main, LOOKS.skin[chosen.skin].tone); [...box.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))) }
  list.forEach((l, i) => {
    const b = document.createElement('button')
    b.type = 'button'; b.title = l.name; b.setAttribute('aria-label', l.name); b.style.background = colour(i)
    b.addEventListener('click', () => { choose(i); store.set(key, String(i)) })
    box.append(b)
  })
  choose(Math.min(list.length - 1, Number(store.get(key) ?? 0) || 0))
  $(id).append(box)
}
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`
dots('skins', 'skin', LOOKS.skin, (i) => hex(LOOKS.skin[i].tone))
dots('kits', 'kit', LOOKS.kit, (i) => `linear-gradient(120deg, ${hex(LOOKS.kit[i].main)} 50%, ${hex(LOOKS.kit[i].dark)} 50%)`)

/* ----------------------------------------------------------------- loop */

const shown = { name: '', t: 0, map: 0, clock: 0 }
let last = film ? 0 : performance.now(), prevHeading = 0, prevSpeed = 0, yawRate = 0, accel = 0
let mapTime = 0
let slow = 0, frames = 0, perfAt = last
const still: Pose = { x: 0, z: 0, heading: 0.6, speed: 0 }
const mmss = (s: number) => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), q = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${q}` : `${m}:${q}` }

function drive(dt: number): { pose: Pose; distance: number } {
  if (!world || !roamer) return { pose: still, distance: 0 }
  if (!landed) {
    // Enough of the map to know what is street and what is house
    const o = world.frame.toLocal(origin), enough = world.status.ready >= Math.min(4, world.status.ready + world.status.loading)
    if (enough && world.isReady(o.x, o.z)) {
      // Whatever one could bump into has to be there to be seen first; but nobody waits for that longer than some seconds.
      waited += dt
      world.copies.patience = 120
      if (world.copies.complete(CLOSE) || waited > 10) { world.copies.patience = 0; setDown(origin, world, roamer) }
    }
    if (!landed) return { pose: { ...still, ...o }, distance: 0 }
  }
  const go = controls.go, was = roamer.heading
  if (mode === 'run' && view === 'third') {
    // Seen from behind you walk where the stick points on the screen, and turn to face that way.
    const push = Math.min(1, Math.hypot(go.ahead, go.side))
    let along = 0
    if (push > 0.05) { const off = wrapPi(chase.yaw + Math.atan2(go.side, go.ahead) - roamer.heading); roamer.heading = wrapPi(roamer.heading + off * (1 - Math.exp(-dt * 11))); along = push * Math.max(0, Math.cos(off)) }
    roamer.update(dt, mode, { ahead: along, side: 0, sprint: go.sprint }, Math.max(0.8, pace))
  } else {
    // On the bike, looking somewhere with the mouse captured steers there
    const side = mode === 'ride' && view === 'first' && controls.locked ? Math.max(-1, Math.min(1, go.side - look.yaw * 1.5)) : go.side
    roamer.update(dt, mode, { ...go, side }, Math.max(0.8, pace))
    if (mode === 'ride' && view === 'first' && controls.locked) look.yaw += wrapPi(roamer.heading - was)
  }
  if (roamer.bump > 1.2) { jolt = Math.min(1, Math.max(jolt, roamer.bump / 6)); if (mode === 'ride' && roamer.bump > 2.5) note('You hit something. Back up with S.', 2) }
  return { pose: roamer, distance: roamer.distance }
}

/** How hard you just ran into something, 0..1, fading */
let jolt = 0
let manual = false
/** Height of the ground under you, eased over kerbs */
let ground = 0
function frame(ms: number) {
  requestAnimationFrame(frame)
  if (!manual) tick(ms)
}

function tick(ms: number, draw = true, filmTime?: number) {
  const dt = Math.min(0.1, (ms - last) / 1000), now = ms / 1000
  last = ms
  if (dt <= 0) return
  steer()
  const { pose, distance } = drive(dt)
  const fx = Math.sin(pose.heading), fz = -Math.cos(pose.heading)
  if (pose.speed > 0.2) { seconds += dt; if (seconds > 2.5 && !$('tip').hidden) tip('') }

  yawRate += (wrapPi(pose.heading - prevHeading) / dt - yawRate) * (1 - Math.exp(-dt * 5))
  accel += ((pose.speed - prevSpeed) / dt - accel) * (1 - Math.exp(-dt * 2.5))
  prevHeading = pose.heading; prevSpeed = pose.speed

  const step = land.at(pose.x, pose.z)
  ground += (step - ground) * (1 - Math.exp(-dt * (4 + pose.speed * 3)))
  player.position.set(pose.x, ground, pose.z)
  player.rotation.y = -pose.heading
  player.updateMatrixWorld()
  const free = view === 'first' && roamer
  const v = mode === 'run'
    ? runner.update(dt, pose.speed, now, bob ? 1 : 0, free ? { back: free.back, strafe: free.strafe } : undefined)
    : cyclist.update(dt, pose.speed, now, bob ? 1 : 0, accel, yawRate, sky.night)

  jolt *= Math.exp(-dt * 7)
  if (view === 'first' && !controls.dragging && (look.idle += dt) > 1.6 && pose.speed > 0.3 && !controls.locked) { const k = 1 - Math.exp(-dt * 2.2); look.yaw -= look.yaw * k; look.pitch -= look.pitch * k }
  if (view === 'first') {
    camera.position.set(v.x, v.y - jolt * 0.05, v.z - jolt * 0.05)
    camera.rotation.set((mode === 'ride' ? -0.23 : -0.12) + look.pitch + v.pitch - jolt * 0.06, look.yaw - Math.max(-0.28, Math.min(0.28, yawRate * 0.22)), -v.roll, 'YXZ')
    crowd.self(dt, null)
  } else if (landed && world) {
    const ride = mode === 'ride'
    look.idle = controls.dragging ? 0 : look.idle + dt
    chase.update(dt, camera, { x: pose.x, z: pose.z, heading: pose.heading, speed: pose.speed, ground, ride }, look.pitch, look.idle, jolt, world)
    crowd.self(dt, { x: pose.x, z: pose.z, y: ground, heading: pose.heading, speed: roamer?.back ? -pose.speed : pose.speed, ride, crank: cyclist.crank, lean: ride ? Math.max(-0.45, Math.min(0.45, (yawRate * pose.speed) / 9.81)) : 0, fade: chase.inside ? 0 : 1 })
  }
  const facing = view === 'first' ? pose.heading - look.yaw : chase.yaw

  env.uTime.value = filmTime ?? now
  if (world) {
    const w = world, k = Math.min(1, pose.speed / 4)
    camera.updateWorldMatrix(true, false)
    const e = camera.matrixWorld.elements
    w.eye.x = e[12]; w.eye.y = e[13]; w.eye.z = e[14]
    if (!studio) w.update(pose.x, pose.z, film ? (mapTime += dt) : now, fx * k, fz * k, facing)
    crowd.update(dt, filmTime ?? now, pose.x, pose.z, w.roads, w.solid, (x, z, r) => w.copies.bulky(x, z, r, true), traffic.cars)
    const clock = filmTime ?? now
    if (!studio) traffic.update(dt, clock, pose.x, pose.z, w.roads, (...a) => w.copies.near(...a), about(pose), (...a) => w.sight.hidesAt(...a), !landed, w.solid, (x, z, r) => w.copies.bulky(x, z, r))
    fauna.update(dt, clock, pose.x, pose.z, w.roads, (x, z) => w.cellAt(x, z), (x, z, r) => w.copies.bulky(x, z, r), traffic.cars, [...crowd.walkers.people, ...crowd.walkers.riders])
    if (!studio) {
      lawn(pose.x, pose.z, w)
    }
    lamps.update(dt, clock, sky.night, pose.x + Math.sin(facing) * 6, pose.z - Math.cos(facing) * 6,
      (x, z, r) => studio ? [] : w.lampsNear(x, z, r))
  }
  // Select local water properties on simulation ticks, including skipped
  // frames. Only the GPU wave and mirror passes depend on drawing a frame.
  const wet = !studio && world ? world.waterNear(pose.x, pose.z, 170) : null
  if (wet) {
    const cut = Math.hypot(pose.x - waterX, pose.z - waterZ) > 12
    settle(wet, cut ? 1 : 1 - Math.exp(-dt * .8))
    waterX = pose.x; waterZ = pose.z
  } else waterX = waterZ = Infinity
  advanceWaves(env.uTime.value, studio ? .4 : waterLook.rough.value)
  if (!studio && world) {
    const w = world
    afloat.update(dt, pose.x, pose.z, env.uTime.value, (x, z) => w.cellAt(x, z) === Cell.Water)
  }
  ripples.step(dt)
  if (draw) try {
    // Newly built props can allocate more cells after the initial images
    // decoded. Commit the sheet before *any* camera sees this film frame.
    if (film) flushSheet()
    renderer.info.reset()
    world?.culling.reset()
    // The local reflection cube can see the canal too. Generate the current
    // surface before the first capture, even immediately after a camera cut.
    if (wet) stir(renderer)
    if (film && !scene.environment) {
      // On a cold film stage the first capture can bake a black environment
      // and miss the first cascade of shadows. Prime the actual colour/depth
      // targets before baking. This draws the same pose without advancing
      // the film, and the preview cannot lock the exposure meter.
      pipeline.render(scene, camera, tier, 0, false)
    }
    // Drawing every shadow again costs up to a third of a frame. Every other one will do, except while the view swings round.
    const swing = Math.abs(Math.sin((facing - shadeFacing) / 2)) > 0.012 || Math.hypot(pose.x - shadeX, pose.z - shadeZ) > 0.6
    renderer.shadowMap.autoUpdate = false
    if (film || swing || quality === 'ultra' || ++shadeAge >= 2) { renderer.shadowMap.needsUpdate = true; shadeAge = 0; shadeFacing = facing; shadeX = pose.x; shadeZ = pose.z }
    sky.bake(renderer)
    autoProbe.update(renderer, scene, camera, filmTime ?? now, probe || quality === 'low' ? 0 : lighting.uReflections.value, film)
    if (probe) probe.update(renderer, scene, camera, probePoint, probeStrength, probeSubject)
    for (const plane of receivers) plane.update(renderer, scene, camera)
    if (wet && tier.mirror) {
      mirror ??= new Mirror(Math.round(renderer.domElement.width * tier.mirror), Math.round(renderer.domElement.height * tier.mirror), tier.samples)
      mirror.update(renderer, scene, camera, world!.under)
    }
    if (!studio && world && env.uWetness.value > 0 && quality !== 'low') {
      roadMirror ??= new Mirror(Math.ceil(renderer.domElement.width / 2), Math.ceil(renderer.domElement.height / 2), 0, true)
      roadMirror.update(renderer, scene, camera, world.under)
    } else if (roadMirror) { roadMirror.dispose(); roadMirror = null }
    // The sun fits both cascades to the camera. Only an unchanged set with
    // the same lens, pose, light and depth inputs can use the previous atlas.
    if (studio && renderer.shadowMap.enabled && renderer.shadowMap.type === THREE.PCFShadowMap) {
      renderer.shadowMap.needsUpdate = !staticShadows.canReuse(scene,camera,sky.sun)
    } else staticShadows.reset()
    pipeline.render(scene, camera, tier, scale < 1 ? 0.12 : 0, manual && landed)
  } catch (error) {
    staticShadows.reset()
    throw error
  } finally {
    // Three skips onAfterRender if a render or a material callback throws.
    if (film) world?.culling.restore()
  }
  if (!studio) hud(ms, pose, distance)
  if (!film) tune(ms, dt)
}


/** Everybody a driver has to stop for */
function* about(me: { x: number; z: number }) {
  yield me
  for (const p of crowd.walkers.people) if (p.on) yield p
  for (const p of crowd.walkers.riders) if (p.on) yield p
  yield* fauna.inTheWay()
}

/** Blades of grass, as dense as the quality allows; sown again when the ground around you has just loaded. */
function lawn(x: number, z: number, w: World) {
  if (grown !== tier.grass) {
    grass?.mesh.removeFromParent(); grass?.dispose()
    grass = tier.grass ? new GrassField(tier.grass) : null
    if (grass) scene.add(grass.mesh)
    grown = tier.grass
  }
  if (!grass) return
  if (sown !== w.ground) { sown = w.ground; grass.refresh() }
  grass.update(x, z, (gx, gz) => w.cellAt(gx, gz) === Cell.Grass)
}

/** Turn view movement into turning the body (on foot) or only the head. */
function steer() {
  const d = controls.turn()
  if (!d.x && !d.y) return
  const k = (camera.fov * Math.PI) / 180 / innerHeight * (controls.locked ? 0.9 : 1)
  look.idle = 0
  look.pitch = Math.max(-1.25, Math.min(1.2, look.pitch + (controls.locked ? -d.y : d.y) * k))
  const by = (controls.locked ? d.x : -d.x) * k
  if (view === 'third') chase.yaw = wrapPi(chase.yaw + by)
  else if (mode === 'run' && roamer) roamer.heading = wrapPi(roamer.heading + by)
  else look.yaw = Math.max(-2.7, Math.min(2.7, look.yaw - by))
}

/** Trade resolution, then effects, for smoothness on slower machines. */
function tune(ms: number, dt: number) {
  frames++
  if (dt > 0.028) slow++
  if (ms - perfAt < 2500) return
  if (auto && frames > 5 && slow / frames > 0.55 && !document.hidden && !world?.status.loading) {
    const least = quality === 'low' ? 0.6 : 0.85
    if (scale > least) { scale = Math.max(least, scale * 0.82); resize() }
    else if (quality !== 'low') applyQuality(quality === 'ultra' ? 'high' : quality === 'high' ? 'medium' : 'low')
  }
  frames = slow = 0; perfAt = ms
}

function hud(ms: number, pose: Pose, distance: number) {
  if (!world) return
  if (ms - shown.map > 90) {
    shown.map = ms
    const n = trail.length
    if (pose.speed > 0.2 && (!n || Math.hypot(trail[n - 2] - pose.x, trail[n - 1] - pose.z) > 4)) trail.push(pose.x, pose.z)
    if (trail.length > 4000) trail.splice(0, 800)
    drawMap($<HTMLCanvasElement>('map').getContext('2d')!, world.roads, pose.x, pose.z, pose.heading, trail, mode === 'ride' ? 210 : 140)
  }
  if (ms - shown.t < 220) return
  shown.t = ms
  const run = mode === 'run', v = pose.speed
  if (run) {
    const p = v > 0.6 ? 1000 / v : 0
    $('s-speed').textContent = p ? mmss(p) : '–'
    $('s-unit').textContent = 'min/km'
  } else { $('s-speed').textContent = (v * 3.6).toFixed(1); $('s-unit').textContent = 'km/h' }
  const cad = run ? runner.cadence : cyclist.cadence
  $('s-dist').textContent = `${(distance / 1000).toFixed(2)} km`
  $('s-time').textContent = mmss(seconds)
  $('s-cadl').textContent = run ? 'Steps/min' : 'Cadence'
  $('s-cad').textContent = String(Math.round(cad))
  const clock = `${Math.floor(hour) % 24}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`
  ;(run ? runner : cyclist).show({ speed: v, distance, seconds, cadence: cad, clock })

  const name = world.roads.streetName(pose.x, pose.z)
  if (name && name !== shown.name) {
    shown.name = name
    const el = $('plate')
    el.hidden = false
    el.firstElementChild!.textContent = name
    el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap')
  }

  const g = world.frame.toGeo(pose.x, pose.z)
  $('gps').textContent = `${g.lat.toFixed(5)}, ${g.lon.toFixed(5)}`
  const s = world.status
  $('world').textContent = !world ? '' : s.error ? `Map tiles are not loading (${s.error}), retrying` : s.ready === 0 ? 'Building the streets around you…'
    : `${s.buildings.toLocaleString('en')} buildings${s.detail === 'busy' ? ', tree and lamp server busy, retrying' : s.detail === 'loading' ? ', adding trees and lamps…' : ''}`

  const el = $<HTMLInputElement>('target')
  if (document.activeElement !== el || !el.matches(':active')) el.value = String(pace)
  $('pace-l').textContent = run ? (pace > 2.2 ? `Running ${mmss(1000 / pace)} min/km` : `Walking ${(pace * 3.6).toFixed(1)} km/h`) : `Up to ${(pace * 3.6).toFixed(0)} km/h`
  if (performance.now() > noteUntil && $('note').textContent) $('note').textContent = ''
}

/* ---------------------------------------------------------------- start */

{
  const m = /^#(-?[\d.]+),(-?[\d.]+)(?:,(run|ride))?/.exec(location.hash)
  if (m?.[3]) setMode(m[3] as Mode)
  else setMode('ride')
  $<HTMLInputElement>('hour').value = String(hour)
  $<HTMLInputElement>('bob').checked = bob
  setHour(hour)
  setView(view)
  void document.fonts?.load('600 20px Overpass')
  $<HTMLSelectElement>('quality').value = asked
  // Where to begin is asked, never assumed. A link or the last visit only adds one more choice.
  const past = /^(-?[\d.]+),(-?[\d.]+),(run|ride)$/.exec(store.get('place') ?? ''), known = m ?? past
  if (!m && past) setMode(past[3] as Mode)
  const at = known && { lat: Number(known[1]), lon: Number(known[2]) }
  $('again').hidden = !at
  $('again').textContent = m ? 'Go to the place in this link' : 'Go on where I was'
  if (at) $('again').addEventListener('click', () => void start(at))
  tip(matchMedia('(pointer: coarse)').matches ? 'Drag on the left to move, on the right to look around' : 'W A S D to move, Shift to go faster, click to look with the mouse, V to see yourself')
  // Textures are needed everywhere, so they can load while you choose.
  void pictures()
  if (debug && at) void start(at)
  if (!film) requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame) })
  if (debug) Object.assign(window, { gt: {
    get culling() { return world?.culling },
    prepareProps: studio ? prepareProps : undefined,
    attachLamp(id: LampId, object: THREE.Object3D) {
      const sources = lampLight(id)
      if (sources) lamps.attach(object, sources)
    },
    attachBulb(object: THREE.Object3D) {
      // Imported lantern origins differ. Locate the luminous element on the
      // actual mesh, before the enclosing group is turned or scaled.
      object.traverse(part => {
        if (!(part as THREE.Mesh).isMesh) return
        const { geometry, material } = part as THREE.Mesh
        if (Array.isArray(material) || !/_bulb$/.test(material.name)) return
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        const centre = geometry.boundingBox!.getCenter(new THREE.Vector3())
        const { x, y, z } = object.worldToLocal(part.localToWorld(centre))
        lamps.attach(object, [{ x, y, z, color:0xffc27a, power:.82 }])
      })
    },
    surfaceInputs: { noise: env.uNoise, wetness: env.uWetness, night: env.uNight,
      anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) },
    chamfer,
    lighting(mode: 'studio' | 'daylight') {
      if (!studio || indoor === (mode === 'studio')) return
      indoor = mode === 'studio'
      sky.set(origin.lat, hour, indoor)
    },
    areaLight(colour: number, lumens: number, width: number, height: number) {
      // Initialise the lookup textures in the same Three instance as WebGLRenderer.
      if (!areaReady) { RectAreaLightUniformsLib.init(); areaReady = true }
      const source = new THREE.RectAreaLight(colour, 1, width, height)
      source.power = lumens
      return source
    },
    // Let streaming and its retry timers progress independently of actors,
    // traffic and animation clocks. Called only between takes or before setup.
    prepareMap(cam?: { x: number; y: number; z: number; tx: number; tz: number }) {
      if (!film || studio || !world || !roamer) return
      const { x, z } = cam ?? world.frame.toLocal(origin)
      const yaw = cam ? Math.atan2(cam.tx - x, z - cam.tz) : still.heading
      Object.assign(world.eye, { x, z, y: cam?.y ?? 1.6 })
      world.update(x, z, mapTime += 1 / 30, 0, 0, yaw)
      if (!landed) drive(1 / 30)
    },
    lockScene() {
      if (!film || !landed || !world) return false
      world.lockScene()
      return true
    },
    unlockScene() { if (film) world?.unlockScene() },
    lens(focus: number, aperture: number) { pipeline.focus = focus; pipeline.aperture = aperture },
    weather(wetness: number, wind: number) {
      env.uWetness.value = THREE.MathUtils.clamp(wetness, 0, 1)
      env.uWind.value = THREE.MathUtils.clamp(wind, 0, 2)
    },
    resetExposure(gain?: number) { pipeline.resetExposure(gain) },
    waves: configureWaves,
    effects(options: Effects) {
      sky.direct(options)
      waterLook.rain.value = effectValue(options, 'waterRain')
      sky.setShadowSoftness(configureEffects(options, studio, env.uWetness.value))
    },
    planar(...args: [number, number, number, number, number, number, number, number, number, number]) {
      const plane = new PlanarSurface(scene, ...args)
      receivers.add(plane)
      return { dispose() { receivers.delete(plane); plane.dispose() } }
    },
    reflect(x: number, y: number, z: number, strength: number, subject?: THREE.Object3D) {
      if (strength <= 0) { probe?.dispose(); probe = probeSubject = undefined; return }
      probe ??= new ReflectionProbe()
      probePoint.set(x, y, z); probeStrength = strength; probeSubject = subject
    },
    landmarks: LANDMARKS, get world() { return world }, runner, cyclist, look, controls, scene, get roamer() { return roamer }, setView, orbit: chase, get view() { return view }, get landed() { return landed }, sky, get tier() { return tier }, crowd, traffic, fauna, set quality(q: Quality) { auto = false; applyQuality(q) }, step(dt: number, draw = true, filmTime?: number) { manual = true; tick(last + dt * 1000, draw, filmTime) }, renderer, camera, setHour, setMode, get speed() { return prevSpeed } } })
}
