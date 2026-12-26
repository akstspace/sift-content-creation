import * as THREE from 'three'
import { BREEZE } from '../meshes/trees/wind'
import { OPENINGS, ROOM_KINDS, SHOPS, open } from '../textures/openings'
import { SURF_GLSL, layer, surf } from '../textures/surfaces'
import { LAMP_GLSL, env } from './materials'

/**
 * One material for every building. The geometry only says "this wall is 14 m long, 4 bays by 5 floors, brick, window 7";
 * the shader lays out windows, sets them back into the wall, and looks through the glass into a room.
 */
const pick = (k: keyof typeof ROOM_KINDS) => `${ROOM_KINDS[k][0]} + int(h1 * ${ROOM_KINDS[k][1]}. * .999)`
/** How stained walls are here, 0..1, see upkeep.ts */
export const grime = { value: 0.2 }
// The free edge swings about its pins. Both sides use the same normal for
// displacement, and opposite normals for lighting. See Pen.drape.
const CLOTH = /* glsl */ `
  vec3 drape = vec3(0.);
  if (fa.x == 1. && fa.z >= 2.) {
    float side = 1. - 2. * fa.w, drop = facade.z;
    vec3 outDir = normal * side, along = vec3(outDir.z, 0., -outDir.x);
    vec2 wind = breeze((modelMatrix * vec4(position, 1.)).xz);
    float phase = facade.w + facade.x * 9. - uTime * 4.2;
    float push = .28 * dot(wind, outDir.xz);
    float flutter = length(wind) * .065;
    float fold = facade.x * 21. + facade.w;
    float angle = push + flutter * sin(phase) + .075 * sin(fold);
    drape = outDir * (drop * sin(angle));
    drape.y = drop * (1. - cos(angle));
    float slope = drop * (9. * flutter * cos(phase) + 1.575 * cos(fold));
    objectNormal = normalize(outDir * cos(angle) + vec3(0., sin(angle), 0.) - along * slope) * side;
  }`
const HEAD = /* glsl */ `
  ${SURF_GLSL}
  ${LAMP_GLSL}
  uniform int uShopTrade[${SHOPS}], uDry; int gTrade = 0;
  uniform sampler2D uNoise, uOpenT; uniform sampler2DArray uOpen, uShops, uRooms;
  /** Width, height in metres and share of glass of an opening */
  vec4 openA(int l) { return texelFetch(uOpenT, ivec2(l, 0), 0); }
  uniform float uNight, uGrime, uWetness; uniform vec3 uHorizon, uZenith, uSunDir, uSunCol;
  varying vec2 vFac; varying vec3 vPos, vNw; varying float vHigh;
  flat varying vec4 vLen, vA, vB, vE;
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec2 gDx, gDy, gSide, gSideAt; float gDim; vec3 gFace; float gRough, gMetal, gSun, gGlass; vec2 gSlope, gSlopeUv; vec3 gGlow;

  /** Look into a box room through a point q (metres from the window centre) along t (metres sideways per metre deep). */
  vec3 room(vec2 q, vec2 t, vec2 size, float deep, int which, vec2 dx, vec2 dy, float eyeDepth, float F, out vec2 uv, out float travel) {
    vec2 far = (size * .5 - q * sign(t)) / max(abs(t), vec2(1e-4));
    float s = clamp(min(min(far.x, far.y), deep), 0., deep);
    vec2 h = q + t * s;
    travel = s / deep;
    vec2 scale = (F / (F + s)) / size;
    uv = .5 + h * scale;
    // Adjacent eye rays diverge with distance, particularly at a shop door.
    scale *= 1. + s / eyeDepth;
    // On a side wall a step across the window changes depth, not lateral position.
    // Project the pixel footprint onto that face before choosing a mip level.
    vec2 ds = vec2(0.);
    if (s < deep) {
      if (far.x < far.y) ds.x = -sign(t.x) / max(.001, abs(t.x));
      else ds.y = -sign(t.y) / max(.001, abs(t.y));
    }
    vec2 depthSlope = t - h / (F + s);
    vec2 gx = (dx + depthSlope * dot(ds, dx)) * scale;
    vec2 gy = (dy + depthSlope * dot(ds, dy)) * scale;
    return textureGrad(uRooms, vec3(clamp(uv, .004, .996), float(which)), gx, gy).rgb;
  }

  vec3 skyGradient(float up) {
    return mix(uHorizon, uZenith, 1. - pow(1. - clamp(up, 0., 1.), 3.2));
  }

  /** One virtual street shared by parallel panes. shift is the trip in to the glass,
   * r the reflected ray in wall axes, d the distance back out through the reveal. */
  vec3 across(vec2 shift, vec3 r, vec3 L, float d, float eyeDepth) {
    // Match the dome's daylight range. The direct specular lobe supplies the solar disc.
    vec3 sun = uSunCol * (1. - uNight);
    vec3 sky = skyGradient(r.y) * (1.6 - .6 * uNight) + sun * (1.8 * pow(max(0., dot(r, L)), 32.));
    float D = 15., t = (D + d) / max(r.z, .035);
    vec2 p = shift + r.xy * t;
    // The packed normal is constant along a frontage. Wall UVs run opposite to sash UVs.
    vec3 n = normalize(vNw);
    p.x = dot(vPos.xz, vec2(n.z, -n.x)) + (vA.x >= 8. ? -p.x : p.x);
    p.y += vHigh;
    // Project the pixel through both legs of the trip. Differentiating p would
    // also pick up discontinuities in the pane normal and the opening mask.
    vec2 footprint = (abs(gDx) + abs(gDy)) * (1. + (D + 2. * d) / eyeDepth) + .0025 * t;
    float k = floor(p.x / 7.3), tone = hash1(vec2(k, 8.7));
    vec3 light = uHorizon * .32 + sun * max(0., -L.z);
    vec3 wall = mix(vec3(.18, .092, .06), vec3(.55, .51, .44), smoothstep(.16, .86, tone)) * light;
    vec2 grid = vec2(7.3 / (2. + floor(tone * 3.)), 3. + .55 * tone);
    float h = grid.y * (2. + floor(4. * hash1(vec2(k, 5.1)))) + .48;
    vec2 bay = vec2(p.x - k * 7.3, p.y) / grid;
    vec2 w = footprint / grid, edge = vec2(.24, .31) - abs(fract(bay) - .5);
    vec2 pane = smoothstep(-.6 * w, .6 * w, edge);
    float detail = 1. - smoothstep(.2, .85, max(w.x, w.y));
    float hole = mix(.30, pane.x * pane.y, detail);
    float lit = mix(.18, smoothstep(.62, .98, hash1(floor(bay) + vec2(k * 5., 17.))), detail);
    wall = mix(wall, uHorizon * .065 + vec3(.68, .34, .12) * lit * uNight, hole);
    // Soften the steps at party walls as well as the horizontal roof edges.
    // At a grazing angle the street still has a dark band below the roofline.
    float soft = .16 + .6 * footprint.y;
    vec3 row = mix(sky, wall, smoothstep(-soft, soft, h - p.y));
    vec3 distant = mix(light * vec3(.25, .21, .17), sky, smoothstep(6. - soft, 17. + soft, p.y));
    float seam = 3.65 - abs(p.x - k * 7.3 - 3.65);
    float resolved = smoothstep(0., .6 * footprint.x, seam) * (1. - smoothstep(1.5, 6., footprint.x));
    row = mix(distant, row, resolved * (1. - smoothstep(45., 110., t)));
    // A downward ray can hit the pavement or the darker carriageway first.
    float ground = (vHigh + shift.y) * r.z / max(.001, -r.y) - d;
    float road = smoothstep(1.65, 2.55, min(ground, D - ground));
    vec3 street = (uHorizon * .18 + sun * .16 * max(L.y, 0.)) * (1. - road * (.53 + .18 * uWetness));
    return mix(row, street, smoothstep(-soft, soft, -p.y));
  }

  vec4 sash(int layer, vec2 uv, vec2 dx, vec2 dy) {
    return layer < ${OPENINGS} ? textureGrad(uOpen, vec3(uv, float(layer)), dx, dy) : textureGrad(uShops, vec3(uv, float(layer - ${OPENINGS})), dx, dy);
  }

  /** Paint one opening. q is the position from its centre, hs half its size, layer its picture. Returns false outside. */
  bool opening(vec2 q, vec2 hs, int layer, float id, float depth, vec3 V, vec3 L, float w, int roomKind, vec2 roomSize, inout vec3 base) {
    if (abs(q.x) > hs.x || abs(q.y) > hs.y) return false;
    vec2 pixel = (abs(gDx) + abs(gDy)) / hs;
    float reveal = 1. - smoothstep(.10, .38, max(pixel.x, pixel.y));
    float close = 1. - smoothstep(.018, .075, w);
    // The frame sits back in the wall: slide the lookup along the line of sight; missing it means looking at the side of the hole.
    vec2 t = -V.xy / max(V.z, .025);
    float eyeDepth = max(.04, length(cameraPosition - vPos) * V.z);
    float d = depth * reveal;
    vec2 p = q + t * d;
    vec2 over = abs(p) - hs;
    if (over.x > 0. || over.y > 0.) {
      // The eye meets a side of the hole: s deep, at h. It is walled like the front, so its pattern runs on round the corner.
      vec2 at = (hs - q * sign(t)) / max(abs(t), vec2(1e-4));
      bool post = at.x < at.y;
      float s = post ? at.x : at.y;
      vec2 h = q + t * s, out_ = h + L.xy / max(L.z, .05) * s, in1 = hs - abs(out_);
      gSide = post ? vec2(-sign(t.x), 0.) : vec2(0., -sign(t.y));
      gSideAt = h - q + (post ? vec2(sign(t.x) * s, 0.) : vec2(0., sign(t.y) * s));
      // The sun has to get in past the opposite edge; corners at the back are dark.
      gSun = L.z > 0. ? smoothstep(-.01 - w, .01 + w, min(in1.x, in1.y)) : 0.;
      float corner = post ? hs.y - abs(h.y) : hs.x - abs(h.x);
      gDim = mix(1., .51, s / d) * (post ? 1. : gSide.y > 0. ? 1. : .74);
      gDim *= .62 + .38 * smoothstep(0., .065 + w, min(corner, d - s));
      gSlope = vec2(0.);
      return true;
    }
    // Shadow the wall throws onto the recessed frame.
    vec2 s = p + L.xy / max(L.z, .05) * d;
    vec2 in2 = hs - abs(s);
    gSun = L.z > 0. ? smoothstep(-.012 - w * .5, .012 + w * .5, min(in2.x, in2.y)) : 0.;
    vec2 dx = gDx * (1. + d / eyeDepth), dy = gDy * (1. + d / eyeDepth);
    // Walls count bays right to left. Standalone faces (sashes, oriels and
    // projecting frame pieces) count from the left edge of the picture.
    vec2 toUV = vec2(vA.x >= 8. ? -.5 : .5, .5) / hs;
    vec2 uv = .5 + p * toUV;
    vec4 c = sash(layer, uv, dx * toUV, dy * toUV);
    // At a distance the mip's alpha is the area of frame in this pixel.
    float frame = mix(c.a, smoothstep(.25, .75, c.a), close);
    vec2 edge = hs - abs(p);
    float contact = 1. - smoothstep(0., .045 + w, min(edge.x, edge.y));
    float shade = mix(1., .63 + .37 * smoothstep(0., .14, min(edge.x, hs.y - p.y)) - .19 * contact, close * step(.001, depth));
    vec4 fleck = textureGrad(uNoise, p * .37 + id, dx * .37, dy * .37) - .5;
    vec3 jamb = vA.x >= 8. ? base * .26 : vec3(.045);
    base = c.rgb * shade;
    gRough = .54 + fleck.a * .22;
    gSlope = fleck.rg * .07;
    if (frame == 1.) return true;
    // Behind the glass
    float h1 = hash1(vec2(id, 3.7)), h2 = hash1(vec2(id, 9.1)), h3 = hash1(vec2(id, 21.3));
    float arrangement = hash1(vec2(id, 12.6)), exposure = hash1(vec2(id, 32.4));
    bool shopRoom = roomKind == 2, officeRoom = roomKind == 1;
    bool drawn = roomKind == 0 && arrangement > .61;
    int which = roomKind == 1 ? ${pick('office')} : roomKind == 2 ? ${ROOM_KINDS.shop[0]} + gTrade : drawn ? ${pick('drawn')} : ${pick('home')};
    float deep = drawn ? .14 : (shopRoom ? min(4., roomSize.x * .68) : officeRoom ? 5. : 3.6) * (.8 + .4 * h3);
    float F = drawn ? 1.8 : deep * ((shopRoom ? .72 : .96) + .51 * arrangement);
    // Let the eye look down to the actual floor through full-height shop glass.
    // Vary the position of the opening within the room, keeping all corners inside.
    vec2 slack = max(vec2(0.), roomSize * .5 - hs);
    vec2 origin = p + slack * vec2((arrangement - .5) * 1.42, shopRoom ? -.94 : -.18);
    vec2 hit; float travel;
    vec3 in3 = room(origin, t, roomSize, deep, which, dx, dy, eyeDepth + d, F, hit, travel);
    // A small opening lights less of the room. Use the actual glazed area,
    // including the frame, shutters and bars in the opening picture.
    float aperture = openA(layer).z * 4. * hs.x * hs.y / (roomSize.x * roomSize.y);
    float day = (shopRoom ? .22 : officeRoom ? .13 : drawn ? .18 : .085) * (1.45 - .9 * travel);
    vec3 daylight = mix(uHorizon, uZenith, .32) * 1.35 + uSunCol * (.55 * max(0., L.z) * (1. - uNight));
    vec3 ambient = daylight * day * mix(.58, 1.3, smoothstep(.025, .42, aperture));
    // The light pool follows the room surface, so it moves behind the mullions.
    vec2 delta = (hit - vec2(.29 + .42 * arrangement, .56 + .25 * h3)) * vec2(shopRoom ? 4. : 3., 3.4);
    float pool = 1. / (1. + dot(delta, delta));
    float source = smoothstep(.56, .94, in3.g) * smoothstep(.48, .79, hit.y);
    float occupied = step(shopRoom ? .13 : officeRoom ? .54 : .45, h2);
    // Stagger switching separately from bulb strength and colour. Shops,
    // working offices and a few home lamps are visible in daylight too.
    float dusk = smoothstep(.04 + .38 * h2, .54 + .23 * h2, uNight);
    float taskLight = shopRoom ? .24 : officeRoom ? .11 : .09 * smoothstep(.83, .96, h2);
    float power = occupied * mix(taskLight, shopRoom ? 1.48 : 1.12, dusk) * (.42 + 1.4 * exposure * exposure);
    float bulb = hash1(vec2(id, 43.8));
    vec3 lamp = mix(vec3(1., .43, .14), vec3(.82, .93, 1.), officeRoom ? .62 + .38 * bulb : shopRoom ? bulb : bulb * bulb);
    in3 *= ambient + lamp * power * (.32 + 1.38 * pool + 2.1 * source);
    // Part-lowered shades lie on a second plane just inside the sash.
    if (!shopRoom && !drawn && arrangement < .28) {
      float y = p.y + t.y * .075;
      float blind = smoothstep(-w, w, y - hs.y * (.12 + 2.8 * arrangement));
      float slat = 1. - .24 * (1. - smoothstep(.006, .03, w)) * smoothstep(.64, .98, fract(y / .047));
      in3 = mix(in3, (.44 * ambient + .17 * lamp * power) * slat, blind);
    }
    // A slight bow across the sheet, with finer ripples on older glass.
    vec2 bend = ((vec2(h1, h3) - .5) * .013 + (p / hs) * .009 * (exposure - .5) + fleck.rg * .012 * close) * (officeRoom ? .35 : 1.);
    vec3 paneNormal = normalize(vec3(bend, 1.)), mir = reflect(-V, paneNormal);
    float fres = mix(officeRoom ? .15 : .095, 1., pow(1. - clamp(dot(V, paneNormal), 0., 1.), 5.));
    gGlass = 1. - frame;
    // Dust catches on the lower seals, more on neglected streets. It cuts the
    // reflected light as well as roughening the surface, never the frame.
    float dust = close * (.3 + .7 * uGrime) * (1. - smoothstep(0., .14, min(edge.x, p.y + hs.y))) * (.6 + fleck.b);
    float seat = .016 * close, glassDepth = d + seat;
    vec3 reflection = across(t * glassDepth, mir, L, glassDepth, eyeDepth);
    // The reflected ray can catch the back of a glazing bar or the far jamb.
    // Reuse the actual sash mask so the return follows even irregular joinery.
    vec2 back = mir.xy / max(mir.z, .025);
    vec2 returned = (t + back) * seat;
    vec2 clearance = hs - abs(p + returned + back * d);
    float escape = smoothstep(-w, w, min(clearance.x, clearance.y));
    if (close > 0.) {
      vec2 through = uv + returned * toUV;
      escape *= 1. - close * sash(layer, through, dx * toUV, dy * toUV).a;
    }
    // When the reveal is too small to trace, keep the average visible area
    // of the pane. Otherwise a deep window turns into a mirror at a slant.
    vec2 visible = max(vec2(0.), 1. - abs(t) * depth / (2. * hs));
    float coverage = mix(visible.x * visible.y, 1., reveal);
    reflection = mix(uHorizon * .038, reflection, escape);
    gGlow += mix(in3, reflection, fres) * gGlass * coverage * (1. - dust * .55) * (1. - .32 * contact * close);
    vec3 pane = vec3(.007, .01, .012) + vec3(.09, .075, .054) * dust;
    base = mix(mix(jamb, pane, coverage), base, frame);
    gRough = mix(mix(.88, .045 + dust * .42, coverage), gRough, frame);
    gSlope = mix(bend, gSlope, frame);
    return true;
  }`

const PAINT = /* glsl */ `
  gSide = vec2(0.); gRough = .85; gMetal = 0.; gSun = 1.; gGlass = 0.; gSlope = vec2(0.); gGlow = vec3(0.);
  {
    float skin = vA.x - 8., seed = vA.y / 255.;
    int sl = int(vA.z + .5);
    vec3 tint = vColor.rgb * vColor.rgb, base = tint;
    // Take derivatives before any lanes diverge at window and jamb edges.
    gDx = dFdx(vFac); gDy = dFdy(vFac);
    vec2 width = abs(gDx) + abs(gDy);
    float w = max(max(width.x, width.y), 1e-4);
    // Eye and sun in the plane of the wall: x along it, y up it, z out of it.
    vec3 Nw = normalize(vNw), Tu = normalize(dFdx(vPos) * gDy.y - dFdy(vPos) * gDx.y);
    Tu *= sign(gDx.x * gDy.y - gDy.x * gDx.y);
    // The packed normal and positions have different precision. Keep the
    // reflection basis orthonormal, especially at grazing angles.
    vec3 Tv = normalize(cross(Nw, Tu)); Tu = cross(Tv, Nw); Tv *= sign(Tv.y + 1e-4);
    vec3 Vw = normalize(cameraPosition - vPos);
    vec3 V = vec3(dot(Vw, Tu), dot(Vw, Tv), dot(Vw, Nw)), L = vec3(dot(uSunDir, Tu), dot(uSunDir, Tv), dot(uSunDir, Nw));
    bool done = false, doorBay = false;
    if (skin < -4.5 && skin > -5.5 && sl == 2) {
      // Opaque strips cut from a shop picture for the raised glazing bars.
      base = texture(uShops, vec3(vFac / vLen.xy, vA.w - ${OPENINGS}. )).rgb;
      gRough = .51;
      done = true;
    } else if (skin < -4.5 && skin > -5.5) {
      vec2 hs = vLen.xy * .5;
      done = opening(vFac - hs, hs, int(vA.w + .5), seed * 97., sl == 1 ? 0. : .05, V, L, w, 0, vLen.xy + 1.2, base);
      if (sl == 1) gRough = max(gRough, .74);
    } else if (skin > -.5 && vB.x > .5) {
      bool shop = skin > 1.5, office = mod(skin, 2.) > .5;
      float len = vLen.x, H = vLen.y, ground = vE.x / 20., bays = vB.x, floors = vB.y;
      vec2 cell = vec2(len / bays, (H - ground) / floors);
      vec2 g = vec2(vFac.x / cell.x, (vFac.y - ground) / cell.y), id = floor(g);
      id = clamp(id, vec2(0.), vec2(bays, floors) - 1.);
      if (ground > .5 && vFac.y < ground) {
        // The glazing sits just behind the projecting joinery.
        vec4 a = openA(int(vB.w + .5));
        float n = max(1., floor(len / a.x + .4)), sw = len / n;
        float k = floor(vFac.x / sw);
        vec2 hs = vec2(min(sw * .5 - .12, a.x * .62), min(a.y, ground - .55) * .5);
        // The trade over the door, worked out as in details/trades.ts
        int front = int(vB.w + .5), fixed_ = uShopTrade[clamp(front - ${OPENINGS}, 0, ${SHOPS - 1})];
        gTrade = fixed_ >= 0 ? fixed_ : (int(vA.y + .5) * 7 + int(k) * 5 + front * 3) % 12;
        if (uDry == 1 && gTrade == 10) gTrade = 4;
        done = opening(vec2(vFac.x - (k + .5) * sw, vFac.y - hs.y - .02), hs, int(vB.w + .5), k + seed * 61., .009, V, L, w, 2, vec2(sw, ground), base);
        if (!done && vFac.y > hs.y * 2.) tint *= .55;
      } else if (vE.y > .5 && id.y < .5 && abs(id.x - vE.y + 1.) < .5) {
        doorBay = true; float back = vE.z > .5 ? vE.z * .002 : .13;
        vec4 a = openA(int(vB.z + .5));
        float k = min(1., min((cell.x - .3) / a.x, (cell.y - .15) / a.y));
        vec2 hs = a.xy * k * .5;
        done = opening(vec2(vFac.x - (id.x + .5) * cell.x, vFac.y - ground - hs.y - .02), hs, int(vB.z + .5), seed * 31., back + .03, V, L, w, 0, cell, base);
      }
      if (!done && !doorBay && vFac.y >= ground) {
        int ol = int(vA.w + .5);
        vec4 a = openA(ol);
        vec2 q = vec2(vFac.x - (id.x + .5) * cell.x, vFac.y - ground - id.y * cell.y);
        if (office) {
          vec2 hs = cell * .5;
          done = opening(vec2(q.x, q.y - hs.y), hs, ol, id.x + id.y * 57. + seed * 133., .02, V, L, w, 1, cell * vec2(1.6, 1.), base);
        } else {
          float k = min(1., min((cell.x - .24) / a.x, (cell.y - .3) / a.y));
          vec2 hs = a.xy * k * .5;
          float free = cell.y - hs.y * 2., sill = a.y > 1.95 ? min(.1, free * .4) : free * .6;
          done = opening(vec2(q.x, q.y - sill - hs.y), hs, ol, id.x + id.y * 57. + seed * 133., vE.z > .5 ? vE.z * .002 : .13, V, L, w, 0, vec2(max(cell.x, 3.2), cell.y), base);
          if (!done) {
            // Mortar at the opening, then the narrow shadow under the sill.
            vec2 outside = abs(q - vec2(0., sill + hs.y)) - hs;
            float joint = 1. - smoothstep(0., .045 + w, length(max(outside, vec2(0.))));
            float below = sill - q.y;
            float under = step(0., below) * (1. - smoothstep(.015, .09 + w, outside.x));
            float lip = under * (1. - smoothstep(.015, .135 + w, below));
            // Water collects at each projecting end. The two tails dry at different rates.
            float flow = texture2D(uNoise, vec2(vFac.x * 1.3, seed + id.y * .37)).g;
            float tail = 1. - smoothstep(.012, .094 + w, abs(outside.x + .025));
            float stain = under * (1. - smoothstep(0., .32 + flow * .83, below)) * (.08 + .27 * tail);
            float detail = 1. - smoothstep(.025, .19, w);
            tint *= 1. - detail * (.19 * joint + .23 * lip + stain * (.38 + uGrime + .42 * uWetness));
          }
        }
      }
    }
    if (gSide != vec2(0.)) {
      gFace = Tu * gSide.x + Tv * gSide.y; gRough = .88;
      base = tint * gDim;
      if (skin > -.5) base *= surfTone(vFac + gSideAt + vec2(seed * 37., 0.), sl);
    }
    if (!done) {
      if (skin < -3.5) {
        base = tint; gRough = skin > -4.5 ? .42 : .7; gMetal = skin > -4.5 ? .55 : 0.;
        base *= .9 + .2 * texture2D(uNoise, vPos.xz * .3 + vPos.y * .2).r;
        if (skin < -7.5) {
          vec2 cell = abs(fract(vFac * 6.) - .5);
          gRough = .07;
          if (sl == 1) base = mix(base, base * 3. + .05, smoothstep(.5 - w * 6., .5, max(cell.x, cell.y)));
          if (sl == 2) { gRough = .4; gGlow = tint * mix(.1, 3.2, uNight); }
        } else if (skin < -6.5) {
          // Sun shines through canvas, which you see from below.
          gRough = .95;
          float seam = abs(fract(vFac.x * 2.6) - .5) * .385;
          if (sl == 1 || sl == 3) base = mix(base, vec3(.78, .74, .64), mix(smoothstep(-w, w, seam - .096), .5, smoothstep(.06, .22, w)));
          vec4 weave = texture2D(uNoise, vFac * vec2(1.3, .44) + seed) - .5;
          base *= .98 + weave.r * .23 + weave.a * .24;
          if (sl >= 2) base *= mix(.62, 1., smoothstep(.008 - w, .008 + w, vFac.y));
          gSlope = weave.rg * .17;
          gGlow = base * max(0., -Nw.y) * .3 * (1. - uNight);
        } else {
          // Powder coat and paint share fine scratches, but not the same gloss.
          vec2 grain = vFac + seed * vec2(9.3, 1.7);
          vec4 marks = surfBump(grain, ${layer('metal-painted')});
          float blemish = max(0., .70 - marks.z);
          base *= 1. - blemish * .76;
          gRough += marks.w * .29 + blemish * .27;
          gSlope = marks.xy * .65;
        }
      } else {
        vec2 p = skin < -2.5 ? vPos.xz : vFac + vec2(seed * 37., 0.);
        vec4 b = surfBump(p, sl);
        base = tint * surfTone(p, sl);
        gRough = clamp(uSurfA[sl].z + b.w * .1, .1, 1.);
        gSlope = b.xy; gSlopeUv = p;
        float broad = texture2D(uNoise, vec2(vFac.x + seed * 91., vFac.y) * .043).r - .5, mid = texture2D(uNoise, vPos.xz * .11 + vPos.y * .13).g - .5;
        base *= 1. + broad * .34 + mid * .14;
        if (skin > -1.5) {
          // Soot under the eaves, splashes above the pavement, faint streaks
          float streak = texture2D(uNoise, vec2(vFac.x * .42 + seed * 17., vFac.y * .021)).g - .5;
          base *= 1. + streak * (.12 + uGrime * .3);
          // Damp climbs from the ground, dust is splashed up by the rain, black streaks run down from the top.
          float foot = smoothstep(.35 + uGrime * 1.5 + broad * 1.6, 0., vHigh - mid * .5);
          base *= mix(1., mix(.8, .5, uGrime), foot);
          base = mix(base, vec3(.2, .16, .115), foot * uGrime * .3);
          float runs = smoothstep(.12, .42, texture2D(uNoise, vec2(vFac.x * .31 + seed * 7., vFac.y * .012 + seed)).r - .42 + streak * .3);
          float drop = smoothstep(2.2 + 5. * hash1(vec2(floor(vFac.x * .8), seed)), 0., vLen.y - vFac.y);
          base *= 1. - runs * drop * uGrime * .62;
          base *= mix(.86, 1., smoothstep(0., .5, vLen.y - vFac.y));
        } else if (skin > -2.5) {
          base *= mix(.82, 1.04, smoothstep(0., 3., vFac.y + broad * 3.));
          base = mix(base, base * vec3(.8, .95, .7), smoothstep(.1, .3, mid + broad * .5) * .5);
        }
      }
    }
    // Runoff and rising damp around masonry, doors and shopfronts. Glass
    // already has a separate reflection; preserve its tint and lit interior.
    if (uWetness > 0. && gGlass < 1.) {
      vec2 drip = texture2D(uNoise, vec2(vFac.x * .63 + seed, vHigh * .045)).rg;
      float splash = 1. - smoothstep(.02, .25 + .64 * drip.y, vHigh);
      float film = uWetness * (1. - gGlass) * saturate(.12 + .48 * drip.x + .6 * splash + .54 * Nw.y);
      base *= 1. - film * (.21 + .27 * gRough);
      gRough = mix(gRough, min(gRough, .18 + .19 * drip.y), film);
    }
    gRough = clamp(gRough, .04, 1.);
    diffuseColor.rgb = base;
  }`

/** Recesses shade themselves even when the shadow atlas is disabled. */
const lights = THREE.ShaderChunk.lights_fragment_begin.replace(/getSunLightInfo\(\s*sunLight,\s*directLight\s*\);/, '$&\n\t\tdirectLight.color *= gSun;')

export const facade = new THREE.MeshStandardMaterial({ vertexColors: true })
facade.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, env, surf, open, { uGrime: grime })
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>
      ${BREEZE}
      attribute vec4 facade, fa, fb, fe; varying vec2 vFac; varying vec3 vPos, vNw; varying float vHigh; flat varying vec4 vLen, vA, vB, vE;`)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + CLOTH)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed += drape;
      vFac = facade.xy; vLen = vec4(facade.zw, 0., 0.); vA = fa; vB = fb; vE = fe; vHigh = transformed.y;
      vPos = (modelMatrix * vec4(transformed, 1.)).xyz; vNw = mat3(modelMatrix) * objectNormal;`)
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\n' + HEAD)
    .replace('#include <color_fragment>', PAINT)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
    .replace('#include <normal_fragment_maps>', 'normal = gSide == vec2(0.) ? surfBend(normal, -vViewPosition, vFac, gSlope) : normalize((viewMatrix * vec4(gFace, 0.)).xyz);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;')
    .replace('#include <lights_fragment_begin>', lights)
    .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += lampLight(vPos, gSide == vec2(0.) ? normalize(vNw) : gFace) * BRDF_Lambert(material.diffuseColor);')
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      float open_ = mix(.5, 1., smoothstep(0., 13., vHigh));
      reflectedLight.indirectDiffuse *= open_;
      // Glass has its own mirror image, see across()
      reflectedLight.indirectSpecular *= 1. - gGlass;`)
    // Tall buildings fade into the sky behind them, which gets bluer with height, not into horizon haze.
    .replace('#include <opaque_fragment>', `gl_FragColor = vec4(outgoingLight, 1.);
      #ifdef USE_FOG
        float dist = length(vViewPosition), up = (vPos.y - cameraPosition.y) / max(dist, .001);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, skyGradient(up), smoothstep(fogNear, fogFar, dist));
      #endif`)
}
facade.customProgramCacheKey = () => 'facade'

/** Three.js geometry from the packed arrays of a FacadeBuilder. */
export function facadeGeometry(f: import('./types').Facades) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(f.position, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(f.normal, 4, true))
  g.setAttribute('color', new THREE.BufferAttribute(f.color, 4, true))
  g.setAttribute('facade', new THREE.BufferAttribute(f.facade, 4))
  g.setAttribute('fa', new THREE.BufferAttribute(f.a, 4))
  g.setAttribute('fb', new THREE.BufferAttribute(f.b, 4))
  g.setAttribute('fe', new THREE.BufferAttribute(f.e, 4))
  g.setIndex(new THREE.BufferAttribute(f.index, 1))
  return g
}
/** The same, cut into parts that share their data but can be left out one by one. */
export function facadeParts(f: import('./types').Facades) {
  const all = facadeGeometry(f)
  return f.parts.map((p) => {
    const g = new THREE.BufferGeometry()
    for (const [k, a] of Object.entries(all.attributes)) g.setAttribute(k, a)
    g.setIndex(all.index)
    g.setDrawRange(p.start, p.count)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.ball[0], p.ball[1], p.ball[2]), p.ball[3])
    g.userData = p
    return g
  })
}
