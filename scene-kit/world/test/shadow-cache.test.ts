import * as THREE from 'three'
import { SunLight } from 'three/addons/lights/SunLight.js'
import { expect, it } from 'vitest'
import { ShadowCache } from '../src/effects/shadow-cache'

function atlas() {
  const map = new THREE.WebGLRenderTarget(128, 64)
  map.depthTexture = new THREE.DepthTexture(128, 64)
  return map
}

function setup() {
  const cache = new ShadowCache(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera()
  const sun = new SunLight(), mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  sun.castShadow = mesh.castShadow = true
  sun.shadow.mapSize.setScalar(64)
  sun.shadow.map = atlas()
  scene.add(new THREE.Group().add(camera), new THREE.Group().add(sun), new THREE.Group().add(mesh))
  const reuse = () => cache.canReuse(scene, camera, sun)
  // Each miss stands in for a successful main-view shadow pass.
  const refresh = () => expect([reuse(), reuse()]).toEqual([false, true])
  const blocked = () => expect([reuse(), reuse()]).toEqual([false, false])
  return { cache, scene, camera, sun, mesh, reuse, refresh, blocked }
}

it('reuses a static set through colour, lighting power and non-caster changes', () => {
  const { cache, scene, sun, mesh, reuse, refresh } = setup()
  refresh()
  const prop = new THREE.Mesh()
  scene.add(prop)
  sun.intensity = 0.5
  mesh.material.color.setHex(0xff7733)
  expect(reuse()).toBe(true)
  prop.position.x++
  expect(reuse()).toBe(true)
  cache.reset()
  refresh()
})

it('compares exact world transforms, projection and cascade inputs on each draw', () => {
  const { camera, sun, mesh, refresh } = setup()
  refresh()
  camera.parent!.position.x += 1e-12; refresh()
  camera.rotation.y += 1e-12; refresh()
  camera.near += .01; refresh()
  camera.far++; refresh()
  camera.setViewOffset(640, 480, 1, 0, 640, 480); refresh()
  camera.projectionMatrix.elements[8] += .01; refresh()
  camera.projectionMatrixInverse.elements[8] += .01; refresh()
  sun.parent!.rotation.x += .1; refresh()
  sun.position.x++; refresh()
  sun.shadow.camera.near++; refresh()
  sun.shadow.camera.far++; refresh()
  sun.shadow.getCamera(1).zoom++; refresh()
  sun.shadow.radius++; refresh()
  sun.shadow.mapSize.x++; refresh()
  mesh.parent!.scale.x *= -1; refresh()
  mesh.position.x += 1e-12; refresh()
})

it('follows cast and parent visibility, including the reserved shadow-only layer', () => {
  const { camera, sun, mesh, reuse, refresh, blocked } = setup()
  refresh()
  mesh.castShadow = false; refresh()
  mesh.castShadow = true; refresh()
  mesh.parent!.visible = false; refresh()
  mesh.position.x++
  expect(reuse()).toBe(true)
  mesh.parent!.visible = true; refresh()
  mesh.layers.set(30); refresh()
  mesh.position.x++
  expect(reuse()).toBe(true)
  camera.layers.enable(30); refresh()
  sun.shadow.camera.layers.enable(30); refresh()
  camera.layers.disable(30); refresh()
  mesh.layers.enable(2); refresh()
  mesh.position.x++; refresh()
  sun.layers.enable(1); refresh()
  sun.layers.disable(0); blocked()
  sun.layers.enable(0); refresh()
  sun.parent!.visible = false; blocked()
  sun.parent!.visible = true; refresh()
  sun.removeFromParent(); blocked()
})

it('invalidates when the atlas or depth attachment is lost, replaced or disposed', () => {
  const { sun, refresh, blocked } = setup(), shadow = sun.shadow
  refresh()
  shadow.map!.dispose(); refresh()
  shadow.map!.depthTexture!.dispose(); refresh()
  shadow.map!.depthTexture = new THREE.DepthTexture(128, 64); refresh()
  shadow.map!.depthTexture = null; blocked()
  shadow.map = null; blocked()
  shadow.map = atlas(); refresh()
  shadow.map = atlas(); refresh()
  shadow.needsUpdate = true; blocked()
  shadow.needsUpdate = false; refresh()
  shadow.autoUpdate = false; blocked()
  shadow.autoUpdate = true; refresh()
  sun.castShadow = false; blocked()
})

it('tracks caster identity, bounds, geometry, draw ranges and buffer uploads', () => {
  const { mesh, refresh } = setup(), parent = mesh.parent!
  refresh()
  const clone = mesh.clone()
  parent.remove(mesh).add(clone); refresh()
  const g = clone.geometry = mesh.geometry.clone()
  refresh()
  g.computeBoundingSphere(); refresh()
  g.boundingSphere!.radius++; refresh()
  clone.frustumCulled = false; refresh()
  g.setDrawRange(3, 12); refresh()
  g.index!.needsUpdate = true; refresh()
  g.setIndex(g.index!.clone()); refresh()
  g.setAttribute('position', g.attributes.position.clone()); refresh()
  g.attributes.position.needsUpdate = true; refresh()
  const data = new THREE.InterleavedBuffer(new Float32Array(24 * 4), 4)
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0)); refresh()
  data.needsUpdate = true; refresh()
})

it('compares every material and group by value, even without a material version bump', () => {
  const { scene, mesh, refresh, blocked } = setup()
  mesh.removeFromParent()
  const materials = mesh.geometry.groups.map(() => new THREE.MeshStandardMaterial())
  const multi = new THREE.Mesh(mesh.geometry, materials)
  multi.castShadow = true
  scene.add(multi)
  refresh()
  const m = materials[1]
  m.visible = false; refresh()
  m.visible = true; refresh()
  m.side = THREE.DoubleSide; refresh()
  m.shadowSide = THREE.BackSide; refresh()
  m.wireframe = true; refresh()
  m.depthWrite = false; refresh()
  m.alphaTest = .25; refresh()
  m.needsUpdate = true; refresh()
  materials[1] = m.clone(); refresh()
  multi.geometry.groups[1].materialIndex = 0; refresh()
  multi.geometry.groups[1].count = 3; refresh()
  materials[2].displacementMap = new THREE.Texture(); blocked()
})

it('compares live instance transforms and counts and ignores empty animation pools', () => {
  const { scene, mesh, refresh, blocked, reuse } = setup()
  const batch = new THREE.InstancedMesh(mesh.geometry, mesh.material, 2)
  batch.castShadow = true
  scene.add(batch)
  refresh()
  batch.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1, 0, 0)); refresh()
  batch.instanceMatrix.needsUpdate = true; refresh()
  batch.count = 1; refresh()
  batch.count = 0; refresh()
  batch.customDepthMaterial = new THREE.MeshDepthMaterial()
  expect(reuse()).toBe(true)
  batch.count = 1; blocked()
  batch.visible = false; refresh()
})

it.each(['who', 'drive', 'sway', 'tide', 'bone', 'skinIndex'])('refuses animated %s attributes', name => {
  const { mesh, blocked } = setup()
  mesh.geometry.setAttribute(name, new THREE.Float32BufferAttribute([0], 1))
  blocked()
})

it.each(['onBeforeShadow', 'onAfterShadow', 'onBeforeRender', 'onAfterRender'] as const)('refuses caster callback %s', name => {
  const { mesh, blocked } = setup()
  mesh[name] = () => {}
  blocked()
})

it('drops earlier snapshots while depth is programmable, clipped, masked or morphed', () => {
  const { mesh, refresh, blocked } = setup()
  refresh()
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial(); blocked()
  mesh.customDepthMaterial = undefined; refresh()
  mesh.material.clippingPlanes = [new THREE.Plane()]; blocked()
  mesh.material.clippingPlanes = null; refresh()
  mesh.material.alphaMap = new THREE.Texture(); blocked()
  mesh.material.alphaMap = null; refresh()
  mesh.geometry.morphAttributes.position = [mesh.geometry.attributes.position]; blocked()
})

it('fails closed for unsupported casters, other shadow lights and oversized batches', () => {
  const { scene, mesh, blocked, refresh } = setup()
  for (const other of [new THREE.Line(), new THREE.Points(), new THREE.SkinnedMesh(),
    new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial()), new THREE.DirectionalLight(),
    new THREE.InstancedMesh(mesh.geometry, mesh.material, 8192)]) {
    other.castShadow = true
    scene.add(other)
    blocked()
    scene.remove(other)
    refresh()
  }
})
