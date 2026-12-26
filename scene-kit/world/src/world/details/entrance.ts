import { Skin } from '../shapes'
import { rail, thin } from './balcony'
import { close, dice, odds, on, sizeOf, type Front, type Site } from './front'
import { console_, frameOf } from './mouldings'
import { F, dim, glass, metal, trim, wallOf, type Paint } from './pen'
import { bush, leaves } from './plants'

/** Front doors: raised on steps where that is the custom, framed, sheltered and lit. */
export function entrance(t: Site) {
  const { p, pen, st } = t, f = t.main, d = f?.door
  if (!f || f.machiya || !d || p.min > 0.5 || p.area < 34) return
  on(t, f)
  const { code, hood } = p, stoop = odds(t, 'stoop', 500), old = hood === 'old' || hood === 'row', r = dice(t, 501), size = sizeOf(p, p.look.doors, f.b.door), room = f.garden
  /* How far the door is lifted off the street. */
  let rise = stoop ? (code === 'us' ? (room > 1.4 ? 1.05 + r() * 0.3 : 0.5) : code === 'nl' ? 0.5 + r() * 0.45 : code === 'gb' ? 0.34 : 0.34) : hood === 'villa' || hood === 'row' ? 0.17 : 0
  rise = Math.min(rise, f.ch - 1.95 - 0.12)
  if (room < 0.5) rise = Math.min(rise, 0.17)
  const k = Math.min(d.w / size[0], (f.ch - rise - 0.18) / size[1]), w = size[0] * k, h = size[1] * k, y = Math.max(0.02, rise), a = d.s - w / 2, b = d.s + w / 2
  const flats = hood === 'flats' || hood === 'biz', own = /arch|portone|cochere|georgian|haveli|shikumen|altbau|suburb/.test(p.look.doors.find(([n]) => p.opening(n) === f.b.door)?.[0] ?? '')
  const stone = code === 'us' && old && st.stone.l !== p.wall.surface && p.rand(507) < 0.6 ? wallOf([0.19, 0.095, 0.065], st.stone.l) : code === 'nl' ? { ...st.stone, c: [0.2, 0.215, 0.23] as [number, number, number] } : code === 'in' ? dim(st.stone, 0.75) : st.stone
  if (rise > 0.05) {
    // The picture on the wall stays at street level behind this one.
    pen.opening(f.b.door, a, b, y, y + h, 0.02, (p.seed * 3.1) % 1)
    for (const m of [0, 1]) pen.box(stone, m ? b : a - Math.max(0.1, (d.w - w) / 2 + 0.05), m ? b + Math.max(0.1, (d.w - w) / 2 + 0.05) : a, 0, y + h, 0, 0.07, F.Front | F.Sides)
    pen.box(stone, a - 0.1, b + 0.1, y + h, Math.max(y + h + 0.12, d.y + d.h + 0.03), 0, 0.07, F.Front | F.Sides | F.Bottom | F.Top)
  }
  /* steps */
  if (rise > 0.22) {
    const n = Math.max(2, Math.round(rise / 0.175)), one = rise / n, go = 0.28, cheek = code === 'us' ? 0.2 : 0
    if (code === 'nl' && f.q.l > 4.2 && rise > 0.45) {
      // Along the wall, so that the pavement stays free, with an iron rail
      const left = d.s > f.q.l / 2, D = Math.min(1.15, room), L = go * (n - 1), e0 = Math.max(0.1, a - 0.18), e1 = Math.min(f.q.l - 0.1, b + 0.18)
      pen.box(stone, e0, e1, 0, y - 0.03, 0, D, F.Front | F.Sides | F.Top); pen.box(dim(stone, 1.25), e0 - 0.03, e1 + 0.03, y - 0.09, y - 0.02, 0, D + 0.04, F.Shown)
      for (let i = 1; i < n; i++) { const s = left ? e0 - go * i : e1 + go * (i - 1); if (s > 0.02 && s + go < f.q.l) pen.box(stone, s, s + go, 0, y - one * i - 0.03, 0, D - 0.06, F.Front | F.Sides | F.Top) }
      thin(t, st.iron, e0, e1, y, D - 0.03, 0.92)
      pen.side(left ? e1 - 0.02 : e0 + 0.02, D - 0.03, left, () => thin(t, st.iron, 0, D - 0.05, y, 0, 0.92))
      const q = left ? e0 : e1, z = left ? e0 - L : e1 + L
      if (z > 0 && z < f.q.l) { pen.pipe(st.iron, [q, y + 0.9, D - 0.05], [z, one + 0.86, D - 0.05], 0.018, 5); pen.post(st.iron, z, 0, one + 0.95, D - 0.05, 0.024); pen.pipe(st.iron, [q, y + 0.42, D - 0.05], [z, one + 0.4, D - 0.05], 0.01, 4) }
    } else {
      const land = Math.max(0.35, Math.min(1.1, room - go * (n - 1))), e0 = a - 0.16, e1 = b + 0.16
      pen.box(stone, e0, e1, 0, y - 0.02, 0, land, F.Front | F.Sides | F.Top)
      for (let i = 1; i < n; i++) {
        const o = land + go * (i - 1), z = y - one * i - 0.02
        pen.box(stone, e0, e1, z - one, z - 0.045, o, o + go, F.Front | F.Sides)
        // Rounded nosing
        pen.box(dim(stone, 1.15), e0 - 0.02, e1 + 0.02, z - 0.045, z, o, o + go + 0.03, F.Shown)
      }
      const end = land + go * (n - 1)
      if (rise > 0.6) for (const s of [e0 - cheek / 2, e1 + cheek / 2]) {
        if (cheek) pen.side(s + cheek / 2, end + 0.12, true, () => pen.prism(stone, [0, 0, end + 0.12, 0, end + 0.12, y, end + 0.12 - land, y, 0.3, one * 1.4, 0, one * 1.4], -cheek, 0, { back: true }))
        /* handrail with balusters, heavy newels at the foot */
        const H = 0.86, iron = st.iron, y1 = one * 1.4
        pen.pipe(iron, [s, y + H, 0.02], [s, y + H, land], 0.03, 5); pen.pipe(iron, [s, y + H, land], [s, y1 + H, end], 0.03, 5)
        for (let i = 0, m = Math.round(end / 0.17); i <= m; i++) { const o = (i / m) * end, base = o < land ? y : y + (y1 - y) * ((o - land) / Math.max(0.01, end - land)); pen.post(iron, s, base - 0.02, base + H, o, 0.013) }
        pen.lathe(iron, pen.X(s, end + 0.06), pen.Z(s, end + 0.06), y1 - 0.02, [0.09, 0, 0.09, 0.12, 0.055, 0.17, 0.055, H - 0.02, 0.09, H + 0.02, 0.09, H + 0.08, 0.03, H + 0.12, 0.075, H + 0.2, 0.05, H + 0.28, 0, H + 0.3], 7)
      } else if (rise > 0.3 && code === 'gb') for (const s of [e0 - 0.04, e1 + 0.04]) pen.side(s, end, true, () => thin(t, st.iron, 0, end, 0.1, 0, 0.95))
    }
    f.take(a - 0.3, b + 0.3, 0, y + 1)
  } else if (rise > 0.05 && room > 0.35) { pen.box(stone, a - 0.22, b + 0.22, 0, rise, 0, 0.5, F.Front | F.Sides | F.Top) } else pen.box(dim(stone, 0.8), a - 0.05, b + 0.05, 0, 0.035, 0, 0.16, F.Front | F.Sides | F.Top)

  /* frame, hood, porch */
  const top = Math.max(y + h, rise > 0.05 ? d.y + d.h : 0) + 0.02, over = f.floor(1) + (f.holes[0] ? f.holes[0].y - f.floor(f.holes[0].f) : 0.4) - 0.12 - top, porch = odds(t, 'porch', 502), full = porch && hood === 'villa' && ['us', 'in', 'ae'].includes(code) && room > 2.4
  const columns = code === 'gb' && hood === 'old' && !flats && over > 0.45 && f.b.ground === 0 && p.rand(508) < (t.made === 'plaster' || /stucco|georgian/.test(p.windowId) ? 0.8 : 0.3)
  if (full) veranda(t, f, y, Math.min(2.2, room - 0.3))
  else if (columns && portico(t, f, a, b, y, top, over, Math.min(1.25, Math.max(0.5, room)))) f.take(a - 0.6, b + 0.6, 0, top + 0.6)
  else if (porch || (flats && p.rand(503) < 0.8)) shelter(t, f, a, b, top, over, flats || code === 'jp', Math.min(flats ? 1.4 : 1, Math.max(0.4, room)))
  else if (old && !own && code !== 'jp' && over > 0.25) {
    const W = 0.17, m = F.Front | F.Sides
    if (f.free(a - W - 0.05, a - 0.03, 0.5, y + h - 0.1, 0) && f.free(b + 0.03, b + W + 0.05, 0.5, y + h - 0.1, 0)) for (const s of [a - W, b]) { pen.box(stone, s, s + W, 0, y + h, 0, 0.1, m); pen.box(dim(stone, 0.85), s - 0.02, s + W + 0.02, 0, y + 0.22, 0, 0.13, m | F.Top); pen.box(stone, s - 0.02, s + W + 0.02, y + h - 0.12, y + h, 0, 0.13, F.Shown) }
    const H = Math.min(0.34, over * 0.8)
    pen.mould(stone, a - W - 0.05, b + W + 0.05, top + H, [0, 0.03, 0.26, 0, 0.26, -H * 0.2, 0.2, -H * 0.32, 0.13, -H * 0.45, 0.13, -H, 0, -H])
    if (code === 'us' && over > 0.8) { const c = d.s, R = (b - a) / 2 + W, arch: number[] = []; for (let i = 0; i <= 7; i++) { const v = (i / 7) * Math.PI; arch.push(c + Math.cos(v) * R, top + H + Math.sin(v) * Math.min(0.45, over - H - 0.05)) } pen.prism(stone, arch, 0, 0.09); pen.capping(stone, arch, 0.07, 0, 0.22, 0, 0.09, false) }
  }

  /* mat to wipe your feet on, iron to scrape them, brass along the foot of the door */
  if (!flats || r() < 0.4) close(t, () => {
    const o = rise > 0.05 ? 0.1 : 0.2, m = Math.min(0.38, w * 0.4)
    if (rise > 0.05 || room > 0.3) pen.box(trim(r() < 0.6 ? [0.11, 0.075, 0.045] : [0.025, 0.025, 0.027]), d.s - m, d.s + m, y, y + 0.02, o, o + 0.36, F.Front | F.Sides | F.Top)
    if ((code === 'gb' || code === 'nl' || code === 'us') && rise > 0.05) { pen.box(metal([0.45, 0.33, 0.12]), a + w * 0.16, b - w * 0.16, y + 0.05, y + 0.2, 0.02, 0.03, F.Front); pen.box(st.iron, b + 0.12, b + 0.3, y + 0.1, y + 0.115, 0.06, 0.09, F.Shown); for (const s of [b + 0.12, b + 0.285]) pen.box(st.iron, s, s + 0.015, y, y + 0.2, 0.06, 0.09, F.Front | F.Sides) }
  })

  /* lamps, bell, letter box */
  const lamp = r() < (old ? 0.55 : 0.75), ly = Math.min(y + 2.05, y + h - 0.1), pair = r() < 0.4 || code === 'us'
  if (lamp) for (const m of pair ? [-1, 1] : [1]) { const s = m > 0 ? b + 0.36 : a - 0.36; if (f.free(s - 0.12, s + 0.12, ly - 0.25, ly + 0.25, 0)) lantern(t, s, ly, r()) }
  if (r() < 0.8) { const s = a - 0.14 - (old ? 0.1 : 0); if (f.free(s - 0.06, s + 0.06, y + 1.1, y + 1.45, 0)) { pen.box(metal([0.45, 0.42, 0.34]), s - 0.05, s + 0.05, y + 1.15, y + (flats ? 1.5 : 1.3), 0, 0.105, F.Shown); pen.box(trim([0.05, 0.05, 0.05]), s - 0.02, s + 0.02, y + 1.2, y + 1.24, 0.105, 0.112, F.Shown) } }
}

/** Two columns that carry a slab with a balustrade over the front door, as in Belgravia. */
function portico(t: Site, f: Front, a: number, b: number, y: number, top: number, over: number, D: number) {
  const { pen, st } = t, white = st.trim, R = 0.15, e = 0.36, s0 = a - e, s1 = b + e, H = Math.min(0.42, over * 0.5)
  if (s0 < 0.1 || s1 > f.q.l - 0.1 || !f.free(s0 - R, a - 0.03, 0.4, top - 0.2, 0) || !f.free(b + 0.03, s1 + R, 0.4, top - 0.2, 0)) return false
  for (const s of [s0 + 0.05, s1 - 0.05]) {
    pen.lathe(white, pen.X(s, D - R), pen.Z(s, D - R), 0, [R * 1.45, 0, R * 1.45, y + 0.1, R * 1.25, y + 0.15, R * 1.2, y + 0.22, R, y + 0.28, R * 0.84, top - 0.2, R * 1.05, top - 0.16, R * 1.05, top - 0.11, R * 1.3, top - 0.05, R * 1.3, top], 10)
    pen.box(white, s - 0.13, s + 0.13, 0, top, 0, 0.09, F.Front | F.Sides)
  }
  pen.box(white, s0 - 0.14, s1 + 0.14, top, top + H * 0.6, 0, D + 0.04, F.Shown); pen.mould(white, s0 - 0.14, s1 + 0.14, top + H, [0, 0.02, D + 0.2, 0, D + 0.2, -H * 0.12, D + 0.13, -H * 0.2, D + 0.06, -H * 0.4, 0, -H * 0.4])
  if (over > H + 0.7 && D > 0.7) { const z = top + H + 0.01, i = st.iron; thin(t, i, s0, s1, z, D + 0.02, 0.62); pen.side(s0, D + 0.02, false, () => thin(t, i, 0, D, z, 0, 0.62)); pen.side(s1, D + 0.02, true, () => thin(t, i, 0, D, z, 0, 0.62)) }
  return true
}

/** Small lantern on a bracket; its glass glows after dark. */
export function lantern(t: Site, s: number, y: number, k: number) {
  const { pen, st } = t, X = pen.X(s, 0.17), Z = pen.Z(s, 0.17)
  if (k < 0.6) {
    pen.box(st.iron, s - 0.035, s + 0.035, y - 0.1, y + 0.12, 0, 0.018, F.Shown); pen.pipe(st.iron, [s, y + 0.05, 0.01], [s, y + 0.22, 0.17], 0.01, 4)
    pen.lathe(glass([0.9, 0.62, 0.32], 2), X, Z, y - 0.14, [0.045, 0, 0.075, 0.2], 6); pen.lathe(st.iron, X, Z, y + 0.06, [0.1, 0, 0.06, 0.06, 0.02, 0.09, 0, 0.14], 6); pen.lathe(st.iron, X, Z, y - 0.19, [0, 0, 0.03, 0.02, 0.05, 0.05], 6)
  } else { pen.box(st.iron, s - 0.05, s + 0.05, y - 0.13, y + 0.13, 0, 0.1, F.Shown); pen.box(glass([0.9, 0.7, 0.44], 2), s - 0.035, s + 0.035, y - 0.134, y - 0.13, 0.015, 0.085, F.Bottom); pen.box(glass([0.9, 0.7, 0.44], 2), s - 0.035, s + 0.035, y - 0.1, y - 0.04, 0.1, 0.103, F.Front) }
}

/** Roof over a door: a slab for flats and Japan, a gabled or leaning one on brackets or posts for houses. */
function shelter(t: Site, f: Front, a: number, b: number, y: number, over: number, slab: boolean, D: number) {
  const { pen, p, st } = t, tile: Paint = { c: p.roof.color, skin: Skin.Roof, l: p.roof.surface }, e = slab ? 0.35 : 0.28, s0 = Math.max(0.05, a - e), s1 = Math.min(f.q.l - 0.05, b + e)
  if (over < 0.2) return
  if (slab) {
    const c = p.code === 'jp' ? st.lead : st.concrete
    pen.box(c, s0, s1, y + 0.05, y + 0.17, 0, D, F.Shown); pen.box(metal([0.3, 0.31, 0.32]), s0 - 0.015, s1 + 0.015, y + 0.13, y + 0.2, 0, D + 0.015, F.Front | F.Sides | F.Top | F.Bottom)
    pen.box(glass([0.8, 0.72, 0.56], 2), (s0 + s1) / 2 - 0.12, (s0 + s1) / 2 + 0.12, y + 0.035, y + 0.05, D * 0.35, D * 0.35 + 0.24, F.Shown)
    if (p.code !== 'jp' && p.rand(504) < 0.5) for (const s of [s0 + 0.05, s1 - 0.05]) pen.pipe(st.iron, [s, y + 0.17, D - 0.12], [s, y + 0.17 + Math.min(0.7, over), 0.01], 0.012, 4)
    return
  }
  const R = Math.min(over - 0.05, (s1 - s0) * 0.42), posts = D > 0.8 && p.rand(505) < 0.6, m = (s0 + s1) / 2, white = st.trim, y0 = y + 0.08
  if (R > 0.35 && p.rand(506) < 0.65) {
    // Gabled, with a face board and an open truss
    for (const q of [0, 1]) { const pts = q ? [s1 + 0.08, y0 - 0.05, D + 0.1, s1 + 0.08, y0 - 0.05, 0, m, y0 + R, 0, m, y0 + R, D + 0.1] : [s0 - 0.08, y0 - 0.05, 0, s0 - 0.08, y0 - 0.05, D + 0.1, m, y0 + R, D + 0.1, m, y0 + R, 0]; pen.face(tile, pts); pen.face(dim(white, 0.7), [...pts.slice(9), ...pts.slice(6, 9), ...pts.slice(3, 6), ...pts.slice(0, 3)].map((v, i) => (i % 3 === 1 ? v - 0.05 : v))) }
    pen.capping(white, [s1 + 0.08, y0 - 0.16, m, y0 + R - 0.12, s0 - 0.08, y0 - 0.16], 0.1, D + 0.02, D + 0.12, D + 0.02, D + 0.02)
    pen.plate(dim(white, 0.9), [s0 + 0.05, y0 - 0.02, s1 - 0.05, y0 - 0.02, m, y0 + R - 0.12], D - 0.02)
  } else { const H = Math.min(0.5, over - 0.02); pen.side(s1 + 0.06, D + 0.08, true, () => pen.prism(white, [0, y0 - 0.03, D + 0.08, y0 - 0.03, D + 0.08, y0 + H - 0.03, 0, y0 + 0.02], -(s1 - s0 + 0.12), 0, { back: true })); pen.face(tile, [s0 - 0.1, y0 + 0.035, D + 0.12, s1 + 0.1, y0 + 0.035, D + 0.12, s1 + 0.1, y0 + H + 0.03, 0, s0 - 0.1, y0 + H + 0.03, 0]) }
  pen.box(white, s0, s1, y0 - 0.12, y0 - 0.02, D - 0.1, D, F.All); for (const s of [s0, s1 - 0.09]) pen.box(white, s, s + 0.09, y0 - 0.12, y0 - 0.02, 0, D - 0.1, F.Sides | F.Bottom)
  if (posts) for (const s of [s0 + 0.05, s1 - 0.05]) { pen.box(white, s - 0.05, s + 0.05, 0.02, y0 - 0.12, D - 0.1, D, F.Front | F.Sides | F.Back); pen.box(white, s - 0.075, s + 0.075, 0, 0.2, D - 0.125, D + 0.025, F.Front | F.Sides | F.Top | F.Back) }
  else for (const s of [s0 + 0.06, s1 - 0.06]) console_(t, white, s, 0.09, y0 - 0.12, 0.6, D * 0.8)
}

/** Covered porch along the whole front of a house. */
function veranda(t: Site, f: Front, y: number, D: number) {
  const { pen, p, st } = t, { l } = f.q, H = f.ch - 0.42, tile: Paint = p.code === 'us' ? { c: p.roof.color, skin: Skin.Roof, l: p.roof.surface } : st.concrete, white = st.trim, d = f.door!, left = f.drive && f.drive[0] < d.s ? f.drive[1] : 0, right = f.drive && f.drive[0] > d.s ? f.drive[0] : l, s0 = left + 0.08, s1 = right - 0.08, n = Math.max(2, Math.round((s1 - s0) / 2.7)), floor = Math.max(0.12, y - 0.02), deck: Paint = p.code === 'us' ? wallOf([0.2, 0.19, 0.18], p.surface('wood')) : st.concrete
  pen.box(deck, s0, s1, 0, floor, 0, D, F.Front | F.Sides | F.Top)
  pen.box(white, s0, s1, H - 0.06, H + 0.2, D - 0.16, D, F.Front | F.Back | F.Bottom | F.Sides); pen.face(dim(white, 0.85), [s0, H + 0.1, 0, s1, H + 0.1, 0, s1, H + 0.1, D - 0.16, s0, H + 0.1, D - 0.16])
  if (p.code === 'us') {
    const rise = Math.min(0.75, f.floor(1) + 0.45 - H), e = 0.22, y0 = H + 0.16
    pen.face(tile, [s0 - e, y0, D + e, s1 + e, y0, D + e, s1 + e, y0 + rise, 0, s0 - e, y0 + rise, 0])
    pen.box(white, s0 - e, s1 + e, y0 - 0.14, y0 + 0.005, D + e - 0.02, D + e, F.Front | F.Bottom); pen.face(dim(white, 0.8), [s0 - e, y0 - 0.02, 0, s1 + e, y0 - 0.02, 0, s1 + e, y0 - 0.12, D + e, s0 - e, y0 - 0.12, D + e])
    for (const s of [0, 1]) pen.face(white, s ? [s1, y0 - 0.02, D, s1, y0 - 0.02, 0, s1, y0 + rise - 0.03, 0, s1, y0 + 0.06, D] : [s0, y0 - 0.02, 0, s0, y0 - 0.02, D, s0, y0 + 0.06, D, s0, y0 + rise - 0.03, 0])
  } else pen.box(tile, s0 - 0.1, s1 + 0.1, H + 0.2, H + 0.32, 0, D + 0.12, F.Shown)
  const at = Array.from({ length: n + 1 }, (_, i) => s0 + 0.08 + ((s1 - s0 - 0.16) * i) / n).filter((s) => Math.abs(s - d.s) > d.w / 2 + 0.1)
  for (const s of at) { pen.box(white, s - 0.07, s + 0.07, floor, H - 0.06, D - 0.15, D - 0.01, F.Front | F.Sides | F.Back); for (const [q, w] of [[floor, 0.16], [H - 0.16, 0.1]]) pen.box(white, s - 0.1, s + 0.1, q, q + w, D - 0.18, D + 0.02, F.All) }
  for (let i = 0; i + 1 < at.length; i++) if (!(at[i] < d.s && at[i + 1] > d.s)) rail(t, 'pipe', at[i] + 0.08, at[i + 1] - 0.08, floor, D - 0.08, 0.85, false, white)
  const c = d.s, w = 0.75, m = Math.max(1, Math.round(floor / 0.18))
  for (let i = 0; i < m - 1; i++) { const z = floor * (1 - (i + 1) / m); pen.box(dim(st.concrete, 0.9), c - w, c + w, 0, z, D + i * 0.28, D + (i + 1) * 0.28, F.Front | F.Sides | F.Top) }
}

/** Sectional or roller door in an end bay. Returns the space it takes. */
export function garage(t: Site) {
  const { p, pen, st } = t, f = t.main
  if (!f || f.office || f.bent || p.min > 0.5 || f.b.ground > 0 || !odds(t, 'garage', 510) || f.q.l < 7.5) return
  on(t, f)
  const d = f.door, W = Math.min(2.6, f.q.l * 0.36), right = d ? d.s < f.q.l / 2 : p.rand(511) < 0.5, s0 = right ? f.q.l - W - 0.35 : 0.35, s1 = s0 + W, H = Math.min(2.25, f.ch - 0.35)
  if (H < 1.9 || (d && d.s + d.w / 2 + 0.2 > s0 && d.s - d.w / 2 - 0.2 < s1)) return
  // Windows behind it disappear, so the piece of wall between floor and lintel is drawn again.
  const wall: Paint = { c: p.wall.color, skin: Skin.Wall, l: p.wall.surface }, hit = f.holes.filter((h) => h.f === 0 && h.s + h.w / 2 > s0 - 0.2 && h.s - h.w / 2 < s1 + 0.2), a = Math.min(s0 - 0.16, ...hit.map((h) => h.s - h.w / 2 - 0.02)), b = Math.max(s1 + 0.16, ...hit.map((h) => h.s + h.w / 2 + 0.02)), top = Math.max(H + 0.2, ...hit.map((h) => h.y + h.h + 0.02))
  if (a < 0 || b > f.q.l || (d && d.s + d.w / 2 > a && d.s - d.w / 2 < b)) return
  f.cover(a, b, 0, top); f.drive = [a, b]
  pen.box(wall, a, s0, 0, top, 0, 0.09, F.Front | F.Sides); pen.box(wall, s1, b, 0, top, 0, 0.09, F.Front | F.Sides); pen.box(wall, s0, s1, H, top, 0, 0.09, F.Front | F.Bottom); pen.box(st.concrete, a, b, top, top + 0.05, 0, 0.12, F.Shown)
  // A picture of a real door, where one is loaded
  const pics = (p.code === 'jp' ? ['garage-grey'] : p.code === 'us' ? ['garage-white', 'garage-white', 'garage-wood'] : p.code === 'gb' ? ['garage-green', 'garage-white'] : ['garage-grey', 'garage-wood', 'garage-white']).map((n) => p.opening(n)).filter((l) => l >= 0)
  if (pics.length) { pen.opening(pics[Math.floor(p.rand(513) * pics.length)], s0, s1, 0, H, 0.012, p.seed); drive(); return }
  function drive() { const g = Math.min(6, f!.garden); if (g > 1) pen.box(dim(st.concrete, 0.8), s0 - 0.1, s1 + 0.1, 0, 0.03, 0, g, F.Front | F.Sides | F.Top) }
  const c = p.code === 'jp' ? metal([0.42, 0.42, 0.4]) : p.rand(512) < 0.6 ? trim([0.62, 0.61, 0.58]) : trim([0.13, 0.15, 0.16]), n = p.code === 'jp' ? 14 : 4
  pen.box(dim(c, 0.4), s0, s1, 0, H, 0, 0.018, F.Front)
  for (let i = 0; i < n; i++) {
    const y0 = 0.02 + (i / n) * (H - 0.02), y1 = 0.02 + ((i + 1) / n) * (H - 0.02) - 0.014
    pen.box(c, s0, s1, y0, y1, 0, 0.03, F.Front | F.Top)
    if (n === 4) for (let k = 0; k < 4; k++) frameOf(t, dim(c, 0.86), s0 + (k / 4) * W + 0.07, s0 + ((k + 1) / 4) * W - 0.07, y0 + 0.09, y1 - 0.08, 0.02, 0.02)
  }
  drive()
}

/** Roller doors with a ramp, bumpers and a lamp, on works. */
export function docks(t: Site) {
  const { p, pen, st } = t, f = t.main
  if (!f || p.hood !== 'works' || p.kind < 0 || f.bent || p.min > 0.5 || f.b.ground > 0 || f.q.l < 9 || t.r.eaves < 3.6 || p.rand(515) > 0.8) return
  on(t, f)
  const W = 3.4, H = Math.min(3.8, t.r.eaves - 0.5), n = Math.max(1, Math.min(4, Math.floor(f.q.l / 9))), c = metal([[0.42, 0.43, 0.43], [0.06, 0.14, 0.26], [0.3, 0.05, 0.035], [0.5, 0.5, 0.47]][Math.floor(p.rand(516) * 4)] as [number, number, number]), wall: Paint = { c: p.wall.color, skin: Skin.Wall, l: p.wall.surface }, black = trim([0.015, 0.015, 0.016])
  for (let i = 0; i < n; i++) {
    const m = ((i + 0.5) / n) * f.q.l, s0 = m - W / 2, s1 = m + W / 2, hit = f.holes.filter((h) => h.y < H + 0.4 && h.s + h.w / 2 > s0 - 0.25 && h.s - h.w / 2 < s1 + 0.25), a = Math.min(s0 - 0.18, ...hit.map((h) => h.s - h.w / 2 - 0.02)), b = Math.max(s1 + 0.18, ...hit.map((h) => h.s + h.w / 2 + 0.02)), top = Math.max(H + 0.25, ...hit.map((h) => h.y + h.h + 0.02)), d = f.door
    if (a < 0.05 || b > f.q.l - 0.05 || top > t.r.eaves || (d && d.s + d.w / 2 > a && d.s - d.w / 2 < b)) continue
    f.cover(a, b, 0, top)
    pen.box(wall, a, s0, 0, top, 0, 0.12, F.Front | F.Sides); pen.box(wall, s1, b, 0, top, 0, 0.12, F.Front | F.Sides); pen.box(wall, s0, s1, H, top, 0, 0.12, F.Front | F.Bottom); pen.box(st.gutter, a - 0.03, b + 0.03, top, top + 0.04, 0, 0.16, F.Shown)
    pen.box(dim(c, 0.45), s0, s1, 0, H, 0, 0.02, F.Front)
    for (let k = 0, q = 16; k < q; k++) pen.box(c, s0, s1, 0.03 + (k / q) * (H - 0.03), 0.03 + ((k + 1) / q) * (H - 0.03) - 0.02, 0, k % 2 ? 0.025 : 0.035, F.Front | F.Top)
    for (const s of [s0 - 0.02, s1 - 0.1]) pen.box(black, s, s + 0.12, 0.35, 0.95, 0.12, 0.24, F.Shown)
    pen.box(st.iron, m - 0.18, m + 0.18, top + 0.2, top + 0.32, 0, 0.3, F.Shown); pen.box(glass([0.85, 0.8, 0.66], 2), m - 0.14, m + 0.14, top + 0.195, top + 0.2, 0.08, 0.28, F.Bottom)
  }
}

/** Front garden: hedge, wall, railings or pickets with a gate opposite the door. */
export function fence(t: Site) {
  const { p, pen, st } = t, f = t.main, { code } = p
  if (!f || p.min > 0.5 || p.area < 40 || f.b.ground > 0) return
  // Spiked railings keep people out of the sunken yards in front of London terraces.
  const area = code === 'gb' && p.hood === 'old' && t.region !== 'gb-co' && !!f.door && p.rand(522) < 0.65
  if (!area && !odds(t, 'fence', 520)) return
  const g = Math.min(area ? 1.5 : code === 'us' && p.hood === 'villa' ? 4.5 : 3.2, f.garden)
  if (g < (area ? 0.75 : 1.1) || f.q.l < 4) return
  on(t, f)
  const { l } = f.q, k = p.rand(521), gate = f.door ? f.door.s : l / 2, gw = 0.6
  const kinds: Record<string, string[]> = { nl: ['hedge', 'hedge', 'low'], de: ['hedge', 'picket', 'low'], gb: ['low', 'hedge', 'iron'], us: p.hood === 'row' ? ['iron', 'iron', 'low'] : ['picket', 'hedge'], jp: ['block', 'block', 'bars'], in: ['high', 'high', 'bars'], fr: ['bars', 'low', 'hedge'], it: ['bars', 'high'], es: ['bars', 'high'], ae: ['high'], br: ['high', 'bars'], mx: ['high'], th: ['bars', 'high'], tr: ['bars', 'low'], gr: ['bars', 'low'], cn: ['high'] }
  const list = kinds[code] ?? ['low', 'hedge'], kind = area ? 'iron' : list[Math.floor(k * list.length)], wall: Paint = kind === 'block' ? dim(st.concrete, 0.9) : { c: p.wall.color, skin: Skin.Wall, l: p.wall.surface }
  /** One straight run in the current frame, standing on o = 0 */
  const piece = (a: number, b: number) => {
    if (b - a < 0.25) return
    const cap = (y: number, T: number) => pen.box(st.concrete, a - 0.02, b + 0.02, y, y + 0.06, -T - 0.03, 0.03, F.All)
    if (kind === 'hedge') hedge(t, a, b, 0.85 + k * 0.5, 0.5, k)
    else if (kind === 'picket') {
      const white = code === 'us' ? trim([0.74, 0.73, 0.69]) : wallOf([0.23, 0.16, 0.1], p.surface('wood')), n = Math.min(80, Math.round((b - a) / 0.15))
      for (const y of [0.28, 0.72]) pen.box(white, a, b, y, y + 0.07, -0.06, -0.025, F.All)
      for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; pen.prism(white, [s - 0.04, 0.08, s + 0.04, 0.08, s + 0.04, 0.88, s, 0.96, s - 0.04, 0.88], -0.025, 0, { back: true, convex: true, rim: null }) }
    } else if (kind === 'bars' || kind === 'iron') {
      const low = kind === 'iron' ? 0.16 : 0.5, H = kind === 'iron' ? 1.05 : 1.5
      pen.box(kind === 'iron' ? st.stone : wall, a, b, 0, low, -0.18, 0, F.All); if (kind === 'bars') cap(low, 0.18)
      rail(t, 'iron', a, b, low + 0.02, -0.08, H - low, true, code === 'us' || code === 'gb' ? metal([0.012, 0.012, 0.014]) : st.iron)
      if (kind === 'iron') for (let i = 0, n = Math.min(70, Math.round((b - a) / 0.14)); i <= n; i++) { const s = a + ((b - a) * i) / n; pen.sheet(st.iron, [s - 0.02, H - 0.01, -0.08, s + 0.02, H - 0.01, -0.08, s, H + 0.1, -0.08]) }
    } else {
      const H = kind === 'low' ? 0.62 : kind === 'block' ? 1.35 : 1.5, T = 0.16
      pen.box(wall, a, b, 0, H, -T, 0, F.Front | F.Back | F.Sides); cap(H, T)
      if (kind === 'low' && k > 0.2) hedge(t, a, b, 1.15, 0.5, k, 0.3)
      if (kind === 'block') for (let i = 0, n = Math.floor((b - a) / 1.2); i < n; i++) { const s = a + ((i + 0.5) / n) * (b - a); pen.box(dim(wall, 0.35), s - 0.19, s + 0.19, H - 0.42, H - 0.24, 0, 0.004, F.Front) }
    }
  }
  const open: [number, number][] = [[gate - gw, gate + gw]]
  if (f.drive) open.push([f.drive[0] - 0.2, f.drive[1] + 0.2])
  open.sort((a, b) => a[0] - b[0])
  pen.within(pen.X(0, g), pen.Z(0, g), pen.sx, pen.sz, () => {
    let s = 0.05
    for (const [a, b] of [...open, [l - 0.05, l]]) { piece(s, Math.min(l - 0.05, a)); s = Math.max(s, b) }
    // Gate posts and the gate itself, left ajar
    if (kind !== 'hedge') for (const m of [gate - gw, gate + gw]) { const H = kind === 'low' ? 0.95 : kind === 'picket' ? 1.1 : kind === 'iron' ? 1.2 : 1.72, w = kind === 'picket' || kind === 'iron' ? 0.055 : 0.15; if (m > 0.1 && m < l - 0.1) { pen.box(kind === 'picket' ? trim([0.74, 0.73, 0.69]) : kind === 'iron' ? st.iron : wall, m - w, m + w, 0, H, -w * 1.6, w * 0.4, F.Front | F.Back | F.Sides); pen.box(kind === 'iron' ? st.iron : st.concrete, m - w - 0.03, m + w + 0.03, H, H + 0.07, -w * 1.6 - 0.03, w * 0.4 + 0.03, F.All) } }
    if (kind !== 'hedge' && kind !== 'low') rail(t, 'iron', gate - gw + 0.17, gate + gw - 0.17, 0.05, -0.08, kind === 'bars' || kind === 'high' || kind === 'block' ? 1.3 : 0.9, true)
  })
  if (g > 1.4) for (const right of [false, true]) pen.side(right ? l - 0.05 : 0.05, g, right, () => piece(0.02, g - 0.05))
  /* path to the door and something green */
  pen.box(dim(st.concrete, 0.85), gate - 0.5, gate + 0.5, 0, 0.025, 0, g, F.Front | F.Sides | F.Top)
  if (g > 1.6) for (let i = 0; i < 5; i++) { const s = 0.5 + p.rand(530 + i) * (l - 1), o = 0.4 + p.rand(540 + i) * (g - 1), R = 0.25 + p.rand(550 + i) * 0.35; if (open.some(([a, b]) => s > a - R && s < b + R)) continue; bush(t, pen.X(s, o), pen.Z(s, o), -0.04, R, R * (1.3 + p.rand(570 + i) * 0.7), p.rand(580 + i), leaves(t, [0.05 + p.rand(560 + i) * 0.03, 0.1, 0.03])) }
}
/** Clipped hedge, never quite straight. */
function hedge(t: Site, a: number, b: number, H: number, T: number, k: number, back = 0) {
  const { pen } = t, n = Math.max(1, Math.round((b - a) / 0.5)), c = leaves(t, [0.045 + k * 0.02, 0.085 + k * 0.02, 0.025]), at = (i: number, j: number) => ((k * 91 + i * 0.618 + j * 0.37) % 1 - 0.5) * 0.09
  for (let i = 0; i < n; i++) {
    const s0 = a + ((b - a) * i) / n, s1 = a + ((b - a) * (i + 1)) / n, f0 = -back + at(i, 0), f1 = -back + at(i + 1, 0), h0 = H + at(i, 1), h1 = H + at(i + 1, 1), z0 = -back - T + at(i, 2), z1 = -back - T + at(i + 1, 2)
    pen.face(c, [s0, 0, f0 - 0.05, s1, 0, f1 - 0.05, s1, h1 - 0.1, f1, s0, h0 - 0.1, f0]); pen.face(c, [s0, h0 - 0.1, f0, s1, h1 - 0.1, f1, s1, h1, f1 - 0.1, s0, h0, f0 - 0.1])
    pen.face(dim(c, 1.15), [s0, h0, f0 - 0.1, s1, h1, f1 - 0.1, s1, h1, z1, s0, h0, z0]); pen.face(dim(c, 0.8), [s1, 0, z1, s0, 0, z0, s0, h0, z0, s1, h1, z1])
  }
  pen.box(c, a, b, 0, H - 0.05, -back - T + 0.02, -back - 0.02, F.Sides)
}
