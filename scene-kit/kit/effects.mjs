import ranges from './effects.json' with { type: 'json' }

export function solarHour(value) {
  if (!Number.isFinite(value) || value < 0 || value > 24) throw new RangeError('hour must be 0 to 24')
  return value === 24 ? 0 : value
}

/** Use the same defaults and units as the renderer. Later layers override
 * individual fields, so e.g. a shot grade leaves the film's haze intact. */
export function effectsFor(...layers) {
  const out = {}
  for (const layer of layers) {
    if (layer === undefined) continue
    if (!layer || typeof layer !== 'object' || Array.isArray(layer)) throw new Error('effects must be an object')
    for (const [key, value] of Object.entries(layer)) {
      if (!Object.hasOwn(ranges, key)) throw new Error(`Unknown effect: ${key}`)
      const [, low, high] = ranges[key]
      if (!Number.isFinite(value) || value < low || value > high) throw new RangeError(`effects.${key} must be ${low} to ${high}`)
      out[key] = value
    }
  }
  return out
}
