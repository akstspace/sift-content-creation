# Collisions and destruction

Use the solver for props that need to fall, collide, break, or react to a moving subject. Each take has its own world. Existing films keep their choreography until you register a body. The kit loads the local Rapier solver and attaches the visible models after setup and rehearsal. The first live frame is time zero.

Contact friction uses the set's wetness at body creation. Tyre traction uses it each tick. This applies in a studio as well as a mapped location. For a dry floor under rain-spattered props, set `S.physics({wetness:0})` to override the visual setting for the solver.

## A first shot

```js
export default {
  name:'Drop', studio:0x394751, fps:24, size:[1280,720], castSlots:2,
  foliage:false, music:false, captions:false,
  shots:[{
    id:'drop', min:2,
    setup(S) {
      const sim = S.physics({seed:57, hz:120, sound:.55})
      S.stack = S.put('crates',0,0,{up:1.75,turn:0})
      const body = S.body(S.stack,{name:'stack',threshold:35,pieces:16})
      body.impulse([3,0,0],{at:.15})
      S.put('bin-wheelie',0,1.3,{physics:true})
      sim.onImpact(e => {
        if (e.energy > 10) console.log(e.time,e.a.name,e.b.name,e.energy)
      })
    },
    frame(S) { S.shoot({d:4,s:2,y:1.4},{d:0,s:0,y:1.1},39) }
  }]
}
```

Use `kit check film.mjs`, then `kit frames film.mjs --only drop --at 0,12-20,32,47`. `check` validates setup and script syntax; the actual solver runs in the stage. Use [shot review](shot-review.md) and check [machine capacity](resources.md) before a long export. Inspect the impact in profile as well as from the final lens.

## Placement, movement and time

`S.put` and `S.shoot` use the set's `d,s,y` coordinates. Solver vectors use **world `[x,y,z]`**, with `+Y` up. Get a world point with `const {x,z}=S.at(d,s)` and use `[x,y,z]`. For a vector along the street subtract `S.at(0,0)` from `S.at(1,0)`. Local model axes are `+X` across, `+Y` up, front `−Z`. Distances are metres, times seconds, mass kilograms, angles in physics radians. `S.put` turns are still degrees.

- Call `S.physics(options)` once before `S.body`. Call `S.physics()` again to get the same world. `S.body(thing, options)` returns a handle. `S.put(id,d,s,{physics:true})` or `{physics:{...}}` still returns the **thing**. Retrieve its handle with `S.physics().targets.get(thing)`. Register each object once.
- `mode:'dynamic'`: the solver owns the transform, including pitch and roll. Supply `velocity` in m/s and `spin` in rad/s. Leave motion out of `frame`. Use `body.impulse([jx,jy,jz],{at,point})` in setup for a push in N·s. Omit the world `point` to push through the centre of mass. Off-centre pushes induce rotation.
- `mode:'fixed'`: anchored until released or broken. `mode:'kinematic'`: position with `thing.to`, `S.drive` or the normal actor controls each frame. Kinematic bodies follow the script even against a wall. They can push dynamic objects and trigger damage. Use `body.release(.8)` to hand off motion at 0.8 s, or `releaseOnImpact:true` at the damage threshold. A release inherits scripted velocity and spin unless supplied explicitly. For a free car, tyres roll with low resistance and lateral grip; this is a rigid chassis approximation. Use `S.drive` for controlled steering.
- People and animals have non-destructive kinematic contact shapes. Use `S.body(actor)` after casting or `physics:true` on an animal. The shapes approximate the pose and move with the root. Animation controls limbs, gaze and gait. Held props should stay under the actor's control.
- Register actions, bodies and joints in `setup`, including timed cues. Actions are applied at the first tick on or after `at`, in registration order for ties. Release a fixed or animated object before applying impulses. Rehearsal and camera scouting do not advance physics. Frame inspection steps all intermediate ticks. To replay or seek back, start the take again. A new shot starts a fresh world. For multiple angles on a collision, duplicate its setup and timing and change the camera. Use the same fps for nonlinear scripted paths.

For a car that should slow under impact, release it **before** the collision. Stop calling `S.drive` or `thing.to` once `body.detached` becomes true. When a free body approaches a breakable mount, the kit checks the next tick in a temporary copy of the world. A failing mount takes the hit with its actual mass, allowing the solver to transfer momentum to the released prop. During that tick the mount has zero restitution. Closely spaced collisions can still interact within a single tick; increase `hz` for a fast sequence of impacts.

## Contact and breakage

`kit physics <id> --json` prints the nominal profile and collider primitives for a library ID. `--scale .5` also scales mass and thresholds. These are filmmaking estimates for the default variant. Check the actual contact point when using another variant, custom proportions, or extreme scales.

| Body field | Meaning |
| --- | --- |
| `name` | Optional unique name in this take. |
| `mass`, `friction`, `restitution` | Positive kg, friction 0–5, bounce 0–1. Wet surfaces reduce friction. |
| `linearDamping`, `angularDamping`, `gravityScale`, `lockRotation` | Resistance, gravity multiplier and rigid rotation lock. |
| `ccd` | Continuous collision detection, enabled by default. Keep it on for fast free bodies and thin panels. Use a higher `hz` for fast scripted movement. |
| `group`, `mask` | 16-bit membership and accepted groups. Defaults 1 and 65535. Both bodies must accept each other. `mask:0` disables contacts. |
| `sensor:true` | Report overlap entry without transferring momentum or doing damage. |
| `material` | `metal`, `wood`, `glass`, `ceramic`, `stone`, `plastic`, `rubber`, `cloth`, `organic`. Selects break pattern and sound. Set contact coefficients separately when overriding the catalog. |
| `response` | `none`, `dent`, `topple`, `fracture`. A loose object can tumble at any energy; `topple` releases an anchored one. |
| `threshold`, `pieces`, `colour` | Incident energy estimate in joules, 2–32 pieces (up to 128 for glass), optional hex tint of generated fracture surfaces. Multiple substantial blows can weaken an object. |
| `waterline`, `draft`, `drag` | Optional still-water Y, upright immersion from the hull bottom and drag multiplier. Use `mode:'dynamic'` with `floor:false` or a submerged floor. The first boat collider approximates displacement. `S.planar` controls the visible surface independently. |

`S.body(S.structure(...),{mode:'fixed',material:'glass',response:'fracture',mass:18,threshold:45})` uses each block as a separate collider. Keep the pane and supporting posts as separate bodies so only the pane breaks. For custom meshes, override the bounding box using `shapes:[{type:'box',size:[w,h,d],center:[x,y,z]}]`. A `ball` takes `radius`; a `cylinder` or `capsule` takes `radius` and full cylindrical `height` excluding caps. All shapes take an optional local quaternion `rotation:[x,y,z,w]`. Custom shapes are already scaled body-local metres. Leave enough space between shapes that will separate.

Use `body.break({at:1.2,point:[x,y,z],impulse:[0,1,3]})` for a timed break. Pieces use convex collision geometry and inherit motion. Glass has radial cracks; wood splits along its long axis. Slatted wooden street props can separate at their fasteners with the original surfaces. Other fracture visuals approximate the contact shapes; detailed facades and arbitrary imported triangle meshes are simplified. Dents deform supported visible geometry locally, leaving the collision hull, moving wheels and occupants intact. Morph targets, skinned meshes and shared batches with multiple visible instances are excluded from dents.

## Joints, queries and events

```js
const sim = S.physics()
const frame = S.body(post,{mode:'fixed'})
const leaf = S.body(door,{mode:'dynamic'})
sim.joint(frame,leaf,{type:'hinge',anchorA:[0,1,0],anchorB:[-.45,1,0],
  axis:[0,1,0],limits:[0,1.4],motor:{speed:.8,maxForce:12}})
```

Both anchors are offsets from the respective body pivots in scaled local metres. Align them before playback. Linked bodies ignore one another unless `contacts:true`. `fixed` preserves relative orientation, `ball` permits free rotation, `hinge` and `slider` require a unit `axis` and accept optional `limits` and a velocity `motor` (rad/s and N·m or m/s and N). `rope` needs a maximum `length`. `spring` takes rest `length`, `stiffness` (N/m) and `damping` (N·s/m).

`sim.onImpact(callback)` returns an unsubscribe function. `sim.events` contains contacts from the most recent advance. Events carry `a`, `b`, `time`, `point`, `normal` (A to B), `sensor`, closing `speed`, `impulse` and `energy`. Kinematic pairs can have energy with zero solver impulse. Handles report `damage` from 0 to 1, `broken`, `fragmentCount` after fracture, and `detached` after release. `sim.ray(origin,direction,maxDistance,excludeBody)` gives the closest `{body,point,normal,distance}` or `null` after simulation starts. Callbacks see the current solver tick; `frame` sees the last completed update.

## World settings

- `hz:120` (60–480), `iterations:8` (1–32), `ccdSteps:4` (1–16), `gravity:9.81` downward. Choose a tick rate divisible by the shot fps where practical, such as 240 for 48 fps. Fractional display times use a short velocity prediction. Use a fixed integer `seed` for repeatable debris.
- `floor` is a horizontal plane, normally the studio or map origin height. Use `false` for no floor. On a mapped set, `map:{d:0,s:0,radius:30,limit:256}` snapshots nearby loaded walls, parked vehicles, street furniture, trunks and raised paving after rehearsal. The road plane is −0.12 m. The area stays fixed; it extends at most 96 m and contains up to 1,024 nearest boxes. These shapes are static. Place individual destructible props with `S.put`. Moving background traffic and painted doorways need separate choreography.
- `maxDebris:96` caps simultaneous fragments (0–1024). `debrisLife:12` is seconds before removal. Allow at least one piece per compound member; if the budget cannot cover the body, it stays intact. For a long take, plan cleanup outside the shot.
- `sound:0` is silent. Set `sound` between 0 and 1 for seeded impact effects timed by the solver. `kit frames` includes these cues in `frames.json`. Close contacts of the same material are grouped. Avoid doubling the same impact in `sfx`.

## Reviewing a collision

Run `kit frames` through the end of the action. In `frames.json`, `physics.contacts` records the first 8,192 reported contacts (including skipped frames); `physics.omitted` counts any additional ones. Compare the contact points with visible surfaces and the shot-local times with `impacts`, the grouped sound cues. Fragment handles expose `fragmentOf` and trigger shorter, quieter landing sounds. For example, a 2.8 × 2.45 m pane of 5 mm glass at 2,500 kg/m³ weighs about 86 kg. With 112 pieces, allow a `maxDebris` budget above 112 if other objects also need to break.

For engine changes, run `node tools/physics-review.mjs` from the kit directory. It compares all contact, damage and fragment poses and sound cues in two fresh browser takes with full and sparse drawing, and saves inspection frames to `out/physics-review`.
