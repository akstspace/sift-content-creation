---
name: 3d-retexture
description: Give existing 3D models new surfaces without touching their shape - real materials such as leather, rust, marble or wood, colours, logos and labels in the right place, whole paint jobs made with an image generator, and seamless textures out of a photo or a prompt. Works with and without UV layouts and on animated models. Use when the user wants to retexture, recolour, rebrand, skin, wrap, weather or restyle a 3D object, put a logo or design on a product or vehicle, make material variants, or needs a tileable texture with normal and roughness maps.
---

# New surfaces for 3D models

If the request could mean applying a finish or finding a material (`3d-assets`), ask which output the user wants and wait unless they already chose or delegated. Skip this when supporting a selected film.

`kit` is `scripts/kit` in the folder of this skill. All of it happens in a film (see story-3d-video) with one call, before or after other coats of paint:

```js
S.paint(thing, { material: 'tex:leather-brown', size: 0.6 })                       // a real material; size = metres of one repeat
S.paint(thing, { material: './textures/glaze', size: 0.8, rough: 0.15 })           // one of your own
S.paint(thing, { colour: 0xc9a24a, metal: 1, rough: 0.25 })                        // gold
S.paint(van, { sides: { left: { picture: './logo.png', width: 1.4, y: 1.3 } } })   // a sticker, in metres; transparent stays transparent
S.paint(box, { sides: { front: './front.png', top: './top.png' } })                // pictures that cover whole sides
S.paint(fox, { material: 'tex:fur', blend: 'multiply', size: 0.45 }) // grain only, colours stay
```

A sticker's `x` is metres to the right, as you look at that side, from the middle of the whole thing with everything that belongs to it (a bin beside a machine counts); `y` is metres up from the ground. Read both off the picture of `kit views <id>`. Cover what it replaces: a wider picture, not two texts over each other. The side has to face the camera; `kit check` says when it never does.

Also: `part: 'seat'` (names: `kit views`), `amount` 0 to 1, `bump` 0 to 2, `uv: true` to follow the model's own layout, `all: true` to paint tyres and lights of a vehicle too. The same look on many things: keep it in a `const`.

Before generating views or textures, assess available CPU, graphics, RAM and disk in the render environment. Allow space for decoded maps and temporary files. Start with one job. See [machine guidance](../story-3d-video/references/resources.md).

## Which way

| Wish | Way |
| --- | --- |
| "Make it leather / rusty / wooden" | `kit search metal --materials --look`, then `material: 'tex:...'`. Choose brown leather, curly fur, short coat, herringbone, marble, rusty metal, worn planks, wool felt, oak boards, old cedar, lime plaster or flagstone. |
| Any other material | `kit texture <name> --prompt "worn green paint on steel, small chips"`, or `--from photo.jpg` with a photo of the user's or one found by web research |
| Logo, label, number plate, poster | PNG with transparency, `sides` with `width` |
| A whole design, painted for this object | Views, see below |
| Only the colour | `colour`; vehicles take it in `S.put(id, d, s, { colour })` and stay glossy |

## A material from a photo or a prompt

`kit texture` writes `color.jpg`, `normal.jpg` and `rough.jpg` to `textures/<name>/`: evens out the light, closes the seams if they are open, and works out relief and gloss from light and dark. Pictures from a generator are often limited per day and paid for by the user: search the library first, look for one made before (`ls textures`), make one, look at it, and only then another. The kit keeps the picture and does not ask twice for the same name. Prompt for the **surface only**: what it is, its age, its scale ("bricks 20 cm wide"); no object, no light, no perspective. Pictures from words need a picture maker (`kit doctor` says whether there is one). If you have an image tool of your own, make the picture with that and use `--from`.

Without either, research the web for a photo or texture of that surface, straight from the front and evenly lit. Read the licence on its own page: public domain, or clearly free for this use with changes. Note page, author and licence in `textures/SOURCES.md`; tell the user if nothing suitable turned up.

## A design painted for this object

1. `kit views crate-chest` gives `front, back, right, left, top.png`, cut exactly at the edges of the thing, and its size.
2. Paint over them, or give each to an image generator that takes a picture: *"keep outline, proportions and position exactly; change only the surface: ..."*. Same size and crop back. Do the front first and give it along for the other sides, so that they match.
3. `S.paint(thing, { sides: { front: './front.png', ... } })`. Sides without a picture keep what they had.

Pictures are projected from outside: deep hollows and parts behind other parts get smears. Paint a `material` first and the sides over it.

## Then look

Render a still from two sides (`kit sheet`) and check:

- **Scale** is the commonest mistake. Wood grain, bricks and weave have real sizes; set `size` so that a person beside it looks right.
- Repeats visible from afar? Larger `size`, or a calmer picture.
- Light painted into the picture (shadows, highlights) fights with the light of the scene. Even it out or make it again.
- Gloss: `rough` 0.1 glazed, 0.4 varnish, 0.8 cloth and plaster. Bare metal needs `metal: 1`; painted metal does not.

Birds, cats, goats and squirrels of the stage cannot be painted; other animals can. Use logos only with the right to do so, and do not put real brands on things to make a false claim look real.
