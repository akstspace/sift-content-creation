import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { refineSkin } from './animal-contour.mjs'
import { preserveWinding } from './animal-winding.mjs'

// Two thin, counterclockwise faces with separate copies of the same edge.
function face(top) {
  const g = new T.BufferGeometry()
  const points = top ? [0,1,0, 1,1,0, .5,1.0625,0] : [1,1,0, 0,1,0, .5,.9375,0]
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(new Uint16Array(12),4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0],4))
  g.setIndex([0,1,2]); g.computeVertexNormals()
  refineSkin(T,g)
  const p = g.attributes.position
  p.setY(3,1.046875) // folds only the upper face's centre child
  p.setZ(4,.015625) // harmless bulge out of the parent plane
  return new T.SkinnedMesh(g)
}

function areas({ geometry:g }) {
  const vertex = i => new T.Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(i))
  return [0,3,6,9].map(i => {
    const a = vertex(i)
    return vertex(i+1).sub(a).cross(vertex(i+2).sub(a)).z
  })
}

test('one folded child repairs both seam copies and keeps unrelated bulges', () => {
  const upper = face(true), lower = face(false), scene = new T.Scene().add(lower,upper)
  assert.ok(areas(upper)[3] < 0 && areas(lower).every(x => x>0))
  preserveWinding(T,scene)
  for (const mesh of [upper,lower]) {
    const p = mesh.geometry.attributes.position
    assert.ok(areas(mesh).every(x => x>0))
    assert.equal(p.getY(3),1)
    assert.equal(p.getZ(4),.015625)
  }
  const p = upper.geometry.attributes.position, version = p.version
  preserveWinding(T,scene)
  assert.equal(p.version,version)
})

test('rechecks neighbours when a seam correction exposes new folds', () => {
  const upper = face(true), lower = face(false), p = lower.geometry.attributes.position
  p.setY(4,1.015625); p.setY(5,1.015625)
  assert.ok(areas(lower).every(x => x>0))
  preserveWinding(T,new T.Scene().add(upper,lower))
  assert.equal(p.getY(3),1)
  assert.ok([...areas(upper),...areas(lower)].every(x => x>0))
})
