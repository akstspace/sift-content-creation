// Centres in the original skins' bind frame. The first ring of the socket
// reaches .106 from the centre and spans several materials, including coat.
const eyes = {
  dog: [.220, 2.707, 2.087],
  'dog-husky': [.204, 2.683, 1.963],
  wolf: [.223, 2.235, 2.087]
}

function sameWeights(a, b) {
  for (let k = 0; k < 4; k++) {
    if (a.skinIndex.getComponent(a.i, k) !== b.skinIndex.getComponent(b.i, k) ||
        a.skinWeight.getComponent(a.i, k) !== b.skinWeight.getComponent(b.i, k)) return false
  }
  return true
}

function bond(copies, head, pull) {
  if (!pull && (copies.length === 1 || copies.every(v => sameWeights(copies[0], v)))) return
  const joints = new Map()
  for (const { skinIndex, skinWeight, i } of copies) {
    for (let k = 0; k < 4; k++) {
      const joint = skinIndex.getComponent(i, k), w = skinWeight.getComponent(i, k) * (1 - pull)
      if (w > 0) joints.set(joint, (joints.get(joint) ?? 0) + w)
    }
  }
  if (pull) joints.set(head, (joints.get(head) ?? 0) + pull * copies.length)
  // Average by bone, retaining a common four slots even when the exporter
  // gave two sides of an edge different palettes or a different slot order.
  const top = [...joints].sort(([a,x], [b,y]) => y - x || a - b).slice(0, 4)
  const sum = top.reduce((total, [,w]) => total + w, 0)
  if (!sum) return
  for (const { skinIndex, skinWeight, i } of copies) {
    for (let k = 0; k < 4; k++) {
      skinIndex.setComponent(i, k, top[k]?.[0] ?? 0)
      skinWeight.setComponent(i, k, (top[k]?.[1] ?? 0) / sum)
    }
    skinIndex.needsUpdate = skinWeight.needsUpdate = true
  }
}

// In Walk the toe joints are fixed children of their ankle targets. Fit a
// conservative leading sole corner to each paw once, before subdivision.
// The targets are direct children of the armature, in its Y-up bind frame.
function walkPaws(T, skeleton, sites) {
  const feet = ['FrontLegL', 'FrontLegR', 'BackLegL', 'BackLegR'].map(name => {
    const ik = skeleton.getBoneByName('IK' + name)
    if (ik) return { ik, rest: ik.position.clone(), inverse: ik.quaternion.clone().invert(),
      tip: new T.Vector3(ik.position.x, Infinity, -Infinity) }
  })
  if (!feet.every(Boolean)) return
  let floor = Infinity
  for (const { point: p } of sites.values()) {
    if (p.y > .18) continue
    const { tip } = feet[(p.z < 0 ? 2 : 0) + (p.x < 0 ? 1 : 0)]
    tip.y = Math.min(tip.y, p.y)
    tip.z = Math.max(tip.z, p.z)
    floor = Math.min(floor, p.y)
  }
  for (const { tip, rest } of feet) {
    if (!Number.isFinite(tip.y)) return
    tip.sub(rest)
  }

  const [fl, fr, bl, br] = feet, roll = new T.Quaternion(), toe = new T.Vector3()
  return () => {
    // The clips live outside the cloned scene. Walk alone alternates widely
    // spaced steps at bind width. Gallop narrows the forelegs by >.09; the
    // other clips at this width have <.30 combined fore/aft separation.
    const narrow = Math.max(Math.abs(fl.ik.position.x - fl.rest.x), Math.abs(fr.ik.position.x - fr.rest.x))
    const stride = Math.abs(fl.ik.position.z - fr.ik.position.z) + Math.abs(bl.ik.position.z - br.ik.position.z)
    const walk = T.MathUtils.smoothstep(stride, .30, .60) * (1 - T.MathUtils.smoothstep(narrow, .02, .07))
    if (!walk) return
    for (const { ik, inverse, tip, rest } of feet) {
      roll.multiplyQuaternions(ik.quaternion, inverse)
      toe.copy(tip).applyQuaternion(roll)
      if (toe.y >= tip.y - 1e-5) continue
      // Leave a few mm of air mid-swing so the corrected toe doesn't drag.
      // An absolute lower bound is stable even if the mixer skips a write.
      const support = floor - toe.y + .12 * roll.x * roll.x
      ik.position.y = Math.max(ik.position.y, rest.y + walk * (support - rest.y))
    }
  }
}

function bindRig(T, { skeleton, meshes }, id) {
  const sites = new Map(), p = new T.Vector3()
  for (const mesh of meshes) {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix)
      const key = `${p.x},${p.y},${p.z}`
      let site = sites.get(key)
      if (!site) sites.set(key, site = { point: p.clone(), copies: [] })
      site.copies.push({ skinIndex, skinWeight, i })
    }
  }
  const head = skeleton.bones.findIndex(b => b.name === 'Head'), eye = eyes[id]
  for (const { point, copies } of sites.values()) {
    let pull = 0
    if (eye && head >= 0) {
      const d = Math.hypot(Math.abs(point.x) - eye[0], point.y - eye[1], point.z - eye[2])
      pull = 1 - T.MathUtils.smoothstep(d, .14, .26)
    }
    bond(copies, head, pull)
  }
  if (id === 'dog' || id === 'dog-husky') return walkPaws(T, skeleton, sites)
}

// Run once before refinement. Only the two dogs need a post-mixer callback.
export function bindAnimal(T, scene, id) {
  const rigs = []
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !mesh.geometry.attributes.skinWeight || !mesh.geometry.attributes.skinIndex) return
    const { skeleton } = mesh
    // SkeletonUtils.clone gives each primitive its own Skeleton wrapper,
    // sharing inverse binds and the same ordered set of actual bone objects.
    let rig = rigs.find(({ skeleton: s }) => s === skeleton ||
      (s.boneInverses === skeleton.boneInverses && s.bones.every((b, i) => b === skeleton.bones[i])))
    if (!rig) rigs.push(rig = { skeleton, meshes: [] })
    rig.meshes.push(mesh)
  })
  const updates = rigs.map(rig => bindRig(T, rig, id)).filter(Boolean)
  if (updates.length) return () => { for (const update of updates) update() }
}
