// Compare the same camera and simulation sequence against a frozen build.
// Select a short span: every live tick runs; measured draws include PNG readback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { KIT } from '../kit/stage.mjs'
import { mediaTool } from '../kit/programs.mjs'
import { selectFrames } from '../kit/frame-selection.mjs'

const {positionals,values} = parseArgs({allowPositionals:true,options:{kit:{type:'string'},shot:{type:'string'},at:{type:'string'},reference:{type:'string'}}})
if (positionals.length!==2 || !values.shot || !values.at) throw new Error('perf-review.mjs film.mjs out --shot id --at start-end [--kit DIR] [--reference DIR]')
const [file,out] = positionals.map(v=>resolve(v)), reference = values.reference && resolve(values.reference)
const {launch,open,serve,checkShaders,LIB} = await import(pathToFileURL(join(resolve(values.kit??KIT),'kit/stage.mjs')))
const film = (await import(pathToFileURL(file))).default, shot = film.shots.find(s=>s.id===values.shot)
if (!shot?.min || shot.say?.length || film.characters?.length) throw new Error('Use a fixed-duration, dialogue-free shot without external cast files')
const fps = film.fps??24, size = film.size??[1920,1080], frames = selectFrames(values.at,Math.round(shot.min*fps))
if (!frames.every((n,i)=>n===frames[0]+i)) throw new Error('Select consecutive frames')
if (shot.lockScene===false) throw new Error('Use a locked shot for reproducible comparisons')
const hash = data=>createHash('sha256').update(data).digest('hex')
const settings = {film:hash(readFileSync(file)),shot:shot.id,fps,size,quality:film.quality??'high',frames}
const server = await serve(file)
const timer = performance.now(), samples = []
let browser
try {
  if (existsSync(join(out,'performance.json'))) throw new Error('Output already exists')
  mkdirSync(out,{recursive:true})
  browser = await launch()
  const page = await open(browser,server.url,{...settings,film:true,studio:!!film.studio,place:film.place,cast:film.castSlots,
    range:film.range,month:film.month,foliage:film.foliage,map:film.studio&&!film.place?join(LIB,'studio-map'):join(dirname(file),'map')})
  const errors = []
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{ if (m.type()==='error' && !/503/.test(m.text())) errors.push(m.text().slice(0,500)) })
  const loaded = performance.now()
  await page.evaluate(async ([file,id,fps,first])=>{
    const {Set} = await import('/kit/director.mjs'), film = (await import(`/film/${file}`)).default
    const shot = film.shots.find(q=>q.id===id), S = new Set(film,fps,await (await fetch('/library/index.json')).json())
    await S.start(); S.shot = shot; S.long = shot.min; S.cues = []; S.cue = ()=>0
    await document.fonts.ready; await film.setup?.(S); await shot.setup?.(S); await S.ready(); S.setupComplete=true
    const pre = Math.round(fps*(shot.preRoll??1.5)), start = shot.startTime??0, settle = fps*(film.studio ? .5 : 5)
    shot.frame(S,-pre/fps,0)
    const w=gt.world
    if (!film.studio) {
      const deadline = performance.now()+90000
      for (;;) {
        gt.prepareMap(S.cam)
        if(w.isReady(S.cam.x,S.cam.z) && !w.status.loading && !w.detailBusy && !w.workers.some(v=>v.busy)) break
        if(performance.now()>deadline) throw new Error('No stable map')
        await new Promise(resolve=>setTimeout(resolve,40))
      }
      if([...w.chunks.values()].some(c=>c.state==='failed')) throw new Error('Incomplete map')
      w.copies.snapshot(S.cam.x,S.cam.z)
    }
    for(let i=0;i<settle;i++) { S.step(false,start-(pre+settle-i)/fps); if(i%6===5) await new Promise(resolve=>setTimeout(resolve,0)) }
    if (!shot.keep && !film.studio) S.strike(shot)
    for(let i=pre;i>0;i--) {shot.frame(S,-i/fps,0); S.step(i===1 && film.wetness>0,start-i/fps)}
    if(pre) S.simulation?.runtime?.rehearse(1/fps)
    if(!film.studio && !gt.lockScene()) throw new Error('Map lock failed')
    gt.resetExposure(shot.exposure??film.exposure)
    window.sample = (i,draw=true)=>{
      S.live=true; S.speechTime=i/fps
      shot.frame(S,i/fps,i/fps/shot.min); S.say(''); S.step(draw,start+i/fps)
      const {calls,triangles} = gt.renderer.info.render
      return {i,calls,triangles,camera:{...S.cam},culling:gt.culling?.stats}
    }
    for(let i=0;i<first;i++) window.sample(i,i===0 || i===first-1)
  },[encodeURIComponent(basename(file)),shot.id,fps,frames[0]])
  await page.screenshot({type:'png'}) // finish warm-up work before starting the timer
  checkShaders(page); assert.deepEqual(errors,[])
  const warmed = performance.now()
  for (const [j,i] of frames.entries()) {
    const t = performance.now(), stats = await page.evaluate(n=>window.sample(n),i)
    const png = await page.screenshot({type:'png'}), ms = performance.now()-t
    checkShaders(page); assert.deepEqual(errors,[])
    writeFileSync(join(out,`${j}.png`),png,{flag:'wx'})
    samples.push({...stats,ms,pngBytes:png.length,hash:hash(png)})
    console.log({i,ms,calls:stats.calls,triangles:stats.triangles,culling:stats.culling})
  }
  const browserVersion=browser.version()
  await browser.close(); browser=undefined
  const movie=join(out,'sample.mp4'), ffmpeg=mediaTool('ffmpeg'), common=['-v','error','-threads','1','-filter_threads','1']
  const begin=performance.now()
  execFileSync(ffmpeg,[...common,'-framerate',String(fps),'-i',join(out,'%d.png'),'-c:v','libx264','-threads','1','-preset','medium','-crf','17','-pix_fmt','yuv420p','-r',String(fps),movie])
  const encodeMs = performance.now()-begin
  const decode=(dir,video)=>execFileSync(ffmpeg,[...common,'-i',join(dir,video?'sample.mp4':'%d.png'),'-pix_fmt','rgb24','-f','framemd5','-']).toString().split('\n').filter(l=>l && !l.startsWith('#')).map(l=>l.split(',').at(-1).trim())
  const rgb=decode(out,false), encoded=decode(out,true)
  assert.equal(rgb.length,frames.length); assert.equal(encoded.length,frames.length)
  const sum = name => samples.reduce((a,b)=>a+b[name],0), ms = sum('ms')
  const result={settings,browserVersion,loadMs:loaded-timer,warmupMs:warmed-loaded,ms,fps:frames.length*1000/ms,encodeMs,
    bytes:statSync(movie).size,mp4Sha256:hash(readFileSync(movie)),pngBytes:sum('pngBytes'),calls:sum('calls'),triangles:sum('triangles'),rgb,encoded,samples}
  console.log({ms,fps:result.fps,bytes:result.bytes,triangles:result.triangles})
  writeFileSync(join(out,'performance.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'})
  if(reference && reference!==out) {
    const base=JSON.parse(readFileSync(join(reference,'performance.json')))
    assert.deepEqual(settings,base.settings);assert.equal(browserVersion,base.browserVersion)
    assert.deepEqual(samples.map(s=>s.camera),base.samples.map(s=>s.camera))
    assert.deepEqual(encoded,base.encoded,'Decoded video pixels differ')
    if (base.mp4Sha256) assert.equal(result.mp4Sha256,base.mp4Sha256,'Encoded files differ')
    assert.deepEqual(rgb,base.rgb,'Source pixels differ')
    console.log('Identical camera, source and encoded frames')
  }
} finally { await browser?.close();server.close() }
