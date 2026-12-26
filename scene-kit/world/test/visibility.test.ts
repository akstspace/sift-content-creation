import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { Walls } from '../src/world/sight'
import { FilmVisibility, WallCover } from '../src/world/visibility'

function camera(x = 0, y = 2) {
  const eye = new THREE.PerspectiveCamera(90, 1, .1, 100)
  eye.position.set(x, y, 0)
  eye.updateMatrixWorld()
  return eye
}

// Chunk-local endpoints: the front face runs from x=5 to x=-5 at z=-10.
const wall = (from = 10, to = 0): Walls => ({ x: -5, z: -10, size: 10, walls: new Float32Array([from, 0, to, 0, 5]) })
const box = (x = 0, bottom = 0, top = 3, z = -20) =>
  new THREE.Box3(new THREE.Vector3(x - 1, bottom, z - 1), new THREE.Vector3(x + 1, top, z))

describe('WallCover', () => {
  it('only hides boxes behind the front face', () => {
    const cover = new WallCover()
    cover.set(camera(), [wall()])
    expect(cover.hides(box())).toBe(true)
    expect(cover.hides(box(0, 0, 3, -6))).toBe(false)
    cover.set(camera(), [wall(0, 10)])
    expect(cover.hides(box())).toBe(false)
  })

  it('respects the ground plane and the projected roof line', () => {
    const cover = new WallCover()
    cover.set(camera(), [wall()])
    // At twice the wall distance the roof line rises from 5 to 8.
    expect(cover.hides(box(0, 0, 7))).toBe(true)
    expect(cover.hides(box(0, 0, 8))).toBe(false)
    expect(cover.hides(box(0, -.01))).toBe(false)
    cover.set(camera(0, 0), [wall()])
    expect(cover.hides(box())).toBe(false)
  })

  it('disables wall occlusion for a mirror with oblique clipping and for near-plane cuts', () => {
    const cover = new WallCover(), view = camera()
    view.projectionMatrix.elements[6] = .2
    cover.set(view,[wall()])
    expect(cover.hides(box())).toBe(false)
    view.near = 12; view.updateProjectionMatrix()
    cover.set(view,[wall()])
    expect(cover.hides(box())).toBe(false)
  })

  it('keeps a narrow gap open even when every corner projects onto a wall', () => {
    const cover = new WallCover()
    cover.set(camera(), [wall(10, 5.01), wall(4.99, 0)])
    expect(cover.hides(box(-4))).toBe(true)
    expect(cover.hides(box(4))).toBe(true)
    expect(cover.hides(box())).toBe(false)
  })
})

function batch(positions: [number, number][], geometry = new THREE.BoxGeometry()) {
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), positions.length)
  positions.forEach(([x, z], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationY(i * .2).setPosition(x, 2, z))
    mesh.setColorAt(i, new THREE.Color(i / 4, 1 - i / 4, .5))
  })
  mesh.castShadow = true
  return mesh
}

function instances(mesh: THREE.InstancedMesh) {
  return Array.from({ length: mesh.count }, (_, i) => {
    const matrix = new THREE.Matrix4(), color = new THREE.Color()
    mesh.getMatrixAt(i, matrix)
    mesh.getColorAt(i, color)
    return { matrix: matrix.toArray(), color: color.toArray() }
  })
}

describe('FilmVisibility', () => {
  it('keeps animated rows together and rechecks the vehicle pose after a camera cut', () => {
    const scene = new THREE.Scene(), film = new FilmVisibility(), car = batch([[30,-10],[34,-10]])
    car.frustumCulled = false
    car.geometry.setAttribute('drive',new THREE.InstancedBufferAttribute(new Float32Array(8),4))
    scene.add(car); scene.updateMatrixWorld()
    film.begin(camera(),true,scene)
    expect(car.layers.mask).toBe(1 << 30)
    film.restore(); car.position.x=-20; scene.updateMatrixWorld()
    film.begin(camera(),true,scene)
    expect(car.layers.mask).toBe(1)
    expect(car.count).toBe(2)
    film.restore()
  })

  it('restores the original bounds and frustum flag on unlock', () => {
    const film = new FilmVisibility(), copies = new THREE.Group(), mesh=batch([[40,-10],[0,-10]])
    mesh.frustumCulled = false
    const sphere = mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(),1)
    copies.add(mesh); film.lock(copies,copies,[])
    expect(mesh.frustumCulled).toBe(true)
    expect(mesh.boundingSphere.radius).toBeGreaterThan(40)
    film.begin(camera(),false); expect(mesh.count).toBe(1)
    film.clear()
    expect(mesh.count).toBe(2)
    expect(mesh.boundingSphere).toBe(sphere)
    expect(mesh.frustumCulled).toBe(false)
  })
  it('uses nested world transforms to select shadow-only batches and facade parts', () => {
    const film = new FilmVisibility(), group = new THREE.Group(), copies = new THREE.Group()
    group.position.x = 30
    copies.rotation.y = Math.PI / 2
    group.add(copies)
    const mesh = batch([[20, 0]]), facade = new THREE.Mesh()
    mesh.position.z = -30
    facade.position.set(20, 0, -30)
    facade.geometry.userData = { box: [-1, -1, 1, 1, 3], ball: [0, 1.5, 0, 2.1] }
    copies.add(mesh, facade) // Both centres land at x=0, z=-20 behind the wall.
    film.lock(group, copies, [wall()])
    film.begin(camera(), true)
    expect(film.stats.covered).toBe(2)
    for (const item of [mesh, facade]) {
      expect(item.visible).toBe(true)
      expect(item.layers.mask).toBe(1 << 30)
    }
    film.restore()
    expect([mesh.layers.mask, facade.layers.mask]).toEqual([1, 1])
  })

  it('keeps a copy just outside the frustum when wind can move it into view', () => {
    const film = new FilmVisibility(), copies = new THREE.Group(), geometry = new THREE.BoxGeometry()
    const count = geometry.attributes.position.count
    const sway = new THREE.BufferAttribute(new Float32Array(count * 4), 4)
    sway.setY(count - 1, .5)
    geometry.setAttribute('sway', sway)
    geometry.setAttribute('mat', new THREE.BufferAttribute(new Float32Array(count), 1))
    const rigid = batch([[12, -10]]), moving = batch([[12, -10]], geometry)
    copies.add(rigid, moving)
    film.lock(copies, copies, [])
    film.begin(camera(), false)
    expect(film.stats.outside).toBe(1)
    expect([rigid.layers.mask, moving.layers.mask]).toEqual([1 << 30, 1])
    film.restore()
  })

  it('keeps all shadow casters and restores colors, transforms and order between views', () => {
    const film = new FilmVisibility(), copies = new THREE.Group()
    const mesh = batch([[30, -10], [-1, -10], [32, -10], [1, -10]])
    const original = instances(mesh)
    copies.add(mesh)
    film.lock(copies, copies, [])
    film.begin(camera(), true)
    expect(mesh.layers.mask).toBe(1)
    expect(instances(mesh)).toEqual(original)
    film.restore()

    for (const [x, first, second] of [[0, 1, 3], [30, 0, 2]]) {
      film.begin(camera(x), false)
      expect(instances(mesh)).toEqual([original[first], original[second]])
      film.restore()
      expect(instances(mesh)).toEqual(original)
    }
  })
})
