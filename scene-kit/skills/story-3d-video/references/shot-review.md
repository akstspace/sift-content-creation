# Reviewing a take

Start with `kit check`, review [machine capacity](resources.md), then run `kit sheet`. Use the sheet to judge composition. A sheet samples three moments at 12 fps and can miss the first frame, a blink or a brief slip. Render a representative short take with `--only` at the delivery size and frame rate before committing to a longer film. Save each selection under a distinct filename before rendering another.

For a closer look between sheet exposures, use `kit frames film.mjs --only turn --at 0,19-27,45`. Choose one shot. Count from frame zero of that shot at the delivery fps. Ranges include both ends. Each run saves up to 120 full-size PNGs in a new `out/frames-…` folder with a `frames.json` file listing the frame numbers, resolution, rate and local cue timing. The command uses local recordings only; other lines follow the caption timing. It draws the opening to set exposure and advances the simulation through every intermediate tick. Effects that depend on earlier draws, such as reflections on moving water, still need review in the complete export.

For a photographic match, keep a baseline and compare a reference at the same crop, lens, pose and moment. If using a generated reference, check where it changed the geometry. Pick a post and follow its shadow: align the direction with `sunRotation` and the length with `hour`. Compare the lit and shaded sides of the same surface before changing `keyLight` and `skyLight`. Set exposure and haze before grading. Inspect contact at feet, tyres and kerbs, the reflected skyline in glass and the boundaries of pools on wet paving. Repeat at a low angle and on adjacent frames to check that reflections track the scene.

### Comparing world builds

For a set of fixed cameras, put a `cameras.mjs` in the film directory. Export an object keyed by camera ID. Each entry takes film options, optional `setup(S)` and a repeatable `frame(S)` for the composition. Store optional photographic targets in `reference/<id>.png` beside the module. The review records their paths for pairing afterwards. Example:

```js
export default {
  lane: {
    place:'35.003,135.775', compass:true, hour:16.3, wetness:.45,
    crowd:0, traffic:0, animals:0, exposure:1.04, effects:{overcast:.35},
    frame(S) { S.shoot({x:6.3,z:-8.1,y:1.58}, {x:25.5,z:-9.6,y:1.94}, 40) },
  },
}
```

From the Scene Kit directory run `node tools/world-review.mjs films/study/cameras.mjs films/study/before --only lane`. Rebuild the stage, then repeat with output `films/study/after` and `--baseline films/study/before`. Each run uses one browser at a time, saves PNG and JSON per camera and refuses to overwrite a take. The default width is 1280 at 16:9. Use the same `--width` on both runs.

`STAGE=/absolute/path/to/stage` selects only the compiled world. The director, library, models and materials still come from the current checkout. To compare complete releases, run the tool from each corresponding checkout. The tool checks the camera, film modules, survey availability and light settings. Keep the same map cache, material files and models for both. Use `kit frames` for action and timing.

### Measuring an optimization

From `scene-kit/`, use a fixed-duration shot without dialogue or external cast. Freeze the kit and the map first. Keep the same computer, browser, encoder, resolution, quality, script, camera, sample interval and simulation history. Run one job at a time.

```sh
node tools/perf-review.mjs films/study/film.mjs out/before --shot turn --at 22-24 --kit /absolute/path/to/frozen/scene-kit
node tools/perf-review.mjs films/study/film.mjs out/after --shot turn --at 22-24 --reference out/before
```

The report separates load, rehearsal, draw with PNG readback, and H.264 encode time. It checks the source RGB frames and decoded video frames independently. The clip has no audio. Compare the same set of project files, counting the stage, source and required runtime assets once each. Keep dependencies, films, caches and review outputs separate. `node tools/verify-pictures.mjs` verifies the built packs against the source WebPs. Keep packs binary when deploying them; transcoding or minifying them changes the payload.

On Node 22.12–22.17 use `node --experimental-strip-types tools/verify-pictures.mjs`. `node tools/bake-review.mjs` checks a static studio, movement, a camera cut and grade changes.

Use the counters to distinguish geometry work from elapsed time. Check clipping at cuts, mirrors and the edges of the frame. A moving camera changes the sun's shadow cascades even on a static set. Preserve every simulation tick: a hidden actor can still cast a shadow, trigger a collision or appear in glass. Report repeated runs and timing variability before extrapolating a short benchmark to a film.

For time-of-day matching, `node tools/hour-review.mjs films/study/cameras.mjs films/study/hours --only lane` captures dawn, noon, golden hour, blue hour and night at the same camera. Supply targets as `reference/lane-dawn.png`, `lane-noon.png`, `lane-gold.png`, `lane-blue.png` and `lane-night.png`. This check uses a clear sky, automatic exposure and high quality. Keep moving extras out of the study. Compare the colour of the sky with open shade, the length of wet reflections, legibility of window interiors and detail in the brightest lamps. Then inspect the actual shot at delivery settings.

## Acting and camera

- **Gaze:** Let the eyes find the target a few frames before the head. Move the chest later and by a smaller angle. For an object in the hand, aim `eyeX` and `eyeY` at it and try `converge: .25`. Release convergence when attention moves across the room. `read` and `inspect` include this change.
- **Blinks:** For a deliberate blink at 24 fps, close over roughly .07 s, hold closure for at least one frame, and open over .12 s. Check that the iris and its reflection disappear together and return without a jump. Let automatic blinks resume by deleting the override.
- **Speech:** Use `by` and the recording on the same cue. `talk` adds gestures. Delete a manual `mouth` override to let the recording control the jaw. Check a pause and the change to the next speaker, including the listener. [Dialogue checks](dialogue-checks.md) cover timing and sound.
- **Focus:** Call `S.focusAt(nearPoint, farPoint, pull)` after placing the camera. It measures depth along the viewing direction and takes a `pull` value from 0 to 1. A camera move toward a subject can change this distance even if a simultaneous change of field of view keeps the face the same size.
- **Lighting:** Compare the first two frames at every cut. A sudden light change on an otherwise steady subject can expose a missing shadow or an unlit environment. Hold `hour` and `exposure` constant when matching angles. A larger exposure gain also brightens highlights; check shaded skin and a pale surface together.

## Contact and continuity

- **Standing up:** Shift the shoulders over the feet before raising the hips. Animate `stoop` and `nod` separately from `S.sit`'s `rise`. Keep the same seat through the standing hold. View heel and toe contact from the side.
- **Hands:** Decide which hand is occupied before giving a gesture. Use `S.hold` for a separate reading prop. Check the fingertips, cuff and object edges halfway through a raise as well as at full extension.
- **Vehicles:** Keep the same `cabinSeed` across cuts. Use `driver:true` if a driver must be visible before departure. Check both wrists through the sharpest turn, the near and far shoes through a full revolution, and the passenger's position while braking. A named cyclist comes with a bicycle.
- **Animals:** Check the [available movements](../../../world/src/meshes/animals/README.md) first. Use a distinct `idleSeed` for each runtime-rigged animal. Inspect the stance feet at starts, stops and turns. Review silhouette and shadow together.

## Checking the export

Run `kit motion film.mp4 --cuts 3,6.25 --exact-cuts --strips review` when the cut times are frame-aligned. Omit `--cuts` on a single take. With approximate cut times, omit `--exact-cuts` for one frame of tolerance. Review any flagged span at native size. A near-static full frame can contain a moving eyelid or a subtle expression. For a face in the centre of a 1280 × 720 shot, try `kit motion film.mp4 --crop 320:240:480:150 --strips review/face`. The numbers are width, height, left and top in pixels. Check the opening frames manually even when the scanner ignores a planned cut.

From the Scene Kit directory, `node tools/lighting-review.mjs` checks a fixed pose under repeated illumination, a switch to daylight and a softbox. `node tools/portrait-review.mjs out/turns --turnaround woman-dress man-worker` checks head angles. Omit the face names to check all 21. Run these commands separately.
