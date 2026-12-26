import { Ray, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { animal, B } from '../src/meshes/animals'
import { COVER } from '../src/meshes/animals/flesh'

const birds = ['pigeon', 'crow', 'sparrow', 'parakeet', 'gull', 'chicken', 'heron', 'swan', 'duck', 'cormorant', 'pelican'] as const

for (const id of birds) it(`${id}: both pupils clear the cheek and both meshes fit the flock budget`, () => {
  const { near, far, rig } = animal(id)
  for (const mesh of [near, far]) {
    const { position, hide, lie, bone } = mesh.attributes
    expect(position.count).toBeLessThan(mesh === near ? 3300 : 400)
    const bones = new Set<number>(), pupils: number[] = []
    for (let i = 0; i < position.count; i++) {
      bones.add(bone.getX(i))
      if (hide.getX(i) === COVER.eye && !lie.getX(i) && !lie.getY(i)) pupils.push(i)
    }
    expect(pupils).toHaveLength(2)
    expect(bones.has(B.tail)).toBe(true)
    if (rig.span > 0.01) for (const b of [B.armL, B.armR, B.handL, B.handR]) expect(bones.has(b)).toBe(true)

    // Trace inwards from each pupil. The cheek should lie just beneath the cornea.
    const indices = mesh.index!.array, a = new Vector3(), b = new Vector3(), c = new Vector3(), hit = new Vector3()
    for (const i of pupils) {
      expect(bone.getX(i)).toBe(B.head)
      const p = new Vector3().fromBufferAttribute(position, i), out = new Vector3(Math.sign(p.x), 0, 0)
      const ray = new Ray(p.clone().add(out), out.negate())
      let distance = Infinity
      for (let j = 0; j < indices.length; j += 3) {
        if (hide.getX(indices[j]) === COVER.eye) continue
        a.fromBufferAttribute(position, indices[j]); b.fromBufferAttribute(position, indices[j + 1]); c.fromBufferAttribute(position, indices[j + 2])
        if (ray.intersectTriangle(a, b, c, false, hit)) distance = Math.min(distance, hit.distanceTo(ray.origin) - 1)
      }
      expect(distance).toBeGreaterThan(0)
      expect(distance).toBeLessThan(hide.getY(i))
    }
  }
})
