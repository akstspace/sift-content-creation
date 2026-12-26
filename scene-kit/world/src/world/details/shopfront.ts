import { canopy } from './balcony'
import { close, dice, odds, on, spare, type Front, type Site } from './front'
import { PICTURED, dryAt, tradeOf, wordsOf } from './trades'
import { console_ } from './mouldings'
import { F, cloth, dim, glass, metal, trim, type Paint, type Pen } from './pen'
import shopCuts from './shop-cuts.json'

const BOARDS = [0x1f3a2f, 0x232323, 0x5a1f1c, 0x1c2c47, 0x6b4a22, 0xe6dfcd, 0x3d4b52, 0x7a2a22]
const BOARD_COUNTRY: Record<string, number[]> = {
  in: [0xe8dfc9, 0x433b32, 0x785b3e, 0x8e372d, 0xb5a98b, 0x5d594d, 0xe7e2d4, 0x315347],
  cn: [0xe7e2d4, 0x383b38, 0x77523c, 0x8b3b32, 0xa59a83, 0x4c554f, 0xd7d0bc, 0x315047],
  th: [0xe7dfca, 0x3c3932, 0x816443, 0x8a4436, 0xb6a37e, 0x4c5145, 0xd8d1bd, 0x315146],
  tr: [0xe7dfcf, 0x393631, 0x76513b, 0x8a3d32, 0xb4a27d, 0x4b514c, 0xd7cbb4, 0x31464b],
  ae: [0xe9e1d2, 0x373733, 0x75634b, 0x865047, 0xb9a57f, 0x4e514a, 0xd8d0bd, 0x354849],
}
const LOUD = [0xc22a20, 0x1d4fa0, 0xe0a91c, 0x1f7a45, 0xe8e6df, 0xc85a1a, 0x7a1f66, 0x14181c]
const CANVAS = [0x7c1f1b, 0x23452f, 0x1f3350, 0xb58b3a, 0x5d2432, 0x3a3a38]
/** Pictures of rolled-down shutters, where they are loaded */
const SHUTTERS = ['shutter-steel', 'shutter-mural', 'shutter-faded', 'shutter-holes']
const EAST = new Set(['cn', 'jp', 'in', 'th', 'tr'])

/** Opaque strips measured from the shop pictures, in thousandths. The joinery
 * wraps the picture round the returns, leaving the original panes unobstructed.
 * Run measure-shops.mjs after replacing any of the pictures. */
export function joinery(pen: Pen, picture: string, layer: number, a: number, y: number, w: number, h: number) {
  if (layer < 0 || w < 1.2 || h < 1.5) return
  function strip(u: number, v: number, lo: number, hi: number, d: number, caps = 0) {
    const left = a + w * u, right = a + w * v, lip = Math.min(.006, (v - u) * .3)
    const face = (x0: number, x1: number, s0: number, o0: number, s1: number, o1: number) =>
      pen.part(layer, w, h, x0, x1, lo, hi, s0, o0, s1, o1, y + h * lo, y + h * hi, pen.seed, true)
    face(u, v, left, d, right, d)
    face(u + lip, u, left, 0, left, d)
    face(v, v - lip, right, d, right, 0)
    const fold = Math.min(.01, (hi - lo) * .3), base = y + h * lo, top = y + h * hi
    if (caps & F.Bottom) pen.patch(layer, w, h, [left, base, 0, u, lo + fold, right, base, 0, v, lo + fold,
      right, base, d, v, lo, left, base, d, u, lo], pen.seed, true)
    if (caps & F.Top) pen.patch(layer, w, h, [left, top, d, u, hi, right, top, d, v, hi,
      right, top, 0, v, hi - fold, left, top, 0, u, hi - fold], pen.seed, true)
  }
  // The same roller shutter lowered to two different stops. The alpha scan
  // misses the closed shop entirely and counts part of the open roll as fascia.
  const both = F.Top | F.Bottom
  if (picture === 'in-shop-closed' || picture === 'in-shop-store') {
    const closed = picture === 'in-shop-closed', guide = closed ? .037 : .031
    strip(0, 1, .77, 1, .105, both)
    strip(0, guide, 0, .77, .068)
    strip(1 - guide, 1, 0, .77, .068)
    // The bottom rail slides inside the guides and carries the locking tabs.
    strip(guide - .003, 1 - guide + .003, closed ? .023 : .558, closed ? .084 : .602, .044, both)
    if (!closed) strip(.049, .951, .294, .318, .094, both) // glass display counter
    return
  }
  const cuts = (shopCuts as Record<string, number[]>)[picture]
  if (!cuts) return
  const head = Math.min(.33, cuts[0] / 1000), top = 1 - head
  if (head > 0) strip(0, 1, top, 1, .052, both)
  for (let i = 1; i < cuts.length; i += 2) {
    const u = cuts[i] / 1000, v = cuts[i + 1] / 1000
    strip(u, v, 0, top, Math.min(.046, (v - u) * w * .62))
  }
  // The serving ledge ends at the doorpost. Dutch display windows have
  // separate sills over their timber or tiled panels, flanking the entrance.
  if (picture === 'in-shop-chai') strip(.024, .715, .276, .296, .115, both)
  function sills(edge: number, jamb: number, lo: number, hi: number) {
    strip(edge, jamb, lo, hi, .079, both)
    strip(1 - jamb, 1 - edge, lo, hi, .079, both)
  }
  if (picture === 'nl-shop-green') sills(.046, .386, .198, .229)
  if (picture === 'nl-shop-white') sills(.056, .365, .205, .241)
  if (picture === 'nl-shop-cafe') sills(.048, .337, .214, .244)
  if (picture === 'nl-shop-black') {
    strip(.373, .383, 0, top, .029)
    strip(.617, .627, 0, top, .029)
    sills(.015, .376, .147, .164)
  }
}

/** Paint for the letters, light on dark boards and dark on light ones */
const inkOn = (board: number, k: number) => {
  const pale = ((board >> 16) * 0.3 + ((board >> 8) & 255) * 0.59 + (board & 255) * 0.11) > 125, list = pale ? ['#2a211c', '#6b1d17', '#1c3a2c', '#1d2f52'] : ['#f4eddc', '#f4eddc', '#e2c27a', '#ffffff']
  return list[Math.floor(k * 7919) % list.length]
}

/** Fascia boards, pilasters, awnings and hanging signs on every shopfront. */
export function shopfronts(t: Site) {
  const { p, pen, st, x } = t
  for (const f of t.fronts) {
    if (!f.shops.length) continue
    on(t, f)
    const r = dice(t, 480 + f.q.edge), top = p.min + f.b.ground, y0 = p.min + f.shops[0].h + 0.03, loud = EAST.has(p.code), arches = odds(t, 'arcade', 481), east = p.code === 'cn' || p.code === 'jp'
    if (arches) { arcade(t, f); continue }
    /* one board per shop, with a moulding that throws rain clear of it */
    const posts: number[] = [], muted = BOARD_COUNTRY[p.code] ?? BOARDS
    let named = 0, muralUsed = false
    const picture = p.look.shops.find(([n]) => p.opening(n) === f.b.shop)?.[0] ?? '', shown = PICTURED[picture] ?? -1, iso = p.iso ?? p.code, words = wordsOf(iso), dry = dryAt(iso), house = Math.round(p.seed * 255)
    if (f.machiya) {
      for (const s of f.shops) close(t, () => joinery(pen, picture, f.b.shop, s.s - s.w / 2, p.min + .02, s.w, s.h))
      continue
    }
    for (const s of f.shops) {
      const a = Math.max(0.06, s.s - s.w / 2 - 0.07), b = Math.min(f.q.l - 0.06, s.s + s.w / 2 + 0.07), q0 = r(), q = shown < 0 ? q0 : p.rand(490 + Math.floor(s.k / 3)), list = loud && q < 0.28 ? LOUD : muted, board = list[Math.floor(q * list.length)], paint: Paint = trim(board), h = top - y0
      // Where the front shows what is sold, its name stands over the first window only.
      const word = shown >= 0 && s.k % 3 ? '' : words[tradeOf(house, s.k, f.b.shop, shown, dry)]
      if (h < 0.25) continue
      if (loud) {
        // Light box
        pen.box(paint, a, b, y0 + 0.02, top - 0.04, 0, 0.075, F.Shown)
        pen.box(metal([0.45, 0.45, 0.44]), a - 0.02, b + 0.02, top - 0.04, top + 0.01, 0, 0.12, F.Shown)
        if (f.grade > 0 && word) {
          p.addSign?.({ text: word, x: pen.X((a + b) / 2, 0.09), y: (y0 + top) / 2 - 0.01, z: pen.Z((a + b) / 2, 0.09), nx: pen.nx, nz: pen.nz, max: b - a - 0.4, tint: q, h: Math.min(0.8, (h - 0.06) * 0.95), iso: p.iso, ink: inkOn(board, q0) })
        }
      } else {
        const m = q < 0.5 ? paint : st.trim
        pen.box(paint, a, b, y0 + 0.03, top - 0.12, 0, 0.055, F.Front | F.Sides | F.Bottom)
        pen.mould(m, a - 0.05, b + 0.05, top, [0, 0.04, 0.2, 0, 0.2, -0.045, 0.14, -0.08, 0.075, -0.14, 0, -0.15])
        if (f.grade === 0) continue
        // One name over several windows of the same shop
        named++
        if (word) {
          p.addSign?.({ text: word, x: pen.X((a + b) / 2, 0.07), y: (y0 + top - 0.12) / 2, z: pen.Z((a + b) / 2, 0.07), nx: pen.nx, nz: pen.nz, max: b - a - 0.7, tint: q, h: Math.min(0.75, (h - 0.15) * 0.95), iso: p.iso, ink: inkOn(board, q0) })
        }
        // Pilasters with brackets hold it up; neighbours share one
        const w = 0.17
        for (const e of [a + w / 2, b - w / 2]) {
          if (posts.some((q) => Math.abs(q - e) < 0.45)) continue
          posts.push(e)
          pen.box(m, e - w / 2, e + w / 2, 0.32, y0 + 0.06, 0, 0.06, F.Front | F.Sides)
          pen.box(dim(m, 0.8), e - w / 2 - 0.015, e + w / 2 + 0.015, 0, 0.32, 0, 0.085, F.Front | F.Sides | F.Top)
          if (f.grade > 1) console_(t, m, e, w, top - 0.13, Math.min(0.38, h * 0.9), 0.15)
        }
      }
      /* some are shut: a steel shutter in front of everything */
      const shut = p.rand(487 + named) < (['in', 'it', 'es', 'gr', 'mx', 'br', 'cn', 'th', 'jp', 'tr', 'ke'].includes(p.code) ? 0.08 : 0.03) && !t.p.look.shops.some(([n]) => n.startsWith('shutter-') && p.opening(n) === f.b.shop) ? SHUTTERS.filter((n) => n !== 'shutter-mural' || (!muralUsed && p.rand(489) < 0.12)).map((n) => p.opening(n)).filter((l) => l >= 0) : []
      if (shut.length) { const l = shut[Math.floor(p.rand(488) * shut.length)], w = s.w / 2 - 0.02; muralUsed ||= l === p.opening('shutter-mural'); pen.opening(l, s.s - w, s.s + w, p.min + 0.01, y0 - 0.02, 0.03, p.seed); pen.box(st.gutter, s.s - w, s.s + w, y0 - 0.2, y0 - 0.01, 0, 0.09, F.Shown) }
      if (!shut.length && f.grade > 1) close(t, () => {
        const left = s.s - s.w / 2, right = s.s + s.w / 2
        joinery(pen, picture, f.b.shop, left, p.min + .02, s.w, s.h)
        // Stone threshold with a chamfered nose and metal weather strip.
        pen.mould(dim(st.stone, .62), left, right, p.min + .052, [0, 0, .112, -.006, .125, -.02, .125, -.052, 0, -.052])
        pen.box(st.lead, left, right, p.min + .05, p.min + .058, .008, .042, F.Top | F.Front)
      })
      /* sunblind */
      if (!shut.length && r() < (x.awning ?? 0) && spare(t)) {
        const hue = CANVAS[Math.floor(r() * CANVAS.length)], reach = Math.min(1.3, 0.75 + r() * 0.6, Math.max(0.6, f.garden - 0.2)), out = p.code === 'nl' || p.code === 'gb' || p.code === 'fr' ? 0.62 : 0.7
        canopy(t, a + 0.1, b - 0.1, y0 + 0.02, y0 - out * Math.min(1, reach), 0.07, reach, cloth(hue, r() < 0.6), 0.19)
        pen.box(st.trim, a + 0.08, b - 0.08, y0 - 0.01, y0 + 0.1, 0.05, 0.13, F.Shown)
      }
    }
    /* signs that stick out into the street */
    if (r() < (x.boards ?? 0)) {
      const n = east ? 1 + Math.floor(r() * 2.5) : loud ? 1 + Math.floor(r() * 1.6) : 1
      for (let k = 0; k < n; k++) {
        const s = k % 2 ? 0.35 : f.q.l - 0.35 - (k >> 1) * 0.4, q = r()
        if (east) { const h = 1.4 + r() * 1.6, y = top + 0.35; if (y + h < t.r.eaves - 0.2 && f.free(s - 0.12, s + 0.12, y, y + h)) { f.take(s - 0.12, s + 0.12, y, y + h); upright(t, s, y, h, 0.55, q) } }
        else if (f.free(s - 0.08, s + 0.08, top + 0.12, top + 1)) { f.take(s - 0.08, s + 0.08, top + 0.12, top + 1); hanging(t, s, top + 0.2, q, r()) }
      }
    }
    // Swan-neck lamps over the board
    if (!loud && r() < 0.3 && f.grade > 1 && spare(t)) for (const s of f.shops) for (const m of [-0.28, 0.28]) { const e = s.s + m * s.w; pen.pipe(st.iron, [e, top + 0.12, 0], [e, top + 0.3, 0.22], 0.012, 4); pen.pipe(st.iron, [e, top + 0.3, 0.22], [e, top + 0.18, 0.4], 0.012, 4); pen.lathe(st.iron, pen.X(e, 0.42), pen.Z(e, 0.42), top + 0.02, [0.1, 0, 0.09, 0.05, 0.02, 0.14], 7); pen.lathe(glass([0.8, 0.6, 0.36], 2), pen.X(e, 0.42), pen.Z(e, 0.42), top, [0, 0, 0.045, 0.01, 0.05, 0.03], 6) }
  }
}

/** Something that looks like writing from afar and like nothing up close: strokes in a square, in frame coordinates. */
function glyph(t: Site, p: Paint, s: number, y: number, e: number, o: number, k: number) {
  const { pen } = t, w = e * 0.11, bit = (n: number) => ((k * 7919 * (n + 1)) % 1) > 0.42
  for (let i = 0; i < 3; i++) { const c = y + e * (0.12 + i * 0.36); if (bit(i)) pen.box(p, s + e * (bit(i + 5) ? 0.05 : 0.25), s + e * 0.95, c, c + w, o, o, F.Front) }
  for (let i = 0; i < 3; i++) { const c = s + e * (0.16 + i * 0.32); if (bit(i + 9)) pen.box(p, c, c + w, y + (bit(i + 12) ? 0.04 : e * 0.4), y + e * 0.94, o, o, F.Front) }
}
/** Tall light box standing out from the wall. */
export function upright(t: Site, s: number, y: number, h: number, w: number, k: number) {
  const { pen, st } = t, c = LOUD[Math.floor(k * LOUD.length)], paint = glass(c, 2), pale = c === 0xe8e6df || c === 0xe0a91c, ink = trim(pale ? [0.35, 0.02, 0.02] : [0.85, 0.82, 0.74]), T = 0.09, n = Math.max(2, Math.round(h / 0.5)), e = Math.min(w * 0.72, (h / n) * 0.8)
  for (const right of [true, false]) pen.side(s + (right ? T : -T), w + 0.14, right, () => { pen.box(paint, right ? 0 : 0.14, right ? w : w + 0.14, y, y + h, 0, 0, F.Front); for (let i = 0; i < n; i++) glyph(t, ink, (right ? 0 : 0.14) + (w - e) / 2, y + h - ((i + 0.5) / n) * h - e / 2, e, 0.004, (k * 13 + i * 0.37) % 1) })
  const rim = metal([0.4, 0.4, 0.39])
  pen.box(rim, s - T, s + T, y, y + h, w + 0.14, w + 0.142, F.Front); pen.box(rim, s - T, s + T, y - 0.02, y, 0.14, w + 0.14, F.Bottom | F.Front | F.Sides); pen.box(rim, s - T, s + T, y + h, y + h + 0.02, 0.14, w + 0.14, F.Top | F.Front | F.Sides)
  for (const z of [y + 0.25, y + h - 0.25]) pen.box(st.iron, s - 0.025, s + 0.025, z, z + 0.05, 0, 0.14, F.Shown)
}
/** Painted board on an iron arm. */
function hanging(t: Site, s: number, y: number, k: number, round: number) {
  const { pen, st } = t, list = BOARDS, c = trim(list[Math.floor(k * list.length)]), ink = trim(list[Math.floor(k * list.length)] === 0xe6dfcd ? [0.1, 0.05, 0.03] : [0.62, 0.45, 0.16]), e = 0.62, o0 = 0.16
  pen.box(st.iron, s - 0.014, s + 0.014, y + e + 0.07, y + e + 0.1, 0, o0 + e + 0.06, F.Shown)
  pen.pipe(st.iron, [s, y + e + 0.36, 0.01], [s, y + e + 0.1, o0 + e * 0.8], 0.009, 4)
  for (const o of [o0 + 0.1, o0 + e - 0.1]) pen.box(st.iron, s - 0.006, s + 0.006, y + e, y + e + 0.07, o - 0.006, o + 0.006, F.Sides | F.Front)
  const disc = round < 0.45
  for (const right of [true, false]) pen.side(s + (right ? 0.025 : -0.025), o0 + e, right, () => {
    const a = right ? 0 : o0, m = a + e / 2
    if (disc) { const q: number[] = [], z: number[] = []; for (let i = 0; i < 14; i++) { const v = (i / 14) * 6.28318; q.push(m + Math.cos(v) * e * 0.5, y + e / 2 + Math.sin(v) * e * 0.5); z.push(m + Math.cos(v) * e * 0.3, y + e / 2 + Math.sin(v) * e * 0.3) } pen.prism(c, q, -0.025, 0, { convex: true }); pen.plate(ink, z, 0.004) }
    else { pen.box(c, a, a + e, y, y + e, -0.025, 0, F.Front | F.Top | F.Bottom | F.Sides); pen.box(ink, a + 0.07, a + e - 0.07, y + e * 0.55, y + e * 0.63, 0, 0.004, F.Front); pen.box(ink, a + 0.13, a + e - 0.13, y + e * 0.34, y + e * 0.42, 0, 0.004, F.Front) }
  })
}

/** Round arches on piers in front of the shops, a shallow version of a covered walkway. */
function arcade(t: Site, f: Front) {
  const { pen, p, st } = t, top = f.b.ground, D = 0.42, n = Math.max(1, Math.round(f.q.l / 3.4)), w = f.q.l / n, stone = st.stone, wall: Paint = p.code === 'it' ? stone : { ...stone, c: p.wall.color, l: p.wall.surface }
  for (let k = 0; k < n; k++) {
    const a = k * w, b = a + w, r = Math.min((w - 0.5) / 2, 1.5), c = (a + b) / 2, spring = Math.min(top - r - 0.32, 2.35), high = Math.min(1, (top - 0.32 - spring) / r)
    /** Points of the arch from number i (0 right, 5 crown, 10 left) down to j */
    const arch = (i: number, j: number) => { const o: number[] = []; for (; i >= j; i--) { const v = (i / 10) * Math.PI; o.push(c + Math.cos(v) * r, spring + Math.sin(v) * r * high) } return o }
    pen.plate(wall, [b, spring, b, top, c, top, ...arch(5, 0)], D)
    pen.plate(wall, [c, top, a, top, a, spring, ...arch(10, 5)], D)
    pen.ribbon(wall, arch(10, 0), 0.02, D)
    for (const [s0, s1] of [[a, c - r], [c + r, b]]) {
      pen.box(stone, s0, s1, 0, spring, 0.02, D, F.Front | F.Sides)
      pen.box(stone, s0 - 0.04, s1 + 0.04, spring - 0.14, spring, 0.02, D + 0.05, F.Shown)
      pen.box(dim(stone, 0.75), s0 - 0.03, s1 + 0.03, 0, 0.36, 0.02, D + 0.04, F.Front | F.Sides | F.Top)
    }
    const key = spring + r * high
    pen.prism(stone, [c - 0.1, key - 0.04, c + 0.1, key - 0.04, c + 0.14, key + 0.28, c - 0.14, key + 0.28], D - 0.05, D + 0.07, { convex: true })
  }
  pen.mould(stone, 0, f.q.l, top + 0.08, [0, 0.03, D + 0.16, 0, D + 0.16, -0.08, D + 0.06, -0.16, D, -0.2, D, -0.26])
}
