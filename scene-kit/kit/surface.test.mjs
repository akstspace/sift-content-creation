import test from 'node:test'
import assert from 'node:assert/strict'
import { closeSync, openSync, readFileSync, readSync } from 'node:fs'
import * as T from 'three'
import library from './library/index.json' with { type:'json' }
import { prepareSurfaces, surfaceOf } from './surface.mjs'
import { Set as Stage } from './director.mjs'
import { paintFragment } from './paint.mjs'
import { landmark } from '../tools/landmarks/recipes.mjs'

const inputs = { anisotropy:8, noise:{ value:new T.Texture() }, night:{ value:0 }, wetness:{ value:0 } }
const model = id => library.find(o => o.id === id)
function readDocument(file) {
  if (file.startsWith('landmarks/')) {
    const {data} = landmark(file.slice('landmarks/'.length,-4))
    assert.equal(data.readUInt32LE(8),data.byteLength)
    return JSON.parse(data.subarray(20,20+data.readUInt32LE(12)))
  }
  const url = new URL(`../models/${file}`, import.meta.url)
  if (file.endsWith('.gltf')) return JSON.parse(readFileSync(url))
  const fd = openSync(url, 'r')
  try {
    const header = Buffer.alloc(20)
    readSync(fd, header)
    const data = Buffer.alloc(header.readUInt32LE(12))
    assert.equal(readSync(fd, data), data.length)
    return JSON.parse(data)
  } finally { closeSync(fd) }
}

test('all catalog imports have a surface for each primitive and preserve their source textures', () => {
  const counts = {}
  for (const asset of library.filter(o => o.file)) {
    counts[asset.kind] = (counts[asset.kind] ?? 0) + 1
    const doc = readDocument(asset.file)
    let detailed = 0
    for (const node of doc.nodes.filter(n => n.mesh !== undefined)) {
      for (const { material } of doc.meshes[node.mesh].primitives) {
        const { name } = doc.materials[material], surface = surfaceOf(asset,name,node.name)
        assert.ok(surface, `${asset.id}/${name}`)
        const map = new T.Texture(), source = new T.MeshStandardMaterial({ map, normalMap:map, roughnessMap:map })
        source.name = name
        const m = new T.Mesh(new T.BufferGeometry(),source)
        m.name = node.name
        prepareSurfaces(m,asset,1,inputs)
        assert.notEqual(m.material, source)
        for (const field of ['map','normalMap','roughnessMap']) assert.equal(m.material[field], map)
        assert.equal(map.anisotropy, 8)
        const shader = { ...T.ShaderLib.standard, uniforms:{} }
        m.material.onBeforeCompile(shader)
        if (surface === 'bulb') assert.equal(shader.uniforms.uKitNight, inputs.night)
        else if (['eye','glass','label'].includes(surface)) assert.equal(shader.uniforms.uKitNoise, undefined)
        else {
          detailed++
          assert.equal(shader.uniforms.uKitWet, inputs.wetness)
          assert.equal(shader.uniforms.uKitNoise, inputs.noise)
          assert.ok(shader.uniforms.uKitResponse.value.every(Number.isFinite))
          assert.match(shader.vertexShader, /vKitRest = \(uKitBind \* vec4\(position/)
          assert.match(shader.fragmentShader, /skBend/)
          assert.ok(shader.fragmentShader.indexOf('skBend') < shader.fragmentShader.indexOf('#include <lights_physical_fragment>'))
        }
      }
    }
    assert.ok(detailed, asset.id)
  }
  assert.deepEqual(counts, { animal:18, model:17, landmark:100 })
})

test('coats stop at hard or bare parts, even across a shared material', () => {
  assert.equal(surfaceOf({ kind:'structure', id:'tex:flagstone' }), 'masonry')
  assert.equal(surfaceOf({ kind:'structure', id:'./textures/custom' }), undefined)
  for (const [id,name,mesh,expected] of [
    ['stag','Material.001','Stag_Horns','horn'], ['stag','Material.001','Stag','hair'],
    ['dog-husky','Material.002','','eye'], ['dog-husky','Material.006','','nose'],
    ['pig','Material','','horn'], ['pig','Material.003','','hide'], ['cow-spotted','Pink','','nose'],
    ['sheep','Black','','hair'], ['sheep','White','','fleece'], ['horse','Eye_Black','','eye'],
    ['horse','Hair','','hair'], ['fox','Black','','nose'], ['wolf','Nose','','nose'],
  ]) assert.equal(surfaceOf(model(id),name,mesh), expected)
})

test('imported lanterns let the light through the pane and leave the hardware opaque', () => {
  for (const id of ['lamp-lantern','lamp-lantern-low']) {
    for (const {name} of readDocument(model(id).file).materials) {
      const source = new T.MeshStandardMaterial({name})
      const mesh = new T.Mesh(new T.BufferGeometry(),source)
      prepareSurfaces(mesh,model(id),1,inputs)
      const {material} = mesh, pane = name.endsWith('_glass')
      assert.equal(!!material.userData.kitThinGlass,pane)
      assert.equal(material.depthWrite,!pane)
      assert.equal(material.transparent,pane)
      assert.equal(source.transparent,false)
      if (pane) {
        const shader = { ...T.ShaderLib.standard, uniforms:{} }
        material.onBeforeCompile(shader)
        assert.match(shader.fragmentShader,/diffuseColor.a \*= clamp/)
        assert.equal(shader.uniforms.uKitWet,inputs.wetness)
      }
    }
  }
})

test('one program can shade different finishes without sharing per-object uniforms', () => {
  const shared = new T.MeshStandardMaterial(), samples = []
  for (const [id,k] of [['armchair',1],['barrier-concrete',2]]) {
    const m = new T.Mesh(new T.BufferGeometry(), shared)
    m.scale.setScalar(3); m.updateMatrixWorld()
    prepareSurfaces(m,model(id),k,inputs,k)
    const shader = { ...T.ShaderLib.standard, uniforms:{} }
    m.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.uKitMetres.value * shader.uniforms.uKitBind.value.elements[0], 3*k)
    samples.push([m.material.customProgramCacheKey(),shader.uniforms.uKitResponse.value,shader.uniforms.uKitShift.value])
    const first = paintFragment(shader.fragmentShader,['P_FLAT'],1)
    const second = paintFragment(first,['P_ROUGHIS'],2)
    assert.ok(second.indexOf('diffuseColor.rgb, pTint_1') > 0)
    assert.ok(second.indexOf('roughnessFactor, pRoughIs_2') > second.indexOf('diffuseColor.rgb, pTint_1'))
    assert.ok(second.indexOf('float skWet') > second.indexOf('roughnessFactor, pRoughIs_2'))
  }
  assert.equal(samples[0][0],samples[1][0])
  assert.notDeepEqual(samples[0][1],samples[1][1])
  assert.notDeepEqual(samples[0][2],samples[1][2])
  assert.equal(surfaceOf({id:'supply.glb'}, 'wood'),undefined)
})

test('ordinary street props keep low geometry and share a deterministic seed across panes and body', t => {
  const stage = Object.assign(Object.create(Stage.prototype), {
    T:{ Group:T.Group, Inst:T.InstancedMesh, InstAttr:T.InstancedBufferAttribute, Color:T.Color },
    library:new Map(library.map(q => [q.id,q])), film:{studio:true}, things:[], o:{x:0,z:0,h:0}, floor:0,
  })
  const glass = new T.MeshStandardMaterial(), body = new T.MeshStandardMaterial()
  const geo = new T.BoxGeometry(.8, .03, .4).translate(0,.025,0)
  const catalog = { shapes:()=>1, models:()=>[body,glass].map(material => ({ lods:[{geo}], material, shadow:1 })) }
  const fixtures = []
  globalThis.gt = { scene:new T.Scene(), traffic:{}, world:{ copies:{ catalog } }, attachLamp:(id,object)=>fixtures.push({ id,object }) }
  t.after(() => { delete globalThis.gt })
  const prop = stage.put('lamp-classic',2,1)
  stage.put('bench-slat',5,1)
  const second = stage.put('lamp-classic',3,2)
  assert.equal(fixtures[0].object, prop.group)
  prop.to(11,7,60).step(1/24)
  assert.deepEqual(prop.group.children.map(o => o.material.userData.streetSeed),[1,1])
  assert.deepEqual(second.group.children.map(o => o.material.userData.streetSeed),[2,2])
  for (const mesh of prop.group.children) assert.equal(mesh.geometry,geo)
  assert.equal(body.userData.streetSeed,undefined)
  assert.equal(glass.userData.streetSeed,undefined)
  // Only the tagged pavement picture leaves the draw list. A low face
  // of the same height and a printed decal are both part of the object.
  const raw = new T.BufferGeometry()
  raw.setAttribute('position',new T.Float32BufferAttribute(Array(27).fill(.0035),3))
  raw.setAttribute('surf',new T.Float32BufferAttribute(Array(36).fill(0),4))
  raw.setAttribute('extra',new T.Float32BufferAttribute([0,.75,1].flatMap(tag => Array(3).fill([0,0,1,tag]).flat()),4))
  raw.setIndex([0,1,2,3,4,5,6,7,8])
  catalog.models = () => [{lods:[{geo:raw}],material:body,shadow:1}]
  const item = stage.put('crates',4,2)
  assert.deepEqual([...item.group.children[0].geometry.index.array],[0,1,2,6,7,8])
  assert.equal(raw.index.count,9)
})
