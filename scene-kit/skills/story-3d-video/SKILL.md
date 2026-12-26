---
name: story-3d-video
description: Make short 3D videos with optional narration (explainers, comic stories, dialogues, "how to" guides, product films, social clips; wide, vertical or square) set in a real street anywhere in the world or in an empty studio, with walking and talking characters, animals, vehicles, props, camera moves, speech bubbles, captions, voices, music and sound effects, rendered to MP4 on this computer. Also tells stories in several episodes with the same characters, keeping their looks, voices, clothes, places and history straight. Use when the user asks for a 3D video, an animated story or explainer, a series or serial with recurring characters, an episode, a story bible, a street scene, a product turntable, a storyboard in 3D, or wants an idea, situation or place told as a video.
---

# 3D story videos

For a new interior, an invented exterior, a built set or detailed environment textures, follow [Building environments](references/environments.md). Start with the small set in the guide and test the camera path before detailing the surfaces.

For falling, collisions, breakable objects, dents, floating hulls or machinery, follow [Physics](references/physics.md). Check mass, shape and contact response with `kit physics <id>`. Register bodies and actions in setup. Inspect the frames immediately before and after each impact at the delivery rate.

If both a staged product film and a silent exploded diagram of three layers (`sift-three-video`) fit, ask which view the user wants and wait unless they already chose or delegated. Asset, character and texture work can support the same film.

A film is one script file. The kit builds the street from map data (or a studio), puts people and things in it, films every shot frame by frame and mixes voices, music and noises. `kit` is `scripts/kit` in the folder of this skill; run it from the folder where the film should be. `kit doctor` says what is missing (Node 22+, Playwright headless Chromium, ffmpeg and ffprobe).

```sh
kit new short-cut --template story      # story | dialogue | product | explainer: complete small films to change
kit check  films/short-cut/film.mjs     # mistakes, in a second: unknown names, people walking too fast, empty pictures
kit sheet  films/short-cut/film.mjs     # three stills of every shot, about a minute. Look at it
kit draft  films/short-cut/film.mjs     # small video with sound
kit render films/short-cut/film.mjs     # run in the background; estimate time from a representative shot on this machine
```

`--only id,id` for some shots, `--vertical` for Reels and Shorts, `--square`. Results are in `films/<name>/out/`.

## Which way

| The user wants | Do |
| --- | --- |
| One film, a dialogue, an explainer, a product | The steps below |
| A story, characters who come back, a series, "the next episode" | `references/series.md`: `kit story new`, scenes in plain words, `kit story film`. Look for an existing one first: `ls stories` |
| Only a character | Skill 3d-characters |
| Only an idea so far | Offer two or three premises of one sentence each: who wants what, and what is in the way. Then one of the above |

## Before you start: what is there to work with

Do this once per task, before planning, and plan with what you find. Details and what to do when something is short: `references/resources.md`.

```sh
kit doctor        # programs and optional picture maker
kit character list; ls films characters models textures 2>/dev/null   # what earlier work left to build on
```

- **Assess the machine before heavy work.** Check CPU availability, usable RAM, graphics acceleration, load and free space for output and temporary files. Account for VM, container and process limits in the environment where the renderer will run. Reassess after an interruption or a change in workload. See [machine guidance](references/resources.md).
- **Start with one worker.** Coordinate with other agents and check for existing renders before starting another. Scene Kit defaults to `--jobs 1` and leaves concurrency decisions to the operator. Increase it only after measuring a representative shot. Preserve the requested delivery settings.
- Cheapest first: `check` (a second), `sheet --only` one shot, whole `sheet`, `draft`, `render`. Never use a dearer step to find what a cheaper one shows.

## Steps

1. **Find the point.** One sentence: what should the viewer feel or know at the end? Check facts if the film makes claims. Write the story as in `references/story.md`: 6 to 10 shots, 45 to 80 seconds, one idea per shot, a turn, an ending that calls back to the beginning.
2. **Choose where.** Any country. Take the place from the story: `kit place "street, city"`, then `kit scout <lat,lon>` for pictures with metres on them and the position of the pavements. For a mapped building use its ID: `place: 'taj-mahal'`, `kit scout taj-mahal` (`kit search --kind landmark --limit 100` lists the catalog). Or `studio: true` for objects and explanations.
3. **Cast.** Characters who matter get a file (skill 3d-characters), so they stay the same. Others come from the street: `kit people <lat,lon>`.
4. **Find things** with `kit search`; what the library does not have, find by web research as the skill 3d-assets describes; new surfaces, logos and labels: skill 3d-retexture.
5. **Write `film.mjs`** from a template. Everything `S` can do is in `references/api.md`.
6. **`check`, then `sheet`, and look at the picture.** Is the face free? Is the subject where the eye goes? Does the caption cover anything that matters? Does anybody stand in a wall or a parked car? Fix, look again. Never render a film whose sheet you have not seen.
7. **`draft`**, and look at frames where something moves: `ffmpeg -ss 12 -i ... -frames:v 1 f.jpg`.
8. **`render`**, then check length, a few frames, and any requested audio: `ffmpeg -i film.mp4 -af volumedetect -f null -`. Tell the user what you could not check: you cannot hear it.

Review motion at the delivery aspect ratio. Check framing, occlusion and text placement at the start, middle and end of each shot and after camera changes. Resolve collision warnings by adjusting blocking or camera position. Respect the requested text overlays and retain required attribution. Label previews and partial drafts clearly.

For moving subjects, use 24 fps or higher for delivery. Render a short representative shot at the requested size before committing to a long export. Inspect consecutive frames of speech, motion and detailed surfaces. Run `kit motion output.mp4 --cuts 2.5,6 --strips review` with actual cut times in seconds. Investigate flags in context; a clean report does not guarantee smooth motion. If the machine is constrained, shorten the test or reduce concurrency before changing delivery quality.

For close-ups, prop handling and cuts on movement, follow the [shot review guide](references/shot-review.md). Check the first two frames of each take, the most extreme poses and the release of each gesture. Recheck other shots that share a changed rig, shader or preset.

## Voices

Follow the [shared audio guidance](../../../skills/content-creation-skill/references/video-audio.md) for all films, including drafts and episodes.

**Speech is off by default.** Keep `say` lines: they time captions, gestures and cuts without recording speech. Music and effects are independent. If the user wants silence, omit effects and set `music: false`.

| `voice.service` | Program | What it means for the user |
| --- | --- | --- |
| `edge` | `edge-tts` | Free, no account. Every spoken line goes to Microsoft's speech service. An unofficial program: it can stop working, and the user should check its terms before commercial use |
| `elevenlabs` | `elevenlabs` (the ElevenLabs CLI, logged in) | Most natural. Every spoken line goes to ElevenLabs and uses the credits of the user's account |

1. For dialogue or narration, run `kit voices --json` locally. Offer speech off, Edge TTS (label it “install first” if missing), and ElevenLabs only if installed. Respect an existing choice or request for silence. After approved Edge TTS setup, verify again with `kit voices --json`.
2. Show the exact lines, selected voice names or IDs, destination and possible cost. Wait for explicit approval for this film before calling a provider. Ask again for changed text, voice or provider. A saved setting is never consent.
3. Set `voice: { service: 'edge', name: 'en-GB-SoniaNeural' }` for a narrator, or use `service: 'elevenlabs'` with the approved voice ID. Give each speaking character a matching field, e.g. `"voice": { "edge": "en-US-AriaNeural" }`. Run `kit check film.mjs`.
4. Only after approval add `--online-voices` to `kit draft` or `kit render`. Without that flag even a configured film uses captions only. Contact sheets always skip speech.

Before recording, follow the [dialogue checks](references/dialogue-checks.md) for casting, quota and timing. Keep the cast and all production choices with the film. Reuse verified recordings in `voices/` when the text, voice, model and settings match. To attach a local recording to a line, set `audio` to its path relative to the film directory. This plays in both draft and render without an online call. Omit `audio` for a silent version. Use `by` for the actor whose mouth should move; leave it out for off-screen narration. Speech energy drives the jaw, and frequency balance gives approximate lip rounding. Neither identifies phonemes.
Never use a voice cloned from a real person without that person's agreement.

## Rules

- Joke about a situation, never about a group of people. Give the other side one fair line. Somebody who is shown asking, selling or serving is a person with a job, not a villain.
- No real persons, and no real organisations as the target. Shop names on the houses come from the map; keep them out of close-ups.
- Places are not costumes: people of all kinds live everywhere. Do not reach for clichés because a prop exists.
- Trees and lamps are the usual ones of the country, not the real ones of the street. Some countries borrow the houses and shops of a neighbour; `scout` says so. People are always those of the place.
- Disclose fictional characters and any synthetic speech used. The map credit in the corner has to stay.
- Do not state anecdotes as facts.
