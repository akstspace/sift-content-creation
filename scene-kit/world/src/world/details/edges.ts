import { Skin, type RGB } from '../shapes'
import { riseAt } from '../roofs'
import { close, on, spare, type Site } from './front'
import { F, dim, metal, trim, type Paint } from './pen'

/** Boards, beads and posts on the corners of a house, and the edge of the wall at its foot. */
export function corners(t: Site) {
  const { p, pen, st, made, r, region } = t, { code, hood } = p
  if (p.kind < 0 && hood !== 'works' || p.min > 2.5) return
  const wood = made === 'boards', sheet = made === 'panel' && (hood === 'works' || code === 'jp')
  // Dressed stone where rubble or brick would crumble
  const stone = wood || sheet ? 0 : ((region === 'fr-nord' || region === 'gb-co' || region === 'es-no' || region === 'gb-sc' || region === 'fr-al') && made !== 'plaster' ? 0.85 : region === 'fr-al' || region === 'nl-li' ? 0.7 : 0)
  if (!wood && !sheet && p.rand(720) >= stone) return
  // New larch cladding ends in a slim strip of its own wood instead of white boards.
  const slats = p.wall.surface === p.surface('timber-slats')
  const white = p.rand(428) * 4, c: Paint = slats ? dim(trim(p.wall.color), 0.7) : sheet ? dim(metal(p.wall.color.map((v) => Math.min(0.8, v * 1.25 + 0.03)) as RGB), 1) : region === 'nl-za' ? trim([0.7, 0.69, 0.64]) : code === 'jp' || code === 'th' ? dim(trim(p.wall.color), 0.6) : code === 'us' ? trim(([[0.68, 0.67, 0.62], [0.68, 0.67, 0.62], [0.6, 0.55, 0.42], [0.09, 0.1, 0.1]] as RGB[])[Math.floor(white)]) : st.trim
  const y0 = Math.max(p.min, 0.03), w = sheet || slats ? 0.07 : 0.13, o = sheet ? 0.02 : 0.034
  for (const f of t.fronts) {
    if (f.machiya || f.grade === 0 || f.bent || f.q.l < 2 || !spare(t, 600)) continue
    on(t, f)
    const from = f.b.ground > 0 ? p.min + f.b.ground + 0.1 : y0
    if (wood || sheet) {
      for (const [a, b] of [[-o, w], [f.q.l - w, f.q.l + o]]) pen.box(c, a, b, from, r.eaves, 0, o, F.Front | F.Sides)
      // Water table: a sloping board above the footing, and a frieze under the roof
      if (wood && !slats && !f.b.ground) { for (const [a, b] of f.foot(0.05)) pen.box(c, a, b, 0.42, 0.56, 0, o + 0.012, F.Front | F.Top | F.Bottom) }
      if (wood && !slats && r.eaves - f.high > 0.3) pen.box(c, w, f.q.l - w, r.eaves - 0.16, r.eaves, 0, o, F.Front | F.Bottom)
      continue
    }
    // Quoins: long and short by turns
    const H = region === 'gb-co' ? 0.26 : 0.36, edge = f.holes.reduce((m, h) => Math.min(m, h.s - h.w / 2, f.q.l - h.s - h.w / 2), 0.9) - 0.05, pale: Paint = region === 'fr-al' ? { ...st.stone, c: [0.5, 0.25, 0.18] } : made === 'plaster' ? st.stone : { ...st.stone, c: st.stone.c.map((v, i) => Math.min(0.8, (v + p.wall.color[i]) * 0.62)) as RGB }
    if (edge < 0.25) continue
    for (let k = 0, y = from; y + H < r.eaves - 0.05; k++, y += H) { const u = Math.min(edge, k % 2 ? 0.3 : 0.55); for (const [a, b] of [[-0.02, u], [f.q.l - u, f.q.l + 0.02]]) pen.box(pale, a, b, y + 0.008, y + H - 0.008, 0, 0.022, y < 6 ? F.Front | F.Sides | F.Top : F.Front) }
  }
}

/** Tiles that are laid as hollows and ridges, so that their ends draw a row of arches along the eaves: width of one, radius. */
const ROLLS: [RegExp, number, number][] = [[/coppi|teja|telha|keramidi/, 0.24, 0.075], [/pannen|mangalore/, 0.26, 0.05], [/kawara|cn-wa/, 0.27, 0.062], [/tiles-clay/, 0.26, 0.042]]
/** What you see of a roof from the pavement: ends of tiles and rafters, brackets of the gutter, guards against snow, the lightning rod. */
export function eaves(t: Site) {
  const { p, pen, st, r, region } = t, s = r.slopes, { code, hood } = p
  if (p.min > 2.5 || !s) return
  const roof = p.look.roofs.find(([w]) => p.surface(w.surface) === p.roof.surface)?.[0].surface ?? '', roll = ROLLS.find(([m]) => m.test(roof)), end = dim(trim(p.roof.color), 0.8), dark = trim([0.03, 0.02, 0.016])
  const base = r.eaves + s.lift, pagoda = r.shape === 'pagoda', timbered = s.over > 0.3 && (hood === 'villa' && ['de', 'es', 'us', 'jp', 'fr', 'in', 'th'].includes(code) || ['it', 'tr', 'cn'].includes(code) || region === 'de-by' || region === 'es-no' || code === 'jp')
  for (const f of t.fronts) {
    if (!s.speed[f.q.edge] || f.grade === 0 || f.q.l < 1.5) continue
    on(t, f)
    const { l } = f.q, o = s.over, ends = o < 0.02 ? 0 : o
    if (!spare(t, 300)) continue
    /* rafters carry the boards of a deep eave */
    if (timbered && !pagoda && !r.cornice) {
      const wood = code === 'it' || code === 'es' || code === 'cn' ? trim([0.12, 0.065, 0.035]) : region === 'de-by' ? trim([0.14, 0.07, 0.035]) : dim(st.trim, 0.8), n = Math.min(40, Math.round(l / (region === 'de-by' ? 0.8 : 0.55)))
      const draw = () => { for (let k = 0; k <= n; k++) { const m = 0.06 + (k / n) * (l - 0.12); pen.box(wood, m - 0.045, m + 0.045, r.eaves - 0.11, r.eaves + 0.005, 0, o - 0.05, F.Front | F.Sides | F.Bottom) } }
      if (f.grade > 1 && r.eaves < 9) { if (o > 0.6) draw(); else close(t, draw) }
    }
    /* a course of tile ends, or round end tiles in the east */
    if (roll && f.grade > 1 && r.eaves < 11 && !r.cornice && !pagoda) close(t, () => {
      const [, step, R] = roll, n = Math.min(70, Math.round((l + ends) / step)), y = base + 0.015, O = ends + 0.03, kawara = code === 'jp' || code === 'cn'
      for (let k = 0; k < n; k++) {
        const m = -ends / 2 + ((k + 0.5) / n) * (l + ends)
        if (kawara) pen.plate(end, [m - R, y, m - R * 0.7, y - R * 0.7, m, y - R, m + R * 0.7, y - R * 0.7, m + R, y, m + R * 0.7, y + R * 0.7, m, y + R, m - R * 0.7, y + R * 0.7], O + 0.012)
        else { pen.plate(dark, [m - R * 0.8, y - 0.01, m + R * 0.8, y - 0.01, m + R * 0.45, y + R * 0.72, m - R * 0.45, y + R * 0.72], O + 0.003); pen.ribbon(end, [m + R, y - 0.01, m + R * 0.6, y + R, m - R * 0.6, y + R, m - R, y - 0.01], O - 0.16, O + 0.012) }
      }
    })
    /* rows of tiles walled in under the eaves, as in the south of France */
    if (region === 'fr-mi' && !r.cornice && f.grade > 1) for (const [q, d] of [[0, 0.16], [1, 0.08]]) {
      const y = r.eaves - 0.02 - q * 0.13, n = Math.min(60, Math.round(l / 0.22))
      pen.box(t.wall, 0, l, y - 0.03, y, 0, d + 0.02, F.Front | F.Bottom)
      close(t, () => { for (let k = 0; k < n; k++) { const m = ((k + 0.5) / n) * l; pen.prism(k % 2 ? end : dim(end, 1.2), [m - 0.085, y - 0.03, m - 0.06, y - 0.09, m, y - 0.115, m + 0.06, y - 0.09, m + 0.085, y - 0.03], d - 0.06, d + 0.03, { convex: true }) } })
    }
    /* brackets of the gutter */
    if (!pagoda && !(r.cornice && f.q.front) && f.grade > 1 && r.eaves < 14) close(t, () => { const n = Math.max(2, Math.round(l / 0.85)); for (let k = 0; k <= n; k++) { const m = 0.05 + (k / n) * (l - 0.1), y = base - 0.01; pen.box(dim(st.gutter, 0.8), m - 0.014, m + 0.014, y - 0.125, y + 0.012, ends, ends + 0.145, F.Front | F.Bottom | F.Sides) } })
    /* snow */
    if ((code === 'de' || region === 'jp-ho' || region === 'fr-al') && r.shape !== 'mansard' && s.rise.length > 3 && f.grade > 1 && p.rand(731) < 0.7) {
      const run = 0.55 + ends, y = base + riseAt(s.rise, run), O = ends - run, c = metal([0.09, 0.09, 0.095])
      if (l > 3) { for (const q of [0.06, 0.15]) pen.box(c, 0.5, l - 0.5, y + q, y + q + 0.022, O, O + 0.022, F.Front | F.Top | F.Bottom); close(t, () => { for (let k = 0, n = Math.round(l / 1.1); k <= n; k++) { const m = 0.5 + (k / n) * (l - 1); pen.box(c, m - 0.015, m + 0.015, y - 0.04, y + 0.18, O - 0.02, O + 0.01, F.Front | F.Sides) } }) }
    }
    /* lightning rod: a wire over the roof and down the wall into the ground */
    if (code === 'de' && f === t.main && f.b.ground === 0 && p.rand(732) < 0.6) {
      const m = f.q.l - 0.32, c = metal([0.34, 0.35, 0.34])
      if (f.free(m - 0.02, m + 0.02, 0, r.eaves, 0)) close(t, () => { pen.box(c, m - 0.006, m + 0.006, 0, r.eaves, 0.03, 0.042, F.Front | F.Sides); for (let y = 1; y < r.eaves; y += 1.2) pen.box(c, m - 0.02, m + 0.02, y, y + 0.03, 0, 0.045, F.Front | F.Sides); if (ends) pen.pipe(c, [m, r.eaves, 0.036], [m, base - 0.02, ends + 0.15], 0.006, 3) })
    }
  }
}

/** Standing seams on roofs of sheet metal: without them such a roof is an empty plane. */
export function seams(t: Site) {
  const { p, pen, r } = t, s = r.slopes, tin = p.surface('metal-painted'), man = r.shape === 'mansard'
  if (!s || tin < 0 || p.roof.surface !== tin && !man || p.min > 2.5 || r.shape === 'pagoda' || r.shape === 'barrel' || p.area < 40) return
  const c = dim(metal(p.roof.surface === tin ? p.roof.color : t.st.lead.c), 0.86), base = r.eaves + s.lift, H = 0.032, w = 0.016
  for (const f of s.faces) {
    if (!s.speed[f.edge]) continue
    const P = f.pts, n = P.length, l = Math.hypot(P[3] - P[0], P[4] - P[1]), step = l > 24 ? 1.1 : 0.56
    if (l < 1.5) continue
    pen.within(P[0], P[1], (P[3] - P[0]) / l, (P[4] - P[1]) / l, () => {
      const pts: number[] = []
      for (let i = 0; i < n; i += 3) pts.push(pen.S(P[i], P[i + 1]), P[i + 2])
      for (let k = 0, m = Math.min(56, Math.round(l / step)); k < m; k++) {
        // Where the line up the slope enters and leaves the face
        const a = ((k + 0.5) / m) * l, cuts: number[] = []
        for (let i = 0; i < pts.length; i += 2) { const j = (i + 2) % pts.length, u = pts[i], v = pts[j]; if (u < a !== v < a) cuts.push(pts[i + 1] + ((a - u) / (v - u)) * (pts[j + 1] - pts[i + 1])) }
        cuts.sort((x, y) => x - y)
        if (cuts.length < 2 || cuts[1] - cuts[0] < 0.4) continue
        if (!spare(t)) return
        for (let q = 0; q + 3 < s.rise.length; q += 2) {
          if (man && p.roof.surface !== tin && q === 0) continue
          const t0 = Math.max(cuts[0], s.rise[q]), t1 = Math.min(cuts[1], s.rise[q + 2])
          if (t1 - t0 < 0.2 || s.rise[q + 3] - s.rise[q + 1] < (s.rise[q + 2] - s.rise[q]) * 0.06) continue
          const y0 = base + riseAt(s.rise, t0), y1 = base + riseAt(s.rise, t1)
          pen.face(c, [a - w, y0, -t0, a, y0 + H, -t0, a, y1 + H, -t1, a - w, y1, -t1]); pen.face(c, [a, y0 + H, -t0, a + w, y0, -t0, a + w, y1, -t1, a, y1 + H, -t1])
        }
      }
    })
  }
}

/** Small roofs of thatch, tile or tin that lean on the wall between ground floor and first floor. */
export function pentice(t: Site) {
  const { p, pen, region } = t, { code, hood } = p, f = t.main
  if (!f || f.machiya || f.office || f.b.floors < 2 && f.b.ground === 0 || f.bent || p.min > 0.5) return
  const old = code === 'jp' && (hood === 'old' && p.rand(740) < (region === 'jp-ky' ? 0.9 : 0.4)) || region === 'in-ka' && hood !== 'flats' && hood !== 'biz' && p.rand(740) < 0.5 || region === 'cn-jn' && hood === 'old' && p.rand(740) < 0.3
  if (!old) return
  on(t, f)
  const y0 = f.b.ground > 0 ? p.min + f.b.ground - 0.02 : f.floor(1) - 0.42, up = f.holes.filter((h) => h.f === (f.b.ground > 0 ? 0 : 1) && !h.off).reduce((m, h) => Math.min(m, h.y), y0 + 1.1), d = Math.min(code === 'in' ? 1.1 : 0.85, f.garden + 0.55), H = Math.min(d * 0.45, up - y0 - 0.12), l = f.q.l
  if (H < 0.18 || d < 0.4 || f.garden < 0.2 && code === 'in') return
  const tile: Paint = { c: p.roof.color, skin: Skin.Roof, l: p.roof.surface }, wood = trim(code === 'jp' ? [0.07, 0.045, 0.03] : [0.13, 0.07, 0.04])
  pen.face(tile, [0, y0, d, l, y0, d, l, y0 + H, 0, 0, y0 + H, 0]); pen.face(dim(wood, 0.7), [0, y0 + H - 0.08, 0, l, y0 + H - 0.08, 0, l, y0 - 0.07, d - 0.02, 0, y0 - 0.07, d - 0.02])
  pen.box(dim(trim(p.roof.color), 0.75), 0, l, y0 - 0.07, y0, 0, d, F.Front); pen.box(dim(trim(p.roof.color), 0.85), 0, l, y0 + H - 0.03, y0 + H + 0.07, 0, 0.12, F.Front | F.Top)
  for (const right of [true, false]) pen.side(right ? l : 0, d, right, () => pen.plate(wood, right ? [0, y0 - 0.07, d, y0 + H - 0.08, d, y0 + H, 0, y0] : [0, y0 + H - 0.08, d, y0 - 0.07, d, y0, 0, y0 + H]))
  for (let k = 0, n = Math.max(2, Math.round(l / 1.8)); k <= n; k++) { const s = 0.1 + (k / n) * (l - 0.2); pen.box(wood, s - 0.035, s + 0.035, y0 - 0.12, y0 - 0.05, 0, d - 0.08, F.Front | F.Sides | F.Bottom) }
  close(t, () => { for (let k = 0, n = Math.min(60, Math.round(l / 0.27)); k < n; k++) { const m = ((k + 0.5) / n) * l, R = 0.055; pen.plate(dim(trim(p.roof.color), 0.9), [m - R, y0 - 0.01, m - R * 0.6, y0 - R, m + R * 0.6, y0 - R, m + R, y0 - 0.01, m + R * 0.6, y0 + R * 0.8, m - R * 0.6, y0 + R * 0.8], d + 0.012) } })
  f.take(0, l, y0 - 0.12, y0 + H + 0.05)
}
