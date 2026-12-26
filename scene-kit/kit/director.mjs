// Runs inside the page of the stage. Turns the running world into a film set: actors, things, cameras, words on screen.
import { suggest } from './search.mjs'
import { castFor, recast } from './cast.mjs'
import { cover, validateFinish } from './paint.mjs'
import { prepareSurfaces, surfaceOf } from './surface.mjs'
import { assembleBench } from './bench.mjs'
import { speechAt } from './articulation.mjs'
import { effectsFor, solarHour } from './effects.mjs'
import { route } from './route.mjs'
import { playPreset } from './presets.mjs'
import { prepareStreet, clearOpening } from './continuity.mjs'
import { Simulation } from './physics.mjs'
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k
export const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k) }
const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const find = (test) => { let hit; gt.scene.traverse((o) => { if (!hit && test(o)) hit = o }); return hit }

/** Degrees for a thing at s: along the street, or facing the middle of it */
export const facing = (turn, s, along) => (turn === 'road' || (turn === undefined && !along) ? (s < 0 ? 90 : 270) : turn ?? 0)

export class Set {
  constructor(film, fps, library = []) {
    this.wetness = film.wetness ?? 0; this.wind = film.wind ?? 1
    this.effects = {}
    this.fps = fps; this.film = film; this.actors = new Map(); this.props = []; this.tags = []; this.things = []; this.sights = []; this.waiting = []
    this.library = new Map(library.map((q) => [q.id, q]))
    // For measured paths use the map origin itself. The ordinary street
    // frame starts at a safe pavement and follows the nearest street.
    const r = gt.roamer; this.o = film.compass && !film.studio ? { x: 0, z: 0, h: 0 } : { x: r.x, z: r.z, h: r.heading }
    gt.setView('third'); gt.setMode('run'); gt.quality = film.quality ?? 'high'
    gt.setHour(this.lastHour = solarHour(film.hour ?? 9.5))
    const c = gt.crowd
    prepareStreet(gt, film); this.me = c.me
    // Actors are people taken out of the hands of the street.
    this.pool = c.walkers.people.splice(-24)
    for (const p of this.pool) {
      p.on = false
      Object.assign(p.act, { phone: 0, pockets: 0, talk: 0, mouth: 0, carry: 0, cup: 0, strap: 0, sit: 0, ride: 0, crank: 0, look: 0, nod: 0, swing: 1, sway: 1, stoop: 0 })
    }
    const draw = c.draw.bind(c)
    c.draw = (dt, time) => {
      c.me.on = false // The stage puts its player under the camera on every tick.
      const n = c.walkers.people.length
      for (const a of this.actors.values()) if (a.p.on) c.walkers.people.push(a.p)
      try { draw(dt, time) } finally { c.walkers.people.length = n }
    }
    // Whoever rides gets a bicycle.
    const last = c.bikes.end.bind(c.bikes)
    c.bikes.end = () => { for (const a of this.actors.values()) if (a.p.on && a.ride) c.bikes.add(a.x, a.z, a.heading, 0, a.rolled, a.rolled * 1.1, 0, a.p.id * 7, a.p.y); last() }
    // Animals with a part in the film do what the script says, all others what they like.
    const f = gt.fauna, live = f.live1.bind(f), act = f.act.bind(f)
    f.live1 = (b, ...r) => { if (!b.film) return live(b, ...r); const q = b.film; Object.assign(b, { x: q.x, z: q.z, heading: q.heading, to: q.heading, speed: q.v, do: q.does(), y: q.up, leaving: false, sky: false }); b.act.fade = 1; b.peck = q.eats ? 1 : 0; b.act.size = q.scale }
    f.act = (b, ...r) => {
      const id = b.id, q = b.film
      if (q && ['swan', 'duck', 'cormorant', 'pelican'].includes(id)) b.id = 'gull'
      act(b, ...r); b.id = id
      if (!q) return
      b.act.y += q.ground + q.up - b.y - b.g
      if (q.attention) aimAnimal(q, b.act)
    }
    // The camera belongs to the director now.
    gt.orbit.update = (_dt, cam) => this.aim(cam)
    gt.orbit.dist = 0
    this.cam = { x: this.o.x, y: 3, z: this.o.z, tx: this.o.x, ty: 1.5, tz: this.o.z - 5, fov: 40, roll: 0 }
    const m = find((o) => o.isMesh && o.geometry.type === 'BufferGeometry' && o.geometry.index), std = find((o) => o.isMesh && o.material.type === 'MeshStandardMaterial')
    this.T = { Mesh: find((o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh).constructor, Geo: m.geometry.constructor, Attr: Object.getPrototypeOf(m.geometry.index.constructor) === Function.prototype ? m.geometry.index.constructor : Object.getPrototypeOf(m.geometry.index.constructor), Std: std.material.constructor }
    const inst = find((o) => o.isInstancedMesh)
    Object.assign(this.T, { Group: find((o) => o.type === 'Group').constructor, Inst: inst.constructor, InstAttr: inst.instanceMatrix.constructor, Color: std.material.color.constructor })
    // A tall picture shows less to the sides: words are larger against its width, and lenses wider.
    this.tall = innerHeight > innerWidth
    document.documentElement.style.setProperty('--u', this.tall ? '1.75vw' : '1vw')
    document.body.classList.add('bare')
    const s = document.createElement('style'); s.textContent = CSS; document.head.append(s)
    this.layer = document.createElement('div'); this.layer.id = 'film'; document.body.append(this.layer)
    this.sub = this.add('sub'); this.sub.style.opacity = 0; const credit = this.add('osm'); credit.textContent = '© OpenStreetMap contributors · OpenFreeMap · OpenMapTiles'
    if (film.studio) { this.studio(film.studio === true ? 0xe9e6df : film.studio); credit.remove() }
    this.landmarks()
  }
  /** What takes time: people of another country than the one of the street. */
  async start() {
    const { people, characters = [] } = this.film, c = gt.crowd
    if (people || characters.length) await recast(c, castFor(people ? { code: people } : c.place, characters, c.size))
    this.stray(); await this.ready()
  }
  /** The street's own dogs and cows are plainer than the ones of the library: let those walk in their place. */
  stray() {
    const f = gt.fauna, better = ['dog', 'cow'].filter((id) => this.library.get(id)?.file); if (!better.length || this.film.studio || !gt.fauna.density) return
    const stand = new Map(), spare = { dog: [], cow: [] }
    for (const id of better) for (let i = 0; i < 4; i++) { const t = new Model(this, id, {}); t.show = false; t.pose(); spare[id].push(t) }
    const add = f.herd.add.bind(f.herd); f.herd.add = (id, coat, row, far) => { if (!stand.has(f.all[row])) add(id, coat, row, far) }
    this.follow = (dt) => {
      for (const [b, t] of stand) if (!b.on || b.id !== t.id) { t.show = false; t.pose(); t.px = undefined; spare[t.id].push(t); stand.delete(b) }
      for (const b of f.all) if (b.on && !b.film && spare[b.id] && !stand.has(b) && spare[b.id].length) stand.set(b, spare[b.id].pop())
      for (const [b, t] of stand) { t.show = b.act.fade > 0.5; t.x = b.x; t.z = b.z; t.turn = ((b.heading - this.o.h) * 180) / Math.PI; t.step(dt) }
    }
  }
  /** Everything named in the setup is there. */
  /** Famous buildings stand where they stand in the world; the street leaves room for them. `landmarks: false` in the film leaves them out. */
  landmarks() {
    const f = gt.world.frame; if (this.film.studio || this.film.landmarks === false || !f) return
    for (const [id, l] of Object.entries(gt.landmarks ?? {})) {
      if (Math.abs(l.at[0] - f.origin.lat) > 0.03 || !this.library.get(id)) continue
      const o = f.toLocal({ lat: l.at[0], lon: l.at[1] }); if (Math.hypot(o.x - this.o.x, o.z - this.o.z) > 1600) continue
      const t = new Model(this, id, { up: l.up ?? 0 }); Object.assign(t, { x: o.x, z: o.z, turn: undefined, heading: (l.turn * Math.PI) / 180, fixed: true }); t.pose(); t.room = Math.max(t.size[2] / 2, 0) + Math.max(t.size[1] * 1.25, t.size[0] * 0.75); this.sights.push(t)
    }
  }
  /** A famous building that is near: S.orbit(S.sight('taj-mahal'), 15, 200, 2) looks at it 15 degrees off its front from 200 m. `.room` is a distance from which all of it is in the picture. */
  sight(id) { const t = this.sights.find((q) => q.id === id || !id); if (!t) throw new Error(`${id ?? 'No landmark'} is not near this place. Near: ${this.sights.map((q) => q.id).join(', ') || 'none'}`); return t }
  async ready() { while (this.waiting.length) await Promise.all(this.waiting.splice(0)) }
  /** No street at all: a floor that runs into a wall of one colour. */
  studio(colour) {
    gt.world.group.visible = gt.traffic.group.visible = false; gt.sky.dome.visible = false
    for (const o of gt.scene.children) if (o.name === 'afloat') o.visible = false
    gt.scene.background = new this.T.Color(colour)
    // The floor is not lit, it only takes shadows: that way it is exactly the colour of the wall and nobody sees where one ends.
    // Keep the receiver in the depth texture even in full light. Contact
    // occlusion and lens focus both need the floor at the soles and tyres.
    this.waiting.push(import('/three/build/three.module.js').then((THREE) => { const m = new THREE.Mesh(new THREE.CircleGeometry(145, 96), new THREE.ShadowMaterial({ opacity: 0.41, depthWrite: true }))
      // Shadows fade out with distance, where they would be coarse.
      m.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWide;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWide = position.xy;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWide;').replace('opacity * (', 'opacity * (1. - smoothstep(6., 15., length(vWide))) * (') }
      m.rotation.x = -Math.PI / 2; m.position.set(this.o.x, -.0009, this.o.z); m.receiveShadow = true; m.renderOrder = 1; gt.scene.add(m) }))
    this.floor = 0; gt.sky.setRange(1e5)
  }
  level(x, z) { return this.floor ?? gt.world.level(x, z) }
  /** Local solar hour. A frame override can be cleared to return to the shot clock. */
  get hour() { return this.clockHour ?? this.shot?.hour ?? this.film.hour ?? 9.5 }
  set hour(value) { this.clockHour = value === undefined ? undefined : solarHour(value) }
  /** A place on the set: d metres along the street from the start, s metres to its right */
  at(d, s) { const { x, z, h } = this.o; return { x: x + Math.sin(h) * d + Math.cos(h) * s, z: z - Math.cos(h) * d + Math.sin(h) * s } }

  /** The street at d: its name, its width, and how far it is to the houses on both sides */
  street(d = 0) {
    const p = this.at(d, 0), m = gt.world.roads.match(p.x, p.z, 14, 'run'), wide = m?.seg.w ?? 6, wall = (side) => { for (let s = wide / 2; s < 25; s += 0.25) { const q = this.at(d, s * side); if (gt.world.solid(q.x, q.z)) return s } return 25 }
    return { name: gt.world.roads.streetName(p.x, p.z) ?? '', wide, left: wall(-1), right: wall(1) }
  }
  /** Where to walk: the s of the middle of the pavement on the 'left' or the 'right' at d. Use it once, in setup. */
  pavement(side = 'right', d = 10) { const q = this.street(d), from = q.wide / 2 + 0.3, to = Math.min(q[side] - 0.3, from + 2.6); return (side === 'left' ? -1 : 1) * Math.max(0, Math.min(q[side] - 0.55, Math.max(from, (from + to) / 2))) }

  /* ------------------------------------------------------------ actors */
  actor(name, { like = '', shirt, skin, extras = false, outfit } = {}) {
    if (!this.pool.length) throw new Error('No more than 24 actors in one shot')
    const c = gt.crowd, known = c.cast.findIndex((q) => q.who.character?.name === name && (outfit === undefined || (q.who.character.outfit ?? '') === outfit)), list = c.cast.map((q, i) => ({ i, n: `${q.who.head}/${q.who.wear}` })), fit = known >= 0 ? { i: known } : list.filter((q) => q.n === like)[0] ?? list.filter((q) => q.n.startsWith(like))[0]
    if (!fit) throw new Error(`Nobody in the cast is like "${like}". There are: ${[...new globalThis.Set(list.map((q) => q.n))].join(', ')}`)
    // Unless told otherwise, somebody looks as people of their kind do there.
    const luck = [...name].reduce((h, q) => (h * 31 + q.charCodeAt(0)) >>> 0, 7), { who, body } = c.cast[fit.i], own = (v) => new this.T.Color().setRGB(...v).getHex(), up = (who.dress.up ?? []).filter(Boolean)
    const card = who.character, tall = card?.height ? card.height / body.tall : 1
    if (card) { extras = false; if (card.top) shirt = parseInt(card.top.slice(1), 16); if (card.skin) skin = parseInt(card.skin.slice(1), 16) }
    shirt ??= up.length && !card ? up[luck % up.length] : own(body.dye[0]); skin ??= own(body.tone)
    const a = { name, card, tall, print: card ? who.dress.print?.[0] ?? 0 : 0, wears: card ? who.dress.with.length : 0, actor: true, rolled: 0, p: this.pool.pop(), cast: fit.i, shirt, skin, dressed: '', extras, x: this.o.x, z: this.o.z, heading: this.o.h, face: null, show: true, act: {} }
    a.bodyHeight = body.tall
    this.actors.set(name, a)
    return a
  }
  /** Put an actor somewhere on the street; walking, speed and heading follow from how the place changes. */
  move(a, d, s) { Object.assign(a, this.at(d, s)); a.d = d; a.s = s; a.seat = null; return a }
  /** Sit down on a thing that has seats (`kit show` tells how many), or on any height: S.sit(a, thing, { height, out }) */
  sit(a, thing, seat = 0, rise) {
    const l = this.library.get(thing.id)?.seats ?? [], q = typeof seat === 'object' ? [seat.side ?? 0, seat.out ?? 0, (-(seat.turn ?? 0) * Math.PI) / 180, seat.height ?? 0.45] : l[seat % l.length]
    if (!q) throw new Error(`${thing.id} has no seats. Say how: S.sit(actor, thing, { height: 0.45, out: 0 })`)
    a.seat = { thing, q, rise }; return a
  }
  lookAt(a, b) { a.face = Math.atan2(b.x - a.x, -(b.z - a.z)) }
  route(points) { return route(points) }
  /** One world per shot. Set up bodies before rehearsal; activation is on the first live frame. */
  physics(options) {
    if (this.simulation) {
      if (options !== undefined) throw new Error('Configure physics once, before registering bodies')
      return this.simulation
    }
    if (this.setupComplete || this.live) throw new Error('Register physics in setup()')
    const simulation = this.simulation = new Simulation(this, options)
    if (this.T) this.waiting.push(simulation.ready())
    return simulation
  }
  body(target, options) {
    const body = this.physics().body(target, options)
    // Ground-contact quads are part of the parked mesh. Once the chassis
    // rolls or lifts, the real shadow map and contact pass take over.
    if (this.T && target.rig) {
      const rig = target.rig.geometry
      const clean = swept(rig)
      if (clean !== rig) rig.setIndex(clean.index)
    }
    return body
  }
  /** Steer along the tangent, including the lateral velocity of a lane change. */
  drive(thing, path, distance, offset = 0) {
    const sample = m => path.at(m, typeof offset === 'function' ? offset(m) : offset)
    const p = sample(distance), a = sample(distance-.15), b = sample(distance+.15)
    const turn = Math.atan2(b.s-a.s, b.d-a.d) * 180/Math.PI
    return thing.to(p.d, p.s, turn)
  }
  /** Give a procedural animal a point to watch independently of its path. */
  watch(animal, point, weight = 1) {
    if (!animal.beast) throw new Error('watch needs a procedural animal')
    if (point == null || weight === 0) { delete animal.attention; return animal }
    const { x, z } = point.d === undefined ? point : this.at(point.d, point.s)
    if (![x, point.y, z, weight].every(Number.isFinite) || weight < 0 || weight > 1) throw new Error('watch needs a point with height and a weight from 0 to 1')
    animal.attention = { x, y: point.y, z, weight }
    return animal
  }
  preset(actor, time, names, options) { return playPreset(this, actor, time, names, options) }
  /** Sample independent performance curves in seconds. No playback cursor:
   * the same take can be rehearsed, cut or sampled at a different fps. */
  perform(actor, time, tracks) {
    for (const [channel, keys] of Object.entries(tracks)) {
      if (!keys.length) throw new Error(`Empty ${channel} track`)
      let i = 0
      while (i + 1 < keys.length && keys[i + 1][0] <= time) i++
      const [at, from] = keys[i], next = keys[i + 1]
      const u = next ? clamp((time - at) / (next[0] - at)) : 0
      actor.act[channel] = next ? lerp(from, next[1], channel === 'wavePhase' ? u : ease(u)) : from
    }
    return actor
  }
  /** Where somebody is at time t on a way of [seconds, d, s] points, for actors and things alike. Before the first and after the last they stand there. */
  along(who, way, t) {
    let i = 1; while (i < way.length - 1 && t > way[i][0]) i++
    const a = way[i - 1], b = way[i] ?? a, k = clamp((t - a[0]) / (b[0] - a[0] || 1)), d = lerp(a[1], b[1], k), s = lerp(a[2], b[2], k)
    return who.actor ? this.move(who, d, s) : who.to(d, s)
  }
  act_(dt) {
    const c = gt.crowd, keep = [c.me, c.mine, c.dressed, c.chosen]
    for (const a of this.actors.values()) {
      const p = a.p
      if (!a.show) { p.on = false; continue }
      const rise = a.seat ? clamp(a.seat.rise ?? (1 - (a.act.sit ?? 1))) : 0
      let seatX, seatZ
      if (a.seat) {
        const { thing: o, q } = a.seat, h = o.heading, cs = Math.cos(h) * o.scale, sn = Math.sin(h) * o.scale
        seatX = o.x + cs * q[0] - sn * q[1]; seatZ = o.z + sn * q[0] + cs * q[1]
        // The furniture sets the seat origin. Travel follows the actor's facing and proportions.
        const travel = rise ? rise * a.tall * c.cast[a.cast].rig.riseTravel : 0
        a.x = seatX + Math.sin(h - q[2]) * travel; a.z = seatZ - Math.cos(h - q[2]) * travel
      }
      const first = a.px === undefined || Math.hypot(a.x - a.px, a.z - a.pz) > 4, vx = first ? 0 : (a.x - a.px) / dt, vz = first ? 0 : (a.z - a.pz) / dt, v = Math.hypot(vx, vz)
      const want = a.seat ? a.seat.thing.heading - a.seat.q[2] : v > 0.25 ? Math.atan2(vx, -vz) : a.face ?? a.heading
      a.heading = first || a.seat ? want : wrap(a.heading + wrap(want - a.heading) * (1 - Math.exp(-dt * 8)))
      a.v = v; a.rolled += v * dt; a.px = a.x; a.pz = a.z
      c.me = p; c.mine = [a.shirt, a.skin]; c.chosen = a.cast
      // Ease the body over kerbs while each foot still follows the street.
      const g = this.level(seatX ?? a.x, seatZ ?? a.z)
      a.ground = first || !p.on || a.seat || this.floor !== undefined ? g : g + (a.ground - g) * Math.exp(-dt * 10)
      const at = { x: a.x, z: a.z, y: a.ground + (a.up ?? 0) + (a.seat?.thing.up ?? 0), heading: a.heading, speed: a.seat || v < 0.05 ? 0 : v, ride: !!a.ride, crank: a.rolled * 1.1, lean: 0, fade: 1 }
      // The same clothes in every shot: luck comes from the name. Hats, bags and glasses only when asked for.
      for (let n = 0; ; n++) {
        c.dressed = a.dressed
        if (!a.dressed) c.walkers.seed = [...a.name].reduce((h, q) => (h * 31 + q.charCodeAt(0)) | 0, 7 + n * 7919)
        c.self(dt, at)
        if (a.dressed || a.extras || c.things[p.id].length === a.wears || n > 80) break
      }
      if (!a.dressed) {
        const S = p.steps; S.half *= a.tall; S.ahead *= a.tall; S.size *= a.tall
        // The stage leaves the pattern out for whoever it dresses in a given colour; it is the fourth number of the second extra.
        if (a.print) {
          const stride = c.figures.bones.length / 4 / c.level.length
          const pattern = c.figures.patternOffset ?? stride - 8 // older stages
          c.figures.bones[(p.id * stride + pattern) * 4 + 3] = a.print
        }
      }
      p.scale = a.tall
      a.dressed = c.dressed
      if (a.seat) {
        p.steps.reset(a.x, a.z, a.heading)
        if (rise) {
          const cs = Math.cos(a.heading) * a.tall, sn = Math.sin(a.heading) * a.tall
          const targets = c.cast[a.cast].rig.seatedBalls
          for (let i = 0; i < 2; i++) {
            const [x, , z] = targets[i], f = p.steps.feet[i]
            f.x = seatX + cs * x - sn * z; f.z = seatZ + sn * x + cs * z
          }
        }
      }
      // Feet look for the ground of the street; in the studio, and on top of things, it is where the script says.
      if (this.floor !== undefined || a.up || a.seat) for (const f of p.steps.feet) f.y = f.fromY = at.y
      if (this.live && this.floor === undefined && !a.seat && !a.warned && gt.world.solid(a.x, a.z)) { a.warned = true; console.error(`look: ${a.name} stands inside a house at d ${a.d?.toFixed(1)}, s ${a.s?.toFixed(1)}; see the street with: kit scout ${this.film.place}`) }
      if (a.seat) p.act.seat = a.seat.q[3] * a.seat.thing.scale
      // Releasing an override must restore automatic eyes on the next frame.
      Object.assign(p.act, { blink: undefined, eyeX: undefined, eyeY: undefined, converge: undefined, smile: 0, brow: 0, squint: 0, wave: 0, wavePhase: 0, tilt: 0, turn: 0, offer: 0, offerLeft: 0, shrug: 0 }, a.act); p.dist = 2
      p.act.seatPlanted = rise > 0
      p.act.sit = a.seat ? 1 - rise : a.act.sit ?? 0
      const voice = speechAt(this.cues ?? [], a.name, this.speechTime ?? -1, this.fps)
      p.act.mouth = a.act.mouth ?? voice.mouth
      p.act.lipRound = a.act.lipRound ?? (p.act.mouth > 0 ? voice.lipRound : 0)
      p.glance = a.face !== null && v > 0.25 ? clamp(wrap(a.face - a.heading), -1, 1) : 0
      // The eye shader uses the difference between target and neck yaw.
      a.neck = first ? p.glance : (a.neck ?? 0) + (p.glance - (a.neck ?? 0)) * (1 - Math.exp(-dt * 9))
      p.act.look = a.act.look ?? a.neck
      if (a.act.look !== undefined) p.glance = a.act.look
    }
    ;[c.me, c.mine, c.dressed, c.chosen] = keep
  }

  /* ------------------------------------------------------------ things */
  /**
   * Anything of the library on the set: S.put('bench-slat', d, s). Also `./robot.glb` for a file next to the film. Turn is in degrees to the right of the way the street runs, or 'road':
   * facing the middle of the street, which is what things on a pavement do unless told otherwise.
   * Move it with thing.to(d, s, turn); without a turn it faces the way it goes.
   */
  put(id, d = 0, s = 0, o = {}) {
    const file = /\.gl(b|tf)$/.test(id), known = this.library.get(id) ?? this.library.get(`tree:${id}`)
    if (!file && !known) throw new Error(`There is no "${id}" in the library.${suggest([...this.library.values()], id)}`)
    if (this.film.studio && !file && !known.file && known.kind !== 'animal' && !this.propsReady) {
      this.propsReady = gt.prepareProps?.()
      if (this.propsReady) this.waiting.push(this.propsReady)
    }
    const t = file || known.file ? new Model(this, known?.id ?? id, o) : known.kind === 'animal' ? new Animal(this, known.id, o) : new Thing(this, known.id, o)
    this.things.push(t); t.to(d, s, facing(o.turn, s, this.film.studio || ['vehicle', 'animal', 'boat'].includes(known?.kind)))
    if (known?.id.startsWith('lamp-')) {
      if (known.file) this.waiting.push(t.loaded.then(() => gt.attachBulb?.(t.group)))
      else gt.attachLamp?.(known.id, t.group)
    }
    if (o.physics !== undefined && o.physics !== false) this.body(t, o.physics === true ? {} : o.physics)
    return t
  }

  /**
   * New surface for a thing: S.paint(thing, { material: 'tex:rusty_metal', size: 1.5 }), a picture of your own as `./wood.jpg`,
   * colours alone, or pictures for its sides. See the retexture skill; everything is in paint.mjs.
   */
  paint(thing, look) { this.waiting.push(thing.loaded.then(() => cover(thing, look, this.library))); return thing }

  /** One local reflection probe, optionally moving with its subject. */
  reflect(subject, strength = .8, height = .95) {
    if (!subject || strength === 0) { this.probe = null; return }
    if (!subject.group || ![height, strength].every(Number.isFinite) || strength < 0 || strength > 1) throw new Error('reflect needs a vehicle, strength 0 to 1 and height in metres')
    this.probe = { subject, strength, height }
  }
  /** A horizontal reflective receiver. A positive waterDepth adds a shallow
   * rippled surface with refracted sunlight. Create once during setup. */
  planar(d, s, y, width, depth, { turn = 0, colour = 0x34434b, reflectivity = .45, roughness = .18, waterDepth = 0 } = {}) {
    if (![d, s, y, width, depth, turn, colour, reflectivity, roughness, waterDepth].every(Number.isFinite) ||
      width <= 0 || depth <= 0 || waterDepth < 0 || reflectivity < 0 || reflectivity > 1 || roughness < 0 || roughness > 1) throw new Error('Invalid planar dimensions or reflection settings')
    if (!this.T) return { dispose() {} }
    const p = this.at(d, s)
    return gt.planar(p.x, y, p.z, width, depth, this.o.h + turn * Math.PI / 180, colour, reflectivity, roughness, waterDepth)
  }
  /** A luminous surface. Use light() separately for illumination of its surroundings. */
  emit(mesh, colour, intensity = 1) {
    if (!Number.isInteger(colour) || colour < 0 || colour > 0xffffff || !Number.isFinite(intensity) || intensity < 0) throw new Error('emit needs a hex colour and nonnegative intensity')
    if (this.T) {
      if (!mesh?.material?.emissive) throw new Error('emit needs a structure or mesh with an emissive material')
      mesh.material.emissive.setHex(colour); mesh.material.emissiveIntensity = intensity
    }
    return mesh
  }

  /* ------------------------------------------------------------- props */
  /** Group surfaces with the same finish into one draw. Centres are [d,s,y]. */
  structure(blocks, look = {}, { d = 0, s = 0, y = 0, turn = 0, bevel = .003 } = {}) {
    if (!blocks.length) throw new Error('A structure needs at least one block')
    if (![d, s, y, turn].every(Number.isFinite)) throw new Error('Invalid structure transform')
    if (!Number.isFinite(bevel) || bevel < 0) throw new Error('Structure bevel must be nonnegative')
    look = validateFinish(look)
    const mesh = this.mesh(blocks.map(([width, height, depth, along, side, up, colour = 0xffffff]) => {
      if (![width, height, depth].every(n => Number.isFinite(n) && n > 0) || ![along, side, up].every(Number.isFinite)) throw new Error('Use [width,height,depth,d,s,y,colour] in metres')
      return [width, height, depth, side, up, -along, colour]
    }), 0, bevel)
    const p = this.at(d, s)
    mesh.position.set(p.x, y, p.z)
    mesh.rotation.y = -this.o.h - turn * Math.PI / 180
    if (this.T && look.material?.startsWith('tex:') && globalThis.gt?.surfaceInputs) {
      mesh.updateMatrixWorld(true)
      prepareSurfaces(mesh, { kind:'structure', id:look.material }, 1, gt.surfaceInputs)
    }
    const fields = Object.keys(look)
    if (fields.length && fields.every(key => ['finish','metal','rough'].includes(key))) {
      // These batches already have their own material. A constant finish needs
      // no projection shader, asynchronous clone or additional texture units.
      if (this.T) {
        mesh.material.roughness = look.rough ?? mesh.material.roughness
        mesh.material.metalness = look.metal ?? mesh.material.metalness
      }
    } else if (fields.length) this.paint({ group: mesh, loaded: Promise.resolve(), id: 'structure' }, look)
    return mesh
  }
  /** A practical light, with inverse-square falloff and power in lumens. */
  light(d, s, y, { colour = 0xffe6c6, lumens = 600, range = 6 } = {}) {
    if (![d, s, y, range, lumens].every(Number.isFinite) || range <= 0 || lumens < 0) throw new Error('Invalid light position, range or power')
    if (!this.T) return this.mesh([]) // dry run in kit check
    const mount = new this.T.Group(), p = this.at(d, s)
    mount.position.set(p.x, y, p.z); gt.scene.add(mount)
    this.waiting.push(import('/three/build/three.module.js').then(({ PointLight }) => {
      const source = new PointLight(colour, 1, range, 2)
      source.power = lumens; mount.add(source)
    }))
    return mount
  }
  /** One-sided softbox in metres. Aim is a point in the same d,s,y space. */
  softbox(d, s, y, { width = 1.2, height = .9, colour = 0xfff1de, lumens = 48, aim = [0, 0, 1.4] } = {}) {
    if (!Array.isArray(aim) || aim.length !== 3 || ![d, s, y, width, height, lumens, ...aim].every(Number.isFinite)
      || width <= 0 || height <= 0 || lumens < 0 || !Number.isInteger(colour) || colour < 0 || colour > 0xffffff
      || !Math.hypot(d - aim[0], s - aim[1], y - aim[2])) throw new Error('Invalid softbox dimensions, power, colour or aim')
    if (!this.T) return this.mesh([])
    const source = gt.areaLight(colour, lumens, width, height), p = this.at(d, s), target = this.at(aim[0], aim[1])
    source.position.set(p.x, y, p.z); source.lookAt(target.x, aim[2], target.z)
    gt.scene.add(source)
    return source
  }
  /** Boxes glued together: [w, h, d, x, y, z, colour][], metres */
  mesh(boxes, glow = 0, bevel = .001) {
    const pos = [], nor = [], col = [], idx = [], tint = new this.T.Color()
    for (const [w, h, d, x, y, z, c] of boxes) {
      // Round the edge inside the measured extent. Thin panels and seams keep
      // their flat centre; normals across the bevel carry a moving highlight.
      const g = gt.chamfer(w, h, d, Math.min(bevel, .18 * Math.min(w, h, d))), base = pos.length / 3
      const { position: p, normal } = g.attributes
      tint.setHex(c)
      for (let i = 0; i < p.count; i++) {
        pos.push(x + p.getX(i), y + p.getY(i), z + p.getZ(i)); col.push(tint.r, tint.g, tint.b)
      }
      nor.push(...normal.array)
      for (const i of g.index.array) idx.push(base + i)
    }
    const mesh = this.build(pos, nor, col, idx, glow)
    mesh.userData.physicsBoxes = boxes.map(([w,h,d,x,y,z,colour]) => ({ type: 'box', size: [w,h,d], center: [x,y,z], colour }))
    return mesh
  }
  build(pos, nor, col, idx, glow, more = {}, wide = 3) {
    const { Geo, Attr, Mesh, Std } = this.T, g = new Geo()
    g.setAttribute('position', new Attr(new Float32Array(pos), 3)); g.setAttribute('normal', new Attr(new Float32Array(nor), 3)); g.setAttribute('color', new Attr(new Float32Array(col), wide)); g.setIndex(new Attr(new Uint32Array(idx), 1))
    const m = new Mesh(g, new Std({ vertexColors: true, roughness: 0.6, side: 2, ...more })); if (glow) { m.material.emissive.setRGB(1, 1, 1); m.material.emissiveIntensity = 0 }
    m.renderOrder = 21; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; gt.scene.add(m)
    return m
  }
  /** Something an actor holds in the right hand in front of the chest */
  hold(a, mesh, { up = 1.2, out = 0.36, side = 0.02, tilt = -0.75, turn = 0 } = {}) {
    if (mesh.group) { mesh.held = true; if (mesh.group.parent !== gt.scene) gt.scene.add(mesh.group) }
    this.props.push({ a, mesh: mesh.group ?? mesh, up, out, side, tilt, turn: (turn * Math.PI) / 180 })
    a.act.phone = 1; a.act.holdingProp = true
    return mesh
  }
  clipboard(a, colour = 0x7a4a26) { return this.hold(a, this.mesh([[0.24, 0.33, 0.008, 0, 0, 0, colour], [0.205, 0.28, 0.004, 0, -0.012, 0.007, 0xf4f1e6], [0.08, 0.025, 0.018, 0, 0.15, 0.01, 0xb9bdc0], ...[0, 1, 2, 3, 4, 5].map((i) => [0.15 - (i % 3) * 0.03, 0.006, 0.002, -0.01, 0.08 - i * 0.032, 0.0105, 0x55585c])])) }
  /** A coloured zone on the ground. Returns a function that sets its size and strength. */
  zone(colour, d, s) {
    const pos = [], nor = [], col = [], idx = [], n = 72, rgb = [colour >> 16, (colour >> 8) & 255, colour & 255].map((v) => (v / 255) ** 2.2)
    for (let i = 0; i <= n; i++) for (const r of [0, 0.9, 0.9, 1]) { const a = (i / n) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); nor.push(0, 1, 0); col.push(...rgb) }
    for (let i = 0; i < n; i++) for (const k of [0, 2]) { const p = i * 4 + k; idx.push(p, p + 1, p + 5, p, p + 5, p + 4) }
    const m = this.build(pos, nor, col, idx, 0, { transparent: true, depthWrite: false }), q = this.at(d, s)
    m.castShadow = false; m.renderOrder = 19; m.material.emissive.setRGB(...rgb); m.material.emissiveIntensity = 0.7
    const height = this.film.studio ? .0005 : .05
    m.position.set(q.x, height, q.z)
    return (radius, alpha = 0.5, dd = d, ss = s) => { const w = this.at(dd, ss); m.position.set(w.x, height, w.z); m.scale.set(radius || 1e-3, 1, radius || 1e-3); m.material.opacity = alpha; m.visible = radius > 0.01 }
  }

  /* ------------------------------------------------------------ camera */
  /** From and to are { d, s, y } on the street or actors; `fov` is vertical, in degrees. */
  shoot(from, to, fov = 40, roll = 0) {
    const f = from.group || from.actor ? { x: from.x, y: from.y ?? 1.5, z: from.z } : from.d !== undefined && from.y !== undefined ? { ...this.at(from.d, from.s), y: from.y } : from, t = to.group ? { x: to.x, z: to.z, y: to.middle } : to.p ? { x: to.x, z: to.z, y: to.seat ? 1.1 : 1.45 } : to.d !== undefined ? { ...this.at(to.d, to.s), y: to.y ?? 1.4 } : to
    Object.assign(this.cam, { x: f.x, y: f.y, z: f.z, tx: t.x, ty: t.y, tz: t.z, fov: this.tall ? (Math.atan(Math.tan((fov * Math.PI) / 360) * 1.6) * 360) / Math.PI : fov, roll })
  }
  /** After shoot/orbit, focus on a point or pull between two points in
   * dioptres. Only active endpoints must be in front of the camera. */
  focusAt(from, to = from, pull = 0) {
    const { x, y, z, tx, ty, tz } = this.cam, dx = tx-x, dy = ty-y, dz = tz-z
    const length = Math.hypot(dx, dy, dz)
    if (!(length > 0 && Number.isFinite(length))) throw new Error('Aim the camera before setting focus')
    if (!(Number.isFinite(pull) && pull >= 0 && pull <= 1)) throw new Error('Focus pull must be between 0 and 1')
    const depth = point => {
      const p = point?.d !== undefined ? this.at(point.d, point.s) : point
      const value = ((p?.x - x) * dx + (point?.y - y) * dy + (p?.z - z) * dz) / length
      if (!(value > 0 && Number.isFinite(value))) throw new Error('Focus needs a point in front of the camera with a height in metres')
      return value
    }
    this.focus = pull === 0 ? depth(from) : pull === 1 ? depth(to) : 1 / ((1-pull)/depth(from) + pull/depth(to))
    return this.focus
  }
  /** The camera `far` metres from an actor or a thing: angle 0 looks it in the face, 90 comes from its right, 180 from behind. */
  orbit(to, angle, far, y = 1.5, fov = 38, side = 0) {
    const h = (to.heading ?? this.o.h) + (angle * Math.PI) / 180, cs = Math.cos(h) * side, sn = Math.sin(h) * side, aim = to.group ? to.middle : to.seat ? 1.1 : to.y ?? 1.45
    const m = to.x === undefined ? { ...to, ...this.at(to.d, to.s) } : to
    this.shoot({ x: m.x + Math.sin(h) * far, y, z: m.z - Math.cos(h) * far }, { x: m.x + cs, y: aim, z: m.z + sn }, fov)
  }
  aim(cam) {
    const c = this.cam, dx = c.tx - c.x, dy = c.ty - c.y, dz = c.tz - c.z, yaw = Math.atan2(dx, -dz), p = cam.parent
    // The camera hangs from the player, who stands below it and faces north.
    const h = -p.rotation.y, wx = c.x - p.position.x, wz = c.z - p.position.z, ch = Math.cos(h), sh = Math.sin(h)
    cam.position.set(wx * ch + wz * sh, c.y - p.position.y, -wx * sh + wz * ch)
    cam.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)), h - yaw, c.roll, 'YXZ')
    if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix() }
    gt.orbit.yaw = yaw; gt.orbit.dist = 0
  }

  /* ------------------------------------------------------------- words */
  add(cls, html = '') { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; this.layer.append(e); return e }
  /** Words that stick to an actor or a point: kind 'bubble' or 'label'. `show` 0..1 brings them in; `aside` moves them sideways, in hundredths of the width. */
  tag(kind, on, text, up = 2.05, aside = 0) { const e = this.add(kind, `<span>${text}</span>`); e.style.opacity = 0; const t = { e, on, up, aside, show: 0 }; if (aside) e.classList.add('aside'); this.tags.push(t); return t }
  project() {
    const m = gt.camera, e = m.matrixWorldInverse.elements, p = m.projectionMatrix.elements, W = innerWidth, H = innerHeight
    for (const t of this.tags) {
      const x = t.on.x, z = t.on.z, y = t.up, cx = e[0] * x + e[4] * y + e[8] * z + e[12], cy = e[1] * x + e[5] * y + e[9] * z + e[13], cz = e[2] * x + e[6] * y + e[10] * z + e[14]
      const k = ease(t.show), sx = ((cx * p[0]) / -cz * 0.5 + 0.5 + t.aside / 100) * W, sy = (0.5 - (cy * p[5]) / -cz * 0.5) * H
      t.e.style.opacity = cz < -0.3 ? k : 0
      t.e.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%) scale(${(0.7 + 0.3 * k + 0.12 * Math.sin(Math.min(1, k) * Math.PI)).toFixed(3)})`
    }
  }
  say(text) { if (this.film.captions === false) return; if (this.said !== text) { this.said = text; this.sub.textContent = text; this.sub.style.opacity = text ? 1 : 0 } }

  /** Clear the opening sightline unless film.clearCrowd is false. */
  clear(room = 3.2) { clearOpening(this, gt.crowd.walkers, room) }

  /** Before filming: walk through the shot and take away trunks, poles and signs that would stand between camera and actors. */
  strike(shot) {
    const lines = [], rooms = []
    for (let t = 0; t <= this.long; t += 0.25) {
      shot.frame(this, t, t / this.long)
      const c = this.cam
      if (c.y > 6) continue
      for (const a of this.actors.values()) if (a.show) lines.push([c.x, c.z, a.x, a.z])
      if (Math.hypot(c.tx - c.x, c.tz - c.z) < 25) lines.push([c.x, c.z, c.tx, c.tz])
      // What stood there before makes room for what the script puts there.
      for (const q of this.things) if (q.show && !q.held) rooms.push([q.x, q.z, q.girth])
    }
    let n = 0
    for (const list of gt.world.copies.kinds.values()) for (const k of list) {
      const tree = k.id.startsWith('tree:'), [r, top] = k.size
      if (!tree && (top < 0.9 || r > 6)) continue
      const girth = tree ? 0.5 : Math.min(r, 1.4)
      for (const b of k.batches) for (let i = 0; i < b.x.length / 2; i++) {
        const x = b.x[i * 2], z = b.x[i * 2 + 1]
        if (rooms.some(([rx, rz, g]) => Math.hypot(rx - x, rz - z) < g + girth * 0.7)) { b.off ??= new Uint8Array(b.x.length / 2); if (!b.off[i]) { b.off[i] = 1; n++ } continue }
        for (const [ax, az, bx, bz] of lines) {
          const dx = bx - ax, dz = bz - az, u = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(ax + dx * u - x, az + dz * u - z)
          if (d > girth + 0.55 + 0.6 * (1 - u)) continue
          b.off ??= new Uint8Array(b.x.length / 2); if (!b.off[i]) { b.off[i] = 1; n++ }
          break
        }
      }
    }
    gt.world.copies.stale = true
    return n
  }

  /** One frame: the script has set everything for time t; let the world take a step and draw it. */
  step(draw = true, filmTime) {
    const r = gt.roamer, dt = 1 / this.fps
    r.x = this.cam.x; r.z = this.cam.z; r.heading = 0; r.speed = 0
    for (const q of this.things) if (!this.simulation?.controls(q)) q.step(dt, filmTime)
    this.follow?.(dt)
    this.act_(dt)
    this.clear()
    if (this.live && this.simulation) this.simulation.advance(this.speechTime ?? 0)
    for (const q of this.props) {
      const { a, mesh } = q, sn = Math.sin(a.heading), cs = Math.cos(a.heading); mesh.visible = a.show
      mesh.position.set(a.x + cs * q.side + sn * q.out, a.p.y + q.up - (a.seat ? 0.42 : 0), a.z + sn * q.side - cs * q.out)
      mesh.rotation.set(q.tilt, -a.heading - (q.turn ?? 0), 0, 'YXZ')
    }
    const c = this.cam
    gt.lens?.(this.focus ?? Math.hypot(c.tx - c.x, c.ty - c.y, c.tz - c.z), this.aperture ?? this.film.aperture ?? 0)
    gt.weather?.(this.wetness, this.wind)
    const hour = solarHour(this.hour)
    if (hour !== this.lastHour) gt.setHour(this.lastHour = hour)
    const effects = effectsFor(this.film.effects, this.shot?.effects, this.effects)
    gt.waves?.(effects)
    if (draw) {
      if (this.film.studio) gt.lighting(this.shot?.lighting ?? this.film.lighting ?? 'studio')
      gt.effects?.(effects)
      const { subject, height, strength } = this.probe ?? {}
      if (subject?.show) gt.reflect(subject.x, subject.y + height, subject.z, strength, subject.group)
      else if (this.probe !== undefined) gt.reflect(0, 0, 0, 0)
    }
    gt.step(dt, draw, filmTime)
    if (draw && this.live && this.floor === undefined && !this.film.studio && !this.within && c.y < 9 &&
        (gt.world.cameraBlocked?.(c.x, c.y, c.z) ?? gt.world.solid(c.x, c.z))) {
      this.within = true
      console.error(`look: check camera clearance at (${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}). It is over an obstruction, below water or outside the loaded set.`)
    }
    if (draw) this.project()
  }
}

/** A moving object must leave the road markings and loose grit behind.
 * Exclude these from framing, shadow and physics geometry as well as colour. */
const clean = new WeakMap()
function swept(g) {
  if (clean.has(g)) return clean.get(g)
  const i = g.index, { extra, surf } = g.attributes
  if (!i || !surf) return g
  const keep = []
  for (let q = 0; q < i.count; q += 3) {
    const a = i.getX(q)
    if (extra ? extra.getW(a) !== .75 : surf.getX(a) !== -8) keep.push(a, i.getX(q + 1), i.getX(q + 2))
  }
  const o = keep.length === i.count || !keep.length ? g : g.clone(); if (o !== g) o.setIndex(keep)
  clean.set(g, o); return o
}
/** Something of the stage's own library */
export class Thing {
  constructor(set, id, { scale = 1, up = 0, tint, colour, driver, passengers, cabinSeed, idleSeed, shape = 0, pick, tall = set.library.get(id)?.tall, soft = set.library.get(id)?.soft } = {}) {
    Object.assign(this, { set, id, scale, up, show: true, heading: set.o.h, x: set.o.x, z: set.o.z, v: 0, ground: 0 })
    // Inserting an unrelated prop in another shot must not change the cast
    // or the first bench's weathering. Vary subsequent copies of this model.
    this.copyNumber = 1 + set.things.filter(q => q.id === id).length
    tint ??= (.35 + (this.copyNumber - 1) * .61803398875) % 1
    this.group = new set.T.Group(); gt.scene.add(this.group)
    const size = set.library.get(id)?.size ?? [1, 1, 1]; this.size = size.map((v) => v * scale)
    this.loaded = Promise.resolve(); this.make({ tint, colour, shape, pick, tall, soft, driver, passengers, cabinSeed, idleSeed })
  }
  get middle() { return this.y + this.size[1] / 2 }
  get y() { return this.ground + this.up }
  get girth() { return Math.min(3, Math.max(this.size[0], this.size[2]) / 2) }
  make({ tint, colour, shape, driver, passengers, cabinSeed }) {
    const { Inst, InstAttr, Color } = this.set.T, cat = gt.world.copies.catalog, c = new Color(1, 1, 1)
    // Keep occupancy independent of paint and the browser's random state.
    const seed = cabinSeed ?? (this.copyNumber * .61803398875 % 1)
    for (const m of cat.models(this.id, shape % (cat.shapes(this.id) || 1), true)) {
      const raw = m.lods[0].geo
      // Keep chassis and tyre occlusion on a level set. A lifted prop or a
      // paint-reference view must not carry a floating shadow with it.
      const contact = raw.userData?.hubs && !this.up && !this.set.film.paintView
      // Only vehicles have artificial ground-shadow triangles. Filtering
      // other assets by height removed feet, plant roots and thin litter.
      const kind = this.set.library.get(this.id)?.kind
      const geo = kind === 'street' || (this.set.film.studio && !contact && kind === 'vehicle') ? swept(raw) : raw
      const rig = gt.traffic.rig?.(geo, seed, driver, passengers)
      if (rig) this.rig = rig
      let material = rig?.material ?? m.material
      if (kind === 'street') {
        // The film order is deterministic even when glTFs and map tiles load
        // asynchronously. Share one shader program with distinct uniforms.
        const source = material
        material = source.clone()
        material.onBeforeCompile = source.onBeforeCompile
        material.customProgramCacheKey = source.customProgramCacheKey
        material.userData.streetSeed = this.copyNumber
      }
      const q = new Inst(rig?.geometry ?? geo, material, 1); q.instanceMatrix.array.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
      if (colour !== undefined) c.set(colour); else m.paint?.(tint, c)
      q.instanceColor = new InstAttr(new Float32Array([c.r, c.g, c.b]), 3)
      if (rig || m.depth) q.customDepthMaterial = rig?.depth ?? m.depth
      q.castShadow = m.shadow > 0; q.receiveShadow = true; q.frustumCulled = kind === 'street'; q.renderOrder = 20; this.group.add(q)
    }
    if (!this.group.children.length) throw new Error(`${this.id} could not be built`)
  }
  /** Where it is now; `turn` in degrees, left out it faces the way it goes */
  to(d, s, turn) { Object.assign(this, this.set.at(d, s)); this.d = d; this.s = s; this.turn = turn === 'road' ? facing(turn, s) : turn; return this }
  step(dt) {
    const first = this.px === undefined || Math.hypot(this.x - this.px, this.z - this.pz) > 12, vx = first ? 0 : (this.x - this.px) / dt, vz = first ? 0 : (this.z - this.pz) / dt
    const previous = this.heading
    this.v = Math.hypot(vx, vz); this.px = this.x; this.pz = this.z
    if (this.turn !== undefined) this.heading = this.set.o.h + (this.turn * Math.PI) / 180
    else if (this.v > 0.2) { const want = Math.atan2(vx, -vz); this.heading += this.rolling ? wrap(want - this.heading) * (1 - Math.exp(-dt * 6)) : wrap(want - this.heading); this.rolling = true }
    // A scheduled handoff can fall between two frame times. Let physics
    // advance the cabin once, using the final pose for the whole interval.
    if (this.rig && !(this.set.live && this.set.simulation?.started && this.set.simulation.targets.has(this))) {
      // A deliberate reverse with fixed heading rolls the wheels backwards.
      const forward = vx * Math.sin(this.heading) - vz * Math.cos(this.heading)
      this.rig.step(forward * dt / Math.max(0.0001, this.scale), first ? 0 : wrap(this.heading - previous), dt)
    }
    // Over a kerb, not through it.
    const g = this.set.level(this.x, this.z); this.ground = first ? g : g + (this.ground - g) * Math.exp(-dt * 10)
    this.pose()
  }
  pose() { const g = this.group; g.visible = this.show; if (this.held) return; g.position.set(this.x, this.y, this.z); g.rotation.set(0, -this.heading, 0); g.scale.setScalar(this.scale) }
}
/** Every file is read once; each thing gets a copy with a skeleton of its own. */
const files = new Map()
async function model(url, id) {
  const [THREE, { GLTFLoader }, { clone }] = await Promise.all([import('/three/build/three.module.js'), import('/three/examples/jsm/loaders/GLTFLoader.js'), import('/three/examples/jsm/utils/SkeletonUtils.js')])
  if (!files.has(url)) files.set(url, (async () => {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`${id}: ${(await r.text()) || 'no such file next to the film'}`)
    // Pass the bytes we just fetched to the loader. Resolve .gltf sidecars
    // relative to the model, including user-supplied files next to the film.
    return new GLTFLoader().parseAsync(await r.arrayBuffer(), new URL('.', r.url).href)
  })())
  const f = await files.get(url), scene = clone(f.scene); scene.traverse((o) => { if (o.isMesh) o.geometry = o.geometry.clone() })
  return { THREE, scene, animations: f.animations }
}
/** One normal for every corner that several facets share, also where they have different colours */
function round(scene, THREE) {
  const sums = new Map(), list = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = (v) => `${Math.round(v.x * 1e4)},${Math.round(v.y * 1e4)},${Math.round(v.z * 1e4)}`
  scene.traverse((o) => { if (o.isMesh) list.push(o) })
  for (const o of list) {
    const p = o.geometry.attributes.position, i = o.geometry.index, n = i ? i.count : p.count
    for (let q = 0; q < n; q += 3) {
      const t = [0, 1, 2].map((k) => (i ? i.getX(q + k) : q + k)); a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]); c.fromBufferAttribute(p, t[2])
      const ks = [key(a), key(b), key(c)], f = b.clone().sub(a).cross(c.clone().sub(a))
      for (const k of ks) (sums.get(k) ?? sums.set(k, new THREE.Vector3()).get(k)).add(f)
    }
  }
  for (const o of list) { const p = o.geometry.attributes.position, n = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.copy(sums.get(key(a)) ?? a).normalize().toArray(n, i * 3) } o.geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3)); for (const m of [o.material].flat()) m.flatShading = false }
}
/** A model from a file */
class Model extends Thing {
  /**
   * `tall` is its height in metres, for models in units of their own; `soft` rounds the facets of low-poly ones;
   * `pick` takes one out of a file that holds a set, counted from 0.
   */
  make({ tall, soft, pick, idleSeed }) {
    const known = this.set.library.get(this.id), url = known ? `/models/${known.file}` : `/film/${this.id.replace(/^\.\//, '')}`
    // Choose before the first await: loading order must never change a performance.
    const surfaceSeed = this.copyNumber
    if (known?.kind === 'animal') idleSeed ??= ((this.copyNumber - 1) * .61803398875) % 1
    this.set.waiting.push(this.loaded = (async () => {
      const { THREE, scene, animations } = await model(url, this.id)
      if (known?.id === 'bench-modular' && pick === undefined) assembleBench(scene)
      if (pick !== undefined) { const all = scene.children.length === 1 && scene.children[0].children.length > 1 && !scene.children[0].isMesh ? scene.children[0] : scene, one = all.children[pick]; if (!one) throw new Error(`${this.id} holds ${all.children.length} things: pick 0 to ${all.children.length - 1}`); for (const c of [...all.children]) if (c !== one) c.removeFromParent() }
      scene.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(scene), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3())
      const k = tall ? tall / size.y : 1
      if (known && gt.surfaceInputs) prepareSurfaces(scene, known, k * this.scale, gt.surfaceInputs, surfaceSeed)
      if (soft) round(scene, THREE)
      if (soft && known?.kind === 'animal' && animations.length) {
        const { bindAnimal } = await import('./animal-bind.mjs')
        const { refineHerd } = await import('./animal-contour.mjs')
        const { preserveWinding } = await import('./animal-winding.mjs')
        this.afterPose = bindAnimal(THREE, scene, known.id)
        refineHerd(THREE, scene, known)
        preserveWinding(THREE, scene)
      }
      // On its feet, in the middle, front the way everything here faces.
      const turn = new THREE.Group(); if (!known?.origin) scene.position.sub(new THREE.Vector3(c.x, box.min.y, c.z)); turn.add(scene); turn.rotation.y = Math.PI; turn.scale.setScalar(k)
      scene.traverse(o => {
        if (!o.isMesh) return
        o.receiveShadow = true
        o.castShadow = !o.material.userData?.kitThinGlass
        o.frustumCulled = !animations.length && known?.kind !== 'animal' && !o.isSkinnedMesh
        o.renderOrder = 21
      })
      this.group.add(turn); this.size = [size.x, size.y, size.z].map((v) => v * k * this.scale)
      if (animations.length) { this.mixer = new THREE.AnimationMixer(scene); this.clips = animations }
      // Low-poly coats get the grain of fur, their colours stay.
      if (known?.kind === 'animal') {
        if (animations.length) this.prepareGaits(k)
        const long = ['fox','wolf','dog-husky'].includes(this.id)
        // A stag's antlers and coat can share the same named material.
        // Consult the mesh too. Split the fleece from the short-haired face.
        const coats = new globalThis.Set()
        const family = (mat, mesh) => surfaceOf(known, mat.name, mesh.name)
        scene.traverse(m => { if (m.isMesh) for (const mat of [m.material].flat()) coats.add(family(mat, m)) })
        for (const type of coats) if (type === 'fleece' || type === 'hair') {
          const fleece = type === 'fleece'
          await cover(this, { material: fleece ? 'tex:fur' : 'tex:short-coat', blend: 'multiply',
            size: fleece ? .45 : long ? .38 : .24, rough: fleece ? .85 : .7, amount: fleece ? .75 : long ? .83 : .57,
            bump: fleece ? .55 : .32 }, this.set.library, (mat, mesh) => family(mat,mesh) === type)
        }
        if (!animations.length) this.quadruped = (await import('./animal-rig.mjs')).animalRig(THREE, scene, this.id, k, idleSeed)
      }
    })())
  }
  // The library's in-place clips retain the IK targets. Estimate ground speed
  // from their backward travel near contact, excluding the slow reversals.
  prepareGaits(k) {
    const clips = ['Idle', 'Walk', 'Gallop'].map(name => this.clips.find(c => c.name === name))
    if (!clips.every(Boolean)) return
    this.gaits = clips.map((clip, i) => {
      const speeds = []
      for (const track of clip.tracks) {
        if (!/^IK(Front|Back)Leg[LR]\.position$/.test(track.name)) continue
        const { times, values } = track, heights = values.filter((_, j) => j % 3 === 1)
        const low = Math.min(...heights), contact = low + (Math.max(...heights) - low) * 0.2
        for (let j = 1; j < times.length; j++) {
          const speed = (values[j * 3 - 1] - values[j * 3 + 2]) / (times[j] - times[j - 1])
          if (speed > 0 && Number.isFinite(speed) && Math.max(heights[j], heights[j - 1]) <= contact) speeds.push(speed)
        }
      }
      speeds.sort((a, b) => a - b)
      const pace = k * (speeds[Math.floor(speeds.length * 0.65)] || (i === 1 ? 2 : 5))
      return { clip, pace, action: this.mixer.clipAction(clip), weight: 0 }
    })
  }
  animalStep(dt, direction = 1) {
    const speed = this.v / Math.max(0.001, Math.abs(this.scale)), [idle, walk, gallop] = this.gaits
    const fast = speed > walk.pace * (this.now === gallop.clip ? 1.65 : 1.95)
    const target = speed < (this.now === idle.clip ? 0.04 : 0.015) ? idle : fast ? gallop : walk
    const blend = this.now ? 1 - Math.exp(-14 * dt) : 1
    for (const gait of this.gaits) {
      gait.weight += (Number(gait === target) - gait.weight) * blend
      const a = gait.action
      if (gait !== target && gait.weight < 0.0001) { gait.weight = 0; a.stop(); continue }
      if (!a.isRunning()) a.play()
      a.setEffectiveWeight(gait.weight).setEffectiveTimeScale(gait === idle ? 1 : direction * Math.min(3, speed / gait.pace))
    }
    this.now = target.clip
  }
  /** Play another of the animations in the file */
  play(name) { const c = this.clips?.find((q) => q.name === name); if (!c) throw new Error(`${this.id} moves in these ways: ${this.clips?.map((q) => q.name).join(', ') || 'none'}`); this.mixer.stopAllAction(); this.now = c; this.told = true; this.mixer.clipAction(c).setEffectiveWeight(1).setEffectiveTimeScale(1).play(); return this }
  /** Walks when it moves and stands when it does not, if the file has such movements and the script does not say otherwise. */
  step(dt, filmTime) {
    const x = this.px, z = this.pz
    super.step(dt)
    if (this.quadruped && dt > 0) {
      const dx = this.v ? this.x - x : 0, dz = this.v ? this.z - z : 0
      if (this.turn === undefined && this.v > 0 && this.v <= .2) {
        this.heading += wrap(Math.atan2(dx, -dz) - this.heading) * (this.rolling ? 1 - Math.exp(-dt * 6) : 1)
        this.rolling = true
        this.pose()
      }
      const distance = dx * Math.sin(this.heading) - dz * Math.cos(this.heading)
      this.quadruped.step(distance / Math.max(.001, Math.abs(this.scale)), dt, filmTime)
    }
    if (!this.mixer) return
    if (!this.told && this.gaits) {
      const backwards = this.turn !== undefined && (this.x-x)*Math.sin(this.heading) - (this.z-z)*Math.cos(this.heading) < 0
      this.animalStep(dt, backwards ? -1 : 1)
      this.mixer.update(dt); this.afterPose?.(); return
    }
    if (!this.told) { const say = (...w) => w.map((q) => this.clips.find((c) => new RegExp(`(^|[|_ ])${q}$`, 'i').test(c.name))).find(Boolean), want = this.v > 2.6 ? say('gallop', 'run', 'walk') : this.v > 0.1 ? say('walk', 'run') : say('idle'); if (want && want !== this.now) { const a = this.mixer.clipAction(want).reset().play(); if (this.now) this.mixer.clipAction(this.now).crossFadeTo(a, 0.25); this.now = want } }
    this.mixer.update(dt)
    this.afterPose?.()
  }
}
const DOES = { stand: 0, walk: 1, sit: 2, lie: 3, fly: 5 }
// Measure after stepping the path: heading and ground are now current. Keep
// targets behind the shoulder within reach, without steering the whole body.
export function aimAnimal(animal, act) {
  const { x, y, z, weight } = animal.attention
  const dx = x - animal.x, dz = z - animal.z, distance = Math.hypot(dx, dz)
  const height = animal.size[1], eye = act.y + height * (.72 + .08 * act.sit)
  const yaw = distance < .001 ? 0 : wrap(Math.atan2(dx, -dz) - animal.heading)
  const pitch = Math.atan2(eye - y, Math.max(height * .42, distance - .24 * animal.size[2]))
  const down = clamp(pitch, -.64, .81)
  act.side = lerp(act.side, clamp(yaw, -.85, .85), weight)
  act.neck = lerp(act.neck, .4 * down, weight)
  act.head = lerp(act.head, .6 * down, weight)
}
/** An animal that does what it is told: thing.do = 'sit' | 'lie' | 'fly' | 'stand'; it walks by itself when it moves. */
class Animal extends Thing {
  step(dt) {
    const previous = this.heading
    super.step(dt)
    // Slow walkers fall below Thing's vehicle steering threshold. A scripted
    // flight also needs a turn cue, since its destination follows its heading.
    if (this.turn === undefined && this.v > 0.005 && this.v <= 0.2 && this.lastX !== undefined) {
      const angle = Math.atan2(this.x - this.lastX, this.lastZ - this.z)
      this.heading += wrap(angle - previous) * (this.rolling ? 1 - Math.exp(-dt * 6) : 1)
      this.rolling = true
    }
    this.lastX = this.x; this.lastZ = this.z
    if (this.do === 'fly' && dt > 0 && this.v > 0) {
      const bank = -Math.atan(this.v * wrap(this.heading - previous) / (dt * 9.81))
      this.beast.act.bank += (Math.max(-0.65, Math.min(0.65, bank)) - this.beast.act.bank) * (1 - Math.exp(-dt * 8))
    }
  }
  make({ shape }) {
    const b = gt.fauna.all.find((q) => !q.film); if (!b) throw new Error('No more than 30 animals in one shot')
    this.beast = b; this.do = 'stand'; this.eats = false
    Object.assign(b, { film: this, on: true, id: this.id, coat: shape, seed: gt.fauna.all.indexOf(b) * 3.7, speed: 0, scare: -1, age: 9, wait: 1e9, look: 0, lookFor: 0, far: false, sky: false, leaving: false, g: 0 })
  }
  does() { const n = DOES[this.do]; if (n === undefined) throw new Error(`An animal can ${Object.keys(DOES).join(', ')}, not ${this.do}`); return n === 0 && this.v > 0.05 ? 1 : n }
  pose() { this.beast.on = this.show }
}
const CSS = `
#film { position: fixed; inset: 0; z-index: 99; pointer-events: none; font-family: 'Avenir Next', 'Segoe UI', system-ui, sans-serif; color: #fff; }
#film > * { position: absolute; }
#credit { display: none !important }
#film .osm { right: 1.4vw; bottom: 1vh; font-size: calc(var(--u) * 1.05); opacity: .75; text-shadow: 0 1px 3px #000; }
#film .sub { left: 50%; bottom: 6.2vh; transform: translateX(-50%); max-width: min(90vw, calc(var(--u) * 74)); width: max-content; text-align: center; white-space: pre-line; text-wrap: balance; overflow-wrap: anywhere; font-weight: 700; font-size: calc(var(--u) * 2.35); line-height: 1.25; padding: .35em .8em; border-radius: .45em; background: rgb(12 14 18 / .72); }
#film .bubble span { display: block; background: #fff; color: #15181c; font-weight: 700; font-size: calc(var(--u) * 2.1); line-height: 1.15; padding: .55em .85em; border-radius: .9em; max-width: calc(var(--u) * 27); width: max-content; box-shadow: 0 calc(var(--u) * .5) calc(var(--u) * 1.6) rgb(0 0 0 / .35); }
#film .bubble::after { content: ''; position: absolute; left: 50%; bottom: calc(var(--u) * -.9); margin-left: calc(var(--u) * -.8); border: calc(var(--u) * .9) solid transparent; border-top-color: #fff; border-bottom: 0; }
#film .bubble, #film .label { left: 0; top: 0; transform-origin: 50% 100%; padding-bottom: calc(var(--u) * .9); white-space: normal; }
#film .label span { display: block; background: #ffd23f; color: #16181b; font-weight: 800; text-transform: uppercase; letter-spacing: .04em; font-size: calc(var(--u) * 1.75); padding: .3em .6em; border-radius: .25em; white-space: nowrap; }
#film .label::after { content: ''; position: absolute; left: 50%; bottom: 0; width: calc(var(--u) * .25); height: calc(var(--u) * .9); background: #ffd23f; }
#film .label.aside::after { display: none } #film .title { left: 6vw; top: 12vh; font-weight: 800; font-size: calc(var(--u) * 6.4); line-height: .98; letter-spacing: -.02em; text-shadow: 0 calc(var(--u) * .3) calc(var(--u) * 1.6) rgb(0 0 0 / .5); }
#film .title small { display: block; font-size: calc(var(--u) * 2.3); letter-spacing: 0; font-weight: 700; color: #ffd23f; margin-bottom: .5em; }
#film .clock { right: 5vw; top: 8vh; text-align: center; font-weight: 800; font-size: calc(var(--u) * 6); font-variant-numeric: tabular-nums; background: rgb(12 14 18 / .78); border-radius: .25em; padding: .12em .4em .16em; } #film .clock small { display: block; font-size: calc(var(--u) * 1.6); font-weight: 700; color: #ffd23f; }
#film .card { left: 6vw; top: 15vh; width: calc(var(--u) * 41); } #film .card div { background: rgb(12 14 18 / .82); border-left: calc(var(--u) * .7) solid #ffd23f; border-radius: calc(var(--u) * .5); padding: .75em 1em; margin-bottom: 1.6vh; font-weight: 700; font-size: calc(var(--u) * 2.3); line-height: 1.2; } #film .card b { color: #ffd23f; font-size: 1.35em; margin-right: .4em; }
#film .fade { inset: 0; background: #0c0e12; opacity: 0; } #film .end { inset: 0; display: grid; place-content: center; text-align: center; font-weight: 800; font-size: calc(var(--u) * 4.6); line-height: 1.1; } #film .end small { font-size: calc(var(--u) * 1.7); font-weight: 600; opacity: .8; margin-top: 1.2em; line-height: 1.5; }
`
