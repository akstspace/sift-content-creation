import * as THREE from 'three'
import type { Proto } from './kit'
import { cloud, frame, lumpy } from './trees/grow'
import { Leafage } from './trees/leafage'
import { cell, matOf, rng, tintOf } from './trees/pictures'

export { foliage, foliageDepth } from './trees/material'

/** Everything here uses `foliage` and `foliageDepth`, and needs loadTrees() to have finished. */
export const PLANTS = [
  'hedge', 'hedge-low', 'hedge-tall', 'shrub', 'shrub-loose', 'shrub-flower', 'topiary',
  'bed-red', 'bed-white', 'bed-gold', 'bed-blue', 'bed-mixed', 'bed-green',
  'box-red', 'box-white', 'box-mixed', 'ivy', 'ivy-top', 'bougainvillea-wall', 'reeds',
  'pot-olive', 'pot-topiary', 'pot-cypress', 'pot-flowers', 'pot-fern', 'pot-hosta',
] as const
export type PlantId = (typeof PLANTS)[number]

type V3 = THREE.Vector3
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0), lerp = THREE.MathUtils.lerp
const wish = new THREE.Color()

/** Single leaves that stand out from the sprays close by, and their length in metres */
const LEAF: Record<string, [string, number]> = { privet: ['ficus', 0.055], elm: ['elm', 0.075], cherry: ['cherry', 0.085], olive: ['olive', 0.06], ivy: ['plane', 0.08] }

class Bush {
  readonly g = new Leafage((y) => 0.012 * Math.max(0, y) ** 1.5)
  constructor(readonly r: () => number, /** nearest level */ readonly near: boolean) {}

  /** One picture on a card, tinted towards an average colour (or left as pictured). */
  put(id: string, at: V3, up: V3, face: V3, size: number, n: V3, o: { color?: number; filter?: THREE.Color; ao?: number; foot?: number; flutter?: number; sink?: number; wide?: number; bow?: number } = {}) {
    const { r } = this, c = cell(id), k = 0.88 + 0.24 * r(), color = new THREE.Color(k, k, k), side = V().crossVectors(up, face)
    if (o.color !== undefined) { wish.set(o.color); color.setRGB((wish.r / c.mean.r) * k, (wish.g / c.mean.g) * k, (wish.b / c.mean.b) * k) }
    if (o.filter) color.multiply(o.filter)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    return this.g.card({ cell: c, at, up: up.normalize(), side: side.normalize(), size, n: n.normalize(), color, ao: o.ao ?? 1, fold: (r() - 0.5) * 0.14, mirror: r() < 0.5, phase: r(), branch: 0.004, flutter: o.flutter ?? 0.008, sink: o.sink ?? 0, wide: o.wide, foot: o.foot, round: 0.7 }, this.near ? o.bow ?? 0.065 : 0)
  }
  /** One leaf of its own, standing off the surface, close by only */
  leaf(id: string, at: V3, out: V3, color: number, ao: number, size = 1) {
    const { r } = this, [name, len] = LEAF[id], c = cell(`leaf-${name}`), k = 0.72 + 0.36 * r(), up = out.clone().multiplyScalar(0.55).add(V((r() - 0.5) * 1.5, 0.25 + r() * 0.5, (r() - 0.5) * 1.5)).normalize()
    wish.set(color)
    const tone = new THREE.Color((wish.r / c.mean.r) * k * (0.95 + 0.25 * r()), (wish.g / c.mean.g) * k, (wish.b / c.mean.b) * k * 0.9)
    this.g.leaf(c, at, up, frame(up, V(r() - 0.5, 0.7, r() - 0.5).add(out), (r() - 0.5) * 0.8), len * size * (0.7 + 0.6 * r()), out.clone().add(V(0, 0.3, 0)).normalize(), tone, ao, 0.15 + 0.3 * r(), 0.1 + 0.4 * r(), r(), 0.004, 0.008)
  }
  /** A whole plant: its picture several times round the middle, leaning out so that it also fills from above. */
  clump(id: string, x: number, y: number, z: number, size: number, cards: number, lean = 0.4, o: { color?: number; filter?: THREE.Color; ao?: number; wide?: number } = {}) {
    const a0 = this.r() * 6.28
    for (let i = 0; i < cards; i++) {
      // Every other card lies further out: we mostly look down on these.
      const a = a0 + i * 2.39996 + (this.r() - 0.5) * 0.5, out = V(Math.cos(a), 0, Math.sin(a)), up = V(0, 1, 0).addScaledVector(out, lean * (i % 2 ? 0.4 : 1.9) * (0.7 + 0.6 * this.r()))
      this.put(id, V(x, y, z).addScaledVector(out, size * 0.05), up, V(out.x, -0.2, out.z), size * (0.85 + 0.3 * this.r()), V(out.x * 0.5, 1, out.z * 0.5), { ...o, foot: 0.3 })
    }
  }
  /**
   * Sprigs standing out of a rounded body, over a dark closed core. `lumps` makes it a grown bush instead of a clipped ball:
   * shoots of different ages bulge out of it, and some run ahead of the rest.
   */
  body(id: string, c: V3, R: V3, count: number, size: number, color: number, o: { core?: number; loose?: number; lumps?: number; flower?: [string, number, number, readonly number[]] } = {}) {
    const { r, near } = this, n = near ? count : Math.round(count * 0.16), big = near ? 1 : 2.1, core = o.core ?? 0.8, rows = near ? 9 : 5, lumps = o.lumps ?? 0
    const seed = r() * 9, bump = lumpy(seed, lumps), swell = (a: number, y: number) => (lumps ? bump(a, y * 4) : 1)
    const pts: V3[] = [], rad: number[] = []
    for (let i = 0; i <= rows; i++) { const t = (i / rows) * 2 - 1; pts.push(V(c.x, Math.max(0.01, c.y + t * R.y * core), c.z)); rad.push(Math.max(0.01, Math.sqrt(1 - t * t)) * R.x * core) }
    // The tube's ring runs towards -z; keep the bulges behind their corresponding sprays.
    this.g.tube(pts, rad, near ? 14 : 8, 'hedge-face', tintOf('hedge-face', color).multiplyScalar(0.62), { shape: (a, y) => swell(-a, y), ao: (p) => lerp(0.3, 0.7, THREE.MathUtils.clamp((p.y - c.y + R.y) / (2 * R.y), 0, 1)) })
    for (let i = 0; i < n; i++) {
      // Even spread over the sphere, without the underside that nobody sees
      const y = 1 - (1.72 * (i + 0.5)) / n, a = i * 2.39996 + r() * 0.4, q = Math.sqrt(1 - y * y), d = V(q * Math.cos(a), y, q * Math.sin(a)), w = swell(Math.atan2(d.z, d.x), c.y + y * R.y), high = 1 + lumps * 0.8 * (r() - 0.4) * Math.max(0, y)
      // Neighbouring tips share an age and exposure at either LOD. Leave pockets between new flushes.
      const growth = lumps ? cloud(d.x * 2.3, y * 2.3, d.z * 2.3, Math.floor(seed * 100)) : .5
      const ahead = lumps && r() < .14 * growth ? .17 : 0, k = .74 + .14 * r() + (o.loose ?? 0) * r() + ahead + 2.3 * lumps * (growth - .5)
      const bloom = o.flower && y > -.4 && r() < o.flower[1] * (.15 + 1.7 * growth) ? o.flower : undefined
      const sz = (bloom ? bloom[2] : size) * big * (.7 + .6 * r()), wild = V((r() - .5) * .9, .3 + r() * .5, (r() - .5) * .9)
      const ao = lerp(.4, 1, (y + .72) / 1.72) * (lumps ? THREE.MathUtils.clamp(.53 + .55 * growth + (w - 1), .43, 1) : 1)
      // Shoots start deep inside and only their ends come out. A third lies along the surface like shingles, as all flowers do.
      const flat = !!bloom || (!ahead && i % 3 === 0)
      const up = flat ? UP.clone().addScaledVector(d, 0.35 - d.y).add(wild.setY(0.1)).normalize() : d.clone().multiplyScalar(0.8).add(wild).normalize()
      if (bloom) up.addScaledVector(d, .24 - up.dot(d)).normalize()
      const tip = V(c.x + d.x * R.x * w * (k + 0.2), c.y + d.y * R.y * high * (k + 0.2), c.z + d.z * R.z * w * (k + 0.2)), p = tip.clone().addScaledVector(up, -sz * (flat ? 0.45 : 0.85))
      p.y = Math.max(-0.05, p.y)
      const tone = bloom ? bloom[3][Math.floor(r() * bloom[3].length)] : r() < .4 * growth ? wish.set(color).multiplyScalar(1.35).getHex() : color
      const first = this.put(bloom ? bloom[0] : id, p, up, d.clone().add(V(r() - .5, r() * .6, r() - .5).multiplyScalar(flat ? .4 : 1)), sz, d.clone().add(V(0, .25, 0)), { color: tone, ao, foot: lumps ? .42 : .6, wide: lumps ? .95 - ahead : 1, bow: flat ? .05 : .09 })
      if (near && LEAF[id] && !bloom && y > -.6) for (let e = r() < .6 ? 1 : 2; e; e--) {
        const base = lumps ? this.g.onSpray(first, .25 + .5 * r(), .61 + .24 * r()) : tip.clone().addScaledVector(d, -.05 * r()).add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(size * .4))
        this.leaf(id, base, d, color, ao)
      }
    }
  }
  pot(x: number, z: number, R: number, H: number, color: number) {
    // A wheel-thrown profile. The glazed rim returns down inside the pot
    // below soil level so looking in from above never reveals the street.
    const rows = this.near
      ? [[.66, 0], [.7, .012], [.71, .04], [.71, .065], [.74, .08], [.93, .77], [.94, .79], [1.025, .8], [1.06, .83], [1.07, .95], [1.05, .985], [1.02, 1], [.96, 1], [.92, .97], [.89, .84]]
      : [[.7, 0], [.94, .8], [1.06, .82], [1.07, .98], [.92, 1], [.89, .84]]
    const sides = this.near ? 32 : 10
    this.g.tube(rows.map(([, y]) => V(x, y * H, z)), rows.map(([k]) => k * R), sides, 'plaster-worn', tintOf('plaster-worn', color), {
      rigid: true, level: H + .01, round: 1.2,
      ao: (p) => lerp(.46, 1, Math.min(1, p.y / (H * .35))),
      tone: (c, p, a) => {
        const y = p.y / H, worn = Math.sin(a * 5 + y * 2) * .04 + Math.sin(13 * a - y) * .03
        c.multiplyScalar((y > .97 ? 1.18 : y > .74 && y < .81 ? .73 : 1) + worn)
      },
    })
    this.g.tube([V(x, H * .85, z), V(x, H * .9, z), V(x, H * .92, z)], [R * .89, R * .913, R * .5], sides, 'earth', tintOf('earth', 0x493528), { rigid: true, cap: true, ao: () => .61 })
  }
  stem(pts: V3[], r0: number, r1: number, color: number) {
    this.g.tube(pts, pts.map((_, i) => lerp(r0, r1, i / (pts.length - 1))), this.near ? 7 : 4, 'bark', tintOf('bark', color))
  }
}

const PRIVET = 0x455e2e, BOX = 0x41592c, IVY = 0x3c5631
const FLOWERS = ['geranium', 'petunia', 'marigold', 'salvia'] as const
// Petals and green leaves share a picture. Attenuate the brightest channels in linear light
// instead of forcing both towards one average colour.
const PETALS: Partial<Record<string, THREE.Color>> = {
  geranium: new THREE.Color(.46, .71, .76), petunia: new THREE.Color(.82, .79, .75),
  marigold: new THREE.Color(.68, .69, .65), salvia: new THREE.Color(.86, .77, .48),
}

/** One metre of clipped hedge along x, centred. Copies placed a metre apart join without a gap; stretch them a little to fit a length. */
function hedge(b: Bush, height: number, depth: number) {
  const { r, g, near } = b, D = depth / 2, mat = matOf('hedge-face'), tint = tintOf('hedge-face', 0x394e29)
  // Outline of the cross-section, going up the front, over the top and down the back
  const prof: [number, number][] = [[-D * .79, 0], [-D * .94, .12], [-D, height * .48], [-D * .93, height - .11], [-D * .73, height - .04], [0, height - .015], [D * .73, height - .04], [D * .93, height - .11], [D, height * .48], [D * .94, .12], [D * .79, 0]]
  const cols = near ? 8 : 1, at: number[][] = []
  const growth = (p: V3) => cloud(p.x * 4, p.y * 3, p.z * 4, 33)
  let v = 0
  prof.forEach(([z, y], k) => {
    if (k) v += Math.hypot(z - prof[k - 1][0], y - prof[k - 1][1])
    const a = prof[Math.max(0, k - 1)], c = prof[Math.min(prof.length - 1, k + 1)], n = V(0, c[0] - a[0], a[1] - c[1]).normalize()
    at.push(Array.from({ length: cols + 1 }, (_, i) => {
      const x = i / cols - .5, p = V(x, y, z), vigour = growth(p)
      // Keep exactly the same profile at both joins, including when the next piece is reversed.
      if (i && i < cols && y) p.addScaledVector(n, .065 * (vigour - .5))
      return g.vert(p, n, tint, lerp(.28, .72, y / height) + .13 * vigour, x, v, mat)
    }))
  })
  for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < cols; i++) g.tri(at[k][i], at[k + 1][i], at[k][i + 1], at[k][i + 1], at[k + 1][i], at[k + 1][i + 1])
  for (const s of [-1, 1]) { // ends
    const m = g.vert(V(s * .5, height * .5, 0), V(s, 0, 0), tint, .58, 0, height / 2, mat)
    const e = prof.map(([z, y]) => g.vert(V(s * .5, y, z), V(s, .5 * (y / height) ** 4, .45 * z / D).normalize(), tint, lerp(.3, .8, y / height), z, y, mat))
    for (let k = 0; k < e.length; k++) {
      const j = (k + 1) % e.length
      if (s > 0) g.tri(m, e[k], e[j]); else g.tri(m, e[j], e[k])
    }
  }
  // Share the shoot budget across all five faces, including the exposed ends of a run.
  const area = 2 * height + depth, count = Math.round(area * (near ? 105 : 9)) - 1, end = height * depth * .76
  const perEnd = Math.max(1, Math.round(count * end / (area + 2 * end))), wrap = count - 2 * perEnd
  for (let i = 0; i < count; i++) {
    const cap = i >= wrap, s = cap ? ((i - wrap) % perEnd + r()) / perEnd : (i + r()) / wrap * area
    const top = !cap && s >= 2 * height, u = (i * .618034 + .15 * r()) % 1 - .5
    const out = cap ? V(i < wrap + perEnd ? -1 : 1) : top ? UP.clone() : V(0, 0, s < height ? -1 : 1)
    const t = cap ? s : (s % height) / height
    const sz = (near ? .225 : .46) * (.8 + .4 * r()), margin = Math.min(height * .24, sz * .38)
    const y = lerp(margin, height - margin, t)
    const p = cap ? V(out.x * .5, y, u * depth * .89) : top ? V(u * .94, height - .025, (s - 2 * height - D) * .81) : V(u * .94, y, out.z * D * (.93 + .07 * Math.sin(t * Math.PI)))
    const vigour = growth(p), ao = lerp(.43, .95, p.y / height) * (.67 + .38 * vigour)
    // Sink intact stems into the core. Only the irregular tips and their attached leaves break the outline.
    const a = top ? r() * 2 * Math.PI : (r() - .5) * 1.8
    const up = top ? V(Math.cos(a), .35 + r() ** 3, Math.sin(a)) : V(out.z * Math.sin(a), Math.cos(a), -out.x * Math.sin(a))
    if (!top) up.addScaledVector(out, .3 + .45 * r())
    p.addScaledVector(out, .062 * (vigour - .5) + .018 * (r() - .5))
    const face = out.clone().add(V(r() - .5, r() - .5, r() - .5).multiplyScalar(.48))
    const color = vigour + .4 * r() > .91 ? 0x597337 : PRIVET
    const first = b.put('privet', p, up, face, sz, out.clone().addScaledVector(up, .38), { color, ao, foot: .46, sink: near ? .41 : .54, wide: .72 + .2 * r(), flutter: .004, bow: .1 })
    if (near && i % 2) b.leaf('privet', g.onSpray(first, .28 + .44 * r(), .56 + .25 * r()), out, color, ao, .96)
  }
}

function bed(b: Bush, kinds: readonly string[], y = 0) {
  // Keep the same roots, species and colours at the LOD switch, even for mixed beds.
  const r = rng(Math.floor(b.r() * 0x100000000)), remaining = [...kinds]
  for (let i = 0; i < 8; i++) {
    const id = remaining.length ? remaining.splice(Math.floor(r() * remaining.length), 1)[0] : kinds[Math.floor(r() * kinds.length)]
    const x = ((i % 4) + .5) / 4 - .5 + (r() - .5) * .13, z = (i < 4 ? .12 : -.13) + (r() - .5) * .12
    const scale = (i < 4 ? 1.08 : .94) * (.8 + .38 * r()), petals = PETALS[id]
    if (!petals) {
      b.clump(id, x, y, z, (id === 'hosta' ? .42 : .5) * scale, b.near ? 7 : 3, .45, { ao: .72 + .24 * r() })
      continue
    }
    const warm = .8 + .39 * r(), filter = petals.clone().multiply(new THREE.Color(warm, 1, 2 - warm))
    const spire = id === 'salvia', size = (spire ? .4 : .34) * scale, sparse = r() < .35
    const flowers = b.near ? (sparse ? 3 : 4) : (sparse ? 1 : 2)
    // Let the flowers stand above a wider, shaded skirt of leaves instead of repeating blooms down to the soil.
    b.clump(id, x, y, z, size, flowers, spire ? .17 : .3, { filter, wide: spire ? .74 : .85, ao: .77 + .21 * r() })
    b.clump('hosta', x, y, z, .25 * scale, (b.near ? 7 : 3) - flowers, .63, { color: r() < .5 ? 0x4a6034 : 0x5b713b, ao: .76 })
  }
}

function windowBox(b: Bush, kinds: readonly string[], color: number) {
  // 1.1 m wide; the back stands against the wall at z = 0, the top edge at y = 0.2
  const { g, r, near } = b, c = tintOf('wood', color)
  g.slab(1.1, 0.19, 0.02, 0, 0, -0.21, 'wood', c); g.slab(1.1, 0.19, 0.02, 0, 0, -0.01, 'wood', c)
  for (const s of [-1, 1]) g.slab(0.02, 0.19, 0.2, s * 0.54, 0, -0.11, 'wood', c)
  g.slab(1.07, 0.15, 0.18, 0, 0, -0.11, 'earth', tintOf('earth', 0x3a2e24), 0.6)
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) / 6 - 0.5, id = kinds[(i + Math.floor(r() * 2)) % kinds.length]
    b.clump(id, x * 1.02, 0.13, -0.11 + (r() - 0.5) * 0.03, 0.31, near ? 5 : 2, 0.5)
  }
  // Something trailing over the front edge
  for (let i = 0; i < (near ? 9 : 3); i++) b.put('ivy', V((r() - 0.5) * 1, 0.02 - 0.1 * r(), -0.235 - 0.02 * r()), V((r() - 0.5) * 0.3, 1, 0.06), V(0, 0, -1), 0.2 + 0.14 * r(), V(0, 0.6, -1), { color: 0x4a6636, ao: 0.9 })
}

/** Ivy on a wall behind z = 0, seen from -z. */
function ivy(b: Bush, W: number, H: number, top: boolean) {
  const { r, near } = b, n = Math.round(W * H * (near ? 44 : 9)), k = near ? 0.42 : 0.85
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt((i + r()) / n), y = top ? H * t : H * (1 - t), wide = W * (top ? 0.45 + 0.55 * t : 1 - 0.55 * (y / H) ** 1.6), x = (r() - 0.5) * wide * (0.85 + 0.3 * Math.sin(y * 4)), off = 0.02 + 0.1 * r()
    b.put('ivy', V(x, y - k * 0.5 + (top ? 0.1 : 0), -off), V((r() - 0.5) * 0.9, 1, 0.16), V((r() - 0.5) * 0.5, 0.35, -1), k * (0.7 + 0.6 * r()), V((r() - 0.5) * 0.5, 0.5, -1), { color: r() < 0.2 ? 0x55703a : IVY, ao: 0.45 + 5.2 * off, foot: 0.8, flutter: 0.005, bow: 0.05 })
    if (near && i % 2) b.leaf('ivy', V(x + (r() - 0.5) * 0.3, y, -off - 0.03), V((r() - 0.5) * 0.4, 0.2, -1), IVY, 0.95)
  }
}

/** Bougainvillea trained up a wall behind z = 0 and hanging over from the top, seen from -z: 2.4 m wide, 3.2 m high. */
function climber(b: Bush) {
  const { r, near } = b, H = 2.75
  for (const s of [-1, 0.6]) b.stem([V(s * 0.1, 0, -0.1), V(s * 0.16, 0.5, -0.05), V(s * 0.1 + 0.05, 1.1, -0.07), V(s * 0.45, 1.9, -0.05), V(s * 0.7, 2.6, -0.06)], 0.035, 0.012, 0x85796a)
  const n = near ? 620 : 105, big = near ? 1 : 2.1
  for (let i = 0; i < n; i++) {
    // Thin at the foot, wide and heavy at the top; the bracts sit outside in clouds, the leaves show between them
    const t = Math.sqrt((i + r()) / n), y = 0.5 + (H - 0.5) * t + 0.35 * r() * t, wide = 0.3 + 1 * t ** 1.4 + 0.18 * Math.sin(y * 5 + 1), x = (r() * 2 - 1) * wide, cloud = Math.sin(x * 3.1 + 1.3) + Math.sin(y * 3.7 + x * 2) + r() * 1.4, bloom = cloud > -0.2
    const deep = 0.05 + (0.1 + 0.32 * t * (1 - (x / wide) ** 2)) * (0.35 + 0.65 * r()), droop = 0.25 + 0.75 * t * r(), sz = (bloom ? 0.24 : 0.3) * big * (0.7 + 0.6 * r())
    const up = V((r() - 0.5) * 1.4 + x * 0.4, 0.75 - droop * 1.5, -0.55 - 0.4 * r()).normalize(), n1 = V((r() - 0.5) * 0.6 + x * 0.4, 0.45 + 0.3 * r(), -1)
    b.put(bloom ? 'blossom' : 'privet', V(x, y, -deep), up, V((r() - 0.5) * 0.8, 0.5, -1), sz, n1, { color: bloom ? (r() < 0.25 ? 0xc94a92 : 0xa8246f) : 0x4d6b33, ao: THREE.MathUtils.clamp(0.4 + 1.7 * deep, 0.4, 1), foot: 0.75, bow: 0.1, flutter: 0.01 })
    if (near && !bloom) b.leaf('privet', V(x, y, -deep - 0.05), V(0, 0.3, -1), 0x55753a, 0.9)
  }
}

function build(id: PlantId, b: Bush) {
  const { r, near } = b, [kind, sort] = id.split('-')
  if (kind === 'hedge') hedge(b, sort === 'low' ? 0.55 : sort === 'tall' ? 1.9 : 1.15, sort === 'low' ? 0.4 : sort === 'tall' ? 0.75 : 0.6)
  else if (id === 'shrub') b.body('privet', V(0, 0.5, 0), V(0.7, 0.6, 0.64), 430, 0.38, 0x4d6833, { core: 0.72, loose: 0.1, lumps: 0.13 })
  else if (id === 'shrub-loose') b.body('elm', V(0, 0.75, 0), V(0.76, 0.82, 0.7), 430, 0.44, 0x56703a, { core: 0.55, loose: 0.24, lumps: 0.17 })
  else if (id === 'shrub-flower') b.body('cherry', V(0, 0.6, 0), V(0.72, 0.66, 0.67), 430, 0.4, 0x506c36, { core: 0.68, loose: 0.1, lumps: 0.13, flower: ['blossom', 0.32, 0.2, [0xae647b, 0xc98997, 0xd8aca4]] })
  else if (id === 'topiary') b.body('privet', V(0, 0.42, 0), V(0.46, 0.46, 0.46), 420, 0.24, BOX, { core: 0.96 })
  else if (kind === 'bed') bed(b, { red: ['geranium'], white: ['petunia'], gold: ['marigold'], blue: ['salvia'], mixed: FLOWERS, green: ['hosta', 'fern', 'fern', 'hosta'] }[sort]!)
  else if (kind === 'box') windowBox(b, { red: ['geranium'], white: ['petunia', 'geranium', 'petunia'], mixed: FLOWERS }[sort]!, sort === 'red' ? 0x4d5b45 : 0x7a5a40)
  else if (id === 'ivy') ivy(b, 1.7, 2.6, false)
  else if (id === 'ivy-top') ivy(b, 2.2, 1.3, true)
  else if (id === 'bougainvillea-wall') climber(b)
  else if (id === 'reeds') for (let i = 0; i < (near ? 9 : 3); i++) b.clump('reeds', (r() - 0.5) * 0.9, -0.1, (r() - 0.5) * 0.4, 1.25 * (0.75 + 0.5 * r()) * (near ? 1 : 1.2), near ? 3 : 2, 0.12)
  else if (id === 'pot-olive') {
    b.pot(0, 0, 0.24, 0.42, 0xa9694a)
    b.stem([V(0, 0.36, 0), V(0.02, 0.6, 0.01), V(-0.01, 0.85, 0), V(0.01, 1.15, 0.01)], 0.024, 0.013, 0x7c766b)
    b.body('olive', V(0, 1.4, 0), V(0.42, 0.42, 0.42), 210, 0.3, 0x687760, { core: 0.42, loose: 0.25 })
  } else if (id === 'pot-topiary') {
    b.g.slab(0.42, 0.42, 0.42, 0, 0, 0, 'metal-painted', tintOf('metal-painted', 0x3a3d3c))
    b.stem([V(0, 0.4, 0), V(0, 0.95, 0)], 0.018, 0.016, 0x6b5d4f)
    b.body('privet', V(0, 1.18, 0), V(0.3, 0.3, 0.3), 280, 0.2, BOX, { core: 0.94 })
  } else if (id === 'pot-cypress') {
    b.pot(0, 0, 0.23, 0.4, 0x8e8a82)
    const n = near ? 170 : 34
    for (let i = 0; i < n; i++) {
      const t = i / n, a = i * 2.4, q = 0.19 * (1 - t ** 1.6) * (0.4 + 0.5 * r()), o = V(Math.cos(a), 0, Math.sin(a))
      b.put('cypress', V(o.x * q, 0.38 + t * 1.15, o.z * q), V(o.x * 0.35, 1, o.z * 0.35), o.clone().setY(0.2), (near ? 0.27 : 0.4) * lerp(1, 0.55, t), o.clone().setY(0.3), { color: 0x3c5232, ao: lerp(0.5, 1, t ** 0.5), foot: 0.5 })
    }
  } else if (id === 'pot-flowers') { b.pot(0, 0, 0.2, 0.3, 0xa9694a); b.clump('geranium', 0, 0.24, 0, 0.42, near ? 8 : 3, 0.45); if (near) b.clump('petunia', 0.05, 0.23, -0.08, 0.3, 5, 0.9) }
  else if (id === 'pot-fern') { b.pot(0, 0, 0.19, 0.3, 0x5f6a68); b.clump('fern', 0, 0.24, 0, 0.62, near ? 9 : 3, 0.55) }
  else if (id === 'pot-hosta') { b.pot(0, 0, 0.21, 0.32, 0xb7ab98); b.clump('hosta', 0, 0.26, 0, 0.55, near ? 8 : 3, 0.5) }
}

const built = new Map<PlantId, Proto>()
/** Built on first use. Hedges, beds and window boxes are a metre long; ivy and window boxes stand with their back at z = 0. */
export function plant(id: PlantId): Proto {
  let p = built.get(id)
  if (!p) {
    const [near, far] = [true, false].map((n) => { const b = new Bush(rng(PLANTS.indexOf(id) * 97 + 7), n); build(id, b); return b.g.done() })
    p = { near, far, swap: id.startsWith('hedge') ? 11 : 14, cull: id.startsWith('hedge') || id === 'ivy' || id === 'bougainvillea-wall' ? 260 : 120 }
    built.set(id, p)
  }
  return p
}

/** Matrices that fill a straight hedge from a to b with one-metre pieces. Tall ones are the same leaves on a taller body. */
export function hedgeRow(a: { x: number; z: number }, b: { x: number; z: number }, height = 1.15): { id: PlantId; at: THREE.Matrix4[] } {
  const id: PlantId = height < 0.8 ? 'hedge-low' : height > 1.55 ? 'hedge-tall' : 'hedge', own = { 'hedge-low': 0.55, hedge: 1.15, 'hedge-tall': 1.9 }[id]
  const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.max(1, Math.round(L)), turn = new THREE.Quaternion().setFromAxisAngle(UP, -Math.atan2(dz, dx))
  const flip = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI), size = V(L / n, height / own, 1)
  return { id, at: Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return new THREE.Matrix4().compose(V(a.x + dx * t, 0, a.z + dz * t), i % 2 ? turn.clone().multiply(flip) : turn, size) }) }
}
