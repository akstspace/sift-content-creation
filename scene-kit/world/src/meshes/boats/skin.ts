import * as THREE from 'three'
import type { Look } from '../vehicles/form'
import { coat } from '../vehicles/coat'
import { SWELL, swellUniforms } from '../../world/swell'

/**
 * What makes a painted body a boat: it rocks on the water while its lines stay tied to the quay, the water has left its
 * marks on the hull, and it carries a name, a number and a flag that belong to the country. Drawn with one small picture.
 */

/* ------------------------------------------------------------------- lettering */

const NAMES: Record<string, string[]> = {
  nl: ['Zeemeeuw', 'De Hoop', 'Neeltje Jacoba', 'Waterlelie', 'Anna Maria', 'Twee Gebroeders', 'Noorderzon', 'Vrouwe Cornelia', 'Zonnebloem', 'Tijdgeest', 'Avontuur', 'Lieve Lotte', 'Jonge Jan', 'IJsvogel', 'Albatros', 'Morgenster'],
  gb: ['Kingfisher', 'Dragonfly', 'Serendipity', 'Merry Wren', 'Lady Grace', 'Moonraker', 'Second Wind', 'Willow', 'Marigold', "Otter's Rest", 'Wandering Duck', 'Blue Heron', 'Sea Spray', 'Rosie May', 'Tranquility', 'Bluebell'],
  us: ['Sea Breeze', 'Miss Annie', 'Reel Time', 'Liberty', 'Knot Working', 'Blue Heron', 'Second Wind', 'Osprey', 'Lucky Strike', 'Serenity', 'Island Girl', 'Pelican', 'Dolly B', 'Northern Star', 'Grace', 'Old Salt'],
  fr: ['Belle Étoile', "L'Hirondelle", 'Marie-Louise', 'Saint-Nicolas', 'Le Goéland', 'Bonne Brise', 'La Sirène', 'Petit Prince', 'Ondine', 'Vent du Sud', 'Margaux', "L'Escapade", 'Cormoran', 'Aurore', 'Notre-Dame', 'La Mouette'],
  de: ['Lorelei', 'Seeadler', 'Möwe', 'Nixe', 'Anneliese', 'Freiheit', 'Seestern', 'Hansa', 'Sonnenschein', 'Wellenreiter', 'Undine', 'Käpt’n Hein', 'Albatros', 'Marlene', 'Fortuna', 'Eisvogel'],
  it: ['San Marco', 'Stella Maris', 'Santa Lucia', 'Nonna Rosa', 'Bella Marina', 'Sirena', 'San Giorgio', 'Gabbiano', 'Marietta', 'La Serenissima', 'Fiammetta', 'Vento', 'Madonna della Salute', 'Gigia', 'Aurora', 'Delfino'],
  es: ['Virgen del Carmen', 'La Gaviota', 'Santa Marta', 'Mi Lola', 'Nuevo Amanecer', 'Estrella', 'San Telmo', 'Marinera', 'Tres Hermanos', 'Brisa', 'Pepita', 'Delfín', 'Rocío', 'El Faro', 'Carmela', 'Sol y Mar'],
  br: ['São Pedro', 'Iemanjá', 'Estrela do Mar', 'Dona Rosa', 'Boa Sorte', 'Gaivota', 'Vento Norte', 'Santa Maria', 'Marisol', 'Dois Irmãos', 'Nova Vida', 'Pérola', 'Maré Alta', 'Luar', 'Beija-Flor', 'Bom Jesus'],
  gr: ['ΑΓΙΟΣ ΝΙΚΟΛΑΟΣ', 'ΕΛΕΝΗ', 'ΠΑΝΑΓΙΑ', 'ΓΛΑΡΟΣ', 'ΜΑΡΙΑ', 'ΠΟΣΕΙΔΩΝ', 'ΕΥΑΓΓΕΛΙΣΤΡΙΑ', 'ΑΙΓΑΙΟ', 'ΚΑΤΕΡΙΝΑ', 'ΔΕΛΦΙΝΙ', 'ΓΟΡΓΟΝΑ', 'ΑΝΑΣΤΑΣΙΑ', 'ΑΓ. ΓΕΩΡΓΙΟΣ', 'ΣΟΦΙΑ', 'ΝΕΡΑΪΔΑ', 'ΕΙΡΗΝΗ'],
  tr: ['KARDEŞLER', 'MARTI', 'YUNUS', 'DENİZ KIZI', 'BOĞAZİÇİ', 'KAPTAN ALİ', 'EMİNE', 'RÜZGAR', 'POYRAZ', 'BEREKET', 'İNCİ', 'SEVDA', 'MAVİ', 'HAYIRLI İŞLER', 'UMUT', 'YILDIZ'],
  in: ['जय माँ गंगे', 'Ganga Devi', 'गंगा', 'Lake Queen', 'Lakshmi', 'जय श्री राम', 'Saraswati', 'Sea Pearl', 'राधा', 'Kerala Breeze', 'Moon Star', 'लक्ष्मी', 'Lotus', 'Golden Tulip', 'ॐ नमः शिवाय', 'Paradise'],
  th: ['โชคดี', 'แม่ย่านาง', 'นำโชค', 'พรทวี', 'มารวย', 'เจ้าพระยา', 'สมบูรณ์', 'ศรีสุข', 'ทองดี', 'ร่มเย็น', 'รุ่งเรือง', 'พรพระ', 'นาวา', 'มั่งมี', 'สายชล', 'บุญมา'],
  jp: ['幸丸', '第八海幸丸', '大漁丸', '第三栄丸', '日の出丸', '隅田丸', '弁天丸', '宝丸', '千代丸', '第二明神丸', '春風', '福寿丸', '都丸', '海神丸', '祥栄丸', '花火丸'],
  cn: ['顺风', '平安', '福星', '江南', '永顺', '同兴', '水乡', '一帆风顺', '长乐', '金龙', '和顺', '月湖', '兴隆', '太平', '清波', '如意'],
  ae: ['الخليج', 'النور', 'البركة', 'السلام', 'لؤلؤة', 'فتح الخير', 'البحر', 'سهيل', 'الظبي', 'نجمة', 'الريم', 'المرجان', 'الوصل', 'دلما', 'الشراع', 'موزة'],
  mx: ['LUPITA', 'MARGARITA', 'VIVA MI AMOR', 'MARIA ELENA', 'XOCHITL', 'LA LLORONA', 'ADELITA', 'ESPERANZA', 'ROSITA', 'CARMELITA', 'CIELITO LINDO', 'FRIDA', 'GUADALUPE', 'DOLORES', 'VIVA MEXICO', 'PALOMA'],
}
const LETTERS: Record<string, string> = { nl: 'AM GO EH VL', gb: 'LT PZ FH BM', fr: 'LR CC MA GV', it: 'VE NA GE CI', es: 'BA MA SE GI', gr: 'NΠ ΠΕ ΛΣ', tr: 'IST BDR', de: 'HF SC NC', in: 'KL WB MH', jp: 'TK3 KN2 CB3', th: 'กท ภก', us: 'NY CF FL MC', br: 'RJ BA', ae: 'DXB AD', mx: 'XO CDMX', cn: '浙 苏 沪' }
/** Stripes of the flags: v upright, h lying */
const FLAGS: Record<string, [way: 'v' | 'h', ...colours: string[]]> = {
  nl: ['h', '#ae1c28', '#fff', '#21468b'], fr: ['v', '#002395', '#fff', '#ed2939'], it: ['v', '#009246', '#fff', '#ce2b37'], de: ['h', '#111', '#d00', '#fc0'], es: ['h', '#aa151b', '#f1bf00', '#f1bf00', '#aa151b'], th: ['h', '#a51931', '#f4f5f8', '#2d2a4a', '#2d2a4a', '#f4f5f8', '#a51931'],
  in: ['h', '#f93', '#fff', '#138808'], mx: ['v', '#006847', '#fff', '#ce1126'], ae: ['h', '#00732f', '#fff', '#111'], gr: ['h', '#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf', '#fff', '#0d5eaf'], us: ['h', ...Array.from({ length: 13 }, (_, i) => (i % 2 ? '#fff' : '#b22234'))],
}
/** Can this machine write it? Without a font for a script every letter is the same empty box. */
function legible(text: string) {
  const c = document.createElement('canvas'); c.width = 48; c.height = 24
  const g = c.getContext('2d', { willReadFrequently: true })!, pic = (t: string) => { g.clearRect(0, 0, 48, 24); g.font = '18px sans-serif'; g.fillText(t, 2, 19); return g.getImageData(0, 0, 48, 24).data.join() }
  const [a, b] = [...text.replace(/[\s.]/g, '')]
  return pic(a) !== pic('\u{10FFFD}') && pic(a) !== pic(b)
}
/** Latin letters for where the font is missing */
const LATIN: Record<string, string[]> = { in: ['Ganga Devi', 'Lake Queen', 'Lakshmi', 'Saraswati', 'Sea Pearl', 'Kerala Breeze', 'Lotus', 'Golden Tulip'], th: ['Chok Dee', 'Mae Ya Nang', 'Nam Chok', 'Siam', 'Sri Suk', 'Bun Ma'], jp: ['Miyuki Maru', 'Sumida Maru', 'Takara Maru', 'Hinode Maru', 'Benten Maru', 'Chiyo Maru'], cn: ['Shun Feng', 'Ping An', 'Jiang Nan', 'Chang Le', 'Jin Long', 'Ru Yi'], ae: ['Al Khaleej', 'Al Noor', 'Al Baraka', 'Fateh Al Khair', 'Suhail', 'Al Reem'] }
const W = 512, ROW = 32, H = ROW * 20
const art = { value: null as THREE.Texture | null }
let place = ''
/** Country code, two letters: which names and flag the boats carry. */
export function setBoatPlace(code: string) {
  code = code.toLowerCase()
  if (code === place || typeof document === 'undefined') return
  place = code
  const c = (art.value?.image as HTMLCanvasElement | undefined) ?? Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d')!
  g.clearRect(0, 0, W, H)
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'
  const script = ['gb', 'us', 'fr', 'nl', 'it'].includes(code)
  let names = NAMES[code] ?? NAMES.gb
  if (LATIN[code] && !legible(names[0])) names = Array.from({ length: 16 }, (_, i) => LATIN[code][i % LATIN[code].length])
  names.forEach((n, i) => { g.font = script && i % 3 ? 'italic 25px Georgia, "Times New Roman", serif' : '600 23px "Trebuchet MS", "Noto Sans", "Noto Sans CJK JP", sans-serif'; g.fillText(n, W / 2, (i + 0.54) * ROW, W - 12) })
  // Below the names: the flag on the left, numbers on the right
  const fy = ROW * 16, fw = 192, fh = 128, f = FLAGS[code] ?? ['h', '#a83227'], n = f.length - 1
  for (let i = 0; i < n; i++) { g.fillStyle = f[i + 1]; f[0] === 'v' ? g.fillRect((i * fw) / n, fy, fw / n + 1, fh) : g.fillRect(0, fy + (i * fh) / n, fw, fh / n + 1) }
  if (code === 'gb') { g.fillStyle = '#c8102e'; g.fillRect(0, fy, fw, fh); g.fillStyle = '#012169'; g.fillRect(0, fy, 96, 64); for (const [s, w] of [['#fff', 14], ['#c8102e', 6]] as const) { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.save(); g.rect(0, fy, 96, 64); g.clip(); g.beginPath(); for (const [a, b, d, e] of [[0, 0, 96, 64], [96, 0, 0, 64]]) { g.moveTo(a, fy + b); g.lineTo(d, fy + e) } g.stroke(); g.lineWidth = w * 1.5; g.beginPath(); g.moveTo(48, fy); g.lineTo(48, fy + 64); g.moveTo(0, fy + 32); g.lineTo(96, fy + 32); g.stroke(); g.restore() } }
  const dot = (x: number, y: number, r: number, s: string) => { g.fillStyle = s; g.beginPath(); g.arc(x, fy + y, r, 0, 7); g.fill() }
  if (code === 'jp') { g.fillStyle = '#fff'; g.fillRect(0, fy, fw, fh); dot(96, 64, 38, '#bc002d') }
  if (code === 'tr') { g.fillStyle = '#e30a17'; g.fillRect(0, fy, fw, fh); dot(74, 64, 32, '#fff'); dot(82, 64, 26, '#e30a17'); dot(112, 64, 9, '#fff') }
  if (code === 'cn') { g.fillStyle = '#de2910'; g.fillRect(0, fy, fw, fh); dot(36, 36, 13, '#ffde00'); for (const [x, y] of [[66, 14], [78, 28], [78, 48], [66, 60]]) dot(x, y, 4.5, '#ffde00') }
  if (code === 'br') { g.fillStyle = '#009b3a'; g.fillRect(0, fy, fw, fh); g.fillStyle = '#fedf00'; g.beginPath(); g.moveTo(16, fy + 64); g.lineTo(96, fy + 12); g.lineTo(176, fy + 64); g.lineTo(96, fy + 116); g.fill(); dot(96, 64, 28, '#002776') }
  if (code === 'gr') { g.fillStyle = '#0d5eaf'; g.fillRect(0, fy, 71, 71); g.fillStyle = '#fff'; g.fillRect(28, fy, 15, 71); g.fillRect(0, fy + 28, 71, 15) }
  if (code === 'us') { g.fillStyle = '#3c3b6e'; g.fillRect(0, fy, 77, 69); for (let i = 0; i < 30; i++) dot(8 + (i % 6) * 12.4, 9 + Math.floor(i / 6) * 13, 2.6, '#fff') }
  if (code === 'in') { g.strokeStyle = '#000080'; g.lineWidth = 3; g.beginPath(); g.arc(96, fy + 64, 17, 0, 7); g.stroke(); dot(96, 64, 4, '#000080') }
  if (code === 'ae') { g.fillStyle = '#e00'; g.fillRect(0, fy, 48, fh) }
  const codes = (/[^\x00-\xff]/.test(LETTERS[code] ?? '') && names !== NAMES[code] ? 'BKK' : LETTERS[code] ?? 'LT PZ').split(' ')
  g.fillStyle = '#fff'; g.font = '700 27px "Arial Narrow", Arial, "Noto Sans", sans-serif'
  for (let i = 0; i < 4; i++) g.fillText(`${codes[i % codes.length]} ${[482, 127, 1036, 59][i]}`, 200 + 156, fy + (i + 0.54) * ROW, 300)
  if (!art.value) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; art.value = t } else art.value.needsUpdate = true
}

/** Looks for a sheet with uv 0..1 that shows a name, the flag or a number. `color` is the tone: white, dark or gold letters. */
const mark = (rough: number) => (color = 0xffffff): Look => ({ fx: 'plate', rough, color })
export const NAME = mark(0.51), FLAG = mark(0.52), NUMBER = mark(0.53)
const MARKS = [0.51, 0.52, 0.53].map(Math.fround), STRAW_MARK = Math.fround(0.54)
/** Thatch or palm matting: stalks that run down the slope. */
export const thatch = (color: number, ao = 1): Look => ({ fx: 'cloth', rough: 0.54, color, ao })

/* -------------------------------------------------------------------- material */

/**
 * Adds what the shader needs to a finished geometry: how much each point goes along when the boat rocks (0 at the quay),
 * how much it is washed by the water, and where it is on a name or flag. `gap` is the distance between hull and quay.
 */
export function launch(g: THREE.BufferGeometry, long: number, wide: number, gap: number, lively = 1, wash = 1.3) {
  const p = g.attributes.position, n = g.attributes.normal, s = g.attributes.surf, c = g.attributes.color, N = p.count, o = new Uint8Array(N * 4)
  const cl = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)))
  for (let i = 0; i < N; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = s.getX(i) === -7 ? MARKS.indexOf(Math.fround(s.getY(i))) : -1
    o[i * 4] = cl(lively * (1 - (x - wide / 2) / gap))
    // Outside of the hull: looks away from the middle, or ahead or astern at the ends
    const e = (Math.abs(z) / long - 0.4) * 12, out = Math.max(n.getX(i) * Math.sign(x) * Math.min(1, Math.abs(x) * 12), n.getZ(i) * Math.sign(z) * Math.min(1, Math.max(0, e)), -n.getY(i) * 0.8)
    o[i * 4 + 1] = y < wash ? cl(out * 2.2) : 0
    if (s.getX(i) === -5 && Math.fround(s.getY(i)) === STRAW_MARK) { s.setX(i, -23); s.setY(i, 0.95) }
    if (m < 0) continue
    const tone = c.getZ(i)
    o[i * 4 + 2] = cl(c.getX(i)); o[i * 4 + 3] = cl(c.getY(i))
    s.setX(i, -20 - m); s.setY(i, m === 1 ? 0.85 : 0.35)
    if (m === 1) c.setXYZ(i, 0.4, 0.03, 0.02); else if (tone > 0.75) c.setXYZ(i, 0.8, 0.79, 0.74); else if (tone > 0.2) c.setXYZ(i, 0.6, 0.36, 0.09); else c.setXYZ(i, 0.015, 0.016, 0.02)
  }
  g.setAttribute('tide', new THREE.BufferAttribute(o, 4, true))
  return g
}

/** `coat` for things that float. Needs geometries from `launch`. */
export const hullCoat = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, depthWrite: true, premultipliedAlpha: true })
hullCoat.onBeforeCompile = (s, gl) => {
  coat.onBeforeCompile(s, gl)
  setBoatPlace(place || 'nl')
  s.uniforms.uArt = art
  Object.assign(s.uniforms, swellUniforms)
  const v = s.vertexShader
  s.vertexShader = v.replace('#include <common>', `#include <common>\n${SWELL}\nattribute vec4 tide; varying vec4 vTide;`)
    // Sample one tangent plane per mooring. The quay end of each line
    // stays pinned. Attenuate angular response along a long keel.
    .replace('#include <project_vertex>', `{
        // A studio model or a physics body already owns its world transform.
        // Only moorings packed below street level get the ambient motion.
        #ifdef USE_INSTANCING
          if (vPose.z < -.5) {
            vec3 wave = swellAt((modelMatrix * instanceMatrix[3]).xz);
            float roll = clamp(dot(wave.xy,vec2(vPose.y,-vPose.x)) * .42,-.038,.038);
            float pitch = clamp(-dot(wave.xy,vPose.xy) * .12,-.009,.009);
            transformed += tide.x * vec3(-transformed.y * roll, transformed.x * roll - transformed.z * pitch + wave.z, transformed.y * pitch);
          }
        #endif
        vTide = tide;
      }
      #include <project_vertex>`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uArt; varying vec4 vTide;')
    .replace('diffuseColor = vec4(cb, cAlpha);', /* glsl */ `
      if (fx == -23) {
        float down = abs(vOp.x) + vOp.y, far_ = smoothstep(.003, .02, cw), s1 = texture2D(uNoise, vec2(vOp.z * 5.3, down * .22)).a, s2 = texture2D(uNoise, vec2(vOp.z * 1.9 + .3, down * .35)).g, s3 = texture2D(uNoise, vec2(vOp.z, down) * .23 + cSeed).r;
        cb *= mix((.35 + 1.25 * s1) * (.55 + .9 * s2), .95, far_ * .7) * (.7 + .6 * s3); slope = vec2(0., (s1 - .5) * .9 * (1. - far_)); if (abs(vOn.x) > abs(vOn.y)) slope = slope.yx; cb = mix(cb, vec3(dot(cb, vec3(.4))), .35 * s3);
      } else if (fx <= -20) {
        float row = fract(cSeed * 7.31) * 16.;
        vec2 at = fx == -20 ? vec2(vTide.z, (floor(row) + 1. - vTide.w) / 20.) : fx == -21 ? vec2(vTide.z * .368 + .0035, .8 + .2 * (.985 - vTide.w * .97)) : vec2(.4 + vTide.z * .59, (16. + floor(row * .25) + 1. - vTide.w) / 20.);
        vec4 a = texture2D(uArt, vec2(at.x, 1. - at.y));
        if (fx == -21) cb = a.rgb * .8 * (.9 + .2 * grit.g); else { if (a.a < .04) discard; cAlpha = a.a * (.8 + .2 * smoothstep(.2, .5, grit.g)); }
      } else if (vTide.y > .01 && fx != -2) {
        // Slime below the waterline, a pale line where it dries, streaks from above, and the lowest hand's breadth is wet.
        float n1 = texture2D(uNoise, vec2(kp.x * .43 + cSeed, .5)).g - .5, n2 = texture2D(uNoise, vec2(kp.x * 1.9, kp.y * .14) + cSeed).r, age = .45 + .8 * cSeed, w = vTide.y;
        float h = vOp.y + n1 * .07 + (grit.r - .5) * .04, slime = smoothstep(.085, .01, h), line = smoothstep(.055, 0., abs(h - .1)), wet = smoothstep(.17, .07, h), runs = smoothstep(.52, .74, n2) * smoothstep(1.3, .1, vOp.y);
        // Dirt shows on light paint and hardly on tar.
        cb = mix(cb, vec3(.17, .15, .115), min(1., runs * .4 * age) * w * (.12 + .88 * smoothstep(.015, .2, dot(cb, vec3(.3, .6, .1)))));
        cb = mix(cb, vec3(.27, .26, .2), line * .5 * age * w * (.35 + grit.g));
        cb = mix(cb, vec3(.03, .042, .014) * (.5 + 1.2 * grit.b), slime * .88 * w);
        cb *= 1. - wet * .32 * w; cCoat *= 1. - slime * w; cMetal *= 1. - slime * w; cRough = mix(cRough, .16, wet * .75 * w);
      } else if (fx == -5 || fx >= 0) {
        // Green and grey from the weather on what lies open to it
        float n3 = texture2D(uNoise, kp * .31 + cSeed).r, up = smoothstep(.3, .9, vOn.y); cb = mix(cb, cb * vec3(.62, .66, .5), up * smoothstep(.45, .7, n3) * .55 * cSeed);
      }
      diffuseColor = vec4(cb, cAlpha);`)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (fx == -20 || fx == -22) gl_FragColor.rgb *= cAlpha;')
}
hullCoat.customProgramCacheKey = () => 'coat-afloat'
