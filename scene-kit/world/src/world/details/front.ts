import type { Extras } from '../looks/types'
import { openingBox, type Plot } from '../plot'
import type { RoofPlan } from '../roofs'
import { Skin, type Bays, type FacadeBuilder } from '../shapes'
import { Pen, type Paint } from './pen'
import { shown, type Shown } from './pictured'
import { madeOf, regionOf, type Made, type Region } from './region'
import { bays, planOf, type Side } from './runs'
import { styleOf, type Style } from './style'

/** A window or door drawn by the shader: bay, storey, centre along the wall, bottom, width, height. */
export interface Hole {
  i: number; f: number; s: number; y: number; w: number; h: number
  /** Hidden behind something bigger, such as a bay window */ off: boolean
  /** A balcony in front leaves no room for a sill */ rail: boolean
}

/** One wall that faces a street, with everything the shader puts on it. Details ask here where there is room. */
export class Front {
  readonly b: Bays
  /** Width of a bay and height of a storey */ readonly cw: number; readonly ch: number
  readonly holes: Hole[] = []
  door: Hole | null = null
  /** Ground storey, including its doorway and rain roof, built as one timber front. */
  machiya = false
  /** How much work it gets: 2 on the street the house looks at, 1 on side streets, 0 across a wide road or a yard */ grade: 0 | 1 | 2 = 1
  /** Where the garage door is */ drive: [number, number] | null = null
  readonly shops: { s: number; w: number; h: number; /** counted along the wall, as facade.ts counts them */ k: number }[] = []
  readonly office: boolean
  /** Bottom of the lowest and top of the highest windows, also where they run on over a bend and are not listed in `holes` */ low = Infinity; high = -Infinity
  /** One of several edges that make up a curved wall: its windows straddle the edges */ readonly bent: boolean
  private taken: number[] = []

  constructor(readonly p: Plot, readonly q: Side, readonly E: number) {
    const b = (this.b = planOf(p, q, E - p.min)), size = p.openingSize(p.windowId)
    this.office = (p.kind & 1) === 1 || p.kind < 0; this.bent = q.run.sides.length > 1
    this.cw = q.run.len / Math.max(1, b.bays); this.ch = (E - p.min - b.ground) / b.floors
    if (b.ground > 0) {
      const a = sizeOf(p, p.look.shops, b.shop), n = Math.max(1, Math.floor(q.run.len / a[0] + 0.4)), sw = q.run.len / n, w = Math.min(sw - 0.24, a[0] * 1.24), h = Math.min(a[1], b.ground - 0.55)
      for (let k = 0; k < n; k++) { const s = q.u - (k + 0.5) * sw; if (s - w / 2 > -0.05 && s + w / 2 < q.l + 0.05) this.shops.push({ s, w, h, k }) }
    }
    if (p.kind >= 0 && b.doorAt >= 0) bays(q, b, 0.8, (i, s) => {
      if (i !== b.doorAt) return
      const a = sizeOf(p, p.look.doors, b.door), k = Math.min(1, (this.cw - 0.3) / a[0], (this.ch - 0.15) / a[1])
      this.door = { i, f: 0, s, y: p.min + b.ground + 0.02, w: a[0] * k, h: a[1] * k, off: false, rail: false }
      this.take(s - this.door.w / 2, s + this.door.w / 2, this.door.y, this.door.y + this.door.h)
    })
    if (!this.office && b.bays) {
      const o = openingBox(size, this.cw, this.ch)
      this.low = this.floor(0) + o.y - o.h / 2; this.high = this.floor(b.floors - 1) + o.y + o.h / 2
      bays(q, b, o.w - 0.04, (i, s) => {
        for (let f = 0; f < b.floors; f++) {
          if (f === 0 && i === b.doorAt) continue
          const y = this.floor(f) + o.y - o.h / 2
          this.holes.push({ i, f, s, y, w: o.w, h: o.h, off: false, rail: false })
          this.take(s - o.w / 2, s + o.w / 2, y, y + o.h)
        }
      })
    }
  }
  /** Height of a storey's floor above the ground. */
  floor(f: number) { return this.p.min + this.b.ground + f * this.ch }
  /** How far something may reach out over the ground before it stands in the way; roads are measured from their middle. */
  get garden() { return Math.max(0, (this.q.wall?.street ?? 0) - 4.4) }
  /** Stretches of wall at street level without the front door or the garage. */
  foot(gap = 0.02): [number, number][] {
    const out: [number, number][] = []
    let at = 0
    for (const [a, b] of [...(this.door ? [[this.door.s - this.door.w / 2, this.door.s + this.door.w / 2]] : []), ...(this.drive ? [this.drive] : [])].sort((p, q) => p[0] - q[0])) { if (a - gap - at > 0.1) out.push([at, a - gap]); at = b + gap }
    if (this.q.l - at > 0.1) out.push([at, this.q.l])
    return out
  }
  take(s0: number, s1: number, y0: number, y1: number) { this.taken.push(s0, s1, y0, y1) }
  free(s0: number, s1: number, y0: number, y1: number, gap = 0.04) {
    if (s0 < gap || s1 > this.q.l - gap || y1 > this.E) return false
    const t = this.taken
    for (let i = 0; i < t.length; i += 4) if (s0 < t[i + 1] + gap && s1 > t[i] - gap && y0 < t[i + 3] + gap && y1 > t[i + 2] - gap) return false
    return true
  }
  /** Hide the windows behind something and claim the space. */
  cover(s0: number, s1: number, y0: number, y1: number) {
    for (const h of this.holes) if (h.s + h.w / 2 > s0 && h.s - h.w / 2 < s1 && h.y + h.h > y0 && h.y < y1) h.off = true
    this.take(s0, s1, y0, y1)
  }
}
/** Size of a picture known by its layer. */
export function sizeOf(p: Plot, list: [string, number][], layer: number): [number, number] {
  for (const [n] of list) if (p.opening(n) === layer) return p.openingSize(n)
  return list.length ? p.openingSize(list[0][0]) : [1.1, 2.4]
}

/** Everything the parts of a house need to know. */
export interface Site {
  pen: Pen; p: Plot; r: RoofPlan; st: Style; x: Extras; fronts: Front[]; main: Front | null
  /** Grade of the wall being drawn on, see Front */ grade: number
  /** 1 for a house, less for a big block, whose railings and mouldings get coarser so that it costs about as much */ fine: number
  /** No more small things once the index is this long */ limit: number
  /** Index entries left for things only seen from a few steps away, see `close` */ tiny: number
  region: Region; made: Made; wall: Paint
  /** What the picture of the windows shows by itself */ pic: Shown
}
/** Gather it for one house. The walls are only studied once, because roof and details both ask. */
export function siteOf(out: FacadeBuilder, p: Plot, r: RoofPlan): Site {
  const fronts = (r.fronts ??= r.sides.filter((s) => s.front && s.l > 1.5).map((s) => new Front(p, s, r.eaves))), main = fronts.find((f) => f.door) ?? fronts.find((f) => f.q === r.front) ?? null
  let wide = 0, frontage = 0
  for (const f of fronts) {
    const d = f.q.wall!.street, near = main?.q.wall!.street ?? 0
    f.grade = f === main || (d < near + 3 && d < 15 && f.q.l > 3) ? 2 : d < 15 ? 1 : 0
    wide += f.q.l * (r.eaves - p.min); frontage += f.q.l * f.grade / 2
  }
  return {
    pen: new Pen(out, p.seed, p.min), p, r, st: styleOf(p), x: p.look.extras, fronts, main, grade: 2,
    fine: Math.max(0.3, Math.min(1, 220 / Math.max(1, wide))), limit: out.i.length + 3 * Math.min(3450, 700 + frontage * 70),
    tiny: 3 * 420, region: regionOf(p), made: madeOf(p), wall: { c: p.wall.color, skin: Skin.Wall, l: p.wall.surface }, pic: shown(p.windowId),
  }
}
/** Draw things that nobody sees from across the street: bells, vents, brackets of gutters. They have a purse of their own. */
export function close(t: Site, draw: () => void) {
  if (t.tiny <= 0) return
  const { out } = t.pen, n = out.i.length
  draw()
  const used = out.i.length - n
  t.tiny -= used; t.limit += used
}
/** Is there anything left to spend on small things? */
export const spare = (t: Site, more = 0) => t.pen.out.i.length < t.limit + more * 3
/** Does this house carry it? `k` makes every decision its own. */
export const odds = (t: Site, what: keyof Extras, k: number) => t.p.rand(k) < (t.x[what] ?? 0)
/** Draw on one wall. */
export const on = (t: Site, f: Front) => { t.grade = f.grade; return t.pen.frame(f.q.x, f.q.z, f.q.sx, f.q.sz, f.q.u) }
/** Repeatable numbers for the small things on a wall. */
export const dice = (t: Site, k: number) => { let n = 0; return () => t.p.rand(k * 1000 + n++) }
