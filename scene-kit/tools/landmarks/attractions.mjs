import { TAU, round, pointed, ogee, finial, halfDome } from './build.mjs'
import { chalk, silver, iron, brass, sky, ink, shade, ivory, sides, series, row, polar, disk, walls, plinth, light, arcade, gallery, antenna, banded } from './architecture.mjs'
import { skyline, pacific } from './pacific.mjs'
import { south, west } from './silk-road.mjs'
import { channel, mediterranean, central } from './european-sites.mjs'
import { north, latin } from './americas.mjs'

const stone = ['concrete', 0xddd8cc]

function cairo(b) {
  const granite = ['granite', 0xcbb198], lattice = ['concrete', 0xe7d5b9]
  b.blocks([0, 0, 34, 34]); plinth(b, granite, 0, 34, 34, 2, 5)
  b.box(ink, 0, 2, 0, 24, 11, 24); walls(b, 27, 27, () => row(5, 6.4, x => b.box(granite, x, 2, 0, 1.65, 11, 2)))
  b.box(granite, 0, 13, 0, 30, 2.6, 30); disk(b, ['smooth', 0x594d42], 15, 8.15, 124, 36)
  // The concrete mesh flares like a lotus at the head of the shaft.
  b.ring(14, () => {
    for (const sign of sides) b.bar(lattice, series(65, i => polar(sign * i * TAU / 56, 9.02 + 1.83 * Math.max(0, (i - 58) / 6) ** 2, 15 + i * 1.95)), 0.39, 6)
  })
  b.post(stone, 0, 133, 0, 8.56, 8.37, 10.1, 36); gallery(b, 143, 8.41, 10, 8.41, lattice, ink, 24, 0.46)
  for (const y of [146,149,153]) disk(b, stone, y, 8.63, 0.57)
  b.post(granite, 0, 153.5, 0, 8.23, 4.27, 4); gallery(b, 157.5, 4.56, 4.4, 4.56, stone, ink, 16)
  disk(b, stone, 161.9, 5, 0.67); antenna(b, 162.57, 24.43, 1.31, 4, granite, silver)
}
function hassan(b) {
  const s = ['marble', 0xf3e7d4], carving = ['carved', 0xe1ceb4], jade = ['glazed', 0x287a72], roof = ['tiles', 0x416f55]
  b.blocks([0, 5, 193, 91], [68, -47, 26, 26]); plinth(b, ivory, 0, 193, 91, 1.6)
  b.at(0, 1.6, 5, 0, () => {
    b.box(s, 0, 0, 0, 184, 32, 90); b.box(s, 0, 32, 0, 158, 9, 72)
    walls(b, 184, 90, l => row(Math.round(l / 15), 14.6, x => {
      light(b, x, 0.71, 11, 28, carving, ogee, ivory, 0, 0.92)
      b.at(x, 0, -0.13, 0, () => light(b, 0, 0.75, 5.6, 17, s, pointed, jade, 1))
    }))
    walls(b, 158, 72, l => row(Math.floor(l / 9), 9, x => light(b, x, 33, 5.4, 6, carving, pointed, jade)))
    b.taper(roof, 0, 41, 0, 164, 77, 135, 49, 9); b.taper(roof, 0, 50, 0, 137, 51, 120, 26, 6)
    b.box(jade, 0, 55.8, 0, 121, 1.16, 27)
  })
  b.at(68, 0, -47, 0, () => {
    b.box(s, 0, 0, 0, 26, 148, 26); b.box(jade, 0, 148, 0, 27.1, 17, 27.1)
    b.box(ivory, 0, 165, 0, 28, 1.9, 28); b.box(s, 0, 166.9, 0, 14, 24, 14)
    walls(b, 26, 26, () => {
      light(b, 0, 16, 19, 126, carving, ogee, s, 0, 1.22)
      for (let k = 0; k < 15; k++) for (const j of sides) {
        const y = 30 + k * 5.23
        row(5, 3.55, x => b.beam(carving, [x - j * 1.74, y, -0.4], [x + j * 1.74, y + 5.24, -0.4], 0.45))
      }
      b.at(0, 0, -0.08, 0, () => {
        light(b, 0, 108, 11.6, 22.5, ivory, pointed, jade, 3); b.at(0, 0, 0.08, 0, () => light(b, 0, 1, 8, 12, carving, ogee, shade))
        row(7, 3.7, x => b.taper(s, x, 166.8, 0, 2, 1, 0.74, 0.68, 3.1))
      })
      b.at(0, 0, -0.55, 0, () => row(3, 8, x => light(b, x, 150, 6, 12, ivory, pointed, jade, 0, 0.45)))
    })
    walls(b, 14, 14, () => b.pair(2.8, () => light(b, 0, 169, 4, 17, carving, ogee, jade)))
    b.turned(s, 0, 190.9, 0, halfDome(7.5, 8), 32, { lobes: 16, depth: 0.05 }); finial(b, brass, 0, 198, 0, 12)
  })
  b.at(-19, 0, -50, 0, () => {
    arcade(b, s, 143, 13, 18, 0, 1.7, round); b.box(s, 0, 13, 4.6, 144, 1, 11)
    row(19, 143 / 18, x => b.blocks([x - 19, -50, 2, 1.7]))
  })
}
function kicc(b) {
  const clay = ['brick', 0xb6654d], dark = ['smooth', 0x674035]
  b.blocks([0, 0, 103, 55]); plinth(b, stone, 0, 103, 55, 1.2)
  banded(b, ink, 1.2, 98, 53, 12, 3, clay, 1.21)
  b.at(-21, 0, 0, 0, () => {
    gallery(b, 13, 17.5, 79, 17.5, dark, sky, 32, 0.55)
    for (let i = 0; i < 24; i++) {
      const y = 13.4 + i * 3.28
      disk(b, dark, y, 18.93, 0.27); disk(b, clay, y + 0.27, 18.81, 1.38)
    }
    disk(b, iron, 92, 12, 2.3); b.post(dark, 0, 94.2, 0, 12, 21, 4.38, 40)
    b.ring(24, () => b.beam(clay, [0, 94, -12], [0, 98.6, -21], 0.46))
    disk(b, stone, 98.54, 21.3, 0.86); disk(b, dark, 99.4, 12, 1.3); antenna(b, 100.7, 4.3, 0.39, 3, silver, iron)
  })
  b.at(26, 0, 0, 0, () => {
    b.post(dark, 0, 13, 0, 18, 26, 8, 24); b.post(['concrete', 0xa28469], 0, 21, 0, 26, 1.4, 23, 24)
    b.ring(24, () => b.beam(clay, [0, 21, -26], [0, 44, -1.4], 0.47)); disk(b, iron, 44, 1.5, 0.56)
  })
}
function auckland(b) {
  b.blocks([0, 0, 14]); gallery(b, 0, 14, 9, 12, silver); disk(b, stone, 0, 6, 173)
  b.ring(4, () => {
    for (let i = 0; i < 22; i++) b.box(ink, 0, 12 + i * 6.45, -6, 1.57, 4.8, 0.12)
  })
  b.ring(8, () => b.beam(stone, [0, 141, -5.3], [0, 173, -9.5], 1.7))
  b.post(silver, 0, 161, 0, 8, 10.4, 14, 40); gallery(b, 175, 10.4, 9, 11, iron, ink, 32)
  b.post(silver, 0, 184, 0, 11, 14, 6, 40); gallery(b, 190, 14, 7, 16, iron, sky, 40)
  disk(b, chalk, 197, 17.2, 1.4); b.post(silver, 0, 198.4, 0, 17, 8, 4.6, 40)
  b.ring(24, () => b.beam(chalk, [0, 197, -18.4], [0, 204, -8], 0.34))
  b.post(silver, 0, 203, 0, 8.6, 6, 15); gallery(b, 218, 7, 4, 9, silver, ink, 24, 0.51)
  disk(b, chalk, 222, 9.42, 0.72); b.post(silver, 0, 222.72, 0, 5.9, 3.2, 11.28)
  antenna(b, 234, 94, 2.13, 9, iron, silver); for (const y of [234, 260, 283]) disk(b, iron, y, y === 234 ? 5 : 2.59, 0.85)
}

// Registration order is also the order of the ten reference sheets and attractions.json.
export default {
  ...skyline, ...pacific, ...south, ...west, ...channel, ...mediterranean, ...central, ...north, ...latin,
  'cairo-tower': cairo, 'hassan-ii-mosque': hassan, 'kenyatta-convention-centre': kicc, 'auckland-sky-tower': auckland,
}
