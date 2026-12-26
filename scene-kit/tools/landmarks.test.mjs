// Published catalog, map and a small end-to-end GLB round trip without a browser.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { physicsProfile } from '../kit/physics-profiles.mjs'
import { search } from '../kit/search.mjs'
import attractions from './landmarks/attractions.mjs'
import { checkAttractions } from './landmarks/make.mjs'
import { recipes, landmark } from './landmarks/recipes.mjs'
import { serve } from '../kit/stage.mjs'

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const sites = json('landmarks/attractions.json'), ids = Object.keys(sites)
const library = json('../kit/library/index.json')

test('58 distinct attractions have matching recipe keys and search terms', () => {
  checkAttractions()
  assert.equal(ids.length, 58)
  assert.equal(new Set(ids.map(id => sites[id].name)).size, ids.length)
  for (const id of ids) {
    assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    assert.equal(typeof attractions[id], 'function', id)
    assert.ok(sites[id].name.trim() && sites[id].tags.length && sites[id].where.length, id)
  }
})

test('the world and stage share each surveyed location, clearance and solid footprint', () => {
  const places = json('landmarks/places.json')
  assert.deepEqual(json('../world/src/world/landmarks.json'), places)
  assert.deepEqual(json('../kit/library/landmarks.json'), places)
  for (const id of ids) {
    const site = sites[id], place = places[id]
    assert.ok(place, id)
    for (const key of ['at', 'turn', 'clear', 'quiet', 'stone']) assert.deepEqual(place[key], site[key], `${id}.${key}`)
    for (const shapes of [place.clear, place.solid]) {
      assert.ok(shapes?.length, id)
      for (const shape of shapes) {
        assert.ok([3, 4, 5].includes(shape.length) && shape.every(Number.isFinite), id)
        assert.ok(shape.slice(2, 4).every(n => n > 0), `${id}: ${shape}`)
      }
    }
  }
})

test('each indexed landmark has a measured model, survey origin and fixed building profile', () => {
  const entries = library.filter(q => Object.hasOwn(sites, q.id))
  assert.deepEqual(entries.map(q => q.id), ids)
  for (const q of entries) {
    const { id } = q, site = sites[id]
    assert.equal(q.kind, 'landmark', id)
    for (const key of ['name', 'tags', 'where', 'at']) assert.deepEqual(q[key], site[key], `${id}.${key}`)
    assert.equal(q.origin, true, id)
    assert.equal(q.facing, site.turn, id)
    assert.equal(q.file, `landmarks/${id}.glb`)
    assert.ok(Object.hasOwn(recipes,id), id)
    assert.ok(q.size?.length === 3 && q.size.every(n => Number.isFinite(n) && n > 0), id)
    assert.ok(Number.isInteger(q.triangles) && q.triangles > 0, id)
    const profile = physicsProfile(q)
    assert.equal(profile.mode, 'fixed', id)
    assert.equal(profile.material, site.material, id)
    assert.equal(profile.mass, site.mass, id)
  }
})

test('all catalog landmarks resolve through the same offline registry', async t => {
  const ids = library.filter(q=>q.kind==='landmark').map(q=>q.id)
  assert.equal(ids.length,100)
  assert.deepEqual(Object.keys(recipes).sort(),ids.sort())
  const server = await serve()
  t.after(()=>server.close())
  const get = id=>fetch(`${server.url}/models/landmarks/${id}.glb`)
  assert.equal((await get('absent-site')).status,404)
  assert.throws(()=>landmark('constructor'),/Unknown landmark/)
  const id='india-gate', results = await Promise.all([get(id),get(id)])
  const {data} = landmark(id)
  for (const response of results) {
    assert.equal(response.headers.get('content-type'),'model/gltf-binary')
    assert.equal(Buffer.from(await response.arrayBuffer()).equals(data),true)
  }
})

test('search finds alternate names, abbreviations and unaccented spellings', () => {
  assert.equal(search(library, 'namdaemun')[0]?.id, 'sungnyemun')
  assert.equal(search(library, 'kicc')[0]?.id, 'kenyatta-convention-centre')
  assert.equal(search(library, 'sagrada familia')[0]?.id, 'sagrada-familia')
})
