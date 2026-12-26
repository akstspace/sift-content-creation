import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Simulation } from './physics.mjs'

async function setup(t, options = {}) {
  const sim = new Simulation({ scene:new T.Scene() }, { floor:false, gravity:0, sound:1, ...options })
  t.after(() => sim.dispose())
  await sim.ready()
  return sim
}

function box(sim, mode, x, width, options = {}) {
  const mesh = new T.Mesh(new T.BoxGeometry(width,.2,.2))
  mesh.position.x = x
  return sim.body(mesh, { mode, mass:2, response:'none', linearDamping:0, ...options })
}

for (const mode of ['fixed','dynamic','kinematic']) {
  test(`dynamic–${mode} contact without an impulse stays silent and cannot release a mount`, async t => {
    const sim = await setup(t)
    const target = box(sim,mode,0,.2,{ response:'topple', threshold:1 })
    const piece = box(sim,'dynamic',-.19,.2,{ velocity:[6,0,0] })
    sim.advance(0)
    // Keep collision detection active but disable solving in both the live
    // world and the snapshot used to predict failure of the fixed mount.
    piece.colliders[0].setSolverGroups(0)
    sim.advance(1/sim.hz)
    assert.equal(sim.events.length,1)
    const [hit] = sim.events
    assert.ok(!hit.sensor && hit.speed > 5)
    assert.equal(hit.impulse,0)
    assert.equal(hit.energy,0)
    assert.equal(hit.dissipated,0)
    assert.equal(sim.cues.length,0)
    assert.equal(target.damage,0)
    assert.equal(target.mode,mode)
  })
}

test('a fast CCD strike still releases a mount and sounds on the solved impact', async t => {
  const sim = await setup(t,{ ccdSteps:1 })
  const mount = box(sim,'fixed',0,.02,{ response:'topple', threshold:5 })
  const shot = box(sim,'dynamic',-.36,.1,{ mass:20, velocity:[72,0,0] })
  sim.advance(0)
  sim.advance(4/sim.hz)
  assert.ok(sim.events.some(e => e.impulse > 0 && e.energy > 5))
  assert.ok(sim.events.every(e => e.impulse > 0 || e.energy === 0))
  assert.equal(sim.cues.length,1)
  assert.ok(mount.detached && shot.rb.linvel().x > 36, 'the mount must give way before the shot stops')
})

test('prescribed motion retains relative-mass energy without a solver impulse', async t => {
  // At 6 m/s the effective mass is 2 kg against a wall or 1 kg against a peer.
  for (const [mode,energy] of [['fixed',36],['kinematic',18]]) {
    const sim = await setup(t)
    box(sim,mode,0,.2)
    const driver = box(sim,'kinematic',-.19,.2)
    sim.advance(0)
    driver.target.position.x += .05
    sim.advance(1/sim.hz)
    const [hit] = sim.events
    assert.equal(hit.impulse,0)
    assert.ok(Math.abs(hit.energy-energy) < .001,mode)
    assert.equal(hit.dissipated,hit.energy)
    assert.equal(sim.cues.length,1)
  }
})
