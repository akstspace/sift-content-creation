/** Inline in the garment and wrap branches. p is the existing pattern chart in metres.
 * Filter the two yarn directions separately so tilted cloth can retain one of them. */
export const FABRIC = /* glsl */ `
  {
    float nap = smoothstep(.5, .95, pRough);
    float weight = (1. - pSkin) * (.25 + .75 * nap);
    vec2 dx = dFdx(p), dy = dFdy(p), span = abs(dx) + abs(dy);

    // Lift the seams already in the garment photo. Leave the skin matte edge
    // alone and fade the extra relief before the seam spans less than a pixel.
    float detail = 1. - smoothstep(.003, .009, max(span.x, span.y));
    pAmp *= 1. + .24 * weight * detail * (1. - smoothstep(0., .2, pSkin));

    float warp = grain(p * vec2(310., 72.));
    float weft = grain(p * vec2(54., 205.));
    float tuft = grain(p * vec2(74., 48.));
    // Alternate which yarn sits on top. Fade this modulation sooner than
    // either yarn alone: the product has higher spatial frequencies.
    vec2 pairs = vec2(155., 102.5);
    vec2 yarnPhase = p * pairs * 6.283185;
    float resolve = 1. - smoothstep(.16, .45, dot(span, pairs));
    float over = resolve * sin(yarnPhase.x) * sin(yarnPhase.y);
    vec2 strands = vec2(warp, weft) * (1. + vec2(.55, -.55) * over);

    // Rain mats the nap unevenly. The shared wetness pass handles bulk
    // darkening and gloss; keep the local variation centred on the dye.
    float damp = saturate(uWetness) * smoothstep(-.25, .75, vOut.y);
    float fibre = weight * (dot(strands, vec2(.12, .105)) + (.04 + .08 * damp) * tuft);
    diffuseColor.rgb *= 1. + fibre;
    pRough = clamp(pRough + .38 * fibre + (.09 + .12 * damp) * weight * tuft, 0., 1.);
    // Yarn slopes in chart space. Project onto the pixel footprint directly:
    // grain already uses derivatives for filtering, so don't differentiate it again.
    vec2 slope = weight * (1. - .32 * damp) * (.14 * strands + .02 * vec2(tuft, -tuft));
    pWeave = vec2(dot(slope, dx), dot(slope, dy));
  }`
