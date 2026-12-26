// Resolve by the material of each primitive. A single asset can contain
// glass, painted wood, bare hardware and labels with their own UV maps.
const stone = new Set(['blocks','sandstone','carved','ashlar','rock','brick','slate','megalith','tracery',
  'granite','travertine','pyramid','rose','concrete','maya','plaster'])
const timber = new Set(['table-garden','bench-painted','crate-chest'])
const lacquer = new Set(['lamp-lantern','lamp-lantern-low','utility-box','hydrant-worn','payphone','bench-modular'])
const wool = new Set(['alpaca','llama','sheep'])
const tiles = {
  'tex:flagstone':'masonry', 'tex:aged-lime':'masonry', 'tex:old-cedar':'timber', 'tex:oak-board':'timber',
  'tex:planks-worn':'timber', 'tex:marble':'polished', 'tex:metal-rusty':'alloy', 'tex:leather-brown':'hide',
  'tex:felt-wool':'cloth', 'tex:herringbone':'cloth', 'tex:fur':'fleece', 'tex:short-coat':'hair',
}

function animalPart(id, name) {
  if (/^eyes?/i.test(name) || (id === 'dog-husky' && /^Material\.00[23]$/.test(name)) || (id === 'stag' && name === 'Material.011')) return 'eye'
  if (/^Horns|^Hooves/i.test(name) || (id === 'pig' && name === 'Material')) return 'horn'
  if (/^(Muzzle|Nose|Pink)$/i.test(name) || (name === 'Black' && ['dog','fox'].includes(id)) ||
      (id === 'dog-husky' && name === 'Material.006') || (id === 'stag' && name === 'Material.010')) return 'nose'
  if (id === 'pig') return 'hide'
  if (wool.has(id) && !(id === 'sheep' && name === 'Black')) return 'fleece'
  return 'hair'
}

export function surfaceOf({ id, kind }, name = '', mesh = '') {
  if (kind === 'structure') return tiles[id]
  if (kind === 'animal') return /horn/i.test(mesh) ? 'horn' : animalPart(id, name)
  if (kind === 'landmark') {
    if (stone.has(name)) return 'masonry'
    if (['marble','inlay','smooth','glazed','tiles'].includes(name)) return 'polished'
    if (['metal','gold','patina'].includes(name)) return 'alloy'
    if (name === 'glass') return 'glass'
    if (name === 'wood') return 'timber'
    return 'paint'
  }
  if (kind !== 'model') return undefined
  if (id === 'wine-bottles') return /_glass_/.test(name) ? 'bottle' : /_wine_/.test(name) ? 'glass' : 'label'
  if (/_glass$/.test(name)) return 'glass'
  if (/_bulb$/.test(name)) return 'bulb'
  if (id === 'pot-plant') return /_leaves$/.test(name) ? 'leaf' : 'masonry'
  if (id === 'barrier-concrete') return 'masonry'
  if (id === 'armchair' || id === 'car-covered') return 'cloth'
  if (timber.has(id) || /_timber$/.test(name)) return 'timber'
  if (lacquer.has(id)) return 'paint'
  if (id === 'trash-can-metal') return 'alloy'
  return 'plastic'
}

// The glTF material, including authored normal, opacity and metal/roughness
// maps, remains the base. Coordinates below are metres in the rest pose.
// [macro variation, micro slope, absorption, wet roughness, fibre sheen]
const response = {
  masonry: [.46,.14,.42,.34,0], polished: [.15,.045,.18,.16,0],
  timber: [.26,.08,.29,.26,0], paint: [.15,.047,.16,.21,0], alloy: [.13,.05,.06,.22,0],
  cloth: [.17,.09,.38,.54,.11], plastic: [.12,.045,.09,.2,0], leaf: [.13,.065,.16,.23,.04],
  hair: [.22,.07,.29,.38,.13], fleece: [.28,.095,.34,.51,.17], hide: [.14,.09,.18,.36,.025],
  nose: [.16,.16,.12,.23,0], horn: [.18,.12,.14,.34,0], bottle: [0,.025,0,.065,0],
}

const detail = /* glsl */ `
  // Two oblique projections keep variation continuous around corners. A
  // wider image-space footprint filters out pores before they shimmer.
  vec3 skP = vKitRest;
  vec2 skA = skP.xy + skP.z * vec2(.63,-.71);
  vec2 skB = skP.zy + skP.x * vec2(-.76,.53);
  vec4 skWeather = texture2D(uKitNoise, skA * .12 + uKitShift) + texture2D(uKitNoise, skB * .19 + .37 + uKitShift.yx) - 1.;
  float skClose = 1. - smoothstep(.001, .018, length(fwidth(skP)));
  vec4 skGrain = (texture2D(uKitNoise, skA * 3.2) + texture2D(uKitNoise, skB * 4.7) - 1.) * skClose;
  vec3 skN = normalize(normal * mat3(viewMatrix));
  float skUp = smoothstep(-.36, .86, skN.y);
  float skWet = clamp(uKitWet, 0., 1.) * (.28 + .72 * skUp) * clamp(.82 + skWeather.b, .15, 1.);
  float skMask = 1. - .82 * metalnessFactor;
  #ifdef KIT_COAT_MASK
    skMask *= kitCoatMask;
  #endif
  float skTexture = skWeather.r + .43 * skWeather.g + .55 * skGrain.a;
  // Intact varnish takes up less water than the worn finish beneath it.
  float skAbsorb = skMask * skWet * uKitResponse.z * mix(.43, 1., roughnessFactor);
  diffuseColor.rgb *= max(.4, 1. + skTexture * uKitResponse.x * skMask) * (1. - skAbsorb);
  roughnessFactor = clamp(roughnessFactor + (.11 * skWeather.a + .12 * skGrain.b) * smoothstep(.08,.38,roughnessFactor) * skMask, .04, 1.);
  roughnessFactor = mix(roughnessFactor, min(roughnessFactor, uKitResponse.w), skWet);
  // Carry the bind-space grain through skinning and nonuniform transforms
  // using the current view-space tangent frame, including mirrored sides.
  vec3 skDx = dFdx(-vViewPosition), skDy = dFdy(-vViewPosition);
  vec3 skX = cross(skDy, normal), skY = cross(normal, skDx);
  vec3 skSlope = vec3(skGrain.rg, skGrain.b);
  vec3 skTilt = skX * dot(dFdx(skP), skSlope) + skY * dot(dFdy(skP), skSlope);
  float skArea = dot(skDx, skX);
  float skBend = uKitResponse.y * (.22 + .78 * skMask) * (1. - .61 * skWet) * sign(skArea) / max(abs(skArea), 1e-10);
  normal = normalize(normal + skTilt * skBend / max(1., length(skTilt) * abs(skBend) * 4.));
  // Only rough, fibrous regions return this soft grazing light. Keep the
  // exposed fittings in a scanned fabric/wood assembly crisp.
  float skEdge = 1. - saturate(dot(normal, normalize(vViewPosition)));
  float skFuzz = uKitSheen * skEdge * skEdge * skMask * smoothstep(.33,.73,roughnessFactor) * (1. - skWet);
  diffuseColor.rgb += skFuzz * sqrt(max(vec3(.002), diffuseColor.rgb));
`

const maps = ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap','alphaMap']

/** Prepare one library import while it still has the original material names.
 * One cached texture can be shared by many meshes; installed hooks must stay
 * local to this instance. Never infer a finish on a user's external file. */
export function prepareSurfaces(scene, asset, metres, inputs, seed = 0) {
  const shift = [(seed * .754877666) % 1, (seed * .569840296) % 1]
  scene.traverse(mesh => {
    if (!mesh.isMesh) return
    // Called on the detached glTF root. Freeze the complete bind transform
    // before parenting, so meshes agree through animation and across seams.
    const bind = mesh.matrixWorld.clone()
    const finish = original => {
      const family = surfaceOf(asset, original.name, mesh.name)
      if (!family || !original.isMeshStandardMaterial) return original
      const mat = original.clone()
      for (const field of maps) {
        const map = mat[field]
        if (map && map.anisotropy < inputs.anisotropy) {
          map.anisotropy = inputs.anisotropy
          map.needsUpdate = true
        }
      }
      if (family === 'glass' && asset.kind === 'model' && asset.id.startsWith('lamp-lantern')) {
        // These panes were exported as BLEND with RGB-only JPEGs. Use a
        // thin dielectric with view-dependent opacity so the bulb remains
        // visible, and keep the original maps for dust and microrelief.
        mat.userData.kitThinGlass = true
        mat.transparent = true; mat.depthWrite = false
        mat.metalness = 0; mat.roughness = .24
        mat.customProgramCacheKey = () => 'kit-lantern-glass:1'
        mat.onBeforeCompile = shader => {
          shader.uniforms.uKitWet = inputs.wetness
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uKitWet;')
            .replace('#include <opaque_fragment>', `
              float slant = 1. - saturate(abs(dot(normal, geometryViewDir)));
              vec3 glassLight = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
              float gleam = dot(glassLight,vec3(.21,.72,.07));
              diffuseColor.a *= clamp(.14 + .07*uKitWet + .69*pow(slant,4.) + .42*gleam,.1,.94);
              #include <opaque_fragment>`)
        }
        return mat
      }
      if (family === 'eye') {
        mat.roughness = /white|\.003$/i.test(mat.name) ? .26 : .155
        mat.color.multiplyScalar(/white|\.003$/i.test(mat.name) ? .73 : 1)
      } else if (family === 'nose') mat.roughness = .39
      else if (family === 'horn') mat.roughness = .64
      else if (family === 'glass' && asset.kind === 'landmark') mat.metalness = .12
      const profile = response[family]
      const key = mat.customProgramCacheKey()
      const variant = profile ? 'surface' : family === 'bulb' ? 'bulb' : 'clear'
      if (variant === 'clear') return mat
      mat.customProgramCacheKey = () => `${key}|kit:${variant}:1`
      mat.onBeforeCompile = shader => {
        if (variant === 'bulb') {
          shader.uniforms.uKitNight = inputs.night
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uKitNight;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(5.,2.85,1.08) * smoothstep(.13,.74,uKitNight);')
          return
        }
        Object.assign(shader.uniforms, {
          uKitNoise: inputs.noise, uKitWet: inputs.wetness,
          uKitBind: { value:bind }, uKitMetres:{ value:metres }, uKitShift:{ value:shift },
          uKitResponse: { value: profile.slice(0,4) }, uKitSheen: { value: profile[4] },
        })
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform mat4 uKitBind; uniform float uKitMetres; varying vec3 vKitRest;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitRest = (uKitBind * vec4(position,1.)).xyz * uKitMetres;')
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D uKitNoise; uniform float uKitWet, uKitSheen;
            uniform vec2 uKitShift; uniform vec4 uKitResponse; varying vec3 vKitRest;`)
          .replace('#include <lights_physical_fragment>', `// KIT_FINISH\n${detail}\n#include <lights_physical_fragment>`)
      }
      return mat
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(finish) : finish(mesh.material)
  })
}
