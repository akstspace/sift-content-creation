import * as THREE from 'three'
import featherUrl from '../textures/water/feather.webp?inline'
import brownUrl from '../textures/water/leaf-brown.webp?inline'
import willowUrl from '../textures/water/leaf-willow.webp?inline'
import yellowUrl from '../textures/water/leaf-yellow.webp?inline'
import { Herd, animal, type AnimalId } from '../meshes/animals'
import { newAct, pose, type Act } from '../meshes/animals/moves'
import { image } from '../textures/load'
import { LEVEL, ripples, waterLook } from './water'
import { swellHeight } from './swell'

/** `long` bill to tail in metres, `pace` in m/s, `deep` how far the body sits below its own water line. */
interface Kind { id: AnimalId; coat: number; long: number; pace: number; deep: number; /** What it does for its food */ eats: 'dives' | 'upends' | 'dips' | 'no' }
const K = (id: AnimalId, coat: number, long: number, pace: number, eats: Kind['eats'], deep = 0): Kind => ({ id, coat, long, pace, eats, deep })
const KINDS = {
  drake: K('duck', 0, 0.56, 0.42, 'upends'), hen: K('duck', 1, 0.52, 0.42, 'upends'), coot: K('duck', 2, 0.38, 0.5, 'dives'), swan: K('swan', 0, 1.25, 0.36, 'dips'),
  cormorant: K('cormorant', 0, 0.85, 0.55, 'dives'), pelican: K('pelican', 0, 1.1, 0.4, 'dips'), gull: K('gull', 0, 0.55, 0.3, 'no', 0.185), blackhead: K('gull', 1, 0.37, 0.3, 'no', 0.118),
}
/** Who swims around: kind, and which earlier bird it keeps company with (-1 none). At most 8: that many wakes are kept for them. */
type Flock = [keyof typeof KINDS, number][]
const MILD: Flock = [['drake', -1], ['hen', 0], ['coot', -1], ['swan', -1], ['hen', 0], ['coot', 2], ['swan', 3], ['blackhead', -1]]
const SOUTH: Flock = [['gull', -1], ['drake', -1], ['hen', 1], ['cormorant', -1], ['gull', 0], ['blackhead', 0], ['hen', 1]], WARM: Flock = [['cormorant', -1], ['gull', -1], ['gull', 1], ['cormorant', 0]], EAST: Flock = [['hen', -1], ['hen', 0], ['cormorant', -1], ['coot', -1], ['drake', 0], ['coot', 3]]
const LIVE: Record<string, Flock> = { it: SOUTH, es: SOUTH, gr: SOUTH, tr: SOUTH, jp: EAST, cn: EAST, in: [['cormorant', -1], ['hen', -1], ['hen', 1], ['coot', -1], ['coot', 3]], th: [['cormorant', -1], ['cormorant', 0]], ae: WARM, br: WARM, mx: [['pelican', -1], ['pelican', 0], ['gull', -1], ['cormorant', -1], ['gull', 2]], us: [['drake', -1], ['hen', 0], ['gull', -1], ['cormorant', -1], ['hen', 0], ['gull', 2]] }
const NEAR = 11, FAR = 58, LEAVES = 96, LEAF_REACH = 17, BIRDS = 8

/** Several pictures in one, two by two. */
function atlas(imgs: HTMLImageElement[], cell: number) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = cell * 2
  const x = cv.getContext('2d')!
  imgs.forEach((img, k) => x.drawImage(img, (k % 2) * cell, (k >> 1) * cell, cell, cell))
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

interface Bird { kind: Kind; mate: number; x: number; z: number; to: number; yaw: number; v: number; want: number; think: number; phase: number; here: boolean; /** Seconds under water, head down or tail up */ dive: number; dip: number; act: Act; far: boolean; size: number }
const go = (v: number, to: number, rate: number, dt: number) => v + (to - v) * (1 - Math.exp(-rate * dt))

/** Ducks, coots, swans and others that mind their own business, and leaves on the water, around the viewer. */
export class Afloat {
  readonly group = new THREE.Group()
  /** Settled once the pictures are decoded. */
  readonly ready: Promise<void>
  private herd = new Herd(BIRDS)
  private birds: Bird[] = []
  private litter?: THREE.InstancedMesh
  private leaves = Array.from({ length: LEAVES }, () => ({ x: 1e6, z: 0, yaw: Math.random() * 6.28, spin: Math.random() - 0.5, s: 0.7 + Math.random() * 0.6 }))
  private turn = 0; private bubble = 0
  private place = ''
  private o = new THREE.Object3D()

  constructor() { this.group.name = 'afloat'; this.group.add(this.herd.group); this.setPlace('nl'); this.ready = this.load() }

  /** Country code, two letters: decides which birds are on the water. */
  setPlace(code: string) {
    code = code.toLowerCase()
    if (code === this.place) return
    this.place = code
    for (let i = 0; i < BIRDS; i++) ripples.wake(i, 0, 0, 0, 0, 0)
    this.birds = (LIVE[code] ?? MILD).map(([k, mate], i) => ({ kind: KINDS[k], mate, x: 0, z: 0, to: 0, yaw: Math.random() * 6.28, v: 0, want: 0.3, think: Math.random() * 4, phase: i * 1.7, here: false, dive: 0, dip: 0, act: newAct(), far: false, size: 0.94 + Math.random() * 0.12 }))
  }

  private async load() {
    const bits = await Promise.all([yellowUrl, brownUrl, willowUrl, featherUrl].map(image))
    const leaf = new THREE.PlaneGeometry(1, 1, 3, 3).rotateX(-Math.PI / 2), p = leaf.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) p.setY(i, (p.getX(i) ** 2 * 1.1 + p.getZ(i) ** 2 * 0.5) * 0.35) // edges curl up out of the wet
    leaf.computeVertexNormals()
    const wet = new THREE.MeshStandardMaterial({ map: atlas(bits, 256), alphaTest: 0.45, roughness: 0.42, side: THREE.DoubleSide })
    wet.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nint q = gl_InstanceID % 9; q = q < 4 ? 0 : q < 6 ? 1 : q < 8 ? 2 : 3; vMapUv = (vMapUv + vec2(q % 2, 1 - q / 2)) * .5;')
    }
    wet.customProgramCacheKey = () => 'litter'
    const m = (this.litter = new THREE.InstancedMesh(leaf, wet, LEAVES))
    m.frustumCulled = false; m.renderOrder = 20; m.receiveShadow = true; m.count = 0
    this.group.add(m)
  }

  /** x, z is the viewer. `isWater` should say no within half a metre or so of anything solid. */
  update(dt: number, x: number, z: number, time: number, isWater: (x: number, z: number) => boolean) {
    this.swim(dt, x, z, time, isWater)
    this.drift(dt, x, z, time, isWater)
    // Now and then something breathes out below.
    if ((this.bubble -= dt) < 0) { this.bubble = 0.8 + Math.random() * 3; const a = Math.random() * 6.28, r = 2 + Math.random() * 12, bx = x + Math.cos(a) * r, bz = z + Math.sin(a) * r; if (isWater(bx, bz)) ripples.disturb(bx, bz, 0.1 + Math.random() * 0.22) }
  }

  private swim(dt: number, x: number, z: number, time: number, isWater: (x: number, z: number) => boolean) {
    const open = (px: number, pz: number, r: number) => isWater(px, pz) && isWater(px + r, pz) && isWater(px - r, pz) && isWater(px, pz + r) && isWater(px, pz - r)
    let fresh = false
    this.herd.begin()
    this.birds.forEach((b, i) => {
      const k = b.kind, mate = b.mate >= 0 ? this.birds[b.mate] : null
      if (b.here && Math.hypot(b.x - x, b.z - z) > FAR) b.here = false
      if (!b.here) {
        ripples.wake(i, 0, 0, 0, 0, 0)
        // Company turns up next to its mate, others somewhere out of the way.
        const a = Math.random() * 6.28, r = mate ? 1.3 + Math.random() : NEAR + Math.random() * (FAR - NEAR) * 0.6
        const nx = (mate ? mate.x : x) + Math.cos(a) * r, nz = (mate ? mate.z : z) + Math.sin(a) * r
        if ((mate && !mate.here) || !open(nx, nz, k.long + 0.5)) return
        // A new shape takes a moment to make: one per frame at the most.
        if (!this.herd.has(k.id, k.coat)) { if (fresh) return; fresh = true }
        Object.assign(b, { x: nx, z: nz, here: true, v: 0, dive: 0, dip: 0, yaw: mate ? mate.yaw : a })
        b.act.fade = 0
        b.to = b.yaw
      }
      b.think -= dt
      if (b.think < 0) {
        b.think = 2 + Math.random() * 6
        b.to += (Math.random() - 0.5) * 1.8
        b.want = Math.random() < 0.22 ? 0.05 : k.pace * (0.6 + Math.random() * 0.6)
        if (k.eats === 'dives' && !b.dive && Math.random() < 0.18) { b.dive = 0.001; ripples.disturb(b.x, b.z, 0.8) }
        if ((k.eats === 'upends' || k.eats === 'dips') && b.dip <= 0 && Math.random() < 0.3) { b.dip = b.think = 3 + Math.random() * 5; b.want = 0.04; ripples.disturb(b.x, b.z, 0.35) }
      }
      if (mate?.here) {
        const dx = mate.x - b.x, dz = mate.z - b.z, d = Math.hypot(dx, dz)
        if (d > 1.9) { b.to = Math.atan2(dz, dx); b.want = k.pace * Math.min(1.7, 0.6 + d * 0.25) }
        else if (d < 0.95 * (k.long + 0.5)) b.to = Math.atan2(-dz, -dx) * 0.5 + mate.yaw * 0.5
      }
      // Nobody swims through anybody else.
      for (const o of this.birds) if (o !== b && o.here) {
        const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz) + 0.01, room = (k.long + o.kind.long) * 0.62
        if (d < room) { b.x += (dx / d) * (room - d) * Math.min(1, dt * 1.5); b.z += (dz / d) * (room - d) * Math.min(1, dt * 1.5) }
      }
      // Look ahead, and turn to whichever side is open.
      const look = 1.2 + k.long, free = (a: number, r = look) => isWater(b.x + Math.cos(a) * r, b.z + Math.sin(a) * r)
      if (!free(b.yaw) || !free(b.yaw, look * 0.5)) {
        const l = free(b.yaw - 0.8) ? 1 : 0, r = free(b.yaw + 0.8) ? 1 : 0
        b.to = b.yaw + (l > r ? -1.1 : r > l ? 1.1 : 2.4); b.want = k.pace * 0.5; b.think = Math.max(b.think, 1)
      }
      const off = Math.atan2(Math.sin(b.to - b.yaw), Math.cos(b.to - b.yaw)), rate = Math.max(-1, Math.min(1, off * 1.4))
      b.yaw += rate * dt * (0.4 + b.v)
      b.v += (b.want - b.v) * Math.min(1, dt * 0.9)
      const v = b.v * (1 + 0.16 * Math.sin(time * 5.2 + b.phase)), dx = Math.cos(b.yaw), dz = Math.sin(b.yaw)
      const nx = b.x + (dx * v + waterLook.flow.x * 0.7) * dt, nz = b.z + (dz * v + waterLook.flow.y * 0.7) * dt
      if (isWater(nx, nz)) { b.x = nx; b.z = nz } else if (!isWater(b.x, b.z)) b.here = false

      // A coot goes under head first and pops up a little further on.
      const A = b.act, still = 1 - Math.min(1, b.v / (k.pace * 0.5)), bob = swellHeight(b.x,b.z) + 0.003 * Math.sin(time * 2.1 + b.phase)
      let sink = 0, pitch = -0.012 * Math.sin(time * 1.7 + b.phase) + 0.02 * Math.sin(time * 5.2 + b.phase) * b.v
      if (b.dive) {
        const was = b.dive
        b.dive += dt
        const down = Math.min(1, b.dive / 0.5), up = Math.max(0, 1 - Math.max(0, b.dive - 6) / 0.35)
        sink = 0.4 * down ** 2 * up * Math.max(1, k.long); pitch -= 1.3 * Math.sin(down * 1.57) * (b.dive < 3 ? 1 : 0)
        if (was < 6 && b.dive >= 6) ripples.disturb(b.x, b.z, 1)
        if (b.dive > 6.4) b.dive = 0
      }
      // Ducks tip over until only the tail is up, swans reach down with the neck. In between they look about and preen.
      const dip = b.dip > 0 ? Math.min(1, b.dip * 1.2) : 0; if (b.dip > 0) b.dip -= dt
      const glance = Math.sin(time * 0.37 + b.phase * 3) * Math.sin(time * 0.83 + b.phase), low = k.eats === 'dips' ? 1 : 0
      let neck = 0.1 * Math.sin(time * 5.2 + b.phase) * Math.min(1, b.v * 2.4) + (low ? 0.12 * Math.sin(time * 0.23 + b.phase) : 0), side = glance * (0.35 + still * 0.5), head = -neck
      if (dip) { side = 0; if (low) { neck = 2.5; head = 0.35 + 0.15 * Math.sin(time * 4) } else { neck = 0.5; head = 0.2; pitch -= 1.15; sink += k.long * 0.02 } } else if (still > 0.7 && Math.sin(time * 0.11 + b.phase * 2.2) > 0.75) { neck = 0.55; side = 2.1; head = 0.5 + 0.2 * Math.sin(time * 7) }
      A.neck = go(A.neck, neck, 3, dt); A.head = go(A.head, head, 3.5, dt); A.side = go(A.side, side, 2.2, dt); A.pitch = go(A.pitch, pitch, dip || b.dive ? 3.5 : 12, dt); A.tail = 0.03; A.wag = Math.max(0, Math.sin(time * 0.41 + b.phase) - 0.92) * 9 * Math.sin(time * 26)
      A.x = b.x; A.z = b.z; A.y = LEVEL - k.deep * b.size - sink + bob; A.heading = b.yaw + Math.PI / 2; A.size = b.size; A.bank = 0.02 * Math.sin(time * 5.2 + b.phase) * b.v - rate * 0.05; A.fade = Math.min(1, A.fade + dt * 1.5)
      ripples.wake(i, b.x + dx * k.long * 0.15, b.z + dz * k.long * 0.15, dx * v, dz * v, b.dive ? 0 : k.long * 0.55)
      if (dip && Math.random() < dt * 0.9) ripples.disturb(b.x + dx * k.long * 0.4, b.z + dz * k.long * 0.4, 0.22)
      const d = Math.hypot(b.x - x, b.z - z), swap = 8 + k.long * 9
      b.far = d > swap * (b.far ? 0.93 : 1.07)
      pose(this.herd.bones, i, animal(k.id, k.coat).rig, A)
      this.herd.add(k.id, k.coat, i, b.far)
    })
    this.herd.end()
  }

  private drift(dt: number, x: number, z: number, time: number, isWater: (x: number, z: number) => boolean) {
    const m = this.litter
    if (!m) return
    m.count = LEAVES
    const { flow } = waterLook
    // Only a few are checked against the shore each frame, they hardly move.
    for (let n = 0; n < 8; n++) {
      const l = this.leaves[(this.turn = (this.turn + 1) % LEAVES)]
      if (Math.hypot(l.x - x, l.z - z) < LEAF_REACH && isWater(l.x, l.z)) continue
      const a = Math.random() * 6.28, r = LEAF_REACH * Math.sqrt(Math.random()) * 0.98
      l.x = x + Math.cos(a) * r; l.z = z + Math.sin(a) * r
      if (!isWater(l.x, l.z)) l.x = 1e6
      // The wind lays many of them against the wall.
      else if (Math.random() < 0.45) {
        const c = Math.cos(a), s = Math.sin(a)
        for (let q = 0; q < 14 && isWater(l.x + c * 0.4, l.z + s * 0.4); q++) { l.x += c * 0.4; l.z += s * 0.4 }
        if (Math.hypot(l.x - x, l.z - z) > LEAF_REACH) l.x = 1e6
      }
      // Often several lie together.
      else if (Math.random() < 0.6) {
        const o = this.leaves[(this.turn + 1 + Math.floor(Math.random() * 4)) % LEAVES], cx = o.x + (Math.random() - 0.5) * 0.7, cz = o.z + (Math.random() - 0.5) * 0.7
        if (Math.hypot(cx - x, cz - z) < LEAF_REACH && isWater(cx, cz)) { l.x = cx; l.z = cz }
      }
    }
    this.leaves.forEach((l, i) => {
      l.x += (flow.x + 0.012 * Math.sin(time * 0.21 + i)) * dt; l.z += (flow.y + 0.012 * Math.cos(time * 0.17 + i * 2)) * dt
      l.yaw += l.spin * dt * 0.12
      this.o.position.set(l.x, LEVEL + 0.004 + swellHeight(l.x,l.z), l.z)
      this.o.rotation.set(0.05 * Math.sin(time * 1.3 + i), l.yaw, 0.05 * Math.cos(time * 1.6 + i * 3), 'YXZ')
      this.o.scale.setScalar(0.075 * l.s); this.o.updateMatrix(); m.setMatrixAt(i, this.o.matrix)
    })
    m.instanceMatrix.needsUpdate = true
  }

  dispose() {
    this.herd.dispose()
    const m = this.litter
    if (m) { const mat = m.material as THREE.MeshStandardMaterial; mat.map?.dispose(); mat.dispose(); m.geometry.dispose(); m.dispose() }
    for (let i = 0; i < BIRDS; i++) ripples.wake(i, 0, 0, 0, 0, 0)
    this.group.removeFromParent()
  }
}
