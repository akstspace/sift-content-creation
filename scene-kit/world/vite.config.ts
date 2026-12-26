import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

const DIR = join(import.meta.dirname, 'src/textures')
const aliases:Record<string,string> = JSON.parse(readFileSync(join(DIR,'aliases.json'),'utf8'))
// Replacing a shared surface with its own local photograph takes precedence.
const source = (key:string) => aliases[key] && !existsSync(join(DIR,key)) ? aliases[key] : key
/** One script per country with its textures, loaded when you go there. Country folders have two-letter names. */
const countries = () => readdirSync(DIR).filter((n) => /^[a-z]{2}$/.test(n) && existsSync(join(DIR, `${n}.json`)))
/** Pictures several countries use now and then, one script each: x-tower-fins.js and so on */
const extras = () => (existsSync(join(DIR, 'extra.json')) ? Object.keys(JSON.parse(readFileSync(join(DIR, 'extra.json'), 'utf8'))).map((n) => `x-${n}`) : [])
type Picture = (key:string) => string
const pack = (code: string, picture:Picture) => {
  const extra = code.startsWith('x-'), dir = extra ? 'extra' : code
  const all = JSON.parse(readFileSync(join(DIR, `${dir}.json`), 'utf8'))
  const meta = extra ? { [code.slice(2)]: all[code.slice(2)] } : all
  const pics = Object.fromEntries(Object.keys(meta).map(n=>[n,picture(`${dir}/${n}.webp`)]))
  return `(globalThis.GT_PACKS??={})[${JSON.stringify(code)}]=${JSON.stringify({meta,pics})}\n`
}
const packs = (): Plugin => ({
  name: 'country-packs',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const code = /^\/packs\/([a-z]{2}|x-[a-z0-9-]+)\.js/.exec(req.url ?? '')?.[1]
      if (!code || !(code.length === 2 ? countries() : extras()).includes(code)) return next()
      res.setHeader('Content-Type', 'text/javascript')
      res.end(pack(code,key=>`/src/textures/${source(key)}`))
    })
  },
})

/** Store 15 bits per UTF-16 code unit, versus 12 for base64 at the same
 * byte cost. U+3000..AFFF contains no string delimiters, line breaks or
 * surrogate pairs. The BOM takes precedence over document encoding.
 * Classic scripts work even on file:// where fetch is restricted. */
function literal(data:Buffer) {
  if (data.toString('ascii',8,12)!=='WEBP') throw new Error('Expected WebP')
  const out = Buffer.alloc(Math.ceil(data.length*8/15)*2)
  let bits=0, value=0, at=0
  for (const byte of data) {
    value |= byte << bits; bits += 8
    if (bits < 15) continue
    out.writeUInt16LE(0x3000+(value & 32767),at)
    value >>>= 15; bits -= 15; at += 2
  }
  if (bits) out.writeUInt16LE(0x3000+value,at)
  return `"${out.toString('utf16le')}"`
}

/** Manifests carry handles only. Expand a compressed image at first use, so
 * an unused costume, door or portrait does not require a Blob or a decoder. */
const pictures = (): Plugin => {
  const keys = new Set<string>()
  return {
    name: 'pictures', apply: 'build', enforce: 'pre',
    load(id) {
      const file = /^(.*\.webp)\?inline$/.exec(id)?.[1]
      if (!file) return
      const key = relative(DIR, file).split(sep).join('/')
      keys.add(key)
      return `export default globalThis.GT_PICS[${JSON.stringify(key)}]`
    },
    transformIndexHtml: () => [{ tag: 'script', attrs: { src: 'packs/pictures.js' }, injectTo: 'body' }],
    writeBundle(o) {
      const dir = join(o.dir!, 'packs')
      mkdirSync(dir, {recursive:true})
      const shared = new Set(Object.keys(aliases).filter(k=>source(k)!==k).map(source))
      const emit = (code:string,make:(picture:Picture)=>string) => {
        const entries:string[] = []
        const manifest = make(key=>{
          key = source(key)
          const handle = shared.has(key) ? `webp:shared/${key}` : `webp:${key}`
          if (code!=='shared' && shared.has(key)) return handle
          entries.push(`${JSON.stringify(handle)}:${literal(readFileSync(join(DIR,key)))}`)
          return handle
        })
        const script = `Object.assign(globalThis.GT_WEBP??={},{${entries.join(',')}});\n${manifest}`
        writeFileSync(join(dir,`${code}.js`),'\ufeff'+script,'utf16le')
      }
      emit('pictures',picture=>`globalThis.GT_PICS=${JSON.stringify(Object.fromEntries([...keys].sort().map(key=>[key,picture(key)])))}\n`)
      emit('shared',picture=>{
        const pics = Object.fromEntries([...shared].map(key=>[key,picture(key)]))
        return `(globalThis.GT_PACKS??={}).shared={meta:{},pics:${JSON.stringify(pics)}}\n`
      })
      for (const code of [...countries(), ...extras()]) emit(code,picture=>pack(code,picture))
    },
  }
}

// One HTML file plus the packs folder: works from any static host and when opened from disk (browsers refuse module workers there, hence iife).
export default defineConfig({ plugins: [pictures(), viteSingleFile(), packs()], build: { target: 'es2022', chunkSizeWarningLimit: 40000 }, worker: { format: 'iife' }, server: { hmr: false } })
