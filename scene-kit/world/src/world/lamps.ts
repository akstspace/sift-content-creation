import * as THREE from 'three'
import { LAMPS, env } from './materials'

export interface LampSpot { x: number; y: number; z: number; color: number; power: number; authored?: boolean }
interface Fixture { object: THREE.Object3D; bulbs: LampSpot[]; spots: LampSpot[] }

/** Candela for a lamp of power 1 */
const GLOW = 52

/**
 * Street light after dark. A handful of real light sources hop to the lamps nearest to the viewer and light everything
 * there. The ground and the walls also know the next couple of dozen lamps (LAMP_GLSL), for the pools of light down the road.
 */
export class LampLights {
  readonly group = new THREE.Group()
  private readonly lights: THREE.PointLight[]
  private readonly spots: LampSpot[] = []
  private mapped: LampSpot[] = []
  private next = -Infinity
  private lastTime = -Infinity
  private queryX = 0
  private queryZ = 0
  private fixtures: Fixture[] = []
  private readonly point = new THREE.Vector3()
  constructor(count = 4) {
    this.lights = Array.from({ length: Math.min(count, 4) }, () => {
      const light = new THREE.PointLight(0xffd9a0, 0, 30, 2)
      this.group.add(light)
      return light
    })
  }
  /** Scripted fixtures share the bounded light pool with automatic street lamps. */
  attach(object: THREE.Object3D, bulbs: LampSpot[]) {
    this.fixtures.push({ object, bulbs, spots: bulbs.map(b => ({ ...b, authored:true })) })
    this.next = -Infinity
  }
  private authored(out: LampSpot[]) {
    for (const { object, bulbs, spots } of this.fixtures) {
      let root = object
      while (root.visible && root.parent) root = root.parent
      if (!root.visible || !(root as THREE.Scene).isScene) continue
      object.updateWorldMatrix(true, false)
      const m = object.matrixWorld.elements, scale = Math.hypot(m[4], m[5], m[6])
      for (const [i,bulb] of bulbs.entries()) {
        const spot = spots[i]
        this.point.set(bulb.x, bulb.y, bulb.z).applyMatrix4(object.matrixWorld)
        spot.x = this.point.x; spot.y = this.point.y; spot.z = this.point.z
        spot.color = bulb.color
        spot.power = bulb.power * Math.min(4, scale * scale)
        if (spot.power > 0) out.push(spot)
      }
    }
  }
  update(dt: number, time: number, night: number, x: number, z: number, near: (x: number, z: number, r: number) => LampSpot[]) {
    // Ease in as the sun gets low, reaching full output around sunset.
    const glow = GLOW * THREE.MathUtils.smoothstep(night, .12, .72)
    if (!glow) {
      this.next = -Infinity
      env.uLampN.value = 0
      for (const light of this.lights) light.intensity = 0
      return
    }

    // Cache the map query only. A cut or seek can land inside its normal refresh interval.
    const elapsed = time - this.lastTime
    this.lastTime = time
    const seek = dt <= 0 || elapsed < 0 || elapsed > dt + .001
    if (time >= this.next || seek || Math.hypot(x - this.queryX, z - this.queryZ) > 6) {
      this.next = time + 0.4
      this.queryX = x; this.queryZ = z
      this.mapped = near(x, z, 110)
    }

    const spots = this.spots
    spots.length = 0
    for (const s of this.mapped) if (s.power > 0) spots.push(s)
    this.authored(spots)
    const distanceSq = (s: LampSpot) => (s.x - x) ** 2 + (s.z - z) ** 2
    spots.sort((a, b) => distanceSq(a) - distanceSq(b))
    const n = Math.min(LAMPS, spots.length)
    for (let i = 0; i < n; i++) {
      const s = spots[i], light = this.lights[i], power = s.power * glow
      // Hand off to the shader by distance so even the first frame of a shot has the right light.
      let real = 0
      if (light) {
        real = power * (1 - THREE.MathUtils.smoothstep(Math.sqrt(distanceSq(s)), 30, 40))
        light.intensity = real
        light.position.set(s.x, s.y - .12, s.z)
        light.color.set(s.color)
      }
      env.uLamp.value[i].set(s.x, s.y, s.z, power - real)
      env.uLampCol.value[i].set(s.color)
    }
    for (let i = n; i < this.lights.length; i++) this.lights[i].intensity = 0
    env.uLampN.value = n
  }
}
