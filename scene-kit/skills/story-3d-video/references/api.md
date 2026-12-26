# film.mjs

```js
export default {
  name, place: 'lat,lon',            // or a landmark: 'taj-mahal'; or studio: true, or studio: 0xe9e2d6 (colour of the room)
  month: 6, hour: 10,                // what people wear; the light. The same film looks the same in any month
  crowd: 0.3, traffic: 1, animals: 1, // 0..1
  characters: ['mara', { name: 'ben', face: 'man-polo', clothes: 'puffer' }], people: 'br', // whose people walk there, if not the country's own
  // Optional after consent: voice: { service: 'edge', name: 'en-GB-SoniaNeural', rate: 178 },
  music: 'calm',                     // cheeky, tense, false
  captions: true, fps: 24, size: [1920, 1080],
  setup(S) {},                       // for every shot, before its own
  shots: [{
    id: 'open', lead: 0.35, tail: 0.45, min: 0,          // seconds before and after the words, shortest length
    say: ['One line.', { by: 'mara', text: 'Another.', wait: 0.3, pause: 0.28, show: 'other caption' }],
    sfx: ({ cue, long }) => [['ding', cue(1), 0.6]],      // pop ding whoosh tick scratch dun; time, loudness
    setup(S) {},                                          // once: people, things, words
    frame(S, t, k) {},                                    // every frame: t seconds (below 0 while warming up), k 0..1
  }],
}
```

`frame` works everything out from `t`, never from what was there before, so that any frame can be made again. `S.cue(i)` is when line i begins, `S.long` the length of the shot. Shots are filmed apart from each other: each makes its own people and things.

**[Physics](physics.md):** `S.physics(options)` configures the shot. `S.body(target, options)` registers a library thing, actor, mesh or structure. `S.put(id,d,s,{physics:true})` registers a thing with its catalog defaults. Plan impulses, releases, breakage and joints in `setup`. The simulation clock starts at the first live frame, including on a shot with a nonzero `startTime`.

Places are `d` metres along the street from the start and `s` metres to its right; negative `s` is left. In the studio the same, with the start in the middle of the room.

For studio scripts with a small named cast, `castSlots: 4` reserves four bodies, four faces and four outfits at full resolution. Use an integer from 2 to 22, counting outfit changes separately. The upper limits are 11 faces and 13 outfits. Leave this out for the full selection of local extras.

## People

| | |
| --- | --- |
| `S.actor(name, { like, shirt, skin, extras })` | A character by name, or somebody of the street: `like` is `face/clothes` or the beginning of it (`kit people`). Without colours they look as people do there. The same name wears the same in every shot |
| `S.move(a, d, s)` | Where they are now; walking and heading follow. 1.4 m/s is a walk, 3 a run |
| `S.along(a, [[t, d, s], ...], t)` | The same for a way with several points; for things as well |
| `S.lookAt(a, b)` | Face a person, a thing or `S.at(d, s)` |
| `S.sit(a, thing, 0)` | On a seat of a bench, chair or stall (`kit show`); any other thing: `S.sit(a, sofa, { height: 0.45, out: 0, side: 0, turn: 0 })` |
| `S.sit(a, thing, seat, rise)` | Animate `rise` from 0 (seated) to 1 (standing), or reverse to sit down. Keep the same seat through the standing hold. The actor’s leg length and scale determine how far the hips advance over the planted feet. If omitted, `a.act.sit` can drive the same motion (1 seated, 0 standing). |
| `a.ride = true` | On a bicycle; move them 3 to 6 m/s |
| `a.act.talk .nod .cup .pockets .phone` | 0..1. `talk` drives gestures. `a.show = false` hides, `a.up` lifts |
| `a.act.mouth` | Optional 0..1 jaw opening override. Delete the override for automatic movement on recorded `say` lines whose `by` matches this actor. A zero value holds the mouth closed. |
| `a.act.lipRound` | −1 spreads the lips, 0 keeps their neutral width, +1 purses them. Set an independent curve for a close-up. Delete it to use the recording's estimate while the jaw is open. |
| `S.perform(a, t, tracks)` | Sample `[seconds, value]` pairs in increasing time order for each `a.act` channel. Holds first/last values, eases between keys. `wavePhase` interpolates linearly. |
| `S.preset(a, t, 'agree')` | [26 acting presets](presets.md), also accepts a sequence like `['listen', 'agree']` and options `{ transition: .28, speed: 1, intensity: 1 }`. |
| `a.act.smile`, `a.act.brow` | −1 to 1: frown to smile, lowered to raised brows. |
| `a.act.squint`, `a.act.blink` | 0..1. Delete `blink` for automatic blinking. |
| `a.act.eyeX`, `a.act.eyeY` | −1 to 1, positive right/up. Delete overrides for automatic gaze. |
| `a.act.converge` | 0..1. Draw both pupils inward for a nearby object. Try .25 for reading in the hand, .55 near the tip of the nose. Combine with `eyeX`, `eyeY` and slight head pitch. Strong values can look cross-eyed. Delete to restore automatic convergence when holding a phone. |
| `a.act.look`, `a.act.nod` | Neck yaw and pitch in radians, positive right/down. Delete `look` to follow `S.lookAt`. |
| `a.act.wave`, `a.act.wavePhase` | Right-hand greeting weight 0..1 and wrist cycle in radians. |

For example, `S.perform(a, t, { brow: [[0, 0], [.2, .5], [.6, 0]], smile: [[.15, 0], [.6, .8]] })` raises the eyebrows before the smile. See [acting presets](presets.md) for a full performance. To match a walk across cuts, sample the same action at `t + startTime` and set both shots to `preRoll: startTime + 1` so the rehearsals begin one second before the action. Render both angles at the same fps.

## Things

Moving vehicles with a modelled cabin get a driver and a seeded selection of passengers. A stationary car starts empty; use `S.put('hatch', 4, -2, {driver:true, passengers:2, cabinSeed:.37})` to have people seated before departure. `passengers` excludes the driver and is capped at capacity. `0` gives a solo driver. `driver:false` keeps the cabin empty, including during a product spin. Give a vehicle the same `cabinSeed` (0 inclusive to 1 exclusive) in each shot to preserve the occupants when the prop order changes. Distant opaque-window models omit the interior.

Scripted bicycles, scooters, motorcycles and cycle rickshaws use the same controls. Bicycles and delivery scooters have one rider, motorbikes and other scooters can take one passenger, and the rickshaw takes two. Use `a.ride = true` on a named actor for a close-up cycling performance. The actor comes with a bicycle.

For new scenery see [Building environments](environments.md). `S.structure([[width,height,depth,d,s,y,colour]], look, {d,s,y,turn,bevel})` places a batch of blocks sharing one finish. `bevel` defaults to .003 m and is capped at 18% of the thinnest dimension. `S.light(d,s,y,{colour,lumens,range})` places a point light. `S.softbox(d,s,y,{colour,lumens,width,height,aim:[d,s,y]})` aims a rectangular source at a point on set. All distances are metres.

For a drive, create `S.path = S.route([[0,0],[22,0,6],[22,32]])` in setup. Each point is `[d,s,cornerRadius]`. Radius trims both adjacent straights; leave room for both curves and the width of the vehicle. `S.path.length` counts metres along the centreline. `S.path.at(metres,offset)` returns `{d,s,turn}` and extrapolates beyond either end. In the frame call `S.drive(S.car,S.path,8*t,-1.7)` for 8 m/s with a left offset. A function `metres => offset` steers through a lane change. On a mapped film `compass:true` puts the origin at `place` with `d` north and `s` east. Check actual road clearance and parked traffic from above before cutting to wheel height.

On a studio set without any trees or plants, `foliage: false` on the film skips the leaf and bark atlases to save memory. Keep the default for any set with greenery. Mapped locations always load their vegetation.

| | |
| --- | --- |
| `S.put(id, d, s, { turn, scale, up, tall, soft, pick, shape, colour })` | Anything of `kit search`, or `'./model.glb'` next to the film. Things on a pavement face the street by themselves (`turn: 'road'`); vehicles, animals and everything in the studio face along `d`. Else `turn` in degrees to the right of the way the street runs: 0 along it, 90 right, 180 back, 270 left |
| `it.to(d, s, turn)` | Move it; without a turn it faces the way it goes. `it.show`, `it.up`, `it.scale` |
| `it.play('Eating')` | Named clip on an imported model, after `await S.ready()`. See its available clips with `kit views`. Walking follows forward movement until a clip takes over. |
| `it.do = 'sit'` | Procedural animals only. Check which animals can stand, sit, lie or fly in the [motion inventory](../../../world/src/meshes/animals/README.md). Imported animals use clips or a walking rig. |
| `S.watch(it, { d, s, y }, weight)` | Aim a procedural animal's head and neck at a point without changing the path. Pass the current position every frame for a moving target. `y` is world height in metres. The aim uses estimated eye height and limits the turn. Use a weight from 0 to 1 (default 1), or `S.watch(it, null)` to release. |
| `S.put('sheep', 0, 0, { idleSeed: .32 })` | Give a runtime-rigged animal a repeatable phase for blinking, breathing and head movements. Use the same value across cuts and different values for different animals. Range: 0 inclusive to 1 exclusive. Defaults to placement order within the species. |
| `S.paint(it, look)` | New surface, see the skill 3d-retexture |
| `S.hold(a, it, { up, out, side, tilt, turn })` | Into the right hand; `S.clipboard(a)` is ready made |
| `S.mesh([[w, h, d, x, y, z, colour], ...])` | A prop out of boxes, when nothing fits |
| `S.zone(colour, d, s)` | Returns `(radius, alpha, d, s) => {}` for a coloured patch on the ground |

## Lighting and reflections

Mapped scenes use local sunlight and sky reflections. A `studio` uses a shadow-casting key, broad light panels and subdued reflected light from the floor. Set `lighting:'daylight'` on a studio film or shot to light an outdoor set from the sky. A shot can restore `lighting:'studio'`. The backdrop stays the chosen colour. For local plates and steering positions in a studio, specify `place` as well as `studio`.

`hour` uses local solar hours from 0 to 24 (12 is solar noon, 24 wraps to midnight). A shot can override the film's hour. For a time lapse, set `S.hour = 17 + 4*k` in `frame(S,t,k)`; assigning `undefined` returns to the shot setting. Lamp output, window lighting, reflections and shadow direction follow the clock. Each change requires a new environment bake on the next draw. Use a fixed `exposure` across shots for a continuous transition. The solar path uses latitude and a mild spring declination, so treat clock values as lighting choices rather than calendar predictions.

Use `effects:{sunRotation:35, keyLight:1.25, skyLight:.8}` to move the key clockwise by 35° as seen from above and increase the ratio of direct to indirect light. `sunRotation` is relative to the direction at `hour` (−180 to 180 degrees); the shadow length on flat ground is preserved. `keyLight` multiplies the directional source and `skyLight` multiplies the prefiltered environment (both default to 1, range 0–4). Local lights, the visible sky and mirror captures retain their own brightness. Leave the rotation at zero when the location and time must determine the shadows. Keep the same direction across cuts. An animated direction requires a new environment bake on every change.

For a rainy canal use `wetness:.85, effects:{overcast:.8, waterRain:.45}`. Both effects default to 0 and accept 0–1. `overcast` diffuses outdoor light, fades the solar disc and reduces direct illumination. This also applies to studio sets with `lighting:'daylight'`. Changing cloud cover rebakes the environment. `waterRain` adds impacts on mapped water. For a street after a shower, leave `wetness` high and set `waterRain:0`. These controls do not draw falling rain or wet a studio floor.

Mapped water and `S.planar` pools with positive `waterDepth` have travelling waves. Try `effects:{waveStrength:1.35, waveSpeed:.85, waveDirection:90}`. Strength and speed are multipliers from 0 to 3, both default to 1. Zero strength flattens the waves. Zero speed holds the phase; separate rain and wildlife disturbances continue. Direction is the travel bearing clockwise from world −Z (north on maps), from −360° to 360°, default 118°. Water depth in metres limits the amplitude of shallow pools. Allow space for the crest above and trough below the mean waterline. Moored boats, swimming birds and floating leaves follow the mapped swell. Authored boats and physics bodies keep their authored transforms and still-water buoyancy. A mirror with zero water depth stays flat.

`wetness` on the film (0–1, default 0) reaches catalog surfaces, `S.structure` batches with library textures, and clothing on both studio and mapped sets. `S.wetness` changes it during a take. The kit keeps the original albedo, UVs and normal maps of its imported models and adds material-specific grain and moisture response. Eye surfaces, glass and labels have separate treatment. Files you import yourself keep their authored materials. For a dry interior set `wetness:0`, including when the preceding exterior was wet.

At dusk the kit's `lamp-*` fixtures join the nearest-light pool. This includes a lantern added with `S.put`. Up to four nearby sources cast pools of light on props. Allow for the shade of the fixture and the direction of its arm when placing one. Scripted bulbs follow their fixture each tick; automatic street lamp selection refreshes every 0.4 seconds. Avoid doubling the light by stacking a point source inside a street lamp.

`effects` on a film, a shot and `S.effects` on a frame are combined in that order. For example `effects:{highlights:-.15,grain:.08,shadowSoftness:1.35}` preserves all other defaults. [effects.json](../../../kit/effects.json) lists `[default,min,max]` for every field. Keep temperature, tint, shadow lift and highlight gain at 0 and saturation and contrast at 1 for a neutral grade. Grain is stable at `grainRate:0`. Set a positive rate in Hz for changing grain. `fogDensity` is extinction per metre, `fogBase` a height and `fogHeight` the falloff distance. Wet weather raises default map haze. `volume` uses visible depth to estimate scattering in fog. `ao`, `bloom`, `rim`, `skinScatter`, `caustics` and `reflections` accept zero to disable their contribution. Quality limits apply: use high or ultra to inspect all passes.

- `S.emit(mesh,0xffc28b,5)` makes a surface luminous. Use `S.light` or `S.softbox` separately to illuminate its surroundings. `bloomThreshold` is measured in scene-linear light.
- `S.planar(d,s,y,width,depth,{turn,colour,reflectivity,roughness,waterDepth})` adds a horizontal reflective surface. Give a pool positive depth for ripples and moving caustics. Keep any slab beneath it. Each visible mirror costs a second view.
- Vehicle paint and glass use a local reflection cube for one nearby, visible vehicle. `S.reflect(car,.8,.95)` sets the subject, strength and height above the vehicle origin. `S.reflect(null)` releases the selection. A cube costs six small views; reduce `effects.reflections` to zero and remove any explicit probe to skip them. Inspect both grazing and front views.

## Camera and words

| | |
| --- | --- |
| `S.shoot(from, to, fov, roll)` | `{ d, s, y }` to the same, a person or a thing |
| `S.focusAt(a, b, pull)` | After `S.shoot` or `S.orbit`, focus on point `a` or pull from `a` to `b` with `pull` from 0 to 1. Use `{ d, s, y }` or `{ x, z, y }` points in metres. Call each frame for moving subjects. Set a positive `aperture` to see the blur. |
| `S.sight('taj-mahal')` | The landmark that stands near this place, for `S.orbit` and `S.shoot`; `.room` is a distance from which all of it is in the picture. `kit search --kind landmark` |
| `S.orbit(to, angle, far, y, fov, side)` | From `far` metres: angle 0 looks them in the face, 90 from their right, 180 from behind. `side` moves them out of the middle |
| `S.tag('bubble' or 'label', on, text, up, aside)` | Words that stick to somebody; `.show` 0..1 brings them in |
| `S.add('title' / 'card' / 'clock' / 'fade' / 'end', html)` | Words on the screen; set `.style.opacity` |
| `S.pavement('right', d)`, `S.street(d)` | Middle of the pavement; name, width and distance to the houses |

`fov` is meant for a wide picture; tall ones get a wider lens and larger words by themselves. Keep people near the middle if a film should work both ways.

## Recording and continuity

`say: [{ by: 'speaker', text: 'Ready?', audio: 'voices/line.wav', show: 'Ready?' }]` uses a local recording inside the film folder. Set `by` to a declared actor name. Use `show` for translated subtitles or insert `\n` in `show` for a deliberate phrase break. Automatic wrapping balances the lines. Lines without `audio` keep the usual caption or approved speech workflow.

For a local recording with measured silent padding, `trim: [.08, .42]` removes .08 s from the start and .42 s from the end without editing the file. The mix, jaw, lip shape, caption and next cue all use that same excerpt. Use `pause` for the extra gap after the excerpt and `wait` for a gap before a line. Keep breathing room around words. See [dialogue checks](dialogue-checks.md).

By default the street geometry and exposure are held for each take. For long travelling shots that need new scenery, set `lockScene: false` on the shot and check for visible detail changes. Crowd clearance runs during pre-roll. Set `clearCrowd: false` on the film to leave the opening crowd alone. `traffic: 0` removes moving traffic; parked cars remain.

For matched illumination across cuts set `exposure: 1` on the film. This positive linear gain replaces automatic metering. `2` adds one stop, `.5` removes one. A shot can override the film's gain. `aperture: 2.8` on the film or `S.aperture = 2.8` in a frame selects f/2.8; zero disables lens blur. `S.focus` is depth in metres along the camera axis and defaults to the aim point. `S.focusAt` measures this depth for off-centre subjects and interpolates in reciprocal metres. Delete `S.focus` to resume focusing on the aim point. Map loading runs on a separate clock before the fixed rehearsal and pre-roll.

Before filming, trunks and poles between camera and people are taken away, and so is what stood where you put something; `keep: true` on a shot leaves them. Passers-by keep out of the line of sight. Map data is saved in `map/` next to the film, so the street is the same in every render.
