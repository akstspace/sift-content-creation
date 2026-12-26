import { Skin } from '../shapes'
import { on, odds, spare, type Front, type Site } from './front'
import { F, dim, trim, wallOf, type Paint } from './pen'
import { beams, framed } from './region'
import { chains, pathOf } from './runs'

/** Sections as share of depth and height, from the top against the wall, round the outside, to the bottom. */
const CLASSIC = [0, 0.07, 1, 0, 1, -0.09, 0.93, -0.13, 0.88, -0.22, 0.78, -0.27, 0.74, -0.27, 0.74, -0.4, 0.34, -0.43, 0.34, -0.5, 0.28, -0.6, 0.2, -0.72, 0.13, -0.77, 0.13, -0.9, 0.07, -0.94, 0, -1]
const SLIM = [0, 0.05, 1, 0, 1, -0.24, 0.82, -0.36, 0.52, -0.55, 0.42, -0.82, 0, -1]
const scaled = (sec: number[], d: number, h: number) => sec.map((v, i) => v * (i % 2 ? h : d))

/** Room between the highest windows and the top of the wall, over all fronts. */
const headroom = (fronts: Front[], top: number) => fronts.reduce((m, f) => Math.min(m, f.office ? 0.5 : top - f.high), 2.2)

/** Size and place of the cornice, or null when there is none or no room for it. */
function cornice(t: Site) {
  const { p, r, st } = t
  if (!r.cornice) return null
  const flat = !r.slopes, full = r.cornice === 2, wood = p.code === 'nl' || p.code === 'us', paint = wood ? st.trim : st.stone
  const fronts = t.fronts.filter((f) => !r.slopes || (r.slopes.speed[f.q.edge] && r.slopes.gable?.side !== f.q))
  if (!fronts.length) return null
  // Wooden cornices crown the wall, stone ones sit at the level of the roof with a parapet above.
  const top = flat ? (wood || r.parapet < 0.3 ? r.eaves + r.parapet + 0.1 : r.eaves + 0.06) : r.eaves + r.slopes!.lift + 0.03
  const room = headroom(fronts, top) - 0.05
  if (room < 0.12) return null
  const h = Math.min(full ? (wood ? 0.52 : 0.66) : 0.34, room), d = Math.min(full ? (p.code === 'it' ? 0.62 : 0.5) : 0.24, h * 1.1), board = wood && full ? Math.max(0, Math.min(0.62, room - h)) : 0
  return { fronts, top, h, d, board, flat, full, wood, paint }
}
/** Cornice along the top of the street walls, with a painted frieze on wooden ones. */
export function crown(t: Site) {
  const c = cornice(t)
  if (!c) return
  const { top, h, d, board } = c, sec = scaled(c.full ? CLASSIC : SLIM, d, h)
  // Covers the coping behind it
  if (c.flat && top > t.r.eaves + 0.07) sec.unshift(-0.3, 0.02)
  if (board > 0.2) sec.splice(-2, 2, 0.05, -h, 0.05, -h - board + 0.12, 0.1, -h - board + 0.1, 0.1, -h - board + 0.04, 0, -h - board)
  for (const q of chains(c.fronts.map((f) => f.q))) t.pen.sweep(c.paint, pathOf(q.sides, q.loop), top, sec, !q.loop, !q.loop)
}
/** Brackets, dentils and panels under it. */
export function brackets(t: Site) {
  const c = cornice(t)
  if (!c || !c.full) return
  const { pen, p } = t, { fronts, top, h, d, board, wood, paint } = c
  const teeth = !wood && p.rand(401) < 0.4, rich = p.rand(402) < 0.75
  for (const f of fronts) {
    on(t, f)
    const { l } = f.q, y = top - h * 0.43, deep = d * 0.72, near = f.grade > 1
    if (f.grade === 0 || !spare(t)) continue
    if (wood && board > 0.2) {
      // Scrolled brackets reach down over the frieze, one between every two windows
      const n = Math.max(2, Math.round(l / (p.code === 'us' ? 1.05 : 2.1))), w = p.code === 'us' ? 0.13 : 0.16, H = board * 0.8 + h * 0.5
      if (rich || p.code === 'us') for (let k = 0; k <= n; k++) console_(t, dim(paint, 1.04), 0.14 + (k / n) * (l - 0.28), w, y, H, deep)
      // Panels in between
      if (near && p.code === 'us') for (let k = 0; k < n; k++) { const a = 0.14 + (k / n) * (l - 0.28) + 0.16, b = 0.14 + ((k + 1) / n) * (l - 0.28) - 0.16; if (b - a > 0.3) frameOf(t, dim(paint, 0.94), a, b, top - h - board + 0.2, top - h * 0.98, 0.05, 0.028) }
    } else if (teeth && near) {
      const n = Math.floor(l / 0.24)
      for (let k = 0; k < n; k++) { const s = ((k + 0.5) / n) * l; pen.box(paint, s - 0.055, s + 0.055, y - h * 0.14, y + 0.01, d * 0.3, d * 0.52, F.Front | F.Sides | F.Bottom) }
    } else if (rich && d > 0.3) {
      const n = Math.max(2, Math.round(l / 0.62))
      for (let k = 0; k < n; k++) { const s = ((k + 0.5) / n) * l; pen.box(paint, s - 0.075, s + 0.075, y - h * 0.17, y + 0.01, d * 0.25, deep, F.Front | F.Sides | F.Bottom) }
    }
  }
}
/** Four thin strips round a panel. */
export function frameOf(t: Site, p: Paint, s0: number, s1: number, y0: number, y1: number, o: number, w: number) {
  const { pen } = t, e = o + 0.018
  if (y1 - y0 < w * 3 || s1 - s0 < w * 3) return
  pen.box(p, s0, s1, y0, y0 + w, o, e, F.Front | F.Top); pen.box(p, s0, s1, y1 - w, y1, o, e, F.Front | F.Bottom)
  pen.box(p, s0, s0 + w, y0 + w, y1 - w, o, e, F.Front | F.Right); pen.box(p, s1 - w, s1, y0 + w, y1 - w, o, e, F.Front | F.Left)
}
/** Scrolled bracket: hangs below y, reaches out to o, tapers to the wall. */
export function console_(t: Site, p: Paint, s: number, w: number, y: number, h: number, o: number, wall = 0) {
  const d = o - wall
  // Only the front and the underside of the scroll show, besides its cheeks.
  const line = h > 0.4 && t.fine > 0.5 ? [0, y, 0, y - h * 0.2, d * 0.18, y - h * 0.34, d * 0.55, y - h * 0.44, d * 0.72, y - h * 0.68, d * 0.82, y - h, d, y - h] : [0, y, 0, y - h * 0.28, d * 0.62, y - h * 0.5, d * 0.8, y - h, d, y - h]
  t.pen.side(s + w / 2, o, true, () => { t.pen.prism(p, [...line, d, y], -w, 0, { back: true, rim: null }); t.pen.ribbon(p, line, -w, 0) })
}

/** String courses at the floors, stone layers in Dutch brick, and the plinth. */
export function bands(t: Site) {
  const { pen, p, r, st } = t, all = t.fronts.filter((f) => !f.office || f.b.ground > 0)
  if (p.kind < 0) return
  if (odds(t, 'bands', 403)) {
    const paint = p.code === 'nl' || p.rand(404) < 0.7 ? st.stone : st.trim
    if (p.code === 'nl' && p.hood === 'old') {
      for (const f of all) {
        on(t, f)
        const rows = new Set<number>()
        for (const h of f.holes) { rows.add(Math.round((h.y - 0.13) * 100)); rows.add(Math.round((h.y + h.h + 0.03) * 100)) }
        for (const y of rows) if (y / 100 > p.min + f.b.ground + 0.2 && y / 100 + 0.12 < r.eaves) pen.box(paint, 0, f.q.l, y / 100, y / 100 + 0.1, 0, 0.012, F.Front | F.Bottom)
      }
    } else for (const c of chains(all.map((f) => f.q))) {
      const f = all.find((g) => g.q === c.sides[0])!, path = pathOf(c.sides, c.loop), every = p.rand(405) < 0.45
      for (let k = f.b.ground > 0 ? 0 : 1; k < f.b.floors; k++) if (k === (f.b.ground > 0 ? 0 : 1) || every || (k === f.b.floors - 1 && f.b.floors > 3)) pen.sweep(paint, path, f.floor(k) + 0.02, [0, 0.025, 0.085, 0, 0.085, -0.06, 0.055, -0.08, 0.04, -0.15, 0, -0.17], !c.loop, !c.loop)
    }
  }
  if (p.min < 0.4 && (p.hood === 'old' || p.hood === 'row' || p.hood === 'flats' || p.hood === 'villa')) for (const f of all) plinth(t, f)
}
function plinth(t: Site, f: Front) {
  const { p, pen, st } = t
  if (f.machiya || f.b.ground > 0) return
  const h = Math.min(f.low - p.min - 0.06, p.code === 'de' || p.code === 'it' || p.code === 'fr' ? 0.75 : 0.42)
  if (h < 0.18) return
  on(t, f)
  // Dark where the rain splashes: stone in the south and west, tarred plaster up north.
  const paint = p.code === 'nl' || p.code === 'gb' || p.code === 'jp' ? dim(st.concrete, 0.42) : dim(st.stone, 0.72)
  for (const [a, b] of f.foot()) pen.mould(paint, a, b, h, [0, 0.03, 0.045, 0, 0.045, -h], false)
}

/** Corner stones, long and short by turns. */
export function quoins(t: Site) {
  if (!odds(t, 'quoins', 406) || t.p.kind < 0) return
  const { pen, st, p } = t, H = 0.34, y0 = Math.max(p.min, 0.05)
  for (const f of t.fronts) {
    if (f.q.l < 4 || f.bent || f.grade < 2 || !spare(t)) continue
    on(t, f)
    const edge = f.holes.reduce((m, h) => Math.min(m, h.s - h.w / 2, f.q.l - h.s - h.w / 2), 0.9) - 0.06, from = f.b.ground > 0 ? p.min + f.b.ground + 0.1 : y0
    if (edge < 0.28) continue
    for (let k = 0, y = from; y + H < t.r.eaves - 0.2; k++, y += H) {
      const w = Math.min(edge, k % 2 ? 0.3 : 0.52)
      pen.box(st.stone, 0, w, y + 0.012, y + H - 0.012, 0, 0.032, F.Front | F.Right | F.Top)
      pen.box(st.stone, f.q.l - w, f.q.l, y + 0.012, y + H - 0.012, 0, 0.032, F.Front | F.Left | F.Top)
    }
  }
}

/** Timber framing: posts beside the windows, rails at every storey, braces in what is left. */
export function timber(t: Site) {
  const { p, pen, r } = t
  if (p.rand(407) >= framed(p) || p.kind < 0 || p.hood === 'works' || p.hood === 'biz') return
  const wood = trim(beams(p)), o = 0.03, face = F.Front | F.Sides | F.Bottom
  for (const f of t.fronts) {
    if (f.office || f.bent || !spare(t)) continue
    on(t, f)
    const { l } = f.q, W = 0.17
    for (let k = f.b.ground > 0 || f.b.floors < 2 || p.rand(408) < 0.35 ? 0 : 1; k < f.b.floors; k++) {
      const y0 = f.floor(k), y1 = k === f.b.floors - 1 ? r.eaves : f.floor(k + 1), row = f.holes.filter((h) => h.f === k && !h.off), a = row[0]
      // Joist ends carry the upper storey
      pen.box(wood, 0, l, y0 - 0.1, y0 + 0.1, 0, o + 0.05, F.Front | F.Bottom | F.Top | F.Sides)
      pen.box(wood, 0, l, y1 - 0.26, y1 - 0.1, 0, o, face)
      const door = k === 0 && f.door ? f.door : null, posts = [0, l - W]
      for (const h of [...row, ...(door ? [door] : [])]) posts.push(h.s - h.w / 2 - W, h.s + h.w / 2)
      posts.sort((x, y) => x - y)
      const clean = posts.filter((s, i) => s >= -0.01 && s + W <= l + 0.01 && (i === 0 || s - posts[i - 1] > W * 0.8))
      for (const s of clean) pen.box(wood, s, s + W, y0 + 0.1, y1 - 0.26, 0, o, F.Front | F.Sides)
      for (let i = 0; i + 1 < clean.length; i++) {
        const s0 = clean[i] + W, s1 = clean[i + 1], hit = [...row, ...(door ? [door] : [])].find((h) => h.s > s0 && h.s < s1), w = s1 - s0
        if (w < 0.12) continue
        if (hit === door && door) continue
        if (hit) {
          pen.box(wood, s0, s1, hit.y - 0.14, hit.y, 0, o + 0.02, face | F.Top)
          if (hit.y + hit.h + 0.12 < y1 - 0.3) pen.box(wood, s0, s1, hit.y + hit.h, hit.y + hit.h + 0.12, 0, o, face)
          if (hit.y - y0 > 0.55) for (const m of [0, 1]) brace(t, wood, s0, s1, y0 + 0.1, hit.y - 0.14, o * 0.85, m === 1, 0.11)
        } else if (w > 0.42) {
          const mid = a ? a.y - 0.14 : (y0 + y1) / 2
          if (w < 1.7) brace(t, wood, s0, s1, y0 + 0.1, y1 - 0.26, o * 0.85, i < clean.length / 2 - 0.5, 0.14)
          pen.box(wood, s0, s1, mid, mid + 0.14, 0, o, face)
        }
      }
    }
  }
}
/** Diagonal board from corner to corner of a field. */
export function brace(t: Site, p: Paint, s0: number, s1: number, y0: number, y1: number, o: number, rising: boolean, w: number) {
  const ds = s1 - s0, dy = y1 - y0, l = Math.hypot(ds, dy), a = (w / 2) * (l / dy), pts = rising ? [s0, y0, s0 + a, y0, s1, y1, s1 - a, y1] : [s1 - a, y0, s1, y0, s0 + a, y1, s0, y1]
  t.pen.prism(p, pts, 0, o, { convex: true })
}
/** Blocks of dressed stone up to the first floor, for palaces and banks. */
export function rustic(t: Site) {
  const { p, pen, st } = t
  if (p.kind < 0 || p.hood !== 'old' || !['it', 'de', 'fr', 'us', 'es'].includes(p.code) || p.rand(409) > 0.3) return
  const paint: Paint = { ...wallOf(st.stone.c, p.surface('limestone')), skin: Skin.Wall }
  for (const f of t.fronts) {
    if (f.b.ground > 0 || f.b.floors < 3 || f.bent || f.grade < 2 || !spare(t)) continue
    on(t, f)
    const top = f.floor(1) - 0.16, marks = [...f.holes.filter((h) => h.f === 0 && !h.off), ...(f.door ? [f.door] : [])].sort((a, b) => a.s - b.s), H = 0.42, joint = dim(paint, 0.62)
    for (let y = 0.02; y + H < top + 0.1; y += H) {
      // One course: whole stones between the windows, cut ones where a window starts or ends halfway
      const stone = (a: number, b: number, y0: number, y1: number) => { if (b - a < 0.06 || y1 - y0 < 0.06) return; pen.box(paint, a, b, y0 + 0.02, y1 - 0.02, 0, 0.045, F.Front | F.Sides | F.Top | F.Bottom); pen.box(joint, a, b, y0 - 0.02, y0 + 0.02, 0, 0.012, F.Front) }
      let s = 0
      for (const m of marks) {
        if (m.y > y + H - 0.02 || m.y + m.h < y + 0.02) continue
        const a = m.s - m.w / 2 - 0.02, b = m.s + m.w / 2 + 0.02
        stone(s, a, y, y + H); stone(a, b, y, m.y - 0.08); stone(a, b, m.y + m.h + 0.02, y + H)
        s = b
      }
      stone(s, f.q.l, y, y + H)
    }
  }
}
