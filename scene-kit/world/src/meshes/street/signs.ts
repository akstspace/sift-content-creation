import * as THREE from 'three'
import type { Finish } from '../kit'
import type { Picture } from './atlas'
import { ALU, ANTHRACITE, BLACK, GALV, GREY_WOOD, HOLE, STEEL, WHITE, enamel, granite, type Recipe } from './finishes'
import { at, front, type P3, type StreetKit } from './kit'

/** Road signs, street names and parking machines in the manner of each country. Words and colours: prints.ts. */
type Form = 'rect' | 'disc' | 'oct' | 'up' | 'down' | 'dia' | 'house'
interface Plate { pic: Picture; w: number; h: number; form?: Form }
const P = (pic: Picture, w: number, h: number, form?: Form): Plate => ({ pic, w, h, form })
const BACK: Finish = { color: 0x8b9092, rough: 0.5, metal: 0.55 }

function outline(f: Form | undefined, w: number, h: number) {
  const s = new THREE.Shape(), x = w / 2, y = h / 2
  const path = (p: [number, number][], r: number) => p.forEach(([a, b], i) => { // corners rounded by r
    const [c, d] = p[(i + p.length - 1) % p.length], [e, g] = p[(i + 1) % p.length], l0 = Math.hypot(c - a, d - b), l1 = Math.hypot(e - a, g - b)
    const q: P3 = [a + ((c - a) * r) / l0, b + ((d - b) * r) / l0, 0]
    i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1]); s.quadraticCurveTo(a, b, a + ((e - a) * r) / l1, b + ((g - b) * r) / l1)
  })
  if (f === 'disc') s.absarc(0, 0, x, 0, Math.PI * 2, false)
  else if (f === 'oct') path(Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.cos(a) * x * 1.0824, Math.sin(a) * y * 1.0824] }), 0.006)
  else if (f === 'up') path([[-x, -y], [x, -y], [0, y]], 0.03)
  else if (f === 'down') path([[-x, y], [0, -y], [x, y]], 0.03)
  else if (f === 'dia') path([[0, -y], [x, 0], [0, y], [-x, 0]], 0.03)
  else if (f === 'house') path([[-x, -y], [x, -y], [x, y * 0.1], [0, y], [-x, y * 0.1]], 0.02)
  else path([[-x, -y], [x, -y], [x, y], [-x, y]], Math.min(0.025, y * 0.3))
  return s
}
/** Sheet metal plate facing -z before m: printed face, folded rim, bare back. `both` prints the back as well. */
export function plate(k: StreetKit, p: Plate, m: THREE.Matrix4, both = false, back = BACK) {
  const s = outline(p.form, p.w, p.h), n = k.far ? 2 : k.mid ? 5 : 10
  const face = () => { const g = new THREE.ShapeGeometry(s, n), q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) / p.w + 0.5, q.getY(i) / p.h + 0.5); return g }
  const f = m.clone().multiply(at(0, 0, 0, 0, Math.PI))
  if (!k.far) k.extrude(s, 0.013, 0, back, f.clone().multiply(at(0, 0, -0.013)), n)
  k.pic(p.pic, face(), { ...WHITE, rough: 0.34 }, f.clone().multiply(at(0, 0, 0.0008)))
  if (both) k.pic(p.pic, face(), { ...WHITE, rough: 0.34 }, m.clone().multiply(at(0, 0, 0.0142)))
  else if (k.far) k.add(face(), back, m)
  else for (const q of p.h > 0.3 ? [-0.27, 0.27] : [0]) k.add(new THREE.BoxGeometry(p.w * 0.86 * (p.form === 'up' ? 0.5 - q : p.form === 'down' ? 0.5 + q : p.form === 'dia' ? 1 - 2 * Math.abs(q) : p.form === 'disc' || p.form === 'oct' ? 0.84 : 1), 0.03, 0.014), ALU, m.clone().multiply(at(0, q * p.h, 0.02)))
}
/** Clamp that holds a plate to a round post */
const clamp = (k: StreetKit, r: number, y: number, z = 0) => { if (k.fine) k.turn([[r, y - 0.014], [r + 0.004, y - 0.013], [r + 0.004, y + 0.013], [r, y + 0.014]], STEEL, { seg: 20, z }).box(0.05, 0.024, 0.03, 0.003, STEEL, 0, y, z - r - 0.008).bolt([r + 0.012, y, z], [1, 0, 0], 0.005) }

type PostKind = 'tube' | 'square' | 'band' | 'black' | 'white' | 'cast'
/** The post by country, up to height h; returns how far its front is from the axis */
function mast(k: StreetKit, kind: PostKind, h: number, x = 0) {
  const o = (r: number) => ({ x, seg: 20, r })
  if (kind === 'square') { // perforated square tube
    k.box(0.045, h, 0.045, 0.004, GALV, x, h / 2, 0)
    if (k.fine) for (let y = 0.12; y < h - 0.02; y += 0.0508) for (const s of [-1, 1]) k.add(new THREE.CircleGeometry(0.0065, 6), HOLE, at(x, y, s * 0.0229, 0, s < 0 ? Math.PI : 0)).add(new THREE.CircleGeometry(0.0065, 6), HOLE, at(x + s * 0.0229, y, 0, 0, (s * Math.PI) / 2))
    k.box(0.057, 0.22, 0.057, 0.003, GALV, x, 0.09, 0); k.collar(0.06, x); return 0.0235
  }
  const r = kind === 'black' ? 0.038 : 0.03, f = kind === 'black' ? enamel(0x1b1d1e, 0.42) : kind === 'white' ? enamel(0xd9dbd8, 0.45) : kind === 'cast' ? enamel(0x26342d, 0.4) : GALV
  if (kind === 'band') { const n = k.far ? 5 : 9; for (let i = 0; i < n; i++) k.turn([[r, (i * h) / n], [r, ((i + 1) * h) / n]], enamel(i % 2 ? 0xe9e6dc : 0x1b1c1d, 0.5), o(r)) }
  else k.turn([[r, 0], [r, h]], f, o(r))
  k.turn([[r + 0.002, h - 0.03], [r + 0.002, h - 0.002], [r * 0.8, h + 0.01], [0, h + 0.014]], kind === 'cast' ? f : BLACK, o(r))
  if (kind === 'cast') k.turn([[0.1, 0], [0.1, 0.05], [0.075, 0.08], [0.06, 0.3], [0.045, 0.34], [r, 0.38]], f, o(r)).turn([[r, h], [0.05, h + 0.02], [0.03, h + 0.05], [0.045, h + 0.09], [0.012, h + 0.15], [0, h + 0.16]], f, o(r))
  else k.collar(r * 1.6, x)
  return r + 0.001
}

/** Sizes in metres: Europe 60 cm discs, America inches. One list per shape, from the top down. */
const TRAFFIC: Record<string, { post: PostKind; low?: number; signs: Plate[][] }> = {
  nl: { post: 'tube', signs: [[P('nl-p', 0.4, 0.5), P('nl-hours', 0.4, 0.176)], [P('no-park', 0.6, 0.6, 'disc'), P('arrows', 0.4, 0.13)], [P('nl-fietspad', 0.6, 0.6, 'disc')], [P('no-entry', 0.6, 0.6, 'disc'), P('nl-except', 0.4, 0.176)]] },
  de: { post: 'tube', signs: [[P('no-halt', 0.6, 0.6, 'disc'), P('arrows', 0.42, 0.135)], [P('priority', 0.62, 0.62, 'rect')], [P('de-zone', 0.6, 0.7)], [P('nl-p', 0.42, 0.525), P('de-p', 0.42, 0.185)]] },
  fr: { post: 'tube', signs: [[P('no-entry', 0.6, 0.6, 'disc'), P('fr-sauf', 0.42, 0.185)], [P('no-park', 0.6, 0.6, 'disc'), P('fr-livraison', 0.42, 0.185)], [P('cross', 0.55, 0.55)], [P('fr-p', 0.42, 0.525)]] },
  gb: { post: 'black', signs: [[P('gb-zone', 0.5, 0.62)], [P('gb-permit', 0.3, 0.348)], [P('no-entry', 0.6, 0.6, 'disc'), P('gb-oneway', 0.45, 0.16)], [P('gb-giveway', 0.75, 0.656, 'down')]] },
  it: { post: 'tube', signs: [[P('no-park', 0.6, 0.6, 'disc'), P('it-tow', 0.42, 0.252)], [P('it-ztl', 0.6, 0.77)], [P('it-oneway', 0.8, 0.286)], [P('cross', 0.6, 0.6)]] },
  es: { post: 'tube', signs: [[P('no-park', 0.6, 0.6, 'disc'), P('es-carga', 0.42, 0.22)], [P('es-yield', 0.7, 0.612, 'down')], [P('es-oneway', 0.8, 0.286)], [P('cross', 0.6, 0.6)]] },
  gr: { post: 'tube', signs: [[P('no-park', 0.6, 0.6, 'disc'), P('gr-stop-hours', 0.42, 0.185)], [P('gr-warn', 0.8, 0.7, 'up')], [P('stop', 0.6, 0.6, 'oct')]] },
  tr: { post: 'tube', signs: [[P('tr-stop', 0.6, 0.6, 'oct')], [P('no-park', 0.6, 0.6, 'disc'), P('tr-tow', 0.42, 0.185)], [P('cross', 0.6, 0.6)]] },
  us: { post: 'square', signs: [[P('stop', 0.762, 0.762, 'oct'), P('us-allway', 0.457, 0.165)], [P('us-nopark', 0.305, 0.457), P('us-2hr', 0.305, 0.457)], [P('us-oneway', 0.914, 0.32)], [P('us-25', 0.61, 0.8)]] },
  in: { post: 'band', signs: [[P('no-park', 0.6, 0.6, 'disc'), P('in-nopark', 0.5, 0.26)], [P('40', 0.6, 0.6, 'disc')], [P('in-horn', 0.6, 0.6, 'disc')]] },
  jp: { post: 'white', signs: [[P('jp-stop', 0.8, 0.7, 'down')], [P('40-jp', 0.6, 0.6, 'disc'), P('no-park', 0.6, 0.6, 'disc'), P('jp-hours', 0.4, 0.128)], [P('jp-school', 0.72, 0.68, 'house')], [P('jp-oneway', 0.9, 0.3)]] },
  cn: { post: 'tube', signs: [[P('cn-stop', 0.6, 0.6, 'oct')], [P('no-park', 0.6, 0.6, 'disc'), P('cn-tow', 0.42, 0.185)], [P('cross', 0.6, 0.6)], [P('40', 0.6, 0.6, 'disc')]] },
  mx: { post: 'square', signs: [[P('mx-stop', 0.6, 0.6, 'oct')], [P('mx-nopark', 0.61, 0.61), P('mx-tow', 0.61, 0.268)], [P('mx-oneway', 0.76, 0.228)], [P('40', 0.61, 0.61)]] },
  th: { post: 'band', signs: [[P('th-stop', 0.6, 0.6, 'oct')], [P('no-park', 0.6, 0.6, 'disc'), P('th-nopark', 0.42, 0.185)], [P('th-school', 0.75, 0.75, 'dia')]] },
  br: { post: 'tube', signs: [[P('br-stop', 0.6, 0.6, 'oct')], [P('br-nopark', 0.5, 0.5, 'disc')], [P('br-bump', 0.65, 0.65, 'dia')], [P('40', 0.5, 0.5, 'disc')]] },
  ae: { post: 'tube', signs: [[P('ae-stop', 0.6, 0.6, 'oct')], [P('ae-p', 0.45, 0.63)], [P('no-halt', 0.6, 0.6, 'disc'), P('ae-nopark', 0.5, 0.26)], [P('cross', 0.6, 0.6)]] },
}
const LANDS = Object.keys(TRAFFIC)

const traffic: Recipe = {
  local: LANDS, shapes: (l) => TRAFFIC[l || 'nl'].signs.length, swap: 34, cull: 220,
  make(k, land, shape) {
    const t = TRAFFIC[land || 'nl'], list = t.signs[shape % t.signs.length], tall = list.reduce((s, p) => s + p.h + 0.02, 0), top = Math.max(2.15 + tall, 2.75) + 0.02, lean = (k.rnd() - 0.5) * 0.07
    k.rank = 6
    const z = mast(k, t.post, top + 0.03)
    k.rank = 1
    let y = top
    for (const p of list) {
      const c = y - p.h / 2, turn = lean + (k.rnd() - 0.5) * 0.05
      plate(k, p, at(0, c, 0, 0, turn).multiply(at(0, 0, -z - 0.03)))
      if (t.post === 'square') for (const q of [-0.4, 0.4]) k.bolt([Math.sin(-turn) * (z + 0.03), c + q * p.h, -z - 0.031], [0, 0, -1], 0.008)
      else for (const q of p.h > 0.3 ? [-0.27, 0.27] : [0]) clamp(k, z, c + q * p.h)
      y -= p.h + 0.02
    }
    if (k.fine) { // what ends up on every post
      if (shape % 2 === 0) k.wrap('stickers', z + 0.002, 1.3, 1.44, -1.9, 0.9, GALV); else k.wrap('torn', z + 0.002, 1.12, 1.42, -1.6, 1.7, GALV)
      k.card('stickers', 0.13, 0.09, at(0.07, top - 0.22, 0.012 - z), BACK, [0.33, 0, 0.33, 1])
      if (shape === 1) k.tube([[z + 0.004, 0.62, 0.01], [0.01, 0.58, -z - 0.006], [-z - 0.004, 0.63, 0.01], [0, 0.66, z + 0.006], [z + 0.005, 0.62, 0]], 0.006, { color: 0x24406e, rough: 0.5 }, 20, 6).box(0.05, 0.07, 0.022, 0.006, BLACK, 0.012, 0.56, -z - 0.016) // a lock somebody left
      k.grit(0.34)
    }
  },
}

/** blades: two crossing name plates on a mast · post: one plate on a post · low: a board on two short legs · hang: tall narrow block plate */
interface Named { kind: 'blades' | 'post' | 'low' | 'twin'; pics: Picture[]; w: number; h: number; post: PostKind; y: number }
const N = (kind: Named['kind'], pics: Picture[], w: number, h: number, post: PostKind, y: number): Named => ({ kind, pics, w, h, post, y })
const NAMES: Record<string, Named> = {
  nl: N('post', ['nl-name'], 0.75, 0.164, 'tube', 2.45), de: N('blades', ['de-name', 'de-name'], 0.8, 0.1625, 'tube', 2.6), fr: N('post', ['fr-name'], 0.6, 0.3, 'cast', 2.4), gb: N('low', ['gb-name'], 0.92, 0.204, 'black', 0.5), ke: N('low', ['ke-name'], 0.92, 0.204, 'black', 0.5),
  it: N('twin', ['it-name'], 0.8, 0.4, 'cast', 2.0), es: N('twin', ['es-name'], 0.62, 0.31, 'cast', 1.9), gr: N('post', ['gr-name'], 0.7, 0.2, 'tube', 2.5), tr: N('post', ['tr-name'], 0.6, 0.182, 'tube', 2.45),
  us: N('blades', ['us-name-1', 'us-name-2'], 0.76, 0.19, 'square', 2.75), in: N('low', ['in-name'], 1.1, 0.432, 'band', 0.75), jp: N('post', ['jp-name'], 0.16, 0.52, 'white', 2.2), cn: N('twin', ['cn-name'], 1.35, 0.38, 'white', 2.25),
  mx: N('blades', ['mx-name', 'mx-name'], 0.7, 0.225, 'square', 2.6), th: N('blades', ['th-name', 'th-name'], 0.9, 0.281, 'cast', 2.6), br: N('blades', ['br-name', 'br-name'], 0.7, 0.2, 'tube', 2.6), ae: N('twin', ['ae-name'], 0.95, 0.305, 'white', 2.2),
}
const names: Recipe = {
  local: Object.keys(NAMES), swap: 30, cull: 180,
  make(k, land) {
    const n = NAMES[land || 'nl'], [a, b] = n.pics
    k.rank = 6
    if (n.kind === 'low' || n.kind === 'twin') {
      const s = n.w * (n.kind === 'low' ? 0.36 : 0.5) + (n.kind === 'twin' ? 0.035 : 0), top = n.y + n.h / 2
      for (const q of [-1, 1]) mast(k, n.post, n.kind === 'low' ? top - 0.02 : top + 0.06, q * s)
      k.rank = 1
      const thick = land === 'it' || land === 'es'
      if (thick) k.box(n.w, n.h, 0.035, 0.004, land === 'it' ? { surf: 'limestone', color: 0xd9d3c4, rough: 0.6 } : granite(0xcfc6b4), 0, n.y, 0).card(a, n.w - 0.004, n.h - 0.004, front(0, n.y, -0.0182), { color: 0xd9d3c4, rough: 0.5 })
      else plate(k, P(a, n.w, n.h), at(0, n.y, n.kind === 'low' ? -0.045 : -0.02), n.kind === 'twin')
      if (thick) for (const q of [-1, 1]) k.box(n.w + 0.06, 0.02, 0.05, 0.003, enamel(0x26342d, 0.4), 0, n.y + q * (n.h / 2 + 0.011), 0)
      if (k.fine) { for (const q of [-1, 1]) k.grit(0.3, 0.3, q * s); if (n.kind === 'low') k.card('scribble', 0.24, 0.12, front(n.w * 0.2, n.y - 0.02, -0.0475), WHITE) }
      return
    }
    const z = mast(k, n.post, n.y + (n.kind === 'blades' ? n.h + 0.04 : n.h / 2 + 0.05))
    k.rank = 1
    if (n.kind === 'post') {
      plate(k, P(a, n.w, n.h), at(land === 'jp' ? 0 : n.w * 0.12, n.y, -z - 0.03)); for (const q of [-0.27, 0.27]) clamp(k, z, n.y + q * n.h)
    } else [a, b].forEach((p, i) => { // extruded blades, printed on both sides
      const m = at(0, n.y + (i ? n.h * 0.58 : -n.h * 0.48), 0, 0, i ? Math.PI / 2 : 0), on = land === 'us' ? 0 : n.w / 2 + 0.03, q = m.clone().multiply(at(on, 0, -0.007))
      plate(k, P(p, n.w, n.h), q, true); k.add(new THREE.BoxGeometry(n.w, 0.012, 0.02), ALU, q.clone().multiply(at(0, n.h / 2, 0.007))).add(new THREE.BoxGeometry(n.w, 0.012, 0.02), ALU, q.clone().multiply(at(0, -n.h / 2, 0.007)))
      if (land !== 'us') k.add(new THREE.BoxGeometry(0.05, n.h * 0.7, 0.03), ALU, m.clone().multiply(at(0.045, 0, 0)))
    })
    if (k.fine) k.wrap('stickers', z + 0.002, 1.2, 1.32, -1.2, 1.4, GALV).grit(0.34)
  },
}

/** American single-space coin meter: cast head with a dome window on a pipe, two to a post. */
function coin(k: StreetKit) {
  const g = enamel(0x5c6468, 0.42), head = (x: number) => {
    const s = new THREE.Shape(); s.moveTo(-0.075, 0); s.lineTo(0.075, 0); s.quadraticCurveTo(0.1, 0.09, 0.098, 0.17); s.absarc(0, 0.17, 0.098, 0, Math.PI, false); s.quadraticCurveTo(-0.1, 0.09, -0.075, 0)
    k.extrude(s, 0.1, 0.014, g, at(x, 1.16, -0.05), 16)
    k.add(new THREE.CircleGeometry(0.074, k.far ? 8 : 24, 0, Math.PI), { color: 0x20262a, rough: 0.12 }, front(x, 1.332, -0.0505)).card('us-box', 0.1, 0.034, front(x, 1.352, -0.0512), { color: 0x20262a, rough: 0.12 }, [0, 0, 1, 1])
    k.box(0.12, 0.05, 0.006, 0.002, { color: 0xd9dcda, rough: 0.35 }, x, 1.296, -0.052).box(0.004, 0.026, 0.004, 0, HOLE, x + 0.03, 1.25, -0.0515).box(0.034, 0.04, 0.004, 0.002, STEEL, x + 0.03, 1.25, -0.051)
    k.turn([[0, 0], [0.02, 0], [0.018, 0.012], [0, 0.014]], STEEL, { m: at(x - 0.035, 1.245, -0.05, -Math.PI / 2), seg: 18 }).box(0.008, 0.036, 0.014, 0.002, STEEL, x - 0.035, 1.245, -0.068)
    k.turn([[0, 0], [0.016, 0], [0.014, 0.006], [0, 0.007]], STEEL, { m: at(x, 1.195, -0.05, -Math.PI / 2), seg: 16 }).turn([[0.034, 1.07], [0.036, 1.14], [0.05, 1.165], [0, 1.17]], g, { x, seg: 20 })
  }
  k.turn([[0.03, 0], [0.03, 1.0]], GALV, { seg: 20 }).tube([[-0.12, 1.08, 0], [-0.08, 1.02, 0], [0, 1.0, 0], [0.08, 1.02, 0], [0.12, 1.08, 0]], 0.026, GALV, 14, 14); head(-0.125); head(0.125)
  k.collar(0.05).wrap('stickers', 0.0312, 0.66, 0.78, -1.4, 1.2, GALV).wrap('us-box', 0.0312, 0.88, 0.93, -0.7, 0.7, { color: 0x1d4f8a, rough: 0.4 }).grit(0.36)
}
/** European ticket machine: steel case on a foot, solar panel, P sign on top. */
const ticket: Recipe = { local: ['us', 'nl', 'de', 'fr', 'gb', 'it', 'es', 'tr', 'ae'], make(k, land) {
  if (land === 'us') return coin(k)
  const f = land === 'gb' ? enamel(0x1a1c1e, 0.4) : land === 'fr' ? enamel(0x3a4a42, 0.4) : land === 'ae' ? enamel(0xd9d6cc, 0.4) : ANTHRACITE, pic = (land ? `${land}-meter` : 'nl-meter') as Picture
  k.box(0.4, 0.02, 0.34, 0.004, GALV, 0, 0.01, 0).box(0.32, 0.08, 0.26, 0.008, BLACK, 0, 0.06, 0).box(0.36, 1.46, 0.27, 0.03, f, 0, 0.83, 0)
  k.box(0.31, 0.66, 0.014, 0.012, f, 0, 1.2, -0.136).card(pic, 0.28, 0.44, front(0, 1.27, -0.1438), { color: 0xd5d8d8, rough: 0.3 })
  k.box(0.2, 0.07, 0.02, 0.008, STEEL, 0, 0.95, -0.14).box(0.17, 0.045, 0.012, 0.004, HOLE, 0, 0.95, -0.146).box(0.31, 0.56, 0.01, 0.008, f, 0, 0.47, -0.134).box(0.03, 0.05, 0.012, 0.004, STEEL, 0.12, 0.62, -0.142)
  if (k.fine) for (const y of [0.3, 0.64]) k.tube([[-0.16, y - 0.03, -0.138], [-0.16, y + 0.03, -0.138]], 0.007, f, 1, 8)
  k.box(0.38, 0.025, 0.3, 0.01, f, 0, 1.57, 0).box(0.32, 0.012, 0.24, 0.003, { color: 0x141d33, rough: 0.12 }, 0, 1.6, 0.01, -0.35).box(0.34, 0.02, 0.26, 0.004, ALU, 0, 1.588, 0.012, -0.35)
  k.post(0.014, 0.014, 1.58, 1.86, ALU, 0, 0.1, 12); plate(k, { pic: 'p', w: 0.24, h: 0.24 }, at(0, 1.98, 0.09), true)
  k.card('scribble', 0.26, 0.2, at(-0.1812, 0.95, 0, 0, -Math.PI / 2), f).card('stickers', 0.2, 0.14, at(0.1812, 1.1, 0.01, 0, Math.PI / 2), f).card('stickers', 0.1, 0.07, front(0.08, 0.42, -0.1402), f, [0, 0, 0.4, 0.6])
  if (k.fine) { for (const [x, z] of [[-0.18, -0.15], [0.18, -0.15], [0.18, 0.15], [-0.18, 0.15]]) k.bolt([x, 0.02, z], [0, 1, 0], 0.008); k.grit(0.62, 0.56) }
} }

/** Country stone in the Indian manner: painted top, distance below */
const milestone: Recipe = { make(k) {
  const g: Finish = { surf: 'plaster-worn', color: 0xe9e4d4, rough: 0.85 }, s = (y0: number, y1: number) => { const p = new THREE.Shape(); p.moveTo(-0.21, y0); p.lineTo(0.21, y0); p.lineTo(0.21, Math.min(y1, 0.72)); if (y1 > 0.72) p.absarc(0, 0.72, 0.21, 0, Math.PI, false); else p.lineTo(-0.21, y1); return p }
  k.box(0.6, 0.1, 0.36, 0.02, { surf: 'concrete', color: 0x98948a, rough: 0.95 }, 0, 0.05, 0).extrude(s(0.06, 0.64), 0.17, 0.012, g, at(0, 0, -0.085)).extrude(s(0.64, 0.93), 0.17, 0.012, enamel(0xe6ab14, 0.6), at(0, 0, -0.085))
  k.card('in-mile', 0.34, 0.4, front(0, 0.4, -0.0978), g).card('in-mile-top', 0.3, 0.125, front(0, 0.76, -0.0978), enamel(0xe6ab14, 0.6)).grit(0.8, 0.56)
} }

/** The Dutch cyclists' signpost: a low white-capped concrete post that is read from the saddle. */
const mushroom: Recipe = { make(k) {
  const c: Finish = { surf: 'concrete', color: 0xb9b5ab, rough: 0.9 }, w: Finish = { color: 0xefece0, rough: 0.5, surf: 'metal-painted' }, q = Math.SQRT2, e = Math.PI / 4
  k.turn([[0.13 * q, 0], [0.13 * q, 0.36], [0.17 * q, 0.42]], c, { seg: 4, spin: e }).turn([[0.2 * q, 0.415], [0.31 * q, 0.43], [0.315 * q, 0.445], [0.19 * q, 0.6], [0.17 * q, 0.612], [0, 0.625]], w, { seg: 4, spin: e }).turn([[0.312 * q, 0.428], [0.319 * q, 0.434], [0.316 * q, 0.446], [0.309 * q, 0.45]], enamel(0xb71c20, 0.4), { seg: 4, spin: e })
  const slope = Math.atan2(0.155, 0.125)
  for (let i = 0; i < 4; i++) k.card('nl-anwb', 0.4, 0.1, at(0, 0, 0, 0, (i * Math.PI) / 2).multiply(at(0, 0.527, 0.2565, slope - Math.PI / 2)), w)
  k.card('number', 0.11, 0.074, at(0, 0.6262, 0, -Math.PI / 2, 0, Math.PI), w).grit(0.5)
} }

/** Convex mirror on an orange post, where a Japanese lane meets another without a view. */
const mirror: Recipe = { swap: 32, make(k) {
  const f = enamel(0xe8691a, 0.36), y = 2.55
  k.turn([[0.038, 0], [0.038, y + 0.42], [0.03, y + 0.44], [0, y + 0.445]], f, { seg: 22 }).collar(0.06).wrap('jp-mirror', 0.0385, 1.5, 1.56, -0.9, 0.9, f)
  for (const s of [-1, 1]) {
    const m = at(s * 0.1, y, -0.1, 0.16, s * 0.75).multiply(at(s * 0.16, 0, -0.06))
    const back = m.clone().multiply(at(0, 0, 0, -Math.PI / 2)) // the axis of the dish points at the road
    k.turn([[0, -0.075], [0.18, -0.055], [0.3, -0.01], [0.312, 0], [0.312, 0.012], [0.302, 0.018], [0.296, 0.012]], f, { m: back, seg: 40 })
    k.turn([[0.298, 0.01], [0.25, 0.026], [0.17, 0.041], [0.09, 0.05], [0, 0.053]], { color: 0xdfe6ea, rough: 0.03, metal: 1 }, { m: back, seg: 40 })
    const hood = new THREE.CylinderGeometry(0.326, 0.326, 0.17, k.far ? 5 : 26, 1, true, -1.35, 2.7).rotateX(Math.PI / 2)
    k.add(hood, f, m.clone().multiply(at(0, 0, -0.06))).add(new THREE.CylinderGeometry(0.323, 0.323, 0.17, k.far ? 5 : 26, 1, true, -1.35, 2.7).rotateX(Math.PI / 2).scale(-1, 1, 1), f, m.clone().multiply(at(0, 0, -0.06)))
    const a = new THREE.Vector3(0, 0, 0.07).applyMatrix4(m)
    k.tube([[0, y + 0.02, 0], [a.x, a.y, a.z]], 0.014, STEEL, 1, 10)
  }
  if (k.fine) { for (const q of [0.02, -0.12]) k.turn([[0.038, y + q - 0.02], [0.044, y + q - 0.018], [0.044, y + q + 0.018], [0.038, y + q + 0.02]], STEEL, { seg: 20 }); k.wrap('stickers', 0.0392, 1.12, 1.24, 0.4, 2.2, f).grit(0.34) }
} }

/** Reverse the winding of an indexed sheet without moving its folds or cutouts. */
function otherSide(g: THREE.BufferGeometry) {
  const back = g.clone()
  back.index!.array.reverse()
  back.computeVertexNormals()
  return back
}

/** Two flag banners on bamboo-thin poles in water-filled feet, as every Japanese shop puts out. */
const nobori: Recipe = { shapes: 2, make(k, _l, shape) {
  const list: [Picture, number][] = shape ? [['jp-soba', 0x1f3f73], ['jp-open', 0xf3efe2]] : [['jp-ramen', 0xc81e1e], ['jp-open', 0xf3efe2]]
  list.forEach(([pic, color], i) => {
    const x = (i - 0.5) * 0.95, c: Finish = { color, rough: 0.85 }
    k.box(0.36, 0.13, 0.36, 0.03, { color: 0x3a6ea8, rough: 0.45 }, x, 0.065, 0).turn([[0.03, 0.12], [0.03, 0.17], [0.02, 0.175]], BLACK, { x, seg: 14 }).turn([[0, 0], [0.024, 0], [0.024, 0.016], [0, 0.018]], { color: 0xe8e8e2, rough: 0.4 }, { m: at(x + 0.12, 0.125, 0.12), seg: 12 })
    k.rank = 8; k.tube([[x, 0.12, 0], [x + 0.006, 2.62, 0.02]], 0.0115, WHITE, 1, 10).tube([[x, 2.5, 0.02], [x - 0.62, 2.5, 0.0]], 0.006, WHITE, 1, 8); k.rank = 1
    // Cloth hanging from the arm, blown a little out of its plane
    const g = new THREE.PlaneGeometry(0.58, 1.8, k.far ? 1 : 8, k.far ? 2 : 22), p = g.attributes.position
    for (let j = 0; j < p.count; j++) { const u = p.getX(j) / 0.58 + 0.5, v = 0.5 - p.getY(j) / 1.8; p.setZ(j, Math.sin(v * 5.5 + u * 2.2 + i * 2) * 0.05 * u * (0.3 + v) + Math.sin(u * 9 + v * 3) * 0.008) }
    g.computeVertexNormals()
    // The print is stored sideways. Fabric width runs along texture V, so flip V on the back for legible type.
    const uv = g.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setXY(j, 1 - uv.getY(j), uv.getX(j))
    const back = otherSide(g), m = at(x - 0.31, 1.59, 0.01)
    // The cloth itself stays opaque even when the print is unavailable or filtered out.
    k.add(g, c, m).add(back, c, m)
    k.pic(pic, g, c, m.clone().multiply(at(0, 0, 0.0012)))
    k.pic(pic, back, c, m.clone().multiply(at(0, 0, -0.0012)), [0, 1, 1, -1])
    if (k.fine) for (let j = 0; j < 6; j++) k.box(0.05, 0.02, 0.003, 0, c, x - 0.012, 0.78 + j * 0.33, 0.008).tube([[x - 0.05 - j * 0.1, 2.5, 0.015], [x - 0.05 - j * 0.1, 2.48, 0.014]], 0.012, c, 1, 6)
    k.grit(0.5, 0.5, x)
  })
} }

/** Zebra crossing globe on a banded pole */
const belisha: Recipe = { swap: 36, cull: 240, make(k) {
  const n = 7, h = 2.55
  for (let i = 0; i < n; i++) k.turn([[0.04, 0.05 + (i * h) / n], [0.04, 0.05 + ((i + 1) * h) / n]], enamel(i % 2 ? 0xecebe4 : 0x18191a, 0.32), { seg: 26 })
  k.turn([[0.075, 0], [0.075, 0.02], [0.05, 0.04], [0.042, 0.06]], enamel(0x18191a, 0.4), { seg: 26 }).turn([[0.04, 2.59], [0.06, 2.6], [0.075, 2.64], [0.06, 2.67], [0.05, 2.69]], BLACK, { seg: 26 })
  k.ball(0.15, { color: 0xf0960f, rough: 0.2, glow: 1.25 }, 0, 2.82, 0, 1, 1, 1, 34).turn([[0.012, 2.965], [0.016, 2.975], [0, 2.99]], BLACK, { seg: 12 })
  k.turn([[0.151, 2.814], [0.1535, 2.82], [0.151, 2.826]], { color: 0xd98510, rough: 0.3 }, { seg: 34 })
  if (k.fine) k.box(0.05, 0.2, 0.012, 0.004, enamel(0x18191a, 0.4), 0, 0.5, -0.038).bolt([0, 0.57, -0.045], [0, 0, -1], 0.005).wrap('stickers', 0.0406, 1.24, 1.38, 0.2, 2.1, WHITE).grit(0.36)
} }

/** Mexican paper banners strung over the street: hangs across x, wire ends 5 m apart either way at 5.2 m. */
const papel: Recipe = { swap: 60, cull: 260, make(k) {
  const W = 10, n = k.far ? 12 : 22, dye = [0xd81e6a, 0x2fae5a, 0xf0a51c, 0x2a6fd0, 0xe8481c, 0x8a35b0, 0xf3e23a], y = (x: number) => 5.2 - 0.55 * (1 - (4 * x * x) / (W * W))
  k.sweep(Array.from({ length: k.far ? 7 : 25 }, (_, i) => { const x = (i / (k.far ? 6 : 24) - 0.5) * W; return new THREE.Vector3(x, y(x), 0) }), 0.004, { color: 0xe8e4d8, rough: 0.8 }, 5)
  for (let i = 0; i < n; i++) {
    const w = W / n, x = (i + 0.5) * w - W / 2, f: Finish = { color: dye[i % dye.length], rough: 0.8 }, h = 0.42, s = new THREE.Shape(), b = w * 0.46
    s.moveTo(-b, 0); s.lineTo(-b, -h)
    if (k.far) { s.lineTo(b, -h) } else for (let j = 0; j < 6; j++) { s.lineTo(-b + ((j + 0.5) * 2 * b) / 6, -h - 0.035); s.lineTo(-b + ((j + 1) * 2 * b) / 6, -h) }
    s.lineTo(b, 0)
    if (k.fine) for (const [hx, hy, r] of [[0, -0.2, 0.062], [-0.11, -0.12, 0.028], [0.11, -0.12, 0.028], [-0.11, -0.3, 0.028], [0.11, -0.3, 0.028], [0, -0.33, 0.022], [0, -0.075, 0.022]]) { const o = new THREE.Path(), c = r > 0.05 ? 16 : 8; for (let q = 0; q <= c; q++) { const a = (q / c) * 6.2832, e = r * (q % 2 ? 0.55 : 1); q ? o.lineTo(hx + Math.cos(a) * e, hy + Math.sin(a) * e) : o.moveTo(hx + e, hy) } s.holes.push(o) }
    const g = new THREE.ShapeGeometry(s, 1), m = at(x, y(x), 0, Math.sin(i * 1.7) * 0.32, 0, Math.sin(i * 2.3) * 0.05 + (x * 0.44) / W * 0.5)
    k.add(g, f, m).add(otherSide(g), f, m)
  }
} }

/** Shade umbrella free: red paper lanterns on a frame, three to a side, as Chinese food streets hang them. */
const lanterns: Recipe = { swap: 40, cull: 240, make(k) {
  const f = enamel(0x3a2a22, 0.5), red: Finish = { color: 0xc41a1a, rough: 0.55, glow: 0.35 }, gold: Finish = { color: 0xd8a63a, rough: 0.35, metal: 0.7 }
  k.box(0.34, 0.12, 0.34, 0.015, granite(0x9c978e), 0, 0.06, 0).turn([[0.07, 0.12], [0.07, 0.2], [0.05, 0.26], [0.045, 3.7], [0.06, 3.74], [0.03, 3.82], [0, 3.9]], f, { seg: 20 })
  for (const s of [-1, 1]) {
    k.tube([[0, 3.5, 0], [s * 0.4, 3.62, 0], [s * 0.78, 3.55, 0], [s * 0.86, 3.4, 0], [s * 0.76, 3.36, 0]], 0.018, f, 24, 10).tube([[0, 3.15, 0], [s * 0.22, 3.3, 0], [s * 0.42, 3.6, 0]], 0.012, f, 14, 8)
    for (let i = 0; i < 2; i++) {
      const y = 2.98 - i * 0.62, x = s * 0.6
      if (!i) k.tube([[x, 3.6, 0], [x, 3.2, 0]], 0.004, gold, 1, 6)
      k.turn(Array.from({ length: k.far ? 5 : 11 }, (_, j) => { const t = j / (k.far ? 4 : 10), a = (t - 0.5) * 2.5; return [Math.cos(a) * 0.24, y + Math.sin(a) * 0.17] as [number, number] }), red, { x, seg: 32, flutes: k.fine ? 16 : 0, depth: 0.012 })
      for (const q of [-1, 1]) k.turn([[0.075, y + q * 0.16 - 0.018], [0.085, y + q * 0.16], [0.075, y + q * 0.16 + 0.018], [0, y + q * 0.16 + q * 0.018]], gold, { x, seg: 20 })
      k.tube([[x, y - 0.17, 0], [x, y - 0.24, 0]], 0.003, gold, 1, 5).turn([[0.012, y - 0.24], [0.016, y - 0.26], [0.022, y - 0.4], [0, y - 0.4]], { color: 0xd8322a, rough: 0.9 }, { x, seg: 12 })
      if (k.fine) k.card('cn-luck', 0.16, 0.16, front(x, y, -0.242), red)
    }
  }
  k.grit(0.6)
} }

/** Red cones joined by yellow and black bars round a hole nobody has fixed */
const cones: Recipe = { make(k) {
  const red: Finish = { color: 0xe23a1c, rough: 0.5 }, w = 1.35
  for (const x of [-w, 0, w]) k.box(0.36, 0.03, 0.36, 0.008, { color: 0x1c1d1f, rough: 0.8 }, x, 0.015, 0).turn([[0.15, 0.028], [0.145, 0.045], [0.03, 0.68], [0.026, 0.7], [0, 0.7]], red, { x, seg: 28 }).turn([[0.1205, 0.2], [0.0905, 0.36]], WHITE, { x, seg: 28 }).turn([[0.0765, 0.44], [0.0565, 0.55]], WHITE, { x, seg: 28 }).grit(0.46, 0.46, x)
  for (const s of [0, 1]) for (let i = 0, n = k.far ? 4 : 8; i < n; i++) k.tube([[-w * (1 - s) + (i / n) * w, 0.64 - s * 0.008, 0], [-w * (1 - s) + ((i + 1) / n) * w, 0.64 - s * 0.008, 0]], 0.017, { color: i % 2 ? 0x17181a : 0xf2bd16, rough: 0.45 }, 1, 12)
  for (const x of [-w, 0, w]) k.turn([[0.03, 0.62], [0.042, 0.625], [0.042, 0.66], [0.03, 0.665]], { color: 0x17181a, rough: 0.5 }, { x, seg: 20 })
  const board = { color: 0xf5bd18, rough: 0.4 }
  k.box(0.62, 0.17, 0.012, 0.003, board, -w / 2, 0.53, -0.022)
    .card('jp-work', 0.6, 0.165, front(-w / 2, 0.53, -0.0288), board)
    .card('jp-work', 0.6, 0.165, at(-w / 2, 0.53, -0.0152), board)
  if (k.fine) for (const x of [-0.24, 0.24]) k.tube([[-w / 2 + x, 0.61, -0.02], [-w / 2 + x, 0.655, -0.012]], 0.002, GREY_WOOD, 1, 4)
} }

export const SIGN_RECIPES = { 'sign-traffic': traffic, 'sign-street': names, 'parking-meter': ticket, 'milestone': milestone, 'mushroom-anwb': mushroom, 'mirror-traffic': mirror, 'flags-nobori': nobori, 'beacon-belisha': belisha, 'papel-picado': papel, 'lanterns-red': lanterns, 'cones-bar': cones }
