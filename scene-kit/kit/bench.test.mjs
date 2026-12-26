import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { assembleBench, benchSeats } from './bench.mjs'
import catalog from './library/index.json' with {type:'json'}

test('the modular bench is joined, centred and measured without its spare parts', () => {
  const bench = catalog.find(q => q.id === 'bench-modular')
  assert.deepEqual(bench.seats,benchSeats)
  const doc = JSON.parse(readFileSync(new URL(`../models/${bench.file}`,import.meta.url)))
  const scene = new T.Group()
  for (const n of doc.nodes) {
    const [prim] = doc.meshes[n.mesh].primitives, pos = doc.accessors[prim.attributes.POSITION]
    const m = new T.Mesh()
    m.name = n.name
    m.geometry.boundingBox = new T.Box3(new T.Vector3(...pos.min), new T.Vector3(...pos.max))
    m.userData.faces = doc.accessors[prim.indices].count/3
    if (n.translation) m.position.fromArray(n.translation)
    if (n.rotation) m.quaternion.fromArray(n.rotation)
    scene.add(m)
  }
  assembleBench(scene)
  assert.ok(scene.children.every(m=>!m.name.startsWith('connector_')))
  assert.equal(scene.children.reduce((sum,m)=>sum+m.userData.faces,0),bench.triangles)
  const box = new T.Box3().setFromObject(scene)
  assert.deepEqual(box.getSize(new T.Vector3()).toArray().map(n=>+n.toFixed(2)),bench.size)
  const parts = scene.children.map(m=>new T.Box3().setFromObject(m).expandByScalar(.002))
  const joined = new Set(parts.filter(b=>b.min.y < .01))
  assert.equal(joined.size,3)
  for (const a of joined) for (const b of parts) if (a.intersectsBox(b)) joined.add(b)
  assert.deepEqual(scene.children.filter((m,i)=>!joined.has(parts[i])).map(m=>m.name),[])
})
