// Façade coordinates: x runs along a wall, its outside is -z. Lengths in metres.
import { TAU, move, rect, round, pointed } from './build.mjs'

export const chalk = ['plain', 0xedece4], silver = ['smooth', 0xc3cdd2], iron = ['metal', 0x87989d], brass = ['gold', 0xffc448]
export const sky = ['glass', 0x6495a9], ink = ['glass', 0x273945], shade = ['dark', 0x231e21], ivory = ['ashlar', 0xebe0cb], limestone = ['ashlar', 0xc9bb9e]
export const sides = [-1, 1], mix = (a, c, t) => a + (c - a) * t
export const series = (n, f) => Array.from({ length: n }, (_, i) => f(i, i / n))
export const row = (n, pitch, f) => { for (let k = 0; k < n; k++) f((k - (n - 1) / 2) * pitch, k) }
export const polar = (a, r, y) => [Math.sin(a) * r, y, -Math.cos(a) * r]
export const disk = (b, s, y, r, h, n = 32) => b.post(s, 0, y, 0, r, r, h, n)
export const walls = (b, w, d, f) => b.ring(4, i => b.at(0, 0, -(i % 2 ? w : d) / 2, 0, () => f(i % 2 ? d : w, i)))
export function plinth(b, s, y, w, d, h, n = 3, inset = 0.3) {
  for (let i = 0; i < n; i++) b.box(s, 0, y + i * h / n, 0, w - i * inset * 2, h / n, d - i * inset * 2)
}
// Arch back, projecting archivolt, and optional muntins. The darker pane sits inside the reveal.
export function light(b, x, y, w, h, rim, shape = round, pane = ink, bars = 0, t = w * 0.09) {
  const hole = move(shape(w, h), x, y)
  b.slab(pane, hole, 0.12, -0.035)
  const sill = Math.min(t, Math.max(0.01, y))
  b.slab(rim, move(shape(w + 2 * t, h + sill + t), x, y - sill), t + 0.14, -0.5 * t, [hole])
  if (bars) {
    const H = shape === rect ? h : h - w * (shape === pointed ? 0.82 : 0.49)
    row(bars, w / (bars + 1), a => b.box(rim, x + a, y, -0.12, t * 0.57, bars === 1 ? h : H, 0.16))
    b.box(rim, x, y + H * 0.76, -0.12, w, t * 0.56, 0.16)
  }
}
// The soffit is part of the continuous outline; no threshold or invisible strip across the opening.
export function pierced(b, s, w, h, d, openings, z = 0, y = 0) {
  const outline = [[-w / 2, 0]]
  for (const [x, width, height, shape = round] of openings) {
    const [left, right, ...head] = move(shape(width, height), x, 0)
    outline.push(left, ...head.reverse(), right)
  }
  b.slab(s, move([...outline, [w / 2, 0], [w / 2, h], [-w / 2, h]], 0, y), d, z)
}
export function arcade(b, s, w, h, n, y = 0, d = 1, shape = round, ratio = 0.76) {
  const holes = []
  row(n, w / n, x => holes.push([x, w / n * ratio, h * 0.88, shape]))
  pierced(b, s, w, h, d, holes, 0, y)
  b.box(s, 0, y + h * 0.94, 0, w + 0.12, h * 0.07, d + 0.42)
}
export function windows(b, x, y, z, w, h, d, pitch, floors, s, rim, shape = rect, pane = ink) {
  b.at(x, y, z, 0, () => {
    b.box(s, 0, 0, 0, w, h, d)
    walls(b, w, d, l => {
      const n = Math.max(1, Math.round(l / pitch)), p = l / n, q = h / floors
      for (let i = 0; i < floors; i++) row(n, p, a => {
        const W = Math.min(p * 0.55, q * 0.55), H = q * 0.64, Y = (i + 0.14) * q
        if (shape !== rect) light(b, a, Y, W, H, rim, shape, pane, 1, W * 0.07)
        else {
          b.box(pane, a, Y, -0.035, W, H, 0.1)
          b.box(rim, a, Y - 0.09, -0.1, W * 1.16, 0.17, 0.32)
          b.box(rim, a, Y, -0.12, 0.1, H, 0.18)
        }
      })
    })
    b.box(rim, 0, h - 0.42, 0, w + 1, 0.42, d + 1)
  })
}
// Continuous mullions and spandrels around a drum. The posts follow the slope of the glass.
export function gallery(b, y, r, h, R = r, rim = silver, pane = ink, n = 32, t = 0.34) {
  b.post(pane, 0, y, 0, r, R, h, n)
  for (const [a, u] of [[y, r], [y + h - t, R]]) disk(b, rim, a, u + t, t, n)
  b.ring(n, () => b.beam(rim, [0, y, -r], [0, y + h, -R], t))
}
export function antenna(b, y, h, r, n = 7, red = ['plain', 0xd24932], white = chalk) {
  for (let i = 0; i < n; i++) {
    const a = r * (1 - 0.85 * i / n), c = i % 2 ? white : red
    b.post(c, 0, y + h * i / n, 0, a, a - 0.85 * r / n, h / n, 12)
    disk(b, c, y + h * i / n, a * 1.19, h * 0.012, 12)
  }
}
export function banded(b, s, y, w, d, h, n, fin = silver, t = 0.42, W = w, D = d) {
  b.taper(s, 0, y, 0, w, d, W, D, h)
  for (let i = 0; i < n; i++) b.box(fin, 0, y + h * (i + 1) / n - t, 0, mix(w, W, (i + 1) / n) + 0.5, t, mix(d, D, (i + 1) / n) + 0.5)
  b.ring(4, i => {
    const [a, c, A, C] = i % 2 ? [d, w, D, W] : [w, d, W, D]
    row(Math.ceil(a / 4) + 1, 1 / Math.ceil(a / 4), x => b.beam(fin, [a * x, y, -c / 2], [A * x, y + h, -C / 2], t * 0.66))
  })
}
export function crossed(b, s, a, c, A, C, t) {
  b.beam(s, a, C, t).beam(s, c, A, t).beam(s, a, c, t * 1.25)
}
export function ribs(b, s, n, r, y, h, t, fn = u => Math.cos(u * TAU / 4)) {
  b.ring(n, () => b.bar(s, series(13, i => [0, y + h * Math.sin(i * TAU / 48), -r * fn(i / 12)]), t, 5))
}
