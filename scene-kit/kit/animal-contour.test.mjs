import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import library from './library/index.json' with { type:'json' }
import { refineSkin, refineHerd } from './animal-contour.mjs'
import { prepareSurfaces } from './surface.mjs'

function patch(name, color, x, y = 1) {
  const g = new T.PlaneGeometry(2,2,2,2).translate(x,y,0).deleteAttribute('uv')
  const n = g.attributes.position.count
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(n*4,4))
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(n*4,4))
  for (let i=0; i<n; i++) g.attributes.skinWeight.setX(i,1)
  return new T.SkinnedMesh(g,new T.MeshStandardMaterial({name,color}))
}

test('coat edges meet through subdivision, keeping soles, interiors, alpha and surface hooks', () => {
  const a = patch('Main',0x222222,-1), b = patch('Main_Light',0xeeeeee,1)
  a.material.vertexColors = true
  a.geometry.setAttribute('color',new T.Float32BufferAttribute(Array(9).fill([1,1,1,.75]).flat(),4))
  const scene = new T.Group().add(a,b), asset = {kind:'animal',id:'cow'}
  prepareSurfaces(scene,asset,1,{})
  const dark = a.material, light = b.material
  refineHerd(T,scene,asset)
  assert.equal(a.material.onBeforeCompile,dark.onBeforeCompile)
  assert.equal(a.material.customProgramCacheKey(),dark.customProgramCacheKey())
  const seam = mesh => {
    assert.ok(mesh.material.vertexColors && mesh.material.color.getHex() === 0xffffff)
    const {position,color} = mesh.geometry.attributes, samples = new Map()
    for (let i=0; i<position.count; i++) {
      const x = position.getX(i), y = position.getY(i), r = color.getX(i)
      if (mesh === a) assert.equal(color.getW(i),.75)
      if (x === 0 && y > 0) {
        assert.ok(dark.color.r < r && r < light.color.r)
        samples.set(y,r)
      }
      if (y === 0 || Math.abs(x) === 2) assert.equal(r,Math.fround((mesh === a ? dark : light).color.r))
    }
    assert.equal(samples.size,4)
    return samples
  }
  assert.deepEqual(seam(a),seam(b))
})

test('point contacts and bare parts get contour refinement only', () => {
  const scene = new T.Group().add(patch('Main',0x444444,-1),patch('Main_Light',0xcccccc,1,3))
  for (const name of ['Eye_Black','Muzzle','Horns','Hooves']) scene.add(patch(name,0x111111,1))
  refineHerd(T,scene,{kind:'animal',id:'cow'})
  for (const mesh of scene.children) {
    assert.equal(mesh.geometry.index.count,24*4)
    assert.equal(mesh.geometry.attributes.color,undefined)
    assert.equal(mesh.material.vertexColors,false)
  }
})

for (const { id,file } of library.filter(a => a.kind === 'animal' && a.file && a.moves)) {
  test(`${id} retains joint weights, colour layout and contact when refined`, async () => {
    const data = readFileSync(new URL('../models/'+file,import.meta.url))
    const { scene,animations } = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'')
    const mixer = new T.AnimationMixer(scene)
    mixer.clipAction(animations.find(a=>a.name==='Walk')).play()
    const models = []
    scene.traverse(m => { if (m.isSkinnedMesh) models.push(m) })
    assert.ok(models.length > 0)
    for (const m of models) {
      const g = m.geometry, size = g.index.count, attrs = g.attributes
      g.computeBoundingBox(); const base = g.boundingBox.min.y
      const channels = attrs.color?.itemSize
      refineSkin(T,g)
      assert.equal(size*4,g.index.count)
      assert.equal(attrs.color?.itemSize,channels)
      assert.equal(base,g.boundingBox.min.y)
      for (const v of Object.values(attrs)) {
        assert.equal(v.count,attrs.position.count)
        assert.ok(v.array.every(Number.isFinite))
      }
      for (let i=0;i<attrs.position.count;i++) {
        const sum = new T.Vector4().fromBufferAttribute(attrs.skinWeight,i).manhattanLength()
        assert.ok(Math.abs(1-sum)<.0001)
      }
      assert.ok(attrs.skinIndex.array.every(j=>j<m.skeleton.bones.length))
    }
    mixer.update(.19); scene.updateMatrixWorld(true)
    for (const m of models) {
      m.skeleton.update()
      const p = new T.Vector3()
      for (let i=0;i<m.geometry.attributes.position.count;i+=17) assert.ok(Number.isFinite(m.getVertexPosition(i,p).length()))
    }
  })
}
