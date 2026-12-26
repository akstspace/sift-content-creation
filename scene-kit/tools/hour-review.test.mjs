import test from 'node:test'
import assert from 'node:assert/strict'
import { renderHour, solarHours } from './hour-review.mjs'

test('each phase follows the stage sun at the study latitude', () => {
  const rad = Math.PI / 180
  for (const latitude of [52.3687, 12.97023, 0, -34]) {
    const hours = solarHours(latitude), p = latitude * rad, dec = (latitude < 0 ? -10 : 10) * rad
    assert.deepEqual(Object.keys(hours), ['dawn', 'noon', 'gold', 'blue', 'night'])
    assert.equal(hours.noon, 12)
    assert.ok(hours.dawn < 12 && hours.gold > 12 && hours.night < 24)
    for (const [phase, altitude] of Object.entries({ dawn: 1, gold: 6, blue: -5, night: -20 })) {
      const angle = (hours[phase] - 12) * 15 * rad
      const y = Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(angle)
      assert.ok(Math.abs(Math.asin(y) / rad - altitude) < 1e-8)
    }
  }
  const { blue, night } = solarHours(78)
  assert.ok(blue > 12 && blue < night && night < 24)
  for (const bad of [NaN, -80, 90]) assert.throws(() => solarHours(bad), RangeError)
})

test('each hour settles at frame zero and meters a fresh draw with the authored wetness and grade', () => {
  const calls = [], view = { camera: { x: 17 }, aperture: 0, wetness: .93, startTime: 3 }
  const S = { cam: { ...view.camera }, wetness: view.wetness, hour: 18.48, fps: 24,
    film: { exposure: 1.17, effects: { overcast: .34, skyLight: 1.15 } }, effects: { bloom: 1.18 },
    step(draw, time) { calls.push([draw, time, this.hour, this.wetness, this.effects.overcast]) } }
  const gt = { resetExposure(...args) { calls.push(['reset', ...args]) } }
  for (const hour of [19.25, 12]) {
    calls.length = 0
    const light = renderHour({ S, gt }, { ...view, hour })
    assert.deepEqual(light, { hour, effects: { overcast: 0, skyLight: 1.15, bloom: 1.18 } })
    const tick = [false, 3, hour, .93, 0], draw = [true, 3, hour, .93, 0]
    assert.equal(calls.length,4)
    for (const call of calls.slice(0, -3)) assert.deepEqual(call, tick)
    assert.deepEqual(calls.slice(-3), [draw, ['reset'], draw])
  }
  S.step = () => { S.cam.x++ }
  assert.throws(() => renderHour({ S, gt }, { ...view, hour: 8 }), /Camera moved/)
})
