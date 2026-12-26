// Export GLBs: node tools/landmarks/make.mjs [id ...]
// Update placement metadata without writing models: add --survey before the IDs.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { recipes, landmark } from './recipes.mjs'
import attractions from './attractions.mjs'

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../models/landmarks')
const sites = JSON.parse(readFileSync(join(HERE, 'attractions.json'), 'utf8'))

// build-library.mjs reads the checked-in search terms. Catch drift before building any models.
export function checkAttractions() {
  assert.deepEqual(Object.keys(attractions), Object.keys(sites), 'Recipe IDs and order must match attractions.json')
  const missing = new Set(Object.keys(sites))
  let section
  for (const line of readFileSync(join(HERE, '../words.txt'), 'utf8').split(/\r?\n/)) {
    if (line.startsWith('[')) { section = line; continue }
    const id = line.split('|', 1)[0].trim()
    if (!Object.hasOwn(sites, id)) continue
    const { name, tags, where } = sites[id]
    const expected = `${id} | ${name} | ${tags.join(', ')} | ${where.join(', ')}`
    if (!missing.delete(id)) throw new Error(`Duplicate ${id} in words.txt`)
    if (section !== '[landmark]' || line !== expected) throw new Error(`Expected in words.txt under [landmark]: ${expected}`)
  }
  if (missing.size) throw new Error(`Missing landmarks in words.txt: ${[...missing].join(', ')}`)
}

function make(ids) {
  checkAttractions()
  const survey = ids[0] === '--survey'
  if (survey) ids.shift()
  else mkdirSync(OUT, { recursive: true })
  const table = join(HERE, 'places.json'), places = JSON.parse(readFileSync(table, 'utf8'))
  for (const id of ids.length ? ids : Object.keys(recipes)) {
    const t = Date.now()
    try {
      const r = landmark(id, survey ? undefined : join(OUT, `${id}.glb`))
      const { solid } = r
      if (sites[id]) {
        const { at, turn, clear, quiet, stone } = sites[id]
        places[id] = { at, turn, clear, solid, quiet, stone }
      } else if (places[id]) places[id].solid = solid
      console.log(id.padEnd(22), r.size.join(' x '), 'm,', Math.round(r.triangles / 1000), 'k triangles,', (r.bytes / 1e6).toFixed(1), 'MB,', Date.now() - t, 'ms', r.middle.join(' '))
    } catch (e) {
      console.error(id, e.stack.split('\n').slice(0, 3).join(' | '))
      process.exitCode = 1
    }
  }
  if (process.exitCode || !survey) return
  // The streets leave room for them and nobody walks through them.
  const json = `{\n${Object.entries(places).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`
  writeFileSync(join(resolve(HERE, process.env.WORLD ?? '../../world'), 'src/world/landmarks.json'), json)
  writeFileSync(table, json)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) make(process.argv.slice(2))
