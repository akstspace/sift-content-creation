// The same fixed-tick simulation runs in Chromium and in the headless tests.
// Positions are in Three world coordinates. Body origins stay at the model's
// pivot; Rapier computes a separate centre of mass for compound colliders.
import { physicsProfile } from './physics-profiles.mjs'
import { collisionShapes } from './physics-shapes.mjs'
import { createJoint } from './physics-joints.mjs'
import { buoyancy } from './physics-water.mjs'
import { damage, shatter } from './physics-damage.mjs'
import { impacts } from './physics-contact.mjs'
import { breakaway, unfasten, restoreBounce } from './physics-breakaway.mjs'

let libraries
async function load() {
  const browser = typeof document !== 'undefined'
  const [{ default: R }, T] = await Promise.all([
    import(browser ? '/physics/rapier.mjs' : '@dimforge/rapier3d-compat'),
    import(browser ? '/three/build/three.module.js' : 'three'),
  ])
  await R.init()
  return { R, T }
}
export async function createRuntime(sim) {
  const { R, T } = await (libraries ??= load())
  const map = sim.map && await import('./physics-map.mjs')
  const rt = new Runtime(sim, R, T)
  rt.mapColliders = map?.mapColliders
  return rt
}

const xyz = ([x,y,z]) => ({ x,y,z })
const rot = ([x,y,z,w]) => ({ x,y,z,w })
const array = p => [p.x,p.y,p.z]
const zero = [0,0,0]
const identity = [0,0,0,1]
const volume = p => p.size ? p.size[0]*p.size[1]*p.size[2]
  : Math.PI * p.radius**2 * ((p.height ?? 0) + (p.type === 'cylinder' ? 0 : 4*p.radius/3))

function descriptor(R, part) {
  const C = R.ColliderDesc
  switch (part.type) {
    case 'floor': return new C(new R.HalfSpace({ x:0, y:1, z:0 }))
    case 'box': return C.cuboid(...part.size.map(n => n/2))
    case 'cylinder': return C.cylinder(part.height/2, part.radius)
    case 'capsule': return C.capsule(part.height/2, part.radius)
    case 'ball': return C.ball(part.radius)
    case 'hull': return C.convexHull(part.vertices)
    default: throw new Error(`Unknown collision shape: ${part.type}`)
  }
}

function pose(T, h) {
  const { target: t } = h
  if (t.isMesh) return { p: t.position.clone(), q: t.quaternion.clone() }
  const y = t.actor ? (t.ground ?? 0) + (t.up ?? 0) + (t.seat?.thing.up ?? 0) : t.y
  const p = new T.Vector3(t.x, y, t.z)
  const q = new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP, -t.heading)
  return { p, q }
}

// Kinematic scripts animate the model pivot, whereas contact velocities are
// evaluated about the centre of mass. Derive both from this tick's motion.
function motion(T,h,from,to,dt) {
  const c = new T.Vector3().copy(h.rb.localCom())
  const a = c.clone().applyQuaternion(from.q).add(from.p)
  h.v = c.applyQuaternion(to.q).add(to.p).sub(a).divideScalar(dt)
  const delta = to.q.clone().multiply(from.q.clone().invert()).normalize()
  h.w = new T.Vector3(delta.x,delta.y,delta.z)
  const n = h.w.length()
  if (n > 1e-10) h.w.multiplyScalar((delta.w < 0 ? -2 : 2)*Math.atan2(n,Math.abs(delta.w))/(n*dt))
  h.com = a
}

// The structure's blocks are already in the mesh's local coordinates. Preserve
// holes, offset pivots and colours instead of fitting a single wall-sized box.
function geometry(T, h) {
  const { target: t, options: o, entry } = h
  const scale = t.isMesh ? 1 : t.actor ? (t.tall ?? 1) : t.scale ?? 1
  if (!Number.isFinite(scale) || scale <= 0) throw new RangeError(`${h.name}: scale must be positive`)
  if (t.held) throw new Error(`${h.name}: a held prop cannot also have a rigid body`)
  const root = t.isMesh ? t : t.group
  if (root?.parent && !root.parent.isScene) throw new Error(`${h.name}: physics needs a scene-root object`)
  let parts = o.shapes
  if (t.isMesh && !parts) {
    const g = t.geometry
    if (!g.boundingBox) g.computeBoundingBox()
    const b = g.boundingBox
    parts = (t.userData.physicsBoxes ?? [{ type: 'box', size: b.getSize(new T.Vector3()).toArray(), center: b.getCenter(new T.Vector3()).toArray() }])
      .map(p => ({ ...p, center: p.center.map((v,i) => v*t.scale.getComponent(i)), size: p.size.map((v,i) => Math.max(.001, Math.abs(v*t.scale.getComponent(i)))) }))
  }
  if (!parts) {
    const measured = t.size && !t.actor ? t.size.map(v => v/scale) : entry.size
    parts = collisionShapes({ ...entry, size: measured }, scale)
  }
  if (!parts.length) throw new Error(`${h.name}: empty collider`)
  const box = new T.Box3()
  for (const p of parts) {
    const r = p.radius ?? 0, end = p.type === 'cylinder' ? 0 : 2*r
    const dims = p.size ?? [2*r,(p.height ?? 0) + end,2*r]
    if (!dims.every(x => Number.isFinite(x) && x > 0) || !p.center.every(Number.isFinite)) throw new Error(`${h.name}: invalid collider`)
    const b = new T.Box3().setFromCenterAndSize(new T.Vector3(), new T.Vector3(...dims))
    if (p.rotation) b.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(...p.rotation)))
    box.union(b.translate(new T.Vector3(...p.center)))
  }
  h.size = box.getSize(new T.Vector3()).toArray(); h.center = box.getCenter(new T.Vector3()).toArray()
  h.scale = scale; h.parts = parts; h.root = root
  const profile = physicsProfile(entry.size ? entry : { ...entry, size: h.size.map(n => n/scale) }, scale)
  const spec = h.spec = { ...profile, ...o }
  if (h.living) { spec.mode = 'kinematic'; spec.response = 'none' }
  if (spec.sensor) spec.response = 'none'
  if (spec.waterline !== undefined) {
    const hull = entry.kind === 'boat' && parts[0].size ? parts[0] : h
    const draft = spec.draft ?? Math.min(hull.size[1]*.6, Math.max(hull.size[1]*.3, -(entry.base ?? 0)*scale))
    if (draft >= hull.size[1]) throw new RangeError(`${h.name}: draft must be below hull height`)
    h.fluid = { center: hull.center, size: hull.size, mass: spec.mass, waterline: spec.waterline, draft, drag: spec.drag ?? 1, gravity: h.sim.gravity * (spec.gravityScale ?? 1) }
  }
  h.mode = spec.mode
}

class Runtime {
  constructor(sim, R, T) {
    this.sim = sim; this.R = R; this.T = T
    this.scene = sim.stage.scene ?? globalThis.gt?.scene
    this.world = new R.World({ x:0, y:-sim.gravity, z:0 })
    this.dt = 1/sim.hz; this.world.timestep = this.dt
    this.world.numSolverIterations = sim.iterations; this.world.maxCcdSubsteps = sim.ccdSteps
    this.queue = new R.EventQueue(true)
    this.owners = new Map(); this.moving = new Set(); this.debris = new Set()
    this.pendingQuery = new Set()
    this.anchors = new Set()
    this.tick = 0; this.last = 0; this.next = 0; this.cursor = 0
  }

  add(h, p, q) {
    const { R, sim } = this, { spec, mode } = h
    if (![...p,...q].every(Number.isFinite)) throw new Error(`${h.name}: nonfinite position or rotation`)
    const D = R.RigidBodyDesc
    const desc = mode === 'fixed' ? D.fixed() : mode === 'kinematic' ? D.kinematicPositionBased() : D.dynamic()
    desc.setTranslation(...p).setRotation(rot(q)).setCcdEnabled(spec.ccd ?? true)
      .setLinearDamping(spec.linearDamping ?? .025).setAngularDamping(spec.angularDamping ?? .14)
      .setGravityScale(spec.gravityScale ?? 1)
    if (spec.lockRotation) desc.lockRotations()
    if (mode === 'dynamic') desc.setLinvel(...(spec.velocity ?? zero)).setAngvel(xyz(spec.spin ?? zero))
    const weights = h.parts.map(p => p.volume ?? volume(p)), total = weights.reduce((s,n) => s+n,0)
    const wet = sim.wetness ?? sim.stage.wetness ?? 0
    const friction = spec.friction * (1 - wet * (spec.material === 'rubber' ? .19 : .32))
    const contacts = R.ActiveCollisionTypes.ALL & ~R.ActiveCollisionTypes.FIXED_FIXED
    const groups = (((spec.group ?? 1) << 16) | (spec.mask ?? 65535)) >>> 0
    const descriptors = h.parts.map((part, i) => {
      const shape = descriptor(R, part)
      if (!shape) throw new Error(`Cannot form a convex hull for ${h.name}`)
      shape.setTranslation(...part.center).setRotation(rot(part.rotation ?? identity))
        .setFriction(friction).setRestitution(spec.restitution).setMass(spec.mass * weights[i]/total)
        .setSensor(!!spec.sensor).setCollisionGroups(groups).setActiveCollisionTypes(contacts)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS | R.ActiveEvents.CONTACT_FORCE_EVENTS)
      // Free-rolling tyres lose much less energy along the axle's normal
      // than a solid block sliding flat over the ground.
      if (h.entry?.kind === 'vehicle' && part.type === 'cylinder' && part.rotation && part.center[1] <= part.radius+.001) {
        shape.setFriction(.018).setFrictionCombineRule(R.CoefficientCombineRule.Min)
        ;(h.wheels ??= []).push(i)
      }
      return shape
    })
    const rb = h.rb = this.world.createRigidBody(desc)
    h.serial = this.next++
    h.colliders = descriptors.map(shape => {
      const c = this.world.createCollider(shape, rb)
      this.owners.set(c.handle, h)
      return c
    })
    rb.recomputeMassPropertiesFromColliders()
    if (h.target || h.fragmentOf) {
      const com = new this.T.Vector3().copy(rb.localCom())
      h.reach = Math.max(...h.parts.map(part=>{
        const r = part.size ? .5*Math.hypot(...part.size) : part.reach ?? ((part.height??0)*.5+part.radius)
        return r+com.distanceTo(new this.T.Vector3(...part.center))
      }))
      if (breakaway(h)) {
        h.anchor = new this.T.Vector3().copy(rb.worldCom())
        this.anchors.add(h)
      }
    }
    if (mode !== 'fixed') this.moving.add(h)
    this.pendingQuery.add(h)
    if (h.target?.show === false || h.root?.visible === false) rb.setEnabled(false)
  }
  obstacle(part) {
    const { id, material, center, rotation, ...shape } = part
    const spec = { material, friction: .78, restitution: .04, response:'none', mass:1, ccd:false }
    this.add({ name:id, spec, mode:'fixed', parts:[{ ...shape, center:zero }] }, center, rotation ?? identity)
  }
  rehearse(dt) {
    for (const h of this.sim.bodies) h.rehearsal = { pose:pose(this.T,h), dt }
  }
  start() {
    const { sim, T } = this
    const y = sim.floor ?? (sim.map ? -.12 : sim.stage.floor ?? sim.stage.level?.(sim.stage.o.x, sim.stage.o.z) ?? 0)
    // A very large cuboid loses contact precision against small curved
    // shapes. A plane provides continuous support at any map coordinate.
    if (y !== false) this.obstacle({ id:'floor', type:'floor', center:[0,y,0], volume:1, material:'stone' })
    if (sim.map) for (const p of this.mapColliders(sim.stage.world ?? globalThis.gt.world, sim.map)) this.obstacle(p)
    for (const h of sim.bodies) {
      geometry(T,h)
      const pose0 = h.sample = pose(T,h)
      this.add(h, pose0.p.toArray(), pose0.q.toArray())
      if (h.mode === 'kinematic' && h.rehearsal) motion(T,h,h.rehearsal.pose,pose0,h.rehearsal.dt)
    }
    for (const j of sim.joints) j.joint = createJoint(this.R,this.world,j.a.rb,j.b.rb,j.options)
    sim.commands.sort((a,b) => a.tick-b.tick)
    this.commands()
  }
  release(h) {
    if (h.mode === 'dynamic' || h.broken || h.living) return false
    const { rb, spec } = h
    const v = h.v ?? rb.linvel(), w = h.w ?? rb.angvel()
    rb.setBodyType(this.R.RigidBodyType.Dynamic,true)
    rb.recomputeMassPropertiesFromColliders()
    rb.setLinvel(spec.velocity ? xyz(spec.velocity) : v,true); rb.setAngvel(spec.spin ? xyz(spec.spin) : w,true)
    rb.enableCcd(spec.ccd ?? true)
    h.mode = 'dynamic'; h.detached = true; this.moving.add(h)
    this.anchors.delete(h)
    return true
  }
  commands() {
    const { commands } = this.sim
    while (this.cursor < commands.length && commands[this.cursor].tick <= this.tick) {
      const { body:h, type, value, point } = commands[this.cursor++]
      if (h.broken) continue
      if (type === 'release') this.release(h)
      if (type === 'impulse') {
        if (h.mode !== 'dynamic') throw new Error(`${h.name}: release the body before applying an impulse`)
        if (point) h.rb.applyImpulseAtPoint(xyz(value),xyz(point),true)
        else h.rb.applyImpulse(xyz(value),true)
      }
      if (type === 'break') shatter(this,h,point ?? array(h.rb.worldCom()),value)
    }
  }
  remove(h) {
    this.anchors.delete(h)
    this.pendingQuery.delete(h)
    for (const c of h.colliders) this.owners.delete(c.handle)
    this.world.removeRigidBody(h.rb); this.moving.delete(h)
    if (this.debris.delete(h)) {
      h.root.removeFromParent(); h.root.geometry.dispose()
      if (!h.sharedMaterial) h.root.material.dispose()
      if (h.root.isInstancedMesh) h.root.dispose()
    }
  }
  advance(t) {
    if (t < this.last) throw new RangeError('Physics takes advance in time. Rebuild the shot to seek backwards.')
    const { sim, T, dt } = this, end = Math.floor(t * sim.hz + 1e-8)
    sim.events.length = 0
    for (const h of sim.bodies) if (!h.broken) {
      const active = h.target.isMesh ? h.root.visible : h.target.show !== false
      if (!h.target.isMesh && h.root) h.root.visible = active
      if (h.mode === 'kinematic') {
        h.goal = pose(T,h)
        if (!h.rb.isEnabled() && active) {
          h.sample = h.goal; h.rb.setTranslation(h.goal.p,true); h.rb.setRotation(h.goal.q,true)
        }
      }
      if (h.rb.isEnabled() !== active) {
        h.rb.setEnabled(active)
        if (active) this.pendingQuery.add(h)
      }
    }
    while (this.tick < end) {
      const alpha = Math.min(1, ((this.tick+1)*dt-this.last) / (t-this.last))
      for (const h of this.moving) {
        const { rb } = h
        if (h.expires <= this.tick) { this.remove(h); continue }
        if (!rb.isEnabled()) continue
        if (h.mode === 'kinematic') {
          const p = h.sample.p.clone().lerp(h.goal.p,alpha), q = h.sample.q.clone().slerp(h.goal.q,alpha)
          rb.setNextKinematicTranslation(p); rb.setNextKinematicRotation(q)
          motion(T,h,{ p:new T.Vector3().copy(rb.translation()), q:new T.Quaternion().copy(rb.rotation()) },{ p,q },dt)
        } else {
          if (h.fluid) buoyancy(rb,h.fluid,dt)
          if (h.wheels && !rb.isSleeping()) this.traction(h)
          h.v = rb.linvel(); h.w = rb.angvel(); h.com = rb.worldCom()
        }
      }
      const predicted = unfasten(this)
      this.world.step(this.queue); this.tick++; this.pendingQuery.clear()
      restoreBounce(this,predicted)
      for (const event of impacts(this)) {
        if (event.a.broken || event.b.broken) continue
        if (!event.sensor) {
          const a = predicted?.get(event.a), b = predicted?.get(event.b)
          damage(this,event.a,event,-1,a?.source===event.b ? a.hit : undefined)
          damage(this,event.b,event,1,b?.source===event.a ? b.hit : undefined)
        }
        sim.record(event)
      }
      this.commands()
    }
    for (const h of sim.bodies) if (h.mode === 'kinematic') {
      h.sample = h.goal
      const car = h.target
      if (car.rig && !h.broken) this.roll(h,car.x,car.z,car.heading,t-this.last)
    }
    for (const h of this.moving) if (h.mode === 'dynamic') this.sync(h,t-this.last,Math.max(0,t-end*dt))
    this.last = t
  }
  traction(h) {
    const { T, world, dt } = this, { rb } = h
    const axle = new T.Vector3(1,0,0).applyQuaternion(rb.rotation())
    if (Math.abs(axle.y) > .5) return
    axle.y = 0; axle.normalize()
    let load = 0
    for (const i of h.wheels) {
      const tyre = h.colliders[i]
      world.contactPairsWith(tyre, c => world.contactPair(tyre,c,m => {
        if (Math.abs(m.normal().y) < .7) return
        for (let k=0;k<m.numContacts();k++) load += m.contactImpulse(k)
      }))
    }
    if (!load) return
    const wet = this.sim.wetness ?? this.sim.stage.wetness ?? 0
    const limit = Math.min(load,h.spec.mass*this.sim.gravity*dt*2) * h.spec.friction * (1-.32*wet)
    const lateral = axle.dot(rb.linvel())*rb.mass()
    rb.applyImpulse(axle.multiplyScalar(-Math.sign(lateral)*Math.min(limit,Math.abs(lateral))),false)
  }
  roll(h,x,z,heading,elapsed) {
    const from = h.previous
    if (from && elapsed > 0) {
      const turn = heading-from.heading
      const distance = (x-from.x)*Math.sin(heading) - (z-from.z)*Math.cos(heading)
      h.target.rig.step(distance/h.scale, Math.atan2(Math.sin(turn),Math.cos(turn)),elapsed)
    }
    h.previous = { x,z,heading }
  }
  sync(h, elapsed, remainder = 0) {
    const { target:t, root, rb } = h
    const p = new this.T.Vector3().copy(rb.translation()), q = new this.T.Quaternion().copy(rb.rotation())
    // Fractional frames (e.g. 48 fps at 120 Hz): advance only the displayed
    // transform by the remaining fraction. Never change the solver's clock.
    if (remainder > 1e-9 && rb.isEnabled() && !rb.isSleeping()) {
      const w = new this.T.Vector3().copy(rb.angvel()), turn = w.length()*remainder
      const about = new this.T.Vector3().copy(rb.worldCom())
      if (turn > 1e-10) {
        const delta = new this.T.Quaternion().setFromAxisAngle(w.normalize(),turn)
        p.sub(about).applyQuaternion(delta).add(about); q.premultiply(delta)
      }
      p.addScaledVector(rb.linvel(),remainder)
    }
    if (t && !t.isMesh) {
      t.heading = Math.atan2(-2*(q.x*q.z + q.w*q.y), 1-2*(q.y*q.y+q.x*q.x))
      if (t.rig) this.roll(h,p.x,p.z,t.heading,elapsed)
      const vel = rb.linvel(); t.v = Math.hypot(vel.x,vel.z)
      t.x = t.px = p.x; t.z = t.pz = p.z; t.ground = p.y-(t.up ?? 0)
      const o = this.sim.stage.o, sn = Math.sin(o.h), cs = Math.cos(o.h)
      t.d = sn*(p.x-o.x) - cs*(p.z-o.z); t.s = cs*(p.x-o.x) + sn*(p.z-o.z)
      root.visible = t.show !== false
    }
    root.position.copy(p); root.quaternion.copy(q)
  }
  ray(origin,direction,max,exclude) {
    const dir = new this.T.Vector3(...direction).normalize()
    const ray = new this.R.Ray(xyz(origin),dir)
    // The broad phase updates on step(). Frame zero, immediate fractures and
    // newly visible bodies must be queryable before another tick has elapsed.
    if (this.pendingQuery.size) this.world.propagateModifiedBodyPositionsToColliders()
    let hit = this.world.castRayAndGetNormal(ray,max,true,undefined,undefined,undefined,undefined,c => {
      const body = this.owners.get(c.handle)
      return body && body !== exclude && body.rb.isEnabled() && !this.pendingQuery.has(body)
    })
    let body = hit && this.owners.get(hit.collider.handle)
    for (const h of this.pendingQuery) {
      if (h === exclude || !h.rb.isEnabled()) continue
      for (const c of h.colliders) {
        const closer = c.castRayAndGetNormal(ray,hit?.timeOfImpact ?? max,true)
        if (closer && (!hit || closer.timeOfImpact < hit.timeOfImpact)) { hit = closer; body = h }
      }
    }
    return hit ? { body, distance:hit.timeOfImpact, point:array(ray.pointAt(hit.timeOfImpact)), normal:array(hit.normal) } : null
  }
  dispose() {
    for (const h of this.debris) this.remove(h)
    this.moving.clear(); this.owners.clear(); this.pendingQuery.clear(); this.anchors.clear(); this.queue.free(); this.world.free()
  }
}
