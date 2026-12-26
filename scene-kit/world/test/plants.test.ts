import * as THREE from 'three'
import { expect, it, vi } from 'vitest'
import { plant } from '../src/meshes/plants'
import { matOf } from '../src/meshes/trees/pictures'

// Give each picture its own layer so the geometry can be checked without a browser or atlas.
vi.mock('../src/meshes/trees/pictures', async importOriginal => ({
  ...await importOriginal<typeof import('../src/meshes/trees/pictures')>(),
  cell: (id: string) => ({
    layer: ['geranium', 'petunia', 'marigold', 'salvia', 'hosta', 'blossom'].indexOf(id) + 1,
    x0: 0, x1: 1, y0: 0, y1: 1, base: .5, w: 1, h: 1, mean: new THREE.Color(.4, .4, .4),
  }),
}))

it('keeps reversed hedge joins flush across LODs and grows shoots over both ends', () => {
  for (const id of ['hedge-low', 'hedge', 'hedge-tall'] as const) {
    const { near, far } = plant(id)
    const rim = (mesh: THREE.BufferGeometry, side: number) => {
      const p = mesh.getAttribute('position'), n = mesh.getAttribute('normal'), mat = mesh.getAttribute('mat')
      const profile = new Set<string>()
      let shoots = 0
      for (let i = 0; i < p.count; i++) {
        if (mat.getX(i) === matOf('hedge-face') && p.getX(i) === side * .5) profile.add(`${p.getY(i)},${side * p.getZ(i)}`)
        if (mat.getX(i) === 0 && side * p.getX(i) > .5 && side * n.getX(i) > .6) shoots++
      }
      expect(shoots).toBeGreaterThan(0)
      return profile
    }
    const join = rim(near, 1)
    expect(join.size).toBeGreaterThan(4)
    for (const side of [-1, 1]) expect(rim(far, side)).toEqual(join)
    expect(rim(near, -1)).toEqual(join)
    expect(far.index!.count).toBeLessThan(near.index!.count / 8)
  }
})

it('keeps all four flower species and low foliage in mixed beds at both LODs', () => {
  const { near, far } = plant('bed-mixed')
  for (const mesh of [near, far]) {
    const mat = mesh.getAttribute('mat'), tint = mesh.getAttribute('tint')
    expect(new Set(mat.array)).toEqual(new Set([1, 2, 3, 4, 5]))
    for (let i = 0; i < mat.count; i++) {
      if (mat.getX(i) === 1) expect(tint.getX(i) * 4).toBeLessThan(.65)
      if (mat.getX(i) === 4) expect(tint.getZ(i) * 4).toBeLessThan(.65)
    }
  }
})

it('varies blossom tints within the flowering shrub', () => {
  const { near, far } = plant('shrub-flower')
  const mat = near.getAttribute('mat'), tint = near.getAttribute('tint'), shades = new Set<number>()
  for (let i = 0; i < mat.count; i++) if (mat.getX(i) === 6) shades.add(Math.round(100 * tint.getX(i) / tint.getY(i)))
  expect(shades.size).toBeGreaterThan(1)
  expect(far.index!.count).toBeLessThan(near.index!.count / 8)
})
