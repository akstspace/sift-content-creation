---
name: 3d-assets
description: Find and use 3D models and materials by plain words - street furniture, vehicles, boats, trees, plants, animals, furniture, props, famous landmarks and temples (Taj Mahal, Stonehenge, Eiffel Tower, Angkor Wat ...) and surfaces - from a local library with sizes in metres and thumbnails, and research the web for a freely licensed model when the library has none. Use when a scene, video, game, product shot or mock-up needs a 3D object, prop, animal, vehicle, tree, monument or texture, when the user asks "is there a model of ...", or when choosing between assets.
---

# 3D assets

If the request could mean finding a material or applying it to a model (`3d-retexture`), ask which output the user wants and wait unless they already chose or delegated. Skip this for asset searches supporting a selected workflow.

`scripts/kit` in the folder of this skill is one command for everything below; called `kit` here. Add `--json` to get data. The library is on this computer and works without internet.

```sh
kit search "taco stand"                     # best first; forgives typos, knows other words for the same thing
kit search dog --moves --look --out dogs.jpg # only what has a walk, and one picture of the results
kit search bench --where japan
kit search wood --materials
kit show stall-tacos                        # size, seats, shapes, and the line that puts it on the set
kit physics sedan --scale 1 --json           # collider dimensions, mass, friction and damage response
kit look taxi-gb taxi-jp taxi-mx            # one picture to compare
```

386 things from all over the world: 107 pieces of street furniture, 45 vehicles, 22 boats, 37 trees, 26 plants, 32 animals, 17 detailed models for close-ups, 100 landmarks. All in metres.

Start with `S.put(id,d,s)` in the actual set. The library supplies the surface treatment: wear on street furniture, tyre and trim detail, hull finishes, leaf transmission and bark, fur or feathers, and the original maps of imported props and landmarks. Use `wetness` (0–1) on the film for a consistent weather response across these materials. Check one dry and one wet angle before repainting. Preserve glass, eyes, hardware and lettering by targeting a named `part` when adding a finish. Keep object order, variants and seeds fixed across cuts. For a reusable scene test, see [Comparing world builds](../story-3d-video/references/shot-review.md#comparing-world-builds).

Every library ID has a contact profile. For simulated motion, collisions, damage, joints and floating objects, read [Physics](../story-3d-video/references/physics.md). Use `physics:true` only on the assets that participate. A scripted figure or vehicle can push a dynamic body while following its path.

## Choosing

1. Search with one or two plain words. No result: a simpler word, then a more general one.
2. **Look before you use it**: `--look` or `kit look`. A name does not tell what a thing looks like.
3. `show` names a `closeup` where a more detailed version exists. Use it when the thing fills the picture.
4. `where` says where a thing is common. A postbox tells the viewer the country, so take the right one.

## Not in the library? In this order

1. **Something near it, changed**: another colour, a new surface or a label (skill 3d-retexture).
2. **Build it** from boxes, when it is small or far away: `S.mesh([[w, h, d, x, y, z, colour], ...])`.
3. **Research the web for a model.** Use your web search; do not rely on what you remember, collections and their terms change.
   - Search for the thing with "glb" or "gltf" and "public domain" or "free for commercial use". Compare two or three candidates by their pictures: does the style fit the scene, is it one object, are textures included?
   - **Read the licence on the page of that very model**, not only of the collection. Take it only if it is public domain or clearly allows this use, changes included. "Free download", "editorial", "personal use" and "non-commercial" are not enough. No licence stated means no.
   - Leave out models of real brands, film and game characters, and real persons, whatever their page says.
   - Download without logging in anywhere, `.glb` if there is a choice, below about 50 MB and 200,000 triangles. If it needs an account or payment, tell the user instead.
   - Check the download size and available disk space. Before inspecting large models, review the [machine guidance](../story-3d-video/references/resources.md). Never fetch a whole collection for one thing.
   - Save it as `models/<name>.glb` next to the film, and write a line into `models/SOURCES.md`: name, page, author, licence, date. If the licence asks for credit, put it on the end card.
   - Check it: `kit views ./models/<name>.glb --tall 0.9` shows it from all sides, with its parts and movements. Then `S.put('./models/<name>.glb', d, s, { tall: 0.9 })`.
4. **Tell the user** what was missing and what you used instead.

## Placing (in a film, see story-3d-video)

```js
const car = S.put('taxi-gb', 12, -1.5, { turn: 180, colour: 0x1d1f25 })  // metres along the street, metres to its right, degrees
const stall = S.put('fruit-stall', 20, 4)                                // on a pavement things face the street by themselves
const robot = S.put('./models/robot.glb', 4, 2, { tall: 1.2, soft: true })
car.to(d, s)            // every frame; without a turn it faces the way it goes. Animals walk, models with a walk do too
```

Options: `turn` (degrees; not needed for things that should face the street), `scale`, `up`, `tall` (height in metres, for files with units of their own), `soft` (rounds the facets of low-poly models), `pick` (one out of a file that holds a set, from 0), `shape` (variants, see `show`), `colour` (vehicles, parasols, some stalls). Cats, goats, squirrels and birds can `.do = 'sit' | 'lie' | 'fly'`; for others `kit views <id>` lists the movements: `it.play('Eating')`.

## Landmarks

`kit search --kind landmark --limit 100` lists all 100 buildings, temples and monuments at real scale. The local server generates the geometry on first use, including the textures. For an external program, run `node tools/landmarks/make.mjs tokyo-tower` from `scene-kit/` to write `models/landmarks/tokyo-tower.glb`. The exported front faces +Z; `S.put()` turns it to the kit's usual −Z. Allow a few seconds for the first load of a complex model.

- **At the real place** it stands by itself, turned the right way, instead of the plain block of the map: `place: 'taj-mahal'` in the film, or coordinates near it. `S.sight('taj-mahal')` is the building, `S.orbit(S.sight('taj-mahal'), 15, S.sight('taj-mahal').room, 2)` a view of all of it. `kit scout taj-mahal` shows the place first. `landmarks: false` in the film leaves them out.
- **Anywhere else**: `S.put('eiffel-tower', 60, 0, { turn: 180 })`; as a souvenir on a table `{ scale: 0.0009, up: 0.75 }`; alone with `studio: true`.
- They are made to be seen from outside, from about 15 m on. No rooms inside; people walk around them, not on their steps. Ornament and inscriptions are simplified. For a close-up of a detail, tell the user.
- The ground is flat everywhere: a hill under a landmark is missing. 98 entries have mapped positions. Use `great-wall` (a section with its own hill) and `moai` (a single statue) as props. Use `moai-row` for the mapped group.
- Several are places of worship. Keep to what fits there.

## Limits

- Animals are good at 2 m, not in a portrait. `dog-pug`, `cow-spotted`, `llama`, `sheep`, `pig` and `zebra` have no walk: let them stand.
- 17 looks cover the world; countries without one of their own borrow the closest. People and animals are always those of the country itself. `kit scout` says so when that happens.
