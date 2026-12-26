// Contact envelopes in the survey frames of tools/landmarks/attractions.mjs.
// Positions are in metres, with the entrance on -Z. In particular, keep the
// pivot even on asymmetric sites. physics-shapes applies base and scale once.
const tau = 2 * Math.PI
const series = (n, make) => Array.from({ length: n }, (_, i) => make(i))
const polar = (a, r, y) => [r * Math.sin(a), y, -r * Math.cos(a)]

export function attractionShapes(id, h, { box, cylinder, ball, capsule, sides, corners, pitch, yaw, roll }) {
  // Successive storeys: [width, top Y, depth = width] or [radius, top Y].
  function blocks(levels, foot = 0, x = 0, z = 0) {
    return levels.map(([w, top, d = w], i) => box(w, i ? levels[i - 1][1] : foot, top, d, x, z))
  }
  function drums(levels, foot = 0, x = 0, z = 0) {
    return levels.map(([r, top], i) => cylinder(r, i ? levels[i - 1][1] : foot, top, x, z))
  }

  // Rotate +Y onto the axis between two joints (lower end first). At ground
  // level trim the length along that axis so the tilted cap rests on Y=0.
  function strut(r, [x, y, z], [X, Y, Z]) {
    const dx = X - x, dy = Y - y, dz = Z - z, length = Math.hypot(dx, dy, dz)
    const n = Math.sqrt(2 * length * (length + dy))
    const trim = y === 0 ? r * Math.hypot(dx, dz) / (length * dy) : 0
    const t = (1 + trim) / 2, mid = y + dy * t, half = length * (1 - trim) / 2
    return cylinder(r, mid - half, mid + half, x + dx * t, z + dz * t, [dz / n, 0, -dx / n, (length + dy) / n])
  }

  // A stair flight has one continuous sloping tread from the front to the landing.
  function stairs(w, front, back, rise, tread) {
    const run = back - front, angle = Math.atan2(rise - tread, run), half = tread / (2 * Math.cos(angle))
    return box(w, rise / 2 - half, rise / 2 + half, Math.hypot(run, rise - tread), 0,
      (front + back) / 2 + half * Math.sin(angle), pitch(-angle))
  }

  // Match the openings in pierced(): leave the full clear width up to each
  // arch head. Only the jambs between adjacent bays extend to street level.
  function gate(w, top, d, holes, z = 0) {
    const parts = []
    let left = -w / 2
    for (const [x, width, height] of holes) {
      const right = x - width / 2
      parts.push(box(right - left, 0, top, d, (left + right) / 2, z), box(width, height, top, d, x, z))
      left = x + width / 2
    }
    parts.push(box(w / 2 - left, 0, top, d, (left + w / 2) / 2, z))
    return parts
  }

  switch (id) {
    // Pacific towers and keeps.
    case 'tokyo-tower': return [box(47, 0, 18, 49), box(6, 18, 138, 6),
      ...corners(38, 38, (x, z) => box(17, 0, 4, 17, x, z)),
      ...corners(1, 1, (x, z) => strut(6.6, [38*x, 4, 38*z], [17*x, 60, 17*z])),
      ...corners(1, 1, (x, z) => strut(4.4, [17*x, 60, 17*z], [7.6*x, 144, 7.6*z])),
      box(33, 138, 156, 33), box(14, 156, 244, 14), cylinder(7, 244, 253), cylinder(2.4, 253, h)]
    case 'tokyo-skytree': return [
      ...drums([[24, 14], [10, 315], [23, 335], [34, 353.7], [13, 436], [20, 451], [14, 461], [9, 497], [5, 565], [2.4, h]]),
      ...series(3, i => {
        const a = i * tau / 3, [x,, z] = polar(a, 39, 0)
        return [cylinder(5, 0, 6, x, z), strut(1.6, [x, 5, z], polar(a, 16, 337.5))]
      }).flat()]
    case 'taipei-101': return [
      ...blocks([[79, 16], [69, 51], [60, 90], [57, 390], [43, 417], [30, 442]]),
      box(31, 8, 9, 97), box(97, 8, 9, 31), ...series(8, i => box(62, 121 + 37.5*i, 127.5 + 37.5*i, 62)),
      ...drums([[9, 462], [3, h]], 442)]
    case 'petronas-twin-towers': return [box(60, 167, 179, 10), ...sides.flatMap(s => [
      ...drums([[35, 188], [31, 270], [27, 324], [23, 356], [18, 374], [10, 405], [2, h]], 0, s*47),
      cylinder(13, 0, 190, s*69, 19),
    ])]
    case 'oriental-pearl-tower': return [cylinder(36, 0, 14), ...series(3, i => {
      const a = i * tau / 3, [x,, z] = polar(a, 62, 0), [X,, Z] = polar(a, 11, 0)
      return [cylinder(9, 0, 10, x, z), strut(4.5, [x, 3, z], polar(a, 9, 97)), cylinder(4.6, 14, 267, X, Z)]
    }).flat(), ball(25, 93), cylinder(10.5, 118, 245), ball(22.5, 267), cylinder(6, 289, 364),
      ball(8, 350), cylinder(2.8, 364, 412), cylinder(1.3, 412, h)]
    case 'canton-tower': return [
      ...drums([[35, 15], [30, 56], [24, 109], [10, 138], [15.5, 178], [10, 335], [13, 387], [19, 432], [24, 455], [6.3, 520], [2.7, h]]),
      ...series(6, i => {
        const a = i * tau / 6, b = a + 2.43
        return strut(1.05, [39*Math.cos(a), 0, 30*Math.sin(a)], [27*Math.cos(b), 454, 21*Math.sin(b)])
      })]
    case 'osaka-castle': case 'himeji-castle': {
      const white = id === 'himeji-castle'
      const [w, d, rise, base] = white ? [28, 23, 5.55, 14] : [38, 31, 6.8, 15]
      const parts = white ? [box(36, 0, base, 31)] : [box(w + 9, 0, base * .63, d + 9), box(w + 3, base * .63, base, d + 3)]
      for (let i = 0; i < 5; i++) {
        const t = 1 - .54 * i / 4, y = base + rise * i
        parts.push(box(w*t, y, y + rise, d*t), box(w*t + 5, y + rise - .8, y + rise + .75, d*t + 5))
      }
      parts.push(box(w * .34, base + 5 * rise, h, d * .24))
      if (white) {
        // The small keeps have their own scaled stone podiums.
        for (const [x, z, k] of [[-21, 15, .6], [3, 22, .52], [-23, -10, .54]]) {
          parts.push(box(33*k, 0, 13*k, 30*k, x, z), box(21*k, 13*k, 35*k, 18*k, x, z))
        }
      }
      return parts
    }
    case 'toji-pagoda': return [box(16, 0, 1, 16), ...series(5, i => {
      const w = 11 - i * .85, y = 1 + i * 7.1
      return [box(w, y, y + 7.1, w), box(w + 9, y + 4.93, y + 6.1, w + 9)]
    }).flat(), box(4.2, 36.5, 39, 4.2), cylinder(1.32, 39, 49.55), cylinder(.36, 49.55, h)]
    case 'sungnyemun': return [...gate(32, 6.6, 14, [[0, 5.8, 5.55]]),
      ...sides.flatMap(s => [box(10, 0, 2.4, 8, 21*s), box(7, 2.4, 4.4, 8, 19.5*s), box(3.5, 4.4, 6, 8, 17.75*s)]),
      ...blocks([[22, 9.82, 9.5], [30, 11, 17.5], [19, 13.52, 7.5], [27, 15.1, 15.5], [20, h, 5]], 6.6)]
    case 'tiananmen': return [...gate(66, 13.5, 31, [[-21, 5, 7.5], [-11, 5, 7.5], [0, 7, 9], [11, 5, 7.5], [21, 5, 7.5]]),
      ...blocks([[57, 19.22, 22], [65, 21, 30], [54, 25.42, 20], [62, 27, 28], [53, 31, 14], [43, h, 5]], 13.5)]
    case 'marina-bay-sands': {
      // Separate front and rear wings leave three open atria below the infill.
      const parts = [box(264, 189, 202.1, 69, 14, 4), ...sides.map(s => cylinder(26, 189, 202.1, 14 + s*132, 4))]
      for (const i of [-1, 0, 1]) {
        const x = i * 92, z = 5 * i * i, front = y => z - 10 - (1 - y / 190) ** 3.4 * (31 - i * 7)
        parts.push(box(63, 0, 190, 18, x, z + 17), box(47, 63, 190, 24, x, z - 3), box(63, 0, 8, 18, x, front(0)))
        for (const [a, b] of [[6, 67], [67, 190]]) {
          const dz = front(b) - front(a), mid = (a + b) / 2, length = Math.hypot(dz, b - a)
          parts.push(box(63, mid - length / 2, mid + length / 2, 18, x, (front(a) + front(b)) / 2, pitch(Math.atan2(dz, b - a))))
        }
      }
      return parts
    }

    // South and West Asia. Retain the setbacks behind the front steps,
    // the open porches, and the paths through the toranas and courtyards.
    case 'mysore-palace': return [box(84, 0, 1.5, 77), box(78, 1.5, 17.5, 65),
      ...corners(35, 31, (x, z) => box(10.7, 1.5, 20.5, 11, x, z)),
      ...corners(35, 31, (x, z) => capsule(5.2, 17, 33.2, x, z)),
      box(65, 6.8, 18.5, 3.8, 0, -36), ...sides.map(s => cylinder(.55, 1.5, 6.8, s * 65 / 34, -36)),
      box(17, 17.5, 27.5, 16, 0, -19), cylinder(6.2, 27.5, 38, 0, -19), ball(5.4, 37, 0, -19), cylinder(.54, 42.4, h, 0, -19)]
    case 'vidhana-soudha': return [box(204, 0, 21, 95, 0, 2),
      ...corners(87, 38, (x, z) => box(32, 0, 25.8, 27, x, z)),
      ...corners(87, 38, (x, z) => cylinder(10.4, 25.8, 40, x, z)),
      stairs(56, -68, -48.65, 8.55, .19), box(62, 0, 8.55, 10, 0, -48),
      ...sides.map(s => cylinder(1.1, 8.55, 22, 2.42*s, -51)), box(61, 22, 26.5, 17, 0, -45),
      box(47, 21, 29, 35, 0, -25), cylinder(16, 29, 38, 0, -26), ball(13.5, 35.5, 0, -26), cylinder(1.5, 49, h, 0, -26)]
    case 'humayuns-tomb': return [...blocks([[94, 1.6], [87, 8.2], [92, 8.8], [50, 28.1, 32]]),
      ...sides.map(s => box(41, 8.8, 28.1, 9, 0, 20.5*s)),
      ...sides.flatMap(s => [box(17, 25.8, 30.8, 4, 0, s*26), box(4, 25.8, 30.8, 17, s*26)]),
      ...corners(14.3, 14.3, (x, z) => cylinder(4.2, 28.1, 37.5, x, z)),
      cylinder(12, 28.1, 34), ball(13.45, 37.7), cylinder(.55, 51.1, h)]
    case 'sanchi-stupa': return [...drums([[19.2, 4.85], [16.4, 9.8], [13.5, 13], [8, 15.6]]),
      box(6.6, 15.6, 17.1, 6.6), cylinder(1, 17.1, h),
      ...corners(2.15, 25, (x, z) => box(.97, 0, 9.6, 1, x, z)),
      ...corners(25, 2.15, (x, z) => box(1, 0, 9.6, .97, x, z)),
      ...sides.flatMap(s => [box(10, 6.25, 10.2, .84, 0, 25*s), box(.84, 6.25, 10.2, 10, 25*s)])]
    case 'boudhanath-stupa': return [cylinder(39, 0, 3.8), ...[30, 25, 20].flatMap((r, i) => {
      const y = 3.8 + i * 1.6
      return [box(1.72*r, y, y + 1.6, 1.72*r), box(1.13*r, y, y + 1.6, 2.23*r), box(2.23*r, y, y + 1.6, 1.13*r)]
    }), ...drums([[17.4, 14], [14, 17.5], [10, 19.6]], 8.6),
      ...blocks([[10.3, 25.7], [8, 30.7], [5.4, 34.7], [3, 38.7]], 19.6), cylinder(.52, 38.7, h)]
    case 'national-martyrs-memorial': return [box(78, 0, .95, 40), stairs(18, -23, -16.12, 1.28, .16),
      ...series(7, i => {
        // Paired thin walls along each fold, meeting near the ridge line.
        const w = 7 + 4.9*i, z = 10 - 3.4*i, top = 45.7 - 5.36*i
        return sides.map(s => box(Math.hypot(w - 1.1, 14.3) * .8, .95, top * .64, 1,
          s * (w + 1.1) * .4, z - .28, yaw(s * Math.atan2(14.3, w - 1.1))))
      }).flat(), box(6.4, 15, 16.38, 6.5, 0, -3.2), box(4.2, 15, h, 5, 0, 9)]
    case 'burj-al-arab': {
      const parts = [cylinder(72, 0, 1.5), cylinder(63, 1.5, 2.7), box(16, 2.7, 239, 13, 0, 45),
        cylinder(3.2, 239, h, 0, 44), box(49, 201, 213.5, 27, 0, 60),
        strut(3.5, [0, 203, 40], [0, 220, -60]), cylinder(14, 219, 223.45, 0, -59)]
      for (const [low, high] of [[2.7, 142], [142, 197], [197, 239]]) {
        const t = ((low + high) / 2 - 2.7) / 236
        const bow = -39 - 20 * Math.sin(Math.PI * t) + 52 * t**3, span = 55 - 26 * t**2
        parts.push(box(span * 1.72, low, high, 16, 0, bow))
        for (const s of sides) parts.push(box(13, low, high, Math.hypot(span - 7, 48 - bow),
          s * (span + 7) / 2, (bow + 48) / 2, yaw(-s * Math.atan2(span - 7, 48 - bow))))
      }
      return parts
    }
    case 'kuwait-towers': return [ball(16.4, 82, 22, -7), ball(8.6, 123, 22, -7), ball(15.5, 72, -31, 5),
      ...[[22, -7, h, 8.5], [-31, 5, 147, 7], [-8, 24, 113, 3.8]].flatMap(([x, z, top, r]) =>
        drums([[r, 17], [.78*r, top * .37], [.49*r, top * .64], [.26*r, top - 15], [.53, top]], 0, x, z))]
    case 'sheikh-zayed-mosque': case 'blue-mosque': {
      const blue = id === 'blue-mosque'
      const [x, z, d, far, jamb, opening, roof, depth] = blue ? [33, 34, 64, -67, 7, 5, 7, 5] : [95.5, 86, 94, -128, 17, 9, 12, 10]
      const front = z - d / 2, top = blue ? 12 : 23
      const parts = [box(x * 2, 0, blue ? 15 : 21, d, 0, z),
        ...gate(2 * jamb, top, 12, [[0, opening, blue ? 8 : 15]], far), cylinder(opening, top, blue ? 17 : 40, 0, far),
        ...sides.flatMap(s => [box(depth + 1, roof * .8, roof * 1.3, front - far, x*s, (front + far) / 2),
          box(x - jamb, roof * .8, roof * 1.3, depth + 1, (x + jamb) * s / 2, far),
          cylinder(h * .038, 0, blue ? 56 : h, s*x, far), cylinder(h * .038, 0, h, s*x, z + d / 2)])]
      if (blue) parts.push(...sides.map(s => cylinder(2.45, 0, h, s*x, front)), ...drums([[24, 26], [17, 31], [12, 43]], 15, 0, z))
      else parts.push(box(147, 21, 31, 51, 0, z), ...sides.map(s => cylinder(14, 31, 59, s*52, z)),
        cylinder(17, 31, 60, 0, z), ball(16.6, 63.4, 0, z))
      return parts
    }
    case 'azadi-tower': return [
      // Intersecting passages: the narrower transverse arch closes first.
      ...corners(15.5, 11.5, (x, z) => box(12.6, 0, 9, 11.4, x, z)),
      ...corners(26.9, 8.9, (x, z) => box(10.2, 0, 4, 6.2, x, z)),
      ...corners(11.9, 8.4, (x, z) => box(11.8, 9, 19.6, 11.6, x, z)),
      ...sides.map(s => box(9, 19.6, 27.25, 20, s * 7.8)), box(20, 27.25, h, 14), box(9, 27.25, h, 21)]
    case 'ulugh-beg-madrasa': return [...sides.flatMap(s => [box(12, 0, 13.5, 57, 22*s),
      ...gate(56, 13.5, 12, [[0, 5, 9]], 34.5*s), ...gate(25, h, 7, [[0, 15, 25]], 40*s)]),
      ...corners(26, 39, (x, z) => cylinder(2.25, 0, 30.86, x, z))]

    // Europe. A closed door in a nave stops movement, but a portico or
    // freestanding arcade has clearance right up to its entablature.
    case 'notre-dame': return [...blocks([[40, 17, 100], [19, 35, 100], [13, 41, 100], [5, 46, 99]], 0, 0, -10),
      ...drums([[21, 17], [10, 35], [6, 43]], 0, 0, 41), box(49, 0, 35, 13, 0, 8), box(49, 35, 46, 8, 0, 8),
      box(43, 0, 45, 16, 0, -56), ...sides.map(s => box(14, 45, 68.55, 15, 14*s, -56)),
      ...drums([[3.7, 55], [2.7, 73], [1.1, 90], [.32, h]], 43, 0, 8)]
    case 'louvre-pyramid': {
      const rise = 21.64 - .3, r = 17.71, slope = Math.atan2(rise, r), span = Math.hypot(r, rise)
      const parts = [box(35.7, 0, .3, 35.7), box(6, 0, 2.6, 1, 0, -17.4)]
      // Three bands along each pitched face give sliding contact on the glass.
      for (let i = 0; i < 3; i++) {
        const t = (i + .5) / 3, w = 2*r*(1 - t), y = .3 + rise*t - .12*Math.cos(slope), z = r*(1 - t) - .12*Math.sin(slope)
        for (const s of sides) parts.push(box(w, y - .12, y + .12, span / 3, 0, s*z, pitch(s*slope)),
          box(span / 3, y - .12, y + .12, w, s*z, 0, roll(-s*slope)))
      }
      return parts
    }
    case 'atomium': return [cylinder(10, 0, 5), cylinder(1.65, 10.5, 93.5), ...[10.5, 52, 93.5].map(y => ball(9, y)),
      ...series(3, i => {
        // Opposite outer spheres share a straight tube through the centre.
        const a = i * tau / 3, low = polar(a, 39.1, 38.17), high = polar(a + Math.PI, 39.1, 65.83)
        return [ball(9, low[1], low[0], low[2]), ball(9, high[1], high[0], high[2]),
          strut(1.65, low, high), strut(3.1, polar(a, 49, 0), low)]
      }).flat()]
    case 'st-pauls-cathedral': return [box(40, 0, 31, 148), box(75, 0, 32, 35, 0, 9), box(26, 31, 36, 139),
      box(72, 32, 37, 19, 0, 9), ...drums([[21, 57], [18, 71]], 31, 0, 9),
      ball(18, 71, 0, 9), cylinder(4.3, 88, 102, 0, 9), cylinder(.68, 102, h, 0, 9),
      ...sides.flatMap(s => [box(12, 0, 43, 13, s*21, -69), cylinder(4.5, 43, 61, s*21, -69)]),
      stairs(36, -82, -72.48, 2.87, .205), ...sides.map(s => cylinder(.97, 1.2, 15.1, 1.34*s, -77)),
      box(34, 15.1, 16.9, 10, 0, -74), box(34, 29.1, 35, 10, 0, -74)]
    case 'the-shard': return series(12, i => cylinder(31 - 29 * (i + .5) / 12, h * i / 12, h * (i + 1) / 12))
    case 'london-eye': {
      const half = Math.PI / 12, radius = 59 * Math.cos(half), width = 126 * Math.sin(half)
      // Twelve chords around an open wheel; a spoke ties it back to the axle.
      return [box(61, 0, 2.4, 39, 0, 14), box(41, 2.4, 3.96, 9),
        ...sides.map(s => strut(1.55, [s*27, 1, 26], [0, 72, 8])),
        cylinder(2.5, 63.5, 80.5, 0, 3.5, pitch(Math.PI / 2)), cylinder(.095, 13, 72, 0, 2),
        ...series(12, i => {
          const a = (2*i + 1) * half, y = 72 + radius * Math.sin(a)
          return box(width, y - 4, y + 4, 4.7, radius * Math.cos(a), 0, roll(a + Math.PI / 2))
        })]
    }
    case 'puerta-de-alcala': return [...gate(43.8, 13.7, 5.8, [[-17, 3.8, 7.3], [-9, 5.1, 10.6], [0, 5.4, 11], [9, 5.1, 10.6], [17, 3.8, 7.3]]),
      ...blocks([[45, 15.54, 6], [14, 18.84, 5], [7, h, 6]], 13.7), ...[-20, -15, 15, 20].map(x => cylinder(1, 15.54, 18.64, x))]
    case 'belem-tower': return [box(30, 0, 8.05, 18, 0, 2), box(22, 0, 8.05, 9, 0, -11.5),
      box(10, 0, 8.05, 5, 0, -18.5), box(21, 0, 8.05, 6, 0, 14),
      ...[[-15, -7], [-10, -16], [0, -21], [10, -16], [15, -7], [15, 11], [9, 17], [-9, 17], [-15, 11]]
        .map(([x, z]) => cylinder(1.25, 4.8, 12.3, x, z)),
      box(13, 8, 29.3, 13, 0, 10), ...corners(6.5, 6.5, (x, z) => cylinder(.85, 17, h, x, 10 + z))]
    case 'sagrada-familia': return [box(91, 0, 36, 43), box(55, 0, 32, 78), box(86, 36, 54, 21),
      ...sides.flatMap(s => [-20, -7, 7, 20].map(x => cylinder(5.2, 32, Math.abs(x) > 10 ? 99 : 111, x, 32*s))),
      ...corners(39, 10, (x, z) => box(8.7, 36, 104, 17, x, z)),
      cylinder(10.5, 54, 117), cylinder(5.4, 117, h), cylinder(7, 54, 138, 25)]
    case 'st-marks-campanile': return [box(12.6, 0, 6.25, 4.4, 0, -7.3),
      ...blocks([[12.6, 1.7], [11.1, 55.5], [12.7, 58.5], [8, 65.5], [13, 67.16], [10.9, 73.8], [11.9, 74.55],
        [9.6, 81], [6.2, 87], [3, 94.8]]), cylinder(.38, 94.8, h)]
    case 'pantheon': return [cylinder(27.7, 0, 30.5), ...drums([[25, 34], [20, 37], [15, 40], [9, 43.1], [4.5, h]], 30.5),
      box(34, 0, 24, 11, 0, -25), box(34, 0, .35, 20, 0, -40),
      ...series(8, i => cylinder(.96, .35, 14.45, (i - 3.5) * 4.28, -47)), box(34, 14.45, 17, 21.6, 0, -38), box(20, 17, 23.4, 21.6, 0, -38)]
    case 'florence-cathedral': return [...blocks([[41, 27, 114], [25, 38, 114], [14, 44, 114]], 0, 0, -19),
      ...[[27, 32], [-27, 32], [0, 59]].flatMap(([x, z]) => [cylinder(15, 0, 31, x, z), ball(14.5, 29.5, x, z)]),
      ...drums([[28, 55], [26, 70], [20, 82], [12, 94], [5, 104], [2.4, 112], [.5, h]], 0, 0, 32),
      box(14.5, 0, 83, 14.5, 30, -62), box(16.6, 83, 84.7, 16.6, 30, -62)]
    case 'berlin-tv-tower': return [
      ...drums([[20, 11], [7.9, 78], [6.5, 143], [5.1, 197]]), ball(16, 207), ...drums([[5.7, 243], [2.3, 307], [1, h]], 221),
      ...series(8, i => strut(.65, polar(i * tau / 8, 29, 0), polar(i * tau / 8, 26, 14))), cylinder(33, 10.6, 12.3)]
    case 'victory-column': return [...blocks([[27, 1.5], [22, 3], [20, 8], [21, 8.73]]),
      ...drums([[9, 10.13], [5.5, 17], [9, 19.1], [3.8, 21], [3.1, 38], [2.8, 55], [3.6, 57.27], [2.4, 58.4]], 8.73),
      capsule(1.15, 58.4, 65.67), ...sides.map(s => strut(.6, [0, 63.4, .35], [s*4.4, 66, 1.6])),
      ...sides.map(s => strut(.27, [0, 63.8, 0], [s*2.4, 65.6, -1.2])), cylinder(.12, 60, 67, 2.4, -1.2)]
    case 'st-stephens-cathedral': return [...blocks([[39, 32, 104], [34, 42, 102], [21, 52, 97], [8, 62, 92]]),
      ...sides.flatMap(s => [box(12, 32, 42, 12, 12*s, -46), cylinder(4.2, 42, 65, 12*s, -46), box(18, 0, 48, 18, 24*s, 10)]),
      cylinder(8, 48, 56, -24, 10), ball(7.5, 56.5, -24, 10), ...drums([[8.8, 70], [7.1, 90], [4.5, 112], [1.8, 132], [.38, h]], 48, 24, 10)]
    case 'hungarian-parliament': return [...blocks([[258, 4, 94], [250, 28, 86], [245, 39, 72]]),
      ...sides.map(s => box(22, 4, 50, 19, 0, 48*s)), ...corners(70, 39, (x, z) => box(31, 4, 57, 19, x, z)),
      ...corners(116, 39, (x, z) => box(22, 4, 38, 19, x, z)), ...drums([[24, 50], [21, 62]], 39),
      ball(20.3, 63.7), cylinder(3, 83, 88), cylinder(1.6, 88, h)]
    case 'stockholm-city-hall': return [box(125, 0, 26, 65, 0, 5), box(113, 26, 36, 43, 0, 5),
      box(98, 7.15, 28, 9, -9, -31), ...series(10, i => box(1.55, 0, 7.15, 2, -9 + (i - 4.5) * 6.4, -34)),
      box(22, 0, 79, 22, 49, -26), ...drums([[9, 83], [6.5, 95], [5, 98], [.7, h]], 79, 49, -26)]
    case 'round-tower': return drums([[7.92, 1.21], [7.61, 31.9], [8.5, 32.54], [3.56, 34.4], [3.2, 35.8], [1.9, h]])

    // The Americas. The setback tables give the actual tier boundaries;
    // spires and antennae have their own much narrower contact surfaces.
    case 'empire-state-building': return [...blocks([[124, 1, 59], [121, 20, 56], [104, 44, 54], [85, 68, 51], [63, 88, 48],
      [54, 245, 40], [49, 284, 35], [41, 304, 31], [34, 319, 26], [25, 329, 22], [19, 339, 17]]),
      ...drums([[6, 369], [5.3, 379], [3.4, 385], [2, 414], [.87, h]], 339)]
    case 'chrysler-building': return [...blocks([[56, 55, 60], [50, 88, 53], [41, 175, 43], [38, 197], [31, 229],
      ...series(6, i => [2 * (15.6 - (i + 1) * 1.93), 229 + (i + 1) * 8.15])]),
      ...drums([[2.5, 291], [1.45, 305], [.67, h]], 277.9)]
    case 'cn-tower': return [...drums([[15, 85], [12.6, 173], [10, 260], [8, 325], [15, 338], [22, 357], [16, 365],
      [7, 443], [8.6, 448], [6.1, 455], [2.8, 505], [1.13, h]]), ...series(3, i => {
        const a = i * tau / 3, at = r => polar(a, r, 0)
        return [box(14, 0, 94, 19, at(20)[0], at(20)[2], yaw(-a)), box(10, 94, 214, 13, at(13)[0], at(13)[2], yaw(-a))]
      }).flat()]
    case 'space-needle': return [cylinder(4.7, 0, 150), cylinder(13, 28, 33), cylinder(16, 33, 34.4),
      ...series(3, i => {
        const a = i * tau / 3
        const point = (s, t) => {
          const r = 4.8 + 42*(t - .59)**2, side = s * (r*.35 + .4)
          return [side*Math.cos(a) + r*Math.sin(a), t*155, side*Math.sin(a) - r*Math.cos(a)]
        }
        return [...sides.map(s => strut(1.28, point(s, 0), point(s, .28))), strut(2.8, point(0, .28), point(0, .64))]
      }).flat(), ...drums([[18, 157], [24, 159], [19, 163], [15, 167], [8, 172], [.55, h]], 150)]
    case 'washington-monument': case 'buenos-aires-obelisk': {
      // The Washington footprint includes fifty small flagpoles 38.5 m away.
      // Leave the plaza open around the actual 16.8 m square shaft.
      const [w, tip, shaft] = id === 'washington-monument' ? [16.8, 10.48, 152.4] : [6.8, 3.45, 60.9]
      return blocks([...series(9, i => [w - (w - tip)*i/9, shaft*(i + 1)/9]),
        ...series(5, i => [tip*(1 - (i + .5)/5), shaft + (h - shaft)*(i + 1)/5])])
    }
    case 'lincoln-memorial': return [box(61, 0, 3.56, 40), box(56, 3.56, 5, 35), stairs(26, -43, -16.61, 4.988, .172),
      box(43, 5, 18.4, 22, 0, 2), ...series(12, i => cylinder(1.15, 5, 18.4, (i - 5.5) * 50 / 11, -14.39)),
      box(54, 18.4, 23.13, 32), box(45, 23.13, h, 24)]
    case 'monument-to-the-revolution': return [
      ...corners(14.5, 14.5, (x, z) => box(10.5, 0, 4.5, 10.5, x, z)),
      ...corners(14.5, 14.5, (x, z) => box(9.5, 4.5, 39.5, 9.5, x, z)),
      ...sides.flatMap(s => [box(19.5, 27, 35, 7.5, 0, 14.5*s), box(7.5, 27, 35, 19.5, 14.5*s)]),
      cylinder(2, 0, 34), cylinder(18, 34, 37), cylinder(15, 37, 48), ball(14, 48), cylinder(3.8, 61, h)]
    case 'brasilia-cathedral': return [...drums([[35, .51], [31.5, 3], [27.2, 6], [23, 9], [19, 12], [15, 16], [12, 20],
      [10.5, 30.36], [.26, h]]), box(8, 38.5, 38.93, .43),
      ...series(8, i => strut(.67, polar(i * tau / 8, 10, 29), polar(i * tau / 8, 13.6, 36)))]
    case 'gran-torre-santiago': return blocks(series(12, i => {
      const t = (i + .5) / 12
      return [2 * (27 - 4*t - 6*t**5), (i + 1)*25]
    }))
    case 'huaca-pucllana': return [
      ...series(7, i => box(103 - 9*i, i*3.1, (i + 1)*3.1, 211 - 24*i, 0, 14 + 6*i)),
      box(80,0,.68,40,0,-108.8), ...series(6, i => box(1.5, 0, 2.45, 36, (i - 2.5)*13, -110)), box(36, 21.7, h, 44, 0, 49)]
    case 'tikal-temple-i': return [...series(9, i => box(42 - 3*i, i*3.65, (i + 1)*3.65, 38 - i*2.85, 0, 2)),
      stairs(9.4, -28, -4, 32.85, 32.85 / 86), ...sides.map(s => strut(.52, [5.04*s, .6, -28], [5.04*s, 33.35, -4])),
      box(14, 32.85, 38.45, 10.6, 0, 2), box(15, 38.45, 39.25, 11.3, 0, 2),
      ...blocks(series(4, i => [14 - 1.8*i, 39.25 + 1.95*(i + 1), 6 - .67*i]), 39.25, 0, 3.7)]

    case 'cairo-tower': return [...blocks([[34, 2], [24, 13], [30, 15.6]]),
      ...drums([[9, 133], [10.2, 140], [8.56, 153.5], [6.4, 157.5], [4.8, 162.57], [1, 175], [.43, h]], 15.6)]
    case 'hassan-ii-mosque': return [box(193, 0, 1.6, 91), ...blocks([[184, 33.6, 90], [158, 42.6, 72], [149, 51.6, 63], [129, 58.56, 39]], 1.6, 0, 5),
      ...blocks([[26, 148], [27.1, 166.9], [14, 190.9]], 0, 68, -47), ball(7.5, 190.9, 68, -47), cylinder(1, 198, h, 68, -47),
      box(144, 11.44, 14, 11, -19, -45.4), ...[-9, -6, -3, 0, 3, 6, 9].map(i => box(2, 0, 11.44, 1.7, -19 + i * 143 / 18, -50))]
    case 'kenyatta-convention-centre': return [box(103, 0, 1.2, 55), box(98, 1.2, 13.2, 53),
      ...drums([[18.8, 92], [12, 94.2], [16, 97], [21.3, 99.4], [12, 100.7], [.3, h]], 13.2, -21),
      ...drums([[20, 17], [24, 21], [23, 27], [16.5, 33], [10, 39], [4, 44.56]], 13.2, 26)]
    case 'auckland-sky-tower': return drums([[14, 9], [6, 161], [9, 175], [10.6, 184], [12.5, 190], [15.3, 197],
      [17.2, 198.4], [12.5, 203], [7.2, 218], [8.5, 222.72], [4.6, 234], [1.8, 283], [.85, h]])
  }
}
