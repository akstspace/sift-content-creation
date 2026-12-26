import * as THREE from 'three'
import { SURF_GLSL, surf } from '../../textures/surfaces'
import { env } from '../../world/materials'
import { driverMap, otherFaces } from './driver'
import { PRINT_GLSL, prints } from './prints'

// Traffic clones coat and supplies its own program cache key. A material define
// switches both variants, leaving the ordinary shader free of cube samplers.
const vehicles = new Set<THREE.MeshPhysicalMaterial>()
class VehicleMaterial extends THREE.MeshPhysicalMaterial {
  constructor(options?: THREE.MeshPhysicalMaterialParameters) {
    super(options)
    vehicles.add(this)
    this.addEventListener('dispose', () => vehicles.delete(this))
  }
}

export const vehicleProbe = {
  uVehicleCube: { value: null as THREE.CubeTexture | null },
  uVehicleProbe: { value: new THREE.Vector4(0, 0, 0, 0) },
}

export function enableVehicleProbe(enabled: boolean) {
  for (const material of vehicles) {
    const defines: Record<string, unknown> = material.defines ??= {}
    if (enabled === ('VEHICLE_PROBE' in defines)) continue
    if (enabled) defines.VEHICLE_PROBE = 1
    else delete defines.VEHICLE_PROBE
    material.needsUpdate = true
  }
}

/**
 * The one material of all vehicles and boats: clear-coated paint in the instance colour, glass one can see through,
 * lamp lenses, tyres, plates, cloth, and everything `solid` can do. It is in the transparent queue because of the glass,
 * but writes depth, so the parts sort themselves; Form puts the glass last.
 */
export const coat = new VehicleMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, depthWrite: true, premultipliedAlpha: true })
/** How much of a street the reflections pretend to see near the horizon, 0 for open land or water. */
export const town = { value: 0.92 }

// driveVertex animates transformed and objectNormal before the coat runs. Use
// those for lighting and ground contact, but project grain in the bind pose.
const REST = /* glsl */ `
  #ifdef MOVING
    varying vec3 vRestP, vRestN;
  #endif`

/**
 * What a panel mirrors, besides the sky: house fronts on both sides of the street the car stands along, crowns of trees,
 * and the road below with the car's own shadow. Worked out in the car's own space, so it slides over the body as one
 * walks past. Gives the light and how much of the sky it hides.
 */
const STREET = /* glsl */ `
  #ifdef MOVING
    flat varying vec2 vTravel;
    flat varying float vPerson;
    uniform sampler2D uDriver, uFaceB, uFaceC;
  #endif
  float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  /** Share of a repeating gap a..b at p, blurred over w */
  float gaps(float p, float a, float b, float w) { float f = fract(p), m = (a + b) * .5, h = (b - a) * .5; return mix(smoothstep(h + w, h - w, abs(f - m)), b - a, smoothstep(.25, .8, w)); }
  vec4 street(vec3 world, float rough, float coatDay) {
    vec3 d = vec3(world.x * vPose.y - world.z * vPose.x, world.y, world.x * vPose.x + world.z * vPose.y), s = vec3(uSunDir.x * vPose.y - uSunDir.z * vPose.x, uSunDir.y, uSunDir.x * vPose.x + uSunDir.z * vPose.y);
    bool afloat = vPose.z < -.5;
    float day = 1. - uNight, side = d.x < 0. ? -1. : 1., wide = afloat ? 17. : side > 0. ? 6.5 : 12.5, t = (wide - vOp.x * side) / max(abs(d.x), 2e-3);
    vec2 h = vec2(vOp.z + d.z * t, max(vOp.y, .02) + d.y * t);
    #ifdef MOVING
      h.x -= vTravel.x;
    #endif
    vec3 amb = uHorizon * .42 + uZenith * .12;
    float haze = 1. - exp(-t * .009), soft = min(rough * t * .7, 6.);
    vec2 w = min(fwidth(h) + soft, 40.);
    // Where the line of sight meets the height of the crowns; derivatives are taken before any branch.
    vec2 g = vOp.xz + d.xz * ((6.2 - vOp.y) / max(d.y, .04)), gw = min(fwidth(g) + rough * 9., 30.);
    #ifdef MOVING
      g.y -= vTravel.x;
    #endif
    // House fronts: every one with its own height, colour and rows of windows
    float id = floor(h.x / 6.4 + vPose.w * 9.) + side * 57., a = hash1(id), b = hash1(id + 3.7), top = (afloat ? 9. : 8.) + 7.5 * b;
    vec3 wall = a < .4 ? mix(vec3(.17, .075, .05), vec3(.1, .05, .042), b) : a < .75 ? mix(vec3(.42, .37, .29), vec3(.3, .28, .25), b) : mix(vec3(.12, .115, .11), vec3(.5, .49, .46), b);
    float ground = 1. - smoothstep(3.1 - w.y, 3.3 + w.y, h.y);
    float win = gaps(h.x / 1.6 + a, .24, .76, w.x / 1.6) * gaps(h.y / 3.15 - .06, .28, .82, w.y / 3.15);
    win = mix(win, gaps(h.x / 3.2 + b, .06, .94, w.x / 3.2) * smoothstep(.3, .5, h.y) * .9, ground);
    vec3 light = amb * .8 + uSunCol * day * max(0., -side * s.x) * 1.15 * smoothstep(1., 7., h.y);
    float lit = step(.62, hash1(floor(h.x / 1.6 + a) * 3.1 + floor(h.y / 3.15) * 7.7)) * smoothstep(1.2, .3, w.y);
    vec3 house = mix(wall * light, vec3(.03, .035, .04) + uHorizon * .13 * day + vec3(1.2, .75, .35) * uNight * mix(lit * .2, .13 * step(.5, hash1(id + 9.1)), ground), win);
    house = mix(house, uHorizon * (1. - uNight * .6), haze);
    float hides = smoothstep(top + .15 + w.y, top - .15 - w.y, h.y) * (1. - haze * .55);
    // Crowns of trees beside the road
    if (!afloat && d.y > .06) {
      float lod = log2(max(max(gw.x, gw.y) * 256. * .35, 1.));
      float n = textureLod(uNoise, g * .045 + vPose.w, 1.).r, leaf = textureLod(uNoise, g * .35, lod).g - .5;
      float band = (1. - smoothstep(1.4, 3.4, abs(abs(g.x - .6) - 4.2))) * smoothstep(.04, .3, d.y);
      float c = smoothstep(.52, .6, n + leaf * .5) * band * mix(.85, .98, coatDay);
      // Foliage above the roofline covers sky directly. Return straight colour
      // so the later sky mix doesn't show phantom windows between the leaves.
      float cover = c + (1. - c) * hides;
      vec3 tree = vec3(.035, .05, .014) * (amb * 1.6 + uSunCol * day * (.5 + leaf));
      house = mix(house, tree, mix(c, c / max(cover, 1e-4), coatDay));
      hides = mix(max(hides, c), cover, coatDay);
    }
    if (d.y < 0.) {
      float tg = (max(vOp.y, .02) + (afloat ? .02 : 0.)) / max(-d.y, 1e-3); vec2 q = vOp.xz + d.xz * tg, e = max(abs(q) - vec2(.95, 2.1), 0.);
      vec3 road = mix(vec3(.15, .145, .138), vec3(.27, .255, .235), smoothstep(1.35, 1.6, q.x)) * (.8 + .4 * textureLod(uNoise, q * .21, 1.).g) * (amb * 1.15 + uSunCol * day * max(s.y, 0.) * .75);
      road *= mix(.2, 1., smoothstep(0., .95, length(e)));
      if (afloat) road = mix(vec3(.02, .035, .03), uHorizon * .4, .5);
      // Where the ground ends the fronts begin
      house = mix(road, house, smoothstep(.8, 1.2, tg / t)); hides = 1.;
    }
    return vec4(house, hides);
  }`

const LOOK = /* glsl */ `
  int fx = int(floor(vSurf.x + .5));
  vec3 cb = vColor.rgb; vec2 kp = kitUv(); vec4 kb = vec4(0.);
  float cRough = vSurf.y, cMetal = vSurf.z, cCoat = 0., cCoatR = .03, cAlpha = 1., cGlow = vSurf.w, cSeed = vPose.w, cShade = vShade; vec2 slope = vec2(0.), wavy = vec2(0.);
  float cw = max(length(fwidth(kp)), 1e-5), gapAt = 0., gapTilt = 0.;
  // Tyre grime travels with the rubber. Three full repeats close the seam at the bead chart's ends.
  vec4 grit = texture2D(uNoise, (fx == -6 ? vColor.rg * vec2(3., .8) : kp * 1.7) + cSeed);
  bool paint = vSurf.w < -.5;
  bool lacquer = paint && fx < 0;
  // The studio has its own strip lights; keep their balance and the night response.
  float coatDay = (lacquer || fx == -2) ? uTown * (1. - smoothstep(.08, .7, uNight)) : 0.;
  float wetFace = uWetness * smoothstep(-.2, .3, vOn.y), run = 0., waterCover = 0., rainRoughness = 0.;
  if (fx >= 0) {
    // A quarter on top of the layer turns the grain by 90 degrees where the surface faces up.
    if (fract(vSurf.x) > .1 && abs(vOn.y) > max(abs(vOn.x), abs(vOn.z))) kp = kp.yx;
    // Mostly light and dark: a tone relative to brown wood would turn green or grey paint blotchy.
    vec3 tone = surfTone(kp, fx); cb *= mix(vec3(dot(tone, vec3(.55, .4, .05))), tone, .35); kb = surfBump(kp, fx); slope = kb.xy; cRough += kb.w * .15;
  }
  if (paint) {
    bool own = vSurf.w > -1.5;
    if (own) cb *= vPaint;
    // Greys, blues and dark tones are metallic paints; white and bright signal colours are solid ones.
    float hi = max(cb.r, max(cb.g, cb.b)), lo = min(cb.r, min(cb.g, cb.b)), sat = (hi - lo) / max(hi, 1e-3);
    float met = (1. - smoothstep(.5, .7, hi)) * (1. - smoothstep(.7, .92, sat) * smoothstep(.12, .3, hi)) * (fx < 0 ? 1. : 0.);
    // The light traverses the pigment twice. Deepen bright dyes most in their
    // weak channels, before adding road dust and the colourless top reflection.
    vec3 dye = cb / max(hi, 1e-3);
    cb *= 1. - coatDay * smoothstep(.04, .48, hi) * (.08 + sat * (.58 - .29 * dye));
    // White lacquer swallows more light than paper does; without this a white car is one bright patch.
    cb *= 1. - .34 * smoothstep(.35, .8, dot(cb, vec3(.21, .72, .07)));
    float near = 1. - smoothstep(.0006, .0035, cw);
    vec2 cell = floor(kp * 1100.), r2 = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453) - .5;
    if (fx < 0) { slope = r2 * .16 * met * near; cCoat = 1.; cCoatR = (own ? .14 : .197) - .042 * coatDay; wavy = (texture2D(uNoise, kp * 5.5).rg - .5) * .012; }
    cb *= 1. + r2.x * .22 * met * near;
    if (vSurf.z > 1.5) {
      // Shut line: a dark slot, and panel edges that roll into it. Farther away it fades instead of breaking up into dots.
      gapAt = (vSurf.z - 3.) * .0062; cMetal = 0.;
      float d = abs(gapAt), aa = max(fwidth(gapAt), 1e-5), dark = clamp((.0017 - d) / aa + .5, 0., 1.) * min(1., .0034 / aa), edge = clamp(1. - (d - .0017) / .0042, 0., 1.) * min(1., .009 / aa);
      gapTilt = -sign(gapAt) * edge * edge * (1. - dark) * .85; cShade *= (1. - .5 * edge * edge) * (1. - .93 * dark); cb *= 1. - .9 * dark;
      // Recessed seals interrupt the highlight; a little residue dulls the rolled lip.
      cCoat *= 1. - .72 * dark;
      cCoatR += edge * (.025 + .055 * grit.g);
    }
    cMetal = max(cMetal, met * mix(.42, .6, smoothstep(.15, .45, hi))); cRough = mix(.5, .37, met);
    // Road film near the ground and behind the wheels, dried runs down the sides, a little dust on top. Some are washed, some never.
    float dirt = max(0., -vSurf.w - (own ? 1. : 2.)) * 2.5, soil = .25 + 1. * cSeed * cSeed, up = max(vOn.y, 0.);
    run = texture2D(uNoise, vec2(kp.x * 3.7, kp.y * .24) + cSeed).g;
    // Break up the authored wheel spray at the sills. Damp grit is darker
    // than dry dust; the same vertical runs feed the water film below.
    float splash = (1. - smoothstep(.14, .42, vOp.y)) * .22 + dirt * .62;
    float damp = lacquer ? uWetness * (1. - smoothstep(.32, .85, vOp.y)) * (1. - up) : 0.;
    float spatter = smoothstep(.4, .72, grit.r + .5 * (run - .5) + .35 * (grit.a - .5));
    splash *= mix(1., .42 + spatter, damp);
    float film = splash * (.3 + .9 * grit.g + .5 * (grit.a - .5)) + smoothstep(.5, .72, run) * (1. - up) * .045 * (1. - smoothstep(.5, 1.3, vOp.y)) + up * up * (.02 + grit.r * grit.g * .12);
    film = clamp(film * soil, 0., .8) * (1. - .6 * wetFace * coatDay);
    cb = mix(cb, vec3(.19, .168, .14) * (1. - .45 * damp), film); cMetal *= 1. - film; cCoatR += film * .5 + grit.b * .012; cCoat *= (1. - min(1., film * 1.3));
  } else if (fx == -1 && cGlow == 0.) {
    // Plain finishes share a slot. Leave polished mirrors, bright plastics and people alone.
    bool fitting = true;
    #ifdef MOVING
      fitting = vPerson < 0.;
    #endif
    if (fitting && cMetal < .1 && cRough >= .55 && max(cb.r, max(cb.g, cb.b)) < .045) {
      float rubber = smoothstep(.62, .83, cRough);
      float bloom = (grit.r - .5) * .24 + (grit.g - .5) * .18;
      cb *= 1. + bloom;
      cRough += bloom * .35 + (grit.a - .5) * .08;
      slope = (grit.ba - .5) * mix(.075, .13, rubber) * (1. - smoothstep(.002, .009, cw));
    } else if (fitting && cMetal >= .4 && cRough >= .24) {
      // Satin alloy: long tooling marks disappear before the broader mottling.
      float brush = texture2D(uNoise, kp * vec2(.38, 4.) + cSeed).g - .5;
      cb *= 1. + .09 * brush + .08 * (grit.r - .5);
      cRough += .105 * brush + .055 * (grit.g - .5);
    }
  } else if (fx == -2) {
    float dust = grit.g * grit.r * .1 * cSeed * (1. - .6 * wetFace * coatDay);
    cAlpha = saturate(vSurf.z + dust); cMetal = 0.; cCoat = 1.; cCoatR = .105 - .048 * coatDay + dust; cRough = .04;
    cb = mix(cb, vec3(.3, .28, .25), min(1., dust * 4.)); wavy = (texture2D(uNoise, kp * 1.3).rg - .5) * .005;
  } else if (fx == -3) {
    // Lens: a smooth cover over a field of small prisms.
    vec2 c = fract(kp * 130.) - .5; float show = 1. - smoothstep(.0015, .006, cw);
    slope = sign(c) * step(abs(c.yx), abs(c)) * .4 * show; cCoat = 1.; cCoatR = .02;
    cb *= mix(1., .55 + 1.1 * max(abs(c.x), abs(c.y)), show);
  } else if (fx == -4) {
    vec2 h = kp * vec2(1., 1.1547) * 44.; h.x += .5 * floor(mod(h.y, 2.)); vec2 c = abs(fract(h) - .5);
    float hole = 1. - smoothstep(.30, .42, max(c.x, c.y)); float show = 1. - smoothstep(.004, .016, cw);
    cb *= mix(.5, 1. - .93 * hole, show); cRough = mix(.6, mix(cRough, .95, hole), show);
  } else if (fx == -5) {
    vec2 c = kp * 420.; float show = 1. - smoothstep(.0008, .003, cw), over = step(.5, fract((floor(c.x) + floor(c.y)) * .5 + .25));
    cb *= (1. + (grit.r - .5) * .22 + (grit.g - .5) * .12) * mix(1., .82 + .3 * over, show);
    // Bend across alternating warp and weft. Roughness also identifies rider shirts below.
    vec2 yarn = sin(c * 6.283185) * vec2(over, 1. - over);
    slope = (grit.xy - .5) * .1 + yarn * .105 * show;
  } else if (fx == -6) {
    // Tyre: colour carries turns round the wheel and the way across it, 0 at the inner bead and 1 at the outer one.
    float t = vColor.r, a = vColor.g, m = abs(a - .5);
    cb = vec3(.024) * (1. + (grit.g - .5) * .5); cRough = .8;
    float ww = max(fwidth(a), 1e-4), wt = min(fwidth(t), .5);
    float tread = 1. - smoothstep(.2, .215, m), show = 1. - smoothstep(.002, .007, wt);
    float k = t * 64. + (a > .5 ? .5 : 0.) + m * 3.2, cut = smoothstep(.12, .05, abs(fract(k) - .5) * (m < .07 ? 2.2 : 1.));
    cut = max(cut, max(smoothstep(.012, .006, abs(m - .055)), smoothstep(.012, .006, abs(m - .135))));
    float wallDetail = 1. - smoothstep(.006, .026, ww);
    float groove = cut * show * wallDetail;
    cb *= mix(1., mix(1.7, .22, groove), tread);
    float rib = smoothstep(.6, 1., abs(fract(t * 190.) - .5) * 2.) * smoothstep(.225, .24, m) * smoothstep(.29, .275, m);
    float ring = smoothstep(.006, .0, abs(m - .30)) + smoothstep(.006, .0, abs(m - .44)) + smoothstep(.006, .0, abs(m - .455));
    vec2 dt = vec2(dFdx(t), dFdy(t)); dt = mix(dt, vec2(0.), step(.3, abs(dt)));
    float across = (m - .335) / .075, word = a > .5 ? textureGrad(uPrint, tyreAt(vec2(1. - fract(t), clamp(across, 0., 1.))), vec2(-dt.x, dFdx(m) * .33), vec2(-dt.y, dFdy(m) * .33)).a * step(0., across) * step(across, 1.) : 0.;
    float raised = max(max(rib * .6 * (1. - smoothstep(.001, .003, wt)), ring) * wallDetail, word) * (1. - tread);
    cb += raised * .024; cRough -= raised * .22;
    // Dust sits on the wall and in the grooves; the tread itself is polished by the road.
    cb = mix(cb, vec3(.14, .125, .105), (smoothstep(.2, 0., vOp.y) * .12 + (1. - tread) * (.05 + .2 * cSeed) * grit.r + tread * .14 * grit.r) * (.4 + grit.g));
    // A rubbed tread crown, rough grooves and a shallow step at the rim.
    groove *= tread;
    float worn = tread * (1. - smoothstep(.12, .21, m));
    cRough += .105 * groove - .085 * worn + .065 * (grit.a - .5);
    cShade *= (1. - .28 * groove) * (1. - .17 * smoothstep(.45, .49, m));
    // The road cuts off the bounce light at the contact patch.
    cShade *= mix(.66, 1., smoothstep(0., .055, vOp.y));
    cb *= 1. + .15 * (1. - uTown) * smoothstep(.015,.08,vOp.y);
  } else if (fx == -7) { vec4 c = texture2D(uPrint, plateAt(vColor.rg, vColor.b, cSeed)); cb = c.rgb * .82; cRough = .35; cCoat = .5; cb = mix(cb, vec3(.19, .17, .14), grit.g * grit.r * .4 * cSeed); }
  else if (fx == -8) {
    // A broad pool of indirect occlusion under the body, tight patches at
    // the tyres. Both follow the footprint without rotating with the tread.
    vec2 sq = vColor.rg * vColor.rg;
    float falloff = mix(dot(sq,sq), sq.x + sq.y, vSurf.z);
    cAlpha = (1. - smoothstep(.015, 1., falloff)) * vSurf.y * mix(mix(.68, .94, uTown), 1., vSurf.z);
    if (cAlpha < .002) discard;
  }
  else if (fx == -9) { float s = abs(fract((kp.x + kp.y) * 55.) - .5); cb *= mix(.75, .55 + s, 1. - smoothstep(.003, .012, cw)); }
  else if (fx == -10) { cCoat = .6; cMetal = 0.; }
  else if (fx == -11) { vec4 c = texture2D(uPrint, vColor.rg); if (c.a < .03) discard; cAlpha = c.a; cb = c.rgb / c.a; }
  else if (fx == -12) {
    // Old headlamp: a reflector behind pressed glass with upright flutes
    float show = 1. - smoothstep(.002, .008, cw), v = kp.x * 95.;
    slope = vec2(sin(v * 6.2832) * .32 * show, step(.93, fract(kp.y * 19.)) * .2 * show); cMetal = .75; cRough = mix(.35, .16, show); cCoat = 1.; cCoatR = .02;
  }
  #ifdef MOVING
    if (vPerson >= 0.) {
      float tone = .65 + .55 * fract(vPerson * 7.59);
      if (fx == -14) {
        vec4 portrait = vPerson < .333 ? texture2D(uDriver, vColor.rg) : vPerson < .667 ? texture2D(uFaceB, vColor.rg) : texture2D(uFaceC, vColor.rg);
        cb = portrait.rgb * mix(1., tone, portrait.a);
      } else if (fx == -5 && cRough < .89) {
        float pick = fract(vPerson * 5.23);
        cb *= pick < .2 ? vec3(3.2, .53, .42) : pick < .4 ? vec3(.55, 1.65, 1.) : pick < .6 ? vec3(4.5, 3.1, 1.8) : pick < .8 ? vec3(.42, .4, .45) : vec3(.8, 1.3, 2.2);
      } else if (fx == -1 && cb.r > .25) cb *= tone;
    }
  #endif
  if (uWetness > 0. && (paint || fx == -2 || fx == -6)) {
    // Fine rain beads break up the reflected sky. Resolve only those wider than a pixel.
    float wet = fx == -6 ? uWetness : wetFace;
    if (fx == -6) { cb *= 1. - .34 * wet; cRough = mix(cRough, max(.48, cRough - .22), wet); }
    else {
      vec2 tile = kp * vec2(135., 112.);
      float size = hash1(dot(floor(tile), vec2(7.93, 42.57)));
      vec2 droplet = fract(tile) - .5 - .3 * (vec2(size, fract(size * 7.7)) - .5);
      float bead = smoothstep(.15, .8, size) * (1. - smoothstep(.21, .31, length(droplet))) * (1. - smoothstep(.0008, .0028, cw));
      float bend = wet * (fx == -2 ? .32 : 1.);
      wavy += droplet * bead * bend;
      // Larger patches of water still bend reflected edges when individual
      // beads are subpixel. The noise follows the panel and filters with distance.
      vec4 water = texture2D(uNoise, kp * .32 + cSeed);
      float drops = smoothstep(.55, .78, water.a) * (1. - smoothstep(.012, .05, cw));
      wavy += (water.gb - .5) * (.022 + .26 * drops) * bend * coatDay;
      // The filtered speckle channel gives the height of coalesced drops.
      // Opposite edges tip the reflection in opposite directions. A broad
      // footprint averages the slopes away as the vehicle recedes.
      if (uTown > 0.) {
        vec2 uv = kp * .32 + cSeed;
        float dx = texture2D(uNoise, uv + vec2(1./256., 0.)).a - water.a;
        float dy = texture2D(uNoise, uv + vec2(0., 1./256.)).a - water.a;
        wavy -= vec2(dx, dy) * drops * (.16 * bend * coatDay);
      }
      if (lacquer) {
        // Water gathers in broad sheets on top and drains in narrow tracks
        // down the doors. Broken water scatters more than a continuous film.
        float flow = mix(run, water.r, smoothstep(.12, .8, vOn.y));
        float sheet = smoothstep(.3, .7, flow + .35 * (water.g - .5));
        waterCover = wet * mix(.35, 1., sheet) * (1. - .45 * drops);
        rainRoughness = mix(.135, .065, sheet) + .06 * drops;
        cb *= 1. - .085 * waterCover;
      } else {
        cCoatR = mix(cCoatR, mix(.095, fx == -2 ? .045 : .06, coatDay), wet * .7);
        cCoat = mix(cCoat, 1., wet);
      }
    }
  }
  diffuseColor = vec4(cb, cAlpha);`

coat.onBeforeCompile = (s, gl) => {
  // Worst vehicle variant: surfaces (2), noise, print, portraits (3), DFG and sky.
  const lights = s.numSunLightShadows + s.numDirLightShadows + s.numPointLightShadows + s.numSpotLightShadows + s.numSpotLightMaps + s.numLightProbeGrids + (s.numRectAreaLights ? 2 : 0)
  const probe = s.defines?.VEHICLE_PROBE && 9 + lights < gl.capabilities.maxTextures
  Object.assign(s.uniforms, env, surf, vehicleProbe, { uTown: town, uPrint: prints, uDriver: driverMap, uFaceB: otherFaces[0], uFaceC: otherFaces[1] })
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\nuniform vec3 uSunDir; uniform float uTown; attribute vec4 surf; attribute float shade; varying vec4 vSurf; varying vec3 vOp, vOn, vPaint; varying float vShade;
      // Direction of its own z axis in the world, its height, and a number that stays with it
      flat varying vec4 vPose;
      ${REST}`)
    .replace('#include <color_vertex>', `vColor = vec4(color.rgb, 1.); vPaint = vec3(1.); vPose = vec4(0., 1., 0., .3);
      #ifdef USE_INSTANCING_COLOR
        vPaint = instanceColor.rgb;
      #endif
      #ifdef USE_INSTANCING
        vPose = vec4(normalize((modelMatrix * instanceMatrix[2]).xz), instanceMatrix[3].y, fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453));
      #endif`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (surf.x == -8. && uTown == 0.) transformed.y = .00025 + .00075 * surf.z;
      vSurf = surf; vShade = shade; vOp = transformed; vOn = objectNormal;
      #ifdef MOVING
        vRestP = position; vRestN = normal;
      #endif`)
    // Near the edge of its own shade a smooth panel would catch shadow from its neighbours: dots all over the paint.
    .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
        vSunShadowWorldPosition.xyz += mix(.12, 1., uTown) * (uSunDir * .055 + shadowWorldNormal * .06 * (1. - abs(dot(shadowWorldNormal, uSunDir))));
      #endif`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\n${SURF_GLSL}\n${PRINT_GLSL}\nuniform float uNight, uTown, uWetness; uniform vec3 uHorizon, uZenith, uSunDir, uSunCol; uniform sampler2D uNoise; varying vec4 vSurf; varying vec3 vOp, vOn, vPaint; varying float vShade; flat varying vec4 vPose;
      ${REST}
      vec2 kitUv() {
        #ifdef MOVING
          vec3 p = vRestP, a = abs(vRestN);
        #else
          vec3 p = vOp, a = abs(vOn);
        #endif
        return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy;
      }
      ${probe ? 'uniform samplerCube uVehicleCube; uniform vec4 uVehicleProbe;' : ''}
      ${STREET}`)
    // The usual shadow filter turns its pattern from pixel to pixel, which shows as a weave on anything this smooth.
    .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'float phi = .7;'))
    .replace('#include <color_fragment>', LOOK)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cRough, .04, 1.);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMetal;')
    .replace('#include <normal_fragment_maps>', 'if (dot(slope, slope) > 0.) normal = surfBend(normal, -vViewPosition, kp, slope);\nif (gapTilt != 0.) normal = surfBend(normal, -vViewPosition, vec2(gapAt, 0.), vec2(gapTilt, 0.));')
    // Lacquer is never quite flat: reflections of straight edges wobble a little.
    .replace('#include <clearcoat_normal_fragment_maps>', 'if (dot(wavy, wavy) > 0.) clearcoatNormal = surfBend(clearcoatNormal, -vViewPosition, kp, wavy);\nif (gapTilt != 0.) clearcoatNormal = surfBend(clearcoatNormal, -vViewPosition, vec2(gapAt, 0.), vec2(gapTilt, 0.));')
    .replace('#include <emissivemap_fragment>', `
      #ifdef MOVING
        float vBrake = vTravel.y;
        float lowBeam = max(uNight, .38 * uWetness);
        if (vBrake >= 0. && fx == -10) totalEmissiveRadiance += cb.r > cb.g * 7. ? cb * (.5 + lowBeam * 2.2 + vBrake * 9.) : cb.b > cb.r * .6 ? cb * (1.5 + uNight * 14.) : vec3(0.);
        else if (vBrake >= 0. && fx == -15) totalEmissiveRadiance += vec3(.9, .95, 1.) * lowBeam * 9.;
        else if (vBrake >= 0. && (fx == -3 || fx == -12)) {
          if (cb.r > cb.g * 7. && vOp.z > 0.) totalEmissiveRadiance += cb * (lowBeam * 1.6 + vBrake * 7.);
          if (cb.b > cb.r * .6 && vOp.z < 0.) totalEmissiveRadiance += cb * lowBeam * 12.;
        }
      #endif
      if (cGlow > 0.) totalEmissiveRadiance += cb * (cGlow > 1. ? cGlow : cGlow * uNight * 6.);`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      // Set the outer interface before Three evaluates direct GGX, environment
      // lighting and transmission. Both faces of a pane reflect (~2F0 / (1 + F0)).
      // Clean lacquer and glass have a narrow lobe. Keep the extra spread
      // from road film and from normals varying within the pixel.
      float polish = 1. - smoothstep(.11, .23, cCoatR);
      cCoatR = mix(cCoatR, fx == -2 ? .045 : .055, coatDay * polish * (.55 + .35 * wetFace));
      // Only clean paint levels out under water. Leave the reduced coat in
      // shut lines and dirt intact, and keep the pixel's normal spread.
      if (lacquer) cCoatR = mix(cCoatR, rainRoughness, wetFace * polish);
      material.clearcoat = cCoat; material.clearcoatRoughness = min(max(cCoatR, .045) + geometryRoughness, 1.);
      material.clearcoatF0 = mix(material.clearcoatF0, vec3(fx == -2 ? .077 : .056), coatDay);
      // Air/water reflects less at normal incidence than air/lacquer. Keep
      // Fresnel at grazing angles and the two glass interfaces unchanged.
      material.clearcoatF0 = mix(material.clearcoatF0, vec3(.024), waterCover);
      // Under lacquer the pigment itself has no shine; only the flakes do.
      if (lacquer) { material.specularColor *= .15; material.specularF90 = .08 + metalnessFactor * .4; material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor); }`)
    // During the cold lighting pass there is no environment map yet. Keep
    // the street reflection inside Three's own indirect-specular branch,
    // which is also where envMapIntensity becomes available.
    .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps
      .replace('radiance += iblRadiance;', `
      bool glossy = cCoat > 0.;
      vec3 panelRay = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, glossy ? geometryClearcoatNormal : geometryNormal), viewMatrix);
      vec4 seen = vec4(0.);
      if (uTown > 0.) {
        // The GGX lobe width scales with squared perceptual roughness. Keep
        // gaps between leaves and window frames visible through a smooth coat.
        float r = glossy ? material.clearcoatRoughness : material.roughness;
        seen = street(panelRay, mix(r - .04, 2. * pow2(r), coatDay), coatDay);
        seen.rgb *= envMapIntensity; seen.a *= uTown;
      }
      // The flakes under glossy lacquer mustn't mirror the same crisp windows twice.
      float baseStreet = seen.a * (1. - coatDay) * (1. - .85 * smoothstep(.25, .65, material.roughness));
      radiance += mix(iblRadiance, seen.rgb, baseStreet);`)
      .replace('clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );', `
      clearcoatRadiance += mix(getIBLRadiance(geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness), seen.rgb, seen.a);
      ${probe ? `// Measure adjacent rays before the per-fragment probe branch.
      float rayFootprint = .5 * max(length(dFdx(panelRay)), length(dFdy(panelRay)));
      if (uVehicleProbe.w > 0. && glossy && (paint || fx == -2)) {
        vec3 panelAt = cameraPosition - vViewPosition * mat3(viewMatrix);
        float weight = uVehicleProbe.w * (1. - smoothstep(4., 16., distance(panelAt, uVehicleProbe.xyz)));
        if (weight > 0.) {
          // A blank sweep in the cube must not erase the light panels in the
          // prefiltered studio. Retain the local scene on mirrors and metal.
          weight *= mix(fx == -2 ? .54 : .72, 1., uTown);
          // Project upward rays to an approximate crown height above the
          // probe. The roof and bonnet then sample different parts of the
          // captured canopy. Ease back to distant rays near the horizon.
          if (uTown > 0. && panelRay.y > .05) {
            vec3 offset = panelAt - uVehicleProbe.xyz;
            float t = max(6. - offset.y, 1.) / panelRay.y;
            float local = smoothstep(.05, .35, panelRay.y) * (1. - smoothstep(5., 13., length(offset)));
            panelRay = normalize(panelRay * t + offset * local);
          }
          float footprint = float(textureSize(uVehicleCube, 0).x) * max(pow2(material.clearcoatRoughness), rayFootprint);
          float level = log2(max(1., footprint + (1. - coatDay)));
          clearcoatRadiance = mix(clearcoatRadiance, textureLod(uVehicleCube, panelRay, level).rgb, weight);
        }
      }` : ''}`))
    // Houses hide the lower part of the sky, so sides get less of it than tops.
    .replace('#include <aomap_fragment>', `float open_ = mix(1., mix(.68, 1., smoothstep(-.35, .85, transformNormalByInverseViewMatrix(geometryNormal, viewMatrix).y)), uTown);
      reflectedLight.indirectDiffuse *= cShade * open_; reflectedLight.indirectSpecular *= cShade * cShade; clearcoatSpecularIndirect *= cShade;
      if (paint) { float cut = smoothstep(0., .75, cShade); reflectedLight.directDiffuse *= cut; reflectedLight.directSpecular *= cut; clearcoatSpecularDirect *= cut; }`)
    .replace('#include <opaque_fragment>', `${THREE.ShaderChunk.opaque_fragment.split('#ifdef USE_FOG')[0]}
      if (fx == -8) gl_FragColor.rgb = vec3(0.);
      if (fx == -11) gl_FragColor.rgb *= cAlpha;
      if (fx == -2) {
        // Premultiplied glass: GGX already includes Fresnel. Only the remaining light
        // can pass through the pane or scatter in its tint and dust.
        float through = 1. - Fcc.r;
        gl_FragColor.a = 1. - through * (1. - cAlpha);
        gl_FragColor.rgb = totalDiffuse * (through * cAlpha) + clearcoatSpecularDirect + clearcoatSpecularIndirect;
      }
      // The shared renderer moves fog into opaque_fragment. Apply it here,
      // after premultiplication, so the background is attenuated only once.
      #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, smoothstep(fogNear, fogFar, vFogDepth));
      #endif`)
    .replace('#include <premultiplied_alpha_fragment>', '')
}
coat.customProgramCacheKey = () => 'coat'
