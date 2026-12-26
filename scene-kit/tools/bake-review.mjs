// Check the production caches in an actual studio. Keep the shot clock
// fixed, count shadow submissions and compare unencoded RGB values.
import assert from 'node:assert/strict'
import { checkShaders, launch, open, serve, LIB } from '../kit/stage.mjs'
import { join } from 'node:path'

const server = await serve()
let browser
try {
  browser = await launch()
  const page = await open(browser,server.url,{size:[320,180],film:true,studio:true,cast:2,foliage:false,map:join(LIB,'studio-map')})
  const result = await page.evaluate(async () => {
    const { Set } = await import('/kit/director.mjs')
    const S = new Set({studio:0x868690,captions:false,hour:11,effects:{reflections:0}},24)
    await S.start()
    const block = S.structure([[1,1,1,0,0,.5,0xa97357]])
    await S.ready()
    const {renderer} = gt
    const draw = renderer.renderBufferDirect.bind(renderer)
    let submissions=0
    renderer.renderBufferDirect = (...args) => {
      if (args[4]===block && args[3].isMeshDepthMaterial) submissions++
      return draw(...args)
    }
    const ctx = Object.assign(document.createElement('canvas'), {width:innerWidth,height:innerHeight}).getContext('2d',{willReadFrequently:true})
    S.shoot({d:4,s:2,y:1.75},{d:0,s:0,y:.5},32)
    gt.sky.setShadow(512,18)
    gt.resetExposure(1.13)
    let first
    function frame() {
      submissions=0
      S.step(true,0)
      ctx.drawImage(renderer.domElement,0,0)
      const {data} = ctx.getImageData(0,0,innerWidth,innerHeight)
      first ??= data
      return { submissions, differences:data.reduce((n,x,i)=>n+Number(x!==first[i]),0) }
    }
    for (let i=0;i<4;i++) frame()
    first=undefined
    const held=frame(), x=block.position.x
    block.position.x+=.6
    const moved=frame()
    block.position.x=x
    const placed=frame()
    S.effects.temperature=-.8; S.effects.contrast=1.27
    const graded=frame()
    S.effects={}
    const restored=frame()
    S.shoot({d:4,s:-1,y:1.75},{d:0,s:0,y:.5},32)
    const cut=frame()
    return {held,moved,placed,graded,restored,cut}
  })
  checkShaders(page)
  console.log(result)
  for (const stage of ['held','graded','restored']) assert.equal(result[stage].submissions,0,stage)
  for (const stage of ['moved','placed','cut']) assert.ok(result[stage].submissions>0,stage)
  for (const stage of ['placed','restored']) assert.equal(result[stage].differences,0,stage)
  for (const stage of ['moved','graded','cut']) assert.ok(result[stage].differences>500,stage)
} finally { await browser?.close(); server.close() }
