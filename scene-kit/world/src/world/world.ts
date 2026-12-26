import * as THREE from 'three'
import { drivesOnLeft, type Frame } from '../geo'
import { SEATS, catalogFor } from '../meshes/catalog'
import type { LampId } from '../meshes/ids'
import { lampLight } from '../meshes/street'
import { Copies } from './copies'
import { decalMesh } from './decals'
import { facade, facadeParts, grime } from './facade'
import type { Country } from './looks/types'
import { isoAt } from './looks/where'
import type { LampSpot } from './lamps'
import { STEP, type KerbData } from './kerbs'
import { depthCell, groundDepthGrid } from './ground-depth'
import { open } from '../textures/openings'
import { dryAt } from './details/trades'
import { land } from './land'
import * as mat from './materials'
import { env } from './materials'
import { Roads } from './roads'
import { CELLS, Cell, SQUARES, poolDistanceSq } from './shapes'
import type { ShoreData } from './shore'
import { Sight, reach, type Walls } from './sight'
import { FilmVisibility } from './visibility'
import type { Atlas, ChunkData, DetailData, FacadePart, Facades, Flat, Placed, Req, Res, Sign, SmallWork, Solid, Wet } from './types'
import { upkeepAt } from './upkeep'
import { LEVEL, lap, quay, water } from './water'
import { swellGrid } from './swell'
import OsmWorker from './worker?worker&inline'

/** Ground layers are painted back to front without depth testing, so flat surfaces can never flicker. */
const enum Order { Base = 0, Apron, Cover, Mask, Below, Lap, Walk, Road, Marks, Cut, Low, LowMarks, Crossing, Depth, Quay, Solid = 20 }

interface Chunk { id: string; cx: number; cy: number; x: number; z: number; state: 'loading' | 'ready' | 'failed'; group?: THREE.Group; rise?: THREE.Object3D; /** Small work on the buildings by square; null while it is being made */ small: Map<number, THREE.Mesh[] | null>; /** Words over the shops of those squares */ words: Map<number, THREE.Mesh>; wet?: Wet; up?: THREE.Group; born: number; cells?: Uint8Array; pools: Float32Array[]; /** Outer walls, and everything of the buildings that is drawn */ walls?: Float32Array; shell: THREE.Mesh[]; retryAt: number; tries: number }
interface Detail { id: string; x: number; z: number; state: 'queued' | 'loading' | 'ready'; group?: THREE.Group; trees: number; lamps: number; placed: Placed[]; tries: number; retryAt: number }

export interface WorldStatus { ready: number; loading: number; buildings: number; detail: 'off' | 'loading' | 'ready' | 'busy'; error: string }

/** Is one of a survey's things within r metres? */
function near(d: Detail, prefix: string, r: number) {
  const cells = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / r)},${Math.floor(z / r)}`
  for (const p of d.placed) if (p.id.startsWith(prefix)) for (let i = 0; i < p.list.length; i += 5) {
    const x = d.x + p.list[i], z = d.z + p.list[i + 1], k = key(x, z), l = cells.get(k)
    l ? l.push(x, z) : cells.set(k, [x, z])
  }
  return (x: number, z: number) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = cells.get(key(x + i * r, z + j * r)); if (l) for (let q = 0; q < l.length; q += 2) if (Math.hypot(l[q] - x, l[q + 1] - z) < r) return true }
    return false
  }
}

/** Metres the camera keeps from parked vehicles and trunks */
const ROOM = 0.3
/** Metres within which the small work on buildings throws a shadow */
const CAST = 18
const easeOut = (t: number) => 1 - (1 - t) ** 3

export class World {
  readonly culling = new FilmVisibility()
  readonly group = new THREE.Group()
  readonly roads = new Roads()
  readonly status: WorldStatus = { ready: 0, loading: 0, buildings: 0, detail: 'off', error: '' }
  /** Several builders side by side fill the view sooner; each keeps to itself. */
  private workers: { worker: Worker; busy: number }[]
  private chunks = new Map<string, Chunk>()
  private details = new Map<string, Detail>()
  private detailBusy = false
  /** While filming, hold replies from requests already in flight. No new requests are sent. */
  private deferred?: Res[]
  private counts = new Map<string, number>()
  private base: THREE.Mesh
  private floor: THREE.Mesh
  private lowFloor: THREE.Mesh
  private waterSurface?: THREE.Mesh
  readonly copies: Copies
  /** Ground that must not show in water reflections, because it is painted before the water */
  readonly under: THREE.Object3D[] = []
  private now = 0
  private x = 0; private z = 0
  /** Told about places to sit as they come and go: x, z, heading, height for each */
  onSeats?: (owner: string, list: number[] | null) => void
  /** Goes up whenever the ground close to the viewer has changed */
  ground = 0

  constructor(readonly frame: Frame, tileUrl: string, public range: number, private near: number, readonly country: Country, atlas: Atlas) {
    const count = tileUrl ? Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 3)) : 0
    this.workers = Array.from({ length: count }, () => ({ worker: new OsmWorker(), busy: 0 }))
    const left = drivesOnLeft(frame.origin), iso = isoAt(frame.origin.lat, frame.origin.lon)
    open.uDry.value = dryAt(iso) ? 1 : 0
    grime.value = upkeepAt(iso, country.code, frame.origin.lat, frame.origin.lon).walls
    for (const w of this.workers) {
      w.worker.onmessage = (e: MessageEvent<Res>) => { w.busy--; this.receive(e.data) }
      w.worker.onerror = (e) => { this.status.error = e.message || 'the world builder could not start in this browser' }
      w.worker.postMessage({ type: 'init', tileUrl, scale: frame.scale, lat: frame.origin.lat, iso, country, atlas, left } satisfies Req)
    }
    const lat = Math.abs(frame.origin.lat), S = 3000
    const c = new THREE.Color(lat > 15 && lat < 32 ? 0x9a9160 : 0x64783f)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-S, 0, -S, S, 0, -S, S, 0, S, -S, 0, S], 3))
    g.setAttribute('guv', new THREE.Float32BufferAttribute([-S, -S, S, -S, S, S, -S, S], 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [Math.sqrt(c.r), Math.sqrt(c.g), Math.sqrt(c.b)]), 3))
    g.setAttribute('kind', new THREE.Float32BufferAttribute([4, 4, 4, 4], 1))
    g.setIndex([0, 2, 1, 0, 3, 2])
    this.base = new THREE.Mesh(g, mat.ground)
    this.base.renderOrder = Order.Base
    this.base.receiveShadow = true
    // Clipping kilometre-wide triangles at the near plane can put the depth
    // surface above a 4 mm kerb. Keep short triangles around the viewer and
    // stretch only the distant ones. Both stencil passes share every edge.
    const depth = groundDepthGrid(S)
    this.floor = new THREE.Mesh(depth, mat.groundDepth)
    this.floor.renderOrder = Order.Depth
    this.lowFloor = new THREE.Mesh(depth, mat.lowDepth)
    this.lowFloor.position.y = -STEP
    this.lowFloor.renderOrder = Order.Depth
    this.base.frustumCulled = this.floor.frustumCulled = this.lowFloor.frustumCulled = false
    this.under.push(this.base)
    this.copies = new Copies(catalogFor(country), range)
    land.at = this.level
    this.group.add(this.base, this.floor, this.lowFloor, this.copies.group)
  }

  /** What is on the ground here? Unknown until its block has loaded. */
  cellAt(x: number, z: number): Cell | -1 { const c = this.raw(x, z); return c < 0 ? -1 : c & 7 }
  /** How high the ground is: carriageways lie a step below everything else. */
  level = (x: number, z: number) => { const c = this.raw(x, z); return c > 0 && c & Cell.Low ? -STEP : 0 }
  private raw(x: number, z: number): number {
    const { cx, cy } = this.frame.chunkAt(x, z), c = this.chunks.get(`${cx}/${cy}`)
    if (!c?.cells) return -1
    const k = CELLS / this.frame.chunkSize
    return c.cells[Math.min(CELLS - 1, Math.floor((z - c.z) * k)) * CELLS + Math.min(CELLS - 1, Math.floor((x - c.x) * k))]
  }
  /** Walls, water, parked cars, trunks, and whatever has not loaded yet */
  solid = (x: number, z: number) => { const c = this.cellAt(x, z); return c === Cell.Solid || c === Cell.Water || c === -1 }
  /** A camera can fly over water, although a pedestrian cannot walk on it. */
  cameraBlocked(x: number, y: number, z: number) {
    const c = this.cellAt(x, z)
    return c === Cell.Solid || c === -1 || (c === Cell.Water && y <= LEVEL)
  }
  /** Light sources of the street lamps in view range, in world metres. */
  lampsNear(x: number, z: number, r: number) {
    const out: LampSpot[] = []
    this.copies.near('lamp-', x, z, r, (id, px, pz, yaw) => { for (const l of lampLight(id as LampId)) out.push({ x: px + l.x * Math.cos(yaw) + l.z * Math.sin(yaw), y: l.y, z: pz - l.x * Math.sin(yaw) + l.z * Math.cos(yaw), color: l.color, power: l.power }) })
    return out
  }
  /** The kind of water close enough to be worth a reflection, if any */
  waterNear(x: number, z: number, r: number): Wet | null {
    let best = r*r, kind: Wet | null = null
    for (const c of this.chunks.values()) {
      if (!c.pools.length || x+r < c.x || z+r < c.z || x-r > c.x+this.frame.chunkSize || z-r > c.z+this.frame.chunkSize) continue
      for (const p of c.pools) {
        const d = poolDistanceSq(p, x-c.x, z-c.z)
        if (d < best) { best = d; kind = c.wet ?? 'pond' }
      }
    }
    return kind
  }

  reach(range: number, near: number) { this.range = this.copies.range = range; this.near = near }

  lockScene() {
    if (this.deferred) return
    this.copies.snapshot(this.eye.x, this.eye.z)
    for (const c of this.chunks.values()) if (c.rise) { c.rise.scale.y = 1; c.rise = undefined }
    this.deferred = []
    this.changes++
    this.look()
    this.culling.lock(this.group,this.copies.group,this.views())
  }

  unlockScene() {
    const pending = this.deferred
    if (!pending) return
    this.culling.clear()
    this.deferred = undefined
    this.changes++
    for (const reply of pending) this.receive(reply)
  }

  /** To whoever has least to do; the surveyed detail always goes to the same one, which keeps to one request at a time. */
  private send(r: Req) {
    const w = r.type === 'detail' ? this.workers[0] : this.workers.reduce((a, b) => (b.busy < a.busy ? b : a))
    w.busy++
    w.worker.postMessage(r)
  }

  /** Load what is near, drop what is far. */
  update(x: number, z: number, now: number, fx: number, fz: number, yaw: number) {
    this.now = now; this.x = x; this.z = z
    this.floor.position.x = this.lowFloor.position.x = Math.round(this.eye.x / depthCell) * depthCell
    this.floor.position.z = this.lowFloor.position.z = Math.round(this.eye.z / depthCell) * depthCell
    if (this.waterSurface) this.waterSurface.position.set(Math.round(this.eye.x*4)/4, LEVEL, Math.round(this.eye.z*4)/4)
    if (this.deferred) {
      // Moving actors still need the current skyline, even with street geometry fixed.
      this.sight.update(this.eye.x, this.eye.y, this.eye.z, this.views(), this.changes)
      return
    }
    this.look()
    this.copies.update(x, z, yaw, this.sight)
    const S = this.frame.chunkSize
    // Look a little ahead so chunks are ready before you reach them.
    const px = x + fx * S * 0.35, pz = z + fz * S * 0.35
    const gap = (c: { x: number; z: number }, size: number) => Math.hypot(Math.max(c.x - px, 0, px - c.x - size), Math.max(c.z - pz, 0, pz - c.z - size))
    const n = Math.ceil(this.range / S), at = this.frame.chunkAt(px, pz)
    const want: { id: string; cx: number; cy: number; x: number; z: number; d: number }[] = []
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const cx = at.cx + i, cy = at.cy + j, o = this.frame.tileOrigin(16, cx, cy), d = gap(o, S)
      if (d < this.range) want.push({ id: `${cx}/${cy}`, cx, cy, ...o, d })
    }
    want.sort((a, b) => a.d - b.d)
    let inflight = 0
    for (const c of this.chunks.values()) if (c.state === 'loading') inflight++
    for (const w of want) {
      const c = this.chunks.get(w.id)
      if (c && !(c.state === 'failed' && now > c.retryAt)) continue
      if (inflight >= this.workers.length * 2) break
      inflight++
      this.chunks.set(w.id, { id: w.id, cx: w.cx, cy: w.cy, x: w.x, z: w.z, state: 'loading', born: 0, small: new Map(), words: new Map(), shell: [], pools: [], retryAt: 0, tries: c?.tries ?? 0 })
      this.send({ type: 'chunk', id: w.id, cx: w.cx, cy: w.cy, small: this.closeUp(this.chunks.get(w.id)!, x, z) })
    }
    for (const c of this.chunks.values()) {
      if (c.state !== 'loading' && gap(c, S) > this.range + S * 0.7) { this.drop(c); continue }
      if (c.state === 'ready') { const small = this.closeUp(c, x, z); if (small.length) this.send({ type: 'small', id: c.id, cx: c.cx, cy: c.cy, small }) }
      if (c.rise) {
        c.born ||= now
        const t = Math.min(1, (now - c.born) / 1.1)
        c.rise.scale.y = Math.max(0.001, easeOut(t))
        if (t >= 1) c.rise = undefined
      }
    }
    this.updateDetail(px, pz, now)
    const st = this.status
    st.ready = [...this.chunks.values()].filter((c) => c.state === 'ready').length
    st.loading = inflight
    st.buildings = 0
    for (const v of this.counts.values()) st.buildings += v
  }

  /** Small work on buildings: ask for what comes near, forget what is far away. */
  private closeUp(c: Chunk, x: number, z: number) {
    const q = this.frame.chunkSize / SQUARES, want: number[] = []
    for (let k = 0; k < SQUARES * SQUARES; k++) {
      const x0 = c.x + (k % SQUARES) * q, z0 = c.z + Math.floor(k / SQUARES) * q, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - q), Math.max(z0 - z, 0, z - z0 - q)), has = c.small.get(k)
      if (d < this.near && has === undefined) { want.push(k); c.small.set(k, null) }
      if (d > this.near + 60 && has) { for (const m of has) { m.geometry.dispose(); m.removeFromParent() } c.small.delete(k); this.free(c.words.get(k)); c.words.get(k)?.removeFromParent(); c.words.delete(k) }
    }
    return want
  }
  private buildings(f: Facades, up: THREE.Object3D) {
    return facadeParts(f).map((geo) => {
      const mesh = new THREE.Mesh(geo, facade)
      mesh.renderOrder = Order.Solid
      mesh.castShadow = mesh.receiveShadow = true
      // What hides behind other houses is left out of the picture, yet may still throw its shadow into it.
      const { start, count } = geo.userData as FacadePart
      mesh.onBeforeRender = () => geo.setDrawRange(start, mesh.userData.hidden ? 0 : count)
      mesh.onBeforeShadow = () => geo.setDrawRange(start, count)
      up.add(mesh)
      return mesh
    })
  }
  /** What can be seen from the eye; `eye` is set before every update. */
  readonly sight = new Sight()
  readonly eye = { x: 0, y: 1.6, z: 0 }
  /** Parts of buildings in reach, and how many of them are hidden behind others */
  seen = { parts: 0, hidden: 0 }
  /** Counts up whenever walls or parts of buildings come or go */
  private changes = 0
  private *views(): Generator<Walls> { const size = this.frame.chunkSize; for (const c of this.chunks.values()) if (c.walls) yield { x: c.x, z: c.z, size, walls: c.walls } }
  /** How far a line gets before it meets a house, 0..1 */
  sightline(x: number, y: number, z: number, tx: number, ty: number, tz: number) { return reach(this.views(), x, y, z, tx, ty, tz) }
  /** The same for trunks, parked vehicles and whatever else is too big to look through */
  clearance(x: number, y: number, z: number, tx: number, ty: number, tz: number) {
    const dx = tx - x, dy = ty - y, dz = tz - z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15))
    let best = 1
    for (const b of this.copies.bulky(x, z, Math.hypot(dx, dz) + 4)) {
      for (let i = 1; i <= n && i / n < best; i++) {
        const t = i / n, ox = x + dx * t - b.x, oz = z + dz * t - b.z
        if (y + dy * t < b.top && Math.abs(ox * b.cos - oz * b.sin) < b.half[0] + ROOM && Math.abs(ox * b.sin + oz * b.cos) < b.half[1] + ROOM) best = t
      }
    }
    return best
  }
  /** Sort out which parts of the buildings are worth drawing, and which of them only for their shadow. */
  private look() {
    const { x, y, z } = this.eye
    if (!this.sight.update(x, y, z, this.views(), this.changes)) return
    // The lower the sun, the further a shadow reaches.
    const long = Math.min(9, Math.hypot(env.uSunDir.value.x, env.uSunDir.value.z) / Math.max(0.1, env.uSunDir.value.y)), seen = { parts: 0, hidden: 0 }
    const sort = (c: Chunk, m: THREE.Mesh, small: boolean) => {
      const [x0, z0, x1, z1, top] = (m.geometry.userData as FacadePart).box, d = Math.hypot(Math.max(c.x + x0 - x, 0, x - c.x - x1), Math.max(c.z + z0 - z, 0, z - c.z - z1))
      const hidden = !this.deferred && this.sight.hides(c.x + x0, c.z + z0, c.x + x1, c.z + z1, top), shadow = small ? d < CAST : d < (hidden ? Math.min(90, top * long + 8) : 1e9)
      m.userData.hidden = hidden; m.castShadow = shadow; m.visible = !hidden || shadow
      seen.parts++; if (hidden) seen.hidden++
    }
    for (const c of this.chunks.values()) { for (const m of c.shell) sort(c, m, false); for (const l of c.small.values()) for (const m of l ?? []) sort(c, m, true) }
    this.seen = seen
  }
  private addSmall(c: Chunk, list: SmallWork[]) {
    for (const { cell, f, signs } of list) if (c.small.get(cell) === null) {
      c.small.set(cell, this.buildings(f, c.up!)); this.changes++
      if (signs.length) { const m = signMesh(signs); c.words.set(cell, m); c.up!.add(m) }
    }
  }

  isReady(x: number, z: number) {
    const { cx, cy } = this.frame.chunkAt(x, z)
    return this.chunks.get(`${cx}/${cy}`)?.state === 'ready'
  }

  private updateDetail(px: number, pz: number, now: number) {
    const S = this.frame.chunkSize * 2, n = 2
    const at = this.frame.chunkAt(px, pz), tx = at.cx >> 1, ty = at.cy >> 1
    const reach = Math.min(this.range, 330)
    const near: { d: number; id: string; tx: number; ty: number; x: number; z: number }[] = []
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const o = this.frame.tileOrigin(15, tx + i, ty + j)
      const d = Math.hypot(Math.max(o.x - px, 0, px - o.x - S), Math.max(o.z - pz, 0, pz - o.z - S))
      if (d < reach) near.push({ d, id: `${tx + i}/${ty + j}`, tx: tx + i, ty: ty + j, ...o })
    }
    near.sort((a, b) => a.d - b.d)
    for (const w of near) if (!this.details.has(w.id)) this.details.set(w.id, { id: w.id, x: w.x, z: w.z, state: 'queued', trees: 0, lamps: 0, placed: [], tries: 0, retryAt: 0 })
    for (const d of this.details.values()) {
      const gap = Math.hypot(Math.max(d.x - px, 0, px - d.x - S), Math.max(d.z - pz, 0, pz - d.z - S))
      if (d.state !== 'loading' && gap > this.range + S) { this.free(d.group); this.copies.remove(`d${d.id}`); this.onSeats?.(`d${d.id}`, null); this.details.delete(d.id); this.resettle(d.id) }
    }
    if (!this.detailBusy && this.status.ready > 0) {
      const next = near.map((w) => ({ w, d: this.details.get(w.id)! })).find(({ d }) => d.state === 'queued' && now >= d.retryAt)
      if (next) {
        next.d.state = 'loading'
        this.detailBusy = true
        this.send({ type: 'detail', id: next.w.id, tx: next.w.tx, ty: next.w.ty })
      }
    }
    const here = near[0] && this.details.get(near[0].id)
    this.status.detail = !here ? 'off' : here.state === 'ready' ? 'ready' : here.tries > 0 ? 'busy' : 'loading'
  }

  private receive(m: Res) {
    if (this.deferred) { this.deferred.push(m); return }
    if (m.type === 'chunk') {
      const c = this.chunks.get(m.id)
      if (!c) return
      c.state = 'ready'
      this.status.error = ''
      this.build(c, m.data)
    } else if (m.type === 'small') {
      const c = this.chunks.get(m.id)
      if (c?.state === 'ready') this.addSmall(c, m.data)
    } else if (m.type === 'detail') {
      this.detailBusy = false
      const d = this.details.get(m.id)
      if (!d) return
      d.state = 'ready'
      this.buildDetail(d, m.data)
    } else if (m.for === 'chunk') {
      const c = this.chunks.get(m.id)
      if (c) { c.state = 'failed'; c.tries++; c.retryAt = this.now + Math.min(60, 3 * 2 ** c.tries) }
      this.status.error = m.message
    } else if (m.for === 'small') {
      const c = this.chunks.get(m.id)
      if (c) for (const k of m.small ?? []) c.small.delete(k)
    } else {
      this.detailBusy = false
      const d = this.details.get(m.id)
      if (d) { d.state = 'queued'; d.tries++; d.retryAt = this.now + Math.min(180, 12 * 2 ** d.tries) }
    }
  }

  private seats(owner: string, placed: Placed[], ox: number, oz: number) {
    const out: number[] = []
    for (const p of placed) for (const [sx, sz, turn, height] of SEATS[p.id] ?? []) for (let i = 0; i < p.list.length; i += 5) {
      const yaw = p.list[i + 2], c = Math.cos(yaw), s = Math.sin(yaw)
      out.push(ox + p.list[i] + sx * c + sz * s, oz + p.list[i + 1] - sx * s + sz * c, -(yaw + turn), height)
    }
    if (out.length) this.onSeats?.(owner, out)
  }

  private flat(f: Flat, order: number, parent: THREE.Object3D, material: THREE.Material = mat.ground) {
    if (!f.index.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(f.position, 3))
    g.setAttribute('color', new THREE.BufferAttribute(f.color, 4, true))
    g.setAttribute('kind', new THREE.BufferAttribute(f.kind, 1))
    g.setAttribute('guv', new THREE.BufferAttribute(f.uv, 2))
    g.setIndex(new THREE.BufferAttribute(f.index, 1))
    const m = new THREE.Mesh(g, material)
    m.renderOrder = order
    m.receiveShadow = material === mat.ground || material === mat.groundLow
    if (order < Order.Mask) this.under.push(m)
    parent.add(m)
    return m
  }
  private solidMesh(s: Solid, material: THREE.Material, order: number, parent: THREE.Object3D) {
    if (!s.index.length) return
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(s.position, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(s.normal, 3))
    g.setAttribute('color', new THREE.BufferAttribute(s.color, 3))
    g.setIndex(new THREE.BufferAttribute(s.index, 1))
    const m = new THREE.Mesh(g, material)
    m.renderOrder = order
    parent.add(m)
    return m
  }
  /** Carriageways: cut their shape out of the pavement, then paint them a step lower inside it. */
  private sunk(low: Flat, marks: Flat, parent: THREE.Object3D) {
    const m = this.flat(low, Order.Low, parent, mat.groundLow)
    if (m) {
      const cut = new THREE.Mesh(m.geometry, mat.lowMask)
      cut.renderOrder = Order.Cut
      m.position.y = -STEP
      parent.add(cut)
    }
    const p = this.flat(marks, Order.LowMarks, parent, mat.groundLow)
    if (p) p.position.y = -STEP
  }
  private kerbs(k: KerbData, parent: THREE.Object3D) {
    if (!k.index.length) return
    const g = new THREE.BufferGeometry()
    for (const [n, size] of [['position', 3], ['normal', 3], ['color', 3], ['kerb', 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(k[n], size))
    g.setIndex(new THREE.BufferAttribute(k.index, 1))
    const m = new THREE.Mesh(g, mat.kerb)
    m.renderOrder = Order.Solid
    m.castShadow = m.receiveShadow = true
    parent.add(m)
  }
  private shore(s: ShoreData, parent: THREE.Object3D) {
    if (s.quay.index.length) {
      const g = new THREE.BufferGeometry()
      for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['surf', 4]] as const) g.setAttribute(k, new THREE.BufferAttribute(s.quay[k], n))
      g.setIndex(new THREE.BufferAttribute(s.quay.index, 1))
      const m = new THREE.Mesh(g, quay)
      m.renderOrder = Order.Quay
      m.castShadow = m.receiveShadow = true
      parent.add(m)
    }
    if (s.lap.index.length) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(s.lap.position, 3))
      g.setAttribute('uv', new THREE.BufferAttribute(s.lap.uv, 2))
      g.setIndex(new THREE.BufferAttribute(s.lap.index, 1))
      const m = new THREE.Mesh(g, lap)
      m.renderOrder = Order.Lap
      m.receiveShadow = true
      parent.add(m)
    }
  }

  private build(c: Chunk, d: ChunkData) {
    const g = new THREE.Group()
    g.position.set(c.x, 0, c.z)
    this.flat(d.apron, Order.Apron, g)
    this.flat(d.cover, Order.Cover, g)
    const w = this.flat(d.water, Order.Mask, g, mat.waterMask)
    if (w && !this.waterSurface) {
      const s = this.waterSurface = new THREE.Mesh(swellGrid(), water)
      s.position.set(Math.round(this.eye.x*4)/4, LEVEL, Math.round(this.eye.z*4)/4)
      s.renderOrder = Order.Below
      s.receiveShadow = true
      this.group.add(s)
    }
    this.shore(d.quay, g); this.shore(d.bank, g)
    this.flat(d.walk, Order.Walk, g)
    this.flat(d.road, Order.Road, g)
    this.flat(d.marks, Order.Marks, g)
    this.sunk(d.low, d.lowMarks, g)
    this.kerbs(d.kerbs, g)
    // Covers lie under the road paint, above the asphalt.
    for (const level of ['flat', 'low'] as const) {
      const m = decalMesh(d.litter[level], level)
      if (!m) continue
      m.renderOrder = level === 'low' ? Order.Low + 0.5 : Order.Road + 0.5
      m.position.y = level === 'low' ? -STEP : 0
      g.add(m)
    }

    const up = new THREE.Group()
    c.up = up
    c.shell = this.buildings(d.buildings, up)
    this.addSmall(c, d.small)
    const r = this.solidMesh(d.misc, mat.plain, Order.Solid, up)
    if (r) r.castShadow = r.receiveShadow = true
    if (d.signs.length) up.add(signMesh(d.signs))
    up.scale.y = 0.001
    g.add(up)

    if (this.x > c.x - 40 && this.x < c.x + d.size + 40 && this.z > c.z - 40 && this.z < c.z + d.size + 40) this.ground++
    c.group = g; c.rise = up; c.cells = d.cells; c.pools = d.pools; c.wet = d.wet; c.walls = d.walls; this.changes++
    this.copies.open(`c${c.id}`); this.copies.open(`g${c.id}`)
    for (const p of d.placed) this.copies.add(`${p.guess ? 'g' : 'c'}${c.id}`, p.id, p.list, c.x, c.z, this.level)
    this.seats(`c${c.id}`, d.placed, c.x, c.z)
    for (const t of this.details.values()) this.stamp(t)
    this.counts.set(c.id, d.buildingCount)
    this.group.add(g)
    this.roads.add(c.id, c.x, c.z, d.size, d.segs, d.nameSegs, d.names, d.pools)
    this.settle(c)
  }

  private buildDetail(t: Detail, d: DetailData) {
    const g = new THREE.Group()
    g.position.set(t.x, 0, t.z)
    this.flat(d.marks, Order.Crossing, g)
    const low = this.flat(d.lowMarks, Order.Crossing, g, mat.groundLow)
    if (low) low.position.y = -STEP
    const b = this.solidMesh(d.barriers, mat.plain, Order.Solid, g)
    if (b) b.castShadow = b.receiveShadow = true
    this.copies.open(`d${t.id}`)
    for (const p of d.placed) this.copies.add(`d${t.id}`, p.id, p.list, t.x, t.z, this.level)
    this.seats(`d${t.id}`, d.placed, t.x, t.z)
    t.group = g; t.trees = d.trees; t.lamps = d.lamps; t.placed = d.placed
    this.stamp(t)
    this.group.add(g)
    this.resettle(t.id)
  }
  /** Surveyed trunks and posts get in the way like everything else. */
  private stamp(t: Detail) {
    const k = CELLS / this.frame.chunkSize
    for (const p of t.placed) for (let i = 0; i < p.list.length; i += 5) {
      const x = t.x + p.list[i], z = t.z + p.list[i + 1], { cx, cy } = this.frame.chunkAt(x, z), c = this.chunks.get(`${cx}/${cy}`)
      if (!c?.cells) continue
      const at = Math.min(CELLS - 1, Math.floor((z - c.z) * k)) * CELLS + Math.min(CELLS - 1, Math.floor((x - c.x) * k))
      c.cells[at] = Cell.Solid | (c.cells[at] & Cell.Low)
    }
  }
  /** Guessed trees and lamps step aside for surveyed ones: near each of them, or everywhere once a place looks fully surveyed. */
  private settle(c: Chunk) {
    const d = this.details.get(`${c.cx >> 1}/${c.cy >> 1}`), ready = d?.state === 'ready'
    this.copies.thin(`g${c.id}`, true, !ready || !d!.trees ? null : d!.trees > 150 ? () => true : near(d!, 'tree:', 13))
    this.copies.thin(`g${c.id}`, false, !ready || !d!.lamps ? null : d!.lamps > 130 ? () => true : near(d!, 'lamp-', 30))
  }

  private resettle(detail: string) { for (const c of this.chunks.values()) if (c.state === 'ready' && `${c.cx >> 1}/${c.cy >> 1}` === detail) this.settle(c) }

  private free(g?: THREE.Object3D) {
    if (!g) return
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        const i = this.under.indexOf(o)
        if (i >= 0) this.under.splice(i, 1)
        const m = o.material as THREE.MeshStandardMaterial
        if (o.userData.own) { m.map?.dispose(); m.dispose() }
      }
    })
    g.removeFromParent()
  }
  private drop(c: Chunk) {
    this.free(c.group)
    this.copies.remove(`c${c.id}`); this.copies.remove(`g${c.id}`); this.onSeats?.(`c${c.id}`, null)
    this.roads.remove(c.id)
    this.counts.delete(c.id)
    this.chunks.delete(c.id)
  }
  dispose() {
    this.culling.clear()
    this.deferred = undefined
    for (const w of this.workers) w.worker.terminate()
    for (const c of [...this.chunks.values()]) this.drop(c)
    for (const d of this.details.values()) this.free(d.group)
    this.copies.dispose()
    this.base.geometry.dispose()
    this.floor.geometry.dispose()
    this.waterSurface?.geometry.dispose()
    this.group.removeFromParent()
  }
}

const SIGN_BG = ['#23352f', '#4b1f1c', '#1d2b45', '#2a2623', '#5a3a17', '#e9e3d2', '#6d2436', '#30434a']

/** All shop signs of a chunk in one atlas and one mesh. Shops of one trade share their word. */
function signMesh(signs: Sign[]) {
  const CW = 320, CH = 56, cols = 3, cells = new Map<string, number>(), keyOf = (s: Sign) => `${s.ink ?? `/${Math.floor(s.tint * SIGN_BG.length)}`}|${s.text}`
  for (const s of signs) { const k = keyOf(s); if (!cells.has(k)) cells.set(k, cells.size) }
  const H = Math.ceil(cells.size / cols) * CH, cv = document.createElement('canvas'), wide: number[] = []
  cv.width = CW * cols; cv.height = H
  const x = cv.getContext('2d')!
  const p: number[] = [], n: number[] = [], uv: number[] = [], idx: number[] = []
  x.textBaseline = 'middle'; x.textAlign = 'center'
  for (const s of signs) {
    const i = cells.get(keyOf(s))!, cx = (i % cols) * CW, cy = Math.floor(i / cols) * CH
    if (wide[i] === undefined) {
      const bg = SIGN_BG[Math.floor(s.tint * SIGN_BG.length)]
      // Whatever the script: the page's own letters where they reach, those of the computer for the rest.
      // Scripts fill their line differently: what counts is how tall the letters come out.
      let size = s.ink ? 38 : 26
      const font = () => { x.font = `${s.ink ? 700 : 600} ${size}px Overpass, sans-serif`; const m = x.measureText(s.text); return [m.actualBoundingBoxAscent, m.actualBoundingBoxDescent] }
      let [up, down] = font(); const tall = (s.ink ? 34 : 24) / Math.max(1, up + down)
      if (tall < 1 || tall > 1.2) { size *= Math.min(1.7, tall); [up, down] = font() }
      const tw = (wide[i] = Math.min(CW - 4, x.measureText(s.text).width + (s.ink ? 12 : 30)))
      if (!s.ink) { x.fillStyle = bg; x.fillRect(cx, cy, tw, CH) }
      x.fillStyle = s.ink ?? (bg === '#e9e3d2' ? '#2b2724' : '#f3ecdc')
      x.fillText(s.text, cx + tw / 2, cy + CH / 2 + (up - down) / 2, tw - 10)
    }
    const tw = wide[i]
    let h = s.h ?? 0.68, w = (h * tw) / CH
    if (w > s.max) { h *= s.max / w; w = s.max }
    // Right-hand direction for someone facing the wall.
    const rx = s.nz, rz = -s.nx, b = p.length / 3
    for (const [a, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      p.push(s.x + rx * a * w * 0.5, s.y + (v - 0.5) * h + (s.ink ? 0 : 0.05), s.z + rz * a * w * 0.5)
      n.push(s.nx, 0, s.nz)
      uv.push((cx + (a > 0 ? tw : 0)) / cv.width, 1 - (cy + (v ? 0.5 : CH - 0.5)) / H)
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  const map = new THREE.CanvasTexture(cv)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 0.45, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 }))
  m.userData.own = true
  m.renderOrder = Order.Solid
  return m
}
