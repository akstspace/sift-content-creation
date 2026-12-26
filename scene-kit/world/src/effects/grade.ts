/** Four coefficients independent of scene radiance. Bake on the same GPU
 * as the final pass so exp2, division and normalisation keep their precision. */
export const GRADE_CONSTANTS = /* glsl */ `
  uniform vec3 uWhiteBalance; // temperature, tint, saturation
  uniform vec3 uCurve;        // contrast, shadows, highlights
  const vec3 gradeWeights = vec3(.2126, .7152, .0722);

  vec4 coefficients() {
    // Channel gains in stops. Keep the exposure of a grey card unchanged.
    vec3 gain = exp2(uWhiteBalance.x * vec3(.32, 0., -.48)
                   + uWhiteBalance.y * vec3(.16, -.18, .16));
    float d = uCurve.x - 1.;
    return vec4(gain / dot(gain, gradeWeights), .99 * max(d, 0.) / (.08 + abs(d)));
  }`

/** Inject before main in the final pass. Both stages are neutral at (0,0,1), (1,0,0). */
export const GRADE = /* glsl */ `
  ${GRADE_CONSTANTS}
  vec3 gradeLinear(vec3 c, vec3 gain) {
    c *= gain;

    // Broad, non-overlapping masks in stops around middle grey. Scale RGB
    // together so a shadow lift preserves colour and leaves black at zero.
    float ev = log2(max(dot(c, gradeWeights), 1e-6) / .18);
    float shadows = 1. - smoothstep(-3., 0., ev);
    float highlights = smoothstep(.5, 3.5, ev);
    return c * exp2(dot(uCurve.yz, vec2(shadows, highlights)));
  }

  vec3 gradeDisplay(vec3 c, float strength) {
    // Pivot about display 0.5. At 1.10 the S-curve has the original .55
    // weight; stronger settings approach smoothstep without reversing it.
    c = mix(vec3(.5), c, min(uCurve.x, 1.));
    c = mix(c, c * c * (3. - 2. * c), strength);

    float y = dot(c, gradeWeights);
    vec3 chroma = c - y;
    float sat = uWhiteBalance.z;
    if (sat <= 1.) return mix(vec3(y), c, sat);

    // Ease in the colour boost near neutral. Find the available distance
    // along this hue, rolling off over the last quarter of that distance.
    float boost = sat - 1.;
    boost += .16 * boost * (1. - boost) / (.08 + boost);
    float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
    float room = min((1. - hi) / max(hi - y, 1e-6), lo / max(y - lo, 1e-6));
    float over = max(0., boost - .75 * room);
    boost -= over * over / max(over + .25 * room, 1e-6);
    return clamp(c + chroma * boost, 0., 1.);
  }`

/** CPU reference for the two shader stages; tone mapping belongs between them. */
type Triple = readonly [number, number, number]
const luma = ([r, g, b]: Triple) => .2126 * r + .7152 * g + .0722 * b
const smooth = (x: number) => x * x * (3 - 2 * x)
const unit = (x: number) => Math.min(1, Math.max(0, x))

export function gradeLinear(rgb: Triple, [temperature, tint]: Triple, [, shadows, highlights]: Triple): Triple {
  const gain: Triple = [2 ** (.32 * temperature + .16 * tint), 2 ** (-.18 * tint), 2 ** (-.48 * temperature + .16 * tint)]
  const norm = luma(gain)
  const balanced = (i: 0 | 1 | 2) => rgb[i] * gain[i] / norm
  const c: Triple = [balanced(0), balanced(1), balanced(2)]
  const ev = Math.log2(Math.max(luma(c), 1e-6) / .18)
  const scale = 2 ** (shadows * smooth(unit(-ev / 3)) + highlights * smooth(unit((ev - .5) / 3)))
  return [c[0] * scale, c[1] * scale, c[2] * scale]
}

export function gradeDisplay(rgb: Triple, [, , saturation]: Triple, [contrast]: Triple): Triple {
  const d = contrast - 1
  const strength = .99 * Math.max(d, 0) / (.08 + Math.abs(d))
  const curve = (x: number) => {
    const v = .5 + (x - .5) * Math.min(contrast, 1)
    return v + strength * (smooth(v) - v)
  }
  const c: Triple = [curve(rgb[0]), curve(rgb[1]), curve(rgb[2])]
  const y = luma(c)
  let boost = saturation - 1
  if (boost > 0) {
    boost += .16 * boost * (1 - boost) / (.08 + boost)
    const hi = Math.max(...c), lo = Math.min(...c)
    const room = Math.min((1 - hi) / Math.max(hi - y, 1e-6), lo / Math.max(y - lo, 1e-6))
    const over = Math.max(0, boost - .75 * room)
    boost -= over ** 2 / Math.max(over + .25 * room, 1e-6)
  }
  const adjust = (x: number) => unit(x + (x - y) * boost)
  return [adjust(c[0]), adjust(c[1]), adjust(c[2])]
}
