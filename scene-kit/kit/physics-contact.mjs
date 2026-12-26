// Copy contacts out of WASM before removing, releasing or fracturing a body.
// Resolve a compound impact once per pair per tick, keeping the strongest
// approaching contact. Resting contact forces alone must never break props.
export function impacts(rt, world = rt.world, queue = rt.queue) {
  const { owners, T, dt } = rt
  const pairs = new Map()
  function collect(i,j,impulse) {
    const a = owners.get(i), b = owners.get(j)
    if (!a || !b || a === b) return
    const key = `${Math.min(a.serial,b.serial)}:${Math.max(a.serial,b.serial)}`
    const old = pairs.get(key)
    if (!old || old.impulse < impulse) pairs.set(key, { i,j,a,b,impulse })
  }
  queue.drainCollisionEvents((i,j,started) => { if (started) collect(i,j,0) })
  queue.drainContactForceEvents(e => collect(e.collider1(),e.collider2(),e.totalForceMagnitude()*dt))
  const vec = v => new T.Vector3().copy(v)
  const events = []
  for (const { i,j,a,b,impulse } of pairs.values()) {
    const c1 = world.getCollider(i), c2 = world.getCollider(j)
    const point = new T.Vector3(), n = new T.Vector3()
    let count = 0
    world.contactPair(c1,c2,(m,flip) => {
      if (m.numSolverContacts() <= count) return
      point.set(0,0,0); count = m.numSolverContacts()
      for (let k=0;k<count;k++) point.add(m.solverContactPoint(k))
      point.multiplyScalar(1/count); n.copy(m.normal()).multiplyScalar(flip ? -1 : 1)
    })
    const sensor = !!(a.spec.sensor || b.spec.sensor)
    if (!count) {
      // Sensors have no solver manifold. A CCD pair may already have
      // separated after its last substep, so allow its travel distance.
      const dist = .01 + dt * ((a.v ? vec(a.v).length() : 0) + (b.v ? vec(b.v).length() : 0))
      const contact = c1.contactCollider(c2,dist)
      if (!contact) continue
      point.copy(contact.point1).lerp(contact.point2,.5); n.copy(contact.normal1)
    }
    const speedAt = h => {
      if (!h.v) return 0
      return vec(h.w).cross(point.clone().sub(h.com)).add(h.v).dot(n)
    }
    const speed = Math.max(0,speedAt(a)-speedAt(b))
    if (!sensor && speed < .25) continue
    // Breakaway mounts give way with their supported mass. Using infinite
    // inertia for a brittle pane would assign it the car's entire kinetic
    // energy, even if the script keeps the car moving through it.
    const invMass = h => h.mode !== 'fixed' || h.spec.response === 'fracture' || h.spec.response === 'topple' || h.spec.releaseOnImpact ? 1/h.spec.mass : 0
    const reduced = 1/Math.max(1e-12, invMass(a)+invMass(b))
    // CCD can report contact before the solver applies an impulse. Keep the
    // event, but don't fund sound or predict a release from closing speed
    // alone. Only kinematic–fixed and kinematic–kinematic lack a solver response.
    const driven = a.mode === 'kinematic' || b.mode === 'kinematic'
    const prescribed = driven && a.mode !== 'dynamic' && b.mode !== 'dynamic'
    const transferred = prescribed && impulse === 0 ? reduced*speed : Math.min(impulse, reduced*speed)
    const energy = sensor ? 0 : .5*transferred*speed
    // Impulse work at the contact incorporates both translation and spin.
    // Prescribed motion has an external power source. Free bodies can only
    // spend energy lost to the collision; an elastic rebound leaves none.
    const leaving = n.dot(c2.parent().velocityAtPoint(point)) - n.dot(c1.parent().velocityAtPoint(point))
    const lost = .5 * impulse * Math.max(0,speed-leaving)
    events.push({ a,b, sensor, time:(rt.tick + (world === rt.world ? 0 : 1))*dt, speed, impulse: sensor ? 0 : impulse,
      energy, dissipated: driven ? energy : Math.min(energy,lost), point:point.toArray(), normal:n.toArray() })
  }
  return events.sort((a,b)=>b.energy-a.energy)
}
