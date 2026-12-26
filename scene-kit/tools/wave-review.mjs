// Compare a fixed shot of a reflecting pool on independent render paths.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkShaders, KIT, LIB, launch, open, serve } from '../kit/stage.mjs'

const out = resolve(process.argv[2] ?? join(KIT,'out/waves'))
mkdirSync(out,{recursive:true})
const server = await serve()
let browser
try {
  browser = await launch()
  const page = await open(browser,server.url,{size:[480,270],film:true,studio:true,foliage:false,cast:2,range:60,map:join(LIB,'studio-map')})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  const captures = await page.evaluate(async () => {
    const { Set } = await import('/kit/director.mjs')
    const S = new Set({studio:0x7087a3,lighting:'daylight',hour:18.9,wind:0,
      effects:{grain:0,fogDensity:0,reflections:0,waveDirection:74,waveStrength:1.55}},24,[])
    await S.start()
    S.structure([[24,5,.25,9,0,2.5,0xab9a84]],{material:'tex:aged-lime'})
    const stone = [[17,.5,2,7.8,0,.25,0x897d6d]]
    for (let x=-8;x<=8;x+=2) {
      stone.push([.33,4,.34,7.6,x,2.48,0xcec4af])
      S.emit(S.structure([[.17,1.8,.17,7.35,x,2.6]]),0xffb75d,4)
    }
    S.structure(stone,{material:'tex:flagstone'})
    S.planar(3,0,.32,17,8,{waterDepth:.3,colour:0x173c40,reflectivity:.53,roughness:.08})
    S.shoot({d:-.6,s:-1.6,y:1.19},{d:5.2,s:.2,y:.37},32)
    await S.ready()
    const canvas = Object.assign(document.createElement('canvas'), {width:innerWidth,height:innerHeight})
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    const draws = {}, images = {}
    function frame(n,key) {
      S.step(!!key,n/24)
      if (!key) return
      if (gt.renderer.getContext().isContextLost()) throw new Error('WebGL context lost')
      ctx.drawImage(gt.renderer.domElement,0,0)
      draws[key] = ctx.getImageData(72,145,336,104).data
      images[key] = canvas.toDataURL('image/png').split(',')[1]
    }
    gt.resetExposure(1.16)
    frame(-1,'warmup'); frame(0,'start')
    for(let i=1;i<=8;i++) frame(i,'frame'+i)
    frame(0,'reset')
    for(let i=1;i<=8;i++) frame(i,i===8?'sparse':undefined)
    S.effects.waveSpeed = 0
    for(let i=9;i<=16;i++) frame(i,i===16?'paused':undefined)
    S.effects.waveStrength = 0
    frame(17,'flat'); frame(18,'still')
    const diff = (a,b) => draws[a].reduce((sum,v,i)=>sum+Math.abs(v-draws[b][i]),0)*4/(3*draws[a].length)
    return { pictures:Object.fromEntries(['start','frame4','frame8','flat'].map(id=>[id,images[id]])),
      changes:{travel:diff('start','frame8'),sparse:diff('frame8','sparse'),pause:diff('sparse','paused'),
        flatten:diff('paused','flat'),still:diff('flat','still')} }
  })
  checkShaders(page)
  assert.deepEqual(errors,[])
  for (const [id,png] of Object.entries(captures.pictures)) writeFileSync(join(out,id+'.png'),Buffer.from(png,'base64'))
  const {travel,sparse,pause,flatten,still} = captures.changes
  console.log('Mean absolute RGB changes in pool:',captures.changes)
  assert.ok(travel>1 && flatten>1,'Wave motion should change the reflected lights')
  assert.ok(sparse<.1 && pause<.1 && still<.1,'Skipped draws or a pause changed the water')
} finally { await browser?.close(); server.close() }
