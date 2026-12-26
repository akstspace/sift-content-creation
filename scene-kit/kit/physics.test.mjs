import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { Simulation } from './physics.mjs'
import { physicsProfile } from './physics-profiles.mjs'
import { collisionShapes } from './physics-shapes.mjs'
import { Set as Stage, Thing } from './director.mjs'

const entries = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url)))
function set() {
  return Object.assign(Object.create(Stage.prototype), { film:{ studio:true }, floor:0, library:new Map(entries.map(q=>[q.id,q])),
    scene:new T.Scene(), o:{ x:0, z:0, h:0 }, things:[], waiting:[], T })
}
async function setup(t, options) {
  const stage = set(), sim = stage.physics(options)
  assert.equal(sim,stage.physics())
  t.after(() => sim.dispose())
  await stage.ready()
  return sim
}
function box(sim, pos, size, options={}) {
  const mesh = new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial())
  mesh.position.set(...pos); sim.stage.scene.add(mesh)
  return sim.stage.body(mesh, { mode:'dynamic', mass:1, response:'none', ...options })
}
const near = (a,b,tol=1e-4) => assert.ok(Math.abs(a-b) < tol,`${a} differs from ${b}`)

test('physics validates options in the dry run without a renderer or WASM', () => {
  const s = set()
  assert.throws(() => new Simulation(s,{ hz:0 }),/hz/)
  assert.throws(() => new Simulation(s,{ map:{} }),/mapped/)
  const sim = new Simulation(s)
  const guy = { actor:true, name:'actor' }
  assert.throws(() => sim.body(guy,{ response:'fracture' }),/non-destructive/)
  const actor = sim.body(guy)
  assert.throws(() => actor.break(),/actor/)
  assert.throws(() => sim.body(guy),/already/)
  for (const o of [{velocity:[0,0,Infinity]},{mass:0},{restitution:1.5},{mask:65536},{shapes:[{ type:'box',size:[1,0,1] }]},{pieces:99},{mode:'fly'}]) {
    assert.throws(() => sim.body(new T.Mesh(),o))
  }
})

test('studio bodies inherit wetness and an explicit dry solver still wins', async t => {
  for (const [options, expected] of [[{},.68], [{ wetness:0 },1]]) {
    const sim = await setup(t, options)
    sim.stage.wetness = 1
    const prop = box(sim,[0,1,0],[1,1,1],{ friction:.8,material:'wood' })
    sim.advance(0)
    near(prop.colliders[0].friction(), .8*expected)
  }
})

test('live physics runs on integer ticks and can be sampled at 12, 24, 30, 48 or 60 fps', async t => {
  let baseline
  for (const fps of [12,24,30,48,60]) {
    const sim = await setup(t,{floor:false})
    const body = box(sim,[0,3,0],[.5,.4,.7],{ mass:2,linearDamping:0, angularDamping:0 })
    body.impulse([4,0,0],{at:.25,point:[0,3.15,0]})
    sim.advance(0); near(body.root.position.y,3)
    for (let i=1;i<=fps;i++) sim.advance(i/fps)
    assert.equal(sim.runtime.tick,120)
    near(body.root.position.y,3-4.905,.02); near(body.root.position.x,1.5,.002)
    assert.ok(Math.abs(body.rb.angvel().z)>1)
    const state = [...body.root.position,...body.root.quaternion]
    baseline ??= state; assert.deepEqual(state,baseline)
    sim.advance(1); assert.deepEqual([...body.root.position,...body.root.quaternion],state)
    assert.throws(()=>sim.advance(.2),/backwards/)
    assert.throws(()=>body.impulse([1,0,0]),/setup/)
  }
})

test('a fast object cannot tunnel through a thin wall; the impact has the expected normal and energy', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  const wall = box(sim,[0,0,0],[.025,3,3],{mode:'fixed'})
  const body = box(sim,[-2,0,0],[.12,.12,.12],{velocity:[90,0,0],mass:2,linearDamping:0,restitution:.1})
  const hits = []; const off = sim.onImpact(e=>hits.push(e))
  sim.advance(0); sim.advance(.1); off()
  assert.ok(body.root.position.x<0)
  assert.ok(hits.length>0)
  const hit = hits[0]
  assert.ok(hit.speed>80 && hit.energy>5000 && hit.energy<8500,JSON.stringify([hit.speed,hit.energy]))
  assert.ok(hit.impulse>0); assert.ok(Math.abs(hit.point[0])<.15)
  assert.ok(hit.normal[0]*(hit.a===wall ? -1 : 1)>.99)
  assert.equal(sim.ray([2,0,0],[-1,0,0],4).body,wall)
  sim.advance(.2); assert.deepEqual(sim.events,[])
})

test('sleeping stack stays on the floor, compounds preserve openings and off-centre pivots', async t => {
  const sim = await setup(t)
  const stack = Array.from({length:5},(_,i)=>box(sim,[0,.25+i*.502,0],[.5,.5,.5],{restitution:0}))
  const arch = box(sim,[3,0,0],[4,2,1],{mode:'fixed',shapes:[-1,1].map(x=>({type:'box',size:[.3,2,1],center:[x,1,0]}))})
  sim.advance(0); sim.advance(4)
  for (const [i,h] of stack.entries()) near(h.root.position.y,.25+.5*i,.03)
  assert.equal(sim.ray([3,1,2],[0,0,-1],5),null)
  assert.equal(sim.ray([4,1,2],[0,0,-1],5).body,arch)
})

test('sensors report entry without imparting momentum, masks filter incompatible pairs', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  const sensor = box(sim,[0,0,0],[.15,1,1],{mode:'fixed',sensor:true})
  box(sim,[.4,0,0],[.1,1,1],{mode:'fixed',mask:2})
  const b = box(sim,[-1,0,0],[.15,.15,.15],{velocity:[4,0,0],linearDamping:0})
  sim.advance(0); sim.advance(.6)
  near(b.root.position.x,1.4,.001)
  assert.equal(sim.events.length,1)
  assert.ok(sim.events[0].sensor && [sim.events[0].a,sim.events[0].b].includes(sensor))
  assert.equal(sim.events[0].energy,0)
})

test('impacts generate colliding shards, conserve mass, and expire without solver leaks', async t => {
  const sim = await setup(t,{maxDebris:8,debrisLife:1.5})
  const glass = box(sim,[0,1,0],[.08,2,2],{mode:'fixed',material:'glass',response:'fracture',mass:12,pieces:12,threshold:3})
  box(sim,[-2,1,0],[.3,.3,.3],{mass:1,velocity:[12,0,0]})
  sim.advance(0);sim.advance(.28)
  assert.ok(glass.broken && !glass.root.visible)
  const debris = [...sim.runtime.debris]
  assert.ok(debris.length>=5 && debris.length<=8)
  near(debris.reduce((n,h)=>n+h.rb.mass(),0),12,.001)
  for (const h of debris) {
    assert.equal(h.root.parent,sim.stage.scene)
    assert.ok(h.root.geometry.attributes.normal.count>=12)
    assert.ok(h.root.position.toArray().every(Number.isFinite))
  }
  sim.advance(2)
  assert.equal(sim.runtime.debris.size,0)
  assert.equal(sim.runtime.owners.size,2)
  assert.ok(debris.every(h=>!h.root.parent))
  sim.dispose();sim.dispose()
})

test('a moving scripted obstacle topples a post, then hands off to free motion', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  const post = box(sim,[0,0,0],[.18,2,.18],{mode:'fixed',response:'topple',threshold:5,mass:6})
  const cart = box(sim,[-2,.55,0],[1,.5,.7],{mode:'kinematic',mass:200})
  cart.release(.45)
  sim.advance(0)
  for (let i=1;i<=14;i++) {
    if (cart.mode==='kinematic') cart.root.position.x = -2 + 6*i/24
    sim.advance(i/24)
  }
  assert.ok(post.detached && cart.detached)
  assert.ok(post.root.position.x>0 && Math.abs(post.root.quaternion.z)>.02)
  assert.ok(cart.root.position.x>1)
})

test('a scripted vehicle advances the cabin once across a fractional-frame release', async t=>{
  const sim = await setup(t,{floor:false,gravity:0}), stage = sim.stage
  const samples = [], dt = 1/24
  const car = Object.assign(Object.create(Thing.prototype), {
    set:stage,id:'sedan',show:true,scale:1,up:0,turn:0,heading:0,group:new T.Group(),
    rig:{step:(...args)=>samples.push(args)},
  })
  stage.scene.add(car.group)
  const body = sim.body(car,{mode:'kinematic',linearDamping:0})
  body.release(.065)
  stage.live = true
  for (let frame=0; frame<=3; ++frame) {
    if (!sim.controls(car)) car.to(frame*.4,0,0).step(dt)
    sim.advance(frame*dt)
    assert.equal(samples.length,frame+1)
    near(samples.at(-1)[0],frame ? .4 : 0)
    near(samples.at(-1)[1],0)
    near(samples.at(-1)[2],dt)
  }
  assert.equal(body.mode,'dynamic')
})

test('a light strike cannot mask a larger one a few ticks later', async t=>{
  const sim=await setup(t,{floor:false,gravity:0})
  const wall=box(sim,[0,0,0],[.1,1,1],{mode:'fixed',response:'fracture',mass:12,threshold:8,pieces:6})
  box(sim,[-.59,-.3,0],[.1,.1,.1],{velocity:[5,0,0],mass:.25})
  box(sim,[-.72,.3,0],[.1,.1,.1],{velocity:[5,0,0],mass:3})
  sim.advance(0); sim.advance(.115)
  assert.ok(wall.damage>0 && wall.damage<1)
  sim.advance(.15); assert.ok(wall.broken)
})

test('a thin pane receives energy from relative mass, even against a scripted vehicle',async t=>{
  const sim=await setup(t,{floor:false,gravity:0})
  const pane=box(sim,[0,0,0],[.008,2,2],{mode:'fixed',mass:20,material:'glass',response:'fracture',threshold:50,pieces:10})
  const car=box(sim,[-1,0,0],[1,.5,.5],{mode:'kinematic',mass:1400})
  sim.advance(0);car.root.position.x=0;sim.advance(.2)
  const event=sim.events.find(e=>e.a===pane||e.b===pane)
  assert.ok(pane.broken); near(event.energy, .5*25/(1/20+1/1400),.1)
})

test('a free chassis passes through a failing mount with momentum conserved',async t=>{
  for (const response of ['fracture','topple']) {
    const sim=await setup(t,{floor:false,gravity:0})
    const opt={linearDamping:0,angularDamping:0,restitution:.1,friction:0}
    const pane=box(sim,[0,0,0],[.008,2,2],{...opt,mode:'fixed',mass:20,material:'glass',response,threshold:50,pieces:10})
    const car=box(sim,[-1,0,0],[1,.5,.5],{...opt,velocity:[10,0,0],mass:1400})
    sim.advance(0); sim.advance(.16)
    assert.ok(pane.detached && pane.broken===(response==='fracture'))
    assert.ok(car.rb.linvel().x>9.6 && car.root.position.x>.4,'breakaway arrested the car')
    const bodies=[car,...pane.broken ? sim.runtime.debris : [pane]]
    near(bodies.reduce((n,h)=>n+h.rb.mass()*h.rb.linvel().x,0),14000,6)
    assert.equal(sim.events.filter(e=>e.a===pane||e.b===pane).length,1)
  }
})

test('a solid barrier, insufficient energy or exhausted debris budget keeps a mount fixed',async t=>{
  for (const reason of ['barrier','energy','budget','mask']) {
    const sim=await setup(t,{floor:false,gravity:0,maxDebris:reason==='budget'?1:12})
    const pane=box(sim,[0,0,0],[.01,2,2],{mode:'fixed',mass:20,material:'glass',response:'fracture',threshold:reason==='energy'?5000:20,mask:reason==='mask'?0:65535})
    if (reason==='barrier') box(sim,[-.12,0,0],[.04,3,3],{mode:'fixed'})
    box(sim,[-1,0,0],[.1,.2,.2],{velocity:[40,0,0],mass:3})
    sim.advance(0); sim.advance(.1)
    assert.equal(pane.mode,'fixed',reason); assert.ok(!pane.broken,reason)
  }
})

test('missed solver ticks do not alternate the apparent speed on fractional frames', async t => {
  for (const fps of [25,48]) {
    const sim = await setup(t,{floor:false,gravity:0})
    const a = box(sim,[0,0,0],[.1,.1,.1],{velocity:[7,0,0],linearDamping:0})
    for (let i=0;i<fps;i++) {
      sim.advance(i/fps)
      near(a.root.position.x,7*i/fps,.0002)
    }
  }
})

test('the first rotating tick transfers pivot and angular velocities to a released lever', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  const a = box(sim,[0,0,0],[1,.1,.1],{mode:'kinematic',shapes:[{type:'box',size:[1,.1,.1],center:[1.5,0,0]}]})
  a.release(0)
  a.target.rotation.z = -.02; sim.runtime.rehearse(.01); a.target.rotation.z = 0
  sim.advance(0)
  near(a.rb.angvel().z,2,.001); near(a.rb.linvel().y,3,.001)
})

test('elastic rebound does not give a detached prop a second copy of the impact energy', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  const opt = { restitution:1, friction:0, angularDamping:0, linearDamping:0 }
  const a = box(sim,[-1,.35,0],[.2,.2,.2],{...opt,velocity:[5,0,0]})
  const b = box(sim,[0,0,0],[.18,1,.6],{...opt,mode:'fixed',response:'topple',threshold:1})
  sim.advance(0); sim.advance(.3)
  assert.ok(b.detached)
  const energy = [a,b].reduce((e,{rb})=>{
    const v=rb.linvel(), w=rb.angvel(), I=rb.effectiveAngularInertia()
    const spin=w.x*(I.m11*w.x+I.m12*w.y+I.m13*w.z)+w.y*(I.m21*w.x+I.m22*w.y+I.m23*w.z)+w.z*(I.m31*w.x+I.m32*w.y+I.m33*w.z)
    return e+.5*(rb.mass()*(v.x*v.x+v.y*v.y+v.z*v.z)+spin)
  },0)
  assert.ok(energy<=12.5*1.03,`expected at most 12.5 J plus solver tolerance, got ${energy}`)
})

test('compound fracture keeps separated solids apart and honours a tight shard limit', async t => {
  for (const maxDebris of [1,8]) {
    const sim = await setup(t,{floor:false,maxDebris})
    const b = box(sim,[0,0,0],[3,1,.1],{ shapes:[-1,1].map(x=>({type:'cylinder',radius:.1,height:1,center:[x,0,0]})) })
    b.target.rotation.y = Math.PI/4; b.break()
    sim.advance(0)
    assert.equal(b.broken,maxDebris>1)
    for (const h of sim.runtime.debris) {
      assert.ok(Math.abs(h.root.position.x)>.59)
      near(h.root.quaternion.y,Math.sin(Math.PI/8))
    }
  }
})

test('a free sedan rolls forward on level ground without pitching or veering',async t=>{
  const sim = await setup(t), entry=sim.stage.library.get('sedan')
  const thing=Object.assign(Object.create(Thing.prototype),{set:sim.stage,id:entry.id,group:new T.Group(),size:entry.size,scale:1,x:0,z:0,heading:0,ground:0,up:0,show:true})
  const h=sim.body(thing,{mode:'dynamic',velocity:[0,0,-12]})
  sim.advance(0); sim.advance(1)
  assert.ok(thing.z < -10.5 && thing.z >= -12.1,`unexpected roll: ${thing.z}`)
  near(thing.y,0,.03); near(thing.x,0,.08); near(h.rb.rotation().w,1,.005)
})

test('a loose object slides from the sedan windscreen onto the bonnet',async t=>{
  const sim=await setup(t,{floor:false}), entry=sim.stage.library.get('sedan')
  const thing=Object.assign(Object.create(Thing.prototype),{set:sim.stage,id:entry.id,group:new T.Group(),size:entry.size,scale:1,x:0,z:0,heading:0,ground:0,up:0,show:true})
  const car=sim.body(thing,{mode:'fixed',response:'none',friction:0,restitution:0})
  const chip=box(sim,[0,1.43,-.65],[.04,.04,.04],{mass:.1,friction:0,restitution:0,shapes:[{type:'ball',radius:.02}]})
  sim.advance(0)
  const glass=sim.ray([.2,2,-.65],[0,-1,0])
  assert.ok(glass?.body===car && glass.normal[2]<-.4)
  near(glass.point[1],1.213,.01)
  sim.advance(.6)
  assert.ok(chip.root.position.z < -1.12 && chip.root.position.y<1 && chip.root.position.y>.72)
  assert.ok(chip.rb.linvel().z<-1)
})

test('all catalog entries instantiate in the solver and keep finite mass and contact data', async t => {
  const sim = await setup(t,{floor:false,gravity:0})
  for (const [i,entry] of entries.entries()) {
    const group = new T.Group(); sim.stage.scene.add(group)
    const thing = Object.assign(Object.create(Thing.prototype),{ set:sim.stage,id:entry.id,size:entry.size,scale:1,group,show:true,x:i*10,z:0,ground:0,up:0,heading:0 })
    sim.body(thing,{mask:0})
  }
  sim.advance(0); sim.advance(1/24)
  assert.equal(sim.bodies.length,entries.length)
  for (const h of sim.bodies) {
    assert.ok(h.colliders.length && h.colliders.every(c => c.volume()>0 && Number.isFinite(c.volume())),h.name)
    assert.ok(Number.isFinite(h.spec.mass) && h.spec.mass>0,h.name)
    if (h.mode==='dynamic') near(h.rb.mass()/h.spec.mass,1,.005)
    if (h.living) assert.equal(h.mode,'kinematic')
  }
})

test('every destructible catalog assembly produces finite, mass-conserving convex pieces', async () => {
  for (const entry of entries.filter(e=>physicsProfile(e).response==='fracture')) {
    const s = set(), sim = s.physics({floor:false})
    try {
      await s.ready()
      const group = new T.Group(); s.scene.add(group)
      const thing = Object.assign(Object.create(Thing.prototype),{ set:s,id:entry.id,size:entry.size,scale:1,group,show:true,x:0,z:0,ground:0,up:0,heading:.4 })
      const h = sim.body(thing)
      h.break({point:[0,.52*entry.size[1],0]})
      sim.advance(0)
      const pieces = [...sim.runtime.debris]
      assert.ok(h.broken && pieces.length>=h.parts.length && pieces.length<=(h.spec.material==='glass' ? 64 : 32),entry.id)
      const sum = pieces.reduce((n,p)=>n+p.rb.mass(),0)
      assert.ok(Math.abs(sum/h.spec.mass-1)<.001,`${entry.id} mass: ${sum} instead of ${h.spec.mass}`)
      sim.advance(1/24)
      for (const p of pieces) assert.ok([...p.root.position,...p.root.quaternion].every(Number.isFinite),entry.id)
    } finally { sim.dispose() }
  }
})

test('a moving ball makes real contact with every library assembly, including living contacts',async()=>{
  // Keep the sphere radius and speed comparable for both a sparrow and a
  // tower. A horizontal path through the first member also exercises rotated
  // shapes without assuming that the middle of an arch contains geometry.
  for (const entry of entries) {
    const s = set(), sim = s.physics({floor:false,gravity:0})
    try {
      await s.ready()
      const scale = 2/Math.max(...entry.size), size = entry.size.map(x=>x*scale)
      const t = Object.assign(Object.create(Thing.prototype),{ set:s,id:entry.id,size,scale,group:new T.Group(),show:true,x:0,z:0,ground:0,up:0,heading:0 })
      const h = sim.body(t,{response:'none'})
      const [x,y,z] = collisionShapes(entry,scale)[0].center
      const ball = box(sim,[x-2.5,y,z],[.1,.1,.1],{velocity:[10,0,0],shapes:[{type:'ball',radius:.055}]})
      sim.advance(0); sim.advance(.32)
      const hit = sim.events.find(e=>e.a===h || e.b===h)
      assert.ok(hit && hit.speed>0 && hit.impulse>0 && hit.point.every(Number.isFinite),entry.id)
      assert.ok(ball.rb.linvel().x<10,entry.id)
    } finally { sim.dispose() }
  }
})

test('street assembly keeps coloured slats and the shared original material through cleanup',async t=>{
  const sim = await setup(t,{floor:false,gravity:0}), mat=new T.MeshStandardMaterial({vertexColors:true})
  let disposed = false; mat.addEventListener('dispose',()=>{disposed=true})
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([-.6,0,0,-.4,0,0,-.5,.1,0,.4,0,0,.6,0,0,.5,.1,0],3))
  geo.setAttribute('color',new T.Float32BufferAttribute([1,0,0,1,0,0,1,0,0,0,0,1,0,0,1,0,0,1],3))
  for (const attr of ['extra','surf']) geo.setAttribute(attr,new T.BufferAttribute(new Float32Array(24),4))
  geo.setIndex([0,1,2,3,4,5]); geo.computeVertexNormals()
  const mesh = new T.InstancedMesh(geo,mat,1), group = new T.Group()
  mesh.setColorAt(0,new T.Color(1,1,1)); group.add(mesh); sim.stage.scene.add(group)
  const thing = Object.assign(Object.create(Thing.prototype),{ set:sim.stage,id:'crates',scale:2,group,show:true,x:0,z:0,ground:0,up:0,heading:Math.PI/2 })
  sim.body(thing,{pieces:2, shapes:[-1,1].map(x=>({type:'box',size:[.5,.3,.2],center:[x,.1,0]}))}).break()
  sim.advance(0)
  const pieces = [...sim.runtime.debris]
  assert.equal(pieces.length,2)
  for (const {root} of pieces) {
    assert.equal(root.material,mat); assert.equal(root.geometry.index.count,3)
    const m = new T.Matrix4();root.getMatrixAt(0,m);root.updateMatrixWorld()
    const p = new T.Vector3().fromBufferAttribute(root.geometry.attributes.position,0).applyMatrix4(m).applyMatrix4(root.matrixWorld)
    near(p.z,root.geometry.attributes.color.getX(0) ? -1.2 : .8)
  }
  sim.dispose();assert.equal(disposed,false);assert.equal(mesh.geometry,geo)
})

test('repeating a take with skipped draws preserves contacts, damage, and debris transforms',async t=>{
  async function take(skip) {
    const sim=await setup(t,{seed:319,sound:.45})
    const pane=box(sim,[0,1,0],[.05,2,1.5],{mode:'fixed',response:'fracture',material:'glass',pieces:9,threshold:3})
    const cart=box(sim,[-2,.7,0],[.6,.6,.6],{mode:'kinematic',mass:50})
    for(let i=0;i<36;i++) {
      cart.target.position.x=-2+5*i/24
      sim.advance(i/24)
      if(!skip || i===35) sim.stage.scene.updateMatrixWorld()
    }
    assert.ok(pane.broken && sim.cues.length>0)
    return [sim.cues,...[...sim.runtime.debris].map(h=>h.root.matrixWorld.toArray())]
  }
  assert.deepEqual(await take(false),await take(true))
})

test('ray casts see frame zero, immediate fracture, exclusions and changes of visibility',async t=>{
  const sim = await setup(t,{floor:false,gravity:0})
  const pane = box(sim,[0,0,0],[.05,2,2],{mode:'fixed',material:'glass',pieces:6})
  const back = box(sim,[1,0,0],[.1,2,2],{mode:'fixed'})
  pane.break({at:.1})
  const ray = exclude=>sim.ray([-1,.3,.2],[1,0,0],4,exclude)
  sim.advance(0); assert.equal(ray()?.body===pane,true); assert.equal(ray(pane)?.body===back,true)
  sim.advance(.05); pane.root.visible=false; sim.advance(.05)
  assert.equal(ray()?.body===back,true)
  pane.root.visible=true; sim.advance(.05); assert.equal(ray()?.body===pane,true)
  sim.advance(.1); assert.ok(pane.broken); assert.ok(ray()?.body.fragmentOf===pane)
})

test('dense thin glass keeps mass, momentum, finite poses and audible landings',async t=>{
  const sim=await setup(t,{maxDebris:128,sound:.4})
  const pane=box(sim,[0,1.5,0],[2.8,2.45,.005],{mode:'fixed',mass:85.75,material:'glass',pieces:112})
  pane.break({impulse:[0,0,70]})
  sim.advance(0)
  assert.equal(pane.fragmentCount,112)
  const debris=[...sim.runtime.debris]
  near(debris.reduce((n,h)=>n+h.rb.mass(),0),85.75,.01)
  near(debris.reduce((n,h)=>n+h.rb.mass()*h.rb.linvel().z,0),70,.01)
  sim.advance(.8)
  assert.ok(debris.every(h=>[...h.root.position,...h.root.quaternion].every(Number.isFinite)))
  assert.ok(sim.cues.some(c=>c.chip && c.material==='glass'))
})

test('automatic dents use physical metres on a mirrored non-uniformly scaled mesh',async t=>{
  const sim=await setup(t,{floor:false,gravity:0})
  const panel=box(sim,[0,0,0],[1,.5,.5],{mode:'fixed',response:'dent',material:'metal',threshold:3})
  panel.target.scale.set(-4,.85,1.2)
  box(sim,[-3,0,0],[.2,.2,.2],{velocity:[8,0,0],mass:5})
  sim.advance(0); sim.advance(.2)
  assert.equal(panel.dents,1)
  const p=panel.root.geometry.attributes.position
  assert.ok(Array.from({length:p.count},(_,i)=>p.getX(i)).some(x=>x>.3 && x<.49))
})
