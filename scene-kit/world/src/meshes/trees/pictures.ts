import * as THREE from 'three'
import meta from '../../textures/plants.json'
import base from '../../textures/base.json'
import { image, type SurfaceMeta } from '../../textures/load'
import { baseUrl, layer as shared, type SurfaceName } from '../../textures/surfaces'
import { COMPOSED, LEAF_IDS, Painter, drawLeaves } from './sprigs'

/**
 * Every plant picture lives in one texture stack: sprays, single leaves cut out of them, sprays put together
 * from those leaves, and barks. Small versions stay in memory, because whole trees for the distance are painted
 * from them (bake.ts).
 */
const quad = (...n: string[]): Cut[] => n.map((id, i) => [id, (i % 2) / 2, (i >> 1) / 2, 0.5, 0.5])
const rows = (...n: string[]): Cut[] => n.map((id, i) => [id, 0, i / n.length, 1, 1 / n.length])
type Cut = [id: string, x: number, y: number, w: number, h: number]
const PAGES: [string, Cut[]][] = [
  ['sprays-a', quad('birch', 'elm', 'ginkgo', 'poplar')],
  ['sprays-b', quad('cherry', 'blossom', 'orange', 'olive')],
  ['sprays-c', quad('ficus', 'acacia', 'trumpet', 'privet')],
  ['sprays-d', quad('spruce', 'spruce-hang', 'cypress', 'stone-pine')],
  ['fronds', rows('frond-date', 'frond-coco', 'frond-dry')],
  ['lawn', rows('lawn-1', 'lawn-2', 'lawn-3', 'lawn-clover')],
  ['wildflowers', quad('daisy', 'dandelion', 'clover', 'buttercup')],
  ['flowers', quad('geranium', 'petunia', 'marigold', 'salvia')],
  ['greens', quad('ivy', 'reeds', 'fern', 'hosta')],
]
/** Pages made here: pictures that share a page, and sprays composed in sprigs.ts */
const BIG: Cut[] = quad('linden', 'plane', 'chestnut', 'oak')
const MADE: Cut[] = [['fan', 0, 0, 0.5, 0.5], ['plumeria', 0.5, 0, 0.5, 0.5], ['banana', 0, 0.5, 1, 0.25], ['candle', 0, 0.75, 0.125, 0.25], ['moss', 0.125, 0.75, 0.25, 0.25], ['bamboo', 0.375, 0.75, 0.25, 0.25], ['gum', 0.625, 0.75, 0.25, 0.25], ['spines', 0.875, 0.75, 0.125, 0.125]]
const WALLS = ['hedge-face', 'bark-birch', 'bark-plane', 'bark-palm', 'bark-cherry', 'bark-pine', 'bark-smooth'] as const
type Wall = (typeof WALLS)[number]
export type Bark = Wall | SurfaceName
const BIG_AT = PAGES.length, LEAF_AT = BIG_AT + 1, MADE_AT = LEAF_AT + 1
export const WALL_AT = MADE_AT + 1
export const LEAF_LAYERS = WALL_AT + WALLS.length

/** One cut-out, trimmed to what is visible. x0..y1 are texture coordinates with y pointing down. */
export interface Cell {
  layer: number; x0: number; y0: number; x1: number; y1: number
  /** Size relative to the width of the whole cell */ w: number; h: number
  /** Where the stem enters: 0 left .. 1 right of the trimmed box */ base: number
  /** The stem comes in from the left side of the picture instead of from below */ turned?: boolean
  /** Average colour, linear */ mean: THREE.Color
}
const cells = new Map<string, Cell>()
export function cell(id: string): Cell {
  const c = cells.get(id)
  if (!c) throw new Error(`No leaf picture "${id}": wait for loadTrees() first`)
  return c
}

/** Mulberry32: small, fast, and the same everywhere. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/* ------------------------------------------------------------ mipmaps */

export const LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
const SRGB = Uint8Array.from({ length: 4097 }, (_, i) => { const v = i / 4096; return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) })
export const enc = (v: number) => SRGB[v >= 1 ? 4096 : v <= 0 ? 0 : (v * 4096 + 0.5) | 0]

let scratch: Float32Array[] = []
/**
 * Builds all mip levels of one picture into `out` (one array per level, `at` is the layer).
 * Leaves must neither thin out nor clot with distance, so alpha is scaled per level until as much of it passes the
 * half-way mark as in the full picture. Colour under see-through texels comes from the nearest leaves, which also
 * replaces the pink fringe the magenta backdrop leaves behind.
 */
function bakeMips(px: Uint8ClampedArray, size: number, out: Uint8Array[], at: number, cut: boolean, clean = false) {
  if (!cut) return bakeSolid(px, size, out, at)
  const n = out.length, hist = new Uint32Array(257)
  // Red, green, blue, weight of the colour, alpha for every texel of every level
  if (!scratch.length) scratch = out.map((_, l) => new Float32Array((size >> l) ** 2 * 5))
  const acc = scratch, first = acc[0]
  for (let i = 0, q = 0, o = 0; i < size * size; i++, q += 4, o += 5) {
    const r = px[q], g = px[q + 1], b = px[q + 2], a = px[q + 3]
    let w = 1
    if (cut) {
      hist[a]++
      const spill = Math.min(r, b) - g, pale = Math.min(r, g, b)
      w = a > 235 ? (!clean && spill > -9 && pale < 175 && Math.abs(r - b) < 64 ? Math.min(1, Math.max(0, -1 - spill) / 8) * Math.min(1, 1 + (pale - 175) / 40) + Math.max(0, (pale - 135) / 40) : 1) : 0
      if (w > 1) w = 1
    }
    first[o] = LIN[r] * w; first[o + 1] = LIN[g] * w; first[o + 2] = LIN[b] * w; first[o + 3] = w; first[o + 4] = a / 255
  }
  for (let l = 1, s = size >> 1; l < n; l++, s >>= 1) {
    const a = acc[l - 1], b = acc[l], W = s * 2
    for (let y = 0, o = 0; y < s; y++) for (let x = 0; x < s; x++, o += 5) {
      const i = (y * 2 * W + x * 2) * 5, j = i + W * 5
      b[o] = (a[i] + a[i + 5] + a[j] + a[j + 5]) * 0.25
      b[o + 1] = (a[i + 1] + a[i + 6] + a[j + 1] + a[j + 6]) * 0.25
      b[o + 2] = (a[i + 2] + a[i + 7] + a[j + 2] + a[j + 7]) * 0.25
      b[o + 3] = (a[i + 3] + a[i + 8] + a[j + 3] + a[j + 8]) * 0.25
      b[o + 4] = (a[i + 4] + a[i + 9] + a[j + 4] + a[j + 9]) * 0.25
    }
  }
  let cover = 0
  for (let i = 128; i < 257; i++) cover += hist[i]
  cover /= size * size
  for (let l = n - 1, s = size >> l; l >= 0; l--, s <<= 1) {
    const a = acc[l], up = acc[l + 1], d = out[l], h = s >> 1, off = at * s * s * 4
    let k = 1
    if (cut && l > 0) {
      hist.fill(0)
      for (let i = 4; i < a.length; i += 5) hist[(a[i] * 255 + 0.5) | 0]++
      let left = cover * s * s, t = 256
      while (t > 1 && left > 0) left -= hist[--t]
      k = Math.min(2.2, Math.max(1, 127.5 / t))
    }
    for (let y = 0, o = 0, q = off; y < s; y++) for (let x = 0; x < s; x++, o += 5, q += 4) {
      const w = a[o + 3]
      if (!l && w === 1) { d[q] = px[q - off]; d[q + 1] = px[q - off + 1]; d[q + 2] = px[q - off + 2]; d[q + 3] = cut ? px[q - off + 3] : 255; continue }
      if (w < 0.999 && up) { // fill in from the coarser level, which is already complete
        const u = ((y >> 1) * h + (x >> 1)) * 5, m = 1 - w
        a[o] += up[u] * m; a[o + 1] += up[u + 1] * m; a[o + 2] += up[u + 2] * m; a[o + 3] = 1
      } else if (w > 0 && w < 0.999) { a[o] /= w; a[o + 1] /= w; a[o + 2] /= w }
      d[q] = enc(a[o]); d[q + 1] = enc(a[o + 1]); d[q + 2] = enc(a[o + 2]); d[q + 3] = cut ? Math.min(255, a[o + 4] * 255 * k + 0.5) : 255
    }
  }
}

/** The same for pictures without holes, which is much less work */
function bakeSolid(px: Uint8ClampedArray, size: number, out: Uint8Array[], at: number) {
  out[0].set(px, at * size * size * 4)
  for (let l = 1, s = size >> 1; l < out.length; l++, s >>= 1) {
    const a = out[l - 1], b = out[l], W = s * 2, from = at * W * W * 4
    for (let y = 0, q = at * s * s * 4; y < s; y++) for (let x = 0; x < s; x++, q += 4) {
      const i = from + (y * 2 * W + x * 2) * 4, j = i + W * 4
      for (let k = 0; k < 3; k++) b[q + k] = enc((LIN[a[i + k]] + LIN[a[i + 4 + k]] + LIN[a[j + k]] + LIN[a[j + 4 + k]]) * 0.25)
      b[q + 3] = 255
    }
  }
}

/** Trim a cell to its visible part and measure it. */
function measure(d: Uint8Array, off: number, size: number, layer: number, [, x, y, w, h]: Cut, aspect: number): Cell {
  const X0 = Math.round(x * size) + 1, X1 = Math.round((x + w) * size) - 1, Y0 = Math.round(y * size) + 1, Y1 = Math.round((y + h) * size) - 1
  let x0 = X1, x1 = X0, y0 = Y1, y1 = Y0, r = 0, g = 0, b = 0, k = 0
  const row = new Uint32Array(size), sum = new Float64Array(size)
  for (let j = Y0; j < Y1; j++) for (let i = X0; i < X1; i++) {
    const q = off + (j * size + i) * 4
    if (d[q + 3] < 110) continue
    row[j]++; sum[j] += i; k++
    r += LIN[d[q]]; g += LIN[d[q + 1]]; b += LIN[d[q + 2]]
    if (i < x0) x0 = i; if (i > x1) x1 = i
    if (j < y0) y0 = j; if (j > y1) y1 = j
  }
  let s = 0, c = 0
  for (let j = y1; j > y1 - size * h * 0.03; j--) { s += sum[j]; c += row[j] }
  x0 -= 1; y0 -= 1; x1 += 2; y1 += 1
  return { layer, x0: x0 / size, y0: y0 / size, x1: x1 / size, y1: y1 / size, w: (x1 - x0) / (w * size), h: (y1 - y0) / (w * size) / aspect, base: c ? (s / c - x0) / (x1 - x0) : 0.5, mean: new THREE.Color(r / k, g / k, b / k) }
}

/* -------------------------------------------------------------- barks */

/** Smooth noise that repeats after `n` cells, 0..1 */
export function lattice(seed: number, nx: number, ny: number) {
  const r = rng(seed), g = Float32Array.from({ length: nx * ny }, r)
  return (u: number, v: number) => {
    const x = (u - Math.floor(u)) * nx, y = (v - Math.floor(v)) * ny, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b)
    const i1 = (i + 1) % nx, j0 = (j % ny) * nx, j1 = ((j + 1) % ny) * nx
    return (g[(i % nx) + j0] * (1 - s) + g[i1 + j0] * s) * (1 - t) + (g[(i % nx) + j1] * (1 - s) + g[i1 + j1] * s) * t
  }
}
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

/** Random cells that repeat: gives the distance to the nearest border and two numbers that belong to the cell */
function cells2(seed: number, nx: number, ny: number) {
  const r = rng(seed), px = Float32Array.from({ length: nx * ny }, () => 0.12 + 0.76 * r()), py = Float32Array.from({ length: nx * ny }, () => 0.1 + 0.8 * r()), tone = Float32Array.from({ length: nx * ny }, r)
  return (u: number, v: number, out: number[]) => {
    const x = (u - Math.floor(u)) * nx, y = (v - Math.floor(v)) * ny, cx = Math.floor(x), cy = Math.floor(y)
    let f1 = 9, f2 = 9, who = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = ((cx + a + nx) % nx) + ((cy + b + ny) % ny) * nx, dx = cx + a + px[k] - x, dy = (cy + b + py[k] - y) * 0.9, e = Math.sqrt(dx * dx + dy * dy)
      if (e < f1) { f2 = f1; f1 = e; who = k } else if (e < f2) f2 = e
    }
    out[0] = f2 - f1; out[1] = tone[who]; out[2] = who
  }
}

/** Barks without a picture of their own. Drawn at half size: they are soft enough. */
const PAINTED: Partial<Record<Wall, (d: Uint8ClampedArray, N: number, birch: () => Uint8ClampedArray) => void>> = {
  /** Cherry is birch the other way round: dark satin with pale corky lines */
  'bark-cherry'(d, N, birch) {
    const b = birch(), broad = lattice(5, 5, 7), fine = lattice(6, 90, 24)
    for (let i = 0; i < N * N; i++) {
      const q = i * 4, u = (i % N) / N, v = Math.floor(i / N) / N, l = 1 - (b[q] * 0.3 + b[q + 1] * 0.6 + b[q + 2] * 0.1) / 255, line = step(0.27, 0.6, l), k = 0.72 + 0.34 * broad(u, v) + 0.2 * (fine(u, v) - 0.5)
      d[q] = (112 + 62 * line) * k; d[q + 1] = (93 + 50 * line) * k; d[q + 2] = (86 + 36 * line) * k; d[q + 3] = 255
    }
  },
  /** Pine: long plates with ragged cracks between them, each built of many thin scales, grey ones and fresh orange ones */
  'bark-pine'(d, N) {
    const wx = lattice(3, 10, 6), wy = lattice(4, 10, 6), deep = lattice(11, 40, 26), rag = lattice(12, 110, 80), grit = lattice(9, 128, 128), broad = lattice(13, 5, 4), plates = cells2(77, 6, 3), scales = cells2(78, 17, 15), P = [0, 0, 0], S = [0, 0, 0]
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, ax = (deep(u, v) - 0.5) * 0.034 + (rag(u, v) - 0.5) * 0.011, ay = (deep(v, u) - 0.5) * 0.05 + (rag(v, u) - 0.5) * 0.014
      plates(u + (wx(u, v) - 0.5) * 0.1 + ax, v + (wy(u, v) - 0.5) * 0.12 + ay, P); scales(u + ax * 0.9, v + ay * 0.8, S)
      const crack = step(0.01, 0.1 + 0.16 * wy(v, u), P[0]), lift = step(0, 0.16, S[0]), warm = Math.min(1, Math.max(0, S[1] * 1.5 - 0.72 + (broad(u, v) - 0.5) * 0.9)) * crack, q = (j * N + i) * 4
      const k = (0.4 + 0.6 * crack) * (0.8 + 0.2 * lift) * (0.84 + 0.24 * S[1] + 0.12 * P[1]) * (0.88 + 0.24 * grit(u, v))
      d[q] = (150 + 26 * warm) * k; d[q + 1] = (132 - 6 * warm) * k; d[q + 2] = (118 - 30 * warm) * k; d[q + 3] = 255
    }
  },
  /** Beech, fig and most young wood: grey skin, faint wrinkles across, pale lichen, now and then an eye */
  'bark-smooth'(d, N) {
    const broad = lattice(21, 4, 5), mid = lattice(22, 11, 17), wrinkle = lattice(23, 10, 110), fine = lattice(24, 120, 160), spot = lattice(25, 15, 19), r = rng(26)
    const eyes = Array.from({ length: 5 }, () => [r(), r(), 0.025 + 0.03 * r()])
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, lichen = step(0.72, 0.86, spot(u, v) * 0.72 + mid(v, u) * 0.28 + 0.24 * (fine(v, u) - 0.5)), q = (j * N + i) * 4
      let k = 0.8 + 0.26 * broad(u, v) + 0.16 * (mid(u, v) - 0.5) - 0.2 * step(0.6, 0.95, wrinkle(u, v)) * step(0.35, 0.7, mid(u, v)) + 0.12 * (fine(u, v) - 0.5)
      for (const [ex, ey, s] of eyes) { const a = Math.abs(((u - ex + 1.5) % 1) - 0.5) / s, b = (((v - ey + 1.5) % 1) - 0.5) / (s * 0.42), e = Math.abs(b - 0.9 * Math.max(0, 1 - a * a) + (b > 0 ? 0 : 0.9)); if (a < 1.5) k *= 1 - 0.45 * Math.exp(-e * e * 14) * step(1.5, 0.7, a) }
      d[q] = (142 + 26 * lichen) * k; d[q + 1] = (138 + 29 * lichen) * k; d[q + 2] = (128 + 22 * lichen) * k; d[q + 3] = 255
    }
  },
}

/** A seamless second skin for close branches. RG holds signed slopes, B the lichen
 * cover and A the occlusion in little fissures. One repeat is roughly 60 cm. */
export function barkDetail() {
  const n = 256, heights = new Float32Array(n * n), pixels = new Uint8Array(n * n * 4)
  const patch = lattice(331, 7, 9), edge = lattice(332, 32, 29), fleck = lattice(333, 96, 94)
  const grain = lattice(334, 72, 18), hairs = lattice(335, 125, 45), warp = lattice(336, 11, 8)
  const plates = cells2(337, 21, 6), plate = [0, 0, 0]
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n, v = Math.floor(i / n) / n, noise = fleck(u, v) - .5
    const x = u + .045 * (warp(u, v) - .5) + .004 * noise
    const growth = step(.64, .75, .6 * patch(u, v) + .4 * edge(x, v) + .32 * noise)
    const split = step(.55, .87, .7 * grain(x, v) + .3 * hairs(x, v))
    // Long broken seams stay legible after the hairline cracks have filtered out.
    plates(x, v + .045 * (edge(u, v) - .5), plate)
    const seam = (1 - step(.02, .19, plate[0])) * (.4 + .6 * warp(v, u))
    heights[i] = .42 * growth - .58 * split + .16 * noise - .68 * seam
    pixels[4 * i + 2] = 255 * growth
    pixels[4 * i + 3] = 255 * (.96 - .3 * split + .08 * noise) * (1 - .62 * seam)
  }
  const at = (x: number, y: number) => heights[((y + n) % n) * n + (x + n) % n]
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = 4 * (y * n + x)
    pixels[q] = Math.round(127.5 + 76 * (at(x - 1, y) - at(x + 1, y)))
    pixels[q + 1] = Math.round(127.5 + 76 * (at(x, y - 1) - at(x, y + 1)))
  }
  const map = new THREE.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.magFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

/* ------------------------------------------------------------ loading */

const urls = import.meta.glob('../../textures/plants/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>
const url = (n: string) => urls[`../../textures/plants/${n}.webp`]
const M = meta as unknown as Record<string, SurfaceMeta & { aspect?: number }>
/** Width and height of a bark picture in metres, and its average colour */
const WALL: Record<Wall, { m: [number, number]; mean: [number, number, number] }> = {
  'hedge-face': M['hedge-face'], 'bark-birch': M['bark-birch'], 'bark-plane': { ...M['bark-plane'] }, 'bark-palm': M['bark-palm'],
  'bark-cherry': { m: [0.6, 0.42], mean: [0.1, 0.06, 0.05] }, 'bark-pine': { m: [0.62, 0.8], mean: [0.2, 0.13, 0.08] }, 'bark-smooth': { m: [1.25, 1.25], mean: [0.25, 0.23, 0.2] },
}
/** Uniforms of the plant stack, shared by foliage, its shadow and the lawn. */
export const leaf = { uBarkDetail: { value: null as THREE.DataTexture | null }, uLeaf: { value: null as THREE.Texture | null }, uWall: { value: WALLS.map((n) => new THREE.Vector2(1 / WALL[n].m[0], 1 / WALL[n].m[1])) } }
/** Small versions of all layers for painting on the CPU: pictures of `size` >> level pixels */
export const small: { size: number; levels: Uint8Array[] } = { size: 0, levels: [] }

/** Brightness of the shared bark, 0..1 round 0.5, for the shape of trunks */
export const relief: { data: Float32Array; n: number } = { data: new Float32Array(0), n: 0 }

let loading: Promise<void> | null = null
/** Decode the pictures into one texture array. `size` 1024 takes about 100 MB on the GPU, 512 a quarter of that. */
export function loadLeaves(size = 1024): Promise<void> {
  return (loading ??= (async () => {
    const levels = Math.log2(size) + 1
    const out = Array.from({ length: levels }, (_, l) => new Uint8Array((size >> l) ** 2 * 4 * LEAF_LAYERS))
    const canvas = (s = size) => { const c = document.createElement('canvas'); c.width = c.height = s; return c.getContext('2d', { willReadFrequently: true })! }
    const work = canvas(), names = [...PAGES.map((p) => p[0]), 'leaves-elm', 'leaves-plane'], barks = WALLS.filter((w) => !PAINTED[w])
    const got = await Promise.all([...names, ...barks].map((n) => image(url(n)))), pics = new Map([...names, ...barks].map((n, i) => [n, got[i]]))
    const breathe = () => new Promise((r) => setTimeout(r)) // keep the page alive between pictures
    const bake = (l: number, cuts: Cut[], aspect: (id: string) => number, clean: boolean) => {
      const px = work.getImageData(0, 0, size, size)
      bakeMips(px.data, size, out, l, cuts.length > 0, clean)
      for (const c of cuts) cells.set(c[0], measure(out[0], l * size * size * 4, size, l, c, aspect(c[0])))
      return px
    }
    // Clean copies of the pictures, without the backdrop's fringe, to cut leaves from
    const sheets = new Map<string, HTMLCanvasElement>(), sheet = (n: string) => sheets.get(n)!
    const keep = (name: string, l: number, s = size, level = 0) => { const c = canvas(s), px = c.createImageData(s, s); px.data.set(out[level].subarray(l * s * s * 4, (l + 1) * s * s * 4)); c.putImageData(px, 0, 0); sheets.set(name, c.canvas) }
    for (const [l, [name, cuts]] of PAGES.entries()) {
      work.clearRect(0, 0, size, size); work.drawImage(pics.get(name)!, 0, 0, size, size)
      bake(l, cuts, () => M[name].aspect ?? 1, false)
      if (name.startsWith('sprays')) keep(name, l)
      await breathe()
    }
    // The two big pictures are cleaned at full size in a slot that is overwritten later.
    for (const n of ['leaves-elm', 'leaves-plane']) { work.clearRect(0, 0, size, size); work.drawImage(pics.get(n)!, 0, 0, size, size); bakeMips(work.getImageData(0, 0, size, size).data, size, out, BIG_AT, true); keep(n, BIG_AT); await breathe() }

    work.clearRect(0, 0, size, size); drawLeaves(work, size, sheet)
    bake(LEAF_AT, LEAF_IDS.map((id, i) => [`leaf-${id}`, (i % 4) / 4, (i >> 2) / 4, 0.25, 0.25]), () => 1, true)
    keep('leaf', LEAF_AT)
    await breathe()

    const compose = (cuts: Cut[]) => cuts.forEach(([id, x, y, w, h], i) => {
      if (!COMPOSED[id]) return
      work.save(); work.beginPath(); work.rect(x * size + 2, y * size + 2, w * size - 4, h * size - 4); work.clip()
      COMPOSED[id](new Painter(work, sheet('leaf'), cells, 50 + i), x * size, y * size, w * size, h * size)
      work.restore()
    })
    work.clearRect(0, 0, size, size)
    work.drawImage(sheet('leaves-elm'), 0, 0, size / 2, size / 2); work.drawImage(sheet('leaves-plane'), size / 2, 0, size / 2, size / 2)
    compose(BIG)
    bake(BIG_AT, BIG, (id) => (id === 'linden' ? M['leaves-elm'].aspect! : id === 'plane' ? M['leaves-plane'].aspect! : 1), true)
    cells.get('linden')!.turned = true
    await breathe()
    work.clearRect(0, 0, size, size); compose(MADE)
    bake(MADE_AT, MADE, () => 1, true)
    cells.get('banana')!.turned = true
    await breathe()

    for (const [i, n] of WALLS.entries()) {
      const paint = PAINTED[n]
      if (paint) {
        const s = size >> 1, c = canvas(s), px = c.createImageData(s, s)
        paint(px.data, s, () => { const b = canvas(s); b.drawImage(pics.get('bark-birch')!, 0, 0, s, s); return b.getImageData(0, 0, s, s).data })
        let r = 0, g = 0, b = 0
        for (let q = 0; q < px.data.length; q += 4) { r += LIN[px.data[q]]; g += LIN[px.data[q + 1]]; b += LIN[px.data[q + 2]] }
        WALL[n].mean = [r / s / s, g / s / s, b / s / s]
        c.putImageData(px, 0, 0); work.drawImage(c.canvas, 0, 0, size, size)
      } else work.drawImage(pics.get(n)!, 0, 0, size, size)
      if (n === 'bark-plane') {
        // The olive and grey outer plates weather much darker than the newly exposed cream skin.
        // Do this in linear light before filtering so the distant trunk keeps the same value.
        const px = work.getImageData(0, 0, size, size), d = px.data
        for (let q = 0; q < d.length; q += 4) {
          const gain = .36 + .55 * step(.23, .6, LIN[d[q + 1]])
          for (let c = 0; c < 3; c++) d[q + c] = enc(LIN[d[q + c]] * gain)
        }
        bakeSolid(d, size, out, WALL_AT + i)
        const mean = out[levels - 1], q = (WALL_AT + i) * 4
        WALL[n].mean = [LIN[mean[q]], LIN[mean[q + 1]], LIN[mean[q + 2]]]
      } else bake(WALL_AT + i, [], () => 1, true)
      await breathe()
    }
    {
      const n = 64, c = canvas(n), img = await image(baseUrl('bark'))
      c.drawImage(img, 0, 0, n, n)
      const d = c.getImageData(0, 0, n, n).data, v = Float32Array.from({ length: n * n }, (_, i) => d[i * 4 + 1] / 255), mean = v.reduce((a, b) => a + b) / v.length
      relief.data = v.map((q) => Math.min(1, Math.max(0, 0.5 + (q - mean) * 1.6))); relief.n = n
    }
    small.size = size; small.levels = out.map((d, l) => (size >> l <= 256 ? d : new Uint8Array(0)))
    // Uncompressed data in a "compressed" array texture is three's way to upload mip levels made by hand.
    const mips = out.map((data, l) => ({ data, width: size >> l, height: size >> l }))
    const t = new THREE.CompressedArrayTexture(mips as never, size, size, LEAF_LAYERS, THREE.RGBAFormat as never, THREE.UnsignedByteType)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.anisotropy = 4
    t.needsUpdate = true
    t.onUpdate = () => { for (const m of mips) m.data = new Uint8Array(0) } // it lives on the GPU now
    leaf.uLeaf.value = t
    leaf.uBarkDetail.value = barkDetail()
    scratch = []
  })())
}

/* -------------------------------------------------------------- barks in use */

export const WALL_COUNT = WALLS.length
const own = (b: Bark | null): b is Wall => b !== null && (WALLS as readonly string[]).includes(b)
/** Values of the `mat` attribute: below 64 a cut-out layer, from 64 our own bark, from 128 a shared surface, 255 plain colour, from 256 a baked tree. */
export const matOf = (b: Bark | null) => b === null ? 255 : own(b) ? 64 + WALLS.indexOf(b) : 128 + shared(b)
/** Metres after which a bark repeats sideways. */
export const barkWidth = (b: Bark | null) => (own(b) ? WALL[b].m[0] : b === 'bark' ? base.bark.m[0] : 0.6)
/** Average colour of a bark, linear, before it is tinted */
export const barkMean = (b: Bark | null) => (own(b) ? WALL[b].mean : ([1, 1, 1] as [number, number, number]))
/** Vertex colour that gives a bark or picture the wanted average colour; without a wish it keeps its own. */
export function tintOf(b: Bark | null, hex?: number, out = new THREE.Color()) {
  if (hex === undefined) return own(b) ? out.setRGB(1, 1, 1) : out.setRGB(...((b === null ? [1, 1, 1] : [0.18, 0.15, 0.125]) as [number, number, number]))
  out.set(hex)
  if (own(b)) { const m = WALL[b].mean; out.setRGB(out.r / m[0], out.g / m[1], out.b / m[2]) }
  return out
}

const shades = new THREE.Color()
/** The wanted average colour over what the picture has, a little different for every spray. Now and then one has turned yellow. */
export function paint(c: Cell, hex: number, r: () => number, ao: number, gain = 1) {
  shades.set(hex)
  const k = (0.8 + 0.4 * r()) * gain, warm = 1 + (r() - 0.42) * 0.3 * ao, out = new THREE.Color((shades.r / c.mean.r) * k * warm, (shades.g / c.mean.g) * k, (shades.b / c.mean.b) * k * (2 - warm))
  if (shades.g > shades.r && r() < 0.018) { out.r *= 1.9; out.g *= 1.25; out.b *= 0.7 }
  return out
}

