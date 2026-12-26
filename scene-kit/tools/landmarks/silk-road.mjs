import { TAU, rect, round, pointed, ogee, lobed, move, onion, halfDome, column, steps, finial } from './build.mjs'
import { chalk, silver, iron, brass, ink, shade, ivory, limestone, sides, mix, series, row, polar, disk, walls, plinth, light, pierced, arcade, windows, gallery, ribs } from './architecture.mjs'

const white = ['marble', 0xfffdf4], ruby = ['tiles', 0xab3737], ochre = ['sandstone', 0xb54b32], cream = ['plaster', 0xffdfac], gray = ['granite', 0xc3bdb3], turquoise = ['glazed', 0x239baf]

function cupola(b, x, y, z, r, h, s, dome, open = false) {
  b.at(x, y, z, 0, () => {
    disk(b, s, 0, r, h * 0.06, 12)
    if (open) b.ring(8, () => b.post(s, 0, 0, -r * 0.82, r * 0.1, r * 0.085, h * 0.35, 8))
    else gallery(b, 0, r * 0.88, h * 0.34, r * 0.88, s, shade, 12, r * 0.18)
    b.post(s, 0, h * 0.34, 0, r * 1.15, r * 0.85, h * 0.08, 16)
    b.turned(dome, 0, h * 0.42, 0, onion(r, h * 0.45), 20); finial(b, brass, 0, h * 0.84, 0, h * 0.16)
  })
}
function mysore(b) {
  const trim = ['carved', 0xffce8f]
  b.blocks([0, 0, 84, 77]); plinth(b, gray, 0, 84, 77, 1.5)
  windows(b, 0, 1.5, 0, 78, 16, 65, 5, 3, cream, trim, round)
  b.at(0, 1.5, -36, 0, () => {
    arcade(b, trim, 65, 5.3, 17, 0, 1.7, lobed)
    const arches = [[-26, 6, 8], [-18.5, 6.3, 8.6], [-10.7, 6.5, 8.9], [0, 11, 10.6], [10.7, 6.5, 8.9], [18.5, 6.3, 8.6], [26, 6, 8]]
    pierced(b, cream, 65, 11.6, 2.8, arches.map(a => [...a, lobed]), 0, 5.3)
    for (const [x, w, h] of arches) b.bar(trim, lobed(w + 0.38, h + 0.28, 7).slice(1).map(([a, c]) => [x + a, c + 5.3, -1.42]), 0.33)
    for (const x of [-30, -22.4, -14.6, -6.9, 6.9, 14.6, 22.4, 30]) {
      column(b, ivory, x, 5.3, -1.5, 0.68, 6, { order: 'corinthian', seg: 10 })
      cupola(b, x, 16.9, 0, 1.85, 5.2, cream, ruby, true)
    }
    b.box(trim, 0, 16.4, 0, 65, 0.62, 4.5)
    b.slab(trim, move(ogee(12, 9.5), 0, 13), 2, -0.75); b.ball(brass, 0, 18.5, -1.7, 1.45)
  })
  b.corners(35, 31, () => {
    windows(b, 0, 1.5, 0, 10.7, 19, 11, 4, 3, cream, ivory, ogee)
    cupola(b, 0, 20.5, 0, 5.2, 12.7, trim, ruby)
  })
  windows(b, 0, 17.5, -19, 17, 10, 16, 5, 2, cream, trim, lobed)
  windows(b, 0, 27.5, -19, 12.4, 5, 12.4, 4, 1, cream, trim, round)
  cupola(b, 0, 32.5, -19, 6.1, 12, cream, brass); b.pair(18, () => cupola(b, 0, 17.5, -28, 3, 8, trim, ruby, true))
}
function soudha(b) {
  const s = ['granite', 0xd5d0c0], trim = ['carved', 0xc0ad8e]
  windows(b, 0, 0, 2, 204, 21, 95, 4.3, 4, s, ivory); b.blocks([0, 2, 204, 95], [0, -56, 61, 25])
  for (const y of [5, 10, 15, 20]) b.box(trim, 0, y, 2, 205, 0.65, 96)
  b.corners(87, 38, () => {
    windows(b, 0, 0, 0, 32, 24, 27, 4, 4, s, ivory)
    plinth(b, trim, 24, 34, 29, 1.8, 3, 1); cupola(b, 0, 25.8, 0, 10.4, 16.8, s, s)
    b.corners(12, 10, () => cupola(b, 0, 25, 0, 2.5, 7, ivory, s, true))
  })
  steps(b, gray, 0, 0, -68, 56, 45, 0.19, 0.43)
  b.box(s, 0, 0, -48, 62, 8.55, 10); row(12, 4.84, x => column(b, s, x, 8.55, -51, 1.1, 13.5, { flutes: 12, order: 'corinthian' }))
  b.box(trim, 0, 22, -45, 61, 2.9, 17)
  // The architrave rests on the twelve columns, directly above the stairs.
  b.at(0,0,-45,0,()=>plinth(b, ivory, 24.9, 64, 21, 1.6))
  b.box(s,0,22.58,-53.55,59,1.52,.42)
  row(37,1.6,x=>b.box(trim,x,24.34,-53.67,.76,.55,.72))
  b.pair(29,()=>cupola(b,0,26.5,-50,2.4,7.6,ivory,s,true))
  windows(b, 0, 21, -25, 47, 8, 35, 4, 1, s, trim, round)
  b.at(0, 29, -26, 0, () => {
    disk(b, s, 0, 16, 5); gallery(b, 5, 14, 4, 14, ivory, shade, 24, 1.4)
    disk(b,trim,8.5,16.3,.75,40)
    b.turned(s, 0, 9, 0, halfDome(15.8, 11), 40); ribs(b, ivory, 24, 15.8, 9, 11, 0.28)
    disk(b, brass, 19.5, 1.8, 1); b.ring(4, () => b.ball(brass, 0, 21.3, -0.75, 0.86, 10, 1.8))
  })
  b.pair(20, () => cupola(b, 0, 29, -39, 3.4, 10, s, s, true))
}
function tomb(b) {
  const inlay = ['inlay', 0xffebce]
  b.blocks([0, 0, 94, 94]); plinth(b, ochre, 0, 94, 94, 1.6)
  b.box(ochre, 0, 1.6, 0, 87, 6.6, 87)
  walls(b, 91, 91, () => { arcade(b, ochre, 91, 6.6, 17, 1.6, 2, ogee); row(17, 91 / 17, x => b.slab(shade, move(ogee(4, 5.75), x, 1.6), 0.2, 1.87)) })
  b.box(inlay, 0, 8.2, 0, 92, 0.6, 92)
  const plan = [[-16,-25],[16,-25],[25,-16],[25,16],[16,25],[-16,25],[-25,16],[-25,-16]]
  b.floor(ochre, plan, 8.8, 18.6); b.floor(inlay, plan.map(v => v.map(x => x * 1.04)), 27.4, 0.73)
  b.ring(4, () => {
    b.at(0, 8.8, -26, 0, () => {
      pierced(b, ochre, 17, 22, 4, [[0, 11.6, 17, ogee]])
      b.slab(shade, ogee(11.6, 17), 0.2, 0.94)
      b.bar(inlay, ogee(12.1, 17.5).slice(1).map(([x, y]) => [x, y, -2.04]), 0.38)
      b.pair(7.85, () => { b.box(inlay, 0, 0, -2, 0.41, 22, 0.4); finial(b, inlay, 0, 22, -2, 2.1) })
      b.box(inlay, 0, 21.35, 0, 17.8, 0.65, 4.6)
      b.pair(12, () => { for (const y of [1, 10]) b.at(0, y, 1, 0, () => light(b, 0, 0, 4.3, 6.5, inlay, ogee, shade)) })
    })
    b.at(20.5, 8.8, -20.5, 45, () => { for (const y of [1, 10]) light(b, 0, y, 8.7, 7.6, inlay, ogee, shade, 0, 0.44) })
  })
  disk(b, white, 28, 12, 5.3); disk(b, inlay, 32.7, 12.7, 1); b.turned(white, 0, 33.65, 0, onion(13.45, 17.5), 48)
  finial(b, brass, 0, 50.8, 0, 4.4); b.corners(14.3, 14.3, () => cupola(b, 0, 28.1, 0, 4.2, 10.7, ochre, white, true))
}
function sanchi(b) {
  const sand = ['sandstone', 0xd19b63], cut = ['figures', 0xd5b282], rock = ['blocks', 0xc39366]
  disk(b, rock, 0, 19, 4.4, 64); disk(b, cut, 4.4, 19.4, 0.45, 64)
  b.turned(rock, 0, 4.8, 0, halfDome(16.9, 10.8), 60)
  for (const [r, y, n, h] of [[23.4, 0, 92, 2.3], [18.9, 4.85, 84, 1.3]]) b.ring(n, i => {
    if (!y && i % 23 === 0) return
    b.box(sand, 0, y, -r, 0.43, h, 0.47)
    if (!y) { const [x,, z] = polar(TAU * i / n, r, 0); b.blocks([x, z, 0.58]) }
    if (y || i % 23 !== 22) for (const t of [0.2, 0.48, 0.76, 1]) b.box(sand, r * Math.PI / n, y + t * h - 0.19, -r, 2.12 * r * Math.PI / n, 0.22, 0.3)
  })
  b.box(sand, 0, 15.1, 0, 6, 1.65, 6); b.box(cut, 0, 16.65, 0, 6.6, 0.45, 6.6)
  disk(b, sand, 17, 0.23, 4.45)
  for (let k = 0; k < 3; k++) b.post(sand, 0, 18 + k * 1.38, 0, 2.13 - k * 0.52, 1.58 - k * 0.52, 0.51)
  b.blocks([0, 0, 19.2]); b.ring(4, i => {
    b.pair(2.15, sign => {
      b.box(cut, 0, 0, -25, 0.97, 9.6, 1); b.box(cut, 0, 5.25, -25, 1.7, 1.1, 1.65)
      const a = i * Math.PI / 2; b.blocks([25 * Math.sin(a) + 2.15 * sign * Math.cos(a), -25 * Math.cos(a) + 2.15 * sign * Math.sin(a), 0.7])
    })
    for (let k = 0; k < 3; k++) {
      const y = 6.25 + 1.38 * k
      b.slab(cut, [[-5,y],[-3,y+0.38],[3,y+0.38],[5,y],[5,y+0.83],[2,y+1.19],[-2,y+1.19],[-5,y+0.83]], 0.84, -25)
      b.pair(5, () => b.ball(sand, 0, y + 0.39, -25, 0.51, 10)); row(5, 0.74, x => b.box(cut, x, y - 0.26, -25, 0.28, 0.84, 0.47))
    }
  })
}
function boudha(b) {
  const saffron = ['plain', 0xe9a92e], blue = ['plain', 0x365782]
  b.blocks([0, 0, 39]); disk(b, white, 0, 39, 3.8, 72)
  b.ring(72, () => b.at(0, 0, -38.98, 0, () => light(b, 0, 0.49, 1.6, 2.5, saffron, round, shade)))
  for (let k = 0; k < 3; k++) {
    const r = 30 - 5 * k, y = 3.8 + k * 1.6
    b.box(white, 0, y, 0, 1.72 * r, 1.6, 1.72 * r); b.ring(4, () => b.box(white, 0, y, -r * 0.84, 1.13 * r, 1.6, 0.55 * r))
  }
  b.turned(white, 0, 8.6, 0, halfDome(18, 12.5), 60)
  b.box(white, 0, 19.6, 0, 10.3, 5.1, 10.3)
  walls(b, 10.3, 10.3, () => {
    b.pair(2.23, () => {
      b.slab(blue, [[-1.95,22],[-0.45,22.94],[0.68,22.96],[1.97,22.12],[0.38,21.5],[-0.66,21.5]], 0.09)
      b.ball(chalk, 0, 22.23, -0.08, 0.84, 14, 0.72); b.ball(shade, 0, 22.27, -0.69, 0.48, 12)
    })
    b.bar(blue, [[-0.5,21.5,-0.1],[0.1,21.95,-0.1],[0.45,21.42,-0.1],[-0.31,20.57,-0.1],[0.4,20.24,-0.1]], 0.15)
    b.box(saffron, 0, 23.6, 0, 10.52, 0.9, 0.4)
  })
  for (let k = 0; k < 13; k++) { const w = 11 - k * 0.72; b.taper(brass, 0, 24.7 + k, 0, w, w, w - 1.08, w - 1.08, 1) }
  b.post(brass, 0, 37.7, 0, 3.15, 1.14, 1); finial(b, brass, 0, 38.6, 0, 4.4)
  b.ring(12, j => {
    const point = t => [0, mix(37.8, 3.8, t) - 5 * Math.sin(t * Math.PI), -mix(2, 38.8, t)]
    b.bar(shade, series(25, k => point(k / 24)), 0.045, 5)
    for (let i = 0; i < 29; i++) b.skin([blue, chalk, ruby, greenFlag, saffron][(i + j) % 5], 1, 1, (u, v) => {
      const [, y, z] = point((i + u * 0.85) / 29); return [v * 0.36, y - v * 0.82, z]
    }, { both: true })
  })
}
const greenFlag = ['plain', 0x309455]
function savar(b) {
  const s = ['concrete', 0xcac1b2], shadow = ['concrete', 0x8c847b]
  // Seven paired folds: the base spreads as each successive ridge drops.
  for (let i = 0; i < 7; i++) {
    const w = 7 + 4.9 * i, h = 45.7 - 5.36 * i, z = 10 - 3.4 * i
    for (const k of sides) {
      const a = [0, h, z], c = [k * w, 0, z - 7.5], d = [k * 1.1, 0, z + 6.8]
      const fold = (u, v, t) => a.map((q, j) => mix(mix(c[j], d[j], u), q, v) + (j === 2 ? t * (1.36 - v) : 0))
      const weathered = ['concrete',[0xd3cabe,0xbfb5a7,0xb2aba1][i%3]]
      for (const [m, delta] of [[weathered, -0.45], [shadow, 0.45]]) b.skin(m, 1, 1, (u, v) => fold(u, v, delta), { both: true })
      b.beam(ivory,fold(0,0,-.45),fold(0,1,-.45),.34)
      for (const edge of [0, 1]) b.skin(s, 1, 1, (u, v) => fold(edge, v, 0.9 * u - 0.45), { both: true })
      // Formwork joints follow the pitch of each inclined panel.
      for (let j = 1; j < h / 3; j++) for (const t of [-0.45,0.45]) {
        const v = 3 * j / h
        b.beam(gray, fold(0,v,t), fold(1,v,t), 0.052)
      }
    }
  }
  const brick = ['brick', 0x984f38]
  plinth(b, brick, 0, 78, 40, 0.95, 4, 1.1); b.blocks([0, 0, 78, 40])
  b.box(s, 0, 15, -3.2, 6.4, 1.38, 6.5); steps(b, brick, 0, 0, -23, 18, 8, 0.16, 0.86)
  b.blocks([0, -21.5, 18, 3])
}
export const south = { 'mysore-palace': mysore, 'vidhana-soudha': soudha, 'humayuns-tomb': tomb, 'sanchi-stupa': sanchi, 'boudhanath-stupa': boudha, 'national-martyrs-memorial': savar }

function burj(b) {
  const glass = ['glass', 0x23547a], canvas = ['smooth', 0xfffcf4]
  disk(b, gray, 0, 72, 1.5, 64); disk(b, silver, 1.5, 63, 1.2, 64); b.blocks([0, 0, 66])
  const bow = t => -39 - 20 * Math.sin(Math.PI * t) + 52 * t ** 3
  const span = t => 55 - 26 * t ** 2
  // Two wings fold back to the central service spine. Each fabric bay bows out between edge cables.
  const edge = (s, t) => [s * span(t), 2.7 + t * 236, bow(t)]
  for (const sign of sides) {
    const wing = (u, t) => [sign * mix(span(t), 7, u), 2.7 + t * 236, mix(bow(t), 48, u)]
    b.skin(glass, 1, 46, wing, { both: true })
    for (let k = 0; k <= 50; k++) b.beam(silver, wing(0, k / 50), wing(1, k / 50), k % 10 ? 0.63 : 2)
    for (const u of [0, 0.3, 0.72]) b.bar(chalk, series(25, k => wing(u, k / 24)), 1.37)
    b.bar(chalk, series(32, k => {
      const t = k / 31; return [sign * 57 * (1 - t ** 3), 3 + t * 278, -38 - 20 * Math.sin(Math.PI * t) + 77 * t ** 3]
    }), 3, 8)
    for (let k = 0; k < 3; k++) {
      const a = k * 0.29, c = a + 0.29
      b.beam(chalk, wing(0, a), wing(0.82, c), 2.8).beam(chalk, wing(0.82, a), wing(0, c), 2.8)
    }
    b.skin(glass, 1, 32, (u, t) => { const [x, y, z] = edge(sign, t); return [x * (1 - 0.4 * u), y, z] }, { both: true })
    for (let i = 0; i <= 30; i++) { const [x, y, z] = edge(sign, i / 30); b.beam(chalk, [x, y, z], [0.6 * x, y, z], 1.15) }
  }
  for (let k = 0; k < 12; k++) b.skin(canvas, 14, 6, (u, v) => {
    const t = (k + v) / 12
    return [(u - 0.5) * 1.2 * span(t), 2.7 + t * 236, bow(t) - (6 + 2.6 * Math.sin(Math.PI * v)) * Math.sin(Math.PI * u)]
  }, { both: true })
  b.box(glass, 0, 2.7, 45, 16, 236, 13); b.post(chalk, 0, 0, 44, 8, 2, 321)
  b.floor(iron, [[-29,13],[29,13],[7,49],[-7,49]], 238, 1)
  b.beam(chalk, [0, 203, 40], [0, 220, -60], 7); b.post(chalk, 0, 219, -59, 9, 14, 4, 36); b.post(['plain', 0x547870], 0, 223, -59, 14, 14, 0.45, 36)
  b.box(chalk, 0, 201, 60, 49, 3, 27); b.box(glass, 0, 204, 60, 46, 8, 24); b.box(silver, 0, 212, 60, 49, 1.5, 27)
}
function kuwait(b) {
  const blue = ['glazed', 0x368499], azure = ['glazed', 0x3e6687]
  for (const [x, z, h, r] of [[22,-7,187,8.5],[-31,5,147,7],[-8,24,113,3.8]]) {
    b.at(x, 0, z, 0, () => {
      b.post(white, 0, 0, 0, r, 0.76, h - 15, 32); b.post(brass, 0, h - 15, 0, 0.86, 0.1, 15, 12)
      b.post(white, 0, 0, 0, r * 1.21, r * 0.76, 17, 24)
      for (const [y, a] of h === 187 ? [[82, 16.4], [123, 8.6]] : h === 147 ? [[72, 15.5]] : []) {
        b.ball(blue, 0, y, 0, a, 40)
        for (const sign of sides) b.ring(22, i => b.bar(i % 3 ? azure : silver, series(17, k => {
          const v = (k - 8) * 0.154; return polar(v * sign, (a + 0.03) * Math.cos(v), y + a * Math.sin(v))
        }), 0.145, 5))
        if (h === 187) { gallery(b, y + 1, a + 0.2, 2.68, a, silver, ink, 32, 0.27); disk(b, silver, y + 3.64, a * 1.09, 0.5) }
      }
      if (h !== 113) b.ring(8, () => b.box(ink, 0, 11, -r * 0.92, 0.45, 2, 0.35))
    }); b.blocks([x, z, r * 1.21])
  }
}

function minaret(b, x, z, h, ottoman, balconies) {
  const stone = ottoman ? limestone : white, r = h * 0.034
  b.at(x, 0, z, 0, () => {
    b.box(stone, 0, 0, 0, r * 3.3, h * 0.29, r * 3.3); b.post(stone, 0, h * 0.29, 0, r * 1.58, r, h * 0.09, 8, Math.PI / 8)
    b.post(stone, 0, h * 0.38, 0, r, r * 0.7, h * 0.45, 16)
    for (let i = 0; i < balconies; i++) {
      const y = h * (0.46 + i * 0.3 / (balconies - 1)), R = r * (1.56 - i * 0.11)
      b.post(stone, 0, y - r, 0, R * 0.51, R, r, 16); disk(b, stone, y, R, r * 0.55, 16); disk(b, ottoman ? gray : brass, y + r * 0.55, R, 0.27, 16)
      b.ring(12, () => b.box(stone, 0, y - r * 0.4, -R * 0.92, r * 0.2, r * 0.9, r * 0.32))
    }
    if (ottoman) b.post(['metal', 0x70757e], 0, h * 0.83, 0, r * 0.8, 0.16, h * 0.14)
    else {
      gallery(b, 0.83 * h, r * 0.72, h * 0.08, r * 0.72, stone, shade, 10, 0.48)
      b.turned(white, 0, h * 0.91, 0, onion(r, h * 0.06), 16)
    }
    finial(b, brass, 0, h * 0.963, 0, h * 0.037)
  }); b.blocks([x, z, r * 3.3, r * 3.3])
}
function mosque(b, blue) {
  const s = blue ? limestone : white, dome = blue ? ['metal', 0x9399a1] : white
  const cap = (x, y, z, r, h, grand = false) => b.at(x, y, z, 0, () => {
    const H = h * 0.34
    gallery(b, 0, r * 0.94, H, r * 0.94, s, shade, grand ? 32 : 14, r * (grand ? 0.09 : 0.21))
    const profile = blue ? halfDome(r, h * 0.55, 9) : onion(r, h * 0.55)
    b.turned(dome, 0, H, 0, grand ? profile : profile.filter((p, i) => i % 2 === 0 || i === profile.length - 1), grand ? 40 : 16)
    if (blue && grand) ribs(b, silver, 28, r, H, h * 0.55, 0.13)
    finial(b, brass, 0, h * 0.86, 0, h * 0.14)
  })
  const W = blue ? 66 : 191, D = blue ? 64 : 94, Z = blue ? 34 : 86, H = blue ? 15 : 21, front = Z - D / 2, far = blue ? -67 : -128
  windows(b, 0, 0, Z, W, H, D, 6, 2, s, s, round); b.blocks([0, Z, W, D])
  if (blue) {
    diskAt(0, Z, 15, 24, 11); diskAt(0, Z, 26, 17, 5); cap(0, 31, Z, 13, 12, true)
    b.corners(21, 21, () => { b.box(s, 0, H, Z, 10, 8, 10); cap(0, 23, Z, 5, 6) })
    for (const sign of sides) for (const [x, z] of [[0, 17 * sign], [sign * 17, 0]]) {
      diskAt(x, Z + z, 15, 12, 4); cap(x, 19, Z + z, 12.5, 13, true)
    }
    for (const x of [-14, 14]) for (const z of [-25, 25]) cap(x, 15, Z + z, 7.6, 8)
  } else {
    for (const x of [-52, 0, 52]) {
      const r = x ? 14 : 16.6
      b.box(s, x, 21, Z, 43, 10, 51); diskAt(x, Z, 31, r * 1.16, x ? 4 : 9); cap(x, x ? 35 : 40, Z, r, x ? 27 : 45, true)
      for (const k of sides) for (const j of sides) cap(x + k * 17, 31, Z + j * 20, 4, 11)
    }
    row(13, 14, x => cap(x, H, 51, 6, 14))
  }
  function diskAt(x, z, y, r, h) { b.post(s, x, y, z, r, r, h, 16) }
  const hall = (x, z, turn, l, n) => b.at(x, 0, z, turn, () => {
    const h = blue ? 7 : 12, d = blue ? 5 : 10, p = l / n
    for (const k of sides) b.at(0, 0, k * d / 2, 0, () => arcade(b, s, l, h, n, 0, 1, round, 0.81))
    b.box(s, 0, h, 0, l + 0.4, 0.57, d + 1.25)
    row(n, p, (a, i) => { if (blue || i % 2 === 0) cap(a, h + 0.55, 0, Math.min(d, p) * 0.48, blue ? 3.3 : 7) })
    row(n + 1, p, a => {
      for (const k of sides) {
        const c = d * k / 2
        b.blocks(turn ? [x - c, z + a, 0.95] : [x + a, z + c, 0.95])
        if (!blue) b.post(brass, a, 6, c, 1, 1.24, 0.77, 8)
      }
    })
  })
  const X = W / 2, J = blue ? 7 : 17
  for (const sign of sides) {
    hall(sign * X, (front + far) / 2, 90, front - far, blue ? 10 : 20)
    hall(sign * (X + J) / 2, far, 0, X - J, blue ? 4 : 10)
    for (const z of blue ? [far, front, Z + D / 2] : [far, Z + D / 2]) minaret(b, sign * X, z, blue ? (z === far ? 56 : 64) : 107, blue, blue && z === far ? 2 : 3)
  }
  const opening = blue ? 5 : 9
  pierced(b, s, 2 * J, blue ? 12 : 23, 12, [[0, opening, blue ? 8 : 15, pointed]], far)
  b.pair((J + opening / 2) / 2, k => b.blocks([k * (J + opening / 2) / 2, far, J - opening / 2, 12]))
  cap(0, blue ? 12 : 23, far, blue ? 5 : 9, blue ? 5 : 17)
}

function azadi(b) {
  const s = ['travertine', 0xf6ebd8], tile = ['glazed', 0x1d7c8f]
  // The inner edges of the four feet merge above a pair of intersecting arches.
  b.ring(2, () => {
    for (const k of sides) {
      const point = (u, v, inner) => {
        const q = Math.max(0, 1 - v * 1.65), r = Math.max(0, 1 - v * 1.37)
        const x = mix(10 * q ** 0.56, 10 + 22 * r ** 1.75, u), z = mix(12 + 6 * r, 5.2 + 5.2 * r, u)
        return [k * x, v * 45, inner ? -5.8 * Math.max(0, 1 - v * 2.3) ** 0.7 : -z]
      }
      for (const inner of [false, true]) b.skin(s, 10, 32, (u, v) => point(u, v, inner), { both: true })
      for (const u of [0, 1]) b.skin(u ? s : tile, 3, 32, (t, v) => point(u, v, false).map((a, i) => mix(a, point(u, v, true)[i], t)), { both: true })
      for (let i = 1; i < 9; i++) b.bar(i % 2 ? tile : limestone, series(33, j => point(i / 9, j / 32, false)), 0.12, 5)
      for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4; b.beam(shade, point(u, 0.87, false), point(u, 0.96, false), 0.65) }
      b.skin(s, 10, 1, (u, v) => point(u, 1, v), { both: true })
    }
  })
  b.ring(2, () => { for (const k of sides) for (let i = 0; i < 8; i++) {
    const z = i * 1.25
    b.bar(ivory, series(13, j => {
      const u = j / 12, v = mix(0.32, 1 / 1.65, u)
      return [k * 10 * Math.max(0, 1 - v * 1.65) ** 0.56, 45 * v, -z - 4.4 + u * (1.7 + k * 2.15)]
    }), 0.23)
  } })
  b.corners(21, 11.6, (x, z) => b.blocks([21 * x, 11.6 * z, 22, 11.6]))
}
function madrasa(b) {
  const sand = ['brick', 0xd3ab74], mosaic = ['glazed', 0x4288ad], lapis = ['glazed', 0x264f90], edge = ['inlay', 0xffd385]
  const width = 56, depth = 81
  b.ring(2, () => {
    b.at(0, 0, -34.5, 0, () => {
      pierced(b, sand, width, 13.5, 12, [[0, 5, 9, pointed]])
      for (const sign of sides) for (const z of [-6, 6]) b.at(sign * 20, 0, z, z < 0 ? 0 : 180, () => {
        row(4, 3.8, x => { for (const y of [0.7, 6.8]) light(b, x, y, 2.6, 5, edge, pointed, mosaic) })
      })
    })
    b.at(0, 0, -40, 0, () => {
      pierced(b, mosaic, 25, 32, 7, [[0, 15, 25, pointed]])
      b.bar(edge, pointed(15.7, 25.57).slice(1).map(([x, y]) => [x, y, -3.55]), 0.31)
      for (const x of [-12.2, -11.8, -8.3, 8.3, 11.8, 12.2]) b.box(edge, x, 0, -3.56, 0.21, 32, 0.24)
      for (const y of [27, 30.7, 31.7]) b.box(edge, 0, y, -3.55, 24.5, 0.25, 0.31)
      b.pair(10, () => { for (let i = 0; i < 5; i++) b.at(0, 0, -3.5, 0, () => light(b, 0, 1.3 + i * 5.1, 2.15, 4.12, edge, rect, lapis)) })
    })
  })
  b.pair(22, k => {
    b.box(sand, 0, 0, 0, 12, 13.5, 57); b.blocks([k * 22, 0, 12, 57])
    for (const j of sides) b.at(6 * j, 0, 0, 90 * j, () => row(10, 5.6, a => { for (const y of [0.9,7]) light(b, a, y, 3.5, 5, mosaic, pointed, lapis) }))
    for (const z of [-34.5,34.5]) b.blocks([15.25 * k, z, 25.5, 12])
  })
  b.corners(26, 39, (k, j) => {
    b.post(mosaic, 0, 0, 0, 2.46, 1.72, 30, 20); b.blocks([k * 26, 39 * j, 2.5])
    for (const y of [1, 3, 13, 15, 25, 27]) disk(b, edge, y, 2.59 - 0.024 * y, 0.43, 20)
    b.post(lapis, 0, 28, 0, 1.86, 2.7, 2.5); disk(b, edge, 30.5, 2.75, 0.36)
  })
  b.corners(19, 31, () => {
    disk(b, mosaic, 13.5, 6.7, 6.1); disk(b, lapis, 18.6, 7, 1)
    b.turned(turquoise, 0, 19.6, 0, onion(7, 8.5), 56, { lobes: 28, depth: 0.06 }); finial(b, brass, 0, 27.8, 0, 1.5)
  })
}
export const west = { 'burj-al-arab': burj, 'kuwait-towers': kuwait, 'sheikh-zayed-mosque': b => mosque(b, false), 'blue-mosque': b => mosque(b, true), 'azadi-tower': azadi, 'ulugh-beg-madrasa': madrasa }
