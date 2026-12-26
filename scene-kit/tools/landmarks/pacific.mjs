import { TAU, rect, finial } from './build.mjs'
import { chalk, silver, iron, brass, sky, ink, shade, sides, mix, series, row, polar, disk, walls, plinth, light, pierced, gallery, antenna, banded, crossed } from './architecture.mjs'

const red = ['plain', 0xe94a22], jade = ['glass', 0x458483], reef = ['smooth', 0x68a49d], stone = ['blocks', 0x99958b]

function tokyoTower(b) {
  b.corners(38, 38, (i, j) => {
    b.taper(stone, 0, 0, 0, 17, 17, 14, 14, 4); b.blocks([38 * i, 38 * j, 17, 17])
  })
  banded(b, ink, 0, 47, 49, 18, 4, chalk, 1.15); b.blocks([0, 0, 47, 49])
  b.box(red, 0, 17, 0, 6, 233, 6)
  // Four separate tapered trusses converge at the first observatory.
  const R = y => 11 + 34 * (1 - y / 145) ** 2, inner = y => R(y) - 13 + y * 0.045
  b.ring(4, () => {
    for (let k = 0; k < 18; k++) {
      const a = 3 + 8 * k, c = a + 8, p = y => [[R(y), y, R(y)], [inner(y), y, R(y)], [inner(y), y, inner(y)], [R(y), y, inner(y)]]
      const A = p(a), B = p(c), s = a >= 83 && a < 123 ? chalk : red
      A.forEach((v, i) => { b.beam(s, v, B[i], 1); crossed(b, s, v, A[(i + 1) % 4], B[i], B[(i + 1) % 4], 0.42) })
      if (a >= 51) crossed(b, s, [-inner(a), a, -R(a)], [inner(a), a, -R(a)], [-inner(c), c, -R(c)], [inner(c), c, -R(c)], 0.55)
    }
    for (const dh of [0, 3]) b.bar(red, series(25, i => {
      const u = Math.PI * i / 24, y = 8 + (45 + dh) * Math.sin(u); return [(30 + dh) * Math.cos(u), y, -R(y)]
    }), 0.68)
    for (let k = 0; k < 14; k++) {
      const y = 149 + k * 7, w = 10 - k * 0.45, W = w - 0.45, s = k % 10 >= 5 ? chalk : red
      crossed(b, s, [-w, y, -w], [w, y, -w], [-W, y + 7, -W], [W, y + 7, -W], 0.65)
      b.beam(s, [w, y, -w], [W, y + 7, -W], 1.1)
    }
  })
  b.taper(chalk, 0, 138, 0, 24, 24, 33, 33, 5); banded(b, ink, 143, 33, 33, 9, 2, chalk, 1.5)
  b.taper(red, 0, 152, 0, 35, 35, 23, 23, 4); gallery(b, 244, 7, 9, 7, chalk, sky, 16, 0.8)
  for (const y of [195, 209, 224, 253, 258]) disk(b, red, y, y > 250 ? 5 : 10, 1)
  antenna(b, 253, 80, 3.65, 7, red)
}

function skytree(b) {
  const white = ['smooth', 0xe2e8eb], blue = ['smooth', 0x879ca9]
  // The straight sides of the triangular footprint gradually become circular.
  const p = (i, j) => {
    const a = TAU * i / 24, t = j / 27, u = (i % 8) / 8, f = Math.floor(i / 8) * TAU / 3
    const A = polar(f, 39, 0), B = polar(f + TAU / 3, 39, 0), C = polar(a, 16, 0)
    return [mix(mix(A[0], B[0], u), C[0], t), j * 12.5, mix(mix(A[2], B[2], u), C[2], t)]
  }
  b.post(blue, 0, 0, 0, 11, 8, 448, 24); gallery(b, 0, 24, 14, 22, white); b.blocks([0, 0, 24])
  for (let i = 0; i < 24; i++) {
    if (i % 8 === 0) { const [x,, z] = p(i, 0); b.post(stone, x, 0, z, 5, 3, 6); b.blocks([x, z, 5]) }
    for (let j = 0; j < 27; j++) {
      const v = p(i, j), q = p(i + 1, j + 1)
      b.beam(white, v, p(i, j + 1), i % 8 ? 1 : 2.4, 1, 6).beam(white, v, p(i + 1, j), 0.76)
      b.beam(white, v, q, 0.57).beam(white, p(i + 1, j), p(i, j + 1), 0.57)
      if (!j && i % 8) b.blocks([v[0], v[2], 1])
    }
  }
  b.post(white, 0, 315, 0, 17, 32, 25, 48); gallery(b, 340, 32, 12, 34, white, ink, 48, 0.75)
  for (const y of [336, 343, 347, 352]) disk(b, blue, y, 34, 1.7, 48)
  gallery(b, 353, 14, 83, 12, white, blue, 24, 1.5)
  b.post(white, 0, 421, 0, 12, 20, 19, 40); gallery(b, 440, 20, 11, 20, white, sky, 40, 0.65)
  b.bar(white, series(60, (i, t) => polar(t * TAU * 1.45, 20, 439 + t * 11)), 1.65, 8)
  b.post(blue, 0, 451, 0, 18, 10, 10); gallery(b, 461, 10, 36, 8, white, blue, 16, 1.1)
  antenna(b, 497, 137, 6.7, 12, white, silver)
}

function taipei(b) {
  b.blocks([0, 0, 79, 79]); banded(b, jade, 0, 79, 79, 90, 21, reef, 0.68, 53, 53)
  walls(b, 78, 78, () => { b.box(iron, 0, 8, -3, 31, 1, 13); row(6, 5.5, x => b.post(silver, x, 0, -7, 0.6, 0.6, 8)) })
  for (let i = 0; i < 8; i++) {
    const y = 90 + i * 37.5
    banded(b, jade, y, 52, 52, 35, 8, reef, 0.55, 61, 61)
    b.taper(reef, 0, y + 35, 0, 63, 63, 52, 52, 2.5)
    b.ring(4, () => {
      for (const x of [-1, -0.86, 0.86, 1]) b.beam(reef, [x * 26, y, -26], [x * 31, y + 36, -31], 1.6)
      b.slab(reef, [[-7, y + 33], [-3, y + 29], [0, y + 31], [3, y + 29], [7, y + 33], [5, y + 37], [0, y + 35], [-5, y + 37]], 2, -30.4)
      b.beam(reef, [29, y + 30, -29], [34, y + 39, -34], 2.9)
    })
  }
  b.ring(4, () => b.tilt(0, 90, -28, [90, 0, 0], () => {
    disk(b, brass, -2, 8.5, 4, 40); disk(b, jade, -2.2, 6.7, 0.4); b.box(brass, 0, -2.6, 0, 6, 1, 6)
  }))
  banded(b, jade, 390, 46, 46, 27, 6, reef, 1, 40, 40); banded(b, jade, 417, 34, 34, 25, 6, reef, 0.7, 26, 26)
  gallery(b, 442, 9, 20, 9, reef); antenna(b, 462, 46, 5, 8, reef, silver)
}

function petronas(b) {
  const pewter = ['smooth', 0xacb9bc], green = ['glass', 0x427681]
  b.pair(47, sign => {
    b.blocks([47 * sign, 0, 36]); gallery(b, 0, 36, 14, 36, pewter, green, 48, 1)
    for (const [y, r, h, n] of [[14, 35, 174, 38], [188, 31, 82, 18], [270, 27, 54, 12], [324, 23, 32, 7], [356, 18, 18, 4]]) {
      // Eight-pointed plan with rounded bays between the points. Horizontal sunshades follow every fold.
      const plan = R => series(48, i => { const [x,, z] = polar(TAU * i / 48, R * [1, 0.886, 0.94, 0.96, 0.94, 0.886][i % 6], 0); return [x, z] })
      b.floor(green, plan(r), y, h)
      for (let i = 1; i <= n; i++) b.floor(pewter, plan(r + 0.9), y + h * i / n - 1.35, 1.35)
      b.ring(8, () => b.box(silver, 0, y, -r, 1.25, h, 1.1))
    }
    b.at(22 * sign, 0, 19, 0, () => {
      gallery(b, 0, 13, 184, 13, pewter, green, 20, 0.45)
      for (let k = 0; k < 40; k++) disk(b, pewter, 4.6 * k, 13.8, 1.2, 20)
      b.post(silver, 0, 184, 0, 13, 6, 6)
    }); b.blocks([69 * sign, 19, 13])
    b.post(pewter, 0, 374, 0, 16, 4, 28, 16)
    for (let i = 0; i < 7; i++) disk(b, silver, 374 + 4 * i, 17 - i * 1.68, 1.6)
    b.ball(silver, 0, 402, 0, 5.4); antenna(b, 405, 46.9, 3, 9, silver, pewter)
    for (const s of sides) b.beam(silver, [-24 * sign, 114, s * 6], [-47 * sign, 170, s * 3], 2.1, 2, 8)
  })
  banded(b, green, 169, 60, 9, 10, 2, silver, 1.2); b.box(silver, 0, 167, 0, 52, 2, 10)
}

function pearl(b) {
  const blush = ['smooth', 0xd88793], ruby = ['glass', 0x983e63], grout = ['concrete', 0xd1c9bf]
  const sphere = (y, r) => {
    b.ball(ruby, 0, y, 0, r, 40)
    for (let i = -4; i <= 4; i++) { const a = i * 0.27; disk(b, blush, y + r * Math.sin(a), r * Math.cos(a) + 0.37, 0.45, 40) }
    gallery(b, y - 2, r + 0.6, 5, r + 0.5, blush, ink, 40, 0.45)
    b.ring(20, () => b.bar(blush, series(15, i => { const a = (i - 7) * 0.2; return [0, y + r * Math.sin(a), -r * Math.cos(a)] }), 0.19, 5))
  }
  gallery(b, 0, 39, 12, 29, grout, ink, 36, 1); disk(b, grout, 12, 31, 2); b.blocks([0, 0, 39])
  b.ring(3, i => {
    b.post(grout, 0, 0, -11, 4.7, 4.5, 267, 20); b.beam(grout, [0, 3, -62], [0, 97, -9], 9, 9, 16)
    b.ball(grout, 0, 41, -40.5, 6.15, 16)
    b.ball(blush, 0, 6, -62, 10, 20, 0.6); const [x,, z] = polar(TAU * i / 3, 62, 0); b.blocks([x, z, 9.5])
  })
  sphere(93, 25); sphere(267, 22.5); sphere(350, 8)
  disk(b, blush, 90, 6, 274)
  for (let k = 0; k < 5; k++) { b.ball(blush, 0, 137 + 22 * k, 0, 11.6, 20, 0.82); disk(b, ruby, 135 + 22 * k, 11.8, 3, 24) }
  for (const y of [288, 301, 325, 360]) disk(b, chalk, y, 8, 2)
  antenna(b, 364, 104, 3.4, 11, blush)
}

function canton(b) {
  // Ruled surface between rotated ellipses, with a second diagonal family and elliptical hoops.
  const p = (i, j) => {
    const a = TAU * i / 24, c = a + 2.43, t = j / 46
    return [mix(Math.cos(a) * 39, Math.cos(c) * 27, t), t * 454, mix(Math.sin(a) * 30, Math.sin(c) * 21, t)]
  }
  disk(b, iron, 0, 10, 454); gallery(b, 0, 35, 15, 32, silver, sky, 48, 0.9); b.blocks([0, 0, 35])
  for (let i = 0; i < 24; i++) {
    const [x,, z] = p(i, 0); b.blocks([x, z, 1.8]); b.beam(chalk, p(i, 0), p(i, 46), 2.1, 2.1, 8)
    for (let j = 0; j < 46; j++) {
      b.beam(silver, p(i, j), p(i + 1, j), 0.86).beam(chalk, p(i, j), p(i - 1, j + 1), 0.72)
    }
    b.beam(chalk, p(i, 46), p(i + 1, 46), 1.6)
  }
  for (const [a, c] of [[1, 11], [14, 18], [34, 45]]) {
    b.skin(sky, 48, c - a, (u, v) => p(u * 24, mix(a, c, v)).map((k, i) => i === 1 ? k : k * 0.9), { both: true })
    for (let j = a; j <= c; j++) b.floor(iron, series(24, i => { const [x,, z] = p(i, j); return [x, z] }), j * 454 / 46, 0.65)
  }
  disk(b, silver, 453, 25, 2); b.ring(16, () => b.ball(sky, 0, 456.4, -22, 1.8, 10))
  antenna(b, 455, 145, 7, 12, silver); for (let i = 0; i < 7; i++) disk(b, chalk, 459 + 7 * i, 8 - i * 0.4, 1.2)
}

export const skyline = { 'tokyo-tower': tokyoTower, 'tokyo-skytree': skytree, 'taipei-101': taipei, 'petronas-twin-towers': petronas, 'oriental-pearl-tower': pearl, 'canton-tower': canton }

const slate = ['slate', 0x44464c], timber = ['wood', 0x593427], cinnabar = ['wood', 0xb33521], green = ['wood', 0x34876d]
// Every hip has a drooping eave and a concave rise. The seam between two adjacent patches carries a ridge tile.
function eaves(b, s, trim, y, w, d, h, topW, topD, lift = 1) {
  b.ring(4, i => {
    const [a, c, A, C] = i % 2 ? [d, w, topD, topW] : [w, d, topW, topD]
    const pt = (u, t) => [(u - 0.5) * mix(a, A, t), y + h * t ** 1.65 + lift * (1 - t) * (2 * u - 1) ** 6, -mix(c, C, t) / 2]
    b.skin(s, 18, 5, pt, { both: true }); b.bar(trim, series(21, k => pt(k / 20, 0)), 0.22, 6)
    b.bar(s, series(9, k => pt(0, k / 8)), 0.29, 6)
    const n = Math.round(a / 1.08)
    for (let k = 1; k < n; k++) b.bar(s, series(5, j => pt(k / n, j / 4)), 0.075, 5)
  })
  b.box(s, 0, y + h - 0.23, 0, topW + 0.6, 0.5, topD + 0.2)
}
function castle(b, white) {
  const tile = white ? slate : ['patina', 0x548576], wall = ['plaster', 0xfffcf4], trim = white ? chalk : brass
  function keep(n, w, d, H, podium) {
    const base = white ? ['blocks', 0x999183] : ['rock', 0x817e73]
    b.taper(base, 0, 0, 0, w + 11, d + 11, w + 4, d + 4, podium * 0.63)
    b.taper(base, 0, podium * 0.63, 0, w + 4, d + 4, w + 1, d + 1, podium * 0.37)
    for (let k = 0; k < n; k++) {
      const W = w * (1 - 0.54 * k / (n - 1)), D = d * (1 - 0.54 * k / (n - 1)), y = podium + H * k, top = k === n - 1
      b.box(!white && k >= n - 2 ? shade : wall, 0, y, 0, W, H + 0.3, D)
      walls(b, W, D, (l, i) => {
        row(Math.floor(l / 3), 2.85, x => {
          b.box(shade, x, y + H * 0.44, -0.07, 1.46, 1.95, 0.2)
          row(4, 0.37, a => b.box(top ? trim : timber, x + a, y + H * 0.44, -0.18, 0.1, 2, 0.15))
        })
        if (!white && k === n - 2) row(5, l / 5.7, x => b.tilt(x, y + H * 0.22, -0.07, [90, 0, 0], () => disk(b, brass, -0.16, 0.59, 0.25, 10)))
        if (top) {
          b.box(timber, 0, y + 0.3, -0.8, l + 3, 0.44, 1.6); b.box(trim, 0, y + 1.65, -1.42, l + 3, 0.24, 0.18)
          row(Math.ceil(l) + 3, 1, x => b.box(timber, x, y + 0.6, -1.4, 0.18, 1.1, 0.18))
        } else if (k % 2 === i % 2 || k === n - 2) {
          const a = l * 0.24, p = y + H - 0.65, c = p + H * 0.7
          b.slab(wall, [[-a, p], [0, c], [a, p]], 4, -0.25)
          for (const sign of sides) b.beam(tile, [0, c, -0.25], [sign * (a + 1), p, -0.25], 0.65, 5)
          b.box(trim, 0, p, -2.29, 0.32, H * 0.66, 0.28)
        }
      })
      eaves(b, tile, white ? chalk : timber, y + H - 0.8, W + 6, D + 6, top ? H * 0.88 : H * 0.56, top ? W * 0.72 : W - 6, top ? 0.32 : D - 6, 1.12)
      if (top) {
        b.ring(2, () => {
          const a = W * 0.38, p = y + H - 0.34, c = y + H * 1.69
          b.slab(wall, [[-a, p], [0, c], [a, p]], 2, -D * 0.42)
          for (const sign of sides) b.beam(tile, [0, c, -D * 0.42], [sign * (a + 1), p, -D * 0.42], 0.74, 3)
        })
        b.pair(W * 0.35, sign => b.bar(trim, [[0, y + 1.7 * H, 0], [sign * 0.84, y + 1.95 * H, 0], [0, y + 2.13 * H, 0]], 0.39))
      }
    }
  }
  if (white) {
    keep(5, 28, 23, 5.55, 14); b.blocks([0, 0, 39, 34])
    for (const [x, z, k] of [[-21, 15, 0.6], [3, 22, 0.52], [-23, -10, 0.54]]) {
      b.at(x, 0, z, 0, () => keep(3, 24, 21, 6, 13), k); b.blocks([x, z, 35 * k, 32 * k])
    }
  } else { keep(5, 38, 31, 6.8, 15); b.blocks([0, 0, 49, 42]) }
}
function pagoda(b) {
  plinth(b, stone, 0, 16, 16, 1, 4); b.blocks([0, 0, 16, 16])
  for (let i = 0; i < 5; i++) {
    const w = 11 - i * 0.85, y = 1 + i * 7.1
    b.box(timber, 0, y, 0, w, 7.1, w)
    walls(b, w, w, () => {
      row(4, w / 3, x => {
        b.post(timber, x, y, -0.6, 0.34, 0.34, 5, 10)
        for (let j = 0; j < 3; j++) b.box(timber, x, y + 3.8 + j * 0.44, -1 - j * 0.54, 1.3 + j * 0.58, 0.48, 1.8 + j * 0.86)
      })
      row(3, w / 3, x => light(b, x, y + 0.37, w * 0.23, 3.25, timber, rect, shade, 4))
      b.box(timber, 0, y + 0.12, -0.64, w + 2.9, 0.35, 1.8)
      if (i) {
        const n = Math.round(w + 2)
        row(n + 1, (w + 2) / n, x => b.box(timber, x, y + 0.36, -1.42, 0.13, 1.21, 0.13))
        for (const dy of [0.78, 1.45]) b.box(timber, 0, y + dy, -1.42, w + 3.04, 0.13, 0.17)
      }
    })
    eaves(b, slate, timber, y + 4.93, w + 9, w + 9, i === 4 ? 4.6 : 3.2, i === 4 ? 0.92 : w - 2, i === 4 ? 0.92 : w - 2)
  }
  disk(b, iron, 38.8, 0.36, 14); b.post(iron, 0, 39, 0, 1.8, 0.7, 3)
  for (let i = 0; i < 9; i++) disk(b, iron, 42 + i * 0.9, 1.6 - i * 0.1, 0.35)
  finial(b, brass, 0, 51, 0, 3.8)
}
function gate(b, china) {
  const [w, h, d, W, D, H] = china ? [66, 13.5, 31, 57, 22, 6.2] : [32, 6.6, 14, 22, 9.5, 3.7]
  const s = china ? ['plaster', 0xad3526] : stone, tile = china ? ['tiles', 0xf3a62d] : slate
  const holes = china ? [[-21, 5, 7.5], [-11, 5, 7.5], [0, 7, 9], [11, 5, 7.5], [21, 5, 7.5]] : [[0, 5.8, 5.55]]
  pierced(b, s, w, h, d, holes)
  let edge = -w / 2
  for (const [x, a] of [...holes, [w / 2, 0]]) {
    const outer = x - a / 2; b.blocks([(outer + edge) / 2, 0, outer - edge, d]); edge = x + a / 2
  }
  b.box(stone, 0, h - 0.6, 0, w + 0.5, 0.64, d + 0.6)
  walls(b, w, d, l => { row(Math.floor(l / 1.45), 1.45, x => b.box(chalk, x, h, 0, 0.32, 1.1, 0.32)); b.box(chalk, 0, h + 0.7, 0, l, 0.23, 0.27) })
  if (!china) b.pair(21, sign => {
    b.slab(stone, [[-5,0],[5,0],[5,4.4-2*sign],[-5,4.4+2*sign]], 8)
    row(6, 1.65, x => b.box(stone, x, 4.05 - sign * 0.4 * x, 0, 1.28, 1, 8))
    b.blocks([21 * sign, 0, 10, 8])
  })
  b.ring(2, () => {
    for (const [x, a, rise] of holes) {
      const points = series(17, i => {
        const angle = Math.PI * i / 16, radius = a / 2 + 0.23
        return [x + radius * Math.cos(angle), rise - a / 2 + radius * Math.sin(angle), -d / 2]
      })
      b.bar(china ? ['plaster', 0x87291d] : ['ashlar',0xb7af98], points, 0.25)
    }
  })
  for (let i = 0; i < 2; i++) {
    const y = h + i * H, a = W - 3 * i, c = D - 2 * i
    b.box(china ? cinnabar : shade, 0, y, 0, a - 1.2, H, c - 1.2)
    walls(b, a, c, (l, j) => {
      const n = j % 2 ? 4 : china ? 9 : 5
      row(n + 1, l / n, x => {
        b.post(cinnabar, x, y, 0, 0.34, 0.34, H, 10)
        b.box(green, x, y + H - 1.24, -0.25, l / n * 0.58, 0.59, 2.6)
      })
      row(n * 3, l / n / 3, x => b.box(cinnabar, x, y, 0.45, 0.14, H, 0.35))
      for (const [p, m] of [[1.45, green], [1.1, brass], [0.86, green]]) b.box(m, 0, y + H - p, -0.56, l + 1.5, 0.29, 1.54)
    })
    eaves(b, tile, green, y + H - 0.48, a + 8, c + 8, i ? H * 1.47 : H * 0.54, a * (i ? 0.72 : 0.91), i ? 0.65 : c - 3, china ? 1.65 : 0.92)
  }
}
function sands(b) {
  const glass = ['glass', 0x427486], deck = ['smooth', 0xe7d2b1]
  for (const i of [-1, 0, 1]) b.at(i * 92, 0, 5 * i * i, 0, () => {
    const curve = t => 10 + (1 - t) ** 3.4 * (31 - i * 7)
    b.at(0, 0, 17, 0, () => banded(b, glass, 0, 63, 18, 190, 55, silver, 0.57))
    b.blocks([92 * i, 17 + 5 * i * i, 63, 18], [92 * i, -curve(0) + 5 * i * i, 63, 18])
    for (let k = 0; k < 55; k++) {
      const y = k * 190 / 55, z = -curve(k / 55)
      b.box(glass, 0, y, z, 63, 3.5, 18); b.box(silver, 0, y + 3, z, 64, 0.51, 19)
      for (const x of [-31, 31]) b.box(chalk, x, y, z, 2.4, 3.53, 20)
    }
    row(17, 3.9, x => b.bar(chalk, series(15, k => [x, k * 190 / 14, -curve(k / 14) - 9.5]), 0.45, 5))
    b.box(glass, 0, 63, -3, 47, 127, 24)
  })
  // Rounded hull and a long cantilever over the north tower.
  const outline = t => series(72, (i, u) => [14 + (151 + t) * Math.sign(Math.cos(TAU * u)) * Math.abs(Math.cos(TAU * u)) ** 0.52, 4 + (28 + t) * Math.sign(Math.sin(TAU * u)) * Math.abs(Math.sin(TAU * u)) ** 0.63])
  for (let i = 0; i < 6; i++) b.floor(deck, outline(i * 1.65), 189 + i * 2.1, 2.1)
  b.floor(['plain', 0x789354], outline(6), 201.6, 0.5); b.box(['glass', 0x4abcc9], -13, 202, -16, 150, 0.25, 13)
  row(28, 8, x => { b.post(timber, x, 202, 9, 0.41, 0.27, 3, 6); b.ball(['plain', 0x507e47], x, 205, 9, 2.6, 9) })
}
export const pacific = { 'osaka-castle': b => castle(b, false), 'himeji-castle': b => castle(b, true), 'toji-pagoda': pagoda, sungnyemun: b => gate(b, false), tiananmen: b => gate(b, true), 'marina-bay-sands': sands }
