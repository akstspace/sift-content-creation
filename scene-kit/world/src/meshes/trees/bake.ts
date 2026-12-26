import * as THREE from 'three'
import { env } from '../../world/materials'
import { LIN, WALL_AT, enc, leaf as wall, small } from './pictures'

/**
 * Pictures of whole trees for the distance, painted on the CPU from the very leaves that stand closer by, so that shape
 * and colour stay the same. A slot is half a layer of 512 x 576: the tree from four sides (128 x 192 each) and below,
 * at half that size, the facets: the direction a leaf faces in the picture plane, and how much sky it sees. The
 * light is worked out while drawing.
 */
const SIDE = 512, SLOT = 288, W = 128, H = 192
/** A slot takes 0.75 MB with mipmaps, so this is 15 MB in all. After that the shapes of one kind share. */
const SLOTS = 20, START = 4

let store = new Uint8Array(0), depth = 0, used = 0
export const baked = { uBake: { value: null as THREE.DataArrayTexture | null } }
function room(slots: number) {
  const want = Math.ceil(slots / 2)
  if (want <= depth) return
  depth = Math.min(SLOTS / 2, Math.max(START, Math.ceil(want / 4) * 4))
  const next = new Uint8Array(SIDE * SLOT * 8 * depth)
  next.set(store); store = next
  baked.uBake.value?.dispose()
  const t = new THREE.DataArrayTexture(store, SIDE, SLOT * 2, depth)
  t.colorSpace = THREE.SRGBColorSpace
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.onUpdate = () => { live = true }
  live = false
  baked.uBake.value = t
}
/** Whether the texture is on the GPU: only then is it enough to send one layer. */
let live = false
function changed(slot: number) { const t = baked.uBake.value!; if (live) t.addLayerUpdate(slot >> 1); t.needsUpdate = true }

/* ------------------------------------------------------------ painting */

type XYZ = [number, number, number]
const ramp = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const noise = (env.uNoise.value as THREE.DataTexture).image.data as Uint8Array, tilt = 2.4
class Print {
  readonly w: number; readonly h: number
  private c: Float32Array; private f: Float32Array; private z: Float32Array
  /** Twice the wanted size, for smooth edges */
  constructor(readonly tw: number, readonly th: number) { this.w = tw * 2; this.h = th * 2; const n = this.w * this.h; this.c = new Float32Array(n * 3); this.f = new Float32Array(n * 3); this.z = new Float32Array(n) }

  /** Draw a geometry seen from azimuth `turn` without perspective. `foot` is the height of the lower side, `wide` and `tall` are metres. */
  draw(g: THREE.BufferGeometry, turn: number, foot: number, wide: number, tall: number) {
    const { w, h } = this, kx = w / wide, ky = h / tall, R: XYZ = [Math.cos(turn), 0, -Math.sin(turn)], T: XYZ = [Math.sin(turn), 0, Math.cos(turn)]
    const at = (n: string) => g.getAttribute(n).array as Float32Array, pos = at('position'), nor = at('normal') as unknown as Int8Array, tint = at('tint') as unknown as Uint16Array, uv = at('uv'), mat = at('mat'), sway = at('sway') as unknown as Uint16Array, idx = g.index!.array, n = mat.length
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), S = small.size
    for (let i = 0; i < n; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; X[i] = (x * R[0] + z * R[2]) * kx + w / 2; Y[i] = h - (pos[i * 3 + 1] - foot) * ky; Z[i] = x * T[0] + z * T[2] }
    this.z.fill(-1e9)
    // Nearest first, so that most of what is hidden is never painted
    const order = new Uint32Array(idx.length / 3), near = new Float32Array(order.length)
    for (let i = 0; i < order.length; i++) { order[i] = i; near[i] = Z[idx[i * 3]] + Z[idx[i * 3 + 1]] + Z[idx[i * 3 + 2]] }
    order.sort((a, b) => near[b] - near[a])
    for (const o of order) {
      const q = o * 3, a = idx[q], b = idx[q + 1], c = idx[q + 2], m = mat[a], leaf = m < 63.5
      if (m > 255.5 || m % 1 > .1) continue
      const dx1 = X[b] - X[a], dy1 = Y[b] - Y[a], dx2 = X[c] - X[a], dy2 = Y[c] - Y[a], det = dx1 * dy2 - dx2 * dy1
      if (Math.abs(det) < 0.05) continue
      // The side that faces us
      const A = a * 3, B = b * 3, C = c * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2]
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      const L = Math.hypot(nx, ny, nz) || 1
      let away = (nx * T[0] + nz * T[2]) / L
      const k = away < 0 ? -1 / L : 1 / L
      away = Math.abs(away); nx *= k; ny *= k; nz *= k
      if (leaf && away < 0.08) continue
      // Seen from its edge a card shrinks away, just as in the shader.
      const t = Math.min(1, (away + 0.02) / 0.54), need = leaf ? Math.min(250, 127.5 / (t * t * (3 - 2 * t) * 1.04)) : 0
      const up = leaf ? (nx * (nor[a * 4] + nor[c * 4]) + ny * (nor[a * 4 + 1] + nor[c * 4 + 1]) + nz * (nor[a * 4 + 2] + nor[c * 4 + 2])) / 254 : 1
      if (leaf) { nx = nx * 0.6 + (nor[a * 4] + nor[c * 4]) / 254 * 0.6; ny = ny * 0.6 + (nor[a * 4 + 1] + nor[c * 4 + 1]) / 254 * 0.6; nz = nz * 0.6 + (nor[a * 4 + 2] + nor[c * 4 + 2]) / 254 * 0.6; const e = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= e; ny *= e; nz *= e }
      // The mip level with about one texel per pixel; bark from its smallest picture
      let l = 0, layer = m, su = 1, sv = 1
      if (leaf) l = Math.round(0.5 * Math.log2(Math.max(1, Math.abs((uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) - (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1])) * S * S / Math.abs(det))))
      else if (m < 127.5) { layer = m - 64 + WALL_AT; l = Math.log2(S) - 5; const e = wall.uWall.value[m - 64]; su = e.x; sv = e.y } else layer = -1
      while (l < small.levels.length - 1 && !small.levels[l]?.length) l++
      this.tri(X, Y, Z, uv, tint, a, b, c, det, layer, l, need, su, sv, nx * R[0] + nz * R[2], ny, leaf ? up : 9, (sway[a * 4] / 65535) * 3.7)
    }
  }
  private tri(X: Float32Array, Y: Float32Array, Z: Float32Array, uv: Float32Array, tint: Uint16Array, i: number, j: number, k: number, det: number, layer: number, l: number, need: number, su: number, sv: number, nx: number, ny: number, upper: number, phase: number) {
    const { w, h, c, f, z } = this, x0 = X[i], y0 = Y[i], dx1 = X[j] - x0, dy1 = Y[j] - y0, dx2 = X[k] - x0, dy2 = Y[k] - y0, inv = 1 / det
    const lo = Math.max(0, Math.ceil(Math.min(y0, Y[j], Y[k]) - 0.5)), hi = Math.min(h - 1, Math.floor(Math.max(y0, Y[j], Y[k]) - 0.5)), left = Math.max(0, Math.ceil(Math.min(x0, X[j], X[k]) - 0.5)), end = Math.min(w - 1, Math.floor(Math.max(x0, X[j], X[k]) - 0.5))
    const S = small.size >> l, d = small.levels[l], off = Math.max(0, layer) * S * S * 4
    const u0 = uv[i * 2] * S * su, v0 = uv[i * 2 + 1] * S * sv, du1 = uv[j * 2] * S * su - u0, dv1 = uv[j * 2 + 1] * S * sv - v0, du2 = uv[k * 2] * S * su - u0, dv2 = uv[k * 2 + 1] * S * sv - v0
    const z0 = Z[i], dz1 = Z[j] - z0, dz2 = Z[k] - z0, o0 = i * 4, o1 = j * 4, o2 = k * 4, F = 4 / 65535, G = 1 / 65535
    for (let y = lo; y <= hi; y++) for (let x = left; x <= end; x++) {
      const px = x + 0.5 - x0, py = y + 0.5 - y0, s = (px * dy2 - dx2 * py) * inv, t = (dx1 * py - px * dy1) * inv
      if (s < 0 || t < 0 || s + t > 1) continue
      const o = y * w + x, zz = z0 + dz1 * s + dz2 * t
      if (zz <= z[o]) continue
      let r = 1, e = 1, b = 1
      if (layer >= 0) {
        const m = off + ((((v0 + dv1 * s + dv2 * t) | 0) & (S - 1)) * S + (((u0 + du1 * s + du2 * t) | 0) & (S - 1))) * 4
        if (d[m + 3] < need) continue
        r = LIN[d[m]]; e = LIN[d[m + 1]]; b = LIN[d[m + 2]]
      }
      z[o] = zz
      const g = o * 3, q = 1 - s - t
      r *= F * (tint[o0] * q + tint[o1] * s + tint[o2] * t); e *= F * (tint[o0 + 1] * q + tint[o1 + 1] * s + tint[o2 + 1] * t); b *= F * (tint[o0 + 2] * q + tint[o1 + 2] * s + tint[o2 + 2] * t)
      let tx = nx, ty = ny
      if (upper < 9) {
        // What the shader does to single leaves (material.ts), once and for all
        const n = ((((((v0 + dv1 * s + dv2 * t) / S) * 0.43 + phase) * 256) & 255) * 256 + ((((((u0 + du1 * s + du2 * t) / S) * 0.43 + phase) * 256) & 255))) * 4, vr = noise[n] / 255 - 0.5, vg = noise[n + 1] / 255 - 0.5, vb = noise[n + 2] / 255 - 0.5
        const green = ramp(-0.02, 0.03, e - Math.max(r, b)), top = ramp(-0.3, 0.2, upper + vr * 0.8), grey = r * 0.3 + e * 0.6 + b * 0.1, keep = 0.98 + (0.66 + 0.22 * top - 0.98) * green, k = (1.14 - 0.14 * top) * (1 + vr * 0.6), y = green * Math.min(1, Math.max(0, vg * 2.4 + 0.1))
        r = (grey + (r - grey) * keep) * k * (1 + 0.42 * y); e = (grey + (e - grey) * keep) * k * (1 + 0.1 * y); b = (grey + (b - grey) * keep) * k * (1 - 0.4 * y)
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) + vb * tilt, L = 1 / Math.hypot((tx += vr * tilt), (ty += vg * tilt), nz); tx *= L; ty *= L
      }
      c[g] = r; c[g + 1] = e; c[g + 2] = b
      // Carry wood as negative sky until resolve, so it can have its own transmission mask.
      f[g] = tx; f[g + 1] = ty; f[g + 2] = (upper < 9 ? G : -G) * (tint[o0 + 3] * q + tint[o1 + 3] * s + tint[o2 + 3] * t)
    }
  }

  /** Write the picture at x, y of a slot, and its facets at fx, fy, half as large. */
  save(slot: number, x: number, y: number, fx: number, fy: number) {
    const { tw, th, w, c, f, z } = this, n = tw * th, base = slot * SIDE * SLOT * 4
    // r g b, facet x y, sky, weight
    const px = new Float32Array(n * 7), leaves = new Uint8Array(n)
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const o = (j * tw + i) * 7
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
        const s = (j * 2 + b) * w + i * 2 + a
        if (z[s] < -1e8) continue
        const g = s * 3
        if (f[g + 2] >= 0) leaves[o / 7]++
        px[o] += c[g]; px[o + 1] += c[g + 1]; px[o + 2] += c[g + 2]; px[o + 3] += f[g]; px[o + 4] += f[g + 1]; px[o + 5] += Math.abs(f[g + 2]); px[o + 6]++
      }
    }
    // Empty texels take the colour of the nearest leaves, or mipmaps would mix in black.
    const levels: { d: Float32Array; w: number; h: number }[] = [{ d: px, w: tw, h: th }]
    for (let at = levels[0]; at.w > 1 || at.h > 1; ) {
      const W = Math.max(1, at.w >> 1), H = Math.max(1, at.h >> 1), d = new Float32Array(W * H * 7)
      for (let j = 0; j < at.h; j++) for (let i = 0; i < at.w; i++) { const s = (j * at.w + i) * 7, t = (Math.min(H - 1, j >> 1) * W + Math.min(W - 1, i >> 1)) * 7; for (let k = 0; k < 7; k++) d[t + k] += at.d[s + k] }
      levels.push((at = { d, w: W, h: H }))
    }
    for (let l = levels.length - 1; l >= 0; l--) {
      const at = levels[l], up = levels[l + 1]
      for (let j = 0; j < at.h; j++) for (let i = 0; i < at.w; i++) {
        const s = (j * at.w + i) * 7, m = at.d[s + 6]
        if (m > 0) for (let k = 0; k < 6; k++) at.d[s + k] /= m
        else if (up) { const t = (Math.min(up.h - 1, j >> 1) * up.w + Math.min(up.w - 1, i >> 1)) * 7; for (let k = 0; k < 6; k++) at.d[s + k] = up.d[t + k] }
      }
    }
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const o = (j * tw + i) * 7, q = base + ((y + j) * SIDE + x + i) * 4
      store[q] = enc(px[o]); store[q + 1] = enc(px[o + 1]); store[q + 2] = enc(px[o + 2])
      store[q + 3] = i < 2 || j < 2 || i > tw - 3 || j > th - 3 ? 0 : Math.round(px[o + 6] * 63.75)
    }
    const st = 2
    for (let j = 0; j < th / st; j++) for (let i = 0; i < tw / st; i++) {
      let a = 0, b = 0, s = 0, k = 0, green = 0
      for (let v = 0; v < st; v++) for (let u = 0; u < st; u++) {
        const index = (j * st + v) * tw + i * st + u, o = index * 7, g = px[o + 6] || .01
        a += px[o + 3] * g; b += px[o + 4] * g; s += px[o + 5] * g; k += g; green += leaves[index]
      }
      const q = base + ((fy + j) * SIDE + fx + i) * 4
      store[q] = enc((a / k) * 0.5 + 0.5); store[q + 1] = enc((b / k) * 0.5 + 0.5); store[q + 2] = enc(s / k); store[q + 3] = Math.round(255 * green / k)
    }
  }
}

let paper: Print | undefined
interface Taken { kind: string; slot: number; users: THREE.BufferGeometry[] }
const taken: Taken[] = []
/** `mat` of a geometry points at a slot; change it when the slot goes to somebody else. */
const point = (g: THREE.BufferGeometry, from: number, to: number) => { const m = g.getAttribute('mat') as THREE.BufferAttribute; for (let i = 0; i < m.count; i++) if (m.getX(i) === 256 + from) m.setX(i, 256 + to); m.needsUpdate = true }
/** Paint a tree from four sides, 45 degrees apart; the other four are the same pictures mirrored. `users` are the geometries that show it. */
export function bakeTree(kind: string, from: THREE.BufferGeometry, wide: number, tall: number, foot: number, user: (slot: number) => THREE.BufferGeometry): THREE.BufferGeometry {
  let slot = -1
  if (taken.length < SLOTS) slot = used++
  else {
    // Full: a kind with several shapes gives one up. Those who showed it now show its sister.
    const twin = taken.find((t) => taken.some((o) => o !== t && o.kind === t.kind))
    const heir = twin && taken.find((o) => o !== twin && o.kind === twin.kind)
    if (!twin || !heir) { const t = taken.find((o) => o.kind === kind) ?? taken[0], g = user(t.slot); t.users.push(g); return g }
    for (const g of twin.users) { point(g, twin.slot, heir.slot); heir.users.push(g) }
    taken.splice(taken.indexOf(twin), 1); slot = twin.slot
  }
  room(used)
  const g = user(slot)
  taken.push({ kind, slot, users: [g] })
  todo.push(() => {
    const p = (paper ??= new Print(W, H))
    for (let i = 0; i < 4; i++) {
      p.draw(from, (i * Math.PI) / 4, foot, wide, tall)
      p.save(slot, i * W, 0, (i * W) / 2, H)
    }
    changed(slot)
  })
  if (todo.length === 1) setTimeout(work)
  return g
}
/** Painting takes some 50 ms, so it happens one tree at a time between frames; a tree in the distance shows up a moment later. */
const todo: (() => void)[] = []
function work() { todo[0]?.(); todo.shift(); if (todo.length) setTimeout(work) }
/** Paint everything that is waiting, now */
export function finishBakes() { while (todo.length) todo.shift()!() }
/** For the lab: slots in use, and megabytes on the GPU with mipmaps */
export const bakeUse = () => ({ slots: used, trees: taken.length, mb: +((depth * SIDE * SLOT * 2 * 4 * 4) / 3 / 2 ** 20).toFixed(1) })
