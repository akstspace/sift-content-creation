export const benchSeats = [[.58,-.04,0,.45],[1.44,-.04,0,.45],[-.58,-.04,0,.45],[-1.44,-.04,0,.45]]

// The supplied glTF lays out alternative joints, feet and armrests as an
// exploded parts catalogue. Build one straight, two-bay bench from those
// parts on the instance only. Explicit `pick` still sees the original file.
export function assembleBench(scene) {
  const parts = Object.fromEntries(scene.children.map(o => [o.name, o]))
  for (const o of [...scene.children]) if (o.name.startsWith('connector_')) o.removeFromParent()
  const copy = (name, x) => {
    const piece = parts[name].clone()
    piece.name += '_end'
    piece.position.x = x
    scene.add(piece)
    return piece
  }
  // 1.84 m slats bear on the 92 mm flanges of the steel uprights.
  const half = 1.01
  parts.legs_single.position.x = -2 * half
  copy('legs_single', 2 * half).rotation.y = Math.PI
  for (const key of ['seat','seat_back','crossbar','suspended_support_01']) parts[key].position.x = -half
  parts.seat_bench.position.x = parts.suspended_support_02.position.x = half
  parts.suspended_support_01.position.y = .45
  parts.suspended_support_02.position.y = .425
  parts.crossbar.position.y = .25
  parts.crossbar.scale.x = 1.07
  copy('crossbar', half)
  parts.back_support_r.position.x = -half - .89
  parts.back_support_l.position.x = -half + .89
  parts.arm_rest_01.position.set(-2 * half, .45, 0)
  parts.arm_rest_02.position.y = .45
  copy('arm_rest_01', 2 * half)
}
