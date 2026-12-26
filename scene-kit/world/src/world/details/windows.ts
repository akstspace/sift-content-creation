import { downpipe } from '../roofs'
import { Skin, type RGB } from '../shapes'
import { close, dice, on, spare, type Site } from './front'
import { console_ } from './mouldings'
import { F, cloth, dim, metal, trim, type Paint } from './pen'
import { flowerBox } from './plants'
import { cage, leaves, surround as surround_ } from './relief'

export type Head = 'none' | 'lintel' | 'key' | 'hood' | 'pediment' | 'shade' | 'awning' | 'soldier' | 'slab' | 'chajja' | 'tiled' | 'sheet' | 'drip' | 'cap'
/** What sits above the windows, by country, region, age of the street and what the wall is made of. */
function headOf(t: Site, f: number, floors: number): Head {
  const { p: { code, hood }, region, made } = t, r = t.p.rand(420), old = hood === 'old', brick = made === 'brick'
  if (made === 'boards') return code === 'us' || code === 'nl' ? 'cap' : code === 'jp' && r < 0.6 ? 'tiled' : 'none'
  switch (region) {
    case 'in-raj': return r < 0.7 ? 'chajja' : 'none'
    case 'in-ka': return hood === 'biz' ? 'none' : r < 0.6 ? 'tiled' : 'shade'
    case 'cn-jn': return hood === 'flats' ? 'sheet' : r < 0.6 ? 'tiled' : 'none'
    case 'gb-co': return r < 0.7 ? 'drip' : 'none'
    case 'us-sw': case 'gr-cy': case 'ae-ol': case 'jp-ky': return 'none'
    case 'us-so': if (!old) return r < 0.4 ? 'sheet' : 'none'
  }
  switch (code) {
    case 'in': return hood === 'biz' ? 'none' : 'shade'
    case 'ke': return hood === 'biz' || r > 0.55 ? 'none' : 'shade'
    case 'th': return hood === 'biz' ? 'none' : r < 0.62 ? 'shade' : 'sheet'
    case 'jp': return hood === 'flats' || hood === 'biz' ? 'none' : r < 0.45 ? 'awning' : 'none'
    case 'fr': return old ? (r < 0.35 ? 'none' : f === 1 && r < 0.75 ? 'pediment' : 'hood') : brick ? 'lintel' : 'none'
    case 'it': return old ? (r < 0.3 ? 'none' : f === 1 && r > 0.6 ? 'pediment' : 'hood') : 'none'
    case 'de': return brick ? 'soldier' : old ? (r < 0.25 ? 'none' : f > 0 && f < Math.min(floors - 1, 3) && r < 0.7 ? 'pediment' : 'hood') : 'none'
    case 'gb': return old || hood === 'row' ? (r < 0.4 ? 'key' : r < 0.75 ? 'lintel' : brick ? 'soldier' : 'hood') : brick ? (r < 0.6 ? 'soldier' : 'slab') : 'none'
    case 'us': return old || hood === 'row' ? (r < 0.5 ? 'lintel' : r < 0.8 ? 'hood' : 'key') : brick ? 'soldier' : 'none'
    case 'nl': return old ? (r < 0.25 ? 'key' : r < 0.4 ? 'lintel' : brick ? 'soldier' : 'none') : brick ? (hood === 'flats' && r < 0.6 ? 'slab' : 'soldier') : 'none'
    case 'tr': case 'gr': case 'es': case 'mx': case 'br': return old ? (r < 0.5 ? 'hood' : 'none') : brick ? 'soldier' : code === 'br' && r < 0.3 ? 'shade' : 'none'
    case 'cn': return hood === 'flats' ? (r < 0.35 ? 'shade' : r < 0.8 ? 'sheet' : 'none') : r < 0.5 ? 'lintel' : 'none'
  }
  return 'none'
}
/** Barred windows on the ground floor, where the picture has none. */
const BARS: Record<string, number> = { es: 0.6, mx: 0.75, br: 0.7, it: 0.4, gr: 0.4, tr: 0.35, in: 0.6, cn: 0.5, us: 0.12 }

/** Outer joinery inside the opening, measured in hundredths like pictured.EDGE.
 * Leave the moving sash and meeting rails with the recessed glass: their position
 * shifts with the eye. Only the fixed box around them sits at the wall face. */
const BOX_FRAME: Record<string, [number, number, number]> = {
  'nl-sash-green': [8.5, 4.5, 4], 'nl-twelve': [8, 5, 5], 'nl-mansion': [8, 5, 5],
  'nl-picture': [2.5, 4, 4], 'nl-bedroom': [3.5, 5, 5], 'nl-thirties': [3.5, 4, 5], 'nl-school': [5, 6, 6],
  'sash-6': [8, 4.5, 5], 'sash-6b': [8, 4.5, 5], 'sash-8': [8, 4.5, 5], 'sash-low': [8, 4.5, 5],
  'gb-georgian': [7, 7, 6], 'gb-twelve': [8, 4.5, 5], 'casement-white': [5, 4, 4],
  'tilt-grey': [6, 6, 6], 'slide-alu': [4, 5, 5], 'in-tinted': [5, 5, 6], 'in-uPVC': [4, 4, 4],
  'in-wood-bars': [6, 6, 5], 'jp-ky-modern': [6, 5, 4], 'jp-ky-mushiko': [7, 16, 14],
}

/** Window sills: height, how far they stick out, how far they run past the window. sheet: folded metal; moulded: a profile; brick: on edge; plain: a slab with a drip groove */
type Sill = ['sheet' | 'moulded' | 'brick' | 'plain', number, number, number]
const SILL: Record<string, [Sill, Sill]> = {
  // old streets, everywhere else
  nl: [['plain', 0.07, 0.07, 0.06], ['brick', 0.1, 0.045, 0]], gb: [['plain', 0.11, 0.08, 0.08], ['plain', 0.09, 0.07, 0.07]], us: [['plain', 0.13, 0.08, 0.1], ['brick', 0.09, 0.05, 0.02]], fr: [['moulded', 0.13, 0.11, 0.1], ['plain', 0.07, 0.08, 0.06]],
  de: [['moulded', 0.13, 0.12, 0.12], ['sheet', 0.03, 0.07, 0.02]], it: [['plain', 0.05, 0.08, 0.11], ['plain', 0.04, 0.06, 0.08]], es: [['plain', 0.06, 0.07, 0.07], ['brick', 0.06, 0.05, 0.03]], gr: [['plain', 0.04, 0.08, 0.06], ['plain', 0.035, 0.07, 0.05]],
  tr: [['plain', 0.07, 0.08, 0.07], ['plain', 0.035, 0.08, 0.04]], in: [['plain', 0.07, 0.1, 0.08], ['plain', 0.05, 0.08, 0.05]], th: [['plain', 0.08, 0.08, 0.08], ['plain', 0.06, 0.07, 0.05]], cn: [['plain', 0.09, 0.07, 0.08], ['plain', 0.06, 0.07, 0.05]],
  mx: [['moulded', 0.12, 0.11, 0.1], ['plain', 0.06, 0.07, 0.06]], br: [['moulded', 0.11, 0.1, 0.09], ['plain', 0.05, 0.06, 0.05]], jp: [['plain', 0.04, 0.06, 0.03], ['sheet', 0.025, 0.05, 0.02]], ae: [['plain', 0.05, 0.05, 0.04], ['plain', 0.05, 0.05, 0.03]],
}

export function windows(t: Site) {
  const { p, pen, st, r, pic, region, made } = t, id = p.windowId, layer = p.opening(id)
  if (p.kind < 0) return
  const old = p.hood === 'old' || p.hood === 'row', boards = made === 'boards', roll = dice(t, 415)
  const stone = boards ? trim([0.62, 0.6, 0.55]) : p.code === 'nl' && p.hood !== 'old' ? dim(st.concrete, 0.55) : p.code === 'us' && made === 'stone' ? st.trim : p.hood === 'flats' || p.hood === 'biz' ? (p.code === 'de' || p.code === 'jp' ? metal([0.42, 0.43, 0.43]) : st.concrete) : p.code === 'in' ? st.concrete : p.code === 'gr' || p.code === 'tr' ? trim([0.6, 0.59, 0.56]) : st.stone
  // Frames painted or built round the window where its picture has none
  const casing = boards && !pic.framed, surround = casing || !pic.framed && !pic.shut && !pic.oriel && (old ? { fr: 0.7, it: 0.6, de: 0.75, tr: 0.6, es: 0.5, mx: 0.8, br: 0.8, gr: 0.6, us: 0, gb: 0.15, in: 0.4, th: 0.4, cn: 0.2 }[p.code] ?? 0 : { de: 0.5, br: 0.5, th: 0.5, mx: 0.4, ae: 0.4 }[p.code] ?? 0) > p.rand(421)
  const sur = casing ? trim([[0.68, 0.67, 0.62], [0.68, 0.67, 0.62], [0.6, 0.55, 0.42], [0.09, 0.1, 0.1]][Math.floor(p.rand(428) * 4)] as RGB) : region === 'mx-yu' || p.code === 'br' || p.code === 'ae' ? trim([0.66, 0.65, 0.6]) : old ? st.stone : st.trim
  const barred = p.rand(422) < (BARS[p.code] ?? 0) && !pic.barred, [how, sh, so, se] = (SILL[p.code] ?? SILL.de)[p.hood === 'old' ? 0 : 1], brick = how === 'brick' && made === 'brick'
  // Aluminium and steel frames of the East are screwed onto the wall instead of set into it.
  const edge = pic.edge ?? (p.code === 'jp' && region !== 'jp-ky' && !pic.framed ? ([2.5, 3, 3.5] as [number, number, number]) : undefined), proud = made === 'panel' || p.code === 'jp' ? 0.03 : p.hood === 'old' ? 0.055 : 0.04
  const frame = BOX_FRAME[id]
  for (const f of t.fronts) {
    if (f.office) continue
    on(t, f)
    const near = (f.q.wall?.street ?? 99) < 17
    // Allow whole rows at up to ten quads per opening. Leave half the remaining
    // close-up budget for the fixtures and eaves that follow the windows.
    const rows = frame && f.grade === 2 ? Math.floor(t.tiny / (2 * 60 * Math.max(1, f.b.bays))) : 0
    for (const h of f.holes) {
      // A huge block has spent its share by now: only the storeys near the street go on.
      if (h.off || !spare(t, h.f > 1 ? 0 : 1200)) continue
      const a = h.s - h.w / 2, b = h.s + h.w / 2, y1 = h.y + h.h, up = h.y > 1.7, high = h.y > 8 || t.grade < 2 || t.fine < 0.6 && h.f > 1, above = Math.min(r.eaves + r.parapet, h.f + 1 < f.b.floors ? f.floor(h.f + 1) + 0.1 : r.eaves) - y1
      const W = casing ? 0.11 : 0.12, wide = Math.min(f.cw - h.w - 0.04, 0.5), tall = pic.railed && h.h > 1.95, fits = surround && wide > W * 2 + 0.03 && t.grade > 0, grow = fits ? W + 0.02 : Math.min(se, wide / 2), seed = (p.seed * 133 + h.i + h.f * 57) / 97 % 1
      if (layer >= 0 && t.grade > 0 && h.y < 16) {
        if (pic.leaf) leaves(t, layer, h, pic.leaf, seed, roll, !high)
        else if (edge && !(high && proud < 0.035)) surround_(t, layer, h, edge, proud, seed, !high)
        else if (frame && !edge && !fits && !high && h.f < rows) close(t, () => surround_(t, layer, h, frame, Math.min(proud, so - .005), seed, true))
      }
      /* sill, or the edge of the floor under a window that reaches down to it */
      if (h.rail) { /* a balcony has one */ } else if (tall) { if (up) pen.box(p.hood === 'old' ? st.stone : st.concrete, a - 0.06, b + 0.06, h.y - 0.1, h.y, 0, 0.16, F.Front | F.Bottom | F.Sides) }
      else if (brick && !high) { pen.soldiers(t.wall, a - grow, b + grow, h.y - sh, h.y - 0.01, so); pen.face(dim(t.wall, 0.9), [a - grow, h.y - 0.01, so, b + grow, h.y - 0.01, so, b + grow, h.y + 0.012, 0, a - grow, h.y + 0.012, 0]) }
      else if (high) pen.box(stone, a - grow, b + grow, h.y - sh, h.y, 0, so, F.Front | (up ? F.Bottom : F.Top) | (t.grade > 1 ? F.Sides : 0))
      else pen.mould(how === 'sheet' ? st.lead : stone, a - grow, b + grow, h.y - 0.004, how === 'moulded' ? [0, 0.02, so, 0, so, -sh * 0.3, so * 0.72, -sh * 0.45, so * 0.55, -sh * 0.8, 0, -sh] : how === 'sheet' ? [0, 0.02, so, 0, so, -sh, 0, -sh] : [0, 0.02, so, 0, so, -sh * 0.62, so - 0.022, -sh * 0.62, so - 0.022, -sh, 0, -sh])
      if (fits) {
        const o = casing ? 0.032 : 0.04, m = F.Front | (high ? 0 : F.Sides)
        pen.box(sur, a - W, a, h.y, y1, 0, o, m); pen.box(sur, b, b + W, h.y, y1, 0, o, m)
        pen.box(sur, a - W, b + W, y1, y1 + Math.min(W, above - 0.02), 0, o, m | F.Bottom)
        // Eared at the corners, as plasterers like it
        if (!casing && !high && p.rand(429) < 0.4 && wide > 0.4) for (const s of [a - W, b + W]) pen.box(sur, s - 0.045, s + 0.045, y1 - 0.12, y1 + Math.min(W, above - 0.02), 0, o + 0.008, F.Front | F.Sides | F.Bottom)
      }
      const s = fits ? y1 + W : y1, room = above - (fits ? W : 0), kind = pic.headed || pic.framed && p.code !== 'in' && region !== 'cn-jn' ? 'none' : headOf(t, h.f, f.b.floors)
      if (room > 0.12 && kind !== 'none' && (t.grade > 0 || kind === 'shade')) head(t, kind, a, b, s, room, wide, near && !high, surround ? st.stone : p.hood === 'old' && p.code === 'us' ? st.stone : sur, roll())
      if (pic.caged && t.grade > 1 && h.y < 9 && spare(t)) cage(t, h, roll)
      else if (barred && h.f === 0 && f.b.ground === 0 && p.min < 1 && !h.rail) grille(t, a - 0.05, b + 0.05, h.y - 0.02, y1 + 0.03, 0.13)
    }
  }
}

function head(t: Site, kind: Head, a: number, b: number, y: number, room: number, wide: number, fine: boolean, stone: Paint, k: number) {
  const { pen, st, p, wall } = t, side = Math.max(0.03, Math.min(0.16, wide / 2 - 0.02)), c = (a + b) / 2
  if (kind === 'soldier') {
    // Bricks on end carry the wall over the window
    const h = Math.min(0.23, room - 0.02)
    pen.soldiers(dim(wall, 0.9), a - side * 0.6, b + side * 0.6, y, y + h, 0.014, fine ? F.Front | F.Bottom : F.Front)
  } else if (kind === 'slab') pen.box(st.concrete, a - side, b + side, y, y + Math.min(0.19, room - 0.02), 0, 0.025, F.Front | F.Bottom | (fine ? F.Sides : 0))
  else if (kind === 'cap') {
    const h = Math.min(0.07, room - 0.02), d = 0.075
    fine ? pen.mould(stone, a - side - 0.03, b + side + 0.03, y + h, [0, 0.02, d, 0, d, -h * 0.4, d * 0.55, -h, 0, -h]) : pen.box(stone, a - side, b + side, y, y + h, 0, d, F.Front | F.Bottom)
  } else if (kind === 'drip') {
    // Label mould: turns down at both ends to throw the rain clear
    const h = 0.09, d = 0.09, y0 = y + Math.min(0.06, room - h - 0.02), L = a - side, R = b + side
    if (y0 < y) return
    pen.mould(stone, L, R, y0 + h, [0, 0.03, d, 0, d, -h * 0.5, d * 0.5, -h, 0, -h], !fine)
    if (fine) for (const s of [L, R - 0.08]) pen.box(stone, s, s + 0.08, y0 - 0.22, y0 + 0.01, 0, d * 0.8, F.Shown)
  } else if (kind === 'lintel' || kind === 'key') {
    const h = Math.min(0.22, room - 0.02)
    if (kind === 'lintel') pen.box(stone, a - side, b + side, y, y + h, 0, 0.028, F.Front | F.Sides | F.Bottom)
    else {
      // Fanned stones; the middle one stands proud.
      const k = p.wall.color, brick: Paint = { c: [k[0] * 0.82, k[1] * 0.74, k[2] * 0.7], skin: Skin.Wall, l: p.wall.surface }
      pen.prism(brick, [a - 0.02, y, b + 0.02, y, b + side * 0.8, y + h, a - side * 0.8, y + h], 0, 0.008, { convex: true, rim: null })
      pen.prism(stone, [c - 0.07, y - 0.03, c + 0.07, y - 0.03, c + 0.11, y + h + 0.03, c - 0.11, y + h + 0.03], 0, 0.05, { convex: true })
    }
  } else if (kind === 'hood' || kind === 'pediment') {
    const h = Math.min(0.17, room * 0.55), y0 = y + Math.min(0.1, room - h - 0.02), top = y0 + h, d = 0.19
    if (h < 0.08) return
    if (!fine) pen.box(stone, a - side, b + side, y0 + h * 0.3, top, 0, d * 0.85, F.Front | F.Bottom | (t.grade > 1 ? F.Sides : 0))
    else pen.mould(stone, a - side, b + side, top, [0, 0.03, d, 0, d, -h * 0.3, d * 0.7, -h * 0.45, d * 0.45, -h * 0.8, 0, -h])
    if (fine && p.rand(427) < 0.6 && y0 - y > 0.02 && side > 0.09) for (const s of [a - side / 2, b + side / 2]) console_(t, stone, s, 0.09, top - h * 0.45, 0.32, d * 0.75)
    if (kind === 'pediment' && t.grade > 1) {
      const H = Math.min((b - a + side * 2) * 0.24, room - (top - y) - 0.02)
      if (H < 0.12) return
      const arch = p.rand(423) < 0.4, L = a - side, R = b + side, line = [R, top + 0.02]
      if (arch) for (let k = 1; k < 6; k++) line.push(c + Math.cos((k / 6) * Math.PI) * (R - c), top + 0.02 + Math.sin((k / 6) * Math.PI) * (H - 0.07))
      else line.push(c, top + H - 0.06)
      line.push(L, top + 0.02)
      pen.plate(dim(stone, 0.86), line, 0.03)
      pen.capping(stone, line, 0.06, 0, d * 0.9, 0, 0.03, false)
    }
  } else if (kind === 'shade') {
    // Concrete slab against sun and monsoon, thinner towards its edge
    const y0 = y + 0.05, d = p.code === 'in' ? 0.5 : 0.34, e = Math.max(0.05, Math.min(0.28, wide / 2 - 0.01))
    if (room < 0.2) return
    if (!fine) { pen.box(st.concrete, a - e, b + e, y0 + 0.02, y0 + 0.1, 0, d, F.Front | F.Bottom | F.Sides); return }
    pen.side(b + e, d, true, () => pen.prism(st.concrete, [0, y0 + 0.03, d, y0, d, y0 + 0.13, 0, y0 + 0.08], -(b - a + e * 2), 0, { back: true }))
  } else if (kind === 'chajja') {
    // Sloping sandstone slab on carved brackets
    const y0 = y + Math.min(0.24, room - 0.06), d = 0.55, e = Math.max(0.05, Math.min(0.24, wide / 2 - 0.01)), w = { ...wall, c: wall.c.map((v) => Math.min(0.85, v * 1.12)) as RGB }
    if (room < 0.16) return
    pen.sheet(w, [a - e, y0 - 0.2, d, b + e, y0 - 0.2, d, b + e, y0 + 0.02, 0, a - e, y0 + 0.02, 0]); pen.box(w, a - e, b + e, y0 - 0.25, y0 - 0.2, d - 0.03, d, F.Front | F.Bottom)
    if (fine) for (const s of [a - e * 0.4, b + e * 0.4]) console_(t, w, s, 0.08, y0 - 0.04, 0.3, d * 0.7)
  } else if (kind === 'tiled') {
    // A strip of tiled roof of its own
    const d = p.code === 'in' ? 0.62 : 0.42, H = d * 0.5, e = Math.max(0.05, Math.min(0.22, wide / 2 - 0.01)), y0 = y + Math.min(0.06, Math.max(0, room - H - 0.03)), roof: Paint = { c: p.roof.color, skin: Skin.Roof, l: p.roof.surface }, wood = trim(p.code === 'in' ? [0.15, 0.075, 0.04] : [0.07, 0.045, 0.03])
    if (room < H * 0.7) return
    pen.face(roof, [a - e, y0, d, b + e, y0, d, b + e, y0 + H, 0, a - e, y0 + H, 0]); pen.face(dim(wood, 0.8), [a - e, y0 + H - 0.05, 0, b + e, y0 + H - 0.05, 0, b + e, y0 - 0.05, d, a - e, y0 - 0.05, d])
    pen.box(roof, a - e, b + e, y0 - 0.05, y0, d, d, F.Front)
    if (fine) { for (const q of [0, 1]) pen.side(q ? b + e : a - e, d, q === 1, () => pen.plate(wood, q ? [0, y0 - 0.05, d, y0 + H - 0.05, d, y0 + H, 0, y0] : [0, y0 + H - 0.05, d, y0 - 0.05, d, y0, 0, y0 + H])); for (const s of [a - e * 0.5, b + e * 0.5]) pen.pipe(wood, [s, y0 - 0.03, d * 0.85], [s, y0 - 0.32, 0.01], 0.022, 4) }
  } else if (kind === 'sheet') {
    // Corrugated plastic or painted metal on a light frame, no two of one block alike
    if (k < 0.35 || room < 0.14) return
    const d = 0.45 + k * 0.25, e = Math.max(0.03, Math.min(0.2, wide / 2 - 0.02)), y0 = y + Math.min(0.24, room - 0.02), g = (k * 37) % 1, c = metal(g < 0.3 ? [0.08, 0.2, 0.42] : g < 0.5 ? [0.09, 0.27, 0.17] : g < 0.8 ? [0.5, 0.51, 0.5] : [0.4, 0.16, 0.1])
    pen.sheet(c, [a - e, y0 - 0.2, d, b + e, y0 - 0.2, d, b + e, y0, 0, a - e, y0, 0])
    if (fine) for (const s of [a - e, b + e]) { pen.side(s, d, s > c0(a, b), () => pen.sheet(c, s > c0(a, b) ? [0, y0 - 0.2, 0, d, y0 - 0.12, 0, d, y0, 0] : [0, y0 - 0.12, 0, d, y0 - 0.2, 0, 0, y0, 0])) }
  } else if (kind === 'awning') {
    // Folded sheet metal on two struts
    const d = 0.32, e = Math.max(0.04, Math.min(0.12, wide / 2 - 0.02)), y0 = y + Math.min(0.2, room - 0.03), m = st.lead
    pen.side(b + e, d, true, () => pen.prism(m, [0, y0 - 0.13, d, y0 - 0.02, d, y0, 0, y0 - 0.1], -(b - a + e * 2), 0, { back: true }))
  }
}
const c0 = (a: number, b: number) => (a + b) / 2

/** Bars standing off the wall; the pretty ones bulge at the bottom. */
export function grille(t: Site, a: number, b: number, y0: number, y1: number, o: number) {
  const { pen, st, p } = t, iron = p.code === 'mx' || p.code === 'br' || p.code === 'in' ? metal(p.rand(424) < 0.5 ? [0.6, 0.6, 0.57] : [0.03, 0.03, 0.035]) : st.iron, n = Math.max(3, Math.round((b - a) / 0.13))
  for (let k = 0; k <= n; k++) pen.bar(iron, a + ((b - a) * k) / n, y0, y1, o, 0.009)
  for (const y of [y0 + 0.04, (y0 + y1) / 2, y1 - 0.06]) pen.box(iron, a, b, y, y + 0.025, o - 0.012, o + 0.012, F.Front | F.Top | F.Bottom)
  for (const s of [a, b]) for (const y of [y0 + 0.04, y1 - 0.06]) pen.box(iron, s - 0.012, s + 0.012, y, y + 0.025, 0, o, F.Sides | F.Bottom)
}

/* ---- things people add ---- */

/** Air conditioners: a unit in the sash in America, split units on brackets elsewhere. */
export function coolers(t: Site) {
  const { p, pen, x } = t, chance = x.ac ?? 0
  if (!chance || p.kind < 0 || t.pic.cooled) return
  let left = Math.round(4 + 10 * t.fine)
  const r = dice(t, 430), hung = p.code === 'us' && !/slider|picture|chicago|balcony|condo|ribbon|jalousie|deco|adobe|viga|arch|french|gallery/.test(p.windowId)
  for (const f of t.fronts) {
    if (f.office) continue
    on(t, f)
    for (const h of f.holes) {
      const go = r() < chance * (hung ? 0.35 : 0.5), k = r(), age = r()
      if (!go || h.off || h.rail || f.grade === 0 || left <= 0 || !spare(t)) continue
      left--
      if (p.code === 'us') {
        if (!hung || h.w < 0.8 || h.y < p.min + 0.5) continue
        const w = 0.29, y = h.y + 0.03, c: Paint = metal([0.55 + k * 0.1, 0.54 + k * 0.1, 0.5 + k * 0.08])
        pen.box(c, h.s - w, h.s + w, y, y + 0.36, -0.1, 0.3, F.Front | F.Sides | F.Bottom | F.Top)
        pen.box(dim(c, 0.4), h.s - w + 0.03, h.s + w - 0.03, y + 0.05, y + 0.31, 0.3, 0.304, F.Front)
        for (let i = 0; i < 4; i++) pen.box(c, h.s - w + 0.03, h.s + w - 0.03, y + 0.08 + i * 0.06, y + 0.1 + i * 0.06, 0.3, 0.312, F.Front | F.Top | F.Bottom)
        continue
      }
      const W = 0.8, H = 0.56, spots = [[h.s, h.y - H - 0.16], [h.s + h.w / 2 + W / 2 + 0.12, h.y + 0.1], [h.s - h.w / 2 - W / 2 - 0.12, h.y + 0.1]]
      // Below the window, or beside it
      for (const [s, y] of spots) if (y > p.min + Math.max(2.5, f.b.ground + 0.06) && f.free(s - W / 2, s + W / 2 + 0.06, y - 0.08, y + H)) { f.take(s - W / 2, s + W / 2 + 0.06, y - 0.08, y + H); unit(t, s, y, W, H, k, age); break }
    }
  }
}
/** Outdoor unit with its fan, hoses and a rust-streaked bracket. */
export function unit(t: Site, s: number, y: number, W: number, H: number, k: number, age: number, o = 0.08) {
  const { pen, st } = t, D = 0.28, w = 0.5 + k * 0.2 - age * 0.12, c = metal([w, w * 0.99, w * (0.95 - age * 0.12)]), dark = metal([0.03, 0.032, 0.034])
  pen.box(c, s - W / 2, s + W / 2, y, y + H, o, o + D, y > 3 ? F.Front | F.Sides | F.Bottom : F.Shown)
  const cx = s - W * 0.12, cy = y + H / 2, R = H * 0.42, e = o + D + 0.004, disc: number[] = []
  for (let i = 0; i < 10; i++) disc.push(cx + Math.cos((i / 10) * 6.28318) * R, cy + Math.sin((i / 10) * 6.28318) * R)
  pen.plate(dark, disc, e)
  const close = y < 7 && t.grade > 1
  if (close) {
  const fan: Paint = metal([0.12, 0.125, 0.13])
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28318 + k * 5; pen.plate(fan, [cx, cy, cx + Math.cos(a) * R * 0.92, cy + Math.sin(a) * R * 0.92, cx + Math.cos(a + 0.9) * R * 0.92, cy + Math.sin(a + 0.9) * R * 0.92], e + 0.002) }
  for (let i = -2; i <= 2; i++) { const q = i * R * 0.38, m = Math.sqrt(R * R - q * q); pen.box(c, cx - m, cx + m, cy + q - 0.006, cy + q + 0.006, e, e + 0.012, F.Front) }
  }
  for (const m of [-1, 1]) { const b = s + m * W * 0.34; pen.box(st.iron, b - 0.02, b + 0.02, y - 0.04, y, 0, o + D, F.Sides | F.Bottom); if (!close) continue; pen.pipe(st.iron, [b, y - 0.03, o + D * 0.8], [b, y - 0.26, 0.01], 0.012, 4) }
  if (!close) return
  // Insulated hose up into the wall
  const hose = trim([0.6, 0.58, 0.52]), h = s + W / 2 + 0.05
  pen.pipe(hose, [s + W / 2, y + H * 0.3, o + D * 0.4], [h, y + H * 0.3, 0.05], 0.026, 5); pen.pipe(hose, [h, y + H * 0.3, 0.05], [h, y + H + 0.1, 0.04], 0.026, 5)
}

const CLOTH: RGB[] = [[0.7, 0.68, 0.64], [0.1, 0.16, 0.36], [0.5, 0.06, 0.07], [0.62, 0.42, 0.1], [0.07, 0.24, 0.22], [0.6, 0.3, 0.34], [0.04, 0.04, 0.05], [0.35, 0.45, 0.6]]
/** Washing on a line at height y. */
export function laundry(t: Site, a: number, b: number, y: number, o: number, k: number) {
  const { pen } = t, line = trim([0.5, 0.5, 0.47])
  pen.box(line, a, b, y, y + 0.008, o - 0.004, o + 0.004, F.Front | F.Bottom)
  let s = a + 0.08
  for (let i = 0; s < b - 0.3 && i < 12; i++) {
    const q = (k * 53 + i * 0.618) % 1, w = 0.28 + q * 0.5, h = 0.4 + ((q * 7) % 1) * 0.55, e = Math.min(b - 0.05, s + w), c = cloth(CLOTH[Math.floor(q * 991) % CLOTH.length])
    pen.drape(c, s, e, y, o, y < 7 && t.grade > 1 ? 5 : 3,
      (u) => h + 0.035 * (q - 0.5) * u + 0.018 * Math.sin(Math.PI * u))
    s = e + 0.05 + ((q * 5) % 1) * 0.2
  }
}
/** Rain pipes: from the gutter of a sloping roof, or from a hopper under the parapet of a flat one. */
export function drains(t: Site) {
  const { p, r, pen, st } = t, slopes = r.slopes
  if (p.min > 0.5 || r.eaves < 3 || p.hood === 'biz') return
  if (slopes) {
    // At the end of every wall that has a gutter; curved ones have one pipe
    for (const f of t.fronts) {
      if (f.machiya || !slopes.speed[f.q.edge] || f.q.l < 3 || f.grade === 0 || f.q !== f.q.run.sides[0]) continue
      on(t, f)
      const s = f.q.l - 0.16, low = f.b.ground > 0 ? p.min + f.b.ground + 0.1 : p.min
      f.take(s - 0.1, s + 0.1, low, r.eaves)
      r.cornice ? downpipe(pen, st.gutter, s, r.eaves - 0.35, 0.09, r, low) : downpipe(pen, st.gutter, s, r.eaves + slopes.lift - 0.075, slopes.over + 0.065, r, low)
    }
    return
  }
  for (const f of t.fronts) {
    if (f.q.l < 4 || f !== t.main && p.rand(425) < 0.6) continue
    const s = p.rand(426) < 0.5 ? 0.2 : f.q.l - 0.2, low = f.b.ground > 0 ? p.min + f.b.ground + 0.1 : p.min
    if (!f.free(s - 0.1, s + 0.1, low, r.eaves - 0.3, 0)) continue
    on(t, f)
    f.take(s - 0.1, s + 0.1, low, r.eaves)
    const c = p.code === 'in' || p.code === 'th' ? trim([0.5, 0.5, 0.47]) : st.gutter
    pen.box(c, s - 0.12, s + 0.12, r.eaves - 0.42, r.eaves - 0.18, 0, 0.17, F.Shown)
    downpipe(pen, c, s, r.eaves - 0.42, 0.09, r, low)
  }
}
/** Satellite dish on an arm, looking up at the sky. */
export function dish(t: Site, s: number, y: number, o: number, R: number, turn: number) {
  const { pen } = t, c = metal([0.55, 0.55, 0.53]), n = 9, ring: number[][] = [], tilt = 0.55, ca = Math.cos(turn), sa = Math.sin(turn), O = o + 0.3
  pen.pipe(c, [s, y - 0.12, o], [s, y - 0.12, O - 0.06], 0.018, 4); pen.pipe(c, [s, y - 0.12, O - 0.06], [s, y, O - 0.04], 0.018, 4)
  // Shallow bowl: rim points and the middle, pushed back
  const at = (r: number, a: number, d: number): number[] => { const u = Math.cos(a) * r, v = Math.sin(a) * r, y1 = v * Math.cos(tilt) + d * Math.sin(tilt), f = d * Math.cos(tilt) - v * Math.sin(tilt); return [s + u * ca + f * sa, y + y1, O + f * ca - u * sa] }
  for (let i = 0; i < n; i++) ring.push(at(R, (i / n) * 6.28318, 0.05))
  const mid = at(0, 0, -R * 0.22)
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; pen.sheet(c, [...a, ...b, ...mid]) }
  pen.pipe(c, at(R * 0.95, -1.57, 0.05) as [number, number, number], at(0.05, -1.57, R * 0.95) as [number, number, number], 0.012, 4)
}

/** Flower boxes, dishes and grilles that make a wall look lived in. */
export function lived(t: Site) {
  const { p, x } = t
  if (p.kind < 0) return
  const r = dice(t, 440), green = x.green ?? 0, mess = x.clutter ?? 0, flowers = p.rand(441) < green + mess * 0.3
  for (const f of t.fronts) {
    if (f.office || f.grade === 0) continue
    on(t, f)
    for (const h of f.holes) {
      const a = r(), b = r(), c = r()
      if (h.off || h.rail || h.y < p.min + 0.6 || !spare(t)) continue
      if (flowers && a < 0.5 && !t.pic.shut && !t.pic.flowery && !t.pic.railed && !t.pic.caged) flowerBox(t, h.s - h.w / 2 + 0.03, h.s + h.w / 2 - 0.03, h.y - 0.02, 0.1, b)
      if (mess && c < mess * 0.12 && h.y > 3) { const s = h.s + h.w / 2 + 0.36; if (f.free(s - 0.3, s + 0.3, h.y + 0.3, h.y + 1.1)) { f.take(s - 0.3, s + 0.3, h.y + 0.3, h.y + 1.1); dish(t, s, h.y + 0.7, 0, 0.32, -0.5) } }
      else if (mess && h.f > 0 && c > 1 - mess * 0.16 && ['it', 'cn', 'tr', 'in', 'es', 'gr', 'br', 'mx', 'ke'].includes(p.code)) {
        if (p.code === 'cn') {
          // Bamboo poles pushed out of the window
          const pole = trim([0.42, 0.33, 0.16])
          for (const m of [-0.25, 0.25]) { const s = h.s + m * h.w; t.pen.pipe(pole, [s, h.y + 0.1, 0], [s, h.y + 0.25, 1.9], 0.018, 4); t.pen.side(s, 1.85, true, () => laundry(t, 0, 1.4, h.y + 0.16, 0, b + m + 1)) }
        } else laundry(t, h.s - h.w / 2 - 0.1, h.s + h.w / 2 + 0.1, h.y - 0.02, 0.34, b)
      }
    }
  }
}
