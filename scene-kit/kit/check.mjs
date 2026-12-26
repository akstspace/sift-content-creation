// Plays a film without a picture and says what would go wrong. Takes a second, so do it after every change.
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isoAt } from './library/who.mjs'
import { landmarks, spot } from './stage.mjs'
import { castFor } from './cast.mjs'
import { Set as Stage, Thing, facing } from './director.mjs'
import { find, library, load, models, suggest } from './load.mjs'
import { NOISES, MOODS, RATE } from './sound.mjs'
import { SERVICES, online, captionDuration, ttsLines } from './voice.mjs'
import { clipRange, inspectRecording } from './recording.mjs'
import { effectsFor, solarHour } from './effects.mjs'
import { validateFinish } from './paint.mjs'

const never = () => { throw new Error('not here') }
/** Swallows whatever is done to it, so that scripts can style and animate what is not there */
const dummy = (more = {}) => new Proxy(Object.assign(() => {}, more), { get: (t, k) => (k in t ? t[k] : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : (t[k] = dummy())), set: (t, k, v) => ((t[k] = v), true), apply: () => dummy() })
const page = (html = '') => { const n = (html.match(/<(div|li|p)\b/g) ?? []).length; return dummy({ style: dummy(), children: Array.from({ length: n }, () => dummy({ style: dummy() })), innerHTML: html, textContent: html.replace(/<[^>]+>/g, ' ') }) }

export async function check(path) {
  const errors = [], warnings = [], seen = new globalThis.Set(), once = (list, t) => { const key = t.replace(/[\d.]+ (m\/s|s)\b/g, ''); if (!seen.has(key)) { seen.add(key); list.push(t) } }
  let film, file; try { ({ film, file } = await load(path)) } catch (e) { return { errors: [e.message], warnings, seconds: 0 } }
  const home = dirname(file), near = (p) => existsSync(join(home, p.replace(/^\.\//, '')))
  if (!film.studio && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(spot(film.place) ?? '')) errors.push('place has to be "latitude,longitude" or a landmark such as "taj-mahal"; find it with: kit place "street, city"')
  const [lat, lon] = (spot(film.place) ?? '52.3702,4.8952').split(',').map(Number), code = film.people ?? isoAt(lat, lon)
  if (film.music !== undefined && film.music !== false && !MOODS[film.music]) errors.push(`music "${film.music}" does not exist; there are ${Object.keys(MOODS).join(', ')}, or false`)
  const lines = ttsLines(film), service = lines.length && film.voice?.service
  if (service && !Object.hasOwn(SERVICES, service)) errors.push(`voice.service is ${Object.keys(SERVICES).join(' or ')}, not "${service}"`)
  else if (service) {
    const sent = lines.reduce((n, l) => n + l.text.length, 0)
    if (lines.some((l) => !l.by) && !film.voice.name) errors.push(`voice.name is missing: the narrator's voice at ${service}, such as ${SERVICES[service].sample}; see: ${SERVICES[service].list}`)
    for (const who of new globalThis.Set(lines.map((l) => l.by).filter(Boolean))) if (!online(film, who)?.name) errors.push(`${who} has no voice at ${service}; put "${service}": "${SERVICES[service].sample}" into the "voice" of the character's file`)
    warnings.push(`${sent} letters would go over the internet (${SERVICES[service].about}). Ask the user before you use --online-voices`)
  }
  const ids = film.shots.map((s) => s.id); ids.forEach((id, i) => { if (!/^[\w-]+$/.test(id ?? '')) errors.push(`shot ${i + 1} needs an id of letters, digits and dashes`); if (ids.indexOf(id) !== i) errors.push(`two shots are called "${id}"`) })
  const n = film.castSlots
  if (film.compass !== undefined && (typeof film.compass !== 'boolean' || (film.compass && film.studio))) errors.push('compass requires a mapped location and a boolean value')
  if (film.foliage !== undefined && typeof film.foliage !== 'boolean') errors.push('foliage must be true or false')
  if (film.wetness !== undefined && !(Number.isFinite(film.wetness) && film.wetness >= 0 && film.wetness <= 1)) errors.push('wetness must be 0 to 1')
  for (const q of [film, ...film.shots]) {
    if (q.lighting !== undefined && (!film.studio || !['studio', 'daylight'].includes(q.lighting))) errors.push(`${q.id ?? 'film'}: lighting needs a studio set and either 'studio' or 'daylight'`)
    try { effectsFor(q.effects); if (q.hour !== undefined) solarHour(q.hour) } catch (e) { errors.push(`${q.id ?? 'film'}: ${e.message}`) }
    if (q.exposure !== undefined && !(Number.isFinite(q.exposure) && q.exposure > 0)) errors.push(`${q.id ?? 'film'}: exposure must be a positive gain`)
  }
  if (n !== undefined && (!Number.isInteger(n) || n < 2 || n > 22 || (!film.studio && film.crowd !== 0))) errors.push('castSlots needs an integer from 2 to 22 and either a studio or crowd:0')
  let cast = []; try { cast = castFor(film.people ? { code } : { code, lat, lon, month: (film.month ?? 6) - 1 }, film.characters, n && !errors.length ? [n, Math.min(n, 11), Math.min(n, 13)] : undefined) } catch (e) { errors.push(e.message) }
  const names = [...new globalThis.Set(cast.filter((m) => !m.character).map((m) => `${m.head}/${m.wear}`))], [W, H] = film.size ?? [1920, 1080]
  if (!Number.isFinite(film.fps ?? 24) || (film.fps ?? 24) <= 0) errors.push('fps must be a positive number')
  else if ((film.fps ?? 24) < 24) warnings.push(`${film.fps} fps may look choppy; use at least 24 fps`)
  if (Math.min(W, H) < 720) warnings.push(`${W} × ${H} is small; use at least 720 pixels on the shorter side`)
  let total = 0
  // Landmarks within reach, about where they will stand
  const sights = Object.entries(landmarks()).map(([id, l]) => ({ id, group: true, x: (l.at[1] - lon) * 111320 * Math.cos((lat * Math.PI) / 180), z: (lat - l.at[0]) * 111320, heading: (l.turn * Math.PI) / 180, size: find(id)?.size ?? [50, 50, 50] })).filter((q) => Math.hypot(q.x, q.z) < 1600).map((q) => ({ ...q, middle: q.size[1] / 2, room: q.size[2] / 2 + Math.max(q.size[1] * 1.25, q.size[0] * 0.75) }))
  for (const s of film.shots) {
    const at = (t) => `${s.id} at ${t.toFixed(1)} s`; let end = s.lead ?? 0.35
    const cues = (s.say ?? []).map((l) => {
      const q = typeof l === 'string' ? { text: l } : l, c = { by: q.by, at: end + (q.wait ?? 0), long: captionDuration(q.show ?? q.text ?? '', film.voice?.rate) }
      if (q.audio !== undefined) {
        try {
          const { duration } = inspectRecording(home, q.audio)
          const [start, end] = clipRange(Math.round((duration ?? c.long) * RATE), RATE, q.trim)
          c.long = (end - start) / RATE
        } catch (e) { errors.push(`${s.id}: ${e.message}`) }
      } else if (q.trim !== undefined) errors.push(`${s.id}: trim requires a local audio file`)
      if (q.by && !film.characters.some((k) => k.name === q.by)) errors.push(`${s.id}: a line is said by "${q.by}", who is not in characters`)
      const display = q.show ?? q.text ?? ''
      if (display.length > 95) once(warnings, `${s.id}: a caption of ${display.length} letters is hard to read; split "${display.slice(0, 40)}…"`)
      end = c.at + c.long + (q.pause ?? 0.28); return c
    })
    const long = Math.max(s.min ?? 0, end + (s.tail ?? 0.45)); total += long
    if (long > 14) once(warnings, `${s.id} is ${long.toFixed(0)} s long; one idea per shot, 4 to 10 s`)
    const S = Object.assign(Object.create(Stage.prototype), { film, fps: 12, actors: new Map(), props: [], tags: [], things: [], sights: film.studio || film.landmarks === false ? [] : sights, waiting: [], library: new Map(library().map((q) => [q.id, q])), o: { x: 0, z: 0, h: 0 }, floor: 0, tall: H > W, cam: { x: 0, y: 3, z: 0, tx: 0, ty: 1.5, tz: -5, fov: 40, roll: 0 }, cues, long, cue: (i) => cues[i]?.at ?? 0, shot: s })
    S.actor = (name, { like = '', outfit } = {}) => {
      if (outfit !== undefined && !film.characters.some((c) => c.name === name && (c.outfit ?? '') === outfit)) once(errors, `${s.id}: ${name}@${outfit} is not in characters`)
      const own = film.characters.some((c) => c.name === name)
      if (!own && !names.some((n) => n.startsWith(like))) once(errors, `${s.id}: nobody in ${code.toUpperCase()} is like "${like}". There are ${names.join(', ')}. For somebody of your own: kit character new ${/^[a-z][\w-]*$/.test(name) ? name : 'mara'}`)
      const a = { name, actor: true, act: {}, p: { act: {}, y: 0 }, x: 0, z: 0, heading: 0, face: null, show: true }; S.actors.set(name, a); if (S.actors.size > 24) once(errors, `${s.id}: no more than 24 actors in one shot`); return a
    }
    S.put = (id, d = 0, q = 0, o = {}) => {
      if (o.passengers !== undefined && (!Number.isInteger(o.passengers) || o.passengers < 0)) once(errors, `${s.id}: passengers must be a nonnegative integer`)
      if (o.driver !== undefined && typeof o.driver !== 'boolean') once(errors, `${s.id}: driver must be true or false`)
      if (o.cabinSeed !== undefined && !(Number.isFinite(o.cabinSeed) && o.cabinSeed >= 0 && o.cabinSeed < 1)) once(errors, `${s.id}: cabinSeed must be in [0,1)`)
      if (o.idleSeed !== undefined && !(Number.isFinite(o.idleSeed) && o.idleSeed >= 0 && o.idleSeed < 1)) once(errors, `${s.id}: idleSeed must be in [0,1)`)
      const e = find(id); if (/^\.|\.gl(b|tf)$/.test(id) ? !near(id) : !e || e.kind === 'material') once(errors, `${s.id}: there is no "${id}".${suggest(models(), id)}`)
      if (film.studio && film.foliage === false && ['tree','plant'].includes(e?.kind)) once(errors, `${s.id}: remove foliage:false to use ${id}`)
      const t = Object.assign(Object.create(Thing.prototype), { set: S, id: e?.id ?? id, scale: o.scale ?? 1, up: o.up ?? 0, show: true, heading: 0, x: 0, z: 0, v: 0, ground: 0, size: (e?.size ?? [1, 1, 1]).map((v) => v * (o.scale ?? 1)), group: dummy(), loaded: Promise.resolve(), moves: e?.moves || e?.kind === 'animal', play: () => t, do: 'stand', beast: e?.kind === 'animal' && !e.file }); S.things.push(t)
      if (o.physics !== undefined && o.physics !== false) S.body(t, o.physics === true ? {} : o.physics)
      return t.to(d, q, facing(o.turn, q, film.studio || ['vehicle', 'animal', 'boat'].includes(e?.kind)))
    }
    S.paint = (t, look = {}) => {
      validateFinish(look)
      const m = look.material; if (m?.startsWith('tex:') ? !find(m) : m && !near(m)) once(errors, `${s.id}: there is no material "${m}".${m.startsWith('tex:') ? suggest(library('materials'), m.slice(4)) : ' Paths start from the folder of the film.'}`)
      if (m && !m.startsWith('tex:') && !/\.(jpe?g|png|webp)$/i.test(m) && near(m) && !near(join(m, 'color.jpg'))) once(errors, `${s.id}: missing color.jpg inside ${m}`)
      for (const q of Object.values(look.sides ?? {})) { const f = q.picture ?? q; if (!near(f)) once(errors, `${s.id}: there is no picture ${f}`) }
      if (t.beast) once(errors, `${s.id}: ${t.id} cannot be painted; use an animal that comes from a file`); t.sides = Object.keys(look.sides ?? {}); return t
    }
    Object.assign(S, { pavement: (side) => (side === 'left' ? -4 : 4), street: () => ({ name: '', wide: 6, left: 6, right: 6 }), hold: (a, m) => ((a.act.phone = 1), m && m.id && (m.held = true), m), mesh: () => dummy(), build: () => dummy(), add: (_, html) => page(html), zone: () => () => {}, say() {}, strike: never, studio: never })
    S.tag = (kind, on, text, up = 2.05) => { if (!['bubble', 'label'].includes(kind)) once(errors, `${s.id}: a tag is a "bubble" or a "label", not "${kind}"`); const t = { on, up, text, show: 0, e: page(text) }; S.tags.push(t); return t }
    const safe = new Proxy(S, { get: (o, k) => { if (typeof k === 'string' && !(k in o) && !own.has(k) && k !== 'then') { own.add(k); if (/^[a-z]+$/.test(k) && Object.getOwnPropertyNames(Stage.prototype).some((m) => m.startsWith(k.slice(0, 3)))) once(warnings, `${s.id}: S.${k} is not there`) } return o[k] } }), own = new globalThis.Set()
    try {
      S.effects = {}
      // The script receives a diagnostic proxy. Keep the simulation on the
      // underlying set, just like the Things allocated by this dry run.
      S.physics = Stage.prototype.physics.bind(S)
      await film.setup?.(safe); await s.setup?.(safe)
      S.setupComplete = true
      if (typeof s.frame !== 'function') throw new Error('needs frame(S, t, k)')
      const seesAny = [], where = []
      for (let i = -12; i <= Math.round(long * 12); i++) {
        const t = i / 12; s.frame(safe, t, Math.max(0, t / long)); const c = S.cam
        effectsFor(S.effects)
        const aperture = S.aperture ?? film.aperture ?? 0
        if (!Number.isFinite(aperture) || aperture < 0) throw new Error(`aperture must be a nonnegative f-stop (${at(t)})`)
        if (S.focus !== undefined && !(Number.isFinite(S.focus) && S.focus > 0)) throw new Error(`focus must be a positive distance in metres (${at(t)})`)
        if ([c.x, c.y, c.z, c.tx, c.ty, c.tz, c.fov].some((v) => !Number.isFinite(v))) throw new Error(`the camera is nowhere (${at(t)}); a number is missing`)
        for (const q of S.things) {
          q.step(1 / 12)
          const model = S.library.get(q.id)
          if (model?.file && model.kind === 'animal' && q.do !== 'stand') once(errors, `${s.id}: ${q.id} is an imported model. Remove .do = '${q.do}'; movement controls walking, and play(name) needs an available clip.`)
        }
        for (const a of S.actors.values()) {
          if (a.seat) { a.x = a.seat.thing.x; a.z = a.seat.thing.z }
          if (![a.x, a.z].every(Number.isFinite)) throw new Error(`${a.name} is nowhere (${at(t)}); a number is missing`)
          const v = a.px === undefined ? 0 : Math.hypot(a.x - a.px, a.z - a.pz) * 12; a.px = a.x; a.pz = a.z
          if (t > 0 && a.show && !a.seat && !a.ride && v > 4.2 && v < 40) once(warnings, `${s.id}: ${a.name} moves at ${v.toFixed(1)} m/s at ${t.toFixed(1)} s; 1.4 is a walk, 3 a run`)
          if (t >= 0 && a.show && Math.hypot(a.x - c.x, a.z - c.z) < 0.45 && c.y < 2.1) once(warnings, `${s.id}: the camera is inside ${a.name} at ${t.toFixed(1)} s`)
        }
        if (t < 0) continue
        for (const q of S.things) if (q.file === undefined && q.v > 0.4 && find(q.id)?.kind === 'animal' && !q.moves) once(warnings, `${s.id}: ${q.id} has no walk and will slide; animals that walk: kit search animal --moves`)
        if (c.y < 0.12) once(warnings, `${s.id}: the camera is in the ground at ${t.toFixed(1)} s`); if (c.fov < 5 || c.fov > 90) once(warnings, `${s.id}: a lens of ${c.fov.toFixed(0)} degrees at ${t.toFixed(1)} s; 13 to 50 is usual`)
        const f = Math.hypot(c.tx - c.x, c.ty - c.y, c.tz - c.z) || 1, F = [(c.tx - c.x) / f, (c.ty - c.y) / f, (c.tz - c.z) / f], g = Math.hypot(F[0], F[2]) || 1e-6, R = [-F[2] / g, 0, F[0] / g], half = Math.tan((c.fov * Math.PI) / 360)
        const sees = (x, y, z) => { const v = [x - c.x, y - c.y, z - c.z], e = v[0] * F[0] + v[1] * F[1] + v[2] * F[2], r = v[0] * R[0] + v[2] * R[2], u = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - e * e - r * r)); return e > 0.2 && Math.abs(r) < e * half * (W / H) * 1.05 && u < e * half * 1.4 }
        const stars = [...S.actors.values()].filter(a => a.show).map(a => sees(a.x, 1.5, a.z))
        for (const q of S.things) if (q.show && !q.held) {
          let visible = sees(q.x, q.middle, q.z)
          // A portrait can fill the frame with the head of a long-necked
          // animal while the centre of its body is below the picture.
          if (!visible && S.library.get(q.id)?.kind === 'animal') {
            const forward = .36 * q.size[2]
            visible = sees(q.x + forward*Math.sin(q.heading), q.y + .83*q.size[1], q.z - forward*Math.cos(q.heading))
          }
          stars.push(visible)
        }
        if (stars.length) seesAny.push(stars.some(Boolean))
        for (const q of S.tags) if (q.show > 0.9 && q.on?.x !== undefined && !sees(q.on.x, q.up, q.on.z)) (q.lost = (q.lost ?? 0) + 1) > 6 && once(warnings, `${s.id}: "${q.text.slice(0, 30)}" belongs to something that is out of the picture at ${t.toFixed(1)} s`)
        // Is a side with a picture on it ever turned to the camera while the thing is in the picture?
        for (const q of S.things) for (const side of q.sides ?? []) { const h = q.heading + { front: 0, right: 90, back: 180, left: 270, top: 0 }[side] * (Math.PI / 180), dx = c.x - q.x, dz = c.z - q.z; q.seen ??= new globalThis.Set(); if (q.show && sees(q.x, q.middle, q.z) && (side === 'top' ? c.y > q.y + q.size[1] : (Math.sin(h) * dx - Math.cos(h) * dz) / (Math.hypot(dx, dz) || 1) > 0.35)) q.seen.add(side) }
        if (i % 9 === 0) where.push([t, JSON.stringify([c, [...S.actors.values()].map((a) => [a.x, a.z])])])
      }
      for (const q of S.things) for (const side of q.sides ?? []) if (!q.seen?.has(side)) once(warnings, `${s.id}: the picture on the ${side} of ${q.id} is never seen; turn the thing (turn: 'road' faces the street) or move the camera`)
      if (seesAny.length && seesAny.filter(Boolean).length < seesAny.length * 0.4) once(warnings, `${s.id}: actors and things are out of the picture most of the time`)
      for (const [t, was] of where.filter((_, i) => i % 3 === 1)) { s.frame(safe, t, t / long); if (JSON.stringify([S.cam, [...S.actors.values()].map((a) => [a.x, a.z])]) !== was) { once(errors, `${s.id}: frame() gives another picture for the same t; work everything out from t, without counting up or Math.random`); break } }
      for (const [n] of s.sfx?.({ cue: S.cue, long }) ?? []) if (!NOISES[n]) once(errors, `${s.id}: no noise called "${n}"; there are ${Object.keys(NOISES).join(', ')}`)
    } catch (e) { once(errors, `${s.id}: ${e.message}${/is not a function/.test(e.message) ? `. S can: ${Object.getOwnPropertyNames(Stage.prototype).filter((k) => !/_$|^constructor$/.test(k)).join(', ')}` : ''}`) }
  }
  if (total > 150) once(warnings, `the film is about ${total.toFixed(0)} s long; most stories want 45 to 80`)
  return { errors, warnings, seconds: Math.round(total) }
}
