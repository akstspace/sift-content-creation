import * as THREE from 'three'
import { image } from '../../textures/load'
import { SANS, SERIF, cast, dice, fill, person, scuff, text, type Draw } from './draw'
import { PRINTS } from './prints'

/**
 * One picture sheet for everything on street furniture that is too fine to model: posters, timetables, lettering, lens
 * patterns, stickers, rust, road signs. Some cells come from textures/street, the rest is drawn here. A picture
 * takes its place on the sheet when the first mesh asks for it, so the sheet only holds what the country at hand needs.
 */
const urls = import.meta.glob('../../textures/street/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>
const photo = (n: string) => urls[`../../textures/street/${n}.webp`]

const horn: Draw = (c, w, h) => {
  c.save(); c.translate(w / 2, h / 2); c.scale(w / 100, w / 100); c.strokeStyle = c.fillStyle = '#161616'; c.lineWidth = 7; c.lineCap = 'round'
  c.beginPath(); c.arc(4, 4, 19, 0, 7); c.stroke()
  c.beginPath(); c.moveTo(-34, -22); c.quadraticCurveTo(-10, -20, 6, -15); c.stroke()
  c.beginPath(); c.moveTo(8, 21); c.quadraticCurveTo(-16, 26, -26, 13); c.lineTo(-40, 32); c.quadraticCurveTo(-16, 42, 8, 27); c.fill()
  c.beginPath(); c.moveTo(22, -6); c.lineTo(38, -14); c.moveTo(24, 2); c.lineTo(41, -2); c.lineWidth = 4; c.stroke(); c.restore()
}
const hand: Draw = (c, w) => {
  c.save(); c.scale(w / 100, w / 100); c.strokeStyle = c.fillStyle = '#fff'; c.lineCap = 'round'; c.lineWidth = 9.5
  c.beginPath()
  for (const [x0, y0, x1, y1] of [[33, 55, 30, 25], [44, 50, 43, 14], [55, 50, 57, 15], [65, 55, 69, 25], [66, 72, 84, 50]]) { c.moveTo(x0, y0); c.lineTo(x1, y1) }
  c.stroke(); c.beginPath(); c.moveTo(28, 50); c.lineTo(70, 50); c.lineTo(72, 74); c.quadraticCurveTo(62, 90, 48, 90); c.quadraticCurveTo(34, 88, 29, 70); c.fill(); c.restore()
}
/** Turn a white drawing into rows of LEDs. */
const leds = (d: Draw, step = 5): Draw => (c, w, h) => {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h); d(c, w, h)
  c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#3a3a3a'; c.fillRect(0, 0, w, h); c.restore()
  c.save(); c.beginPath()
  for (let y = step / 2; y < h; y += step) for (let x = step / 2; x < w; x += step) { c.moveTo(x + step * 0.36, y); c.arc(x, y, step * 0.36, 0, 7) }
  c.clip(); d(c, w, h); c.restore()
}
const SEG = [0b1110111, 0b0010010, 0b1011101, 0b1011011, 0b0111010, 0b1101011, 0b1101111, 0b1010010, 0b1111111, 0b1111011]
const digits: Draw = (c, w, h) => {
  const cw = w / 10; c.lineCap = 'butt'; c.lineWidth = h * 0.12; c.strokeStyle = '#fff'
  SEG.forEach((bits, i) => {
    const x0 = i * cw + cw * 0.22, x1 = i * cw + cw * 0.78, y0 = h * 0.13, y1 = h * 0.5, y2 = h * 0.87
    const lines = [[x0, y0, x1, y0], [x0, y0, x0, y1], [x1, y0, x1, y1], [x0, y1, x1, y1], [x0, y1, x0, y2], [x1, y1, x1, y2], [x0, y2, x1, y2]]
    lines.forEach(([a, b, d, e], k) => { if (!(bits & (64 >> k))) return; const g = h * 0.035, dx = Math.sign(d - a) * g, dy = Math.sign(e - b) * g; c.beginPath(); c.moveTo(a + dx, b + dy); c.lineTo(d - dx, e - dy); c.stroke() })
  })
}
const timetable = (title: string, color: string): Draw => (c, w, h) => {
  fill(c, '#f4f2ea', 0, 0, w, h); fill(c, color, 0, 0, w, h * 0.13); text(c, title, w * 0.05, h * 0.068, h * 0.06, '#fff', { align: 'left', width: w * 0.9 })
  const r = dice(title.length * 7)
  for (let col = 0; col < 3; col++) {
    const x = w * (0.05 + col * 0.315); fill(c, '#d9d5c8', x, h * 0.16, w * 0.285, h * 0.035)
    for (let row = 0; row < 19; row++) {
      const y = h * (0.225 + row * 0.039); if (row % 2) fill(c, '#e9e6db', x, y - h * 0.018, w * 0.285, h * 0.037)
      text(c, String(5 + row).padStart(2, '0'), x + w * 0.004, y, h * 0.024, '#222', { align: 'left' })
      for (let k = 0; k < 5 - (row > 14 ? 2 : 0); k++) text(c, String(Math.floor(k * 12 + r() * 9)).padStart(2, '0'), x + w * (0.062 + k * 0.046), y, h * 0.021, '#444', { align: 'left', bold: false })
    }
  }
}
const lineMap: Draw = (c, w, h) => {
  fill(c, '#f7f6f1', 0, 0, w, h); fill(c, '#dfe8d8', w * 0.08, h * 0.12, w * 0.24, h * 0.3, 14); fill(c, '#cfe0ea', w * 0.45, h * 0.55, w * 0.55, h * 0.18, 20)
  c.lineJoin = c.lineCap = 'round'; c.lineWidth = h * 0.022
  const lines: [string, number[]][] = [['#d8322a', [0.05, 0.3, 0.35, 0.3, 0.55, 0.55, 0.95, 0.55]], ['#1f6fb5', [0.15, 0.9, 0.15, 0.5, 0.45, 0.2, 0.9, 0.2]], ['#2f9e57', [0.05, 0.7, 0.5, 0.7, 0.75, 0.35, 0.75, 0.05]], ['#f0a81e', [0.3, 0.05, 0.3, 0.6, 0.6, 0.85, 0.95, 0.85]]]
  for (const [color, p] of lines) {
    c.strokeStyle = color; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i] * w, p[i + 1] * h); c.stroke()
    for (let i = 0; i < p.length - 2; i += 2) for (let k = 0; k < 4; k++) { const t = k / 4, x = (p[i] + (p[i + 2] - p[i]) * t) * w, y = (p[i + 1] + (p[i + 3] - p[i + 1]) * t) * h; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, h * 0.013, 0, 7); c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#222'; c.stroke(); fill(c, '#9a9a94', x + 5, y - 9, 16 + ((i * 7 + k * 13) % 17), 3) }
    c.lineWidth = h * 0.022
  }
}
const bus = (c: CanvasRenderingContext2D, x: number, y: number, s: number, body: string, glass: string) => {
  fill(c, body, x - s * 0.5, y - s * 0.55, s, s, s * 0.13); fill(c, glass, x - s * 0.4, y - s * 0.38, s * 0.8, s * 0.42, s * 0.05); fill(c, body, x - s * 0.42, y + s * 0.4, s * 0.2, s * 0.2, 3); fill(c, body, x + s * 0.22, y + s * 0.4, s * 0.2, s * 0.2, 3)
  for (const q of [-0.3, 0.3]) { c.fillStyle = glass; c.beginPath(); c.arc(x + q * s, y + s * 0.25, s * 0.075, 0, 7); c.fill() }
  fill(c, glass, x - s * 0.18, y - s * 0.49, s * 0.36, s * 0.06, 2)
}
const price = (s: string, color: string): Draw => (c, w, h) => { fill(c, '#fbf7e4', 0, 0, w, h, 8); c.strokeStyle = color; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); c.save(); c.translate(w / 2, h / 2); c.rotate(-0.05); text(c, s, 0, 0, h * 0.52, color, { font: '"Comic Sans MS", "Segoe Print", cursive', width: w * 0.8 }); c.restore() }
const poster = (n: number, head: string, foot: string, ink: string, band: string): Draw => (c, w, h) => { fill(c, band, 0, h * 0.86, w, h * 0.14); text(c, head, w / 2, h * 0.905, h * 0.062, ink, { width: w * 0.88, font: n % 2 ? SANS : SERIF }); text(c, foot, w / 2, h * 0.962, h * 0.026, ink, { width: w * 0.8, bold: false }) }
const kioskSign = (s: string): Draw => (c, w, h) => text(c, s, w / 2, h * 0.55, h * 0.56, '#f0dcae', { font: SERIF, width: w * 0.92 })
const cartSign = (s: string, paper: string, ink: string): Draw => (c, w, h) => { fill(c, paper, 0, 0, w, h); c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(7, 7, w - 14, h - 14); text(c, s, w / 2, h * 0.53, h * 0.5, ink, { width: w * 0.88 }) }
const grain = (c: CanvasRenderingContext2D, w: number, h: number, base: string, inks: string[], n: number, size: number, seed: number) => { fill(c, base, 0, 0, w, h); const r = dice(seed); for (let i = 0; i < n; i++) { c.fillStyle = inks[Math.floor(r() * inks.length)]; c.beginPath(); c.arc(r() * w, r() * h, r() * size, 0, 7); c.fill() } }

/** name: width, height, picture to lay down first, drawing on top */
const CELLS = {
  'poster-1': [384, 576, 'poster-1', poster(1, 'BLUE NOTES', 'every friday · doors 20.30', '#f3e3c0', '#101d4e')],
  'poster-2': [384, 576, 'poster-2', poster(2, 'Grand Cirque', 'under the big top · until 30 june', '#7a1210', '#f0dcb4')],
  'poster-3': [384, 576, 'poster-3', poster(3, 'FORM + FIELD', 'exhibition · hall 3 · free entry', '#e2a21c', '#1a1814')],
  'poster-4': [384, 576, 'poster-4', poster(4, 'Take the Mountain Line', 'two trains a day, all year', '#23402f', '#eae0bf')],
  'poster-5': [384, 576, 'poster-5', poster(5, 'DANSA', 'five nights at the old theatre', '#fbe6c4', '#8e1f10')],
  'poster-6': [384, 576, 'poster-6', poster(6, 'The Late Tram', 'a film in black and yellow', '#ffd968', '#071c22')],
  'magazines': [896, 640, 'magazines'], 'vending': [704, 640, 'vending'],
  'oranges': [232, 232, 'oranges'], 'apples': [232, 232, 'apples'], 'lettuce': [232, 232, 'lettuce'], 'bananas': [232, 232, 'bananas'], 'tomatoes': [232, 232, 'tomatoes'], 'grapes': [232, 232, 'grapes'], 'peppers': [232, 232, 'peppers'], 'strawberries': [232, 232, 'strawberries'],
  'mangoes': [232, 232, 'mangoes'], 'food-noodles': [232, 232, 'food-noodles'], 'food-skewers': [232, 232, 'food-skewers'], 'food-curry': [232, 232, 'food-curry'], 'food-rolls': [232, 232, 'food-rolls'],
  'stickers': [320, 224, 'stickers'], 'torn': [320, 224, 'torn'], 'scribble': [256, 176, 'scribble'], 'rust': [256, 224, 'rust'],
  // Marks of use: rust run below a bolt, rust ring on a base plate, what the wind leaves round a post, gum, a small notice with tear-off strips
  'drip': [48, 128, '', (c, w, h) => { const r = dice(11); for (let i = 0; i < 9; i++) { const x = w * (0.28 + r() * 0.44), l = h * (0.35 + r() * 0.6), g = c.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(98,48,22,.55)'); g.addColorStop(0.4, 'rgba(110,60,30,.3)'); g.addColorStop(1, 'rgba(110,64,34,0)'); c.fillStyle = g; c.fillRect(x - 1.5 - r() * 3, 0, 3 + r() * 5, l) } }],
  'ring': [96, 96, '', (c, w, h) => { const r = dice(5); for (let i = 0; i < 260; i++) { const a = r() * 6.3, q = w * (0.1 + r() * r() * 0.36); c.fillStyle = `rgba(${90 + r() * 30},${44 + r() * 20},22,${0.12 + r() * 0.16})`; c.beginPath(); c.arc(w / 2 + Math.cos(a) * q, h / 2 + Math.sin(a) * q, 1 + r() * 4, 0, 7); c.fill() } }],
  'grit': [320, 320, '', (c, w, h) => {
    const r = dice(23), edge = () => { const a = r() * 6.283, q = 0.3 + Math.pow(r(), 1.6) * 0.19; const s = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [w / 2 + Math.cos(a) * s * q * w * 0.97, h / 2 + Math.sin(a) * s * q * h * 0.97, a, q] }
    for (let i = 0; i < 2600; i++) { const [x, y, , q] = edge(); if (r() < (q - 0.3) * 3.4) continue; const v = 44 + r() * 70; c.fillStyle = `rgb(${v},${v * 0.92},${v * 0.78})`; c.fillRect(x, y, 0.7 + r() * 1.7, 0.7 + r() * 1.7) }
    for (let i = 0; i < 6; i++) { const [x, y] = edge(); c.save(); c.translate(x, y); c.rotate(r() * 6.3); fill(c, '#d9d3c4', -7, -1.8, 8, 3.6, 1); fill(c, i % 2 ? '#c98a3f' : '#e6e1d6', 1, -1.8, 6, 3.6, 1); c.restore() }
    for (let i = 0; i < 9; i++) { const [x, y] = edge(); c.save(); c.translate(x, y); c.rotate(r() * 6.3); c.fillStyle = ['#7d5a2c', '#5e4322', '#8a7434', '#4d4a28'][i % 4]; c.beginPath(); c.ellipse(0, 0, 9 + r() * 6, 3.5 + r() * 3, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(30,20,10,.6)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-14, 0); c.lineTo(12, 0); c.stroke(); c.restore() }
    for (let i = 0; i < 3; i++) { const [x, y] = edge(); fill(c, ['#c9c5ba', '#a8a49a', '#6b6862'][i], x, y, 6 + r() * 3, 5 + r() * 3, 3) }
  }],
  'notice': [192, 256, '', (c, w, h) => { fill(c, '#efece2', 0, 0, w, h * 0.8); fill(c, '#222', 14, 16, w - 28, 12); fill(c, '#222', 14, 34, w * 0.6, 12); for (let i = 0; i < 6; i++) fill(c, 'rgba(50,50,50,.75)', 14, 60 + i * 11, w - 28 - ((i * 31) % 50), 4); const g = c.createLinearGradient(0, 130, 0, 196); g.addColorStop(0, '#a9a79f'); g.addColorStop(1, '#5e5c56'); c.fillStyle = g; c.fillRect(46, 130, w - 92, 66); for (let i = 0; i < 9; i++) if (i % 4 !== 2) { fill(c, i % 3 ? '#efece2' : '#e2ded2', i * (w / 9) + 1, h * 0.8, w / 9 - 2.5, h * 0.19); c.save(); c.translate((i + 0.5) * (w / 9), h * 0.9); c.rotate(Math.PI / 2); fill(c, 'rgba(50,50,50,.7)', -16, -4, 32, 3); fill(c, 'rgba(50,50,50,.7)', -16, 2, 24, 3); c.restore() } }],
  // Lenses are grey: the signal shader gives them their colour.
  'lens-led': [128, 128, '', (c, w, h) => { fill(c, '#1c1c1c', 0, 0, w, h); for (let ring = 0; ring < 11; ring++) for (let k = 0, n = Math.max(1, ring * 6); k < n; k++) { const a = (k / n) * Math.PI * 2 + ring * 0.2, r = ring * w * 0.047, x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r, g = c.createRadialGradient(x, y, 0, x, y, w * 0.024); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#ddd'); g.addColorStop(1, 'rgba(40,40,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, w * 0.024, 0, 7); c.fill() } }],
  'lens-prism': [128, 128, '', (c, w, h) => { fill(c, '#8a8a8a', 0, 0, w, h); for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const g = c.createLinearGradient(x, y, x + 8, y + 8); g.addColorStop(0, '#fff'); g.addColorStop(0.55, '#777'); g.addColorStop(1, '#2c2c2c'); c.fillStyle = g; c.fillRect(x + 0.6, y + 0.6, 7, 7) } }],
  'man-go': [128, 128, '', leds(person(true))], 'man-wait': [128, 128, '', leds(person(false))], 'hand': [128, 128, '', leds(hand)],
  // Japan and some others: a white figure on a lit field.
  'field-go': [128, 128, '', (c, w, h) => { fill(c, '#5a5a5a', 0, 0, w, h); person(true)(c, w, h) }], 'field-wait': [128, 128, '', (c, w, h) => { fill(c, '#5a5a5a', 0, 0, w, h); person(false)(c, w, h) }],
  'digits': [640, 96, '', leds(digits, 4)],
  'timetable': [288, 416, '', timetable('12  Harbour – Old Town', '#1f5fa6')], 'timetable-2': [288, 416, '', timetable('48  Park – Station', '#c23a2b')], 'line-map': [448, 416, '', lineMap],
  'bus-flag': [224, 224, '', (c, w, h) => { fill(c, '#f3b51c', 0, 0, w, h, 14); fill(c, '#16191c', 8, 8, w - 16, h - 16, 10); fill(c, '#f3b51c', 12, 12, w - 24, h - 24, 8); bus(c, w / 2, h * 0.36, w * 0.4, '#16191c', '#f3b51c'); fill(c, '#16191c', 24, h * 0.64, w - 48, h * 0.26, 6); text(c, '12  48', w / 2, h * 0.78, h * 0.19, '#fff') }],
  'bus-sign': [224, 224, '', (c, w, h) => { fill(c, '#1f5fa6', 0, 0, w, h, 14); bus(c, w / 2, h * 0.5, w * 0.62, '#fff', '#1f5fa6') }],
  'telephone': [512, 80, '', (c, w, h) => { fill(c, '#f4efdf', 0, 0, w, h); text(c, 'TELEPHONE', w / 2, h * 0.55, h * 0.72, '#17130f', { width: w * 0.88, font: SERIF }) }],
  'post-gb': [160, 208, '', (c, w, h) => { fill(c, '#f3f0e6', 0, 0, w, h, 6); c.strokeStyle = '#b5191c'; c.lineWidth = 5; c.strokeRect(7, 7, w - 14, h - 14); text(c, 'LETTERS', w / 2, h * 0.13, 24, '#b5191c'); text(c, 'Collection times', w / 2, h * 0.24, 15, '#222'); [['Monday to Friday', '5.30pm'], ['Saturday', '12.00 noon'], ['Sunday', 'none']].forEach(([a, b], i) => { text(c, a, w / 2, h * (0.37 + i * 0.16), 12, '#222', { bold: false }); text(c, b, w / 2, h * (0.44 + i * 0.16), 16, '#222') }); fill(c, '#b5191c', 14, h * 0.86, w - 28, 14); text(c, 'No. 27', w / 2, h * 0.898, 11, '#fff') }],
  'post-office': [384, 72, '', (c, w, h) => cast(c, 'POST  OFFICE', w / 2, h / 2, h * 0.72, w * 0.94, SERIF)],
  'cypher': [160, 192, '', (c, w, h) => { cast(c, '* * *', w / 2, h * 0.3, h * 0.26, w * 0.7); cast(c, 'P', w * 0.36, h * 0.62, h * 0.48, w, SERIF); cast(c, 'O', w * 0.62, h * 0.66, h * 0.48, w, SERIF) }],
  'mail-us': [384, 224, '', (c, w, h) => { c.fillStyle = '#e9edf2'; c.beginPath(); c.moveTo(0, h * 0.66); c.lineTo(w * 0.94, h * 0.5); c.lineTo(w, h * 0.56); c.lineTo(0, h * 0.76); c.fill(); c.fillStyle = '#c33b34'; c.beginPath(); c.moveTo(0, h * 0.8); c.lineTo(w * 0.96, h * 0.6); c.lineTo(w * 0.9, h * 0.68); c.lineTo(0, h * 0.89); c.fill(); c.save(); c.transform(1, 0, -0.18, 1, 0, 0); text(c, 'MAIL', w * 0.55, h * 0.3, h * 0.42, '#e9edf2', { width: w * 0.86 }); c.restore() }],
  'mail-card': [224, 160, '', (c, w, h) => { fill(c, '#f1f1ec', 0, 0, w, h, 5); fill(c, '#23407a', 0, 0, w, 34, 5); text(c, 'PICKUP TIMES', w / 2, 18, 20, '#fff'); ['MON-FRI   11:00 AM   5:00 PM', 'SATURDAY   1:00 PM', 'SUNDAY & HOLIDAYS   NONE'].forEach((s, i) => text(c, s, 12, 56 + i * 26, 13, '#222', { align: 'left', width: w - 24 })); fill(c, '#1b1b1b', 12, 128, 90, 22); for (let i = 0; i < 26; i++) fill(c, '#f1f1ec', 14 + i * 3.4, 128, (i * 7) % 3, 22) }],
  'post-nl': [256, 224, '', (c, w, h) => { text(c, 'post', w * 0.5, h * 0.3, h * 0.46, '#fff', { width: w * 0.9 }); fill(c, '#1c2f7c', w * 0.1, h * 0.66, w * 0.8, h * 0.07, 4); fill(c, '#fff', w * 0.1, h * 0.78, w * 0.5, h * 0.05, 4) }],
  'post-de': [192, 192, '', horn],
  'post-de-card': [192, 224, '', (c, w, h) => { fill(c, '#fbfaf4', 0, 0, w, h, 5); fill(c, '#f6c61d', 0, 0, w, 42, 5); text(c, 'Leerung', w / 2, 22, 24, '#1a1a1a'); ['Mo – Fr   16:30', 'Sa   13:00', 'So   –'].forEach((s, i) => text(c, s, 16, 72 + i * 32, 20, '#222', { align: 'left' })); fill(c, '#ddd9ca', 16, 176, w - 32, 6); fill(c, '#ddd9ca', 16, 190, w - 70, 6) }],
  'post-fr': [320, 128, '', (c, w, h) => { fill(c, '#1b3f8f', 0, h * 0.06, w, h * 0.88, 8); text(c, 'LETTRES', w / 2, h * 0.52, h * 0.52, '#fbd33a', { width: w * 0.88 }) }],
  'post-jp': [160, 192, '', (c, w, h) => { fill(c, '#fff', w * 0.1, h * 0.14, w * 0.8, h * 0.13); fill(c, '#fff', w * 0.1, h * 0.4, w * 0.8, h * 0.13); fill(c, '#fff', w * 0.43, h * 0.42, w * 0.14, h * 0.5) }],
  'post-jp-card': [224, 192, '', (c, w, h) => { fill(c, '#f6f5ef', 0, 0, w, h, 4); fill(c, '#c9201f', 0, 0, w, 30, 4); fill(c, '#fff', w * 0.4, 10, w * 0.2, 10); for (let r = 0; r < 5; r++) for (let q = 0; q < 4; q++) { fill(c, r % 2 ? '#e8e6dc' : '#fff', 10 + q * 52, 40 + r * 28, 48, 24); text(c, `${9 + q * 3}:${(r * 13) % 6}0`, 34 + q * 52, 53 + r * 28, 15, '#333') } }],
  'post-in': [320, 112, '', (c, w, h) => { text(c, 'LETTER BOX', w / 2, h * 0.52, h * 0.6, '#f4e9d2', { width: w * 0.92, font: SERIF }); scuff(c, w, h, 60, 'rgba(168,28,22,.9)') }],
  'police': [512, 232, '', (c, w, h) => { fill(c, '#f2c21a', 0, 0, w, h); fill(c, '#1d3f94', 0, h * 0.06, w, h * 0.5); text(c, 'POLICE', w / 2, h * 0.33, h * 0.42, '#fff', { width: w * 0.7 }); text(c, 'GO SLOW', w * 0.5, h * 0.76, h * 0.26, '#b3201b', { width: w * 0.7 }); scuff(c, w, h, 160, 'rgba(70,56,40,.5)') }],
  'push-us': [128, 224, '', (c, w, h) => { fill(c, '#f2f2ee', 0, 0, w, h, 8); c.strokeStyle = '#111'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12); text(c, 'TO CROSS', w / 2, 28, 18, '#111'); text(c, 'PUSH BUTTON', w / 2, 50, 15, '#111'); text(c, 'WAIT FOR', w / 2, 82, 16, '#111'); fill(c, '#111', 36, 96, 56, 62, 4); c.save(); c.translate(40, 102); c.scale(48 / w, 48 / w); person(true)(c, w, h); c.restore(); c.fillStyle = '#111'; c.beginPath(); c.moveTo(24, 190); c.lineTo(52, 172); c.lineTo(52, 183); c.lineTo(104, 183); c.lineTo(104, 197); c.lineTo(52, 197); c.lineTo(52, 208); c.fill() }],
  'push-gb': [128, 192, '', (c, w, h) => { fill(c, '#16181a', 0, 0, w, h, 6); fill(c, '#1d4fa0', 10, 10, w - 20, h * 0.5, 4); c.save(); c.translate(34, 12); c.scale(0.47, 0.47); person(false)(c, w, h); c.restore(); text(c, 'Push button', w / 2, 82, 15, '#fff'); text(c, 'Wait for signal', w / 2, 97, 13, '#fff'); fill(c, '#e8a21c', 14, h * 0.62, w - 28, h * 0.2, 3); text(c, 'WAIT', w / 2, h * 0.725, 24, '#1a1206') }],
  'danger': [96, 96, '', (c, w, h) => { c.fillStyle = '#141414'; c.beginPath(); c.moveTo(w / 2, 4); c.lineTo(w - 3, h - 10); c.lineTo(3, h - 10); c.fill(); c.fillStyle = '#f7c81e'; c.beginPath(); c.moveTo(w / 2, 17); c.lineTo(w - 14, h - 17); c.lineTo(14, h - 17); c.fill(); c.fillStyle = '#141414'; c.beginPath(); c.moveTo(54, 30); c.lineTo(38, 56); c.lineTo(48, 56); c.lineTo(42, 76); c.lineTo(60, 49); c.lineTo(50, 49); c.fill() }],
  'label': [160, 112, '', (c, w, h) => { fill(c, '#e9e9e4', 0, 0, w, h, 4); fill(c, '#2b2f33', 0, 0, w, 20, 4); for (let i = 0; i < 5; i++) fill(c, '#777', 10, 32 + i * 12, 50 + ((i * 37) % 80), 5); fill(c, '#222', 104, 82, 44, 20) }],
  'number': [96, 64, '', (c, w, h) => { fill(c, '#f2f0e8', 0, 0, w, h, 5); c.strokeStyle = '#222'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); text(c, '0417', w / 2, h * 0.54, 30, '#222') }],
  'recycle': [128, 128, '', (c, w, h) => { c.translate(w / 2, h / 2); c.strokeStyle = c.fillStyle = '#f2f2ec'; c.lineWidth = 11; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, 38, 0.25, 1.55); c.stroke(); c.beginPath(); c.moveTo(-14, 38); c.lineTo(6, 22); c.lineTo(6, 56); c.fill(); c.rotate((Math.PI * 2) / 3) } }],
  'drinks': [576, 96, '', (c, w, h) => { fill(c, '#c4232b', 0, 0, w, h); for (let i = 0; i < 3; i++) { c.strokeStyle = ['#e8585a', '#f3f3ef', '#1d4fa0'][i]; c.lineWidth = h * 0.11; c.beginPath(); for (let x = -10; x <= w + 10; x += 8) c.lineTo(x, h * (0.72 + i * 0.12) + Math.sin(x * 0.016 + i * 0.5) * h * 0.1); c.stroke() } text(c, 'COLD  &  HOT  DRINKS', w * 0.5, h * 0.33, h * 0.36, '#fff', { width: w * 0.86 }) }],
  // Only everyday words: what is sold, in the language of the place
  'news-sign': [576, 72, '', kioskSign('NEWS  ·  MAGAZINES  ·  PAPERS')], 'news-sign-fr': [576, 72, '', kioskSign('PRESSE  ·  JOURNAUX')], 'news-sign-it': [576, 72, '', kioskSign('GIORNALI  ·  RIVISTE')], 'news-sign-es': [576, 72, '', kioskSign('PRENSA  ·  REVISTAS')],
  'news-sign-gr': [576, 72, '', kioskSign('ΕΦΗΜΕΡΙΔΕΣ  ·  ΠΕΡΙΟΔΙΚΑ')], 'news-sign-tr': [576, 72, '', kioskSign('GAZETE  ·  DERGİ')], 'news-sign-cn': [576, 72, '', kioskSign('报 刊 亭')],
  'cart-sign': [448, 72, '', cartSign('NOODLES & GRILL', '#9c1f18', '#ffe9b0')], 'cart-sign-us': [448, 72, '', cartSign('HOT DOGS · PRETZELS', '#1d3f94', '#ffe25a')], 'cart-sign-in': [448, 72, '', cartSign('CHAAT · SAMOSA · CHAI', '#e07a12', '#fff6d8')], 'cart-sign-tr': [448, 72, '', cartSign('SİMİT · ÇAY', '#a51d1d', '#ffffff')],
  'newspaper': [224, 304, '', (c, w, h) => { fill(c, '#e9e4d6', 0, 0, w, h); text(c, 'The Corner Gazette', w / 2, 24, 29, '#1c1a17', { font: SERIF, width: w * 0.9 }); fill(c, '#1c1a17', 10, 44, w - 20, 2); text(c, 'BRIDGE OPENS AFTER', w / 2, 62, 18, '#1c1a17', { font: SERIF, width: w * 0.88 }); text(c, 'LONG WAIT', w / 2, 82, 18, '#1c1a17', { font: SERIF }); const g = c.createLinearGradient(0, 98, 0, 180); g.addColorStop(0, '#b9bcb8'); g.addColorStop(0.55, '#8a8b86'); g.addColorStop(0.56, '#5f625e'); g.addColorStop(1, '#3f423f'); c.fillStyle = g; c.fillRect(12, 98, w * 0.6, 84); c.strokeStyle = '#2a2c2a'; c.lineWidth = 4; c.beginPath(); c.arc(12 + w * 0.3, 176, 46, Math.PI, 0); c.moveTo(12, 146); c.lineTo(12 + w * 0.6, 146); c.stroke(); for (let col = 0; col < 3; col++) for (let y = col === 2 ? 98 : 192; y < h - 10; y += 5.5) fill(c, 'rgba(40,38,34,.62)', 12 + col * 69, y, 62 - ((y * 7) % 13 > 10 ? 24 : 0), 2) }],
  'menu': [288, 416, 'food-noodles', (c, w, h) => { fill(c, '#8e1a14', 0, 0, w, h * 0.17); text(c, 'NOODLES & GRILL', w / 2, h * 0.085, 26, '#ffe9b0', { width: w * 0.9 }); fill(c, '#fdf5df', 0, h * 0.5, w, h * 0.5); ['Stir fried noodles', 'Chicken skewers', 'Red curry', 'Spring rolls', 'Mango rice', 'Iced tea'].forEach((s, i) => { text(c, s, 14, h * (0.55 + i * 0.076), 18, '#4a1510', { align: 'left' }); text(c, String(40 + ((i * 35) % 60)), w - 14, h * (0.55 + i * 0.076), 20, '#b3201b', { align: 'right' }) }) }],
  'cafe-card': [160, 224, '', (c, w, h) => { fill(c, '#f2ead6', 0, 0, w, h, 4); c.strokeStyle = '#6b3a24'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16); text(c, 'Café', w / 2, 40, 38, '#6b3a24', { font: SERIF }); ['Espresso', 'Crème', 'Chocolat', 'Thé', 'Limonade', 'Tarte du jour'].forEach((s, i) => { text(c, s, 18, 82 + i * 22, 14, '#43352b', { align: 'left', font: SERIF, bold: false }); text(c, (2 + ((i * 7) % 5) * 0.4).toFixed(2), w - 18, 82 + i * 22, 14, '#43352b', { align: 'right', font: SERIF, bold: false }) }) }],
  'price-1': [112, 80, '', price('2.50', '#b3201b')], 'price-2': [112, 80, '', price('1.90', '#1d5a34')], 'price-3': [112, 80, '', price('3.20', '#23407a')],
  'marble': [224, 224, '', (c, w, h) => { grain(c, w, h, '#e6e3dc', ['rgba(200,198,192,.14)', 'rgba(255,255,255,.16)'], 260, 26, 3); const r = dice(9); for (let i = 0; i < 26; i++) { c.strokeStyle = `rgba(90,92,96,${0.06 + r() * 0.2})`; c.lineWidth = 0.5 + r() * 2.2; c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.25) * 34; y += (r() - 0.4) * 30; c.lineTo(x, y) } c.stroke() } }],
  'rattan': [192, 192, '', (c, w, h) => { fill(c, '#5c1c18', 0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const s = w / 16, up = (x + y) % 2, light = (x + 2 * y) % 4 < 2 ? '#e9dcc0' : '#8c2a22', g = c.createLinearGradient(x * s, y * s, up ? (x + 1) * s : x * s, up ? y * s : (y + 1) * s); g.addColorStop(0, '#4a1a14'); g.addColorStop(0.5, light); g.addColorStop(1, '#4a1a14'); c.fillStyle = g; c.fillRect(x * s + (up ? 1.4 : -0.5), y * s + (up ? -0.5 : 1.4), s - (up ? 2.8 : -1), s - (up ? -1 : 2.8)) } }],
} satisfies Record<string, [number, number, string, Draw?]>

const ALL = { ...CELLS, ...PRINTS } as Record<string, [number, number, string, Draw?]>
export type Picture = keyof typeof CELLS | keyof typeof PRINTS

const W = 2048, H = 4096, PAD = 6
const at = new Map<string, [number, number, number, number]>()
let shelves: { y: number; h: number; x: number }[] = [], top = 0
let c: CanvasRenderingContext2D | null = null, tex: THREE.CanvasTexture | null = null, timer = 0
const photos = new Map<string, HTMLImageElement>()

/** Lower left corner and size of a cell in texture space. */
export function cell(n: Picture): [number, number, number, number] { const [x, y, w, h] = at.get(n) ?? place(n); return [x / W, 1 - (y + h) / H, w / W, h / H] }

/** Shelves of about the height that is needed; what does not fit any more stays blank. */
function place(n: Picture) {
  const [w, h] = ALL[n], need = Math.ceil((h + PAD * 2) / 8) * 8, wide = w + PAD * 2, fits = shelves.filter((s) => s.h >= need && s.x + wide <= W).sort((a, b) => a.h - b.h)
  let s = fits.find((q) => q.h <= need * 1.3 + 16)
  if (!s && top + need <= H) { s = { y: top, h: need, x: 0 }; top += need; shelves.push(s) }
  s ??= fits[0]
  if (!s) { console.warn(`No room on the street sheet for ${n}`); return [0, 0, 4, 4] as [number, number, number, number] }
  const a: [number, number, number, number] = [s.x + PAD, s.y + PAD, w, h]
  s.x += wide; at.set(n, a); paint(n)
  return a
}
function paint(n: string) {
  const [x, y, w, h] = at.get(n)!, [, , src, draw] = ALL[n], img = src ? photos.get(src) : undefined
  if (!c || (src && !img)) return
  c.save(); c.beginPath(); c.rect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2); c.clip(); c.clearRect(x - PAD, y - PAD, w + PAD * 2, h + PAD * 2); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip()
  const e = n === 'scribble' ? 0.07 : 0 // its neighbours in the source reach into the edge
  if (img) c.drawImage(img, img.width * e, img.height * e, img.width * (1 - 2 * e), img.height * (1 - 2 * e), 0, 0, w, h)
  draw?.(c, w, h); c.restore()
  // Uploading is dear, so wait until a few are done.
  timer ||= window.setTimeout(flushSheet, 160)
}
export function flushSheet() {
  if (!timer) return // no new pictures: avoid re-uploading a 32 MiB atlas
  clearTimeout(timer); timer = 0
  if (tex) tex.needsUpdate = true
}
/** Share of the sheet that is taken */
export const sheetUse = () => top / H
/** Start again with an empty sheet. Everything built before shows wrong pictures from then on. */
export function clearSheet() { at.clear(); shelves = []; top = 0; c?.clearRect(0, 0, W, H) }

/** The sheet, premultiplied so that see-through edges filter cleanly. Pictures appear once they are decoded. */
export function sheet() {
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  c = canvas.getContext('2d')!; tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.premultiplyAlpha = true
  for (const n of at.keys()) paint(n)
  const names = [...new Set(Object.values(ALL).map((q) => q[2]).filter(Boolean))]
  const ready = Promise.all(names.map(async (n) => { photos.set(n, await image(photo(n))); for (const k of at.keys()) if (ALL[k][2] === n) paint(k) })).then(flushSheet)
  return { texture: tex, ready }
}
