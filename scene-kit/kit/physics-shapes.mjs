import { attractionShapes } from './physics-attractions.mjs'

// Contact geometry in Thing space: +Y up, -Z forward. The catalogue includes
// shadows, foliage, mirrors etc. and some models have off-centre origins. Keep
// the dimensions of load-bearing parts in the same metres as the mesh recipes.
const sides = [-1, 1]
const pitch = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]
const yaw = a => [0, Math.sin(a / 2), 0, Math.cos(a / 2)]
const roll = a => [0, 0, Math.sin(a / 2), Math.cos(a / 2)]

// Vertical intervals are relative to the lowest point of the asset. For a
// rotated part the interval sets its centre and length BEFORE rotation.
function box(w, low, high, d, x = 0, z = 0, rotation) {
  return { type: 'box', size: [w, high - low, d], center: [x, (low + high) / 2, z], ...(rotation && { rotation }) }
}
function cylinder(radius, low, high, x = 0, z = 0, rotation) {
  return { type: 'cylinder', radius, height: high - low, center: [x, (low + high) / 2, z], ...(rotation && { rotation }) }
}
function ball(radius, y, x = 0, z = 0) {
  return { type: 'ball', radius, center: [x, y, z] }
}
function capsule(radius, low, high, x = 0, z = 0, rotation) {
  const y = (low + high) / 2, height = high - low - 2 * radius
  if (height <= 0) return ball((high - low) / 2, y, x, z)
  return { type: 'capsule', radius, height, center: [x, y, z], ...(rotation && { rotation }) }
}

/** Fresh compound primitives. All dimensions (including capsule barrels) are
 * full lengths. Only scale and the catalogue base are applied here; the body
 * supplies the Thing's world translation and rotation. */
export function collisionShapes(entry = {}, scale = 1) {
  if (!(scale > 0 && Number.isFinite(scale))) throw new RangeError('Expected a positive finite collision scale')
  const { id = '', kind, size = [1, 1, 1], base = 0 } = entry
  const [w, h, d] = size
  let parts
  switch (kind) {
    case 'vehicle': parts = vehicle(id, w, h, d); break
    case 'boat': parts = boat(id, h); break
    case 'tree': parts = tree(id.replace(/^tree:/, ''), w, h, d); break
    case 'plant': parts = plant(id, w, h, d); break
    case 'animal': case 'person': parts = contact(kind, id, w, h, d); break
    case 'street': case 'model': parts = furniture(id, w, h, d); break
    case 'landmark': parts = landmark(id, w, h, d); break
  }
  parts ??= [box(w, 0, h, d)]
  for (const p of parts) {
    p.center[1] += base
    if (scale === 1) continue
    p.center = p.center.map(n => n * scale)
    if (p.size) p.size = p.size.map(n => n * scale)
    if (p.radius) p.radius *= scale
    if (p.height) p.height *= scale
  }
  return parts
}

// Nominal chassis width, length, axle positions, tyre radius/width, clearance,
// belt line, start and end of the greenhouse. The catalogue measures variant 0.
const cars = {
  hatch: [1.79, 4.28, -1.28, 1.35, .322, .215, .15, .91, -.97, 1.79],
  sedan: [1.84, 4.72, -1.47, 1.35, .33, .225, .15, .89, -1.02, 1.52],
  compact: [1.735, 4.4, -1.33, 1.27, .308, .19, .15, .9, -.97, 1.43],
  estate: [1.84, 4.72, -1.47, 1.35, .33, .225, .15, .89, -1.02, 2.1],
  suv: [1.88, 4.56, -1.37, 1.33, .362, .235, .21, 1.04, -1.1, 2],
  van: [2.02, 5.55, -1.86, 1.7, .345, .215, .22, 1.15, -1.92, 2.74],
  pickup: [1.92, 5.32, -1.72, 1.5, .388, .255, .26, 1.12, -1.19, .83],
  kei: [1.48, 3.4, -1.24, 1.22, .272, .155, .14, .92, -1.23, 1.58],
  keitruck: [1.475, 3.39, -1.17, .73, .262, .145, .17, .98, -1.64, -.42],
  'city-ev': [1.69, 3.62, -1.16, 1.2, .302, .19, .15, .91, -.91, 1.5],
  'taxi-gb': [1.84, 4.58, -1.42, 1.42, .345, .205, .18, 1.02, -1.16, 2],
  'taxi-jp': [1.695, 4.4, -1.36, 1.39, .312, .185, .16, .95, -1.21, 1.98],
  'taxi-in': [1.5, 3.95, -1.2, 1.14, .292, .15, .16, .87, -.85, 1.38],
  'ambassador-in': [1.66, 4.33, -1.27, 1.2, .318, .165, .16, .95, -.96, 1.4],
  'vocho-mx': [1.54, 4.03, -1.19, 1.21, .316, .16, .17, .87, -.92, 1.22],
  'truck-box': [2, 6.4, -1.99, 1.62, .385, .215, .31, .88, -3.2, -1.34],
  'delivery-us': [2.28, 7.1, -2.62, 1.75, .39, .22, .48, 1.32, -3.5, 3.55],
  'bus-city': [2.55, 12, -3.3, 2.62, .48, .29, .3, 1.14, -5.98, 5.98],
  'bus-gb': [2.52, 10.9, -2.9, 2.65, .48, .29, .28, 1.18, -5.42, 5.42],
  'bus-us': [2.59, 12.2, -3.55, 2.85, .5, .3, .34, 1.14, -6.08, 6.08],
  'school-bus-us': [2.4, 10.7, -4.3, 2.3, .48, .27, .56, 1.43, -3.75, 5.35],
}
const platforms = {
  'taxi-us': 'sedan', 'taxi-fr': 'sedan', 'taxi-es': 'sedan', 'taxi-gr': 'sedan', 'taxi-ae': 'sedan', 'taxi-nl': 'sedan',
  'taxi-de': 'estate', 'taxi-it': 'hatch', 'taxi-tr': 'compact', 'taxi-th': 'compact', 'taxi-cn': 'compact',
  'taxi-br': 'compact', 'taxi-mx': 'compact', 'songthaew-th': 'pickup', 'dolmus-tr': 'van', 'sprinter-ae': 'van',
}
const cycles = {
  // Front and rear wheel centres, radii, tyre width
  'bike-road': [-.585, .41, .336, .336, .027], 'bike-dutch': [-.57, .56, .352, .352, .044],
  'bike-share': [-.56, .53, .33, .33, .05], 'bike-cargo': [-1.32, .62, .25, .33, .05],
  scooter: [-.66, .6, .222, .222, .095], motorbike: [-.68, .62, .305, .305, .115],
}
function wheel(x, z, r, width) {
  return cylinder(r, r - width / 2, r + width / 2, x, z, roll(-Math.PI / 2))
}

// Longitudinal sections sampled from the bonnet, windscreen, roof, rear glass
// and boot curves of the modern shells. Leave aerials and roof rails out:
// using their height across the whole roof suspends loose glass in mid-air.
// Each pair gives [local Z, height on centreline] in recipe metres.
const panels = {
  sedan:   [[-2.32,.74],[-1.12,.96],[-.32,1.39],[.01,1.432],[.71,1.425],[1.84,.99],[2.30,1.02]],
  estate:  [[-2.32,.74],[-1.12,.96],[-.32,1.39],[.01,1.441],[1.56,1.42],[1.87,1.34],[2.28,.96]],
  compact: [[-2.16,.79],[-1.10,.99],[-.38,1.40],[-.04,1.47],[.70,1.46],[1.61,1.02],[2.14,1.04]],
  hatch:   [[-2.10,.76],[-1.03,.98],[-.32,1.39],[.02,1.46],[1.38,1.43],[1.70,1.38],[2.06,.94]],
  suv:     [[-2.24,.93],[-1.05,1.10],[-.35,1.55],[.01,1.65],[1.46,1.63],[1.81,1.54],[2.20,1.04]],
}
function carShell(profile, width, length, sill, roof) {
  const sections = profile.map(([z,y])=>[z,Math.min(y,roof)])
  const [[,nose],[from,low],[front,high],,[back],,[to]] = sections
  // Keep the side panels continuous from the sills to the belt line. The
  // upper core stays inside the sloping glass at both ends of the cabin.
  const parts = [box(width,sill,nose-.055,length),
    box(width,nose-.055,low-.04,to-from,0,(from+to)/2)]
  parts.push(box(width*.77,low-.04,high-.04,back-front,0,(back+front)/2))
  for (let i=1;i<sections.length;i++) {
    const [z0,y0]=sections[i-1], [z1,y1]=sections[i]
    const dz=z1-z0, dy=y1-y0, span=Math.hypot(dz,dy)
    const across = i===1 ? .88 : i===6 && Math.abs(dy)<.1 ? .85 : i===2 || i>=5 ? .71 : .62
    // Align the *outer face* of the box with the measured section. Its
    // thickness goes inward, including the longitudinal offset on a slope.
    const half = .044, y=(y0+y1)/2-half*dz/span, z=(z0+z1)/2+half*dy/span
    parts.push(box(width*across,y-half,y+half,span,0,z,pitch(-Math.atan2(dy,dz))))
  }
  return parts
}

function vehicle(id, w, h, d) {
  if (Object.hasOwn(cycles, id)) {
    const [front, rear, r, rr, tread] = cycles[id], cargo = id === 'bike-cargo', motor = !id.startsWith('bike-')
    const bar = cargo ? -.14 : front + .15, y = motor ? 1.06 : h - .06
    const parts = [wheel(0, front, r, tread), wheel(0, rear, rr, tread),
      box(motor ? .39 : .1, motor ? .17 : .27, motor ? .71 : .56, rear - front, 0, (front + rear) / 2),
      box(motor ? .23 : .07, .49, y, .1, 0, bar), box(w * .92, y - .035, y + .035, .08, 0, bar),
      box(motor ? .31 : .12, motor ? .71 : .56, motor ? .82 : h * .84, motor ? .68 : .21, 0, rear - .28)]
    if (motor) parts.push(box(.28, y, h, .09, 0, bar))
    if (cargo) parts.push(box(.69, .4, .83, .91, 0, -.67))
    if (id === 'bike-share') parts.push(box(.39, .74, 1, .32, 0, -.61))
    return parts
  }
  if (id === 'tuktuk-in' || id === 'tuktuk-th' || id === 'rickshaw-in') {
    const pedal = id === 'rickshaw-in', thai = id === 'tuktuk-th'
    const [front, rear, x, r, tread] = pedal ? [-1.02, .62, .42, .345, .04] :
      thai ? [-1.18, .85, .6, .245, .135] : [-1, .62, .54, .205, .105]
    const back = d / 2 - .18, start = pedal ? 0 : front + .32, span = back - start
    return [wheel(0, front, r, tread), ...sides.map(s => wheel(s * x, rear, r, tread)),
      box(.17, r, .75, .25 - front, 0, (front + .25) / 2),
      box(w * .8, pedal ? .48 : .22, .74, span, 0, start + span / 2),
      box(w * .78, .74, h - .12, .13, 0, back - .065),
      box(pedal ? .1 : w * .72, .74, pedal ? 1.05 : h - .12, .09, 0, front + .37),
      box(w * .84, h - .12, h, span, 0, start + span / 2)]
  }
  const model = Object.hasOwn(platforms, id) ? platforms[id] : id
  if (!Object.hasOwn(cars, model)) return
  const [width, length, front, rear, r, tread, sill, belt, start, end] = cars[model]
  const coach = model.includes('bus-') || model === 'delivery-us', truck = model === 'truck-box'
  const taxi = id.startsWith('taxi-') && id !== 'taxi-gb', shared = id === 'songthaew-th'
  const roof = taxi ? h - (id === 'taxi-us' ? .13 : .09) : truck ? 2.3 : shared ? 1.81 : model === 'keitruck' ? 1.78 : h
  const cabinWidth = width * (coach || truck || model === 'van' ? .98 : .87)
  const parts = []
  const profile = panels[model]
  if (profile) {
    parts.push(...carShell(profile,width,length,sill,roof))
  } else if (model === 'keitruck' || (model === 'pickup' && !shared)) {
    // Keep an open cargo bed between the side boards and tailgate.
    const [floor, from, to, clearance] = model === 'keitruck' ? [.66, -.3, 1.63, .67] : [.72, .93, 2.5, .74]
    const rail = width / 2 - clearance
    parts.push(box(width, sill, floor, length), box(width, floor, belt, length / 2 + from, 0, (from - length / 2) / 2),
      ...sides.map(s => box(rail, floor, belt, to - from, s * (clearance + rail / 2), (from + to) / 2)),
      box(width, floor, belt, length / 2 - to, 0, (length / 2 + to) / 2))
  } else {
    parts.push(box(width, sill, belt, length))
  }
  if (!profile) parts.push(box(cabinWidth, belt, roof, end - start, 0, (start + end) / 2))
  for (const s of sides) {
    const track = width / 2 - tread / 2 - .035
    parts.push(wheel(s * track, front, r, tread), wheel(s * track, rear, r, tread))
  }
  if (truck) parts.push(box(2.08, belt, h, 4.38, 0, .99))
  if (taxi) parts.push(box(.37, profile ? Math.min(roof,profile[3][1]-.006) : roof, h, .17, 0, .08))
  if (shared) parts.push(box(1.86, belt, h, 1.82, 0, 1.74))
  return parts
}

// Beam at midships, bow/stern Z, height to deck from base. In particular,
// projecting oars, masts and outboards don't enlarge the underwater hull.
const hulls = {
  sloop: [2.13, -3.32, 3.32, 1.12], canal: [4.08, -9.5, 9.5, 1.43], house: [5.1, -8.3, 8.3, 1.09],
  row: [1.38, -2.1, 2.1, .24], gondola: [1.27, -5.39, 5.38, .31], longtail: [1.56, -5.6, 5.6, .39],
  dinghy: [1.51, -1.85, 1.85, .35], narrow: [2.13, -7, 7, 1.22], barge: [4.65, -10.8, 10.8, 1.83],
  vaporetto: [4.11, -10.2, 10.2, 1.74], topo: [2.02, -4.5, 4.5, .61], caique: [2.54, -3.8, 3.8, 1.19],
  fishing: [3.04, -4.75, 4.75, 1.6], yacht: [3.25, -5.39, 5.35, 1.49], bateau: [5.46, -13.5, 13.5, 1.92],
  dhow: [4.54, -8.75, 8.75, 2.49], abra: [2.87, -4.86, 4.86, .98], trajinera: [2.24, -5.7, 5.7, .55],
  sampan: [1.71, -4.86, 4.86, .46], yakata: [3.12, -7.3, 7.3, 1.29], kettuvallam: [3.91, -9, 9, .88],
  shikara: [1.89, -4.3, 4.3, .46],
}
function boat(id, h) {
  const name = id.replace(/^boat-/, '')
  if (!Object.hasOwn(hulls, name)) return
  const [beam, bow, stern, deck] = hulls[name], length = stern - bow
  const tip = bow + length * .18, tail = stern - length * .11
  const parts = name === 'house' ? [box(beam, 0, deck, length)] : [
    box(beam, 0, deck, tail - tip, 0, (tip + tail) / 2),
    box(beam * .48, deck * .35, deck * 1.14, tip - bow, 0, (bow + tip) / 2),
    box(beam * .74, deck * .16, deck, stern - tail, 0, (tail + stern) / 2),
  ]
  function cabin(width, front, rear, top) {
    parts.push(box(width, deck, top, rear - front, 0, (front + rear) / 2))
  }
  function canopy(width, front, rear, top) {
    parts.push(box(width, top - .14, top, rear - front, 0, (front + rear) / 2))
    for (const z of [front + .24, rear - .24]) for (const s of sides) {
      parts.push(cylinder(.045, deck, top - .14, s * Math.min(beam, width) * .41, z))
    }
  }
  function rails(rise) {
    for (const s of sides) parts.push(box(.12, deck, deck + rise, tail - tip, s * (beam / 2 - .06), (tail + tip) / 2))
  }
  switch (name) {
    case 'sloop': rails(.4); cabin(.53, .25, .66, 1.72); parts.push(cylinder(.03, deck, h, 0, 3.19)); break
    case 'canal': cabin(3.75, -6.03, 7.68, 2.39); parts.push(cylinder(.04, deck, h, 0, 9.3)); break
    case 'house': cabin(4.1, -5.95, 6.35, 3.53); parts.push(box(4.5, 3.53, 3.68, 12.8, 0, .2), cylinder(.11, 3.68, h, .9, 2.4)); break
    case 'row':
      rails(.31)
      for (const z of [-1, .1, 1.1]) parts.push(box(1.2, .38, .44, .25, 0, z))
      parts.push(box(1.08, deck, .533, .07, 0, 2.08), box(.17, deck, .68, .18, 0, -2.04))
      break
    case 'gondola': rails(.36); cabin(.74, 1.25, 1.87, .92); parts.push(box(.12, deck, h, .23, 0, -5.33)); break
    case 'longtail':
      canopy(1.84, -2.5, 2.9, h); cabin(.45, 4.8, 5.53, 1.52)
      parts.push(box(.1, .81, .91, 3.28, 0, 7, pitch(.31)), box(.18, deck, 2, .23, 0, -5.55))
      break
    case 'dinghy': rails(.28); cabin(.32, 1.7, 2.17, h); break
    case 'narrow': cabin(1.98, -5.2, 5.68, 2.42); parts.push(cylinder(.1, 2.42, h, .5, 4.7)); break
    case 'barge': cabin(4.13, -7, 5, 2.51); cabin(3.61, 5.1, 9.5, 3.63); parts.push(box(2.4, 3.63, h, 2.6, 0, 6.75)); break
    case 'vaporetto': cabin(3.85, -8, -3.7, 3.42); cabin(3.89, -.73, 8.9, 3.53); parts.push(box(2.75, 3.42, h, 2.59, 0, -5.68)); break
    case 'topo': rails(.33); cabin(1.42, -1.5, 2.88, h); break
    case 'caique': rails(.24); cabin(1.71, -.28, 1.51, 2.15); parts.push(cylinder(.055, deck, h, 0, -.86)); break
    case 'fishing': rails(.3); cabin(2.21, -1.96, .46, 3.48); parts.push(cylinder(.082, 3.48, h, 0, -.54)); break
    case 'yacht':
      cabin(2.16, -2.47, 1.67, 1.98)
      parts.push(cylinder(.073, 1.98, h, 0, -.65), box(.29, 2.69, 3.11, 3.92, 0, 1.26)); break
    case 'bateau': cabin(5.09, -10.4, 10.7, 4.1); parts.push(box(3, 4.1, h, 3.82, 0, -8.1)); break
    case 'dhow':
      cabin(3.13, 4.65, 7.81, 4.67)
      parts.push(cylinder(.12, 2.32, 10.03, 0, -2.53, pitch(-.145)), box(.16, 8.72, 8.88, 10.96, 0, -2.02, pitch(-.342)))
      break
    case 'abra': canopy(3.21, -3.59, 3.47, h); break
    case 'trajinera': canopy(2.71, -3.87, 3.8, 2.68); cabin(2.23, -4.47, -4.31, h); break
    case 'sampan': canopy(1.61, -1.26, 2.78, h); break
    case 'yakata': cabin(2.9, -5.45, 5.64, h); break
    case 'kettuvallam': cabin(3.67, -5.51, 6.77, h); break
    case 'shikara': canopy(1.99, -1.94, 1.77, h); break
  }
  return parts
}

// Trunk radius (species.ts), fractional height of first substantial limbs.
// Keep foliage permeable; model the denser branching core, stopping well
// inside the leaf cards. This keeps the mass near the wood when a tree falls.
const trees = {
  linden: [.2, .24], elm: [.26, .32], plane: [.33, .24], maple: [.19, .23], birch: [.13, .26], cherry: [.17, .32],
  ginkgo: [.18, .24], olive: [.27, .38], orange: [.095, .38], jacaranda: [.22, .39], banyan: [.62, .28],
  acacia: [.17, .68], poplar: [.24, .16], pine: [.21, .46], spruce: [.2, .09], cypress: [.16, .08],
  palm: [.2, .78], 'palm-royal': [.25, .8], 'palm-date': [.23, .79], 'palm-fan': [.19, .87],
  'horse-chestnut': [.31, .23], oak: [.31, .24], beech: [.3, .2], zelkova: [.19, .35], 'live-oak': [.44, .28],
  neem: [.21, .29], gulmohar: [.24, .42], ipe: [.18, .38], plumeria: [.12, .39], eucalyptus: [.25, .38],
  'pine-umbrella': [.27, .69], 'pine-japanese': [.13, .36], banana: [.12, .57],
}
function tree(id, w, h, d) {
  if (id === 'saguaro') return [cylinder(.21, 0, h), box(1.08, 3, 3.28, .26),
    capsule(.135, 3, 5.41, -.49), capsule(.14, 3, 4.88, .49)]
  if (id === 'bamboo') return [cylinder(.56, 0, h * .41), capsule(.96, h * .36, h)]
  if (id === 'oleander' || id === 'bougainvillea') return [cylinder(.28, 0, .82), capsule(h * .36, .34, h)]
  const [radius, rise] = Object.hasOwn(trees, id) ? trees[id] : [Math.min(h, w, d) * .045, .28]
  const start = h * rise, crown = Math.min((h - start) * .43, Math.min(w, d) * .17, radius * 4.5)
  return [cylinder(radius, 0, start + crown * .5), capsule(crown, start, h)]
}
function plant(id, w, h, d) {
  if (id.startsWith('hedge')) return [box(w * .92, 0, h, d * .82)]
  if (id.startsWith('bed-')) return [box(w * .81, 0, h * .52, d * .77)]
  if (id.startsWith('box-')) return [box(1.08, 0, .24, .32), box(w * .84, .24, h, d * .72)]
  if (id.startsWith('ivy') || id === 'bougainvillea-wall') return [box(w * .79, 0, h, d * .44)]
  if (id.startsWith('shrub') || id === 'topiary') return [capsule(Math.min(h / 2, w * .42, d * .42), 0, h)]
  if (id === 'reeds') return [cylinder(.44, 0, h * .8)]
  if (id === 'pot-olive' || id === 'pot-topiary' || id === 'pot-plant') {
    const r = Math.min(w, d) * .41
    return [cylinder(.21, 0, .42), cylinder(.041, .42, h - r), ball(r, h - r)]
  }
  if (id === 'pot-cypress') return [cylinder(.22, 0, .43), capsule(.193, .43, h)]
  return [cylinder(.19, 0, .36), cylinder(w * .34, .36, h)]
}

// Animate living things independently. Use smooth, pose-independent contact
// volumes here; the body owner handles the non-destructive response.
const birds = new Set(['pigeon', 'crow', 'sparrow', 'parakeet', 'gull', 'chicken', 'heron', 'swan', 'duck', 'cormorant', 'pelican'])
const longNeck = new Set(['horse', 'horse-white', 'donkey', 'deer', 'stag', 'alpaca', 'llama', 'zebra', 'heron', 'swan'])
function contact(kind, id, w, h, d) {
  if (kind === 'person') return [capsule(Math.min(.46 * w, .46 * d, h * .15), 0, h)]
  const bird = birds.has(id), tall = longNeck.has(id), tail = ['cat', 'squirrel', 'wolf', 'fox', 'parakeet'].includes(id)
  const swimming = ['duck', 'swan', 'cormorant', 'pelican'].includes(id)
  const y = h * (swimming ? .32 : bird ? .45 : tall ? .51 : .55)
  const r = Math.min(w * .46, h * (tall ? .155 : bird ? .24 : .225), d * .23)
  const rear = d * (tail ? .19 : .39), front = -d * .32, head = Math.min(r, h * .15)
  const parts = [capsule(r, y - (rear - front) / 2, y + (rear - front) / 2, 0, (front + rear) / 2, pitch(Math.PI / 2)),
    capsule(head, y - r * .38, h, 0, front + head * .33)]
  // Legs are paired to stay stable through the stride; wings, tails and
  // antlers don't participate. Water birds ride on their bellies.
  if (swimming) parts.push(capsule(r, 0, y + r))
  else if (bird) parts.push(capsule(.38 * r, 0, y))
  else for (const z of [front + r, rear - r]) parts.push(capsule(.56 * r, 0, y, 0, z))
  return parts
}

// Paired supports, with a clear footwell between them.
function legs(x, height, depth, width = .065, z = 0) {
  return sides.map(s => box(width, 0, height, depth, x * s, z))
}
function corners(x, z, make) {
  return sides.flatMap(a => sides.map(b => make(a * x, b * z)))
}
function seating(id, w, h, d) {
  switch (id) {
    case 'bench-slat': case 'bench-iron': case 'bench-painted': {
      const painted = id === 'bench-painted', x = w / 2 - (painted ? .09 : .16)
      const parts = [box(w, .37, .45, painted ? .416 : .46, 0, -.02),
        box(w, .42, h - .007, .088, 0, painted ? .209 : .224, pitch(painted ? .11 : .19)), ...legs(x, .37, .42)]
      if (!painted) for (const s of sides) parts.push(box(.064, .45, .68, .43, x * s))
      return parts
    }
    case 'bench-stone': return [box(1.82, .29, .45, .46), ...legs(.72, .29, .35, .2), box(.2, 0, .29, .35)]
    case 'bench-paris': return [box(w, .39, .46, .84), box(w, .46, h, .073), ...legs(.87, .39, .71)]
    case 'bench-tiled': return [box(2.1, 0, .44, .53, 0, -.02), box(2.1, .44, h, .14, 0, .22)]
    // Imported models turn through 180° after centring, so the backrest
    // sits on +X and the backless half is on -X in Thing space.
    case 'bench-modular': return [box(w, .405, .45, .6, 0, -.035), box(1.9, .45, h, .09, 1.01, .28),
      box(4.04, .23, .27, .04, 0, -.035),
      ...[-2.02, 0, 2.02].flatMap(x => [box(.08, 0, .405, .16, x, -.035), box(.08, .45, x ? .68 : .617, x ? .59 : .44, x, x ? -.035 : .04)])]
    case 'armchair': case 'chair-monobloc': case 'chair-plastic': {
      const arm = id === 'armchair', stack = id === 'chair-plastic'
      const top = arm ? .48 : stack ? .72 : .45, bottom = arm ? .21 : .39, edge = arm ? .11 : .064
      return [box(w, bottom, top, d * .86), box(w * .92, top, h - .008, d * .17, 0, d * .38, pitch(.13)),
        ...corners(w * .386, d * .36, (x, z) => box(edge, 0, bottom, edge, x, z)),
        ...sides.map(s => box(edge, top, top + .21, d * .72, s * (w - edge) / 2))]
    }
    case 'chair-bolero': return [box(.83, 0, .29, 1.25), box(.62, .29, .7, .54, 0, .1), box(.62, .7, 1.22, .09, 0, .34),
      ...sides.map(s => cylinder(.026, .29, 1.99, s * .39, .33)), box(.98, 1.99, h, 1.46)]
    case 'table-garden': case 'cafe-set': case 'cafe-parasol': {
      const garden = id === 'table-garden', shade = id === 'cafe-parasol'
      const seats = garden ? [[0, .62, 0], [0, -.62, Math.PI]] : shade ?
        [[-.62, .05, -1.5], [.64, -.04, 1.62], [.05, .63, .06], [-.06, -.66, 3.3]] : [[-.52, .12, -1.45], [.5, .18, 1.25]]
      const parts = [cylinder(.19, 0, .062), cylinder(.05, .062, .71),
        shade || garden ? box(.72, .71, .76, .72) : cylinder(.333, .71, .76)]
      // Combine each chair's feet into a short support to limit parts in sets.
      for (const [x, z, a] of seats) parts.push(cylinder(.153, 0, .4, x, z), cylinder(.211, .4, .46, x, z),
        box(.397, .46, shade ? .84 : h, .062, x + Math.sin(a) * .218, z + Math.cos(a) * .218, yaw(a)))
      if (shade) parts.push(cylinder(.03, .76, 2.51), cylinder(1.39, 2.31, 2.53), cylinder(.68, 2.53, h))
      return parts
    }
    case 'table-stools': return [box(1.04, .71, .76, .64), ...legs(.42, .71, .57),
      ...[[-.24, -.6], [.28, -.56], [-.2, .62], [.68, .1]].map(([x, z]) => cylinder(.161, 0, .45, x, z))]
    case 'tea-stools': return [cylinder(.26, .44, h), cylinder(.135, 0, .44),
      ...[[-.56, -.05], [.55, .12], [.08, .6], [-.12, -.58]].map(([x, z]) => box(.31, 0, .36, .31, x, z))]
  }
}

// Poles are anchored at (0,0), including asymmetric arms. Their reach is
// measured from the pole, so a signal can reach well beyond half its width.
function streetLights(id, w, h) {
  const upright = (r, y, head) => [cylinder(r, 0, y), head]
  switch (id) {
    case 'lamp-classic': case 'lamp-lantern': case 'lamp-fernandina': {
      const low = h - .94
      return [cylinder(.163, 0, .74), cylinder(.069, .74, low), cylinder(id === 'lamp-fernandina' ? .31 : .189, low, h)]
    }
    case 'lamp-lantern-low': return [box(.05, 0, .51, .05, 0, .37), box(.057, .38, .45, .62, 0, .09), cylinder(.169, .45, h, 0, -.21)]
    case 'lamp-wall': return [box(.081, .25, h, .071, 0, -.03), box(.05, .77, .87, .45, 0, -.24), cylinder(.158, 0, .78, 0, -.45)]
    case 'lamp-arm': return [cylinder(.074, 0, 6.64), box(.09, 6.52, 6.62, 1.15, 0, -.56), box(.34, 6.49, h, .57, 0, -1.24)]
    case 'lamp-cobra': return [cylinder(.097, 0, 8.19), box(.12, 8.34, 8.49, 2.52, 0, -1.18, pitch(.22)), box(.39, 8.56, h, .61, 0, -2.67)]
    case 'lamp-bishop': return [cylinder(.12, 0, 6.68), box(.113, 6.54, h, 1.29, 0, -.59), cylinder(.211, 5.57, 6.59, 0, -1.21)]
    case 'lamp-globe': return upright(.077, h - .6, ball(.3, h - .3))
    case 'lamp-paris': return [cylinder(.095, 0, 3.31), cylinder(.19, 3.31, h), box(1.11, 2.89, 2.98, .075),
      ...sides.map(s => cylinder(.17, 2.98, 3.74, s * .52))]
    case 'lamp-magnolia': return [cylinder(.133, 0, 5.77), cylinder(.692, 5.77, 6.26), ball(.33, h - .33)]
    case 'signal-us': return [cylinder(.13, 0, h), box(5.62, 5.849, 5.995, .16, 2.8, 0, roll(.061)),
      ...[2.7, 5.2].map(x => box(.56, 5.31, h, .41, x, -.21)), box(.45, 2.39, 3.81, .39, .096, -.106)]
    case 'signal-jp': return [cylinder(.087, 0, h), box(3.55, 5.31, 5.43, .118, -1.77), box(1.26, 5.08, 5.51, .36, -2.95, -.18)]
    case 'signal-eu': case 'signal-gb': case 'signal-in': return upright(.061, 2.41, box(id === 'signal-gb' ? .59 : .49, 2.22, h, .36, 0, -.155))
    case 'pole-wires': return [cylinder(.13, 0, h), box(1.26, 8.41, 8.61, .22), box(.16, 9.02, 9.17, 2.35)]
    case 'stop-pole': return [cylinder(.041, 0, h), box(.33, 1.28, 1.76, .16), box(.04, 2.39, 2.81, .42, 0, .245)]
    case 'sign-traffic': return upright(.034, 2.69, box(w, 2.38, h, .05, 0, -.04))
    case 'sign-street': return upright(.036, 2.49, box(w, 2.37, h, .04))
    case 'mirror-traffic': return upright(.046, 2.6, cylinder(.392, 2.533, 2.663, 0, -.09, pitch(Math.PI / 2)))
    case 'beacon-belisha': return upright(.05, h - .32, ball(.16, h - .16))
    case 'flags-nobori': return sides.flatMap(s => [box(.36, 0, .13, .36, .475 * s), cylinder(.019, .13, h, .475 * s), box(.55, 1, 2.58, .027, .475 * s + .281)])
    case 'lanterns-red': return [cylinder(.067, 0, h), box(1.71, 3.67, 3.78, .08), ...sides.map(s => capsule(.247, 2.13, 3.69, s * .55))]
    case 'papel-picado': return [box(3.35, 0, .51, .046), ...sides.map(s => box(3.36, .27, .77, .046, 3.33 * s, 0, roll(.14 * s)))]
  }
}

function streetShelters(id, w, h, d) {
  switch (id) {
    case 'stop-shelter': return [box(4.21, 0, 2.35, .08, 0, .66), box(.14, 0, 2.35, 1.36, -1.96, .12),
      box(.08, 0, 2.35, 1.08, 2.04, .12), box(w, 2.35, 2.48, 1.65, 0, -.06), box(.5, 2.48, h, .048, 1.7, -.82),
      box(1.9, .43, .485, .396, .62, .33), ...[-.1, .62, 1.34].map(x => box(.055, 0, .43, .056, x, .42))]
    case 'stop-cabin': return [box(4.7, 0, .11, 2), box(4.6, .11, 2.61, .09, 0, .9),
      ...sides.flatMap(s => [box(.08, .11, 2.61, 1.81, s * 2.25), box(1.6, .11, 2.61, .09, s * 1.48, -.9),
        box(1.42, .11, .49, .46, s * .81, .51), box(.96, 2.79, 3.14, .74, s * 1.1, .3)]),
      box(w, 2.61, 2.79, d, 0, -.1), box(3.2, 2.79, h, .09, 0, -1.15)]
    case 'shed-scaffold': return [...corners(1.45, 1.2, (x, z) => cylinder(.055, 0, 2.75, x, z)),
      ...sides.map(s => box(3, .962, 1.038, .044, 0, s * 1.2)), box(3.1, 2.75, 3.01, 2.67), box(3, 3.01, h, .062, 0, -1.23)]
    case 'metro-entrance': {
      // Stair flight descends from street level towards +Z. One pitched
      // tread surface avoids stepping through a stack of eleven thin boxes.
      const slope = Math.atan2(1.87, 3.41), length = Math.hypot(1.87, 3.41), depth = .071
      const center = (length * Math.sin(slope) + depth * Math.cos(slope)) / 2
      return [box(1.9, center - depth / 2, center + depth / 2, length, 0, .105, pitch(slope)),
        ...legs(1.043, 2.91, 4.12, .11), box(2.1, 0, 2.91, .1, 0, 2.01),
        ...sides.map(s => cylinder(.072, 2.91, h, s * 1.05, -1.96)), box(2.1, 4.19, 4.55, .094, 0, -1.96)]
    }
    case 'charger-ebike': return [...legs(1.62, 2.52, .09, .09, .65), box(3.52, 0, .64, .29, 0, .56), box(3.78, 2.52, h, 1.84)]
    case 'news-kiosk': return [box(2.7, 0, 2.45, 1.7), box(w, 2.45, 2.81, d, 0, -.27), box(2.55, 2.81, h, 1.63)]
    case 'kiosk-periptero': return [box(1.5, 0, 2.3, 1.3), box(w, 2.3, h, d), ...legs(1.02, 1.54, 1.21, .56)]
    case 'booth-lottery': return [box(1.25, 0, 2.2, 1.15), box(1.62, 2.2, h, 1.48)]
    case 'fruit-stall': case 'stall-chai': case 'stall-tacos': case 'pots-water': case 'cart-simit': {
      const [width, depth, top] = {
        'fruit-stall': [2.3, 1.24, 1.12], 'stall-chai': [2.36, 1.1, .96], 'stall-tacos': [2.31, 1.05, 1.03],
        'pots-water': [1.34, .64, .95], 'cart-simit': [1.36, .73, 1.54],
      }[id]
      const cart = id === 'cart-simit', parts = [box(width, cart ? .41 : 0, top, depth), box(w * .94, h - .23, h, Math.min(d, depth + .81)),
        ...corners(width / 2 - .049, depth / 2 - .05, (x, z) => cylinder(.033, top, h - .23, x, z))]
      if (cart) for (const s of sides) parts.push(cylinder(.3, .27, .33, .28, s * .375, pitch(Math.PI / 2)), cylinder(.023, 0, .41, -.52, s * .24))
      if (id === 'stall-chai') parts.push(box(1.68, 0, .44, .32, 0, -1.05))
      if (id === 'stall-tacos') parts.push(...[-.64, .05, .75].map(x => cylinder(.17, 0, .49, x, -.97)))
      return parts
    }
    case 'tray-lottery': case 'street-food': case 'stall-coco': case 'cart-thela': {
      const tray = id === 'tray-lottery', width = tray ? .84 : id === 'street-food' ? 1.48 : 1.9
      const parts = [box(width, .51, .97, tray ? .45 : .81), cylinder(.033, .97, h - .31, -.32, .15),
        cylinder(Math.min(w, d) * .459, h - .31, h, -.32, .15)]
      if (tray) parts.push(...legs(.341, .51, .35), cylinder(.164, 0, .45, .1, .78))
      else parts.push(...corners(width * .32, .39, (x, z) => cylinder(.28, .25, .31, x, z, pitch(Math.PI / 2))))
      if (id === 'street-food') parts.push(cylinder(.16, 0, .45, -.75, -.75), cylinder(.16, 0, .45, -.1, -.85))
      return parts
    }
  }
}

function furniture(id, w, h, d) {
  const set = seating(id, w, h, d) ?? streetLights(id, w, h) ?? streetShelters(id, w, h, d)
  if (set) return set
  switch (id) {
    case 'bin-round': return [cylinder(.23, 0, .81), cylinder(.255, .81, h)]
    case 'bin-wheelie': return [box(.53, 0, 1, .61), box(.594, 1, h, .69), ...sides.map(s => wheel(s * .25, .26, .104, .048))]
    case 'bin-mesh': return [cylinder(.263, 0, h)]
    case 'bin-bag': return [cylinder(.034, 0, h, 0, .27), cylinder(.213, .25, .989), box(.051, .956, 1.01, .082, 0, .235)]
    case 'bin-post': return [cylinder(.033, 0, h, 0, .02), box(.388, .52, 1.12, .273, 0, -.134)]
    case 'bin-litter': return [box(.54, 0, 1.14, .54), box(.58, 1.14, h, .58)]
    case 'bin-dual': return [...legs(.29, .94, .46, .5), box(1.18, .94, h, .58)]
    case 'bin-grit': return [box(1.24, 0, .71, .76), box(1.39, .71, h, .84)]
    case 'pillar-container': return [box(1.67, 0, .054, 1.67), box(.64, .054, h, .64)]
    case 'container-glass': return sides.flatMap(s => [cylinder(.743, 0, .99, s * .82), cylinder(.584, .99, 1.56, s * .82), cylinder(.167, 1.56, h, s * .82)])
    case 'postbox-gb': return [cylinder(.249, 0, 1.46), cylinder(.314, 1.46, h)]
    case 'postbox-es': return [cylinder(.172, 0, .61), cylinder(.24, .61, h)]
    case 'postbox-in': return [cylinder(.216, 0, 1.36), cylinder(.286, 1.36, h)]
    case 'postbox-fr': return [cylinder(.072, 0, .46), box(.51, .46, h, .37)]
    case 'postbox-jp': return [cylinder(.082, 0, .56), box(.46, .56, h, .42)]
    case 'postbox-nl': return [cylinder(.066, 0, .69), box(.58, .69, h, .34)]
    case 'postbox-it': return [...legs(.22, .61, .082), box(.59, .61, h, .34)]
    case 'postbox-de': return [...legs(.221, .64, .071), box(.56, .64, h, .36)]
    case 'postbox-us': return [...legs(.218, .2, .443), box(.52, .2, h, .54)]
    case 'mailbox-villa': return [box(.105, 0, 1.04, .105), box(.271, 1.04, h, .58, 0, -.107)]
    case 'phonebox-gb': return [box(.926, 0, 2.37, .926), box(1, 2.37, h, 1)]
    case 'phone-orelhao': return [cylinder(.061, 0, 1.42), ball(.424, h - .424)]
    case 'hydrant-us': case 'hydrant-eu': return [cylinder(.143, 0, .075), cylinder(.103, .075, h),
      cylinder(.079, h * .6 - .22, h * .6 + .22, 0, 0, roll(Math.PI / 2))]
    case 'morris-column': return [cylinder(.687, 0, 3.74), cylinder(.821, 3.74, 3.99), cylinder(.481, 3.99, h)]
    case 'vending-jp': return [box(1.16, 0, h, .75), box(.48, 0, .97, .48, .849)]
    case 'bollard-amsterdam': return [cylinder(.09, 0, .894), ball(.107, h - .107)]
    case 'bollard-steel': return [cylinder(.078, 0, h)]
    case 'bollard-stone': return [cylinder(.165, 0, h)]
    case 'bollard-cannon': return [cylinder(.107, 0, .83), ball(.105, h - .105)]
    case 'rack-bike': return [-1.35, -.45, .45, 1.35].flatMap(x => [cylinder(.028, 0, .75, x, -.36),
      cylinder(.028, 0, .75, x, .36), box(.056, .75, h, .756, x)])
    case 'dock-bike': return [box(.45, 0, h, .35, 1.42), ...[-1.5, -.78, -.06, .66].map(x => box(.238, 0, .79, .29, x))]
    case 'planter': return [box(.71, 0, .56, .71), cylinder(.071, .56, .723), ball(.35, h - .35)]
    case 'pots-olive': return [cylinder(.241, 0, .445, -.24), cylinder(.041, .445, 1.16, -.24),
      ball(.423, h - .423, -.24), cylinder(.183, 0, .37, .28, -.16), cylinder(.142, 0, .26, .53, .16)]
    // Two stacks, including the upended wooden crate. Leave the slot
    // between stacks clear and keep each crate a separate breakable member.
    case 'crates': return [box(.52,0,.29,.36,-.24,.02,yaw(.06)), box(.52,.29,.58,.36,-.25,.01,yaw(-.05)),
      box(.52,.58,.78,.36,-.23,.03,yaw(.12)), box(.52,0,.2,.36,.33,0,yaw(-.1)),
      box(.52,.2,.41,.36,.34,.01,yaw(-.02)), box(.52,.41,.75,.2,.36,.08,yaw(.05))]
    case 'news-boxes': return [-.743, 0, .743].flatMap(x => [box(.22, 0, .56, .29, x), box(.52, .56, h, .448, x)])
    case 'cabinet': return [box(1.34, 0, .19, .512), box(1.24, .19, h, .42)]
    case 'barrier-police': return [...legs(.75, .28, .619, .125), box(1.58, .28, h, .119)]
    case 'cones-bar': return [box(2.7, .62, .655, .039), ...[-1.35, 0, 1.35].flatMap(x =>
      [box(.36, 0, .034, .36, x), cylinder(.112, .034, .35, x), cylinder(.063, .35, h, x)])]
    case 'steam-stack': return [cylinder(.368, 0, .136), cylinder(.26, .136, h)]
    case 'parking-meter': return [box(.194, 0, .946, .142), box(.351, .946, h, .249)]
    case 'milestone': return [box(.47, 0, .73, .265), box(.361, .73, h, .253)]
    case 'mushroom-anwb': return [box(.264, 0, .449, .264), box(.522, .449, h, .522)]
    case 'fountain-wallace': return [cylinder(.467, 0, .868), ...corners(.237, .237, (x, z) => cylinder(.11, .868, 2.44, x, z)), cylinder(.485, 2.44, h)]
    case 'fountain-nasone': return [cylinder(.161, 0, h), box(.081, .726, .812, .381, 0, -.201)]
    case 'fountain-water': return [box(1.45, 0, h, .431, 0, .18), box(1.162, 0, .769, .597, 0, -.304)]
    case 'shrine-small': return [box(.32, 0, 1.08, .315), box(.583, 1.08, 1.62, .559), box(.75, 1.62, 1.82, .749), cylinder(.12, 1.82, h)]
    case 'shrine-gr': return [box(.241, 0, .979, .241), box(.579, .979, 1.67, .569), ball(.244, h - .244)]
    case 'cat-house': return [box(.814, 0, .433, .63), box(.659, .433, h, .71)]
    case 'board-notice': return [...legs(1.239, .82, .11, .099), box(2.5, .82, 2.1, .16), box(2.79, 2.1, h, .56)]
    case 'uplight-palm': return [cylinder(.95, 0, .312)]
    case 'bags-kerb': return [ball(.342, .342, -.663), capsule(.314, 0, h, -.031), box(.568, 0, .541, .516, .621)]
    case 'bags-dumped': return [ball(.15, .15, -.25), ball(.16, .16, .081, -.151), ball(.14, .14, .172, .142)]
    case 'heap-corner': return [box(1.98, 0, .24, 1.03), box(1.2, .24, h, .74, -.141)]
    case 'litter-loose': return [cylinder(.034, -.021, .089, -.149, 0, roll(Math.PI / 2)), box(.27, 0, .019, .13, .121)]
    case 'heap-sand': return [box(3.21, 0, .245, 1.91), box(2.43, .245, .542, 1.26), box(1.41, .542, h, .714)]
    case 'utility-box': case 'crate-chest': case 'payphone': return [box(w, 0, h, d)]
    case 'pot-plant': return plant(id, w, h, d)
    case 'garbage-bag': return [capsule(.227, 0, h)]
    case 'car-covered': return [box(w, 0, .852, d), box(1.519, .852, h, 2.537, 0, .167)]
    case 'barrier-concrete': return [box(w, 0, .228, d), box(w, .228, .431, .413), box(w, .431, h, .209)]
    case 'wine-bottles': return [-.3, -.1, .1, .3].flatMap(x => [cylinder(.038, 0, .223, x), cylinder(.016, .223, h, x)])
    case 'trash-can-metal': return [-.41, .64].flatMap(x => [cylinder(.272, 0, h, x), cylinder(.266, .237, .295, x - .361, 0, roll(Math.PI / 2))])
    case 'hydrant-worn': return sides.flatMap(s => [cylinder(.123, 0, .057, s * .306), cylinder(.079, .057, h, s * .306), ball(.114, .428, s * .306, -.046)])
  }
}

// Monument origins are the survey points in tools/landmarks, often far
// from the centre of the bounds (causeways, ancillary buildings, terrain).
function pyramid(width, height, count) {
  return Array.from({ length: count }, (_, i) => {
    const side = width * (1 - i / count)
    return box(side, height * i / count, height * (i + 1) / count, side)
  })
}
function landmark(id, w, h, d) {
  switch (id) {
    case 'taj-mahal': return [box(95, 0, 5.7, 95), box(55, 5.7, 37, 55), cylinder(15.1, 37, 54),
      ball(14.1, 54), cylinder(.94, 68.1, h), ...corners(42.8, 42.8, (x, z) => cylinder(2.42, 5.7, 48, x, z))]
    case 'golden-temple': return [box(20.5, 0, 1, 20.5), box(6.4, 0, 1, 62, 0, -41),
      box(12.6, 1, 13.4, 12.6), cylinder(4.44, 13.4, 18.1), ball(3.84, 18.7), cylinder(.37, 22.54, h)]
    case 'brihadisvara-temple': return [box(46, 0, 1.6, 84, 0, 18), box(24, 0, 12, 48, 0, -38),
      box(32, 1.6, 19, 32), box(23, 19, 35, 23), box(16, 35, 49, 16), cylinder(5.2, 49, h)]
    case 'meenakshi-gopuram': return [...legs(9.85, 11, 21, 13.3), box(31.3, 11, 21, 19.6),
      box(27, 21, 33, 15.2), box(22.8, 33, 43, 11.6), box(18.9, 43, h, 7.6)]
    case 'qutub-minar': return [cylinder(7.16, 0, 15.2), cylinder(5.4, 15.2, 32.8), cylinder(3.86, 32.8, 51), cylinder(2.23, 51, h)]
    case 'india-gate': return [...legs(9.18, 24.2, 11.5, 9.25), box(27.6, 24.2, 37.1, 11.5), box(18.1, 37.1, 40.1, 8.9), cylinder(3, 40.1, h)]
    case 'gateway-of-india': return [...legs(8.55, 16.3, 14.6, 8.7), ...legs(20.6, 10.1, 12.2, 4.2),
      ...sides.map(s => box(10, 10.1, 15.7, 12, 17.7 * s)), box(16.4, 16.3, 23, 14.6), cylinder(5.5, 23, h),
      ...corners(8.1, 7.4, (x, z) => cylinder(1.37, 0, h, x, z))]
    case 'charminar': return [...corners(8.53, 8.53, (x, z) => box(6.11, 0, 13.7, 6.11, x, z)),
      ...corners(9.95, 9.95, (x, z) => cylinder(2.28, 13.7, h, x, z)), box(20, 13.7, 27.1, 20)]
    case 'hawa-mahal': return [box(46, 0, 13, 8.4, 0, 3), box(33, 13, 20.2, 7.1, 0, 2.4), box(18, 20.2, h, 6.3, 0, 2.3)]
    case 'lotus-temple': return [cylinder(45, 0, 1.2), cylinder(33, 1.2, 11), cylinder(24, 11, 24), cylinder(15, 24, h)]
    case 'angkor-wat': return [box(206, 0, 5, 188), box(13, 0, 1.8, 174, 0, -180), box(136, 5, 14, 111),
      box(68, 14, 26, 68), ...corners(27, 27, (x, z) => cylinder(6.7, 26, 47, x, z)), cylinder(9.1, 26, h)]
    case 'borobudur': return [box(121, 0, 5.1, 121), box(107, 5.1, 11.3, 107), box(93, 11.3, 17, 93),
      box(80, 17, 23, 80), cylinder(33, 23, 28), cylinder(21, 28, 32), cylinder(7, 32, h)]
    case 'temple-of-heaven': return [cylinder(45, 0, 3.2), cylinder(34, 3.2, 7), cylinder(16, 7, 23), cylinder(12, 23, 33), cylinder(7, 33, h)]
    case 'great-wall': {
      const z = x => 9 * Math.sin(x * .026) + 3 * Math.sin(x * .07 + 1)
      return Array.from({ length: 12 }, (_, i) => {
        const x = i * 12 - 66, angle = -Math.atan2(z(x + 6) - z(x - 6), 12)
        const top = 11.4 + 7 * Math.sin(x * .034 + .6) + 3.2 * Math.sin(x * .081)
        return box(12.66, 0, top, 7.21, x, z(x), yaw(angle))
      }).concat([box(11.2, 0, h, 11.2, 21, z(21)), box(10, 0, 13, 10, -48, z(-48))])
    }
    case 'golden-pavilion': return [box(14.6, 0, 4.3, 12.6), box(18.2, 4.3, 5.2, 14.8), box(13.7, 5.2, 9.1, 11.9),
      box(15.3, 9.1, 10.2, 12.9), box(9.8, 10.2, 13.1, 8.2), box(12.6, 13.1, h, 10.6)]
    case 'itsukushima-gate': return [...sides.map(s => cylinder(.983, 0, 13.4, 5.45 * s)),
      ...corners(5.45, 3.85, (x, z) => cylinder(.42, 0, 9.42, x, z)), box(17.6, 9.9, 10.95, .62),
      box(1.42, 10.95, 13.2, .8), box(22.6, 13.2, 15, 1.26), box(24.4, 15, h, 3.2)]
    case 'wat-arun': return [box(47, 0, 5.46, 47), box(34, 5.46, 14, 34), cylinder(12, 14, 30), cylinder(7.1, 30, 48),
      cylinder(3.3, 48, h), ...corners(21, 21, (x, z) => cylinder(4.19, 5.46, 29, x, z))]
    case 'shwedagon-pagoda': return [cylinder(60, 0, 6.4), cylinder(42, 6.4, 16), cylinder(28, 16, 32), cylinder(18, 32, 46),
      cylinder(9, 46, 62), cylinder(3.44, 62, h)]
    case 'hagia-sophia': return [box(71, 0, 21, 87, 0, -2), box(54, 21, 32, 58), cylinder(17, 32, 42),
      ball(15.4, 41), ...corners(37.8, 42, (x, z) => cylinder(2.23, 0, h, x, z))]
    case 'stonehenge': {
      // The 112 m footprint includes the grass; the sarsen circle is 30.6 m.
      const stones = [[6, 7.74], [36, 7.74], [66, 7.74], [90, 2.15], [132, 5.21], [198, 2.15], [270, 7.74], [342, 7.74]]
      for (const [deg, r, width, top] of [[180, 6.9, 2.4, h], [122, 6.6, 5.3, 7.42], [238, 6.6, 5.3, 7.42], [72, 7.4, 5.3, 6.89], [288, 7.4, 2.4, 5.9]]) {
        stones.push([deg, width, r, top])
      }
      return stones.map(([deg, width, r = 15.3, top = 4.62]) => {
        const a = deg * Math.PI / 180
        return box(width, 0, top, 1.38, -Math.sin(a) * r, -Math.cos(a) * r, yaw(a))
      })
    }
    case 'big-ben': return [box(12, 0, 54, 12), box(13.4, 54, 72, 13.4), box(9.1, 72, 84, 9.1), box(3.4, 84, 94, 3.4), cylinder(.76, 94, h)]
    case 'tower-bridge': return [box(w, 7.64, 8.7, 16.4), ...sides.flatMap(s => [box(21.2, 0, 7.64, 51, s * 41.1),
      ...sides.map(t => box(17, 8.7, 18.2, 6.27, s * 41.1, 8.35 * t)), box(17, 18.2, 48, 21, s * 41.1),
      box(10.2, 48, 61, 13, s * 41.1), box(3.2, 61, h, 4.42, s * 41.1), box(66, 42, 46.7, 3.6, 0, 6.4 * s)])]
    case 'eiffel-tower': {
      // Each inclined leg joins a wide ground footing to the first gallery.
      const length = Math.hypot(49, 21, 21), n = Math.sqrt(2 * length * (length + 49))
      return [...corners(50, 50, (x, z) => box(25, 0, 8.4, 25, x, z)),
        ...corners(1, 1, (x, z) => cylinder(11.6, 32.5 - length / 2, 32.5 + length / 2, x * 39.5, z * 39.5,
          [-21 * z / n, 0, 21 * x / n, (length + 49) / n])), box(69, 55, 63, 69), box(41, 63, 115, 41),
        box(27.8, 115, 165, 27.8), box(15, 165, 230, 15), box(9, 230, 278, 9), cylinder(2.35, 278, h)]
    }
    case 'arc-de-triomphe': return [...legs(14.85, 29.2, 22.2, 15.1), box(44.8, 29.2, 36.9, 22.2), box(43.2, 36.9, h, 20.6)]
    case 'colosseum': return Array.from({ length: 16 }, (_, i) => {
      const a = Math.PI * i / 8, x = Math.sin(a), z = Math.cos(a)
      return box(Math.hypot(80 * z, 64 * x) * .41, 0, z < -.23 ? 27 : h, 29, 80 * x, 64 * z, yaw(Math.atan2(64 * x, 80 * z)))
    })
    case 'leaning-tower': return [cylinder(13, 0, 1.6), cylinder(8.16, 1.6, 49, 1.72, 0, roll(-.0693)), cylinder(5.47, 48.6, h - .38, 3.66, 0, roll(-.0693))]
    case 'parthenon': return [box(w, 0, 1.65, d), box(19, 1.65, 12.08, 46), ...sides.map(s => box(1.9, 1.65, 12.08, 66, 14.35 * s)),
      ...corners(6.31, 32.9, (x, z) => cylinder(.98, 1.65, 12.08, x, z)), box(31, 12.08, 15.3, 70), box(14, 15.3, h, 67)]
    case 'brandenburg-gate': return [...[-12.7, -7.9, -2.95, 2.95, 7.9, 12.7].map(x => box(1.79, 0, 13.9, 10.96, x)),
      ...legs(23, 11, 15.6, 15), box(29.6, 13.9, 17.9, 12.6), box(16, 17.9, 22.8, 9.1), box(5.51, 22.8, h, 5.6)]
    case 'saint-basils-cathedral': return [cylinder(20, 0, 12), cylinder(6.4, 12, 39), cylinder(3.25, 39, h),
      ...Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4; return cylinder(4.69, 12, i % 2 ? 31 : 39, 15.3 * Math.sin(a), 15.3 * Math.cos(a)) })]
    case 'great-pyramid': return [...pyramid(230.3, h, 10), ...[-34, 16, 66].map((z, i) => box(37, 0, 20 - i * 3, 37, 152, z))]
    case 'pyramid-of-khafre': return pyramid(215.3, h, 10)
    case 'great-sphinx': return [box(19, 0, 8.6, 62, 0, 6), ...sides.map(s => box(5.4, 0, 3.67, 25, s * 5, -30)),
      box(11, 8.6, 14, 14, 0, -16.3), box(9.35, 14, h, 9.7, 0, -18.2)]
    case 'djenne-mosque': return [box(84, 0, 3.11, 84), box(75, 3.11, 12.45, 73), ...[-21, 0, 21].map(x => box(8.3, 12.45, h, 10, x, -31.4))]
    case 'petra-treasury': return [box(74, 0, h, 26, 0, 13), box(25.3, 0, 38.3, 6.1, 0, -2.99), ...legs(8.73, 16.6, 4.83, 6.61, -7.3),
      box(25.45, 16.6, 21.3, 5.87, 0, -7.2), cylinder(4.42, 21.3, 38.3, 0, -5.7)]
    case 'burj-khalifa': return [cylinder(27, 0, 251), cylinder(19, 251, 418), cylinder(13.8, 418, 551), cylinder(7.4, 551, 663), cylinder(2.63, 663, h),
      ...[0, 2.0944, -2.0944].map(a => box(23, 0, 212, 34, 41 * Math.sin(a), 41 * Math.cos(a), yaw(a)))]
    case 'statue-of-liberty': return [cylinder(39, 0, 8.3), box(30, 8.3, 15.1, 30), box(20, 15.1, 21.7, 20), box(16.2, 21.7, 47, 16.2),
      cylinder(6.9, 47, 65), capsule(4.8, 61, 79), box(5.2, 65, 70, 5.6, 5, -1.65), cylinder(1.92, 70, h, 7, -2.6)]
    case 'golden-gate-bridge': return [box(w, 60.8, 67, 28), ...sides.flatMap(s => [cylinder(27, 0, 10, s * 640),
      ...sides.map(t => box(8.51, 10, h, 6.97, 640 * s, 13.7 * t)), ...[112, 152, 189, 220].map(y => box(6.4, y - 8, y, 22.4, s * 640))])]
    case 'chichen-itza-pyramid': return [...pyramid(55.3, 24, 9), box(12.1, 24, h, 10.4)]
    case 'christ-the-redeemer': return [cylinder(14, 0, 1.2), box(9.9, 1.2, 8.1, 9.9), cylinder(4.29, 8.1, 19),
      cylinder(3.1, 19, 32), box(28.6, 28.1, 31.7, 3.1), capsule(2.11, 31, h)]
    case 'sydney-opera-house': return [box(105, 0, 5, 173), box(97, 5, 11.4, 128),
      ...[-1, 1].flatMap(s => [box(39, 11.4, 33, 86, 21 * s, -6), box(28, 33, s === 1 ? h : 56, 32, 21 * s, -21), box(26, 33, 45, 23, 21 * s, 16)])]
    case 'moai': return [box(2, 0, 2.88, 1.32), box(1.4, 2.88, h, 1.48, 0, -.047)]
    case 'moai-row': return [box(62, 0, 2.4, 6.4, 0, 1.2), ...[5.6, 7.2, 7.2, 6.6, 7.8, 5.8, 6.8, 7.4, 6.1, 7, 8.4, 6.4, 5.9, 7.1, 6.5]
      .map((height, i) => box(.31 * height, 2.4, height + 2.4, .249 * height, (i - 7) * 4.05, .6))]
    default: return attractionShapes(id, h, { box, cylinder, ball, capsule, sides, corners, pitch, yaw, roll })
  }
}
