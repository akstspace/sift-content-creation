import * as THREE from 'three'
import type { Sight } from './sight'

export interface Model {
  /** Nearest first; `upTo` is the distance in metres where the next level takes over */
  lods: { geo: THREE.BufferGeometry; upTo: number }[]
  material: THREE.Material
  depth?: THREE.Material
  /** Distance up to which it throws a shadow */ shadow: number
  /** Turns the stored tint 0..1 into an instance colour */ paint?: (tint: number, out: THREE.Color) => void
  /** Water things float at the water line */ y?: number
}

interface Batch { owner: string; m: Float32Array; c: Float32Array; x: Float32Array; /** 1 where a copy is left out */ off?: Uint8Array; /** 1 behind houses */ hid?: Uint8Array }
type Drop = (x: number, z: number) => boolean
interface Kind { id: string; model: Model; batches: Batch[]; meshes: (THREE.InstancedMesh | null)[]; /** Size of one that is not scaled: radius and top */ size: [number, number] }
/** One entry per material. Authored props stand alone, without attachments to the map. */
export interface Catalog { shapes(id: string): number; models(id: string, shape: number, authored?: boolean): Model[] }

const sizeOf = (m: Model): [number, number] => { const g = m.lods[0].geo; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox!; return [Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.z, b.max.z)), b.max.y + (m.y ?? 0)] }

const o = new THREE.Object3D(), col = new THREE.Color()

/**
 * Draws every copy of a thing in the whole world with one call per level of detail. The lists are sorted out again
 * whenever the viewer has moved or turned a little, which also skips what is behind them.
 */
export class Copies {
  readonly group = new THREE.Group()
  private kinds = new Map<string, Kind[]>()
  /** Shapes take a while to build, so new ones are made one per frame, those next to the viewer first */
  private queue: { key: string; /** metres to the closest one of them */ near: number; put: () => void }[] = []
  private x = Infinity; private z = Infinity; private yaw = 0
  private stale = true
  private eyeX = 0; private eyeZ = 0
  /** Milliseconds per frame that may go into building shapes, beyond the first one */
  patience = 0

  constructor(private catalog: Catalog, public range: number) {}

  /** `level` tells how high the ground is under each of them. */
  add(owner: string, id: string, list: Float32Array, ox: number, oz: number, level?: (x: number, z: number) => number) {
    const shapes = this.catalog.shapes(id), n = list.length / 5, tree = id.startsWith('tree:')
    const luck = (i: number) => Math.abs((Math.sin(list[i * 5] * 12.9 + list[i * 5 + 1] * 78.2) * 43758.5) % 1)
    for (let shape = 0; shape < shapes; shape++) {
      const pick: number[] = []
      for (let i = 0; i < n; i++) if (Math.floor(luck(i) * shapes) === shape) pick.push(i)
      if (!pick.length) continue
      const key = `${id}#${shape}`
      const put = () => {
        let kinds = this.kinds.get(key)
        if (!kinds) this.kinds.set(key, (kinds = this.make(id, shape).map((model) => ({ id, model, batches: [], meshes: model.lods.map(() => null), size: sizeOf(model) }))))
        if (!kinds.length) return
        const { y = 0, paint } = kinds[0].model, m = new Float32Array(pick.length * 16), c = new Float32Array(pick.length * 3), x = new Float32Array(pick.length * 2)
        pick.forEach((i, q) => {
          const s = list[i * 5 + 3], h = (luck(i) * 97.3) % 1
          x[q * 2] = ox + list[i * 5]; x[q * 2 + 1] = oz + list[i * 5 + 1]
          o.position.set(x[q * 2], y + (level?.(x[q * 2], x[q * 2 + 1]) ?? 0), x[q * 2 + 1])
          o.rotation.set(0, list[i * 5 + 2], 0)
          o.scale.set(tree ? s * (1 + h * 0.12) : s, s, tree ? s * (1 - h * 0.1) : s)
          o.updateMatrix(); o.matrix.toArray(m, q * 16)
          if (paint) paint(list[i * 5 + 4], col); else col.setRGB(1, 1, 1)
          col.toArray(c, q * 3)
        })
        const batch: Batch = { owner, m, c, x }
        this.sift(batch, this.rules.get(`${owner}|${tree ? 'tree' : ''}`))
        for (const k of kinds) k.batches.push(batch)
        this.stale = true
      }
      if (this.kinds.has(key)) put()
      else {
        let near = Infinity
        for (const i of pick) near = Math.min(near, Math.hypot(ox + list[i * 5] - this.eyeX, oz + list[i * 5 + 1] - this.eyeZ))
        const at = this.queue.findIndex((q) => q.near > near), item = { key, near, put: () => { if (!this.gone.has(owner)) put() } }
        at < 0 ? this.queue.push(item) : this.queue.splice(at, 0, item)
      }
    }
  }
  /** One thing that cannot be made should not take the rest of the street with it. */
  private make(id: string, shape: number) {
    try { return this.catalog.models(id, shape) } catch (e) { console.error(`Could not build ${id}`, e); return [] }
  }
  private gone = new Set<string>()
  private rules = new Map<string, Drop>()
  /** Is everything within so many metres there to be seen? */
  complete(within: number) { return !this.queue.length || this.queue[0].near > within }
  /** An owner may come back later under the same name. */
  open(owner: string) { this.gone.delete(owner) }
  remove(owner: string) {
    this.gone.add(owner)
    for (const l of this.kinds.values()) for (const k of l) { const n = k.batches.length; k.batches = k.batches.filter((b) => b.owner !== owner); if (k.batches.length !== n) this.stale = true }
  }
  /** Leave out some of an owner's trees, or of everything else it placed; `null` brings them all back. */
  thin(owner: string, trees: boolean, drop: Drop | null) {
    const key = `${owner}|${trees ? 'tree' : ''}`
    drop ? this.rules.set(key, drop) : this.rules.delete(key)
    for (const l of this.kinds.values()) for (const k of l) if (k.id.startsWith('tree:') === trees) for (const b of k.batches) if (b.owner === owner) { this.sift(b, drop); this.stale = true }
  }
  private sift(b: Batch, drop?: Drop | null) { b.off = drop ? Uint8Array.from({ length: b.x.length / 2 }, (_, i) => (drop(b.x[i * 2], b.x[i * 2 + 1]) ? 1 : 0)) : undefined }

  /** How many were looked at and how many of them stand behind houses */
  seen = { all: 0, hidden: 0 }
  /** Build a full turn around the take's origin, including things a moving camera may reveal. */
  snapshot(x: number, z: number) {
    for (const q of this.queue) q.put()
    this.queue.length = 0
    this.stale = true
    this.update(x, z, 0, undefined, true)
    this.stale = true // Repack on the first ordinary update after release.
  }

  update(x: number, z: number, yaw: number, sight?: Sight, panorama = false) {
    this.eyeX = x; this.eyeZ = z
    // A shape that exists already costs nothing; new ones as far as the time goes, one at least.
    for (const until = performance.now() + this.patience; this.queue.length; ) { const q = this.queue.shift()!, fresh = !this.kinds.has(q.key); q.put(); if (fresh && performance.now() >= until) break }
    const turned = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)))
    if (!this.stale && Math.hypot(x - this.x, z - this.z) < (sight ? 1.2 : 3) && turned < 0.25) return
    this.x = x; this.z = z; this.yaw = yaw; this.stale = false
    const fx = Math.sin(yaw), fz = -Math.cos(yaw), seen = { all: 0, hidden: 0 }
    for (const l of this.kinds.values()) for (const k of l) {
      const L = k.model.lods, far = Math.min(this.range, L[L.length - 1].upTo), room = L.map(() => 0)
      // Two passes: count, make room, copy.
      for (let pass = 0; pass < 2; pass++) {
        const at = L.map(() => 0)
        if (pass) L.forEach((l, i) => { k.meshes[i] = this.fit(k, i, l.geo, room[i]) })
        for (const b of k.batches) {
          for (let i = 0, n = b.x.length / 2; i < n; i++) {
            if (b.off?.[i]) continue
            const dx = b.x[i * 2] - x, dz = b.x[i * 2 + 1] - z, d = Math.hypot(dx, dz)
            // Behind you only what can still throw a shadow into view
            if (d > far || (!panorama && d > 45 && dx * fx + dz * fz < d * 0.1)) continue
            // Behind a house: neither the thing nor its shadow is seen. The answer has to hold for a few steps, hence the extra girth.
            if (sight && d > 9) { const s = Math.hypot(b.m[i * 16 + 4], b.m[i * 16 + 5], b.m[i * 16 + 6]), hid = b.hid ??= new Uint8Array(n); if (!pass) { hid[i] = sight.hidesAt(b.x[i * 2], b.x[i * 2 + 1], k.size[0] * s + 1.3, k.size[1] * s + 0.4) ? 1 : 0; seen.all++; seen.hidden += hid[i] } if (hid[i]) continue }
            let lod = 0
            while (lod < L.length - 1 && d > L[lod].upTo) lod++
            if (!pass) { room[lod]++; continue }
            const mesh = k.meshes[lod]!, q = at[lod]++
            const m = mesh.instanceMatrix.array as Float32Array, c = mesh.instanceColor!.array as Float32Array
            for (let e = 0; e < 16; e++) m[q * 16 + e] = b.m[i * 16 + e]
            c[q * 3] = b.c[i * 3]; c[q * 3 + 1] = b.c[i * 3 + 1]; c[q * 3 + 2] = b.c[i * 3 + 2]
          }
        }
        if (pass) k.meshes.forEach((m, i) => {
          if (!m) return
          m.count = at[i]; m.visible = at[i] > 0
          m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true
        })
      }
    }
    this.seen = seen
  }

  /** Things around a point one cannot see through: trunks and what is as large as a car. `half` is half their width and length. */
  *bulky(x: number, z: number, r: number, furniture = false): Generator<{ x: number; z: number; cos: number; sin: number; half: [number, number]; top: number }> {
    for (const l of this.kinds.values()) {
      const k = l[0]
      if (!k) continue
      const tree = k.id.startsWith('tree:'), b = k.model.lods[0].geo.boundingBox!, wide = (b.max.x - b.min.x) / 2, long = (b.max.z - b.min.z) / 2
      if (!tree && (furniture ? (Math.min(wide, long) < 0.16 || b.max.y < 0.3 || b.min.y > 0.7) : (Math.min(wide, long) < 0.6 || b.max.y < 1.2 || b.min.y > 1))) continue
      for (const q of k.batches) for (let i = 0; i < q.x.length / 2; i++) if (!q.off?.[i] && Math.abs(q.x[i * 2] - x) < r && Math.abs(q.x[i * 2 + 1] - z) < r) {
        const yaw = Math.atan2(q.m[i * 16 + 8], q.m[i * 16])
        const scale = Math.hypot(q.m[i * 16], q.m[i * 16 + 1], q.m[i * 16 + 2])
        yield { x: q.x[i * 2], z: q.x[i * 2 + 1], cos: Math.cos(yaw), sin: Math.sin(yaw), half: tree ? [0.4 * scale, 0.4 * scale] : [wide * scale, long * scale], top: tree ? 5 * scale : b.max.y * scale }
      }
    }
  }

  /** Visit copies of the things whose id starts with `prefix` around a point. */
  near(prefix: string, x: number, z: number, r: number, fn: (id: string, x: number, z: number, yaw: number) => void) {
    for (const l of this.kinds.values()) {
      const k = l[0]
      if (!k?.id.startsWith(prefix)) continue
      for (const b of k.batches) for (let i = 0; i < b.x.length; i += 2) if (!b.off?.[i / 2] && Math.abs(b.x[i] - x) < r && Math.abs(b.x[i + 1] - z) < r) fn(k.id, b.x[i], b.x[i + 1], Math.atan2(b.m[i * 8 + 8], b.m[i * 8]))
    }
  }

  private fit(k: Kind, lod: number, geo: THREE.BufferGeometry, n: number) {
    const old = k.meshes[lod]
    if (old && old.instanceMatrix.count >= n) return old
    if (!n) return old
    if (old) { old.removeFromParent(); old.dispose() }
    const m = new THREE.InstancedMesh(geo, k.model.material, Math.ceil(n * 1.5) + 8)
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.name = k.id
    m.frustumCulled = false
    m.renderOrder = 20
    m.receiveShadow = true
    m.castShadow = (lod ? k.model.lods[lod - 1].upTo : 0) < k.model.shadow
    if (k.model.depth) m.customDepthMaterial = k.model.depth
    this.group.add(m)
    return m
  }
  dispose() { for (const l of this.kinds.values()) for (const k of l) for (const m of k.meshes) m?.dispose(); this.group.removeFromParent() }
}
