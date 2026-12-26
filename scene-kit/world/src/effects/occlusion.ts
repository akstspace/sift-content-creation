// Prepend DEPTH. The half-resolution RG pair carries visibility and positive view depth.
export const AO = /* glsl */ `
  uniform vec2 uPx;
  uniform bool uStudio;
  uniform vec4 uFloor;
  uniform float uAoRadius;
  varying vec2 vUv;

  void main() {
    // Sample one actual depth texel per block. Even-sized frames place vUv
    // exactly between texels, where nearest filtering can pick either side.
    vec2 px = .5 * uPx;
    vec2 center = min(gl_FragCoord.xy * 2. + .5, vec2(textureSize(tDepth, 0)) - .5) * px;
    vec3 p = viewAt(center);
    float z = -p.z;
    float fade = 1. - (uStudio ? smoothstep(8., 18., z) : smoothstep(35., 90., z));
    gl_FragColor = vec4(1., z, 0., 1.);
    if (fade <= 0.) return;

    float scale = smoothstep(.6, 6., z);
    float radius = (uStudio ? mix(.18, .55, scale) : mix(.55, 1.9, scale))
                 * clamp(uAoRadius, .2, 3.);
    float pixelWidth = 2. * z * uK.y * px.y;
    float plane = dot(uFloor, vec4(p, 1.));
    bool receiver = uStudio && abs(plane) < .003 + z * .0015;
    vec3 normal = uFloor.xyz;
    if (!receiver) {
      // One-sided tangents avoid crossing a silhouette. Suppress unreliable
      // normals on slivers with no nearby surface along one of the axes.
      vec2 dx = vec2(px.x, 0.), dy = vec2(0., px.y);
      vec3 r = viewAt(center + dx) - p, l = p - viewAt(center - dx);
      vec3 t = viewAt(center + dy) - p, b = p - viewAt(center - dy);
      vec3 x = abs(r.z) < abs(l.z) ? r : l;
      vec3 y = abs(t.z) < abs(b.z) ? t : b;
      fade *= 1. - smoothstep(6., 16., max(abs(x.z), abs(y.z)) / pixelWidth);
      vec3 n = cross(x, y);
      normal = n * inversesqrt(max(dot(n, n), 1.e-30));
      fade *= smoothstep(.035, .18, dot(normal, normalize(-p)));
      if (fade <= 0.) return;
    }

    // Stratified spiral, fixed in screen space. Only the starting angle
    // varies per pixel; advance with a constant golden-angle rotation.
    float phase = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    vec2 dir = vec2(cos(6.2831853 * phase), sin(6.2831853 * phase));
    mat2 turn = mat2(-.7373689, .6754903, -.6754903, -.7373689);
    float reach = min(radius / pixelWidth, .22 / max(px.x, px.y));
    // Keep four close samples around a planted foot or strut. A broad
    // kernel alone tends to see the background between thin supports.
    float contact = min(.085, radius * .52);
    float nearReach = min(reach, contact / pixelWidth);
    float sum = 0., local = 0.;
    for (int i = 0; i < 16; ++i) {
      bool closeTap = i < 4;
      float k = (float(i) - 3.5) / 12.;
      float span = closeTap ? nearReach * (.13 + .18 * float(i)) : reach * (.035 + .84 * k * k);
      vec2 offset = round(dir * max(1., span));
      dir = turn * dir;
      vec2 uv = center + offset * px;
      if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) continue;
      vec3 q = viewAt(uv), delta = q - p;
      float d = length(delta);
      if (d >= radius) continue;
      // Cosine-weighted obscurance. The floor uses absolute world height
      // so quantization at grazing angles cannot tilt its local horizon.
      float h = receiver ? dot(uFloor, vec4(q, 1.)) : dot(normal, delta);
      float cosine = clamp(h / max(d, .00001), 0., 1.);
      float contribution = receiver ? cosine * smoothstep(.001, .006, h)
                                    : max(0., cosine - .045 - .001 * z);
      // A large depth jump at a small projected offset is usually a
      // detached foreground layer. Preserve the known floor contact case.
      float footprint = length(offset) * pixelWidth;
      float limit = .04 * (closeTap ? contact : radius) + 3. * footprint;
      if (!receiver) contribution *= 1. - smoothstep(limit, 2. * limit, abs(delta.z));
      if (closeTap) local += contribution * (1. - smoothstep(.17 * contact, contact, d));
      else sum += contribution * (1. - smoothstep(0., radius, d));
    }
    // Keep the near lobe concentrated on upward-facing receivers. Let
    // the wider kernel take over as contact detail becomes subpixel.
    float ground = smoothstep(.54, .94, dot(normal, uFloor.xyz));
    float shortRange = mix(.17, .42, ground) * smoothstep(.9, 3., nearReach);
    gl_FragColor.r = 1. - fade * min(.85, sum * (receiver ? .20 : .16) + shortRange * local);
  }`

export const AO_BLUR = /* glsl */ `
  uniform sampler2D tMap;
  uniform vec2 uDir;
  varying vec2 vUv;

  void main() {
    vec2 c = texture2D(tMap, vUv).rg;
    float sum = c.r, weight = 1.;
    // Use exact half-resolution texel steps even for odd viewport sizes.
    vec2 stepUV = sign(uDir) / vec2(textureSize(tMap, 0));
    float tolerance = .002 + .006 * c.g;
    for (int side = -1; side <= 1; side += 2) {
      float previous = c.g, continuity = 1.;
      for (int i = 1; i <= 3; ++i) {
        vec2 q = texture2D(tMap, vUv + stepUV * float(side * i)).rg;
        // Compare adjacent depths to follow slopes. Once an edge cuts the
        // kernel, farther taps cannot bleed back across a thin silhouette.
        continuity *= 1. - smoothstep(tolerance, 3. * tolerance, abs(q.g - previous));
        previous = q.g;
        float w = continuity * (i == 1 ? .82 : (i == 2 ? .45 : .16));
        sum += q.r * w;
        weight += w;
      }
    }
    gl_FragColor = vec4(sum / weight, c.g, 0., 1.);
  }`
