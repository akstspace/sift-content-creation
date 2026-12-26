import { describe, expect, it } from 'vitest'
import { Hollow, Kerbs, STEP } from '../src/world/kerbs'

function edges(h: Hollow, size = 32) {
  const lines: number[][] = []
  h.edge(size, (x, z, X, Z) => lines.push([x, z, X, Z]))
  return lines
}

describe('carriageway union', () => {
  it('cuts at both intersections even when an entire crossing falls between samples', () => {
    const h = new Hollow()
    h.add([1, 2, 29, 2, 29, 5, 1, 5])
    h.add([8.96, 1, 9.04, 1, 9.04, 6, 8.96, 6])
    const lines = edges(h)
    expect(lines).toHaveLength(12)
    const bottom = lines.filter(([, z, , Z]) => z === 2 && Z === 2)
    expect(bottom[0][2]).toBeCloseTo(8.96, 8)
    expect(bottom[1][0]).toBeCloseTo(9.04, 8)
  })

  it('counts shared outside edges once and removes interior seams, either winding', () => {
    const h = new Hollow()
    h.add([1, 1, 5, 1, 5, 4, 1, 4])
    h.add([3, 4, 7, 4, 7, 1, 3, 1])
    h.add([7, 1, 9, 1, 9, 4, 7, 4])
    const lines = edges(h)
    expect(lines.reduce((sum, [x, z, X, Z]) => sum + Math.hypot(X - x, Z - z), 0)).toBeCloseTo(22)
    expect(lines.filter(([x, , X]) => x === X)).toHaveLength(2)
  })

  it('clips through edges at the tile bounds and owns only the lower seam', () => {
    const h = new Hollow()
    h.add([-2.13, 0, 12.21, 0, 12.21, 10, -2.13, 10])
    const lines = edges(h, 10)
    expect(lines).toHaveLength(1)
    expect(lines[0][0]).toBeCloseTo(0, 8)
    expect(lines[0][2]).toBeCloseTo(10, 8)
    expect(lines[0][1]).toBe(0)
  })
})

const stones = () => new Kerbs({ color: [1, 1, 1], layer: 1, wide: 0.2, paint: 2, stone: 1 })
const point = (p: Float32Array, i: number) => p.slice(3 * i, 3 * i + 3)

describe('worn stone profile', () => {
  function straight(length: number, painted = true) {
    const k = stones()
    k.piece(0.17, 0, 0.17 + length, 0, 0, -1, false, painted)
    return k.done()
  }

  it('buries the toe and clears the paving at the cut, including across the chip', () => {
    for (const length of [2, 9]) {
      const { position: p, index } = straight(length)
      expect(p[1]).toBeLessThan(-STEP)
      for (let i = 0; i < index.length; i++) {
        const a = point(p, index[i]), b = point(p, index[i % 3 === 2 ? i - 2 : i + 1])
        expect(a[2]).toBeLessThanOrEqual(0.012001)
        if (a[2] > 0 && b[2] <= 0) {
          const cut = a[1] + (b[1] - a[1]) * a[2] / (a[2] - b[2])
          expect(cut).toBeGreaterThan(0.002)
        }
      }
    }
  })

  it('anchors damage to a stone joint and preserves mineral tone under the paint', () => {
    const mesh = straight(9), bare = straight(9, false)
    const { position, normal, color, kerb, index } = mesh
    expect(straight(9)).toEqual(mesh)
    expect(bare.position).toEqual(position)
    expect(bare.color).toEqual(color)
    expect(color[0]).toBeLessThan(color[6])
    expect(straight(200).index.length).toBeLessThanOrEqual(12 * 3)
    let chipped = false
    for (let i = 0; i < position.length / 3; i++) {
      expect(Math.hypot(...point(normal, i))).toBeCloseTo(1, 6)
      expect(kerb[4 * i + 3]).toBe(33)
      expect(bare.kerb[4 * i + 3]).toBe(1)
      const [x, y] = point(position, i)
      if (x > 1 && x < 9 && y < -0.015) {
        expect(kerb[4 * i]).toBe(Math.round(x))
        expect(color[3 * i]).toBeLessThan(color[6])
        chipped = true
      }
    }
    expect(chipped).toBe(true)
    // The material derives its tangent frame from these coordinates.
    for (let i = 0; i < index.length; i += 3) {
      const a = 4 * index[i], b = 4 * index[i + 1], c = 4 * index[i + 2]
      const area = (kerb[b] - kerb[a]) * (kerb[c + 1] - kerb[a + 1]) - (kerb[c] - kerb[a]) * (kerb[b + 1] - kerb[a + 1])
      expect(area).toBeGreaterThan(0)
    }
  })
})

describe('stone joins', () => {
  it('joins all profile rows even when the segments arrive out of order', () => {
    const k = stones()
    k.piece(2, 2, 2, 4, 1, 0, false)
    k.piece(0, 2, 2, 2, 0, -1, false)
    const { position: p } = k.done()
    for (const i of [0, 2, 4, 6]) expect(point(p, i)).toEqual(point(p, i + 9))
    expect(point(p, 6)[0]).toBeCloseTo(2.2)
    expect(point(p, 6)[2]).toBeCloseTo(1.8)
  })

  it('keeps the top of a short pointed island inside both adjoining segments', () => {
    const k = stones(), l = Math.hypot(0.1, 0.01)
    k.piece(-0.1, 0, 0, 0, 0, -1, false)
    k.piece(0, 0, -0.1, -0.01, -0.01 / l, 0.1 / l, false)
    const { position: p } = k.done()
    expect(point(p, 7)).toEqual(point(p, 14))
    expect(point(p, 7)[0]).toBeGreaterThan(-0.05)
    expect(point(p, 7)[0]).toBeLessThan(0)
    expect(point(p, 7)[2]).toBeLessThan(0)
  })

  it('closes the side of a dropped drive and preserves its unpainted slope', () => {
    const k = stones()
    k.piece(0, 1, 2, 1, 0, -1, true)
    k.piece(2, 1, 4, 1, 0, -1, false)
    const { position: p, index, kerb } = k.done()
    expect(point(p, 1)[1]).toBeCloseTo(-STEP + 0.003)
    expect(point(p, 1)[2]).toBeCloseTo(1.42)
    expect(point(p, 7)).toEqual(point(p, 14))
    expect(kerb[3]).toBe(1)
    expect(kerb[8 * 4 + 3]).toBe(33)
    expect(index).toHaveLength(12 + 18 + 9)
  })
})
