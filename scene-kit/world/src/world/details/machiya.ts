import { Skin } from '../shapes'
import { close, spare, type Front, type Site } from './front'
import { F, cloth, dim, metal, trim, type Paint } from './pen'

/** A continuous frame at street level. The shader still supplies the panes and sliding doors
 * behind it. Keep the entrance back against the wall and bring the other bays forward. */
export function machiya(t: Site, f: Front): boolean {
  const { p, pen, region, made } = t, l = f.q.l, shop = f.b.ground > 0
  if (p.hood !== 'old' && p.hood !== 'row' || f.drive || l < 2.6 || l > 14 || f.E > 11 || f.q.run.street > 16) return false
  if (shop) {
    if (!f.shops.length || f.b.shop < 0 || f.b.shop !== p.opening('jp-shop-machiya')) return false
  } else {
    const traditional = /^jp-(ky-(machiya|sudare|mushiko)|shoji|lattice|sudare|mushiko)$/.test(p.windowId)
    if (f.b.floors < 2 || !f.b.bays || made === 'panel' || made === 'tile') return false
    if (p.hood === 'row' ? region !== 'jp-ky' || !traditional : region !== 'jp-ky' && !traditional) return false
  }
  const upper = shop ? 0 : 1, floor = f.floor(upper), base = p.min
  const ground = f.holes.filter(h => h.f < upper)
  if (f.holes.some(h => h.off) || (!shop && ground.length + Number(!!f.door) !== f.b.bays)) return false
  const head = Math.max(base + 2.08, ...ground.map(h => h.y + h.h), ...f.shops.map(s => base + .02 + s.h), f.door ? f.door.y + f.door.h : 0)
  const sill = Math.min(floor + .55, ...f.holes.filter(h => h.f === upper).map(h => h.y))
  const reach = Math.min(.61 + p.rand(742) * .23, .62 + f.garden), rise = reach * .34
  const lip = Math.max(head + .17, floor - .38), back = lip + rise
  if (back + .14 > sill || !f.free(.02, l - .02, head + .01, back + .06, 0)) return false

  const wood = trim(p.rand(743) < .55 ? 0x513627 : 0x3e3029), dark = dim(wood, .53), stone = dim(t.st.concrete, .52)
  const count = shop ? f.shops.length : f.b.bays, bay = l / count, beam = lip - .16
  const depth = .17 + p.rand(744) * .09, post = .095
  f.machiya = true
  f.cover(0, l, base, back + .06)
  pen.box(wood, 0, l, beam, back - .155 - depth * rise / reach, 0, depth, F.Shown)
  for (let k = 0; k <= count; k++) {
    const a = Math.min(l - post, Math.max(0, k * bay - post / 2))
    pen.box(wood, a, a + post, base + .15, beam, 0, depth, F.Front | F.Sides)
    pen.box(stone, a, a + post, base, base + .15, 0, depth + .02, F.Front | F.Sides | F.Top)
  }
  for (let k = 0; k < count; k++) {
    const a = k * bay + (k === 0 ? post : post / 2), b = (k + 1) * bay - (k === count - 1 ? post : post / 2)
    const entry = shop || f.door?.i === count - k - 1
    if (entry) {
      pen.box(stone, a, b, base, base + (shop ? .02 : .063), 0, depth + .085, F.Front | F.Sides | F.Top)
      if (!shop && f.door) {
        const d = f.door, top = Math.min(beam, d.y + d.h)
        for (const x of [d.s - d.w / 2, d.s + d.w / 2]) pen.box(dark, x - .035, x + .035, base + .063, top, 0, .084, F.Front | F.Sides)
        if (beam - top > .015) pen.box(dark, a, b, top, beam, 0, .084, F.Front | F.Bottom)
        if (p.rand(745) < .42 && top > base + 1.94) {
          const linen = cloth(p.rand(746) < .7 ? 0xd7c4a4 : 0x29354a), w = (b - a) / 3
          pen.box(wood, a, b, top - .052, top, depth - .04, depth, F.Front | F.Bottom)
          for (let j = 0; j < 3; j++) pen.drape(linen, a + j * w + .012, a + (j + 1) * w - .012, top - .048, depth - .02, 3, u => .63 + .012 * Math.sin(u * Math.PI))
        }
      }
      continue
    }
    const foot = base + .18, rail = foot + .32, o = depth - .055
    pen.box(stone, a, b, base, foot, 0, depth + .01, F.Front | F.Top)
    pen.box(wood, a, b, foot, rail, 0, depth, F.Front | F.Top)
    for (const y of [rail, beam - .09, beam - .49]) pen.box(dark, a, b, y, y + .09, 0, o, F.Front | F.Top | F.Bottom)
    const n = Math.min(22, Math.round((b - a) / (.105 + .025 * p.rand(747))))
    if (spare(t, -6 * n)) for (let j = 0; j < n; j++) {
      const x = a + (b - a) * (j + .5) / n
      pen.box(j % 4 ? wood : dim(wood, 1.3), x - .019, x + .019, rail, beam, o, depth - .008, F.Front | F.Sides)
    }
  }
  hisashi(t, l, lip, reach, rise, depth, wood)
  return true
}

/** Sloping tiled rain roof, with exposed rafter tails and a folded copper gutter. */
function hisashi(t: Site, l: number, y: number, d: number, rise: number, depth: number, wood: Paint) {
  const { p, pen } = t, layer = p.surface('jp-kawara'), slate = trim(0x515358)
  const tile = layer < 0 ? slate : { ...slate, skin: Skin.Roof, l: layer }
  pen.mould(tile, 0, l, y, [0, rise, d, 0, d, -.07, 0, rise - .07])
  pen.box(wood, 0, l, y - .145, y - .07, d - .09, d, F.Front | F.Sides | F.Bottom | F.Back | F.Top)
  pen.mould(metal(0x644338), 0, l, y, [d, -.075, d + .09, -.075, d + .075, -.145, d, -.16])
  const n = Math.ceil(l / .64), end = d - .09, low = rise * .09 / d - .07, high = rise * (1 - depth / d) - .07
  for (let j = 0; j < n; j++) {
    const x = (j + .5) * l / n
    // The top and nose are hidden against the roof and the fascia.
    const bottom = [0, y + high - .085, depth, y + high - .085, end, y + low - .085]
    for (const right of [false, true]) pen.side(x + (right ? .04 : -.04), end, right, () => {
      pen.plate(wood, right ? [0, y + low - .085, end - depth, y + high - .085, end, y + high - .085, end, y + rise - .07, 0, y + low] : [...bottom, end, y + low, 0, y + rise - .07])
    })
    pen.face(wood, [x - .04, y + high - .085, depth, x + .04, y + high - .085, depth, x + .04, y + low - .085, end, x - .04, y + low - .085, end])
  }
  close(t, () => {
    const count = Math.min(48, Math.round(l / .27)), cap = dim(slate, 1.3)
    for (let j = 0; j < count; j++) {
      const x = (j + .5) * l / count
      pen.plate(cap, [x - .054, y, x - .03, y - .047, x + .03, y - .047, x + .054, y, x + .03, y + .047, x - .03, y + .047], d + .008)
    }
  })
}
