// Compare all built pack entries to source WebPs, including shared aliases.
//   node tools/verify-pictures.mjs [stage] [reference source texture directory]
// On Node 22.12–22.17, add --experimental-strip-types before the tool path.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { unpackPicture } from '../world/src/textures/unpack.ts'

const packs = join(resolve(process.argv[2] ?? join(import.meta.dirname,'../stage')), 'packs')
const dir = resolve(process.argv[3] ?? join(import.meta.dirname,'../world/src/textures'))
const read = name => JSON.parse(readFileSync(join(dir,name)))
const aliases = existsSync(join(dir,'aliases.json')) ? read('aliases.json') : {}
function load(code) {
  const filename = `${code}.js`, scope = {}
  const script = readFileSync(join(packs,filename),'utf16le')
  assert.equal(script.charCodeAt(0),0xfeff,filename)
  runInNewContext(script,scope,{filename})
  return scope
}
const shared = load('shared'), {GT_PICS:common,GT_WEBP:base} = load('pictures')
const sharedPics = shared.GT_PACKS.shared.pics
assert.deepEqual(Object.values(sharedPics).sort(),Object.keys(shared.GT_WEBP).sort())
const expectedCommon = ['base','body','people','portrait','portrait/lids','portrait/detail','plants','street']
  .flatMap(folder=>readdirSync(join(dir,folder)).filter(f=>f.endsWith('.webp')).map(f=>`${folder}/${f}`))
for (const name of ['algae','foam','feather','leaf-brown','leaf-willow','leaf-yellow']) expectedCommon.push(`water/${name}.webp`)
assert.deepEqual(Object.keys(common).sort(),expectedCommon.sort())
let total=0, size=0
const visited = new Set()
function verify(key,handle,bytes) {
  const name = existsSync(join(dir,key)) ? key : aliases[key]
  const input = readFileSync(join(dir,name))
  assert.ok(bytes[handle],`${key} has no payload`)
  assert.ok(input.equals(unpackPicture(bytes[handle])),`${key} changed`)
  visited.add(handle); total++; size+=input.length
}
for (const [key,handle] of Object.entries(common)) verify(key,handle,base)
let payloads = Object.keys(base).length+Object.keys(shared.GT_WEBP).length
const extra = read('extra.json')
const codes = readdirSync(dir).filter(n=>/^[a-z]{2}$/.test(n) && existsSync(join(dir,`${n}.json`)))
for (const code of [...codes,...Object.keys(extra).map(name=>`x-${name}`)]) {
  const {GT_PACKS,GT_WEBP} = load(code)
  const {meta,pics} = GT_PACKS[code], own = code.startsWith('x-') ? 'extra' : code
  payloads+=Object.keys(GT_WEBP).length
  const expected = own==='extra' ? {[code.slice(2)]:extra[code.slice(2)]} : read(`${code}.json`)
  assert.deepEqual(JSON.parse(JSON.stringify(meta)),expected)
  assert.deepEqual(Object.keys(pics).sort(),Object.keys(expected).sort())
  for (const name in expected) verify(`${own}/${name}.webp`,pics[name],pics[name].startsWith('webp:shared/') ? shared.GT_WEBP : GT_WEBP)
}
assert.equal(visited.size,payloads)
console.log(`${total} WebP references, ${visited.size} unique payloads, ${size} bytes verified across ${codes.length} countries`)
