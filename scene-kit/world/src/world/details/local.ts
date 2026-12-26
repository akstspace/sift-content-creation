import { Skin, type RGB } from '../shapes'
import { balcony, flight, thin } from './balcony'
import { dice, on, spare, type Front, type Site } from './front'
import { F, dim, glass, metal, trim, type Paint } from './pen'
import { bush, fern, leaves } from './plants'
import { machiya } from './machiya'

/** Big things on a front that only some places have. They hide windows, so they come before those. */
export function local(t: Site) {
  const { p, region } = t, f = t.main, { code, hood } = p
  if (!f || p.kind < 0 || p.min > 0.5 || f.office || f.bent) return
  on(t, f)
  if (code === 'jp' && machiya(t, f)) return
  if (region === 'us-so' && hood === 'old') gallery(t, f)
  if ((region === 'gr-cy' && hood !== 'flats' && p.rand(840) < 0.45) || (code === 'jp' && (hood === 'row' || hood === 'flats') && f.b.floors === 2 && p.rand(840) < 0.14)) stairs(t, f)
  if (code === 'cn' && (hood === 'old' || hood === 'row') && region !== 'cn-gd') gate(t, f)
  if (code === 'br' && hood !== 'old' && p.rand(844) < 0.4) pierced(t, f)
  if (p.rand(841) < ({ jp: 0.3, cn: 0.2, th: 0.18, us: 0.1, in: 0.1, gb: 0.08 }[code] ?? 0) && f.b.ground > 0) duct(t, f)
}
/** Lanterns, creepers, blinds: after the windows, because they hang where there is still room. */
export function adorn(t: Site) {
  const { p, region } = t, f = t.main, { code, hood } = p
  if (!f || p.kind < 0 || p.min > 0.5 || f.office) return
  on(t, f)
  if (code === 'cn' && hood === 'old' && p.rand(850) < 0.45 || code === 'jp' && !f.machiya && f.b.ground > 0 && p.rand(850) < 0.3) lanterns(t, f)
  const bloom = ['gr-cy', 'fr-mi', 'es-an', 'mx-yu', 'it-so', 'tr-eg'].includes(region) ? 0.26 : region === 'gb-co' ? 0.3 : code === 'gr' || code === 'gb' && hood === 'villa' ? 0.12 : 0
  if (hood !== 'biz' && hood !== 'flats' && p.rand(851) < bloom && !f.b.ground && spare(t)) creeper(t, f, region === 'gb-co' || code === 'gb')
  rollers(t)
}

/** Iron galleries of the French Quarter: a deep floor on thin columns, lace along the ceiling, ferns in between. */
function gallery(t: Site, f: Front) {
  const { p, pen, st } = t, l = f.q.l, first = f.b.ground > 0 ? 0 : 1, last = Math.min(f.b.floors - 1, first + 1), D = Math.min(1.7, Math.max(1.1, f.garden + 0.7)), iron = p.rand(842) < 0.7 ? metal([0.015, 0.017, 0.016]) : metal([0.05, 0.12, 0.08]), n = Math.max(2, Math.round(l / 2.5))
  if (first > last || f.floor(first) < 2.7 || l < 3.5) return
  const top = Math.min(f.floor(last) + f.ch - 0.12, t.r.eaves - 0.1), old = t.st.iron
  st.iron = iron
  for (let k = first; k <= last; k++) {
    const y = f.floor(k) + 0.03, up = k === last ? top : f.floor(k + 1) - 0.14
    balcony(t, 0.08, l - 0.08, y, { kind: 'scroll', depth: D, slab: 0.14, paint: dim(st.trim, 0.9), high: 0.95 })
    for (let i = 0; i <= n; i++) { const s = 0.14 + (i / n) * (l - 0.28); pen.post(iron, s, y, up, D - 0.05, 0.03) }
    // Lace: brackets in every corner and a band of rings under the ceiling
    pen.box(iron, 0.1, l - 0.1, up - 0.06, up, D - 0.07, D - 0.03, F.Front | F.Back | F.Bottom); pen.box(iron, 0.1, l - 0.1, up - 0.24, up - 0.22, D - 0.06, D - 0.04, F.Front | F.Back | F.Bottom)
    for (let i = 0; i < n; i++) {
      const a = 0.14 + (i / n) * (l - 0.28), w = (l - 0.28) / n
      for (let j = 0, m = Math.round(w / 0.16); j < m; j++) { const c = a + ((j + 0.5) / m) * w; pen.sheet(iron, [c - 0.055, up - 0.14, D - 0.05, c, up - 0.215, D - 0.05, c + 0.055, up - 0.14, D - 0.05, c, up - 0.065, D - 0.05]) }
      for (const [b, e] of [[a, 1], [a + w, -1]]) for (const [q, r, u, v] of [[0, -0.62, 0.05, -0.42], [0.05, -0.42, 0.36, -0.24]]) pen.sheet(iron, e > 0 ? [b, up - 0.24, D - 0.05, b + q, up + r, D - 0.05, b + u, up + v, D - 0.05] : [b, up - 0.24, D - 0.05, b - u, up + v, D - 0.05, b - q, up + r, D - 0.05])
      if (p.rand(843 + i + k * 7) < 0.6) { const c = a + w / 2; pen.box(iron, c - 0.004, c + 0.004, up - 0.75, up - 0.24, D - 0.12, D - 0.112, F.Front | F.Back); fern(t, pen.X(c, D - 0.12), pen.Z(c, D - 0.12), up - 0.8, 0.34, p.rand(860 + i)) }
    }
    for (const h of f.holes) if (h.f === k) h.rail = true
    f.take(0, l, y - 0.14, y + 1); f.take(0, l, up - 0.4, up + 0.1)
  }
  // Roof of the upper gallery, and columns down to the kerb
  const tin = { c: st.lead.c, skin: Skin.Metal, l: 0 } as Paint
  pen.face(tin, [0, top, D + 0.08, l, top, D + 0.08, l, top + 0.22, 0, 0, top + 0.22, 0]); pen.box(dim(st.trim, 0.9), 0, l, top - 0.05, top, 0, D + 0.08, F.Front | F.Bottom | F.Sides)
  for (let i = 0; i <= n; i++) { const s = 0.14 + (i / n) * (l - 0.28); if (!f.door || Math.abs(s - f.door.s) > f.door.w / 2 + 0.1) pen.lathe(iron, pen.X(s, D - 0.08), pen.Z(s, D - 0.08), 0, [0.09, 0, 0.06, 0.25, 0.042, 0.32, 0.042, f.floor(first) - 0.4, 0.09, f.floor(first) - 0.14], 6) }
  st.iron = old
}

/** Cobogó: a stairwell behind pierced blocks, from the first floor to the roof. */
function pierced(t: Site, f: Front) {
  const { p, pen, st } = t, id = ['br-cobogo', 'br-ba-cobogo'].find((n) => p.opening(n) >= 0), first = f.b.ground > 0 ? 0 : 1
  if (!id || p.windowId === id || f.b.floors <= first || f.b.bays < 2) return
  const layer = p.opening(id), [w0, h0] = p.openingSize(id), i = f.b.doorAt >= 0 ? f.b.doorAt : Math.floor(p.rand(845) * f.b.bays), s = f.q.u - (i + 0.5) * f.cw, W = Math.min(f.cw - 0.3, w0), y0 = f.floor(first) + 0.2, y1 = t.r.eaves - 0.45
  if (W < 0.8 || s - W / 2 < 0.2 || s + W / 2 > f.q.l - 0.2 || y1 - y0 < 1.5) return
  const n = Math.max(1, Math.round((y1 - y0) / (h0 * (W / w0)))), h = (y1 - y0) / n, O = 0.07, e = 0.09
  f.cover(s - W / 2 - e, s + W / 2 + e, y0 - e, y1 + e)
  for (let k = 0; k < Math.min(n, 14); k++) pen.part(layer, w0, h0, 0, 1, 0, 1, s - W / 2, O, s + W / 2, O, y0 + k * h, y0 + (k + 1) * h, (p.seed * 3 + k * 0.37) % 1)
  for (const [a, b, c, d] of [[s - W / 2 - e, s - W / 2, y0 - e, y1 + e], [s + W / 2, s + W / 2 + e, y0 - e, y1 + e], [s - W / 2, s + W / 2, y1, y1 + e], [s - W / 2, s + W / 2, y0 - e, y0]]) pen.box(st.concrete, a, b, c, d, 0, O + 0.05, F.Shown)
}

/** Stairs up the outside to a front door on the first floor: whitewashed blocks on the islands, steel in Tokyo. */
function stairs(t: Site, f: Front) {
  const { p, pen, wall } = t, white = p.code === 'gr', l = f.q.l, first = f.b.ground > 0 ? 0 : 1, y1 = f.floor(first) + 0.03, D = Math.min(1, f.garden + 0.55), go = white ? 0.27 : 0.25, n = Math.round(y1 / 0.19), run = go * n, land = 1.25, door = p.opening(white ? 'gr-cy-door' : 'jp-door-alu'), size = p.openingSize(white ? 'gr-cy-door' : 'jp-door-alu')
  if (first >= f.b.floors || y1 < 2.2 || y1 > 4.6 || l < run + land + 0.2 || D < 0.7 || door < 0) return
  // Up towards the end that is farther from the front door
  const right = f.door ? f.door.s < l / 2 : p.rand(842) < 0.5, S = (v: number) => (right ? l - v : v), a = Math.min(S(0.05), S(land)), b = Math.max(S(0.05), S(land)), box = (paint: Paint, v0: number, v1: number, y: number, z: number, o0: number, o1: number, q: number) => pen.box(paint, Math.min(S(v0), S(v1)), Math.max(S(v0), S(v1)), y, z, o0, o1, q)
  if (f.door && f.door.s + f.door.w / 2 > Math.min(S(0), S(run + land)) && f.door.s - f.door.w / 2 < Math.max(S(0), S(run + land))) return
  const k = Math.min(1, (land - 0.3) / size[0], (f.ch - 0.35) / size[1]), w = size[0] * k, h = size[1] * k, c = (a + b) / 2
  f.cover(a, b, y1 - 0.2, y1 + h + 0.12); f.cover(Math.min(S(0), S(run + land)), Math.max(S(0), S(run + land)), 0, y1 * 0.6)
  // A picture of a window may show beside the new door, so the wall goes over it first
  pen.box(wall, a - 0.02, b + 0.02, y1, Math.min(y1 + f.ch - 0.12, t.r.eaves - 0.02), 0, 0.02, F.Front | F.Sides); pen.opening(door, c - w / 2, c + w / 2, y1 + 0.02, y1 + 0.02 + h, 0.026, p.seed)
  for (const h of f.holes) if (h.off && h.f < first) pen.box(wall, h.s - h.w / 2 - 0.01, h.s + h.w / 2 + 0.01, h.y - 0.01, h.y + h.h + 0.01, 0, 0.014, F.Front)
  if (white) {
    const step = dim(t.st.stone, 0.95)
    box(wall, 0.05, land, 0, y1 - 0.04, 0, D, F.Front | F.Sides); box(step, 0.05, land, y1 - 0.04, y1, 0, D + 0.02, F.Shown)
    for (let i = 0; i < n - 1; i++) { const y = y1 - ((i + 1) * y1) / n; box(wall, land + i * go, land + (i + 1) * go, 0, y - 0.03, 0, D, F.Front | F.Sides); box(step, land + i * go, land + (i + 1) * go + 0.02, y - 0.03, y, 0, D + 0.015, F.Shown) }
    // Pots on the way up
    for (let i = 1; i < n - 1; i += 3) if (p.rand(870 + i) < 0.6) { const y = y1 - ((i + 1) * y1) / n, s = S(land + (i + 0.5) * go); pen.lathe(trim([0.36, 0.14, 0.07]), pen.X(s, D - 0.14), pen.Z(s, D - 0.14), y, [0.07, 0, 0.1, 0.17, 0, 0.15], 6); bush(t, pen.X(s, D - 0.14), pen.Z(s, D - 0.14), y + 0.14, 0.16, 0.24, p.rand(880 + i), leaves(t, p.rand(890 + i) < 0.4 ? [0.4, 0.04, 0.06] : undefined)) }
  } else {
    const steel = metal(p.rand(844) < 0.5 ? [0.3, 0.32, 0.33] : [0.1, 0.05, 0.035])
    box(steel, 0.05, land, y1 - 0.12, y1, 0, D, F.Shown); flight(t, steel, S(land + run - go), S(land), 0.05, y1 - 0.02, D / 2 + 0.05, D - 0.12)
    thin(t, steel, a, b, y1, D - 0.03, 1.05); pen.side(right ? b : a, D - 0.03, right, () => thin(t, steel, 0, D - 0.03, y1, 0, 1.05))
    for (const v of [0.12, land]) pen.pipe(steel, [S(v), 0, D - 0.06], [S(v), y1 - 0.1, D - 0.06], 0.045, 4)
    // Letter boxes and a small roof
    pen.box(t.st.lead, a - 0.1, b + 0.1, y1 + h + 0.22, y1 + h + 0.27, 0, D, F.Shown)
  }
}

/** Gate of a courtyard house: brick piers, a tiled roof, drum stones on both sides of the threshold. */
function gate(t: Site, f: Front) {
  const { p, pen, wall } = t, d = f.door
  if (!d || p.rand(845) > 0.7) return
  const a = d.s - d.w / 2, b = d.s + d.w / 2, W = 0.42, D = 0.32, y = d.y + d.h + 0.1, H = Math.min(0.62, f.floor(1) - y - 0.15, (f.holes.find((h) => h.f === 1)?.y ?? 99) - y - 0.2), s0 = a - W, s1 = b + W
  if (H < 0.3 || s0 < 0.05 || s1 > f.q.l - 0.05 || !f.free(s0, a - 0.02, 0.3, y - 0.2, 0) || !f.free(b + 0.02, s1, 0.3, y - 0.2, 0)) return
  const brick = t.made === 'brick' ? dim(wall, 0.92) : { ...wall, c: [0.23, 0.235, 0.23] as RGB, l: p.surface('cn-greybrick') >= 0 ? p.surface('cn-greybrick') : wall.l }, tile: Paint = { c: p.roof.color, skin: Skin.Roof, l: p.roof.surface }, red = trim([0.3, 0.035, 0.02]), dark = dim(trim(p.roof.color), 0.7), e = 0.22, stone = dim(t.st.stone, 0.75)
  for (const s of [s0, b]) { pen.box(brick, s, s + W, 0, y, 0, D, F.Front | F.Sides); pen.box(stone, s - 0.02, s + W + 0.02, 0, 0.32, 0, D + 0.03, F.Front | F.Sides | F.Top); pen.box(stone, s - 0.03, s + W + 0.03, y - 0.3, y - 0.18, 0, D + 0.06, F.Shown) }
  pen.box(red, a, b, y - 0.1, y + 0.08, 0, D, F.Front | F.Bottom); pen.box(brick, s0, s1, y, y + 0.14, 0, D + 0.05, F.Shown)
  // Four pegs that hold the lintel
  for (let i = 0; i < 4; i++) { const s = a + ((i + 0.5) / 4) * (b - a); pen.box(trim(i % 2 ? [0.02, 0.09, 0.16] : [0.03, 0.16, 0.08]), s - 0.055, s + 0.055, y - 0.07, y + 0.05, D, D + 0.06, F.Shown) }
  pen.face(tile, [s0 - e, y + 0.14, D + 0.34, s1 + e, y + 0.14, D + 0.34, s1 + e, y + 0.14 + H, 0, s0 - e, y + 0.14 + H, 0]); pen.face(dim(dark, 0.6), [s0 - e, y + 0.06 + H, 0, s1 + e, y + 0.06 + H, 0, s1 + e, y + 0.07, D + 0.34, s0 - e, y + 0.07, D + 0.34])
  pen.box(dark, s0 - e, s1 + e, y + 0.06, y + 0.14, 0, D + 0.34, F.Front)
  for (const right of [true, false]) pen.side(right ? s1 + e : s0 - e, D + 0.34, right, () => pen.plate(brick, right ? [0, y + 0.07, D + 0.34, y + 0.06 + H, D + 0.34, y + 0.14 + H, 0, y + 0.14] : [0, y + 0.06 + H, D + 0.34, y + 0.07, D + 0.34, y + 0.14, 0, y + 0.14 + H]))
  pen.prism(dark, [s0 - e - 0.1, y + H + 0.1, s1 + e + 0.1, y + H + 0.1, s1 + e + 0.24, y + H + 0.42, s1 + e - 0.1, y + H + 0.26, s0 - e + 0.1, y + H + 0.26, s0 - e - 0.24, y + H + 0.42], 0, 0.14, { back: false })
  for (const s of [a - 0.12, b + 0.12]) { const c = 0.42, R = 0.21; pen.box(stone, s - 0.1, s + 0.1, 0, 0.22, D, D + 0.42, F.Shown); pen.side(s + 0.09, D + 0.2, true, () => { const q: number[] = []; for (let i = 0; i < 10; i++) q.push(Math.cos(i * 0.628) * R, c + Math.sin(i * 0.628) * R); pen.prism(stone, q, -0.18, 0, { back: true, convex: true }) }) }
  f.take(s0 - e, s1 + e, 0, y + H + 0.45)
}

/** Exhaust of a kitchen: a tin duct that climbs from the shop to the roof. */
function duct(t: Site, f: Front) {
  const { p, pen, st, r } = t, w = 0.34, y0 = p.min + f.b.ground + 0.35, top = r.eaves + r.parapet + 0.5, tin = metal([0.46, 0.47, 0.47])
  for (const s of p.rand(846) < 0.5 ? [0.32, f.q.l - 0.32] : [f.q.l - 0.32, 0.32]) {
    if (r.slopes || top - y0 < 2 || !f.free(s - w / 2, s + w / 2, y0 - 0.1, r.eaves - 0.05, 0)) continue
    f.take(s - w / 2 - 0.05, s + w / 2 + 0.05, y0 - 0.1, r.eaves)
    pen.box(tin, s - w / 2, s + w / 2, y0, top, 0.06, 0.36, F.Front | F.Sides | F.Bottom); pen.box(tin, s - w / 2, s + w / 2, y0 - 0.1, y0 + 0.3, 0, 0.06, F.Sides | F.Bottom)
    for (let y = y0 + 0.9; y < top - 0.2; y += 1.2) pen.box(dim(tin, 0.8), s - w / 2 - 0.02, s + w / 2 + 0.02, y, y + 0.05, 0.02, 0.385, F.Shown)
    pen.lathe(tin, pen.X(s, 0.21), pen.Z(s, 0.21), top, [0.14, 0, 0.14, 0.2, 0.26, 0.22, 0.02, 0.42], 7)
    void st
    return
  }
}

/** Paper and silk lanterns that glow at night. */
function lanterns(t: Site, f: Front) {
  const { p, pen, st } = t, jp = p.code === 'jp', roll = dice(t, 852), d = f.door, y = jp || !d ? p.min + f.b.ground - 0.42 : d.y + d.h - 0.35, at = d && !jp ? [d.s - d.w / 2 - 0.34, d.s + d.w / 2 + 0.34] : f.shops.slice(0, 3).flatMap((s) => (jp ? [s.s + (roll() - 0.5) * s.w * 0.7] : [s.s - s.w * 0.42, s.s + s.w * 0.42])), R = jp ? 0.17 : 0.2, H = jp ? 0.52 : 0.34, c = glass(jp && roll() < 0.4 ? [0.75, 0.68, 0.52] : [0.62, 0.03, 0.02], 2), cap = trim(jp ? [0.02, 0.02, 0.02] : [0.5, 0.34, 0.06])
  for (const s of at) {
    if (s < 0.25 || s > f.q.l - 0.25 || y < 2) continue
    const o = 0.42, X = pen.X(s, o), Z = pen.Z(s, o)
    pen.box(st.iron, s - 0.01, s + 0.01, y + 0.2, y + 0.225, 0, o + 0.02, F.Front | F.Sides | F.Bottom); pen.box(st.iron, s - 0.004, s + 0.004, y, y + 0.2, o - 0.004, o + 0.004, F.Front | F.Sides)
    pen.lathe(c, X, Z, y - H, [R * 0.55, 0, R * 0.93, H * 0.22, R, H * 0.5, R * 0.93, H * 0.78, R * 0.55, H], 8); pen.lathe(cap, X, Z, y - 0.02, [R * 0.58, 0, R * 0.58, 0.05, 0, 0.05], 8); pen.lathe(cap, X, Z, y - H - 0.04, [0, 0, R * 0.55, 0, R * 0.55, 0.05], 8)
    if (!jp) pen.pipe(trim([0.5, 0.03, 0.02]), [s, y - H - 0.04, o], [s, y - H - 0.36, o], 0.018, 4)
  }
}

/** Bougainvillea or roses that have grown up beside the door and over it. */
function creeper(t: Site, f: Front, roses: boolean) {
  const { pen } = t, d = f.door, roll = dice(t, 853), left = d ? d.s > f.q.l / 2 : roll() < 0.5, s0 = d ? (left ? d.s - d.w / 2 - 0.5 : d.s + d.w / 2 + 0.5) : 0.8, top = Math.min(d ? d.y + d.h + 0.35 : 2.6, f.floor(1) + 0.2), stem = trim([0.12, 0.08, 0.05]), hue: RGB = roses ? (roll() < 0.5 ? [0.35, 0.06, 0.09] : [0.09, 0.13, 0.04]) : [[0.52, 0.03, 0.2], [0.5, 0.05, 0.28], [0.55, 0.16, 0.03]][Math.floor(roll() * 3)] as RGB
  if (s0 < 0.4 || s0 > f.q.l - 0.4) return
  pen.pipe(stem, [s0, 0, 0.16], [s0 + (roll() - 0.5) * 0.2, top * 0.6, 0.1], 0.035, 4)
  const n = 6
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), s = i < 3 ? s0 + (roll() - 0.5) * 0.35 : s0 + (left ? 1 : -1) * (k - 0.35) * ((d?.w ?? 1) + 1.1), y = i < 3 ? top * (0.45 + i * 0.2) : top - 0.05 + roll() * 0.2, R = 0.3 + roll() * 0.14
    if (s < R * 0.7 || s > f.q.l - R * 0.7) continue
    bush(t, pen.X(s, 0.14), pen.Z(s, 0.14), y - R * 0.5, R, R * 1.25, roll(), leaves(t, i % 3 === 1 ? [0.06, 0.11, 0.035] : hue))
  }
}

const ROLLED = new Set('es-persiana it-tapparella it-tapparella-wide de-rollladen fr-roller gr-rolla br-rio-deco br-alu it-milano jp-hakidashi jp-shutterbox'.split(' '))
/** Roller blinds, some half down, some shut for the summer. */
function rollers(t: Site) {
  const { p, pic, pen } = t, { code, hood } = p, odd = { de: 0.2, it: 0.22, es: 0.34, fr: 0.12, gr: 0.24, br: 0.2, jp: 0.08, tr: 0.08 }[code] ?? 0
  if (!odd || hood !== 'flats' && hood !== 'row' && hood !== 'villa' || pic.shut || pic.framed || pic.caged || pic.oriel || pic.headed || ROLLED.has(p.windowId) || t.made === 'boards') return
  const roll = dice(t, 854), c = [metal([0.5, 0.5, 0.47]), trim([0.58, 0.55, 0.46]), trim([0.16, 0.08, 0.045]), metal([0.3, 0.31, 0.32])][Math.floor(p.rand(855) * 4)]
  for (const f of t.fronts) {
    if (f.office || f.grade === 0) continue
    on(t, f)
    for (const h of f.holes) {
      const q = roll(), k = roll()
      if (h.off || q > odd || !spare(t)) continue
      const inset = 0.05, a = h.s - h.w / 2 + inset, b = h.s + h.w / 2 - inset, y1 = h.y + h.h - 0.02, y0 = k < 0.3 ? h.y + 0.02 : y1 - h.h * (0.15 + k * 0.6)
      pen.box(c, a, b, y0, y1, 0, 0.012, F.Front | F.Bottom)
      if (h.y < 12) for (let y = y0 + 0.055, n = 0; y < y1 && n < 26; y += h.y < 6 ? 0.09 : 0.18, n++) pen.box(dim(c, 0.6), a, b, y, y + 0.014, 0.013, 0.013, F.Front)
      pen.box(dim(c, 0.75), a, b, y0, y0 + 0.04, 0.012, 0.022, F.Front | F.Bottom)
    }
  }
}
