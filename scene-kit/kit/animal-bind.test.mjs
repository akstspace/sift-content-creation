import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import library from './library/index.json' with { type: 'json' }
import { bindAnimal } from './animal-bind.mjs'

async function animal(id) {
  const { file, tall } = library.find(a => a.id === id)
  const data = readFileSync(new URL('../models/' + file, import.meta.url))
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '')
  // Match the director's per-instance skeleton wrappers and geometry copies.
  const scene = clone(gltf.scene), meshes = []
  scene.traverse(m => {
    if (!m.isSkinnedMesh) return
    m.geometry = m.geometry.clone()
    meshes.push(m)
  })
  scene.updateMatrixWorld(true)
  return { scene, meshes, tall, clips: gltf.animations, mixer: new T.AnimationMixer(scene) }
}

test('only exact matches in one rig share the four strongest averaged influences', () => {
  const root = new T.Group(), skeleton = new T.Skeleton(Array.from({ length: 5 }, () => new T.Bone()))
  function add(rig, x, joints, weights) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([x, 1, 2], 3))
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    const m = new T.SkinnedMesh(g)
    m.bind(rig, new T.Matrix4())
    root.add(m)
    return g.attributes
  }
  const a = add(skeleton, 0, [0,1,2,3], [.5,.25,.125,.125])
  const b = add(skeleton.clone(), 0, [4,2,1,0], [.5,.25,.25,0])
  const near = add(skeleton, .000001, [3,0,0,0], [1,0,0,0])
  const separate = new T.Skeleton(skeleton.bones.map(b => b.clone()), skeleton.boneInverses)
  const other = add(separate, 0, [2,0,0,0], [1,0,0,0])
  assert.equal(bindAnimal(T, root, 'cow'), undefined)
  for (const copy of [a, b]) {
    assert.deepEqual([...copy.skinIndex.array], [0,1,4,2])
    assert.deepEqual(copy.skinWeight.array, Float32Array.of(4/15,4/15,4/15,3/15))
  }
  assert.equal(near.skinIndex.getX(0), 3)
  assert.equal(other.skinIndex.getX(0), 2)
})

test('both alpaca ear seams stay closed across materials in Gallop', async () => {
  const { scene, meshes, clips, mixer } = await animal('alpaca')
  assert.equal(bindAnimal(T, scene, 'alpaca'), undefined)
  const ears = [[], []], p = new T.Vector3()
  for (const m of meshes) {
    const { position } = m.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      if (Math.hypot(Math.abs(p.x) - .303, p.y - 4.709, p.z - 1.975) < .001) {
        ears[Number(p.x > 0)].push({ m, i })
      }
    }
  }
  for (const ear of ears) assert.ok(new Set(ear.map(v => v.m)).size >= 2)
  const clip = clips.find(c => c.name === 'Gallop')
  mixer.clipAction(clip).play()
  for (let frame = 0; frame < 24; frame++) {
    mixer.update(clip.duration / 24)
    scene.updateMatrixWorld(true)
    for (const ear of ears) {
      const points = ear.map(({ m, i }) => m.getVertexPosition(i, new T.Vector3()).applyMatrix4(m.matrixWorld))
      assert.ok(points.every(v => v.distanceTo(points[0]) < 1e-6))
    }
  }
})

for (const [id, x, y, z] of [['dog',.220,2.707,2.087], ['dog-husky',.204,2.683,1.963], ['wolf',.223,2.235,2.087]]) {
  test(`${id} eyes and socket stay fixed to the head during Idle`, async () => {
    const { scene, meshes, clips, mixer } = await animal(id)
    const step = bindAnimal(T, scene, id)
    if (id === 'wolf') assert.equal(step, undefined)
    const head = scene.getObjectByName('Head'), p = new T.Vector3(), samples = []
    for (const m of meshes) {
      const { position, skinIndex, skinWeight } = m.geometry.attributes
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i)
        if (Math.hypot(Math.abs(p.x) - x, p.y - y, p.z - z) > .11) continue
        assert.equal(m.skeleton.bones[skinIndex.getX(i)], head)
        assert.equal(skinWeight.getX(i), 1)
        samples.push({ m, i })
      }
    }
    assert.ok(new Set(samples.map(v => v.m)).size >= 2)
    const clip = clips.find(c => c.name === 'Idle')
    mixer.clipAction(clip).play()
    for (let frame = 0; frame < 16; frame++) {
      mixer.update(clip.duration / 16)
      step?.()
      scene.updateMatrixWorld(true)
      const inverse = head.matrixWorld.clone().invert()
      for (const sample of samples) {
        const { m, i } = sample
        m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).applyMatrix4(inverse)
        sample.start ??= p.clone()
        assert.ok(p.distanceTo(sample.start) < 1e-5)
      }
    }
  })
}

for (const id of ['dog', 'dog-husky']) test(`${id} corrects only the walking paw that needs clearance`, async () => {
  const { scene, meshes, tall, clips, mixer } = await animal(id)
  const box = new T.Box3().setFromObject(scene), metres = tall / (box.max.y - box.min.y)
  const step = bindAnimal(T, scene, id), p = new T.Vector3(), soles = []
  const feet = meshes[0].skeleton.bones.filter(b => /^IK(Front|Back)Leg[LR]$/.test(b.name))
  assert.equal(feet.length, 4)
  for (const m of meshes) {
    const { position } = m.geometry.attributes
    for (let i = 0; i < position.count; i++) if (position.getY(i) < .04) soles.push({ m, i })
  }
  assert.ok(soles.length)
  const lifted = new Set()
  for (const clip of clips) {
    const action = mixer.clipAction(clip).play(), walk = clip.name === 'Walk', count = walk ? 128 : 32
    for (let frame = 0; frame < count; frame++) {
      mixer.update(clip.duration / count)
      const before = feet.map(b => b.position.clone())
      step()
      for (const [i, foot] of feet.entries()) {
        const v = foot.position, old = before[i]
        if (v.equals(old)) continue
        assert.ok(walk, `${clip.name} changed ${foot.name}`)
        assert.ok(v.x === old.x && v.z === old.z && v.y > old.y)
        lifted.add(foot)
      }
      if (!walk) continue
      const after = feet.map(b => b.position.clone())
      step()
      assert.ok(feet.every((b, i) => b.position.equals(after[i])))
      scene.updateMatrixWorld(true)
      for (const { m, i } of soles) {
        m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld)
        const height = (p.y - box.min.y) * metres
        assert.ok(height > -.001, `${id} frame ${frame} sole at ${height} m`)
      }
    }
    action.stop()
  }
  assert.equal(lifted.size, 4)
})
