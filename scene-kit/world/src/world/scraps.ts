/**
 * Pictures of what lies in the street, drawn on a canvas at true scale: 512 pixels are 0.9 m. Everything keeps clear of
 * the edge of its picture, so that pictures can lie anywhere and at any angle.
 */
export const SCRAPS = ['butts', 'wrappers', 'paper', 'cups', 'plastic', 'cartons', 'sweepings', 'dust', 'gum', 'seep', 'spit'] as const
export type Scrap = (typeof SCRAPS)[number]

const S = 512, MM = S / 900
type C = CanvasRenderingContext2D
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

/** Do something in millimetres around a point, turned. */
function put(c: C, x: number, y: number, turn: number, fn: () => void) { c.save(); c.translate(x, y); c.rotate(turn); c.scale(MM, MM); fn(); c.restore() }
/** A random place well inside the picture, more often near the middle */
const spot = (r: () => number, room = 0.4) => { const a = r() * 6.283, q = Math.sqrt(r()) * room; return [S / 2 + Math.cos(a) * q * S, S / 2 + Math.sin(a) * q * S] as const }
function rag(c: C, r: () => number, w: number, h: number, rough: number) {
  c.beginPath()
  const n = 18
  for (let i = 0; i < n; i++) { const t = (i / n) * 4, k = Math.floor(t), f = t - k, j = () => (r() - 0.5) * rough, [x, y] = k === 0 ? [f - 0.5, -0.5] : k === 1 ? [0.5, f - 0.5] : k === 2 ? [0.5 - f, 0.5] : [-0.5, 0.5 - f]; i ? c.lineTo(x * w + j(), y * h + j()) : c.moveTo(x * w + j(), y * h + j()) }
  c.closePath()
}
/** Creases: light on one side, dark on the other */
function creases(c: C, r: () => number, w: number, h: number, n: number, k = 0.3) {
  c.save(); c.clip()
  for (let i = 0; i < n; i++) {
    const x = (r() - 0.5) * w, y = (r() - 0.5) * h, a = r() * 6.28, l = (0.25 + r() * 0.6) * Math.max(w, h), dx = Math.cos(a) * l, dy = Math.sin(a) * l
    c.lineWidth = 1.5 + r() * 5
    c.strokeStyle = `rgba(0,0,0,${k * (0.4 + r() * 0.6)})`; c.beginPath(); c.moveTo(x - dx / 2, y - dy / 2); c.lineTo(x + dx / 2, y + dy / 2); c.stroke()
    c.strokeStyle = `rgba(255,255,255,${k * 1.1 * (0.4 + r() * 0.6)})`; c.lineWidth *= 0.7; c.beginPath(); c.moveTo(x - dx / 2 + 2, y - dy / 2 + 2.5); c.lineTo(x + dx / 2 + 2, y + dy / 2 + 2.5); c.stroke()
  }
  c.restore()
}
/** The dark line where something touches the ground */
const resting = (c: C, on: boolean) => { c.shadowColor = on ? 'rgba(0,0,0,.65)' : 'transparent'; c.shadowBlur = on ? 5 : 0; c.shadowOffsetX = on ? 1.2 : 0; c.shadowOffsetY = on ? 1.6 : 0 }

function wrapper(c: C, r: () => number, color: string, w: number, h: number) {
  resting(c, true); c.fillStyle = color; rag(c, r, w, h, 5); c.fill(); resting(c, false)
  c.save(); rag(c, r, w, h, 3); c.clip()
  c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-w * 0.28, -h * 0.2, w * 0.4, h * 0.26); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-w * 0.28, h * 0.14, w * 0.55, h * 0.08)
  // Foil at both sealed ends
  c.fillStyle = 'rgba(214,218,222,.95)'; c.fillRect(-w / 2, -h / 2, w * 0.09, h); c.fillRect(w * 0.41, -h / 2, w * 0.09, h); c.restore()
  rag(c, r, w, h, 3); creases(c, r, w, h, 7)
}
const butt = (c: C, r: () => number) => { resting(c, true); c.fillStyle = r() < 0.75 ? '#c98f4e' : '#e6e0d2'; c.fillRect(-14, -3.9, 21, 7.8); resting(c, false); c.fillStyle = '#e9e4d8'; c.fillRect(7, -3.9, 4 + r() * 8, 7.8); c.fillStyle = '#2a2623'; c.fillRect(11 + r() * 3, -3.6, 4, 7.2); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(-14, 1.4, 28, 2.5) }
/** Specks of all sizes in a cloud that thins out */
function specks(c: C, r: () => number, n: number, inks: string[], size: [number, number], room: number, squash = 1) {
  for (let i = 0; i < n; i++) { const [x, y] = spot(r, room * (0.35 + r() * 0.65)); c.fillStyle = inks[Math.floor(r() * inks.length)]; const s = (size[0] + r() * r() * (size[1] - size[0])) * MM; c.beginPath(); c.ellipse(x, S / 2 + (y - S / 2) * squash, s, s * (0.35 + r() * 0.6), r() * 6, 0, 7); c.fill() }
}
const cloud = (c: C, x: number, y: number, r: number, color: string, a: number) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.5, `rgba(${color},${a * 0.55})`); g.addColorStop(1, `rgba(${color},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }

const HUES = ['#a44b39', '#bb8d44', '#516f85', '#56755c', '#aa6543', '#71566e', '#c4bfb0', '#994854']
const LEAVES = ['#81522e', '#b27d37', '#795d32', '#c99538', '#615136', '#8a783a', '#676334']
/** A curled blade, with the far half of the fold in shade. */
function fallen(c: C, r: () => number) {
  const l = 18 + r() * 29, w = l * (0.32 + r() * 0.46), tip = (r() - 0.5) * w, bend = (r() - 0.5) * w * 0.7
  const fold = w * (0.5 + r())
  c.fillStyle = LEAVES[Math.floor(r() * LEAVES.length)]
  c.beginPath(); c.moveTo(-l, 0)
  c.bezierCurveTo(-l * 0.6, -w, l * 0.12, -w * (0.5 + r()), l, tip)
  c.bezierCurveTo(l * 0.4, fold, -l * 0.65, w, -l, 0)
  resting(c, true); c.fill(); resting(c, false)
  c.beginPath(); c.moveTo(-l, 0); c.quadraticCurveTo(0, bend, l, tip)
  c.bezierCurveTo(l * 0.4, fold, -l * 0.65, w, -l, 0)
  c.fillStyle = 'rgba(49,31,14,.32)'; c.fill()
  c.strokeStyle = 'rgba(214,171,91,.68)'; c.lineWidth = 1.6
  c.beginPath(); c.moveTo(-l - 9, -bend * 0.4); c.lineTo(-l, 0); c.quadraticCurveTo(0, bend, l, tip); c.stroke()
}
const DRAW: Record<Scrap, (c: C, r: () => number) => void> = {
  butts(c, r) { for (let i = 0; i < 7; i++) { const [x, y] = spot(r, 0.42); put(c, x, y, r() * 6, () => butt(c, r)) } specks(c, r, 26, ['#5a5349', '#8d8576', '#3a352e'], [1, 3.4], 0.42) },
  wrappers(c, r) {
    const [x, y] = spot(r, 0.16)
    put(c, x, y, r() * 6, () => wrapper(c, r, HUES[Math.floor(r() * HUES.length)], 106, 59))
    for (let i = 0; i < 3; i++) { const [x, y] = spot(r, 0.38); put(c, x, y, r() * 6, () => butt(c, r)) }
  },
  paper(c, r) {
    for (let i = 0; i < 2; i++) {
      const [x, y] = spot(r, 0.2), news = i === 0, w = news ? 174 : 54, h = news ? 119 : 83
      put(c, x, y, r() * 6, () => {
        resting(c, true); c.fillStyle = news ? '#bcb59f' : '#cfcbbc'; rag(c, r, w, h, news ? 9 : 5); c.fill(); resting(c, false)
        c.save(); rag(c, r, w * 0.96, h * 0.96, 2); c.clip(); c.fillStyle = 'rgba(45,42,38,.55)'
        if (news) for (let k = 0; k < 4; k++) for (let l = 0; l < 17; l++) { if (l < 4 && k < 2) continue; c.fillRect(-w * 0.45 + k * w * 0.235, -h * 0.44 + l * h * 0.053, w * (0.16 + r() * 0.045), 2.4) }
        else for (let l = 0; l < 8; l++) c.fillRect(-w * 0.38, -h * 0.4 + l * h * 0.1, w * (0.4 + r() * 0.35), 3)
        if (news) { c.fillStyle = 'rgba(38,36,33,.8)'; c.fillRect(-w * 0.45, -h * 0.44, w * 0.4, 9); c.fillRect(-w * 0.45, -h * 0.34, w * 0.3, 9) }
        c.restore(); rag(c, r, w, h, 4); creases(c, r, w, h, news ? 10 : 5, 0.24)
      })
    }
  },
  cups(c, r) {
    const [x, y] = spot(r, 0.15)
    put(c, x, y, r() * 6, () => {
      resting(c, true); c.fillStyle = '#d0c8b7'; c.beginPath(); c.moveTo(-52, -24); c.lineTo(48, -42); c.quadraticCurveTo(58, 0, 48, 42); c.lineTo(-52, 24); c.closePath(); c.fill(); resting(c, false)
      creases(c, r, 110, 80, 6); c.fillStyle = '#557664'; c.beginPath(); c.moveTo(-20, -28); c.lineTo(20, -35); c.lineTo(20, 35); c.lineTo(-20, 28); c.fill()
    })
    specks(c, r, 12, ['#7a5a3a', '#d9d4c6'], [1.5, 5], 0.4)
  },
  plastic(c, r) {
    const [x, y] = spot(r, 0.15), w = 150 + r() * 50, h = 94 + r() * 38
    put(c, x, y, r() * 6, () => {
      resting(c, true); c.fillStyle = 'rgba(92,112,124,.8)'; rag(c, r, w, h, 38); c.fill(); resting(c, false)
      creases(c, r, w, h, 18, 0.24)
    })
  },
  cartons(c, r) {
    for (let i = 0; i < 2; i++) { const [x, y] = spot(r, 0.1), w = 430 - i * 170, h = 300 - i * 90; put(c, x, y, (r() - 0.5) * 1.2 + i, () => {
      resting(c, true); c.fillStyle = i ? '#a98a60' : '#97764c'; rag(c, r, w, h, 7); c.fill(); resting(c, false)
      c.save(); rag(c, r, w, h, 5); c.clip(); for (let k = -w / 2; k < w / 2; k += 5) { c.fillStyle = `rgba(60,40,20,${0.03 + r() * 0.05})`; c.fillRect(k, -h / 2, 2, h) } c.fillStyle = 'rgba(40,26,12,.4)'; c.fillRect(-w / 2, -h * 0.24, w, 4); c.fillRect(-w / 2, h * 0.24, w, 4); c.fillStyle = 'rgba(215,190,150,.7)'; c.fillRect(-26, -h / 2, 52, h)
      c.fillStyle = 'rgba(50,34,20,.65)'; c.fillRect(w * 0.18, -h * 0.12, w * 0.2, 12); c.fillRect(w * 0.18, -h * 0.03, w * 0.13, 8)
      // Wet at one end
      const g = c.createLinearGradient(-w / 2, 0, -w * 0.1, 0); g.addColorStop(0, 'rgba(45,30,16,.6)'); g.addColorStop(1, 'rgba(45,30,16,0)'); c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w * 0.4, h); c.restore()
    }) }
  },
  sweepings(c, r) {
    specks(c, r, 180, ['#6b5538', '#4d3b26', '#8c7a55', '#7d6a3c', '#39301f', '#a08d64'], [1.2, 8], 0.42, 0.55)
    for (let i = 0; i < 14; i++) {
      const [x, y] = spot(r, i < 5 ? 0.16 : 0.37)
      put(c, x, S / 2 + (y - S / 2) * 0.62, r() * 6.28, () => fallen(c, r))
    }
  },
  dust(c, r) {
    for (let i = 0; i < 46; i++) { const x = S * (0.14 + r() * 0.72), y = S / 2 + (r() - 0.5) * S * 0.42 * (0.4 + r() * 0.6); cloud(c, x, y, 34 + r() * 62, r() < 0.5 ? '150,128,98' : '136,115,87', 0.15 + r() * 0.12) }
    specks(c, r, 260, ['rgba(120,100,74,.7)', 'rgba(92,76,56,.7)', 'rgba(168,148,116,.7)'], [0.8, 3], 0.44, 0.55)
  },
  gum(c, r) { for (let i = 0; i < 19; i++) { const [x, y] = spot(r, 0.45), q = (8 + r() * 11) * MM; cloud(c, x, y, q * 1.7, '34,31,29', 0.3); c.fillStyle = `rgba(${r() < 0.75 ? '42,39,37' : '168,162,152'},${0.5 + r() * 0.35})`; c.beginPath(); c.ellipse(x, y, q, q * (0.75 + r() * 0.25), r() * 6, 0, 7); c.fill() } },
  seep(c, r) {
    // Liquid that ran out from under a heap
    for (let i = 0; i < 24; i++) { const [x, y] = spot(r, 0.24); cloud(c, x, y, 44 + r() * 70, '26,22,17', 0.24) }
    for (let i = 0; i < 4; i++) { let x = S * (0.34 + r() * 0.32), y = S * 0.5; for (let k = 0; k < 20; k++) { cloud(c, x, y, 17 - k * 0.5, '24,20,15', 0.3); x += (r() - 0.5) * 14; y += 9 } }
  },
  spit(c, r) { for (let i = 0; i < 4; i++) { const [x, y] = spot(r, 0.28), q = 16 + r() * 22; cloud(c, x, y, q * 1.3, '112,28,18', 0.62); for (let k = 0; k < 16; k++) { const a = r() * 6.28, d = q * (0.6 + r() * 1.6); c.fillStyle = `rgba(118,30,18,${0.4 + r() * 0.4})`; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, (1 + r() * 4) * MM * 1.4, 0, 7); c.fill() } } },
}
export function drawScrap(n: Scrap): HTMLCanvasElement {
  const e = document.createElement('canvas'); e.width = e.height = S
  const c = e.getContext('2d')!
  DRAW[n](c, dice(SCRAPS.indexOf(n) * 977 + 31))
  return e
}
