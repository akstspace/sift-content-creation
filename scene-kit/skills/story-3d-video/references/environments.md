# Building indoor and outdoor environments

Start with the action: what must the audience see, which objects will move, and which way will the lens face? Sketch the camera path, the paths of people and the light sources on a floor plan in metres. Build just enough of the reverse angle to cover glass, doorways, shadows and the widest shot. Keep the plan and all story-specific assets in the film directory.

## Choose how the ground works

- **An invented place**: `studio: 0xb9d6ec` starts with a flat floor at y = 0 and a solid background. The street, traffic and crowd are hidden. Add buildings, vegetation and actors with `S.structure`, `S.put` and `S.actor`. The default rig simulates indoor light panels. Use `lighting:'daylight'` for an exterior or a daylight-driven interior. Keep `hour` and `month` fixed for continuity.
- **An existing place**: use `place: 'latitude,longitude'`, omit `studio`, and run `kit scout` at those coordinates. Check road width, corners and the sun direction before committing. `S.level(x,z)` queries world coordinates; get them from `S.at(d,s)`. Keep the map attribution visible. New geometry does not remove existing walls or change navigation. Use a separate studio shot when the camera travels through a doorway into an invented interior.
- **A custom model**: keep an original or licensed `.glb` next to the script. `kit views ./models/room.glb` checks scale and orientation. Place it using `S.put('./models/room.glb', 0, 0, {turn:0, tall:3.2})`. Verify the origin and floor after scaling. Put moving doors, chairs and hero objects in separate meshes so their transforms can be animated independently.

## A first pass you can run

From the Scene Kit directory, create a working copy of the bundled product template. Use a fresh project name if the folder already exists.

```sh
node kit/kit.mjs doctor
node kit/kit.mjs new room-study --template product
```

Replace the contents of `films/room-study/film.mjs` with this light and scale test. Both shots use the same camera path so you can compare lighting directly.

```js
export default {
  name: 'room-study', studio: 0xb9d6ec, hour: 10, castSlots: 2, foliage: false,
  size: [1920,1080], fps: 30, music: false, exposure: 1,
  setup(S) {
    S.structure([[7,.12,9,0,0,-.06]], { material: 'tex:planks-worn', size: 1.4 })
    S.structure([[7,3,.18,-2,0,1.5,0xd7c9b8]], { finish: 'plaster' })
    S.it = S.put('armchair', 0, 0, { turn: 15 })
  },
  shots: ['studio','daylight'].map(lighting => ({
    id: lighting, lighting, min: 3,
    frame(S,t,k) { S.orbit(S.it, 15 + k*20, 3.2, 1.2, 32) },
  })),
}
```

```sh
node kit/kit.mjs check films/room-study/film.mjs
node kit/kit.mjs sheet films/room-study/film.mjs --jobs 1
```

Open `films/room-study/out/sheet.jpg`. Keep each version of the contact sheet if comparing iterations. Start with one render at a time and follow the [machine guidance](resources.md). Add walls, windows and a ceiling once the camera and actor paths work.

### Coordinates and materials

`d` runs forward, `s` right, `y` up. `S.structure(blocks, look, placement)` batches boxes into a mesh; each box is `[width, height, depth, d, s, y, colour]`, measured to its **centre**. Width spans s, depth spans d. The last colour is optional. `placement` offsets the whole group with `{ d, s, y, turn }`; `turn` is degrees clockwise about the local origin. Rotation and position on the returned mesh itself use world axes and radians. `S.mesh` is the lower-level XYZ interface. Use one structure per finish and per independently moving part.

```js
// In setup(S): slab top flush with the walking plane; 90 cm clear doorway.
S.structure([[5, .12, 6, 0, 0, -.06]], { material: 'tex:marble', size: 1.5 })
S.structure([
  [2.05, 2.8, .14, 2, -1.475, 1.4],
  [2.05, 2.8, .14, 2,  1.475, 1.4],
  [.90, .70, .14, 2, 0, 2.45],
], { colour: 0xcbbca8, rough: .86 })
S.light(.6, -1.3, 2.3, { colour: 0xffe6c6, lumens: 48, range: 4 })
S.softbox(1.7, 1.4, 2.2, { width: 1.2, height: .85, aim: [0,0,1.5], colour: 0xd8e9ff, lumens: 22 })
```

`S.light` adds a point light with inverse-square falloff and a distance cutoff in metres. `S.softbox` spreads power over a rectangle for wide reflections in skin, glass and lacquer. At fixed lumens, larger panels soften reflections. Toggle `.visible` on the returned object to judge its contribution. Both types can shine through walls: only the directional key casts shadows. Keep the number small and inspect pale fabric and polished stone for clipping. Model the fixture separately with `S.emit`. See [lighting controls](api.md#lighting-and-reflections) for reflective floors, shallow pools and vehicle reflections.

For a plain surface start with `S.structure(blocks, {finish:'satin'})`. Choose `paper` for loose pages, `plaster` for matte walls, `rubber` for grips, `satin` for a desk, `enamel` for painted metal, or `steel`/`brass` for bare metal. Supply block colours for the actual hue. `rough` and `metal` override individual values. Both run from 0 to 1. Adding a preset overrides roughness from a texture; leave out the preset to use the map. A flat preset describes reflectance; visible fibres, grain and scratches require a material map.

## Interior pass

1. Block the floor, back wall and side walls. For a 6 × 7 m room start with a 3.2 m ceiling, a door 0.9 × 2.1 m and a sill at 0.8 m. Add a person, a chair with a seat near 0.45 m, and a table near 0.75 m to judge scale. Leave at least a metre of working clearance along the main path.
2. Leave a real opening between the piers. Build a lintel above it and recess frames 4–10 cm. Extend the sill a few centimetres. Put scenery several metres beyond the opening so it shifts as the camera moves. Check it from both ends of the move.
3. Give walls thickness. Add baseboards, trim, reveal shadows and small contact gaps under furniture. Avoid overlapping coplanar faces. `S.structure` uses a 3 mm bevel to catch light at corners. Use `{bevel:0}` in the placement argument for flush joins between panels, and imported geometry for complex curves.
4. Add the ceiling after checking where daylight enters. Start with one window and one warm practical. Place wall light pools close to their fixtures. Compare a camera at seated eye level (about 1.2 m) and standing eye level (about 1.55 m). Keep the camera inside the room or omit its rear wall.
5. Dress according to use: hand wear at handles, scuffing at thresholds, different chair angles and a few objects with a reason to be there. Leave clear space behind the face and maintain access to the door. Test the reverse angle and any raised hands.

## Exterior pass

1. Lay a continuous ground slab beneath all visible feet. For an original square start with a 12 m path, posts 3 m apart and a 3 m canopy. Give the path a curb or border. Put drains and seams where rain would collect. `wetness` affects the materials of catalog objects on any set. Mapped streets also reflect the scene on wet lanes and raised paving. For standing water on a studio floor add `S.planar` at the level of the water and vary the heights of the slabs by a few millimetres.
2. Build three depths: a near reveal such as a column, the subject and route in the middle, and a distant line of roofs or vegetation to conceal the slab edge. Test sideways travel to see parallax. Include all shadow casters within the shot range. Studio background colour is uniform; add geometry at the horizon.
3. Space trees irregularly using fixed positions or a seeded sequence. Vary their size, orientation and species, cluster smaller plants near shelter and keep trunks out of the walking path. Avoid one obvious repeated silhouette. Match `wind`, `month` and sun angle between cameras. Trees animate internally; a static prop needs its own motion.
4. Set `range` in metres (minimum 60 for the short film range) beyond the farthest visible dressing. Check far clipping in moving shots. Compare wide and low-angle frames for floating wheels, grass intersecting stone and repeating patterns. Use `S.shoot` with vertical FOV around 35–45° to inspect, then choose a lens for the story.
5. Scenery built with `S.structure` is visual. The actors cannot automatically discover stairs, slopes or obstacles on it. Choreograph routes explicitly and set `actor.up` for raised platforms. Test both soles at transitions. Keep the walking surface level when precise contact is important.

### Dusk and night exteriors

Start at the location's actual latitude. `hour` is local solar time; the same hour can give quite different twilight in Amsterdam and Bengaluru. Use the [five-light comparison](shot-review.md#comparing-world-builds) with a fixed camera. Keep the agreed grade and exposure for a repeat render. For a new night shot, compare the sky, the darkest shopfront, a face under a lamp and the width of wet highlights separately.

- Start with a low camera and choose one bright fixture as the visual anchor. The stage lights catalog lamps automatically. Look for an existing pool of light before adding `S.light()` at the same spot. Double lighting washes the texture off walls and bark.
- Auto exposure can lift a street with bright shop windows too far. For an original setup, bracket fixed gain with `exposure: .55`, `.8` and `1.1`. Compare the first frame after each cut. Keep the lowest gain that retains needed detail in the shadows. Add a local light to the subject if only the face is lost.
- For a transition, advance `S.hour` smoothly, keep one exposure through the move and check consecutive frames as the street lights come on. Avoid raising bloom to fill dark doorways. A display window needs a lit interior and a darker frame.
- Vary `wetness` independently of `effects.waterRain`. Test the reflection at a grazing angle and again on the reverse. To hold the surface for a lighting study use `effects.waveSpeed: 0`; use `waveStrength: 0` to remove swell. Moving the camera still changes reflections.

## Texture loop

For interiors and courtyards, start with these 1248 × 1248 colour, normal and roughness maps. Leave `size` out to use the catalog scale. Each uses an original generated colour tile with relief and roughness estimated from the surface detail. Inspect grazing views for false relief around stains and knots.

| Material | Metres per repeat | Placement |
| --- | ---: | --- |
| `tex:oak-board` | 1.6 | Warm floorboards with staggered ends. Use a single slab across a room. |
| `tex:old-cedar` | 1.1 | Vertical grain for beams, doors and screens. Model gaps between slats. |
| `tex:aged-lime` | 2 | Trowelled plaster on walls. Add a separate stone base at the waterline. |
| `tex:flagstone` | 2.4 | Pale limestone paving. Use separate geometry for a step or broken edge. |

Search `kit search wood --materials` first. For a new finish, use an available image-generation tool or an owned photograph. Keep provider commands and credentials outside the film. Ask for one surface per image. Example prompt:

> Square, seamless, orthographic diffuse albedo scan covering 1.8 × 1.8 metres of warm lime plaster. Fine mineral grains, occasional pinholes, quiet trowel marks. Flat even illumination, edge to edge, no vignette, decorations, shadows, text or perspective.

In the **film folder**, convert the saved image:

```sh
node ../../kit/kit.mjs texture wall-v1 --from ./sources/wall.png --bump .45 --rough .84
```

This writes `textures/wall-v1/{color,normal,rough}.jpg`. Normals and roughness are luminance-based estimates. Inspect whether dark pigment has become a false depression. Use `S.structure(walls, {material:'./textures/wall-v1', size:1.8, bump:.6})`. `size` is metres per tile. `rough` overrides the supplied roughness texture. Use `blend:'multiply'` to keep the underlying block colours while adding grain. A plain image path supplies colour only. Keep the physical dimensions, prompt or attribution and settings alongside the asset.

1. Review the colour tile repeated 3 × 3. Check both axes for jumps, duplicate knots and broken joints. Check joint width against a shoe or frame. Keep seams aligned across related elements by grouping them before painting.
2. Compare the same camera at a shallow angle and head-on. Halve bump strength if highlights sparkle; adjust size before requesting new art. For repeated stains, reduce contrast or add a separate local detail. Geometry should carry deep joints and silhouettes.
3. Save a versioned candidate, change one variable and reshoot the same timestamps. Keep the previous maps until the replacement passes. Avoid regenerating accepted assets on every render.
4. Run `check`, `sheet` and `draft` in order. Check moving edges, occlusions and contact points. Use `kit motion path/to/draft.mp4 --cuts 3 --strips review` with the actual cut times. Review flagged frames and adjacent frames visually. Render the approved shot at 24 fps or higher and check the exported file again.
