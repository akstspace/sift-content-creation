import * as THREE from 'three'
import type { CarSpec, Rays } from './car'
import { lerp, smooth, steps, type XY } from './curves'
import { Form, move, type Look, type P, type Tri, type V3 } from './form'
import { plateLook, plateSize, printPlane, rightHandDrive, stamp, word, type PlateKind, type Print } from './prints'
import { driver, passenger } from './driver'
import { hit } from './shell'
import { CHROME, DARK, GLOSS, TRIM } from './wheel'

const PAINT: Look = { paint: true, rough: 0.4 }
/** Matrix that lays the xy plane on the body at p, looking outwards; `lift` metres off it */
export const onto = (p: P, lift = 0) => { const yaw = Math.atan2(p.nx, p.nz), pitch = Math.asin(Math.max(-1, Math.min(1, p.ny))); return move(p.x + p.nx * lift, p.y + p.ny * lift, p.z + p.nz * lift, 0, yaw, 0).multiply(move(0, 0, 0, -pitch)) }

/** Number plate in its holder. */
export function plate(k: Form, m: THREE.Matrix4, kind: PlateKind, near = true) {
  const [w, h] = plateSize(kind)
  if (near) k.boxAt(w + 0.022, h + 0.022, 0.018, 0.004, TRIM, m)
  k.add(new THREE.PlaneGeometry(w, h).translate(0, 0, near ? 0.0098 : 0.006), plateLook(kind), m)
  if (near) for (const x of [-1, 1]) k.add(new THREE.CylinderGeometry(0.005, 0.005, 0.003, 8).rotateX(Math.PI / 2), { color: 0x8a8d90, rough: 0.4, metal: 0.8 }, m.clone().multiply(move(x * w * 0.36, h * 0.36, 0.011)))
}

/** Something printed on both sides of the car, following the panel, w metres long; it reads from left to right on either side. */
export function decal(k: Form, on: Rays, p: Print, z: number, y: number, h: number, w = h * p.aspect, look: Partial<Look> = {}) {
  const n = k.q < 1 ? 2 : 6
  for (const s of [1, -1]) {
    const rows = [0, 0.5, 1].map((v) => steps(0, 1, n).map((u) => { const q = on.side(z + (0.5 - u) * s * w, y + (v - 0.5) * h); return { ...q, x: q.x * s, nx: q.nx * s, a: lerp(p.u0, p.u1, u), b: lerp(p.v0, p.v1, v), s: undefined, d: undefined, t: undefined } as P }))
    const T: Tri[] = []
    for (const j of [0, 1]) for (let i = 0; i < n; i++) { const [a, b, c, d] = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]; T.push([a, b, c], [a, c, d]) }
    k.sheet(T, { fx: 'print', color: 0xffffff, rough: 0.4, ...look }, { lift: 0.0035, uv: (q) => [q.a, q.b] })
  }
}

export function fittings(k: Form, s: CarSpec, on: Rays, near: boolean, { rw }: { boot?: unknown; rw?: XY[] }) {
  const skin = s.paint ?? PAINT, zr = s.length / 2
  if (s.plateF) { const p = on.front(0, s.plateF); plate(k, move(0, p.y, p.z - 0.012 - (s.plateOut ?? 0), 0, Math.PI, 0).multiply(move(0, 0, 0, s.plateOut ? 0 : -Math.atan2(p.ny, Math.abs(p.nz)) * 0.7)), s.plates ?? 'front', near) }
  const back = on.back(0, s.plateR), ph = plateSize('rear')[1]
  plate(k, move(0, back.y, back.z + 0.012).multiply(move(0, 0, 0, -Math.atan2(back.ny, back.nz) * 0.7)), s.plates ?? 'rear', near)
  // Strip over the plate, with the button and two small lamps under it
  const gy = s.plateR + ph / 2 + 0.035, g = on.back(0, gy)
  if (near && gy < s.frame.belt + 0.1 && !s.bed) {
    k.sweep(steps(-0.29, 0.29, 6).map((x) => { const p = on.back(x, gy); return [x, gy, p.z + 0.006] as V3 }), [[-0.008, -0.012], [0.02, -0.01], [0.018, 0.01], [-0.008, 0.016]].map(([a, b]) => [-a, b] as [number, number]), s.lamp === 'old' || s.lamp === 'round' ? TRIM : s.chrome ? CHROME : skin)
    for (const x of [-0.16, 0.16]) k.box(0.045, 0.006, 0.012, 0.002, { color: 0xd9dbd6, rough: 0.2 }, x, gy - 0.0135, g.z + 0.012)
  }
  k.both((f) => {
    const style = s.handle ?? 'bar', look = s.handleLook ?? skin
    for (const [z, y] of s.handles) {
      if (style === 'bar') f.sweep(steps(-0.098, 0.098, near ? 8 : 1).map((d) => { const r = on.side(z + d, y); return [r.x + 0.004 + 0.02 * (1 - (d / 0.1) ** 6), y + d * 0.05, z + d] as V3 }), [[-0.006, -0.012], [0.003, -0.013], [0.008, -0.006], [0.008, 0.006], [0.003, 0.013], [-0.006, 0.012]], look)
      else { const p = on.side(z, y); f.boxAt(style === 'flap' ? 0.15 : 0.2, style === 'flap' ? 0.042 : 0.024, 0.012, 0.004, style === 'flap' ? look : { ...skin, ao: 0.75 }, onto(p, 0.001)); if (near && style === 'flap') f.boxAt(0.11, 0.022, 0.008, 0.003, { ...look, ao: 0.6 }, onto(p, 0.007)) }
      if (near && style !== 'flush') { const p = on.side(z + 0.135, y); f.add(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 12).rotateX(Math.PI / 2), style === 'flap' ? CHROME : { ...skin, ao: 0.7 }, onto(p, 0.001)) }
    }
    mirror(f, s, on, near, s.mirrorLook ?? skin)
    if (!near) return
    // Indicator on the wing, mud flap, parking sensors
    if (s.lamp !== 'led' && s.lamp) f.boxAt(0.05, 0.022, 0.008, 0.004, { color: 0xb0560f, rough: 0.2, fx: 'lens' }, onto(on.side(s.axles[0] + s.wheel.r + 0.2, s.frame.belt - 0.22), 0.001))
    else for (const x of [0.28, 0.62]) { const p = on.back(x, (s.skirt?.[1] ?? 0.36) + 0.09); f.add(new THREE.RingGeometry(0.0085, 0.0115, 16), { ...skin, ao: 0.3 }, onto(p, 0.0008)) }
    if (s.strip) { const [y, h, l] = s.strip, a = s.axles[0] + s.wheel.r * 1.16 + 0.03, b = s.axles[1] - s.wheel.r * 1.16 - 0.03; f.sweep(steps(a, b, 20).map((z) => { const p = on.side(z, y); return [p.x + 0.002, y, z] as V3 }), [[-0.006, -h], [0.004, -h], [0.009, -h * 0.4], [0.009, h * 0.4], [0.004, h], [-0.006, h]], l ?? TRIM) }
    // Hinge side of the tail: rubber stops; and washers on the bonnet
    if (s.bonnet) { const x = 0.32, z = Math.max(...s.bonnet.map((p) => p[1])) - 0.09, p = on.top(x, z); f.box(0.03, 0.01, 0.02, 0.003, TRIM, x, p.y + 0.003, z) }
  })
  if (s.exhaust) k.lathe([[0.024, -0.09], [0.03, -0.02], [0.031, 0], [0.035, 0.002], [0.036, -0.004], [0.036, -0.1]], { ...CHROME, rough: 0.2 }, move(-s.exhaust, s.sill + 0.03, zr - 0.07, Math.PI / 2), 18).disc(0.026, DARK, [-s.exhaust, s.sill + 0.03, zr - 0.13], [0, 0, 1], 12)
  if (near) {
    // Wipers rest on the lower edge of the windscreen.
    for (const [x0, x1] of [[0.52, -0.04], [-0.12, -0.62]]) {
      const y0 = s.ws[0][1] - 0.02, w = Math.min(1, s.ws[0][0] / 0.68), path = steps(0, 1, 7).map((t) => { const x = lerp(x0, x1, t) * w, y = y0 + 0.03 + 0.03 * t; const p = hit(on.F, [x, y, s.cab.ws(y) + 0.7], [0, 0, -1]); return [x, p.y + p.ny * 0.012, p.z + p.nz * 0.012] as V3 })
      k.sweep(path, [[-0.003, -0.01], [0.003, -0.01], [0.005, 0.001], [0, 0.007], [-0.005, 0.001]], TRIM)
      const root = path[0], mid = path[4]
      k.sweep([[root[0], root[1] - 0.012, root[2] - 0.035], [lerp(root[0], mid[0], 0.5), lerp(root[1], mid[1], 0.5) + 0.018, lerp(root[2], mid[2], 0.5) - 0.014], [mid[0], mid[1] + 0.012, mid[2]]], [[-0.007, -0.004], [0.007, -0.004], [0.005, 0.005], [-0.005, 0.005]], TRIM).post(0.016, 0.012, root[1] - 0.035, root[1] - 0.002, TRIM, root[0], root[2] - 0.035, 12)
    }
    // Badges without a mark, front and back; lettering on the tail
    const main = s.grilles[0], top = main ? Math.max(...main.poly.map((p) => p[1])) : 0.62, b = on.front(0, main && top - Math.min(...main.poly.map((p) => p[1])) > 0.14 ? top - 0.065 : top + 0.05)
    const badge = (p: P, r: number) => k.add(new THREE.CylinderGeometry(r, r * 1.05, 0.008, 24).rotateX(Math.PI / 2).scale(1, 0.8, 1), CHROME, onto(p, 0.004)).add(new THREE.CylinderGeometry(r * 0.8, r * 0.8, 0.009, 24).rotateX(Math.PI / 2).scale(1, 0.8, 1), { ...GLOSS, color: 0x15181c }, onto(p, 0.0045)).add(new THREE.BoxGeometry(r * 1.5, r * 0.14, 0.01), CHROME, onto(p, 0.005).multiply(move(0, 0, 0, 0, 0, 0.5)))
    badge(b, 0.038)
    const by = Math.min(s.frame.belt - 0.03, s.plateR + ph / 2 + 0.115), c = on.back(0, by)
    if (!s.bed && c.nz > 0.5) badge(c, 0.034)
    if (s.name && !s.bed) { const p = word(s.name, '#c9ced2', { h: 40, weight: 800 }), h = 0.032, w = h * p.aspect, q = on.back(0.4, by - 0.01); k.add(printPlane(p, h), { fx: 'print', color: 0xffffff, rough: 0.2, metal: 0.8 }, onto(q, 0.0025).multiply(move(Math.max(0, w / 2 - 0.1), 0, 0))) }
    // Cover of the towing eye
    const e = on.front(0.42, (s.plateF ?? 0.45) - 0.02), i = onto(e, 0.0008)
    if (s.lamp === 'led' || !s.lamp) for (const [w, h, x, y] of [[0.062, 0.0028, 0, 0.024], [0.062, 0.0028, 0, -0.024], [0.0028, 0.05, 0.031, 0], [0.0028, 0.05, -0.031, 0]]) k.add(new THREE.PlaneGeometry(w, h).translate(x, y, 0), { ...skin, ao: 0.3 }, i)
    // Stickers inside the windscreen
    const y = s.ws[0][1] + 0.09, x = -(s.ws[0][0] - 0.14), p = hit(on.F, [x, y, s.cab.ws(y) + 0.7], [0, 0, -1])
    k.add(printPlane(stamp('permit', 64, 64, (g, w, h) => { g.fillStyle = '#e9ece6'; g.fillRect(0, 0, w, h); g.fillStyle = '#3d7a4a'; g.fillRect(6, 6, w - 12, 18); g.fillStyle = '#555'; for (const q of [32, 40, 48]) g.fillRect(8, q, w - 20, 3) }), 0.06), { fx: 'print', color: 0xffffff, rough: 0.5 }, onto(p, -0.007))
  }
  // Third brake lamp, on a lip or behind the glass; wiper at the back
  if (rw) {
    // On a pickup the back of the cab stands in the middle of the car.
    const rear = (x: number, y: number) => (s.bed ? hit(on.F, [x, y, s.cab.back(y) - 0.4], [0, 0, 1]) : on.back(x, y))
    const y1 = Math.max(...rw.map((p) => p[1])), y0 = Math.min(...rw.map((p) => p[1])), zt = s.cab.back(y1)
    if (s.spoiler) {
      const w = s.rw![1][0] + 0.03, n = near ? 10 : 4, l = s.spoiler
      const rows = [0, 0.35, 0.8, 1, 1.02, 0.8, 0.2].map((t, j) => steps(-1, 1, n).map((u) => { const x = u * w, z = zt - s.cab.bowBack * x * x - 0.09 + t * (l + 0.06) * (1 - u ** 6 * 0.35), p = hit(on.F, [x, s.frame.cabTop, Math.min(z, zt - 0.09 - s.cab.bowBack * x * x)], [0, 1, 0]); return [x, p.y - (j < 4 ? -0.002 + t * t * 0.022 : j === 4 ? 0.036 : 0.045 + (0.8 - t) * 0.03), z] as V3 }))
      k.skin(rows.slice(0, 4), s.paintTop ?? skin, { flip: true }).skin(rows.slice(3, 5), s.paintTop ?? skin, { flip: true }).skin(rows.slice(4), { ...GLOSS, ao: 0.5 }, { flip: true })
      if (near) { const z = Math.max(...rows[4].map((p) => p[2])), y = rows[4][n / 2][1]; k.box(0.3, 0.012, 0.012, 0.003, { fx: 'led', color: 0x8c0a0c, rough: 0.25 }, 0, y + 0.012, z - 0.001) }
    } else if (near) { const p = rear(0, y1 - 0.045); k.boxAt(0.24, 0.016, 0.02, 0.004, { fx: 'led', color: 0x8c0a0c, rough: 0.25 }, onto(p, -0.03)) }
    if (near && s.rearWiper) { const a = on.back(0, y0 + 0.03), b = on.back(0.3, y0 + 0.075); k.boxAt(0.05, 0.035, 0.03, 0.01, TRIM, onto(a, 0.01)).sweep([[0, a.y, a.z + 0.026], [0.14, lerp(a.y, b.y, 0.5), lerp(a.z, b.z, 0.5) + 0.022], [0.3, b.y, b.z + 0.012]], [[-0.008, -0.004], [0.008, -0.004], [0.006, 0.006], [-0.006, 0.006]], TRIM) }
  }
  if (s.fin !== false) { const z = s.cab.back(s.cab.roof(1)) - 0.42, p = on.top(0, z); if (near) k.add(fin(), s.paintTop ?? skin, move(0, p.y - 0.004, z)); else k.box(0.03, 0.05, 0.11, 0, s.paintTop ?? skin, 0, p.y + 0.018, z + 0.02) }
  if (s.aerial) { const z = s.cab.ws(s.ws[1][1]) + 0.16, p = on.top(0, z); k.rod([0, p.y, z], [0, p.y + 0.36, z + 0.24], 0.0028, TRIM, 5).rod([0, p.y - 0.004, z], [0, p.y + 0.03, z + 0.02], 0.011, TRIM, 8, 0.007) }
  if (s.rails) k.both((f) => {
    const x = s.cab.side(0) + s.cab.lean(s.cab.roof(0)) - 0.03, z0 = s.frame.cabF + 0.18, z1 = s.frame.cabR + 0.05
    f.sweep(steps(0, 1, near ? 14 : 5).map((t) => { const z = lerp(z0, z1, t), p = on.top(x, z); return [x, p.y + 0.034 * smooth(0, 0.09, t) * smooth(1, 0.91, t), z] as V3 }), [[-0.012, -0.007], [0.012, -0.007], [0.011, 0.006], [-0.011, 0.006]], s.lamp === 'old' ? TRIM : { color: 0x9b9fa2, rough: 0.3, metal: 0.9 })
  })
}

/** Door mirror: a shell on a foot, glass at the back, indicator in front. */
function mirror(f: Form, s: CarSpec, on: Rays, near: boolean, look: Look) {
  const [mz, my] = s.mirror, style = s.mirrorStyle ?? 'round', m = on.side(mz, my), GLASS_: Look = { ...CHROME, rough: 0.04, color: 0xb8bec4 }
  if (style === 'stalk') {
    // Small round mirror on a bent rod
    f.tube([[m.x - 0.01, my - 0.02, mz], [m.x + 0.05, my + 0.02, mz - 0.01], [m.x + 0.1, my + 0.09, mz - 0.01]], 0.005, CHROME, 6, 6).ball(0.055, look, m.x + 0.11, my + 0.12, mz, 1.05, 0.8, 0.32, 16).add(new THREE.CircleGeometry(0.05, near ? 18 : 8).scale(1.05, 0.8, 1), GLASS_, move(m.x + 0.11, my + 0.12, mz + 0.0165))
    return
  }
  const box = style === 'box', x = m.x + (box ? 0.115 : 0.108), y = my + (box ? 0.075 : 0.064), at = move(x, y, mz, 0, -0.12, 0), size: V3 = box ? [0.092, 0.075, 0.07] : [0.1, 0.068, 0.078]
  f.sweep([[m.x - 0.02, my - 0.008, mz + 0.03], [m.x + 0.03, my - 0.006, mz + 0.022], [x - 0.03, my + 0.012, mz + 0.012]], [[-0.03, -0.011], [0.03, -0.009], [0.03, 0.009], [-0.03, 0.011]], GLOSS)
  // Painted cap over a black lower half with its rim round the glass
  f.add(mirrorShell(near ? 11 : 5, size, box), look, at).add(mirrorShell(near ? 11 : 5, [size[0] * 1.012, size[1] * 0.99, size[2] * 0.72], box, 0.02), TRIM, at).add(mirrorShell(near ? 9 : 5, size, box, 0, true), GLASS_, at)
  if (near && !box) f.sweep(steps(0.1, 0.92, 5).map((t) => { const p = at.elements, u = t * 0.092, w = -Math.sqrt(1 - t ** 3.2) * 0.079; return [p[0] * u + p[8] * w + p[12], y - 0.004, p[2] * u + p[10] * w + p[14]] as V3 }), [[-0.003, -0.0035], [0.003, -0.0035], [0.003, 0.0035], [-0.003, 0.0035]], { color: 0xb0560f, rough: 0.2, fx: 'lens' }, { cap: false })
}
/** Half ellipsoid towards -z, squarer than an ellipse; `glass` gives the flat back. */
function mirrorShell(seg: number, [w, h, d]: V3, box: boolean, back = 0, glass = false) {
  const g = glass ? new THREE.CircleGeometry(1, seg * 2) : new THREE.SphereGeometry(1, seg * 2, Math.round(seg * 0.6), 0, Math.PI * 2, 0, Math.PI / 2 + 0.28).rotateX(-Math.PI / 2)
  const p = g.attributes.position, e = box ? 7 : 3
  for (let i = 0; i < p.count; i++) {
    const x0 = p.getX(i), y0 = p.getY(i), z = glass ? 0.2 : p.getZ(i), a = Math.atan2(y0, x0), r = Math.hypot(x0, y0), f = (Math.abs(Math.cos(a)) ** e + Math.abs(Math.sin(a)) ** e) ** (-1 / e), x = Math.cos(a) * r * f, y = Math.sin(a) * r * f
    p.setXYZ(i, x * (glass ? w * 0.88 : w), y * (glass ? h * 0.86 : h) * (1 - x * 0.12), z * d * (z < 0 ? 1 : 0.7) + back)
  }
  g.computeVertexNormals()
  return g
}
function fin() {
  const s = new THREE.Shape([[0.075, 0], [-0.075, 0], [-0.02, 0.028], [0.035, 0.058], [0.06, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)))
  return new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.012, bevelSegments: 1 }).rotateY(-Math.PI / 2).translate(0.006, 0, 0)
}

/** Cushion: a ball pulled out into a soft box. */
export function pillow(w: number, h: number, d: number, seg: number) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.55)), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], n = (Math.abs(v[0]) ** 4 + Math.abs(v[1]) ** 4 + Math.abs(v[2]) ** 4) ** -0.25; p.setXYZ(i, (v[0] * n * w) / 2, (v[1] * n * h) / 2, (v[2] * n * d) / 2) }
  g.computeVertexNormals()
  return g
}

/** What one sees through the glass. */
export function cabin(k: Form, s: CarSpec, on: Rays, near: boolean) {
  const W = s.width, belt = s.frame.belt, z0 = s.cab.ws(belt) + 0.12, z1 = s.cab.back(belt) - 0.28, floor = 0.3
  const card: Look = { color: 0x3a3a3b, rough: 0.85, ao: 0.6 }, seat: Look = { fx: 'cloth', rough: 0.92, ao: 0.7, ...(s.seatLook ?? { color: 0x35373b }) }, edge: Look = { ...seat, color: new THREE.Color(seat.color ?? 0x35373b).multiplyScalar(0.55).getHex() }
  const zs = steps(z0, z1, near ? 8 : 3)
  // Tub: door cards with a brighter band and a rest for the arm, floor, and a shelf at the back.
  k.both((f) => {
    f.skin([[belt - 0.01, 0.012], [belt - 0.12, 0.05], [0.62, 0.09], [floor, 0.09]].map(([y, d]) => zs.map((z) => [Math.min(on.side(z, y).x, on.side(z, belt).x + 0.01) - d, y, z] as V3)), card)
    if (near) for (const z of s.seats.slice(0, s.doors.length)) { const x = on.side(z, belt - 0.16).x - 0.085; f.box(0.07, 0.05, 0.5, 0.02, { ...card, color: 0x4a4b4d }, x, belt - 0.19, z - 0.02) }
  })
  k.box(W - 0.2, 0.02, z1 - z0, 0, { ...card, ao: 0.25 }, 0, floor, (z0 + z1) / 2)
  const back = s.seats[s.seats.length - 1] + 0.42, room = (z: number, less: number) => Math.min(W - less, 2 * (s.cab.flush ? W : s.cab.side(z)) - 0.1)
  if (z1 > back) k.box(room(z1 - 0.1, 0.26), 0.03, z1 - back, 0, { ...card, ao: 0.7 }, 0, belt - 0.07, (z1 + back) / 2)
  // Dashboard with a hood over the dials, a screen, vents
  const d0 = z0 - 0.12, x = (rightHandDrive() || s.rhd ? 1 : -1) * W * 0.205, DASH: Look = { color: 0x26272a, rough: 0.82, ao: 0.8 }
  k.box(room(d0 + 0.1, 0.3), 0.2, 0.42, near ? 0.07 : 0.05, DASH, 0, belt - 0.12, d0 + 0.2)
  if (near) {
    k.box(0.34, 0.07, 0.16, 0.03, { ...DASH, color: 0x1d1e20 }, x, belt, d0 + 0.32).box(0.27, 0.05, 0.004, 0, { color: 0x0a1418, rough: 0.1, glow: 0.05 }, x, belt - 0.005, d0 + 0.402, -0.2)
    k.box(room(d0, 0.44) - 0.06, 0.012, 0.03, 0.003, { color: 0x111214, rough: 0.9, ao: 0.6 }, 0, belt - 0.017, d0 + 0.05)
    k.box(0.25, 0.15, 0.016, 0.004, { color: 0x07090b, rough: 0.08, ao: 0.8 }, 0, belt - (s.lamp === 'old' ? 0.07 : -0.03), d0 + 0.4, -0.15)
    k.box(0.16, 0.2, 0.62, 0.03, DASH, 0, belt - 0.42, s.seats[0] - 0.02).rod([0, belt - 0.33, s.seats[0] - 0.24], [0, belt - 0.24, s.seats[0] - 0.22], 0.016, TRIM, 8, 0.021, false)
  }
  // Keep the upright driving position in the older cabins. In modern ones the
  // front row follows the backrest, with the column extended on deep dashboards.
  const modern = s.lamp !== 'old' && s.lamp !== 'round' && !(s.lamp === 'halogen' && s.handle === 'flap')
  const rake = 0.24, slope = modern ? Math.tan(rake) : 0
  const wheelZ = modern ? Math.max(d0 + 0.53, s.seats[0] - 0.48) : d0 + 0.53
  const wheel = move(x, belt - 0.05, wheelZ, 0.42), RIM: Look = { color: 0x1d1d1f, rough: 0.5, ao: 0.9 }
  k.joint(wheel, () => {
    k.add(new THREE.TorusGeometry(0.182, 0.0155, near ? 7 : 3, near ? 30 : 10), RIM, wheel)
    if (near) k.boxAt(0.13, 0.1, 0.05, 0.02, RIM, wheel).boxAt(0.35, 0.03, 0.016, 0.006, RIM, wheel).boxAt(0.03, 0.17, 0.016, 0.006, RIM, wheel.clone().multiply(move(0, -0.09, 0)))
  })
  const driverZ = s.seats[0] + (modern ? 0.095 : 0)
  const ceiling = (sx: number, z: number) => hit(on.F, [sx, belt, z], [0, 1, 0]).y
  driver(k, x, belt - 0.35, driverZ, ceiling(x, driverZ + (modern ? 0.045 : 0)), wheel, 0.182, undefined, slope)
  s.seats.forEach((z, row) => {
    const h = belt - 0.38, last = row === s.seats.length - 1 && row > 0
    for (const sx of last && s.seats.length === 2 ? [-0.235 * W, 0, 0.235 * W] : [-0.205 * W, 0.205 * W]) {
      if (row || Math.sign(sx) !== Math.sign(x)) {
        const front = !row && modern, passengerZ = z + (front ? 0.12 : 0)
        const kind = !row ? 'front' : !sx ? 'middle' : s.taxi ? 'taxi' : 'window'
        passenger(k, sx, h + 0.03, passengerZ, ceiling(sx, passengerZ + (front ? 0.04 : 0.09)), kind, undefined, front ? slope : 0)
      }
      const wide = 0.5 * Math.min(1, W / 1.75) * (row ? 0.88 : 1)
      const pad = (w: number, d: number, e: number, m: THREE.Matrix4, l = seat) => k.add(pillow(w, d, e, near ? (row ? 7 : 9) : 5), l, m)
      if (near || !row) pad(wide, 0.18, 0.54, move(sx, h - 0.06, z))
      pad(wide, 0.68, 0.17, move(sx, h + 0.27, z + 0.28, rake))
      if (near && !row) for (const e of [-1, 1]) { pad(0.1, 0.14, 0.46, move(sx + e * wide * 0.42, h + 0.01, z), edge); pad(0.1, 0.5, 0.2, move(sx + e * wide * 0.42, h + 0.23, z + 0.25, rake), edge) }
      // Head restraints only where they fit under the roof.
      const roof = hit(on.F, [sx, h, z + 0.42], [0, 1, 0]).y
      if (roof < h + 0.79 || (row && z + 0.45 > s.cab.back(h + 0.7) - 0.08)) continue
      pad(wide * 0.54, 0.19, 0.11, move(sx, h + 0.665, z + 0.37, 0.18))
      if (near) k.rod([sx - 0.05, h + 0.52, z + 0.345], [sx - 0.05, h + 0.62, z + 0.365], 0.006, CHROME, 5).rod([sx + 0.05, h + 0.52, z + 0.345], [sx + 0.05, h + 0.62, z + 0.365], 0.006, CHROME, 5)
    }
  })
  if (near) {
    const y = s.ws[1][1], z = s.cab.ws(y - 0.075)
    k.box(0.24, 0.065, 0.02, 0.01, { color: 0x111213, rough: 0.4, ao: 0.7 }, 0, y - 0.075, z + 0.09, 0.1).both((f) => {
      f.box(s.ws[1][0] * 0.68, 0.13, 0.014, 0.005, { color: 0x8b887f, rough: 0.9, ao: 0.45 }, s.ws[1][0] * 0.56, y - 0.02, s.cab.ws(y - 0.02) + s.cab.bow * 0.11 + 0.12, 1.1)
      // Belts hang beside the front seats
      const p = on.side(s.seats[0] + 0.3, belt + 0.2); f.sweep([[p.x - 0.06, belt + 0.28, s.seats[0] + 0.32], [p.x - 0.09, belt - 0.2, s.seats[0] + 0.3]], [[-0.022, -0.001], [0.022, -0.001], [0.022, 0.001], [-0.022, 0.001]], { color: 0x3b3c3e, rough: 0.8, ao: 0.6 }, { up: [1, 0, 0], cap: false })
    })
  }
}
