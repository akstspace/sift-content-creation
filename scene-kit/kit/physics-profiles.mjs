// Effective dry contact coefficients for whole assemblies: Coulomb friction and
// normal restitution. A sheet-metal shell loses more energy than solid iron.
const surface = (material, friction, restitution) => ({ material, friction, restitution })
const steel = surface('metal', .44, .19)
const iron = surface('metal', .55, .14)
const sheet = surface('metal', .37, .1)
const timber = surface('wood', .56, .22)
const bark = surface('wood', .72, .12)
const stone = surface('stone', .71, .12)
const glass = surface('glass', .32, .25)
const clay = surface('ceramic', .52, .16)
const plastic = surface('plastic', .38, .23)
const rubber = surface('rubber', .87, .33)
const fabric = surface('cloth', .63, .05)
const bag = surface('plastic', .48, .035)
const foliage = surface('organic', .68, .045)
const organic = surface('organic', .62, .025)
const road = surface('metal', .72, .09) // tyre grip, body panel damage
const hullSteel = surface('metal', .31, .08)
const hullWood = surface('wood', .4, .14)
const laminate = surface('plastic', .29, .16)

// Nominal mass (kg) includes contents and all parts in the default variant.
// Even anchored objects have a mass for use if they break free. Thresholds
// estimate incident energy (J) at onset of visible damage or loss of support.
const fixed = (s, mass, response, threshold) => ({ ...s, mass, mode: 'fixed', response, threshold })
const dynamic = (s, mass, response, threshold) => ({ ...s, mass, mode: 'dynamic', response, threshold })
const transport = (s, mass, threshold) => ({ ...s, mass, mode: 'kinematic', response: 'dent', threshold })
// 'none' disables damage. Keep its threshold within the body option limits.
const living = mass => ({ ...organic, mass, mode: 'kinematic', response: 'none', threshold: 1e18 })

const profiles = {
  // Street fixtures. Tall columns can release at the foot; a wall lantern
  // instead exposes its glass. The slat bench has bolted steel feet.
  'lamp-classic': fixed(iron, 112, 'topple', 6500),
  'lamp-arm': fixed(steel, 78, 'topple', 5600),
  'lamp-cobra': fixed(steel, 145, 'topple', 9700),
  'lamp-globe': fixed(steel, 48, 'topple', 3200),
  'lamp-paris': fixed(iron, 165, 'topple', 8500),
  'lamp-wall': fixed(glass, 9, 'fracture', 23),
  'lamp-bishop': fixed(iron, 280, 'topple', 15000),
  'lamp-fernandina': fixed(iron, 138, 'topple', 7800),
  'lamp-magnolia': fixed(steel, 187, 'topple', 11000),
  'bench-slat': fixed(timber, 68, 'fracture', 470),
  'bench-iron': dynamic(iron, 92, 'topple', 165),
  'bench-stone': fixed(stone, 510, 'fracture', 12500),
  'bench-paris': fixed(timber, 118, 'fracture', 690),
  'bench-tiled': fixed(clay, 1340, 'fracture', 820),
  'bin-round': dynamic(timber, 36, 'topple', 54),
  'bin-wheelie': dynamic(plastic, 13.5, 'topple', 22),
  'bin-mesh': dynamic(steel, 14, 'dent', 69),
  'bin-bag': fixed(steel, 11, 'topple', 470),
  'bin-post': fixed(sheet, 22, 'topple', 720),
  'bin-litter': dynamic(iron, 86, 'topple', 136),
  'bin-dual': fixed(sheet, 74, 'dent', 175),
  'signal-eu': fixed(steel, 67, 'topple', 4500),
  'signal-us': fixed(steel, 390, 'topple', 24000),
  'signal-gb': fixed(steel, 62, 'topple', 4200),
  'signal-jp': fixed(steel, 246, 'topple', 15700),
  'signal-in': fixed(steel, 98, 'topple', 6300),
  'stop-shelter': fixed(glass, 630, 'fracture', 155),
  'stop-pole': fixed(steel, 28, 'topple', 1200),
  'stop-cabin': fixed(glass, 1780, 'fracture', 260),
  'postbox-gb': fixed(iron, 250, 'topple', 10300),
  'postbox-us': fixed(sheet, 73, 'dent', 225),
  'postbox-nl': fixed(sheet, 42, 'dent', 140),
  'postbox-de': fixed(sheet, 29, 'dent', 105),
  'postbox-fr': fixed(sheet, 34, 'dent', 110),
  'postbox-jp': fixed(sheet, 58, 'dent', 190),
  'postbox-in': fixed(iron, 145, 'topple', 5600),
  'postbox-it': fixed(sheet, 38, 'dent', 120),
  'postbox-es': fixed(iron, 182, 'topple', 7200),
  'phonebox-gb': fixed(glass, 750, 'fracture', 82),
  'phone-orelhao': fixed(plastic, 38, 'fracture', 240),
  'hydrant-us': fixed(iron, 117, 'topple', 8300),
  'hydrant-eu': fixed(iron, 86, 'topple', 6700),
  'morris-column': fixed(iron, 840, 'dent', 1950),
  'vending-jp': fixed(sheet, 465, 'dent', 380),
  'pole-wires': fixed(timber, 530, 'fracture', 32000),
  'bollard-amsterdam': fixed(iron, 53, 'topple', 3800),
  'bollard-steel': fixed(steel, 43, 'dent', 5200),
  'bollard-stone': fixed(stone, 325, 'fracture', 14600),
  'bollard-cannon': fixed(iron, 115, 'topple', 8900),
  'rack-bike': fixed(steel, 64, 'dent', 780),
  'dock-bike': fixed(steel, 204, 'dent', 1070),
  'charger-ebike': fixed(steel, 355, 'dent', 1320),

  // Café sets, portable stalls and carts are modelled as complete groups.
  'cafe-set': dynamic(timber, 24, 'topple', 46),
  'cafe-parasol': dynamic(fabric, 68, 'topple', 118),
  'table-stools': dynamic(plastic, 19, 'topple', 40),
  'tea-stools': dynamic(timber, 16, 'fracture', 113),
  'chair-plastic': dynamic(plastic, 13, 'topple', 19), // five chairs
  'chair-bolero': dynamic(timber, 67, 'fracture', 325),
  planter: dynamic(timber, 186, 'fracture', 540),
  'pots-olive': dynamic(clay, 68, 'fracture', 65),
  'pots-water': dynamic(clay, 92, 'fracture', 42),
  crates: dynamic(timber, 15, 'fracture', 68),
  'fruit-stall': dynamic(timber, 176, 'fracture', 420),
  'news-kiosk': fixed(steel, 1140, 'dent', 1400),
  'news-boxes': dynamic(sheet, 126, 'dent', 150),
  'kiosk-periptero': fixed(sheet, 880, 'dent', 920),
  'booth-lottery': fixed(glass, 326, 'fracture', 102),
  'tray-lottery': dynamic(timber, 11, 'topple', 14),
  'street-food': dynamic(sheet, 102, 'dent', 220),
  'stall-tacos': dynamic(sheet, 159, 'dent', 310),
  'stall-coco': dynamic(timber, 120, 'topple', 245),
  'stall-chai': dynamic(timber, 146, 'fracture', 380),
  'cart-simit': dynamic(glass, 88, 'fracture', 54),
  'cart-thela': dynamic(timber, 164, 'fracture', 490),

  // Road works, signage, services and loose street litter.
  cabinet: fixed(sheet, 158, 'dent', 295),
  'barrier-police': dynamic(steel, 42, 'topple', 62),
  'cones-bar': dynamic(rubber, 8.5, 'topple', 12),
  'steam-stack': dynamic(plastic, 53, 'topple', 93),
  'shed-scaffold': fixed(steel, 580, 'topple', 12800),
  'sign-traffic': fixed(steel, 19, 'topple', 880),
  'sign-street': fixed(steel, 16, 'topple', 690),
  'parking-meter': fixed(steel, 89, 'dent', 750),
  milestone: fixed(stone, 290, 'fracture', 10900),
  'mushroom-anwb': fixed(stone, 115, 'fracture', 4600),
  'mirror-traffic': fixed(glass, 24, 'fracture', 38),
  'flags-nobori': dynamic(fabric, 29, 'topple', 30),
  'beacon-belisha': fixed(steel, 31, 'topple', 1400),
  'papel-picado': fixed(fabric, .55, 'fracture', 4),
  'lanterns-red': fixed(steel, 44, 'topple', 2200),
  'pillar-container': fixed(steel, 350, 'dent', 1120),
  'container-glass': dynamic(plastic, 820, 'dent', 1350), // two partly filled bottle banks
  'bin-grit': dynamic(plastic, 370, 'dent', 550),
  'fountain-wallace': fixed(iron, 610, 'topple', 21500),
  'fountain-nasone': fixed(iron, 100, 'topple', 6800),
  'fountain-water': fixed(stone, 2300, 'fracture', 34000),
  'metro-entrance': fixed(iron, 3650, 'dent', 5200),
  'shrine-small': fixed(timber, 85, 'fracture', 560),
  'shrine-gr': fixed(stone, 270, 'fracture', 2100),
  'mailbox-villa': fixed(timber, 14, 'fracture', 340),
  'cat-house': dynamic(timber, 21, 'fracture', 98),
  'board-notice': fixed(glass, 155, 'fracture', 86),
  'uplight-palm': fixed(glass, 26, 'fracture', 130),
  'bags-kerb': dynamic(bag, 38, 'dent', 71),
  'bags-dumped': dynamic(bag, 9, 'dent', 18),
  'heap-corner': dynamic(bag, 54, 'dent', 102),
  'litter-loose': dynamic(sheet, .095, 'dent', .42),
  'heap-sand': fixed(stone, 2470, 'dent', 780),

  // Representative kerb weights. A bicycle frame bends well before the
  // bumper of a car at the same incident energy.
  hatch: transport(road, 1280, 620),
  sedan: transport(road, 1560, 805),
  suv: transport(road, 1880, 1060),
  estate: transport(road, 1650, 850),
  van: transport(road, 2370, 1150),
  pickup: transport(road, 2190, 1330),
  kei: transport(road, 910, 430),
  keitruck: transport(road, 830, 460),
  'city-ev': transport(road, 1380, 675),
  'truck-box': transport(road, 3850, 1550),
  'sprinter-ae': transport(road, 2940, 1310),
  'delivery-us': transport(road, 4930, 1850),
  'taxi-us': transport(road, 1770, 940),
  'taxi-gb': transport(road, 2120, 1150),
  'taxi-jp': transport(road, 1390, 705),
  'taxi-in': transport(road, 1050, 490),
  'taxi-de': transport(road, 1740, 920),
  'taxi-nl': transport(road, 1700, 880),
  'taxi-fr': transport(road, 1640, 835),
  'taxi-it': transport(road, 1370, 670),
  'taxi-es': transport(road, 1630, 825),
  'taxi-gr': transport(road, 1590, 820),
  'taxi-tr': transport(road, 1290, 615),
  'taxi-ae': transport(road, 1680, 870),
  'taxi-br': transport(road, 1280, 605),
  'taxi-mx': transport(road, 1240, 590),
  'taxi-th': transport(road, 1330, 635),
  'taxi-cn': transport(road, 1420, 680),
  'ambassador-in': transport(road, 1220, 740),
  'vocho-mx': transport(road, 810, 390),
  'tuktuk-in': transport(road, 365, 165),
  'tuktuk-th': transport(road, 485, 205),
  'rickshaw-in': transport(road, 68, 64),
  'songthaew-th': transport(road, 2430, 1280),
  'dolmus-tr': transport(road, 2820, 1230),
  'bus-city': transport(road, 11900, 3280),
  'bus-gb': transport(road, 12800, 3480),
  'bus-us': transport(road, 13100, 3550),
  'school-bus-us': transport(road, 9400, 2960),
  scooter: transport(road, 121, 82),
  motorbike: transport(road, 205, 143),
  'bike-dutch': transport(road, 19, 38),
  'bike-road': transport(road, 8.6, 22),
  'bike-share': transport(road, 24, 54),
  'bike-cargo': transport(road, 39, 61),

  // Approximate displacement mass. The contact material is the wetted hull,
  // including for glass-roofed boats; masts and roof height add little mass.
  'boat-sloop': transport(laminate, 1680, 670),
  'boat-canal': transport(hullSteel, 26800, 4300),
  'boat-house': transport(hullSteel, 52400, 8400),
  'boat-row': transport(hullWood, 108, 94),
  'boat-gondola': transport(hullWood, 350, 240),
  'boat-longtail': transport(hullWood, 1630, 870),
  'boat-dinghy': transport(laminate, 225, 148),
  'boat-narrow': transport(hullSteel, 15200, 5800),
  'boat-barge': transport(hullSteel, 65800, 12400),
  'boat-vaporetto': transport(hullSteel, 34200, 6150),
  'boat-topo': transport(hullWood, 2180, 1050),
  'boat-caique': transport(hullWood, 3250, 1540),
  'boat-fishing': transport(hullSteel, 8700, 3300),
  'boat-yacht': transport(laminate, 6750, 1680),
  'boat-bateau': transport(hullSteel, 72900, 10800),
  'boat-dhow': transport(hullWood, 37400, 7600),
  'boat-abra': transport(hullWood, 4160, 1760),
  'boat-trajinera': transport(hullWood, 2730, 1220),
  'boat-sampan': transport(hullWood, 790, 415),
  'boat-yakata': transport(hullWood, 16400, 3870),
  'boat-kettuvallam': transport(hullWood, 21600, 4580),
  'boat-shikara': transport(hullWood, 465, 280),

  // Green above-ground mass. Large spreading trees have substantial branch
  // mass; palms and poplars carry most of theirs in the stem.
  'tree:linden': fixed(bark, 1290, 'topple', 58000),
  'tree:elm': fixed(bark, 2440, 'topple', 104000),
  'tree:plane': fixed(bark, 3210, 'topple', 152000),
  'tree:maple': fixed(bark, 1450, 'topple', 72000),
  'tree:birch': fixed(bark, 510, 'topple', 19000),
  'tree:cherry': fixed(bark, 490, 'topple', 21500),
  'tree:ginkgo': fixed(bark, 1030, 'topple', 47000),
  'tree:olive': fixed(bark, 575, 'topple', 32000),
  'tree:orange': fixed(bark, 132, 'topple', 5600),
  'tree:jacaranda': fixed(bark, 1170, 'topple', 46500),
  'tree:banyan': fixed(bark, 9700, 'fracture', 295000),
  'tree:acacia': fixed(bark, 1040, 'topple', 53500),
  'tree:poplar': fixed(bark, 1670, 'topple', 68000),
  'tree:pine': fixed(bark, 1310, 'topple', 57000),
  'tree:spruce': fixed(bark, 1080, 'topple', 43200),
  'tree:cypress': fixed(bark, 405, 'topple', 16500),
  'tree:palm': fixed(bark, 640, 'topple', 23800),
  'tree:palm-royal': fixed(bark, 1350, 'topple', 52000),
  'tree:palm-date': fixed(bark, 1580, 'topple', 59500),
  'tree:palm-fan': fixed(bark, 940, 'topple', 34600),
  'tree:horse-chestnut': fixed(bark, 2590, 'topple', 108000),
  'tree:oak': fixed(bark, 3710, 'topple', 198000),
  'tree:beech': fixed(bark, 3480, 'topple', 161000),
  'tree:zelkova': fixed(bark, 1220, 'topple', 64000),
  'tree:live-oak': fixed(bark, 8040, 'topple', 375000),
  'tree:neem': fixed(bark, 1430, 'topple', 69200),
  'tree:gulmohar': fixed(bark, 1650, 'topple', 62000),
  'tree:ipe': fixed(bark, 1070, 'topple', 71000),
  'tree:plumeria': fixed(bark, 166, 'fracture', 3700),
  'tree:eucalyptus': fixed(bark, 2010, 'topple', 97000),
  'tree:pine-umbrella': fixed(bark, 2190, 'topple', 89000),
  'tree:pine-japanese': fixed(bark, 290, 'topple', 13800),
  'tree:saguaro': fixed(foliage, 990, 'topple', 9200),
  'tree:bamboo': fixed(timber, 195, 'fracture', 2600),
  'tree:banana': fixed(foliage, 74, 'topple', 740),
  'tree:oleander': fixed(foliage, 46, 'dent', 360),
  'tree:bougainvillea': fixed(foliage, 61, 'dent', 510),

  // Rooted foliage crushes. Window boxes are wall-mounted; loose pots
  // include damp soil, which dominates their mass.
  hedge: fixed(foliage, 19, 'dent', 185),
  'hedge-low': fixed(foliage, 8, 'dent', 72),
  'hedge-tall': fixed(foliage, 38, 'dent', 350),
  shrub: fixed(foliage, 23, 'dent', 160),
  'shrub-loose': fixed(foliage, 20, 'dent', 112),
  'shrub-flower': fixed(foliage, 17, 'dent', 106),
  topiary: fixed(foliage, 12, 'dent', 119),
  'bed-red': fixed(foliage, 4.2, 'dent', 23),
  'bed-white': fixed(foliage, 3.8, 'dent', 19),
  'bed-gold': fixed(foliage, 4.1, 'dent', 21),
  'bed-blue': fixed(foliage, 4.6, 'dent', 28),
  'bed-mixed': fixed(foliage, 4.4, 'dent', 22),
  'bed-green': fixed(foliage, 7.3, 'dent', 41),
  'box-red': fixed(timber, 27, 'fracture', 130),
  'box-white': fixed(timber, 26, 'fracture', 125),
  'box-mixed': fixed(timber, 28, 'fracture', 135),
  ivy: fixed(foliage, 11, 'dent', 62),
  'ivy-top': fixed(foliage, 7, 'dent', 43),
  'bougainvillea-wall': fixed(foliage, 29, 'dent', 148),
  reeds: fixed(foliage, 6, 'dent', 35),
  'pot-olive': dynamic(clay, 46, 'fracture', 68),
  'pot-topiary': dynamic(sheet, 55, 'dent', 134),
  'pot-cypress': dynamic(clay, 38, 'fracture', 56),
  'pot-flowers': dynamic(clay, 19, 'fracture', 23),
  'pot-fern': dynamic(clay, 17, 'fracture', 21),
  'pot-hosta': dynamic(clay, 23, 'fracture', 29),

  // Animation owns the pose of every animal, including stationary models.
  dog: living(10.5),
  'dog-husky': living(24),
  'dog-pug': living(7.5),
  cow: living(580),
  'cow-spotted': living(650),
  bull: living(940),
  horse: living(515),
  'horse-white': living(515),
  donkey: living(225),
  deer: living(74),
  stag: living(185),
  fox: living(6.7),
  wolf: living(43),
  alpaca: living(66),
  llama: living(142),
  sheep: living(72),
  pig: living(168),
  zebra: living(337),
  goat: living(49),
  cat: living(4.3),
  squirrel: living(.34),
  chicken: living(2.2),
  pigeon: living(.33),
  crow: living(.51),
  sparrow: living(.028),
  parakeet: living(.118),
  gull: living(.96),
  heron: living(1.7),
  swan: living(10.8),
  duck: living(1.12),
  cormorant: living(2.6),
  pelican: living(6.4),

  // Detailed models sometimes contain a different number of objects from
  // the street set (e.g. one chair versus a stack, several cans or hydrants).
  armchair: dynamic(fabric, 27, 'topple', 64),
  'table-garden': dynamic(timber, 21, 'fracture', 128),
  'garbage-bag': dynamic(bag, 8, 'dent', 17),
  'lamp-lantern': fixed(iron, 103, 'topple', 5900),
  'lamp-lantern-low': fixed(iron, 52, 'topple', 2750),
  'bench-painted': dynamic(timber, 24, 'fracture', 194),
  'chair-monobloc': dynamic(plastic, 2.6, 'topple', 4.5),
  'utility-box': fixed(sheet, 48, 'dent', 165),
  'crate-chest': dynamic(timber, 22, 'fracture', 172),
  'car-covered': transport(road, 1340, 670),
  'barrier-concrete': dynamic(stone, 890, 'fracture', 25800),
  'wine-bottles': dynamic(glass, 7.5, 'fracture', 5.5),
  'trash-can-metal': dynamic(sheet, 19, 'dent', 46),
  'hydrant-worn': fixed(iron, 205, 'topple', 9600),
  payphone: fixed(steel, 32, 'dent', 270),
  'pot-plant': dynamic(clay, 14, 'fracture', 18),
  'bench-modular': fixed(timber, 162, 'fracture', 720),

  // Landmarks: approximate mass of the represented structure. Thresholds
  // refer to damage to the exposed masonry, frame or cladding at the impact.
  'taj-mahal': fixed(stone, 180e6, 'fracture', 31e6),
  'golden-temple': fixed(stone, 6.8e6, 'fracture', 3.6e6),
  'brihadisvara-temple': fixed(stone, 130e6, 'fracture', 41e6),
  'meenakshi-gopuram': fixed(stone, 25e6, 'fracture', 6.9e6),
  'qutub-minar': fixed(stone, 9.2e6, 'fracture', 5.3e6),
  'india-gate': fixed(stone, 19e6, 'fracture', 12e6),
  'gateway-of-india': fixed(stone, 16e6, 'fracture', 14e6),
  charminar: fixed(stone, 15.4e6, 'fracture', 6.7e6),
  'hawa-mahal': fixed(stone, 4.1e6, 'fracture', 1.8e6),
  'lotus-temple': fixed(stone, 25e6, 'fracture', 8.6e6),
  'angkor-wat': fixed(stone, 760e6, 'fracture', 39e6),
  borobudur: fixed(stone, 155e6, 'fracture', 44e6),
  'temple-of-heaven': fixed(timber, 2.3e6, 'fracture', 2.5e6),
  'great-wall': fixed(stone, 32e6, 'fracture', 13e6),
  'golden-pavilion': fixed(timber, 460000, 'fracture', 660000),
  'itsukushima-gate': fixed(timber, 60000, 'topple', 360000),
  'wat-arun': fixed(clay, 68e6, 'fracture', 4.8e6),
  'shwedagon-pagoda': fixed(stone, 290e6, 'fracture', 28e6),
  'hagia-sophia': fixed(stone, 121e6, 'fracture', 22e6),
  stonehenge: fixed(stone, 1800000, 'fracture', 2.1e6),
  'big-ben': fixed(stone, 8.7e6, 'fracture', 5.6e6),
  'tower-bridge': fixed(steel, 49e6, 'dent', 9.5e6),
  'eiffel-tower': fixed(iron, 10.1e6, 'dent', 5.7e6),
  'arc-de-triomphe': fixed(stone, 50e6, 'fracture', 21e6),
  colosseum: fixed(stone, 225e6, 'fracture', 15e6),
  'leaning-tower': fixed(stone, 14.5e6, 'fracture', 7.4e6),
  parthenon: fixed(stone, 20e6, 'fracture', 8.5e6),
  'brandenburg-gate': fixed(stone, 12e6, 'fracture', 6.5e6),
  'saint-basils-cathedral': fixed(stone, 31e6, 'fracture', 11e6),
  'great-pyramid': fixed(stone, 5.75e9, 'fracture', 108e6),
  'pyramid-of-khafre': fixed(stone, 4.88e9, 'fracture', 98e6),
  'great-sphinx': fixed(stone, 20e6, 'fracture', 16e6),
  'djenne-mosque': fixed(stone, 19e6, 'fracture', 1.2e6),
  'petra-treasury': fixed(stone, 172e6, 'fracture', 20e6),
  'burj-khalifa': fixed(glass, 500e6, 'fracture', 1.1e6),
  'statue-of-liberty': fixed(sheet, 27.2e6, 'dent', 520000),
  'golden-gate-bridge': fixed(steel, 804e6, 'dent', 37e6),
  'chichen-itza-pyramid': fixed(stone, 69e6, 'fracture', 23e6),
  'christ-the-redeemer': fixed(stone, 1145000, 'fracture', 940000),
  'sydney-opera-house': fixed(stone, 161e6, 'fracture', 17e6),
  moai: fixed(stone, 16500, 'fracture', 172000),
  'moai-row': fixed(stone, 1720000, 'fracture', 870000),

  // Nominal structure masses and contact materials from attractions.json.
  // As above, the damage energy is for a local impact, even on large towers.
  'tokyo-tower': fixed(steel, 4e6, 'dent', 3.2e6),
  'tokyo-skytree': fixed(steel, 41e6, 'dent', 9.6e6),
  'taipei-101': fixed(steel, 700e6, 'dent', 5.2e6),
  'petronas-twin-towers': fixed(steel, 600e6, 'dent', 4.8e6),
  'oriental-pearl-tower': fixed(stone, 120e6, 'fracture', 17e6),
  'canton-tower': fixed(steel, 100e6, 'dent', 7.3e6),
  'osaka-castle': fixed(stone, 52e6, 'fracture', 14e6),
  'himeji-castle': fixed(stone, 42e6, 'fracture', 11e6),
  'toji-pagoda': fixed(stone, 3.2e6, 'fracture', 1.7e6),
  sungnyemun: fixed(stone, 12.7e6, 'fracture', 8.2e6),
  tiananmen: fixed(stone, 69e6, 'fracture', 16e6),
  'marina-bay-sands': fixed(stone, 600e6, 'fracture', 28e6),

  'mysore-palace': fixed(stone, 135e6, 'fracture', 12e6),
  'vidhana-soudha': fixed(stone, 295e6, 'fracture', 24e6),
  'humayuns-tomb': fixed(stone, 196e6, 'fracture', 32e6),
  'sanchi-stupa': fixed(stone, 36e6, 'fracture', 14e6),
  'boudhanath-stupa': fixed(stone, 86e6, 'fracture', 18e6),
  'national-martyrs-memorial': fixed(stone, 9.3e6, 'fracture', 4.7e6),
  'burj-al-arab': fixed(steel, 250e6, 'dent', 6.4e6),
  'kuwait-towers': fixed(stone, 42e6, 'fracture', 11e6),
  'sheikh-zayed-mosque': fixed(stone, 520e6, 'fracture', 27e6),
  'blue-mosque': fixed(stone, 178e6, 'fracture', 21e6),
  'azadi-tower': fixed(stone, 16e6, 'fracture', 8.8e6),
  'ulugh-beg-madrasa': fixed(stone, 82e6, 'fracture', 9.5e6),

  'notre-dame': fixed(stone, 200e6, 'fracture', 19e6),
  'louvre-pyramid': fixed(steel, 200000, 'dent', 160000),
  atomium: fixed(steel, 2.4e6, 'dent', 1.5e6),
  'st-pauls-cathedral': fixed(stone, 146e6, 'fracture', 23e6),
  'the-shard': fixed(steel, 500e6, 'dent', 3.6e6),
  'london-eye': fixed(steel, 2.1e6, 'dent', 2.3e6),
  'puerta-de-alcala': fixed(stone, 6.8e6, 'fracture', 5.4e6),
  'belem-tower': fixed(stone, 15.5e6, 'fracture', 8.6e6),
  'sagrada-familia': fixed(stone, 290e6, 'fracture', 17e6),
  'st-marks-campanile': fixed(stone, 11.8e6, 'fracture', 6.3e6),
  pantheon: fixed(stone, 142e6, 'fracture', 25e6),
  'florence-cathedral': fixed(stone, 217e6, 'fracture', 21e6),
  'berlin-tv-tower': fixed(stone, 31e6, 'fracture', 12e6),
  'victory-column': fixed(stone, 9.6e6, 'fracture', 6.2e6),
  'st-stephens-cathedral': fixed(stone, 112e6, 'fracture', 13e6),
  'hungarian-parliament': fixed(stone, 440e6, 'fracture', 23e6),
  'stockholm-city-hall': fixed(stone, 136e6, 'fracture', 12e6),
  'round-tower': fixed(stone, 9.8e6, 'fracture', 5.4e6),

  'empire-state-building': fixed(steel, 331e6, 'dent', 12e6),
  'chrysler-building': fixed(steel, 150e6, 'dent', 8.7e6),
  'cn-tower': fixed(stone, 117910000, 'fracture', 26e6),
  'space-needle': fixed(steel, 8660000, 'dent', 4.1e6),
  'washington-monument': fixed(stone, 81641000, 'fracture', 24e6),
  'lincoln-memorial': fixed(stone, 34.4e6, 'fracture', 13e6),
  'buenos-aires-obelisk': fixed(stone, 1.7e6, 'fracture', 2.8e6),
  'monument-to-the-revolution': fixed(stone, 24.5e6, 'fracture', 11e6),
  'brasilia-cathedral': fixed(stone, 7.2e6, 'fracture', 3.8e6),
  'gran-torre-santiago': fixed(steel, 240e6, 'dent', 4.3e6),
  'huaca-pucllana': fixed(stone, 350e6, 'fracture', 6.4e6),
  'tikal-temple-i': fixed(stone, 66e6, 'fracture', 19e6),
  'cairo-tower': fixed(stone, 25e6, 'fracture', 8.8e6),
  'hassan-ii-mosque': fixed(stone, 360e6, 'fracture', 22e6),
  'kenyatta-convention-centre': fixed(stone, 69e6, 'fracture', 12e6),
  'auckland-sky-tower': fixed(stone, 21e6, 'fracture', 8.4e6),
}

const people = new Set(['person', 'people', 'human', 'actor', 'character'])
const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

function nominal({ id, kind, size }) {
  // Actors can have the same names as props, even ones made of organic material.
  if (people.has(kind)) {
    const height = positive(size?.[1], 1.75)
    return living(clamp(72 * (height / 1.75) ** 3, 3, 220))
  }
  if (typeof id === 'string' && Object.hasOwn(profiles, id)) {
    const p = profiles[id]
    if (kind !== 'animal' || p.response === 'none') return p
  }

  // Only custom entries use bulk density estimates. A model's bounding box can
  // include a lot of empty space; keep unclassified props movable and intact.
  const volume = positive(size?.[0], .5) * positive(size?.[1], .5) * positive(size?.[2], .5)
  const mass = density => clamp(volume * density, .01, 1e9)
  switch (kind) {
    case 'animal': return living(mass(180))
    case 'vehicle': return transport(road, mass(100), mass(100) * .5)
    case 'boat': return transport(laminate, mass(50), mass(50) * .36)
    case 'tree': return fixed(bark, mass(2), 'topple', 45 * mass(2) + 10)
    case 'landmark': return fixed(stone, mass(300), 'fracture', .55 * mass(300) + 100)
    case 'plant': return fixed(foliage, mass(8), 'dent', 5 * mass(8) + 1)
    default: return dynamic(timber, mass(80), 'none', 8 * mass(80))
  }
}

/**
 * Fresh contact and damage settings for one instance. `entry.size` is in
 * unscaled metres; `base` is a placement offset and has no effect on mass.
 * For geometrically similar bodies, crack area scales as s², plastic work
 * and anchor failure as s³, and the potential barrier to tipping as m g h.
 */
export function physicsProfile(entry, scale = 1) {
  const p = nominal(entry ?? {}), s = positive(scale, 1)
  const power = p.response === 'fracture' ? 2 : p.response === 'topple' && p.mode === 'dynamic' ? 4 : 3
  const mass = clamp(p.mass * s ** 3, 1e-6, 1e15)
  const threshold = p.response === 'none' && p.mode === 'kinematic' ? p.threshold : clamp(p.threshold * s ** power, 1e-8, 1e18)
  return { ...p, mass, threshold }
}
