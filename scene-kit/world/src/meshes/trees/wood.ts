import * as THREE from 'three'
import base from '../../textures/base.json'
import type { SurfaceMeta } from '../../textures/load'
import { V, clamp, cloud, lerp, smooth, type Limb, type Spec, type V3 } from './grow'
import type { Leafage } from './leafage'
import { WALL_AT, barkWidth, leaf, matOf, relief, rng, small, tintOf, type Bark } from './pictures'

/** Height of the bark in its picture, about -0.5..0.5: the cracks one sees are the cracks one feels. */
function cracks(b: Bark | null): (u: number, v: number) => number {
  const m = matOf(b)
  if (m >= 128) {
    const { data, n } = relief, [w, h] = (base as unknown as Record<string, SurfaceMeta>)[b ?? 'bark']?.m ?? [0.6, 0.6]
    if (!n || b !== 'bark') return () => 0
    return (u, v) => { const x = (((u / w) * n) | 0) & (n - 1), y = (n - 1 - (((v / h) * n) | 0)) & (n - 1); return data[y * n + x] - 0.5 }
  }
  let l = 0
  while (!small.levels[l]?.length || small.size >> l > 64) l++
  const S = small.size >> l, d = small.levels[l], off = (m - 64 + WALL_AT) * S * S * 4, k = leaf.uWall.value[m - 64]
  return (u, v) => (d[off + (((((v * k.y) * S) | 0) & (S - 1)) * S + ((((u * k.x) * S) | 0) & (S - 1))) * 4 + 1] - 128) / 255
}

interface Bulge { a: number; y: number; w: number; h: number; up: number }
/** Tubes count their angle from east towards north. */
const way = (a: number) => V(Math.cos(a), 0, -Math.sin(a)), angleOf = (d: V3) => Math.atan2(-d.z, d.x)
const turnOf = (a: number, b: number) => { const d = Math.abs(a - b) % 6.283; return d > 3.1416 ? 6.283 - d : d }

/** Points evenly along a limb; close to where it leaves its parent they lie closer, for the collar. */
function resample(l: Limb, level: number): Limb {
  const at: number[] = [0], n = l.pts.length
  for (let i = 1; i < n; i++) at.push(at[i - 1] + l.pts[i].distanceTo(l.pts[i - 1]))
  const total = at[n - 1], stops: number[] = [], thick = l.r[Math.min(2, n - 1)]
  if (l.from && level === 0 && thick > 0.012) for (const q of [0, 0.75, 1.05, 1.05 + (thick / l.from) * 0.9, 1.05 + (thick / l.from) * 2.2]) { const d = q * l.from; if (d < total * 0.6) stops.push(d) }
  else stops.push(0)
  let i = 0
  const r = (d: number) => { while (i < n - 2 && at[i + 1] < d) i++; return lerp(l.r[i], l.r[i + 1], clamp((d - at[i]) / (at[i + 1] - at[i] || 1), 0, 1)) }
  for (let d = stops.at(-1)!; ; ) { const w = r(d); d += level === 0 ? (w < 0.013 ? 0.42 : clamp(w * 8, 0.24, 0.75)) : level === 1 ? clamp(w * 14, 0.7, 1.7) : 3.4; if (d > total * 0.985) break; stops.push(d) }
  stops.push(total)
  const out: Limb = { pts: [], r: [], phase: l.phase, sway: [], from: l.from, trunk: l.trunk }
  i = 0
  for (const d of stops) {
    while (i < n - 2 && at[i + 1] < d) i++
    const t = clamp((d - at[i]) / (at[i + 1] - at[i] || 1), 0, 1), a = l.pts[Math.max(0, i - 1)], b = l.pts[i], c = l.pts[i + 1], e = l.pts[Math.min(n - 1, i + 2)], t2 = t * t, t3 = t2 * t
    const q = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3)
    out.pts.push(V(q('x'), q('y'), q('z')))
    // The collar: a limb swells where it joins.
    const w = lerp(l.r[i], l.r[i + 1], t), past = l.from ? Math.max(0, d - l.from) / (thick * 1.3) : 9
    out.r.push(w * (1 + 0.75 * Math.exp(-past * past * 0.8 - past * 0.4))); out.sway.push(lerp(l.sway[i], l.sway[i + 1], t))
  }
  return out
}

const BUDGET = [12500, 1500, 230]
/** All wood of a tree on one level: trunk with roots, collars and scars, then limbs from thick to thin until the budget is spent. */
export function wood(g: Leafage, limbs: Limb[], s: Spec, level: number, seed: number) {
  const color = tintOf(s.bark, s.barkColor), low = s.crown[0][0] * s.height, top = s.height, rich = s.build ? 1.4 : 1
  const ao = (p: V3) => lerp(1, 0.45, smooth(p.y, low * 0.9, lerp(low, top, 0.45))) * lerp(0.6, 1, smooth(p.y, 0, 0.35))
  const budget = g.triangles + BUDGET[level] * rich, size = (l: Limb) => Math.max(...l.r), least = [0.0062, 0.022, 0.05][level]
  const list = limbs.map((l) => ({ l, w: size(l), rank: size(l) + (l.trunk ? 9 : l.keep === undefined ? 0 : 0.03) })).sort((a, b) => b.rank - a.rank)
  const young = s.bark === null || s.bark === 'bark-birch' || s.bark === 'bark-plane' || s.bark === 'bark-palm' ? s.bark : ('bark-smooth' as Bark), skin = young === s.bark ? color : tintOf(young, s.barkColor ?? 0x77706a).multiplyScalar(0.85)
  for (const { l: raw, w } of list) {
    if (raw.keep !== undefined ? level > raw.keep : w < least && !raw.trunk) continue
    if (g.triangles > budget) break
    if (raw.trunk) { trunk(g, raw, limbs, s, level, seed, color, ao); continue }
    const l = raw.exact && level === 0 ? raw : resample(raw, level), ground = l.pts[0].y < 0.05, thin = w < 0.028
    const sides = level === 0 ? (w > 0.1 ? 13 : w > 0.05 ? 9 : w > 0.022 ? 6 : w > 0.011 ? 4 : 3) : level === 1 ? (w > 0.1 ? 7 : w > 0.05 ? 5 : 3) : 3
    const a1 = seed + l.phase * 9, flute = s.flute ?? 0.05, foot = ground ? (y: number) => 1 + (s.flare ?? 0.5) * 0.5 * Math.exp(-Math.max(0, y) / 0.22) : () => 1
    const shape = level < 2 && w > 0.04 ? (a: number, y: number, k: number) => foot(y) * (1 + (flute + 0.03) * (Math.sin(a * 3 + y * 2.3 + a1) * 0.6 + Math.sin(a * 2 - y * 3.7 + a1 * 2) * 0.5) + 0.05 * Math.sin(k * 23 + a1 * 3)) : ground ? (_: number, y: number) => foot(y) : undefined
    g.tube(l.pts, l.r, sides, thin && level === 0 ? young : s.bark, thin && level === 0 ? skin : color, { ao, shape, phase: l.phase, branch: l.sway })
  }
}

/** Point and direction on a trunk at a height */
function along(pts: V3[], y: number) {
  let i = 0
  while (i < pts.length - 2 && pts[i + 1].y < y) i++
  const a = pts[i], b = pts[i + 1], t = clamp((y - a.y) / (b.y - a.y || 1), -1, 1.5)
  return { p: a.clone().lerp(b, t), i, t: clamp(t, 0, 1), dir: b.clone().sub(a).normalize() }
}

function trunk(g: Leafage, l: Limb, limbs: Limb[], s: Spec, level: number, seed: number, color: THREE.Color, ao: (p: V3) => number) {
  const r = rng(seed * 7 + 3), flare = s.flare ?? 0.55, flute = s.flute ?? 0.04, low = s.crown[0][0] * s.height, W = s.girth, legs = s.roots ?? 5 + (seed % 3)
  // Ridges that run from the roots up the trunk, some higher than others
  const ridges = Array.from({ length: legs }, (_, i) => ({ a: ((i + 0.7 * (r() - 0.5)) / legs) * 6.283, w: 0.3 + 0.28 * r(), h: 0.13 + 0.34 * r() ** 1.5 + W * 0.45, up: 0.55 + 0.75 * r(), lean: (r() - 0.5) * 0.9, reach: 1.1 + 1.3 * r(), wide: 0.3 + 0.16 * r() }))
  const bulges: Bulge[] = [], top = l.pts.at(-1)!.y
  if (level < 2) for (const b of limbs) {
    // Wood piles up under every limb that leaves.
    if (b === l || !b.from || b.r[1] < 0.025) continue
    const at = b.pts[0], c = along(l.pts, at.y), d = b.pts[Math.min(b.pts.length - 1, 2)].clone().sub(c.p)
    if (c.p.distanceTo(at) < 0.25) bulges.push({ a: angleOf(d), y: at.y + 0.02, w: b.r[1] * 1.7, h: b.r[1] * 2.3, up: b.r[1] * 0.55 })
  }
  const scars: { a: number; y: number; R: number }[] = []
  if (level === 0 && s.bark !== 'bark-palm') for (let i = 0; i < 3 + (r() * 3.5 | 0); i++) {
    const y = lerp(1.1, Math.max(1.6, Math.min(low * 1.25, 4.6)), (i + r()) / 5), c = { a: i * 2.4 + r() * 1.5, y, R: W * (0.2 + 0.2 * r()) }
    scars.push(c); bulges.push({ a: c.a, y, w: c.R * 1.6, h: c.R * 1.8, up: c.R * 0.3 })
  }
  // A burr or two on old trunks
  if (level < 2) for (let i = 0; i < (s.gnarl ?? 0.35) * 5; i++) bulges.push({ a: r() * 6.28, y: r() * low, w: W * (0.35 + 0.4 * r()), h: W * (0.4 + 0.7 * r()), up: W * 0.16 * r() })

  // Old olives rot out from the middle
  const holes = s.hollow && level < 2 ? Array.from({ length: 2 }, (_, i) => ({ a: seed + i * 2.5 + r(), y: lerp(0.42, 0.95, r()) + i * 0.25, w: W * (0.42 - 0.14 * i), h: 0.36 - 0.12 * i })) : []
  const into = (q: Bulge | (typeof holes)[number], a: number, y: number, w: number) => Math.hypot((turnOf(a, q.a + 0.25 * Math.sin((y - q.y) * 7)) * w) / q.w, (y - q.y) / q.h)
  const foot = 0.46, at: number[] = [], ys: number[] = [], P: V3[] = [], R: number[] = [], sway: number[] = []
  let len = 0
  l.pts.forEach((p, i) => { if (i) len += p.distanceTo(l.pts[i - 1]); at.push(len) })
  if (level === 0) for (let y = flare > 0.2 ? foot - 0.03 : -0.06; y < top; y += y < 2.3 ? 0.085 : y < 4.2 ? 0.14 : 0.32) ys.push(y)
  else if (level === 1) for (let y = -0.1; y < top; y += y < 0.25 ? 0.085 : y < 0.8 ? 0.4 : 1.1) ys.push(y)
  else ys.push(-0.05, 0.35, low * 0.8)
  for (const y of ys) { const c = along(l.pts, y); P.push(c.p.setY(y)); R.push(lerp(l.r[c.i], l.r[c.i + 1], c.t)); sway.push(0) }
  P.push(l.pts.at(-1)!); R.push(l.r.at(-1)!); sway.push(l.sway.at(-1)!)
  if (level === 2) { const c = along(l.pts, lerp(low, top, 0.55)); P.splice(3, 0, c.p); R.splice(3, 0, lerp(l.r[c.i], l.r[c.i + 1], c.t)); sway.push(0) }
  const rough = cracks(s.bark), deep = (s.crack ?? 8) / 1000, period = barkWidth(s.bark), round = Math.max(1, Math.round((6.283 * R[Math.min(6, R.length - 1)]) / period)) * period, twist = (r() - 0.5) * 0.35 * (1 + 3 * (s.gnarl ?? 0.35))
  const shape = (a: number, y: number, _: number, i: number) => {
    const w = R[i], h = Math.max(0, y)
    let f = 1 + flare * 0.42 * Math.exp(-h / (0.1 + W * 0.35))
    for (const q of ridges) { const d = turnOf(a, q.a + q.lean * h) / q.w; if (d < 2.6) f += flare * q.up * Math.exp(-d * d - h / q.h) }
    if (level === 2) return f
    // Roots: near the ground a ridge runs outwards and gets narrower, its back sinking into the earth.
    if (y < foot) { const low = 1 - Math.max(0, y) / foot; for (const q of ridges) { const go = flare * 1.5 * clamp((W / 0.27) ** 1.6, 0.3, 1.1) * q.reach * low ** 7, d = turnOf(a, q.a + q.lean * h + 0.25 * go * Math.sin(q.a * 5)) / (q.wide / (0.72 + go * 0.8) ** 1.25); if (d < 2.6) f += go * Math.exp(-d * d) } }
    const b = a + y * twist
    f += flute * (Math.sin(b * 5 + y * 0.6 + seed) + 0.7 * Math.sin(b * 3 - y * 0.9 + seed * 2)) + 0.1 * (cloud(Math.cos(b) * 1.3 + 7, y * 1.1, Math.sin(b) * 1.3, seed) - 0.5) + 0.07 * (cloud(Math.cos(b) * 3.1, y * 3.3, Math.sin(b) * 3.1 + 5, seed + 1) - 0.5)
    for (const q of bulges) { const dy = (y - q.y) / q.h; if (Math.abs(dy) > 2.4) continue; const da = (turnOf(a, q.a) * w) / q.w; if (da < 2.4) f += (q.up / w) * Math.exp(-da * da - dy * dy) }
    for (const q of holes) { const d = into(q, a, y, w); if (d < 2.4) f += s.hollow! * (0.16 * Math.exp(-((d - 1.25) ** 2) * 7) - 0.5 * smooth(1.3 - d, 0, 1)) }
    if (level === 0) f += (deep / w) * 2 * rough((a / 6.283) * round, y + 0.09)
    return f
  }
  // Green algae at the foot and on the shady side, dark where water runs down
  const shady = r() * 6.28, tone = (c: THREE.Color, p: V3, a: number) => {
    const damp = clamp((0.85 - p.y) / 0.9, 0, 1) * 0.4 + clamp(Math.cos(a - shady), 0, 1) ** 2 * 0.3 * clamp(1.4 - p.y / 5, 0, 1), streak = smooth(cloud(Math.cos(a) * 4, p.y * 0.5, Math.sin(a) * 4, seed + 4), 0.52, 0.8)
    const green = s.bark === 'bark-birch' ? 0.35 : 1; c.r *= (1 - 0.26 * damp * green) * (1 - 0.22 * streak); c.g *= (1 - 0.13 * damp) * (1 - 0.2 * streak); c.b *= (1 - 0.3 * damp * green) * (1 - 0.18 * streak)
    for (const q of holes) c.multiplyScalar(lerp(0.1, 1, smooth(into(q, a, p.y, W * 1.1), 0.45, 1.08)))
    if (s.aged !== undefined) { // old bark at the foot, dark and cracked, or grey below and orange above
      const k = (1 - smooth(p.y + 1.1 * (cloud(Math.cos(a) * 2.2, p.y * 1.6, Math.sin(a) * 2.2, seed + 6) - 0.5) * s.aged[1], s.aged[1] * 0.35, s.aged[1])), g = c.r * 0.3 + c.g * 0.6 + c.b * 0.1
      old.set(s.aged[0]); c.r = lerp(c.r, g * old.r, k); c.g = lerp(c.g, g * old.g, k); c.b = lerp(c.b, g * old.b, k)
    }
    for (const q of scars) { const d = Math.hypot(turnOf(a, q.a) * W, p.y - q.y) / q.R; if (d < 1.6) c.multiplyScalar(lerp(0.72, 1, smooth(d, 0.8, 1.6))) }
  }
  if (level === 0 && flare > 0.2) {
    // The foot has more corners than the rest of the trunk.
    const low = [-0.09, -0.04, 0, 0.012, 0.028, 0.048, 0.075, 0.11, 0.155, 0.21, 0.28, 0.36, foot], Q = low.map((y) => along(l.pts, y).p.setY(y)), before = R.splice(0, R.length, ...low.map(() => l.r[0]))
    g.tube(Q, R, clamp(Math.round(W * 330), 56, 110), s.bark, color, { ao: (p) => lerp(0.5, 1, smooth(p.y, -0.02, 0.4)), shape, tone, round, level: foot })
    R.splice(0, R.length, ...before)
  }
  g.tube(P, R, level === 0 ? clamp(Math.round(W * 150), 20, 44) : level === 1 ? 13 : 5, s.bark, color, { ao, shape, tone: level < 2 || s.aged ? tone : undefined, branch: sway, round, v0: ys[0] + 0.09, level: foot })
  if (level > 0) return
  const out = (a: number, y: number) => { const c = along(l.pts, y), i = ys.findIndex((q) => q >= y); return { p: c.p, R: lerp(l.r[c.i], l.r[c.i + 1], c.t) * shape(a, y, 0, Math.max(0, i)), dir: c.dir } }

  // Where limbs were sawn off: a rolled lip of new bark round grey, cracked wood
  for (const q of scars) {
    const c = out(q.a, q.y), n = way(q.a), side = V(-n.z, 0, n.x), up = V().crossVectors(side, n).multiplyScalar(-1), o = c.p.clone().addScaledVector(n, c.R - q.R * 0.12), K = 14, first: number[] = [], wild = r() * 6
    const rows: [number, number, number][] = [[1.5, -0.32, 0], [1.22, -0.02, 0], [1.02, 0.12, 0], [0.86, 0.17, 0], [0.72, 0.12, 0], [0.62, -0.04, 1], [0.34, -0.09, 1], [0.02, -0.07, 1]]
    for (const [k, h, inner] of rows) {
      first.push(-1)
      for (let i = 0; i <= K; i++) {
        const b = ((i % K) / K) * 6.283, e = k * q.R * (1 + 0.07 * Math.sin(b * 3 + wild) + 0.05 * Math.sin(b * 5 - wild)), p = o.clone().addScaledVector(side, Math.cos(b) * e * 0.86).addScaledVector(up, Math.sin(b) * e * 1.16).addScaledVector(n, h * q.R * 0.8)
        const nr = V().addScaledVector(side, Math.cos(b)).addScaledVector(up, Math.sin(b)).multiplyScalar(k > 1 ? 0.9 : k > 0.8 ? 0.1 : k > 0.65 ? -0.8 : 0).add(n).normalize()
        const id = g.vert(p, nr, inner ? grey : tmp.copy(color).multiplyScalar(k > 0.75 && k < 1.1 ? 1.12 : 0.85), inner ? (k > 0.5 ? 0.35 : 0.7) : 0.85, inner ? Math.cos(b) * k * q.R : (b / 6.283) * period, inner ? Math.sin(b) * k * q.R : k * 0.2, matOf(inner ? 'wood' : s.bark))
        if (i === 0) first[first.length - 1] = id
      }
    }
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < K; i++) { const a = first[k] + i, b = first[k + 1] + i; g.tri(a, a + 1, b, a + 1, b + 1, b) }
  }
}
const grey = new THREE.Color(0x5f574c), tmp = new THREE.Color(), old = new THREE.Color()
