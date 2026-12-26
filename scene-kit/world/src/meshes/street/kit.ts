import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { layer, natural } from '../../textures/surfaces'
import { MeshKit, type Finish } from '../kit'
import { cell, type Picture } from './atlas'
import { occlude, weld, type Bit } from './bake'
import { LENS, type Lens } from './material'

/** A finish with a coarse crystalline grain, for granite. */
export interface Coat extends Finish { speckle?: boolean }
export type P3 = [number, number, number]
const v3 = (p: THREE.Vector3 | P3) => (Array.isArray(p) ? new THREE.Vector3(...p) : p)
/** Turn (radians) and move. */
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s))
/** A flat thing drawn facing +z, turned to the street side. */
export const front = (x: number, y: number, z: number, rx = 0) => at(x, y, z).multiply(at(0, 0, 0, 0, Math.PI)).multiply(at(0, 0, 0, rx))

const BUDGET = 290
const middle = (n: number, m: number) => (Math.floor(n) + 0.5) * m

/**
 * MeshKit with what street furniture needs on top: pictures and signal lenses, glass, bent pipe, turned and fluted
 * columns, textures that follow each part, ambient occlusion. With `far` the same calls give a rough version: coarse
 * parts, and only the ones that matter most for the silhouette until the triangle budget is spent.
 */
export class StreetKit extends MeshKit {
  private bits: (Bit & { weight: number })[] = []
  private glass: { g: THREE.BufferGeometry; color: THREE.Color; alpha: number; glow: number }[] = []
  private seed = 7
  /** Raise around parts the far version cannot do without, such as thin legs. */
  rank = 1
  /** Where the signal lenses went */
  readonly lenses: { lens: Lens; x: number; y: number; z: number; color: number }[] = []
  /** `mid` is the version for some ten metres away: the same parts, less round, without what is smaller than a finger. */
  constructor(readonly far = false, readonly mid = false) { super() }
  /** An empty kit of the same fineness, for a part that is placed more than once. */
  sub() { const k = new StreetKit(this.far, this.mid); k.seed = this.seed = (this.seed * 31 + 17) >>> 0; return k }
  /** Another run of luck, for another copy of the same thing. */
  deal(n: number) { this.seed = (n * 7919 + 7) >>> 0; return this }
  /** Something only worth making for eyes close by */
  get fine() { return !this.far && !this.mid }
  private round(n: number) { return this.mid ? Math.max(Math.min(n, 6), Math.round(n * 0.5)) : n }
  /** Steps along a curve; at ten metres nobody sees the corners. */
  private steps(n: number) { return this.mid ? Math.max(Math.min(n, 5), Math.round(n * 0.32)) : n }
  /** Repeatable 0..1 */
  rnd() { this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0; return ((this.seed >>> 8) & 0xffff) / 65536 }

  override add(g: THREE.BufferGeometry, f: Finish, m?: THREE.Matrix4) { this.bits.push(this.dress(g, f, m)); return this }
  private dress(g: THREE.BufferGeometry, f: Finish, m?: THREE.Matrix4, kind = 0, uv?: (u: number, v: number) => [number, number]) {
    const q = g.index ? g.toNonIndexed() : g
    if (!q.attributes.normal) q.computeVertexNormals()
    const n = q.attributes.position.count, pos = Float32Array.from(q.attributes.position.array), nor = Float32Array.from(q.attributes.normal.array)
    const c = f.color === undefined && f.surf ? natural(f.surf) : new THREE.Color(f.color ?? 0xffffff), col = new Float32Array(n * 3), surf = new Float32Array(n * 4), extra = new Float32Array(n * 4)
    const l = f.surf && !kind ? layer(f.surf) : -1, glow = f.paint ? -1 : f.glow ?? 0
    // Boards from one tree still differ: some darker, some bleached.
    if (f.surf === 'wood') { const g = c.r * 0.35 + c.g * 0.45 + c.b * 0.2, t = this.rnd() * 0.45, q = 0.72 + this.rnd() * 0.5; c.setRGB((c.r + (g - c.r) * t) * q, (c.g + (g - c.g) * t) * q, (c.b + (g - c.b) * t) * q) }
    const rough = f.rough ?? 0.6, metal = f.metal ?? 0, tag = kind || ((f as Coat).speckle ? 0.25 : 0)
    for (let i = 0, j = 0, o = 0; i < n; i++, j += 3, o += 4) { col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b; surf[o] = l; surf[o + 1] = rough; surf[o + 2] = metal; surf[o + 3] = glow; extra[o + 2] = 1; extra[o + 3] = tag }
    // Where the paint goes first: the slanted faces along the edges of boxes and plates (see `edge` in material.ts).
    const rim = (q.attributes as Record<string, THREE.BufferAttribute>).rim ? 1 : 0
    if (rim) for (let i = 0; i < n; i++) { const m = Math.max(Math.abs(nor[i * 3]), Math.abs(nor[i * 3 + 1]), Math.abs(nor[i * 3 + 2])); surf[i * 4] += Math.min(0.4, Math.max(0, 1 - m) * 1.5) }
    if (uv) for (let i = 0; i < n; i++) extra.set(uv(q.attributes.uv.getX(i), q.attributes.uv.getY(i)), i * 4)
    else if (f.surf) this.lay(q, pos, nor, extra, f.surf)
    if (m) carry(m, pos, nor)
    let area = 0
    for (let i = 0; i < n * 3; i += 9) {
      const ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2]
      area += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2
    }
    return { n, pos, nor, col, surf, extra, weight: area * this.rank }
  }
  /** Texture position in metres from the part's own shape, so grain runs along every board however it is turned. */
  private lay(q: THREE.BufferGeometry, pos: Float32Array, nor: Float32Array, extra: Float32Array, s: string) {
    const wrap = q.attributes.metres, n = pos.length / 3, r0 = this.rnd() * 9, r1 = this.rnd() * 6
    q.computeBoundingBox()
    const size = q.boundingBox!.getSize(new THREE.Vector3()).toArray(), long = s === 'wood' ? size.indexOf(Math.max(...size)) : -1
    // Middle of a board, a block or a cast panel, away from the joints in the picture.
    const [ou, ov] = s === 'wood' ? [r0, middle(r1, 0.1178)] : s === 'limestone' ? [1.14, 0.675] : s === 'concrete' ? [0.81, 1.05] : [r0, r1]
    // Bark drawn out lengthwise passes for weathered round timber.
    const [su, sv] = s === 'bark' ? [2.6, 0.24] : [1, 1]
    for (let t = 0; t < n; t += 3) {
      const e = [0, 1, 2].map((k) => Math.abs(nor[t * 3 + k] + nor[t * 3 + 3 + k] + nor[t * 3 + 6 + k])), axis = e.indexOf(Math.max(...e))
      let u = axis === 0 ? 2 : 0, v = axis === 1 ? 2 : 1
      if (long >= 0 && axis !== long) { u = long; v = 3 - long - axis }
      for (let i = t; i < t + 3; i++) { const x = wrap ? wrap.getX(i) : pos[i * 3 + u], y = wrap ? wrap.getY(i) : pos[i * 3 + v], turned = wrap && long >= 0; extra[i * 4] = ou + su * (turned ? y : x); extra[i * 4 + 1] = ov + sv * (turned ? x : y) }
    }
  }

  override box(w: number, h: number, d: number, r: number, f: Finish, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const e = Math.min(r, w / 2, h / 2, d / 2)
    return this.add(e > 0 && !this.far && !(this.mid && e < 0.012) ? edged(new RoundedBoxGeometry(w, h, d, e < 0.012 || this.mid ? 1 : e < 0.045 ? 2 : 3, e)) : new THREE.BoxGeometry(w, h, d), f, at(x, y, z, rx, ry, rz))
  }
  override post(r0: number, r1: number, y0: number, y1: number, f: Finish, x = 0, z = 0, seg = 20) { return this.lathe([[0, y0], [r0, y0], [r1, y1], [0, y1]], f, x, z, seg) }
  override lathe(rows: [number, number][], f: Finish, x = 0, z = 0, seg = 28) { return this.turn(rows, f, { x, z, seg }) }
  /** Like lathe, with crisp mouldings, optional flutes and any number of sides. */
  turn(rows: [number, number][], f: Finish, o: { x?: number; z?: number; seg?: number; spin?: number; flutes?: number; depth?: number; from?: number; to?: number; m?: THREE.Matrix4 } = {}) {
    const flutes = this.far ? 0 : o.flutes ?? 0, line = this.far ? sketch(rows) : this.mid && rows.length > 9 ? sketch(rows, 9) : rows
    const per = this.mid ? 3 : 5, seg = flutes ? flutes * per : this.far ? Math.min(o.seg ?? 28, Math.max(...rows.map((r) => r[0])) > 0.12 ? 8 : 5) : this.round(o.seg ?? 28)
    const round = seg > 8 || (this.far && (o.seg ?? 28) > 8), pos: number[] = [], met: number[] = [], idx: number[] = []
    const fat = Math.max(...rows.map((r) => r[0]))
    line.forEach(([r, y]) => {
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2 + (o.spin ?? 0), cut = flutes && y > (o.from ?? -1e9) && y < (o.to ?? 1e9) ? (o.depth ?? 0.006) * Math.pow(Math.abs(Math.sin((i / per) * Math.PI)), 0.7) : 0
        pos.push(Math.sin(a) * (r - cut), y, Math.cos(a) * (r - cut)); met.push((i / seg) * Math.PI * 2 * fat, y)
      }
    })
    for (let j = 0; j < line.length - 1; j++) for (let i = 0; i < seg; i++) {
      const a = j * (seg + 1) + i, b = a + seg + 1
      if (line[j][0] > 1e-6) idx.push(a, a + 1, b + 1)
      if (line[j + 1][0] > 1e-6) idx.push(a, b + 1, b)
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('metres', new THREE.Float32BufferAttribute(met, 2))
    g.setIndex(idx)
    return this.add(toCreasedNormals(g, round ? (this.far ? 1 : 0.62) : 0.3), f, new THREE.Matrix4().makeTranslation(o.x ?? 0, 0, o.z ?? 0).multiply(o.m ?? new THREE.Matrix4()))
  }
  /** Round bar through points, smooth when there are more than two. */
  override tube(pts: (THREE.Vector3 | P3)[], r: number, f: Finish, seg = 24, sides = 10) {
    const p = pts.map(v3)
    return this.sweep(p.length === 2 ? p : new THREE.CatmullRomCurve3(p, false, 'centripetal').getPoints(this.far ? Math.min(6, Math.ceil(seg / 5)) : this.steps(seg)), r, f, sides)
  }
  /** Steel pipe: straight runs with bends of the given radius at the corners. */
  pipe(pts: P3[], r: number, f: Finish, bend = 0.06, sides = 12, shut = false) {
    const p = pts.map(v3), out: THREE.Vector3[] = [], n = this.far ? 1 : this.mid ? 2 : 6
    p.forEach((c, i) => {
      const a = shut ? p[(i + p.length - 1) % p.length] : p[i - 1], b = shut ? p[(i + 1) % p.length] : p[i + 1]
      if (!a || !b) { out.push(c); return }
      const t = Math.min(bend, a.distanceTo(c) * 0.499, b.distanceTo(c) * 0.499), s = c.clone().lerp(a, t / a.distanceTo(c)), e = c.clone().lerp(b, t / b.distanceTo(c))
      if (this.far) { out.push(c); return }
      out.push(...new THREE.QuadraticBezierCurve3(s, c, e).getPoints(n))
    })
    if (shut) out.push(out[0].clone())
    return this.sweep(out, r, f, sides)
  }
  /** Push a round section, or a flat one of `flat` times the radius, along points. `r` may change with 0..1 along the way. */
  sweep(pts: THREE.Vector3[], r: number | ((t: number) => number), f: Finish, sides = 10, flat = 1, up?: P3) {
    const n = pts.length, rad = typeof r === 'number' ? () => r : r, s = this.far ? (rad(0.5) > 0.045 ? 5 : 3) : this.mid && sides !== 4 ? Math.min(this.round(sides), rad(0.5) < 0.013 ? 3 : rad(0.5) < 0.03 ? 4 : 6) : this.round(sides), box = sides === 4
    const T = pts.map((_, i) => new THREE.Vector3().subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize())
    let X = up ? v3(up).clone() : Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    const pos: number[] = [], met: number[] = [], idx: number[] = []
    let run = 0
    pts.forEach((p, i) => {
      X = X.clone().addScaledVector(T[i], -X.dot(T[i])).normalize()
      const Y = new THREE.Vector3().crossVectors(T[i], X), q = rad(i / (n - 1))
      if (i) run += p.distanceTo(pts[i - 1])
      for (let k = 0; k <= s; k++) {
        const a = (k / s) * Math.PI * 2 + (box ? Math.PI / 4 : 0), e = box ? Math.SQRT2 : 1, cx = Math.cos(a) * q * e, cy = Math.sin(a) * q * flat * e
        pos.push(p.x + X.x * cx + Y.x * cy, p.y + X.y * cx + Y.y * cy, p.z + X.z * cx + Y.z * cy); met.push((k / s) * 6.28 * q, run)
      }
    })
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < s; k++) { const a = i * (s + 1) + k, b = a + s + 1; idx.push(a, a + 1, b + 1, a, b + 1, b) }
    if (!this.far) for (const [i, d] of [[0, 1], [n - 1, -1]]) for (let k = 1; k < s - 1; k++) { const a = i * (s + 1); idx.push(a, ...(d > 0 ? [a + k + 1, a + k] : [a + k, a + k + 1])) }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('metres', new THREE.Float32BufferAttribute(met, 2))
    g.setIndex(idx)
    return this.add(toCreasedNormals(g, box ? 0.5 : 1.2), f)
  }
  /** Flat iron bar, w wide and t thick, bent on edge: scrolls, brackets, bench legs. `up` is across its width. */
  strap(pts: P3[], w: number, t: number, f: Finish, up: P3, seg = 28) {
    const p = pts.map(v3)
    return this.sweep(p.length === 2 ? p : new THREE.CatmullRomCurve3(p, false, 'centripetal').getPoints(this.far ? Math.ceil(seg / 6) : this.steps(seg)), w / 2, f, 4, t / w, up)
  }
  override extrude(shape: THREE.Shape, depth: number, bevel: number, f: Finish, m?: THREE.Matrix4, curve = 14) {
    const g = new THREE.ExtrudeGeometry(shape, this.far ? { depth, bevelEnabled: false, curveSegments: 2 } : { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: this.mid ? 1 : 2, curveSegments: this.round(curve) })
    return this.add(bevel > 0 && !this.far ? edged(toCreasedNormals(g, 0.6)) : toCreasedNormals(g, 0.6), f, m)
  }
  override ball(r: number, f: Finish, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 16) {
    return this.add((this.far ? new THREE.SphereGeometry(r, r > 0.12 ? 8 : 5, r > 0.12 ? 6 : 3) : new THREE.SphereGeometry(r, this.round(seg), Math.ceil(this.round(seg) * 0.7))).scale(sx, sy, sz).translate(x, y, z), f)
  }
  /** Curved plate round an upright axis: radii, angles as in `wrap`, heights. */
  sector(r0: number, r1: number, a0: number, a1: number, y0: number, y1: number, f: Finish, bevel = 0.004, x = 0, z = 0) {
    const s = new THREE.Shape(), n = this.far ? 2 : Math.max(this.mid ? 3 : 4, Math.ceil((a1 - a0) * (this.mid ? 4 : 8))), p = (r: number, i: number) => { const a = a0 + ((a1 - a0) * i) / n; return new THREE.Vector2(-Math.sin(a) * r, Math.cos(a) * r) }
    s.setFromPoints([...Array.from({ length: n + 1 }, (_, i) => p(r1, i)), ...Array.from({ length: n + 1 }, (_, i) => p(r0, n - i))])
    return this.extrude(s, y1 - y0, bevel, f, at(x, y0, z, -Math.PI / 2))
  }
  /** Hex bolt with washer at a point, sticking out along a direction. */
  bolt(p: P3, dir: P3, r = 0.009, f: Finish = { color: 0x8d9294, metal: 0.85, rough: 0.45 }) {
    if (!this.fine) return this
    // Water leaves a brown run below it, or a ring round it on a base plate.
    if (this.rnd() < 0.7) { const d = v3(dir).clone().normalize(), up = Math.abs(d.y) > 0.7, s = r * (3 + this.rnd() * 3), c = v3(p).clone().addScaledVector(d, 0.0009); this.pic(up ? 'ring' : 'drip', new THREE.PlaneGeometry(up ? s * 1.6 : s * 0.8, up ? s * 1.6 : s * 1.9).translate(0, up ? 0 : -s * 0.8, 0), f, new THREE.Matrix4().compose(c, up ? new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, this.rnd() * 6)) : new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(d.x, d.z), 0)), new THREE.Vector3(1, 1, 1))) }
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize()), new THREE.Vector3(1, 1, 1))
    return this.add(toCreasedNormals(new THREE.CylinderGeometry(r * 1.6, r * 1.7, r * 0.3, 14).translate(0, r * 0.15, 0), 0.6), f, m).add(toCreasedNormals(new THREE.CylinderGeometry(r * 0.94, r, r * 0.8, 6).translate(0, r * 0.7, 0), 0.6), f, m)
  }

  /** A picture from the sheet on any geometry with 0..1 uv. The finish shows where the picture is see-through. */
  pic(n: Picture, g: THREE.BufferGeometry, f: Finish = {}, m?: THREE.Matrix4, part: [number, number, number, number] = [0, 0, 1, 1]) {
    const [x, y, w, h] = cell(n), b = this.dress(g, { ...f, glow: 0 }, m, n === 'grit' ? .75 : 1 + (f.glow ?? 0), (u, v) => [x + (part[0] + u * part[2]) * w, y + (part[1] + v * part[3]) * h])
    b.weight *= 3
    this.bits.push(b)
    return this
  }
  card(n: Picture, w: number, h: number, m: THREE.Matrix4, f: Finish = {}, part?: [number, number, number, number]) { return this.pic(n, new THREE.PlaneGeometry(w, h), f, m, part) }
  /** Picture bent round an upright cylinder; angles in radians, 0 is -z, positive towards -x (left to right for the viewer). */
  wrap(n: Picture, r: number, y0: number, y1: number, a0: number, a1: number, f: Finish = {}, x = 0, z = 0) {
    return this.pic(n, new THREE.CylinderGeometry(r, r, y1 - y0, this.far ? 3 : Math.max(4, Math.ceil((a1 - a0) * (this.mid ? 4 : 8))), 1, true, a0 + Math.PI, a1 - a0).translate(x, (y0 + y1) / 2, z), f)
  }
  /** Signal lens facing +z before m; slightly domed. */
  lens(ch: Lens, n: Picture, w: number, h: number, color: number, m: THREE.Matrix4, round = true) {
    const g = round ? new THREE.CircleGeometry(w / 2, this.far ? 8 : this.round(28)) : new THREE.PlaneGeometry(w, h), [x, y, cw, chh] = cell(n), k = /tens|ones/i.test(ch) ? 0.1 : 1, p = new THREE.Vector3().setFromMatrixPosition(m)
    this.lenses.push({ lens: ch, x: p.x, y: p.y, z: p.z, color })
    if (round && !this.far) for (let i = 1, p = g.attributes.position, q = g.attributes.normal; i < p.count; i++) q.setXYZ(i, (p.getX(i) / w) * 0.7, (p.getY(i) / w) * 0.7, 0.93)
    const b = this.dress(g, { color, rough: 0.22 }, m, LENS[ch], (u, v) => [x + u * cw * k, y + v * chh])
    b.weight *= 60
    this.bits.push(b)
    return this
  }

  /** What gathers round the foot of a thing: grit, cigarette ends, a leaf. Lies on the paving, `w` by `d` metres. */
  grit(w: number, d = w, x = 0, z = 0) { return this.fine ? this.pic('grit', new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), { color: 0x6a655c, rough: 0.95 }, at(x, 0.0035, z, 0, this.rnd() < 0.5 ? 0 : Math.PI)) : this }
  /** Mortar round a post where the paving was cut */
  collar(r: number, x = 0, z = 0) { return this.fine ? this.turn([[r * 1.5, 0], [r * 1.42, 0.005], [r * 0.9, 0.009]], { surf: 'concrete', color: 0x8b8880, rough: 0.95 }, { x, z, seg: 11, spin: this.rnd() * 6 }) : this }

  /** Something you can see through. `glow` lights it after dark. */
  clear(g: THREE.BufferGeometry, color = 0xe6f2ec, alpha = 0.16, m?: THREE.Matrix4, glow = 0) {
    const q = (g.index ? g.toNonIndexed() : g.clone())
    if (m) q.applyMatrix4(m)
    this.glass.push({ g: q, color: new THREE.Color(color), alpha, glow }); return this
  }
  pane(w: number, h: number, m: THREE.Matrix4, color?: number, alpha?: number) { return this.clear(new THREE.BoxGeometry(w, h, 0.009), color, alpha, m) }

  override repeat(m: THREE.Matrix4) { return this.include(this, m) }
  override include(k: StreetKit, m = new THREE.Matrix4()) {
    this.bits.push(...k.bits.map((b) => { const c = { ...b, pos: b.pos.slice(), nor: b.nor.slice() }; carry(m, c.pos, c.nor); return c }))
    this.glass.push(...k.glass.map((b) => ({ ...b, g: b.g.clone().applyMatrix4(m) })))
    return this
  }
  /** `shade` off leaves out the occlusion, for things that hang free. */
  override done(shade = true) {
    let bits = this.bits
    if (this.far) {
      let left = BUDGET
      bits = [...bits].sort((a, b) => b.weight - a.weight).filter((b) => { if (b.n / 3 > left) return false; left -= b.n / 3; return true })
    }
    if (this.mid) bits = bits.filter((b) => b.weight > 5e-4 && reach(b) > 0.032)
    const g = weld(bits)
    return shade ? occlude(g) : g
  }
  panes(): THREE.BufferGeometry | undefined {
    if (!this.glass.length) return undefined
    const n = this.glass.reduce((s, p) => s + p.g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), glow = new Float32Array(n)
    let i = 0
    for (const p of this.glass) {
      pos.set(p.g.attributes.position.array, i * 3); nor.set(p.g.attributes.normal.array, i * 3)
      for (const e = i + p.g.attributes.position.count; i < e; i++) { col.set([p.color.r, p.color.g, p.color.b, p.alpha], i * 4); glow[i] = p.glow }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('glow', new THREE.BufferAttribute(glow, 1))
    g.computeBoundingBox(); g.computeBoundingSphere()
    return g
  }
}

/** Marks a shape whose slanted faces are edges, where paint wears through. */
const edged = <G extends THREE.BufferGeometry>(g: G) => { g.setAttribute('rim', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1)); return g }
/** Longest side of the box round a part */
function reach(b: Bit) {
  let r = 0
  for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < b.pos.length; i += 3) { const v = b.pos[i]; if (v < lo) lo = v; if (v > hi) hi = v } r = Math.max(r, hi - lo) }
  return r
}
/** Move points and directions in place. */
function carry(m: THREE.Matrix4, pos: Float32Array, nor: Float32Array) {
  const e = m.elements, q = new THREE.Matrix3().getNormalMatrix(m).elements
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2], a = nor[i], b = nor[i + 1], c = nor[i + 2]
    pos[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
    const nx = q[0] * a + q[3] * b + q[6] * c, ny = q[1] * a + q[4] * b + q[7] * c, nz = q[2] * a + q[5] * b + q[8] * c, l = 1 / (Math.hypot(nx, ny, nz) || 1)
    nor[i] = nx * l; nor[i + 1] = ny * l; nor[i + 2] = nz * l
  }
}

/** The few points of an outline that carry its shape. */
function sketch(rows: [number, number][], keep = rows.length > 14 ? 9 : 6): [number, number][] {
  const pick = [0, rows.length - 1]
  while (pick.length < Math.min(keep, rows.length)) {
    let best = 0, who = -1
    for (let k = 0; k < pick.length - 1; k++) {
      const [ax, ay] = rows[pick[k]], [bx, by] = rows[pick[k + 1]], L = Math.hypot(bx - ax, by - ay) || 1
      for (let i = pick[k] + 1; i < pick[k + 1]; i++) { const d = Math.abs((bx - ax) * (ay - rows[i][1]) - (ax - rows[i][0]) * (by - ay)) / L || Math.hypot(rows[i][0] - ax, rows[i][1] - ay) * 0.01; if (d > best) { best = d; who = i } }
    }
    if (who < 0) break
    pick.push(who); pick.sort((a, b) => a - b)
  }
  return pick.map((i) => rows[i])
}
