import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { animalRig } from './animal-rig.mjs'

const catalog = JSON.parse(readFileSync(new URL('./library/index.json', import.meta.url)))
for (const id of ['dog-pug', 'cow-spotted', 'sheep', 'llama', 'pig', 'zebra']) test(id, async () => {
  const { tall, file } = catalog.find(q => q.id === id)
  const bytes = readFileSync(new URL(`../models/${file}`, import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const box = new T.Box3().setFromObject(scene), k = tall / (box.max.y - box.min.y)
  const group = new T.Group(), scale = 1.7
  group.add(scene)
  scene.position.y = -box.min.y * k
  scene.scale.setScalar(k)
  scene.rotation.y = Math.PI
  const materials = scene.children[0].children.map(m => m.material)
  const rig = animalRig(T, scene, id, k)
  const face = scene.getObjectByName(`${id}-face`)
  assert.equal(face.skeleton.bones[1].name, 'head')
  assert.equal(face.morphTargetDictionary.blink, 0)
  assert.equal(face.material.metalness,0)
  assert.ok(face.material.roughness > .8)
  const blink = face.geometry.morphAttributes.position[0]
  const { position, color, faceRoughness } = face.geometry.attributes
  assert.equal(faceRoughness.count, position.count)
  assert.ok(faceRoughness.array.every(v => v >= .15 && v <= .7))
  const shader = { ...T.ShaderLib.standard, uniforms:{} }
  face.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader, /float roughnessFactor = vFaceRough/)
  // Both catchlights collapse with their entire column of iris vertices.
  const glints = new Set()
  for (let j = 0; j < position.count; j++) if (color.getX(j) > .99) {
    glints.add(Math.sign(position.getX(j)))
    assert.ok(faceRoughness.getX(j) < .2)
    assert.ok(Math.abs(position.getZ(j)-blink.getZ(j)) > .01)
    for (const k of [j-1,j+1]) {
      assert.equal(blink.getX(j),blink.getX(k))
      assert.equal(blink.getY(j),blink.getY(k))
      assert.equal(blink.getZ(j),blink.getZ(k))
    }
  }
  assert.equal(glints.size,2)
  // Measure both corneas and closed lash lines against the actual bind-pose
  // coat. A collapsed iris alone would also pass on a protruding dome.
  const coat = scene.children[0].children.filter(m => m.isMesh && m !== face)
    .map(m => new T.Mesh(m.geometry,m.material))
  const fit = { ...T.ShaderLib.standard, uniforms: {} }
  coat[0].material.onBeforeCompile(fit)
  const radius = fit.uniforms.jawFit.value.w
  for (const sign of glints) {
    const j = Array.from({length:color.count},(_,i) => i)
      .find(i => color.getX(i) > .99 && Math.sign(position.getX(i)) === sign)
    const normal = new T.Vector3().fromBufferAttribute(face.geometry.attributes.normal,j)
    for (const [pose,limit] of [[position,.18],[blink,.10]]) {
      const point = new T.Vector3().fromBufferAttribute(pose,j)
      const ray = new T.Raycaster(point,normal.clone().negate(),0,radius*limit)
      assert.ok(ray.intersectObjects(coat,false).length,`${id} ${sign} eye projects beyond its socket`)
    }
  }
  group.scale.setScalar(scale)
  const feet = Array(4).fill(null)
  let nose
  scene.traverse(m => {
    if (!m.isMesh) return
    assert.ok(m.isSkinnedMesh)
    if (m.name === `${id}-face`) {
      assert.ok(m.material.vertexColors)
      const { position, skinIndex, skinWeight } = m.geometry.attributes
      assert.ok(position.array.every(Number.isFinite))
      for (let i = 0; i < position.count; i++) {
        assert.equal(skinIndex.getX(i), 1)
        if (skinWeight.getY(i)) assert.equal(face.skeleton.bones[skinIndex.getY(i)].parent.name,'head')
        assert.ok(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1) < 1e-6)
      }
      return
    }
    assert.ok(materials.includes(m.material))
    const shader = { ...T.ShaderLib.standard, uniforms: {} }
    m.material.onBeforeCompile(shader)
    assert.ok(shader.vertexShader.includes('coatBind ='))
    assert.ok(shader.fragmentShader.includes('float hollow') && shader.uniforms.jawFit.value.w > 0)
    assert.match(shader.fragmentShader, /kitCoatMask = smoothstep\(\.8, 1\.24, socketDist\)/)
    if (['llama','cow-spotted','zebra','sheep'].includes(id)) assert.match(shader.fragmentShader,/kitCoatMask \*= 1\. - hoof/)
    const p = m.geometry.attributes.position
    const { color, skinWeight, skinIndex } = m.geometry.attributes
    assert.ok(m.material.vertexColors && color.count === p.count && color.array.every(Number.isFinite))
    for (let j = 0; j < p.count; j++) {
      const f = p.getY(j), h = -p.getZ(j), i = (f > 0 ? 2 : 0) + (p.getX(j) > 0 ? 1 : 0)
      const weights = new T.Vector4().fromBufferAttribute(skinWeight,j)
      assert.ok(Math.abs(weights.manhattanLength()-1) < 1e-5)
      if (id === 'zebra' && f < -3.24 && h > 1.65) {
        assert.equal(skinIndex.getX(j),0)
        assert.equal(weights.x,1)
      }
      const point = () => m.getVertexPosition(j, new T.Vector3()).applyMatrix4(m.matrixWorld)
      if (!feet[i] || h < feet[i].h) feet[i] = { h, point, planted: 0, peak: 0 }
      if (!nose || f > nose.f) nose = { f, point }
    }
  })
  const closure = []
  const frame = (d, dt = 1 / 48) => {
    group.position.z -= d * scale
    rig.step(d, dt)
    closure.push(face.morphTargetInfluences[0])
    group.updateMatrixWorld(true)
  }
  frame(0)
  const eye = Array.from({length:color.count},(_,i) => i).find(i => color.getX(i) > .99)
  const onHead = () => face.getVertexPosition(eye, new T.Vector3()).applyMatrix4(face.matrixWorld)
    .applyMatrix4(face.skeleton.bones[1].matrixWorld.clone().invert())
  const bind = onHead()
  const start = nose.point()
  for (let j = 0; j < 20; j++) frame(0)
  assert.ok(bind.distanceTo(onHead()) < 1e-5)
  assert.ok(start.z < 0 && start.distanceTo(nose.point()) > .001 * tall)
  for (const foot of feet) {
    foot.prev = foot.point()
    assert.ok(Math.abs(foot.prev.y) < 1e-5)
  }
  const checkContacts = count => {
    for (const foot of feet) {
      const p = foot.point()
      assert.ok(p.y > -1e-5)
      if (p.y < 1e-5 && foot.prev.y < 1e-5) {
        const slip = p.distanceTo(foot.prev)
        assert.ok(slip < .0001, `${id} grounded foot slid ${1000 * slip} mm`)
        if (count) foot.planted++
      }
      if (count) foot.peak = Math.max(foot.peak, p.y)
      foot.prev = p
    }
  }
  for (let j = 0; j < 96; j++) {
    frame(rig.stride / 48)
    checkContacts(j >= 48)
  }
  for (const foot of feet) {
    assert.ok(foot.planted >= 26 && foot.peak > .04 * tall * scale)
    assert.ok(foot.peak < .11 * tall * scale)
  }
  for (let j = 0; j < 36; j++) { frame(0); checkContacts(false) }
  assert.equal(closure[0],0)
  assert.equal(closure.at(-1),0)
  assert.ok(closure.includes(1) && closure.some(v => v > 0 && v < 1))
  for (const foot of feet) assert.ok(Math.abs(foot.point().y) < 1e-5)
  const peak = (closure.indexOf(1)+1) / 48
  // Stop partway through successive steps and resume at delivery rates.
  for (const [fps, direction] of [[24, 1], [30, 1], [60, 1], [24, -1], [48, 1]]) {
    for (let j = 0; j < Math.round(1.3 * fps); j++) {
      frame(direction * rig.stride / fps, 1 / fps)
      for (const foot of feet) {
        const p = foot.point()
        assert.ok(Math.abs(p.z - foot.prev.z) < 4.51 * scale * rig.stride / fps)
        assert.ok(p.y - foot.prev.y < tall * scale / fps)
      }
      checkContacts(false)
    }
    for (let j = 0; j < fps / 2; j++) {
      frame(0, 1 / fps)
      checkContacts(false)
    }
    for (const foot of feet) assert.ok(Math.abs(foot.point().y) < 1e-5)
  }
  const second = (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')).scene
  const other = animalRig(T,second,id,k,.61803398875)
  const twin = second.getObjectByName(`${id}-face`)
  for (const dt of [1/24,1/30,1/48]) {
    rig.step(0,dt,peak); other.step(0,dt,peak)
    assert.equal(face.morphTargetInfluences[0],1)
    assert.equal(twin.morphTargetInfluences[0],0)
    rig.step(0,dt,0)
    assert.equal(face.morphTargetInfluences[0],0)
  }
})
