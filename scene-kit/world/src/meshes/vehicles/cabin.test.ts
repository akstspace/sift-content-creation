import { expect, test } from 'vitest'
import { Color, InstancedMesh, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { vehicle } from '../vehicles'
import { fields } from './car'
import { carSpec } from './cars'
import { type CabinJoint, type CabinSeat, FX } from './form'
import { scriptedCar, seatPlan } from './motion'
import { Traffic } from '../../world/traffic'

const count = (mask: ArrayLike<number>) => Array.from(mask).reduce((sum, word) => sum + word.toString(2).replaceAll('0', '').length, 0)

test.each(['sedan', 'taxi-gb', 'truck-box', 'delivery-us', 'bus-gb', 'school-bus-us', 'tuktuk-in', 'tuktuk-th'] as const)('%s uses one driver and stable passenger seats through stops, turns and LOD changes', id => {
  const model = vehicle(id), near = model.near, mid = model.mid!
  const seats = near.userData.seats as CabinSeat[]
  expect(seats.filter(s => s.kind === 'driver')).toHaveLength(1)
  expect(seats.length).toBeLessThanOrEqual(96)
  expect(mid.userData.seats.map((s: CabinSeat) => s.kind)).toEqual(seats.map(s => s.kind))
  const a = scriptedCar(near, 0.471)!, b = scriptedCar(mid, 0.471)!
  const { seatId, occupied } = a.geometry.attributes
  const before = Array.from(occupied.array)
  expect(Array.from(b.geometry.attributes.occupied.array)).toEqual(before)
  expect(a.geometry.drawRange.start).toBeGreaterThan(0)
  expect(occupied.getX(0) & 1).toBe(1)
  expect(new Set(seats.map(s => seatId.getX(s.start))).size).toBe(seats.length)
  for (const seat of seats) {
    expect(seatId.getX(seat.start) === 1).toBe(seat.kind === 'driver')
    expect(seatId.getX(seat.start)).toBe(seatId.getX(seat.end - 1))
  }
  for (const [d, angle] of [[0.003, 0], [0.2, 0.04], [0, 0], [-0.1, -0.02]]) {
    a.step(d, angle, 1 / 24)
    expect(a.geometry.drawRange.start).toBe(0)
    expect(Array.from(occupied.array)).toEqual(before)
  }
  for (const n of [0, 1, 3, 1000]) {
    const rig = new Traffic().rig(near, 0.2, true, n)!
    expect(count(rig.geometry.attributes.occupied.array)).toBe(Math.min(n + 1, seats.length))
  }
  expect(near.drawRange.start).toBeGreaterThan(0)
  expect(near.attributes.occupied).toBeUndefined()
})

test('seeded parties vary and a single taxi fare always rides at a rear window', () => {
  const seats = vehicle('taxi-gb').near.userData.seats as CabinSeat[]
  const masks = new Set<number>()
  for (let i = 0; i < 32; i++) {
    masks.add(seatPlan(seats, i / 32).x)
    const solo = seatPlan(seats, i / 32, 1).x
    expect(seats[Math.log2(solo - 1)].kind).toBe('taxi')
  }
  expect(masks.size).toBeGreaterThan(3)
})

test.each(['tuktuk-in','tuktuk-th'] as const)('%s keeps both articulated cuffs aligned with the handlebar', id => {
  const model = vehicle(id).near
  const joints = model.userData.joints as CabinJoint[]
  const hands = joints.filter(j => j.tilt > 1.5 && j.end <= model.userData.seats[0].end)
  expect(hands).toHaveLength(2)
  for (const hand of hands) {
    const cuff = joints.find(j => j.end === hand.start && j.tilt === -8)!
    expect(cuff.centre[1]).toBeCloseTo(1)
    expect(cuff.centre[0]).toBeCloseTo(hand.centre[0])
    expect(cuff.centre[2]).toBeCloseTo(hand.centre[2])
    expect(hand.end-hand.start).toBeGreaterThan(200)
  }
})

test('both shader passes hide empty seats and follow the steering joints', () => {
  const rig = new Traffic().rig(vehicle('taxi-gb').near, 0.41, true, 1)!
  for (const [material, source] of [[rig.material, ShaderLib.physical], [rig.depth, ShaderLib.depth]] as const) {
    const shader = { ...source, uniforms: {} }
    material.onBeforeCompile(shader as never, {} as WebGLRenderer)
    expect(shader.vertexShader).toContain('int(occupied[bit / 24])')
    expect(shader.vertexShader).toContain('cabinTurn(transformed - hub.xyz)')
    if (material === rig.material) {
      expect(shader.vertexShader).toContain('vPerson = seatId > 0.')
      expect(shader.fragmentShader).toContain('texture2D(uFaceB, vColor.rg)')
    }
  }
})

test('ambient traffic preserves the party through far, mid and near draws and instance reordering', () => {
  const traffic = new Traffic(2)
  for (const seed of [0.2, 0.6]) traffic.cars.push({ on: true, id: 'sedan', shape: 0, seed, paint: new Color(), x: 0, y: 0, z: 0, heading: 0, travel: 1, brake: 1, steer: 0.2 } as Traffic['cars'][number])
  const draw = (distance: number) => {
    traffic['draw'](distance, 0, 0)
    const mesh = traffic.group.children.find(m => m instanceof InstancedMesh && m.visible && m.geometry.attributes.occupied) as InstancedMesh
    return mesh.geometry.attributes.occupied
  }
  draw(100)
  expect(traffic.cars[0].occupants).toBeUndefined()
  const mid = draw(22), party = traffic.cars[0].occupants!
  expect(mid.getX(0)).toBe(party.x)
  draw(100)
  traffic.cars.reverse()
  const near = draw(5)
  expect(traffic.cars[1].occupants).toBe(party)
  expect(near.getX(1)).toBe(party.x)
  expect(near.getX(0)).toBe(traffic.cars[0].occupants!.x)
})

test.each(['suv', 'sedan'] as const)('%s front shoulders meet the backrests with room for both heads', id => {
  const spec = carSpec(id, 0), { cab } = fields(spec), model = vehicle(id)
  for (const g of [model.near, model.mid!]) {
    const seats = g.userData.seats as CabinSeat[], joints = g.userData.joints as CabinJoint[]
    const { position, surf } = g.attributes
    const wheel = joints.find(j => j.tilt > 0)!
    for (const kind of ['driver', 'front']) {
      const seat = seats.find(s => s.kind === kind)!
      const head = joints.find(j => j.start === seat.start)!
      let roof = -Infinity, rear = -Infinity, shoulder = -Infinity
      for (let i = head.start; i < head.end; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
        roof = Math.max(roof, cab(x, y, z))
        rear = Math.max(rear, z)
      }
      // Distance to the restraint's front face, allowing for the head mesh itself.
      const gap = spec.seats[0] + 0.37 - 0.055 - rear
      expect(gap).toBeGreaterThan(0.025)
      expect(gap).toBeLessThan(0.12)
      expect(roof).toBeLessThan(-0.02)
      for (let i = head.end; i < seat.end; i++) {
        const y = position.getY(i), below = head.centre[1] - y
        if (surf.getX(i) !== FX.cloth || below < 0.27 || below > 0.4) continue
        const back = spec.seats[0] + 0.28 + (y - spec.frame.belt + 0.11) * Math.tan(0.24)
        shoulder = Math.max(shoulder, position.getZ(i) - back + 0.085)
      }
      expect(shoulder).toBeGreaterThan(-0.035)
      expect(shoulder).toBeLessThan(0.075)
      if (kind === 'driver') expect(head.centre[2] - wheel.centre[2]).toBeLessThan(0.65)
      else expect(Math.abs(head.centre[0] - wheel.centre[0])).toBeGreaterThan(0.5)
    }
  }
})

test.each([['sedan', 0.182], ['suv', 0.182], ['bus-gb', 0.22], ['truck-box', 0.182]] as const)('%s keeps wrists on the steering rim and elbows anchored', (id, radius) => {
  const source = vehicle(id).near, rig = scriptedCar(source, 0.3, true)!
  const { position, hub, surf, drive } = rig.geometry.attributes
  const joints = source.userData.joints as CabinJoint[]
  const head = joints.find(j => j.tilt === -1)!
  expect(surf.getX(head.start)).toBe(FX.face)
  expect(hub.getW(head.start)).toBe(-1)
  const rotating = joints.filter(j => j.tilt > 0)
  expect(rotating).toHaveLength(5) // rim, two wrists and two hands
  for (const j of rotating) expect(j.centre).toEqual(rotating[0].centre)
  const elbows = joints.filter(j => j.tilt === -2)
  expect(elbows).toHaveLength(2)
  for (const elbow of elbows) {
    const wrist = rotating.find(j => j.end === elbow.start)!
    expect(hub.getW(wrist.start)).toBeCloseTo(wrist.tilt)
    expect(hub.getW(elbow.start)).toBe(-2)
    // Exclude the repeated vertex at the cylinder seam when locating the ring centre.
    const grip = new Vector3()
    for (let i = wrist.start; i < wrist.end - 1; i++) grip.add(new Vector3().fromBufferAttribute(position, i))
    grip.divideScalar(wrist.end - wrist.start - 1).sub(new Vector3(...wrist.centre)).applyAxisAngle(new Vector3(1, 0, 0), -wrist.tilt)
    expect(grip.z).toBeCloseTo(0, 5)
    expect(grip.length()).toBeCloseTo(radius, 5)
  }
  rig.step(0.2, 0.04, 1 / 24)
  const before = Array.from(drive.array)
  rig.step(0, 0, 0)
  expect(Array.from(drive.array)).toEqual(before)
})
