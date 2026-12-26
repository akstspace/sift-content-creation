import * as THREE from 'three'
import { partOf, shape, triangles, uvs } from '../../people/shape'
import { bodyOf } from '../../people/wardrobe'
import { texture } from '../../textures/load'
import portrait from '../../textures/people/man-casual-head.webp?inline'
import second from '../../textures/people/woman-denim-head.webp?inline'
import third from '../../textures/people/man-shirt-head.webp?inline'
import { Form, move, type CabinSeat, type Look, type V3 } from './form'

// The head chart's alpha holds a skin mask. Keep the colour even where the mask is zero.
export const driverMap = { value: typeof Image === 'undefined' ? null : texture(portrait) }
export const otherFaces = [second, third].map(url => ({ value: typeof Image === 'undefined' ? null : texture(url) }))
const faces = new Map<boolean, THREE.BufferGeometry>()
/** Reuse the cast's measured head, including its UVs. Keep only the vertices visible at this distance. */
function head(near: boolean) {
  if (faces.has(near)) return faces.get(near)!
  const body = bodyOf('man-casual'), { position, normal } = shape(body), uv = uvs(), part = partOf('head')
  const ids = new Map<number, number>(), p: number[] = [], n: number[] = [], coords: number[] = [], index: number[] = []
  for (const i of triangles(near ? 'mid' : 'far')) {
    if (i < part.at || i >= part.at + part.rows * part.cols) continue
    if (!ids.has(i)) {
      ids.set(i, ids.size)
      p.push(position[3 * i], position[3 * i + 1] - body.face[1], position[3 * i + 2])
      n.push(normal[3 * i], normal[3 * i + 1], normal[3 * i + 2])
      coords.push(uv[2 * i], 1 - uv[2 * i + 1])
    }
    index.push(ids.get(i)!)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(coords, 2))
  g.setIndex(index)
  faces.set(near, g)
  return g
}

const shirt: Look = { color: 0x445260, fx: 'cloth', rough: 0.86, ao: 0.55 }
const skin: Look = { color: 0xb77c5e, rough: 0.72, ao: 0.55 }
const trousers: Look = { color: 0x282e37, rough: 0.9, ao: 0.48 }

/** Saddle top and longitudinal centre, forward pitch, right grip and foot support.
 * For cycles the support is the pedal centre at zero crank radius. */
type RiderFit = {
  seat: [number, number]; pitch: number; grip: V3; foot: V3
} & ({ cycle: true; bar: THREE.Matrix4; knee?: never } | { cycle?: false; bar?: THREE.Matrix4; knee: V3 })

const denim: Look = { fx: 'cloth', color: 0x384353, rough: .94, ao: .73 }
const trim: Look = { color: 0x202327, rough: .74 }
const jacket = { ...shirt, ao: .78 }

/** A continuous sleeve or trouser leg. Each cross section follows the bend,
 * with the same weights on both sides so the cloth stays closed in motion. */
function limb(p: Form, a: V3, b: V3, c: V3, profile: [number, number, number][], look: Look, joint?: V3 | THREE.Matrix4) {
  const first = new THREE.Vector3(...a), middle = new THREE.Vector3(...b), last = new THREE.Vector3(...c)
  // Ease the centreline through the bend so the outside of a sleeve or knee
  // rounds over several rings. Keep the existing animation weights and endpoints.
  const centers = profile.map(([t]) => {
    const point = t <= 1 ? first.clone().lerp(middle, t) : middle.clone().lerp(last, t - 1)
    const ease = Math.max(0, .22 - Math.abs(t - 1)) ** 2 / .88
    return point.addScaledVector(first, ease).addScaledVector(last, ease).addScaledVector(middle, -2 * ease)
  })
  const rows = centers.map((point, i) => {
    const tangent = centers[Math.min(i + 1, centers.length - 1)].clone().sub(centers[Math.max(i - 1, 0)]).normalize()
    const depth = new THREE.Vector3(1, 0, 0).cross(tangent).normalize()
    const width = tangent.clone().cross(depth)
    const count = p.q >= 1 ? 12 : 7
    return Array.from({ length: count }, (_, j): V3 => {
      const angle = j * 2 * Math.PI / count
      const v = point.clone().addScaledVector(width, Math.cos(angle) * profile[i][1]).addScaledVector(depth, Math.sin(angle) * profile[i][2])
      return [v.x, v.y, v.z]
    })
  })
  const cuff = profile[profile.length - 1][0] - 1
  const weights = profile.map(([t]) => joint instanceof THREE.Matrix4 ? (t - 1) / (t > 1 ? cuff : 1) : t)
  p.garment(rows, look, weights, joint)
}

/** Horizontal sections from hem to neck, with fullness through the chest and back. */
function coatBody(p: Form, y: number, z: number, sy: number, sz: number, rear: boolean) {
  const sections: [number, number, number, number][] = [
    [0, .148, .11, 0], [.05, .169, .131, 0], [.12, .17, .13, 0], [.18, .16, .12, .003],
    [.26, .167, .128, .008], [.43, .158, .124, .012], [.67, .18, .14, .009], [.81, .192, .137, .004],
    [.92, .199, .115, -.004], [.979, .177, .098, -.009], [1.035, .12, .079, -.017], [1.066, .059, .054, -.024],
  ]
  const count = p.q >= 1 ? 20 : 10
  const rows = sections.map(([t, w, d, back]) => Array.from({ length: count }, (_, i): V3 => {
    const a = i * 2 * Math.PI / count, front = Math.sin(a)
    return [w * Math.cos(a) * (rear ? .94 : 1), y + (sy - y) * t + front * (z - sz) * .16, z + (sz - z) * t + back + d * front]
  }))
  p.skin(rows, jacket, { closed: true })
  const band = (ring: V3[], offset: number, scale: number): V3[] => ring.map(([x, h, depth]) => [x * scale, h + offset, sz + (depth - sz) * scale])
  p.skin([band(rows[10], -.005, .87), band(rows[11], .02, 1.33), band(rows[11], .018, .78)], trim, { closed: true })
  if (p.q >= 1) {
    const zipper = rows.slice(1, 11).map(row => row[count * 3 / 4]).map(([x, h, d]): V3 => [x, h, d - .003])
    p.tube(zipper, .004, trim, 16, 5)
    p.ball(.008, { color: 0x919193, metal: .5 }, ...zipper[8], .7, 1.8, .6, 8)
  }
}

function shoe(p: Form, [x, y, z]: V3) {
  const bottom = y - .103
  const ring = (height: number, width: number, toe: number, heel: number): V3[] => {
    const count = p.q >= 1 ? 16 : 8
    return Array.from({ length: count }, (_, i): V3 => {
      const a = 2 * Math.PI * i / count, s = Math.sin(a)
      return [x + width * Math.cos(a) * (1 - .16 * s), bottom + height + .009 * Math.max(0, -s) ** 4, z + (heel - toe + (heel + toe) * s) / 2]
    })
  }
  const welt = ring(.018, .055, .185, .066)
  // Flat tread at the ball of the foot meets the support plane; only the toe lifts.
  p.box(.094, .009, .104, .003, trim, x, bottom + .0045, z - .055)
  p.skin([ring(.004, .001, .052, -.05), ring(.005, .054, .183, .065), welt], { color: 0xaaa79c, rough: .87 }, { closed: true })
  p.skin([welt, ring(.045, .054, .181, .063), ring(.062, .05, .14, .061), ring(.096, .046, .068, .06), ring(.121, .045, .047, .055), ring(.123, .027, .031, .031)], trim, { closed: true })
  if (p.q >= 1) for (const t of [0, .5, 1]) p.rod([x - .025, bottom + .07 + t * .019, z - .112 + t * .038], [x + .025, bottom + .07 + t * .019, z - .108 + t * .038], .003, { color: 0x6a6b69 }, 5)
}

/** Local X follows the grip from the stem to its end. Fingers curl down the
 * outside and back under the rubber, with the thumb closing from the other side. */
function grasp(p: Form, hand: V3, elbow: V3, side: number, sweep: number) {
  const [x, y, z] = hand, c = Math.cos(sweep), s = Math.sin(sweep)
  const at = (u: number, h: number, d: number): V3 => [x + side * (c * u - s * d), y + h, z + s * u + c * d]
  const wrist = new THREE.Vector3(...hand).lerp(new THREE.Vector3(...elbow), .14)
  p.rod(wrist, at(0, .017, .014), .031, skin, 9, .027)
  p.add(new THREE.SphereGeometry(1, 10, 6).scale(.047, .021, .034), skin, move(...at(0, .027, .005), 0, -side * sweep))
  p.tube([at(-.022, .022, .016), at(-.036, .005, .027), at(-.04, -.019, .018), at(-.034, -.026, -.002)], .013, skin, 7, 6)
  const fingers = p.q >= 1 ? 4 : 2
  for (let i = 0; i < fingers; i++) {
    const u = ((i + .5) / fingers - .5) * .082, r = fingers === 4 ? .0103 : .016
    p.tube([at(u, .027, .002), at(u, .022, -.021), at(u, .001, -.03), at(u, -.021, -.02), at(u, -.027, .004)], r, skin, 7, 6)
  }
}

export function rider(k: Form, { seat: [y, z], pitch, grip, foot, knee, bar, cycle }: RiderFit) {
  const person = new Form(k.q), rear = !bar, upright = cycle && pitch < .35
  const lean = pitch + (rear ? .15 : upright ? .06 : 0)
  const hipY = y + (rear ? .051 : .073), torso = rear ? .403 : .445
  const sy = hipY + torso * Math.cos(lean), sz = z - torso * Math.sin(lean)
  const headZ = sz - .063 - .023 * Math.sin(lean)
  const crown = move(0, sy + .297, headZ)
  person.joint(crown, () => {
    person.add(head(k.q >= 1), { fx: 'face', rough: .75 }, crown)
    if (!cycle) {
      const shell: Look = { color: rear ? 0xb9b7ac : 0x20232b, rough: .28 }
      person.ball(1, shell, 0, sy + .252, headZ + .008, .119, .105, .142, 20)
      person.ball(1, shell, 0, sy + .185, headZ + .051, .115, .108, .108, 16)
      person.box(.216, .014, .08, .006, shell, 0, sy + .233, headZ - .11, -.15)
    }
  }, rear ? 'passenger' : 'head')
  person.rod([0, sy - .055, sz], [0, sy + .092, headZ + .012], .064, skin, 10, .052)
  coatBody(person, hipY, z, sy, sz, rear)
  person.ball(1, denim, 0, hipY, z, .169, .092, .137, 16)
  for (const side of [-1, 1]) {
    const hand: V3 = [side * grip[0], grip[1], grip[2]]
    const shoulder: V3 = [side * (rear ? .14 : .15), sy - .028, sz - .031]
    const elbow: V3 = [side * (rear ? .217 : upright ? .254 : .234), (sy + grip[1]) / 2 - (upright ? .078 : .106), (sz + grip[2]) / 2 + (upright ? .097 : .061)]
    limb(person, shoulder, elbow, hand, [
      [0, .023, .033], [.09, .051, .059], [.22, .056, .064], [.44, .052, .056], [.72, .046, .05],
      [.87, .045, .046], [.94, .046, .047], [1, .047, .048], [1.07, .046, .048], [1.14, .045, .048], [1.34, .045, .046], [1.68, .036, .037],
      [1.75, .039, .04], [1.81, .033, .035], [1.86, .032, .034],
    ], jacket, bar)
    if (bar) {
      // Narrow drop bars run across the bike; swept city and rickshaw grips run aft.
      const sweep = cycle ? grip[0] < .22 ? -.07 : grip[0] < .29 ? 1.56 : 1.29 : .34
      person.joint(bar, () => grasp(person, hand, elbow, side, sweep))
    } else {
      person.rod(new THREE.Vector3(...hand).lerp(new THREE.Vector3(...elbow), .14), hand, .031, skin, 9, .027)
      person.ball(1, skin, ...hand, .026, .043, .055, 10)
    }

    const hip: V3 = [side * .1, hipY, z], x = side * foot[0]
    const ankle: V3 = [x, foot[1] + .103, foot[2] + .055]
    const phase = side * Math.PI / 2, offset: V3 = [phase, ankle[1] - hip[1], ankle[2] - z]
    let bend: V3
    if (cycle) {
      ankle[2] -= side * .17
      const dy = ankle[1] - hip[1], dz = ankle[2] - z
      const t = Math.sqrt(Math.max(0, .475 ** 2 / (dy * dy + dz * dz) - .25))
      bend = [x, hip[1] + dy / 2 - dz * t, z + dz / 2 + dy * t]
    } else bend = [side * knee[0], knee[1], knee[2]]
    limb(person, hip, bend, ankle, [
      [0, .042, .051], [.18, .083, .089], [.46, .078, .079], [.72, .067, .071], [.86, .061, .065],
      [.93, .062, .067], [1, .062, .068], [1.07, .061, .064], [1.15, .057, .058], [1.33, .058, .067], [1.49, .055, .062], [1.74, .047, .051],
      [1.83, .046, .05], [1.87, .05, .054], [1.91, .044, .046], [1.98, .045, .048], [2, .039, .043],
    ], denim, cycle ? offset : undefined)
    if (cycle) person.cycle(offset, 'shoe', () => shoe(person, ankle))
    else shoe(person, ankle)
  }
  k.occupant(person, rear ? 'window' : 'driver', { hip: hipY, shoulder: sy, role: rear ? 'pillion' : cycle ? 'cycle' : 'motor' })
}

/** Open cabs need visible legs down to the footwell. */
function legs(person: Form, x: number, seat: number, z: number, floor: number) {
  for (const side of [-1, 1]) {
    const sx = x + side * 0.105, knee: V3 = [sx, seat + 0.1, z - 0.32]
    person.rod([sx, seat + 0.075, z + 0.055], knee, 0.09, trousers, 9, 0.074).ball(0.074, trousers, ...knee, 1, 1, 1, 8)
    person.rod(knee, [sx, floor + 0.07, z - 0.29], 0.07, trousers, 9, 0.046)
    person.ball(1, { ...trousers, color: 0x151414 }, sx, floor + 0.05, z - 0.35, 0.058, 0.052, 0.125, 9)
  }
}

/** Follow the cushion from the shoulders down, including the belt. Shearing
 * preserves seated height and leaves the head and steering joints upright. */
function seatedTorso(person: Form, shoulder: number, slope: number, draw: (body: Form) => void) {
  if (!slope) return draw(person)
  const lean = new THREE.Matrix4().makeShear(0, 0, 0, slope, 0, 0).setPosition(0, 0, -slope * shoulder)
  person.copies(draw, lean)
}

/** Seated figure for exterior shots. The hands meet the actual steering rim, including in right-hand-drive cabins. */
export function driver(k: Form, x: number, seat: number, z: number, roof: number, wheel: THREE.Matrix4, r: number, gripAngle?: number, slope = 0) {
  const near = k.q >= 1, person = new Form(k.q), top = Math.min(seat + 0.86, roof - 0.045), shoulder = top - 0.315
  const crown = move(x, top, z + 0.045)
  person.joint(crown, () => person.add(head(near), { fx: 'face', rough: 0.75, ao: 0.58 }, crown), 'head')
  person.rod([x, shoulder - 0.08, z + 0.065], [x, shoulder + 0.07, z + 0.045], 0.064, skin, 10, 0.058)
  const mid = (seat + shoulder) / 2
  // Open cabs leave the driver's entire silhouette visible through the glass.
  // Carry the fitted rider garment into the seat without a seam across the chest.
  const open = near && gripAngle !== undefined
  if (open) coatBody(person, seat + .04, z + .064, shoulder, z + .044, false)
  else seatedTorso(person, shoulder, slope, body => {
    body.ball(1, shirt, x, mid, z + 0.07, 0.195, shoulder - mid + 0.07, 0.136, 16)
    body.ball(1, shirt, x, shoulder - 0.035, z + 0.07, 0.224, 0.096, 0.115, 14)
    if (near && x) {
      const side = Math.sign(x)
      body.sweep([[x + side * 0.16, shoulder + 0.017, z + 0.028], [x + side * 0.11, shoulder - 0.06, z - 0.047], [x, mid, z - 0.077], [x - side * 0.15, seat, z - 0.015]], [[-0.023, -0.002], [0.023, -0.002], [0.023, 0.002], [-0.023, 0.002]], trousers, { up: [0, 0, -1] })
    }
  })
  for (const s of [-1, 1]) {
    const grip = new THREE.Vector3(s * r * (x ? 0.96 : 1), x ? r * 0.28 : 0, 0).applyMatrix4(wheel)
    const arm: V3 = [x + s * 0.18, shoulder - 0.03, z + 0.07 - 0.03 * slope]
    const elbow: V3 = [x + s * 0.232, Math.min(shoulder - 0.2, grip.y - (slope ? 0.055 : 0.09)), (z + grip.z) / 2 + (slope ? 0.085 : 0.06)]
    if (open) {
      const hand: V3 = [grip.x, grip.y, grip.z]
      limb(person, [s*.151, shoulder-.034, z+.024], elbow, hand, [
        [0,.038,.043],[.09,.061,.064],[.32,.058,.061],[.76,.048,.052],[.94,.049,.05],
        [1.05,.05,.052],[1.24,.046,.048],[1.69,.035,.038],[1.8,.038,.04],[1.86,.032,.034],
      ], jacket, wheel)
      person.joint(wheel, () => grasp(person, hand, elbow, s, gripAngle))
      continue
    }
    person.rod(arm, elbow, 0.068, shirt, 9, 0.054).ball(0.054, shirt, ...elbow, 1, 1, 1, 8)
    person.joint(wheel, () => person.rod(elbow, grip, 0.055, shirt, 9, 0.036), 'forearm')
    person.joint(wheel, () => person.ball(0.045, skin, grip.x, grip.y, grip.z, 0.87, 1.15, 1, 10))
  }
  if (!x) legs(person, x, seat, z, seat - 0.37)
  k.occupant(person)
}

/** Relaxed shoulders, forearms resting in the lap. Buses use the lighter head mesh throughout. */
export function passenger(k: Form, x: number, seat: number, z: number, roof: number, kind: Exclude<CabinSeat['kind'], 'driver'>, floor?: number, slope = 0) {
  const bus = kind === 'bus', near = k.q >= 1, person = new Form(bus ? k.q * 0.7 : k.q)
  const top = Math.min(seat + 0.84, roof - 0.065), shoulder = top - 0.31, mid = (seat + shoulder) / 2
  const crown = move(x, top, z + 0.04)
  person.joint(crown, () => person.add(head(near && !bus), { fx: 'face', rough: 0.75, ao: 0.58 }, crown), 'passenger')
  person.rod([x, shoulder - 0.05, z + 0.055], [x, shoulder + 0.09, z + 0.04], 0.061, skin, 9, 0.054)
  seatedTorso(person, shoulder, slope, body => {
    body.ball(1, shirt, x, mid, z + 0.045, 0.166, shoulder - mid + 0.075, 0.122, 12)
    body.ball(1, shirt, x, shoulder - 0.04, z + 0.04, 0.195, 0.094, 0.11, 12)
    if (near || floor !== undefined) for (const s of [-1, 1]) {
      const elbow: V3 = [x + s * 0.155, seat + 0.19, z], hand: V3 = [x + s * 0.05, seat + 0.16, z - 0.18]
      body.rod([x + s * 0.137, shoulder - 0.04, z + 0.04], elbow, 0.058, shirt, 8, 0.048)
      body.rod(elbow, hand, 0.05, shirt, 8, 0.034).ball(0.045, skin, ...hand, 0.94, 0.82, 1.3, 8)
    }
    if (near && !bus && floor === undefined && x) {
      const side = Math.sign(x)
      body.sweep([[x + side * 0.135, shoulder + 0.012, z], [x + side * 0.09, shoulder - 0.063, z - 0.056], [x, mid, z - 0.083], [x - side * 0.14, seat, z - 0.04]], [[-0.02, -0.002], [0.02, -0.002], [0.02, 0.002], [-0.02, 0.002]], trousers, { up: [0, 0, -1] })
    }
  })
  if (floor !== undefined) legs(person, x, seat, z, floor)
  // Only a pedal-powered bench uses these weights (selected by the driver's role).
  k.occupant(person, kind, floor === undefined ? undefined : { hip: seat + .1, shoulder, role: 'bench' })
}
