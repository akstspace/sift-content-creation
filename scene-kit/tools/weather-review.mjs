// node tools/weather-review.mjs [out] — check ordinary placements in one daylight studio.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkShaders, KIT, LIB, launch, open, serve } from '../kit/stage.mjs'

const out = resolve(process.argv[2] ?? join(KIT, 'out/weather'))
const library = JSON.parse(readFileSync(join(LIB, 'index.json'), 'utf8'))
mkdirSync(out, { recursive: true })
const server = await serve()
let browser
try {
  browser = await launch()
  const p = await open(browser, server.url, { name: 'weather', size: [432, 240], film: true,
    studio: true, foliage: false, cast: 2, range: 60, map: join(LIB, 'studio-map') })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.type() === 'error' && !/503/.test(m.text())) errors.push(m.text().slice(0, 800)) })
  await p.evaluate(async library => {
    const { Set } = await import('/kit/director.mjs')
    const S = new Set({ studio: 0xc9d2d6, lighting: 'daylight', hour: 11.25, captions: false,
      wind: 0, effects: { grain: 0, fogDensity: 0 } }, 24, library)
    await S.start()
    // Static props, no physics or occupants. Keep each subject in its own column.
    S.put('lamp-paris', -.25, 3.1, { scale: .8 })
    S.put('bench-painted', .6, 1.36, { scale: 1.32, turn: -13 })
    S.put('van', 0, -1.8, { scale: .76, turn: 46, driver: false, passengers: 0 })
    await S.ready()
    S.shoot({ d: 9.6, s: 0, y: 4.2 }, { d: 0, s: 0, y: 1.6 }, 28)
    S.step(false, 0)
    gt.resetExposure(1.13)
    const w = innerWidth, h = innerHeight
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })
    let dry
    window.capture = stage => {
      S.wetness = stage === 'wet' ? 1 : 0
      S.step(true, 0)
      if (gt.renderer.getContext().isContextLost()) throw new Error('WebGL context lost')
      ctx.drawImage(gt.renderer.domElement, 0, 0, w, h)
      const data = ctx.getImageData(0, 0, w, h).data
      dry ??= data
      // Count visible changes separately so a large vehicle cannot mask an inert lamp or bench.
      const changed = { lamp: 0, bench: 0, van: 0 }
      let sum = 0
      for (let i = 0; i < data.length; i += 4) {
        const delta = Math.abs(data[i] - dry[i]) + Math.abs(data[i+1] - dry[i+1]) + Math.abs(data[i+2] - dry[i+2])
        sum += delta
        const x = (i / 4 % w) / w
        if (delta >= 12) changed[x < .245 ? 'lamp' : x < .45 ? 'bench' : 'van']++
      }
      return { mean: sum / (3 * w * h), changed, png: stage === 'repeat' ? null : ctx.canvas.toDataURL().split(',')[1] }
    }
  }, library)
  const failures = []
  for (const stage of ['dry', 'repeat', 'wet', 'dry-restored']) {
    const { png, mean, changed } = await p.evaluate(stage => capture(stage), stage)
    checkShaders(p)
    assert.deepEqual(errors, [])
    if (png) writeFileSync(join(out, `${stage}.png`), Buffer.from(png, 'base64'))
    console.log(`${stage} vs dry: mean absolute RGB change ${mean.toFixed(5)}, changed pixels`, changed)
    if (stage === 'wet') {
      for (const [subject, count] of Object.entries(changed)) {
        if (count < 16) failures.push(`${subject}: too few pixels responded to wetness (${count})`)
      }
    } else if (mean >= .02 || Math.max(...Object.values(changed)) >= 4) failures.push(`${stage}: dry frame drifted from baseline`)
  }
  assert.ok(!failures.length, failures.join('; '))
} finally { await browser?.close(); server.close() }
