export const FIXED_OVERLAY = /* glsl */ `
  // PCG hash: no repeating screen tile or floating-point phase drift.
  uint grainHash(uint key) {
    uint s = key * 747796405u + 2891336453u;
    uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
  }

  vec2 overlay(vec2 uv, vec2 pixel) {
    uvec2 p = uvec2(floor(pixel));
    uint pos = p.x + (p.y << 16u);
    vec2 q = uv - .5;
    // Vignette before grading; fixed half-LSB dither after display conversion.
    return vec2(1. - dot(q, q) * .42, ((float(grainHash(pos) >> 16u) + .5) / 65536. - .5) / 255.);
  }`

/** Display-space grain and 8-bit dither. Pass gl_FragCoord.xy in output pixels. */
export const GRAIN = /* glsl */ `
  uniform float uGrain;
  uniform float uGrainSeed;
  uniform float uGrainTime;
  uniform float uGrainRate;
  ${FIXED_OVERLAY}

  float grainSample(uint key) {
    // Sum two uniform variates for a centred triangular distribution.
    uint h = grainHash(key);
    return float((h & 65535u) + (h >> 16u)) / 65535. - 1.;
  }

  vec3 filmGrain(vec3 display, vec2 pixel, float offset) {
    uvec2 p = uvec2(floor(pixel));
    uint pos = p.x + (p.y << 16u);
    if (uGrain > 0.) {
      // Floor before hashing so negative times have the same frame cadence.
      float frame = floor(uGrainTime * uGrainRate);
      uint tick = frame == 0. ? 0u : floatBitsToUint(frame);
      uint seed = uint(uGrainSeed * 16777215.);
      uint key = pos + (grainHash(seed ^ grainHash(tick)) | 1u);

      // A small symmetric footprint gives neighbouring pixels shared texture.
      float sides = grainSample(key - 1u) + grainSample(key + 1u);
      float rows = grainSample(key - 65536u) + grainSample(key + 65536u);
      float grain = grainSample(key) + .16 * (sides + rows);
      float y = clamp(dot(display, vec3(.2126, .7152, .0722)), 0., 1.);
      float response = 4. * y * (1. - y);
      offset += grain * response * uGrain * (10. / 255.);
    }
    return clamp(display + vec3(offset), 0., 1.);
  }`
