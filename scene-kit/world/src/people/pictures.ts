import * as THREE from 'three'
import skinUrl from '../textures/portrait/skin.webp?inline'
import irisUrl from '../textures/portrait/iris.webp?inline'
import { PICS } from './shape'
import { bodyOf, CLOTHES, HEADS, PLAIN } from './wardrobe'
import { pictureUrl } from '../textures/load'

const files = import.meta.glob('../textures/people/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>
const panels = import.meta.glob('../textures/portrait/detail/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>
const eyelids = import.meta.glob('../textures/portrait/lids/*.webp', { eager: true, query: '?inline', import: 'default' }) as Record<string, string>

// The fourth channel is a dye mask. Premultiplication loses the colour of
// individual hairs, eyelashes and nostrils wherever that mask reaches zero.
async function chart(url: string, image: (url: string) => Promise<HTMLImageElement>) {
  if (typeof createImageBitmap === 'undefined') return image(url)
  const blob = await (await fetch(pictureUrl(url))).blob()
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
}

/** Brightness in full size and one byte, colour and two masks in half size: a third of what plain pictures take, and nobody sees the difference. */
class Halves {
  readonly y: THREE.WebGLArrayRenderTarget; readonly c: THREE.WebGLArrayRenderTarget
  readonly have: string[]
  constructor(readonly w: number, readonly h: number, readonly layers: number) {
    const o = { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true } as const
    this.y = new THREE.WebGLArrayRenderTarget(w, h, layers, { ...o, format: THREE.RedFormat, anisotropy: 8 })
    this.c = new THREE.WebGLArrayRenderTarget(w >> 1, h >> 1, layers, { ...o, anisotropy: 2 })
    this.have = Array.from({ length: layers }, () => '')
  }
  get bytes() { return ((this.w * this.h + (this.w >> 1) * (this.h >> 1) * 4) * this.layers * 4) / 3 }
  dispose() { this.y.dispose(); this.c.dispose() }
}

/** Pictures of the heads and of the clothes of everybody who may turn up here. */
export class Pics {
  private heads: Halves; private clothes: Halves
  private pores = new THREE.Texture<HTMLImageElement>(); private iris = new THREE.Texture<HTMLImageElement>()
  private details?: Promise<void>
  readonly uniforms: Record<string, { value: unknown }>
  constructor(heads: number, clothes: number, scale: number) {
    const s = (v: number) => Math.round((v * scale) / 2) * 2, [hw, hh] = PICS.head, [cw, ch] = PICS.cloth
    // Film cameras resolve details below the old 512 px street texture limit.
    const film = typeof location !== 'undefined' && new URLSearchParams(location.search).has('film')
    const density = scale < .75 ? .8 : film ? 2 : 1
    this.heads = new Halves(s(hw * density), s(hh * density), heads); this.clothes = new Halves(s(cw), s(ch), clothes)
    this.pores.wrapS = this.pores.wrapT = THREE.RepeatWrapping
    this.iris.colorSpace = THREE.SRGBColorSpace
    for (const t of [this.pores, this.iris]) { t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4 }
    this.uniforms = { uPores: { value: this.pores }, uIris: { value: this.iris }, uHeadY: { value: this.heads.y.texture }, uHeadC: { value: this.heads.c.texture }, uClothY: { value: this.clothes.y.texture }, uClothC: { value: this.clothes.c.texture } }
  }
  get bytes() { return this.heads.bytes + this.clothes.bytes + [this.pores, this.iris].reduce((n, t) => n + (t.image ? t.image.width * t.image.height * 16 / 3 : 0), 0) }
  /** Layer i shows heads[i], clothes[i]. What is there already stays. */
  async load(gl: THREE.WebGLRenderer, heads: string[], clothes: string[], image: (url: string) => Promise<HTMLImageElement>, wanted: () => boolean) {
    this.details ??= Promise.all([image(skinUrl), image(irisUrl)]).then(([skin, iris]) => {
      this.pores.image = skin; this.iris.image = iris
      this.pores.needsUpdate = this.iris.needsUpdate = true
    })
    await this.details
    if (!wanted()) return
    for (const [stack, names, kind] of [[this.heads, heads, 'head'], [this.clothes, clothes, 'cloth']] as const) {
      const todo = names.map((n, l) => ({ n, l })).filter(({ n, l }) => l < stack.layers && stack.have[l] !== n)
      const imgs = await Promise.all(todo.map(({ n }) => {
        const pic = kind === 'head' ? HEADS[n].pic : CLOTHES[n].pic
        const url = files[`../textures/people/${pic}-${kind}.webp`]
        return Promise.all([kind === 'head' ? chart(url, image) : image(url),
          kind === 'head' ? image(panels[`../textures/portrait/detail/${pic}.webp`]) : undefined,
          kind === 'head' ? image(eyelids[`../textures/portrait/lids/${pic}.webp`]) : undefined])
      }))
      try {
        if (!wanted()) return
        this.paint(gl, stack, todo.map(({ n, l }, i) => {
          const head = kind === 'head', h = HEADS[n]
          const set = head ? { ...h.paint, shave: h.skull ? 2 : h.paint?.shave } : { ...CLOTHES[n].paint, skin: CLOTHES[n].skin }
          return { img: imgs[i][0], panel: imgs[i][1], lids: imgs[i][2], layer: l, set, head, chart: head ? h.pic : CLOTHES[n].pic }
        }))
      } finally {
        for (const [img] of imgs) if ('close' in img) img.close()
      }
      for (const { n, l } of todo) stack.have[l] = n
    }
  }
  private paint(gl: THREE.WebGLRenderer, stack: Halves, jobs: { img: HTMLImageElement | ImageBitmap; panel?: HTMLImageElement; lids?: HTMLImageElement; layer: number; set: Paint; head: boolean; chart: string }[]) {
    if (!jobs.length) return
    const was = gl.getRenderTarget(), auto = gl.autoClear
    gl.autoClear = false
    const picture = (img: HTMLImageElement | ImageBitmap) => { const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.flipY = false; t.needsUpdate = true; return t }
    const pics = jobs.map(({ img }) => picture(img)), detail = jobs.map(({ panel }) => panel && picture(panel)), margins = jobs.map(({ lids }) => lids && picture(lids))
    for (const [k, rt] of [stack.y, stack.c].entries()) {
      rt.texture.generateMipmaps = false
      jobs.forEach(({ layer, set, head, chart }, i) => {
        const u = copy.uniforms
        u.map.value = pics[i]; u.uPart.value = k; u.uHead.value = head ? 1 : 0; u.uSize.value.set(...(head ? PICS.head : PICS.cloth))
        u.uRelief.value = detail[i] ?? pics[i]
        u.uMargins.value = margins[i] ?? pics[i]
        u.uWrap.value = chart === 'woman-hijab'
        u.uHelmet.value = chart === 'man-worker'
        u.uEar.value = !!(head && bodyOf(chart).ear)
        u.uTail.value = !!(head && bodyOf(chart).extra?.kind === 'tail')
        u.uCleanJaw.value = head && !['man-worker','man-casual','man-polo','man-coat','man-tourist','man-shirt','woman-hijab'].includes(chart)
        u.uOpenShirt.value = !head && chart === 'man-casual'
        u.uCrew.value = !head && chart === 'woman-jogger'
        u.uMend.value = set.mendSleeve ? 1 : 0
        u.uSkin.value.set(...(set.skin ?? [0.6, 0.3, 0.2])); u.uShave.value = set.shave ?? 0; u.uMono.value.set(...(set.mono ?? [0, 0])); u.uKeep.value.set(...(set.keep ?? [0, 0, 0])); u.uQuilt.value = set.quilt ?? 0; u.uFlat.value.set(...(set.flat ?? [0, 0])); u.uMake.value.set(...(set.make ?? [0, 0, 0, 0]))
        if (i === jobs.length - 1) rt.texture.generateMipmaps = true
        gl.setRenderTarget(rt, layer)
        gl.render(quad, flat)
      })
    }
    for (const t of [...pics, ...detail, ...margins]) t?.dispose()
    copy.uniforms.map.value = copy.uniforms.uRelief.value = copy.uniforms.uMargins.value = null
    gl.setRenderTarget(was)
    gl.autoClear = auto
  }
  dispose() { this.heads.dispose(); this.clothes.dispose(); this.pores.dispose(); this.iris.dispose() }
}

export interface Paint {
  mendSleeve?: boolean
  /** share of the hair that is shaved off; 2 removes a baked hat */ shave?: number
  /** linear colour of the skin in the picture */ skin?: number[]
  /** Take the colour out of the pictured cloth but keep its folds, above and below the waist, so that it can be dyed any colour. Average brightness of both, linear. */ mono?: number[]
  /** Leave what differs in colour from this, borders and prints, as it is */ keep?: number[]
  /** Paint plain cloth over the picture above, below the waist */ flat?: number[]
  /** Seams of a quilted jacket per height of the chart of the torso */ quilt?: number
  /** zip or button band down the front, pleats of a skirt (how many round it), cloth drawn over one shoulder, share of long falling folds */ make?: number[]
}
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
quad.frustumCulled = false
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
/** Clothes without a picture of their own are painted here: folds, seams, zips and pockets of plain cloth. The height of the folds becomes brightness. */
const copy = new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, uPart: { value: 0 }, uHead: { value: 0 }, uQuilt: { value: 0 }, uShave: { value: 0 }, uSkin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uMono: { value: new THREE.Vector2() }, uFlat: { value: new THREE.Vector2() }, uKeep: { value: new THREE.Vector3() }, uMake: { value: new THREE.Vector4() } },
  depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  // Rendered as is: row 0 of the target is the top of the picture, the way shape.ts lays out its texture coordinates.
  fragmentShader: /* glsl */ `
    uniform sampler2D map, uRelief, uMargins; uniform float uPart, uHead, uShave, uQuilt, uMend; uniform vec3 uSkin, uKeep; uniform vec2 uSize, uMono, uFlat; uniform vec4 uMake; uniform bool uWrap, uHelmet, uEar, uTail, uOpenShirt, uCrew, uCleanJaw; varying vec2 vUv;
    vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
    vec3 gam(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
    float line(float d, float w) { return 1. - smoothstep(w * .5, w * .5 + 1.2, abs(d)); }
    /** Ridges with soft flanks, the way cloth falls */
    float ridge(vec2 p) { float n = noise(p) * .65 + noise(p * vec2(2.1, 1.3) + 7.) * .35; return 1. - abs(n * 2. - 1.) * 1.6; }
    /** Down jacket: bright where a tube bulges to the sky, puckered along the seams */
    float tubes(float v, float u, float round1) {
      float q = v * uQuilt, f = fract(q), e = min(f, 1. - f); float h = .2 * (1. - f) - .1 - .5 * exp(-e * 16.) - .12 * exp(-(1. - f) * 6.);
      return h + .3 * (noise(vec2(u * 46. * round1 + floor(q) * 5., f * 1.6)) - .5) * exp(-e * 5.) + .08 * (noise(vec2(u * 16. * round1, q * 2.)) - .5);
    }
    /** Brightness of plain cloth at a place of the picture, 1 is even */
    float cloth(vec2 px, bool upper) {
      float h = 0.;
      if (px.x < 640.) {
        float u = (px.x - 6.) / 628., v = (px.y - 6.) / 628., c = u - .5, down = smoothstep(.2, .95, v);
        if (uMake.z > .5) {
          // Drawn from the left shoulder to the right hip, the end thrown over the arm.
          float d = c * .9 + v * .75, e = v - c; h = .3 * ridge(vec2(d * 34. + noise(vec2(e * 5., d * 8.)) * 1.2, e * 2.6)) + .1 * noise(vec2(d * 90., e * 6.)) - .2;
          float lap = c * .8 + (v - .3); h -= .35 * line(lap * 628., 3.) * step(v, .62); h -= .12 * smoothstep(0., .05, lap) * (1. - smoothstep(.05, .1, lap));
          h += .16 * (ridge(vec2(u * 30., v * 2.)) - .4) * smoothstep(.55, .8, v);
        } else if (!upper && uMake.y > .5) {
          // Knife pleats: each lies in the shade of the next.
          float q = u * uMake.y, f = fract(q); h = .16 * (f - .5) - .5 * (1. - smoothstep(.0, .1, f)) - .05 * noise(vec2(q * 7., v * 9.)); h *= smoothstep(.6, .72, v) * .8 + .2;
        } else {
          float fall = uMake.w;
          h = mix(.13, .24 * down, fall) * (ridge(vec2(u * mix(13., 40., fall) + noise(vec2(v * 4., u * 9.)) * 1.5, v * mix(9., 1.6, fall))) - .35);
          h += .07 * (noise(vec2(u * 45. + v * 20., v * 30.)) - .5) * (1. - fall * .6);
          // Drag lines from the arm pits, a crumpled waist.
          if (upper) h += .12 * exp(-pow((v - .3) / .12, 2.)) * smoothstep(.05, .2, abs(c)) * (ridge(vec2(v * 26. + abs(c) * 18., abs(c) * 5.)) - .4) * (1. - fall);
        }
        if (upper && uQuilt > 0.) h = tubes(v, u, 1.);
        if (upper && uMake.x > .5 && v < .585) {
          float x = c * 628.;
          if (uMake.x < 1.5) { h -= .55 * line(x, 3.) - .18 * line(abs(x) - 3.5, 1.5) + .25 * line(abs(x) - 17., 1.2); }
          else { h -= .22 * line(x - 13., 1.5) + .1 * line(x + 13., 1.); vec2 b = vec2(x, (fract(v * 8.5) - .5) / 8.5 * 628.); float r = length(b); h += .3 * (1. - smoothstep(3.2, 4.2, r)) - .4 * (1. - smoothstep(0., 1.3, abs(r - 4.4))); }
          // Pockets, a yoke, the hem.
          vec2 p = vec2(abs(c) - .14 - (v - .47) * .22, v - .47); h -= .32 * line(p.x * 628., 2.) * step(abs(p.y), .055);
          h -= .14 * line((v - .555) * 628., 1.4) * step(uMake.w, .5);
        }
      } else if (px.x >= 864. && px.y < 320.) {
        float u = (px.x - 870.) / 148., v = (px.y - 6.) / 308.;
        h = .15 * (ridge(vec2(v * 11. + sin(u * 6.28) * 1.3, u * 3.)) - .4) * (.45 + exp(-pow((v - .56) / .14, 2.)) + .7 * smoothstep(.75, .95, v)) + .06 * (noise(vec2(u * 14., v * 40.)) - .5);
        if (uQuilt > 0.) h = tubes(v * .6, u, .4);
        h -= .2 * line((v - .93) * 308., 1.4) * (1. - uMake.z);
        if (uMake.z > .5) h = .24 * (ridge(vec2(u * 9. + v * 7., v * 4.)) - .4);
      } else if (px.x < 864. && px.y < 448.) {
        float u = (px.x - 646.) / 212., v = (px.y - 6.) / 436.;
        h = .13 * (ridge(vec2(u * 7. + v * 5., v * 7.)) - .4) + .05 * (noise(vec2(u * 20., v * 40.)) - .5);
      }
      return 1. + h;
    }
    void main() {
      vec4 t = texture2D(map, vUv); vec2 px = vUv * uSize;
      float exposed = -1.;
      if (uHead > .5) {
        // The hair matte can include dark freckles, nostrils and the lip seam.
        // Keep dye off the central lower face, preserving beards farther out.
        float lips = 1. - smoothstep(.83, 1., length((px - vec2(320., 388.)) / vec2(89., 20.)));
        // Restore the centre from either side if the matte was encoded as
        // transparent black. Both samples stay on the same row of the seam.
        float repair = (1. - smoothstep(5., 12., abs(px.x - 320.))) * lips * (1. - smoothstep(.12, .32, t.r));
        vec2 shift = vec2(13. / uSize.x, 0.);
        t.rgb = mix(t.rgb, .5 * (texture2D(map, vUv - shift).rgb + texture2D(map, vUv + shift).rgb), repair);
        t.a = max(t.a, .5 * lips);
        // Registered high-frequency detail from neutral poses. Preserve the
        // character's own colour, marks, eyes and hair. Exclude both eyelids.
        vec2 face = vec2(px.x - 320., px.y);
        // Keep facial shadows and brow detail independent of scalp dye. The
        // original mask also flags lashes, nose apertures and small freckles.
        float orbital = smoothstep(131.,157.,face.y)*(1.-smoothstep(256.,280.,face.y))*(1.-smoothstep(113.,153.,abs(face.x)));
        float nose = smoothstep(248.,277.,face.y)*(1.-smoothstep(336.,353.,face.y))*(1.-smoothstep(35.,58.,abs(face.x)));
        float browTone = 1.-smoothstep(145.,191.,face.y);
        t.a = max(t.a, max(orbital * (.46-.12*browTone), nose*.5));
        // The chin shadow in the original mask is often encoded as hair.
        // Continue skin over it on clean-shaven heads; live lighting supplies
        // the occlusion as the head lifts. Preserve actual sideburns and hair.
        if (uCleanJaw && face.y > 423. && face.y < 544.) {
          // On the outer jaw the photographed shadow runs up towards both
          // lobes. Reach the whole dark band without flattening the chin.
          float sideJaw = smoothstep(90.,138.,abs(face.x));
          float jaw = smoothstep(428.-5.*sideJaw,457.-12.*sideJaw,face.y)*(1.-smoothstep(186.,207.,abs(face.x)));
          vec3 tone = textureLod(map,vec2(320.+.75*face.x,425.)/uSize,2.).rgb;
          t = mix(t,vec4(tone*(.94+.07*(noise(px*.27)-.5)),.5),jaw);
          t.a = max(t.a,.5*smoothstep(423.,437.,face.y)*(1.-smoothstep(184.,201.,abs(face.x))));
        }
        if (!uHelmet && !uWrap && face.y < 172.) {
          float border = textureLod(map,vUv,2.1).a;
          float feather = 1. - smoothstep(112.,172.,face.y);
          t.a = mix(t.a,border,.76*feather);
        }
        // On charts with a separate sculpted ear, remove the stretched second
        // ear from the temple. Continue hair above the lobe and skin below it.
        float side = sign(face.x), across = 320. - abs(face.x);
        if (uEar && across > 89. && across < 132. && face.y > 237. && face.y < 450.) {
          float lobe = smoothstep(328.,399.,face.y);
          float edge = 119. + 12.*lobe;
          float band = smoothstep(90.,96.,across) * (1.-smoothstep(111.+11.*lobe,edge,across));
          float earPatch = band * smoothstep(237.,262.,face.y) * (1. - smoothstep(428.,449.,face.y));
          vec4 rear = texture2D(map, vec2(320. + side * (230. + .35*(across-90.)),face.y) / uSize);
          vec4 front = texture2D(map, vec2(320. + side * (190. + .44*(across-127.)),face.y) / uSize);
          if (uCleanJaw) {
            // Ease the mirrored cheek into the adjacent temple on the same
            // row. Match skin to skin; retain the sideburn and its dye mask.
            vec4 temple = textureLod(map,vec2(320. + side*(320. - edge - 3.),face.y)/uSize,1.);
            front.rgb = mix(front.rgb,temple.rgb,.62*smoothstep(.22,.45,min(front.a,temple.a)));
          }
          if (uHelmet) {
            // End sideburns at the cheek. Below the lobule, continue the neck
            // from behind the ear, keeping the texture frequency unchanged.
            float neck = smoothstep(357.,401.,face.y);
            vec4 nape = texture2D(map,vec2(320.+side*(241.+.43*(across-91.)),max(440.,face.y+44.))/uSize);
            front = mix(front, nape, neck);
          }
          t = mix(t, mix(rear,front,smoothstep(98.-6.*lobe,116.-7.*lobe,across)),earPatch);
        } else if (uEar && !uHelmet && px.x < 80. && px.y >= 544.) {
          // Only the perimeter of the separate ear island catches stray scalp
          // pixels. Ease it towards this face's temple, leaving the bowl intact.
          float rim = smoothstep(.76,1.04,length((px-vec2(40.,592.))/vec2(31.,39.)));
          vec4 temple = textureLod(map,vec2(164.,310.)/uSize,3.);
          float fringe = 1. - smoothstep(.15,.43,t.a);
          t.rgb = mix(t.rgb,temple.rgb*vec3(.99,.96,.94),rim*(.34+.5*fringe)*smoothstep(.25,.45,temple.a));
        }
        if (uTail && px.y >= 544. && px.x > 88.) {
          // The ponytail occupies its own horizontal strip. Give the strands
          // a continuous direction and remove the baked blue clothing patch.
          float lock = px.y + 2.8 * sin(px.x * .021 + px.y*.065);
          float streak = .38 * noise(vec2(px.x*.013,lock*.54)) + .17 * noise(vec2(px.x*.03,lock*1.41));
          t = vec4(vec3(.365,.24,.167) * (.62 + streak + .35*noise(vec2(px.x*.006,lock*.22))),.05);
        }
        vec2 sampleUV = (px - vec2(160., 32.)) / vec2(320., 448.);
        float detail = texture2D(uRelief, sampleUV).r - .50196;
        if (uWrap && face.y < 544.) {
          // Separate the pale fabric from the eyebrows and dark opening.
          float border = 99. + 62.*smoothstep(76.,146.,abs(face.x));
          float width = 142. + 25.*smoothstep(168.,335.,face.y) - 35.*smoothstep(346.,460.,face.y);
          float edge = max(max(border-face.y,abs(face.x)-width),face.y-456. + 28.*pow(abs(face.x)/140.,4.));
          float cloth = smoothstep(-3.,3.,edge);
          float seam = (1.-smoothstep(1.,8.,abs(face.y-border))) * (1.-smoothstep(79.,119.,abs(face.x)));
          t.rgb = mix(t.rgb, vec3(.79,.74,.68), .83*seam);
          // A colour-based matte drops every shadowed fold in the wrap.
          // The silhouette is fixed in chart space, even around the nape.
          float ripple = sin(.084*face.x + .028*face.y + 1.4*noise(px*.024));
          t.rgb = mix(t.rgb, vec3(dot(t.rgb,vec3(.3,.6,.1))) * vec3(1.04,1.,.96) * (.99+.038*ripple),cloth);
          t.a = mix(.5, .06, cloth);
        }
        float cheeks = (1. - smoothstep(120., 151., abs(face.x))) * smoothstep(106., 131., face.y) * (1. - smoothstep(435., 470., face.y));
        float weight = cheeks * smoothstep(.27, .45, t.a);
        if (uHelmet) weight *= smoothstep(199.,218.,face.y);
        t.rgb *= 1. + clamp(detail, -.33, .29) * weight * (.51 + .1 * lips);
        if (uShave > 0. && px.y < 544.) {
          // Sample this actor's complexion, then feather down to the brow and
          // around the temples. The source helmet has no usable hair matte.
          bool helmet = uShave > 1.;
          vec3 tone = textureLod(map, (helmet ? vec2(320.,193.) : vec2(320.,142.)) / uSize, 3.).rgb;
          float rear = smoothstep(105.,202.,abs(face.x));
          float line = mix(helmet ? 181. + 13.*smoothstep(80.,128.,abs(face.x)) : 120., 391., rear * rear);
          float fade = helmet ? 15. : 32.;
          float hair = 1. - smoothstep(line - fade, line + fade, px.y);
          // In profile the old hard hat's strap extends down the nape, well
          // below the sideburns. Blend it out into this same scalp sample.
          if (helmet) hair = max(hair, smoothstep(189.,230.,abs(face.x)) * (1. - smoothstep(449.,508.,px.y)));
          if (helmet) hair = max(hair, smoothstep(105.,139.,abs(face.x)) * (1.-smoothstep(325.,386.,px.y)) * smoothstep(.72,.93,t.b));
          vec3 bare = tone * (.966 + .028 * noise(px * .18) - .07*rear) - .018 * hash(floor(px * .7));
          if (helmet) bare *= 1. + .33*detail*smoothstep(31.,65.,face.y)*(1.-smoothstep(138.,151.,face.y))*(1.-rear);
          if (uShave < 1.) bare *= .94 + .04 * noise(px * .65);
          t.rgb = mix(t.rgb, bare, hair); t.a = mix(t.a, .46, hair);
        }
        if (uHelmet) {
          float x = abs(face.x), y = face.y;
          vec3 complexion = textureLod(map,vec2(320.,193.)/uSize,3.).rgb;
          if (y > 140. && y < 283. && x < 198.) {
            // Both variants share the same compressed, hat-stained forehead.
            // Continue clean skin up from the temple and bridge of the nose.
            float tail = smoothstep(78.,116.,x);
            // A second, stretched brow and outer lash extend well beyond the
            // moving lids. Replace this region down to the cheekbone too.
            float temple = smoothstep(77.,105.,x)*(1.-smoothstep(141.,172.,x));
            float bottom = 188. + 13.*tail + 43.*temple;
            float forehead = smoothstep(140.,151.,y)*(1.-smoothstep(bottom,bottom+16.+19.*temple,y))*(1.-smoothstep(155.,190.,x));
            vec3 cheek = textureLod(map,vec2(320.+side*(111.+.19*x),278.)/uSize,3.).rgb;
            vec3 base = mix(complexion,cheek,smoothstep(31.,143.,x)*smoothstep(156.,246.,y));
            float hollow = (1.-smoothstep(.42,1.3,length((vec2(x,y)-vec2(61.,216.))/vec2(59.,37.))));
            base *= .976 - .16*hollow + .046*(noise(px*.48)-.5);
            base *= 1. + .45*detail*smoothstep(200.,221.,y);
            if (uShave == 0.) base *= .8 + .2*smoothstep(148.,173.,y);
            // Remap the registered hairs along a shallow arch. Only dark
            // strands within the brow contribute pigment; discard the broad
            // triangular shadow and the bright halo in the relief panel.
            float arch = smoothstep(20.,88.,x);
            // Rows just above 174 cover more than twice as much skin as
            // those below it. Keep a tapered, low arch over that boundary.
            float d = y - (182. - 6.*arch + 11.*tail + .85*side);
            float src = 183. - 18.*arch + 17.*tail + 1.48*d;
            float fibre = textureLod(uRelief,vec2(sampleUV.x,(src-32.)/448.),0.).r;
            float brow = smoothstep(13.,31.,x)*(1.-smoothstep(88.,121.,x))*(1.-smoothstep(4.,11.-4.*tail,abs(d)));
            float ink = brow * (.21 + .68*(1.-smoothstep(.01,.47,fibre)));
            t = mix(t,vec4(mix(base,vec3(.164,.112,.098),ink),.5),forehead);
          }
          if (uShave == 0. && y > 135. && y < 448.) {
            // Carry the brim continuously into the shell. Below its rear
            // edge replace the photographed grey buckle with adjacent hair.
            float lip = 150. + 33.*smoothstep(123.,213.,x);
            float rim = smoothstep(135.,145.,y)*(1.-smoothstep(lip-2.,lip+1.,y))*(1.-smoothstep(198.,214.,x));
            t = mix(t,vec4(vec3(.935,.926,.918)*(1.-.24*smoothstep(lip-6.,lip,y)),0.),rim);
            float edge = 209. + .31*max(y-181.,0.) + 26.*smoothstep(303.,380.,y);
            float back = smoothstep(221.,237.,x)*smoothstep(231.,264.,y)*(1.-smoothstep(425.,454.,y));
            float under = max(smoothstep(377.,387.,y),1.-smoothstep(edge-3.,edge+1.,x));
            float tuft = noise(vec2(x*.34+.13*y,y*.104)) + .6*noise(vec2(x*.88,y*.22));
            vec3 shortHair = vec3(.258,.166,.137)*(.52+.63*tuft);
            float fade = smoothstep(366.,432.,y + 10.*tuft - 6.*sin(x*.14));
            vec4 hair = mix(vec4(shortHair,.1),vec4(complexion*.82,.5),fade);
            t = mix(t,hair,back*under);
          }
          if (y >= 544. && px.x < 80.) {
            // The separate ear island includes a sliver of scalp hair along
            // the helix. Match the root to the temple, retaining inner folds.
            float outer = smoothstep(.63,1.,length((px-vec2(37.,594.))/vec2(32.,39.)));
            float fringe = max(outer*.64,1.-smoothstep(.15,.43,t.a));
            t.rgb = mix(t.rgb,complexion*.94,fringe);
            t.a = .5;
          }
        }
      }
      if (uHead < .5) {
        // The crew-neck photo crops the opening at a vertical edge on both
        // shoulders. Continue the curved binding up to the back of the neck.
        if (uCrew && px.x < 640. && px.y < 48.) {
          float side = abs(px.x - 320.);
          float rim = mix(33., 8., smoothstep(0.,260.,side));
          vec4 knit = texture2D(map,vec2(px.x, 36.+.45*(px.y-rim))/uSize);
          knit.a = 1.;
          knit.rgb *= .97 + .028*sin(3.1*px.x) - .13*(1.-smoothstep(.3,1.9,abs(px.y-rim-6.)));
          vec4 skin = texture2D(map,vec2(clamp(px.x,146.,494.),10.)/uSize);
          exposed = 1.-smoothstep(rim-1.25,rim+1.25,px.y);
          t = mix(mix(knit,skin,exposed),t,smoothstep(max(rim+7.,32.),48.,px.y));
        }
        // Occlusion in the original open-shirt photo belongs to the old
        // neck. Continue the shoulder fabric up the side of the fitted collar.
        if (uOpenShirt && px.x < 640. && px.y < 55.) {
          float flank = abs(px.x - 320.);
          float stripe = smoothstep(143.,169.,flank) * (1.-smoothstep(196.,217.,flank)) * (1.-smoothstep(12.,24.,px.y));
          vec4 cloth = texture2D(map,(px+vec2(sign(px.x-320.)*55.,0.))/uSize);
          t = mix(t,cloth,stripe);
          // The photographed dye mask confuses the dark underside of the
          // collar with skin, especially on light shirts. Trace the two
          // front edges in chart pixels and keep their shadow on the cloth.
          float d = abs(px.x-318.5);
          float hem = 49. - 15.*(1.-exp(-d*.085)) - .176*d - .000017*d*d*d;
          float edge = px.y-hem;
          exposed = 1.-smoothstep(-1.1,1.1,edge);
          if (d < 94.) {
            vec3 facing = textureLod(map,vec2(414.+d*.28,17.+.22*px.y)/uSize,0.).rgb;
            float seam = line(edge-2.8, .45);
            facing *= 1.03 - .25*(1.-smoothstep(0.,2.,edge)) - .19*seam + .065*noise(px*.8);
            t.rgb = mix(t.rgb,facing,(1.-smoothstep(3.,6.,edge))*(1.-smoothstep(83.,94.,d)));
            t.rgb = mix(t.rgb,textureLod(map,vec2(320.,13.)/uSize,2.).rgb,exposed);
          }
          t.a = 1.-.498*exposed;
        }
        // The trench atlas captures a deep crease and a gap in its dye mask
        // where the resting arm touched the chest. Borrow the opposite panel
        // for the dyed upper sleeve, preserving cuffs and short-sleeve skin.
        if (uMend > .5 && px.x > 864. && px.x < 944. && px.y < 140.) {
          vec2 uv = px - vec2(864., 0.);
          float patchWeight = 1. - smoothstep(.83, 1., length((uv - vec2(42., 105.)) / vec2(40., 29.)));
          vec4 panel = texture2D(map, (px + vec2(70., 0.)) / uSize);
          t = mix(t, panel, patchWeight * smoothstep(.8, .96, panel.a));
        }
        float up = smoothstep(.56, .9, t.a), low = smoothstep(.44, .1, t.a), l = dot(lin(t.rgb), vec3(.3, .6, .1));
        bool leg = px.x >= 640. && px.x < 864. && px.y < 448., sleeve = px.x >= 864. && px.y < 320., trunk = px.x < 640.;
        if (uKeep.g > 0.) { vec3 q = lin(t.rgb); float k = smoothstep(.45, .8, length(q / max(max(q.r, q.g), max(q.b, .002)) - uKeep / max(uKeep.r, max(uKeep.g, uKeep.b)))) * smoothstep(.03, .1, l); up *= 1. - k; low *= 1. - k; t.a = mix(t.a, .502, k); }
        if (uMono.x > 0.) t.rgb = mix(t.rgb, gam(vec3(${PLAIN}) * clamp(pow(l / uMono.x, .85), .12, 2.1)), up);
        if (uMono.y > 0.) t.rgb = mix(t.rgb, gam(vec3(${PLAIN}) * clamp(pow(l / uMono.y, .85), .12, 2.1)), low);
        float v = (px.y - 6.) / 628.; bool upper = sleeve || trunk && (v < .5875 || uFlat.y < .5 && uFlat.x > 1.5);
        if (uFlat.x > .5 && upper) { t.rgb = gam(vec3(${PLAIN}) * cloth(px, true)); t.a = 1.; exposed = 0.; }
        else if (uFlat.y > .5 && (trunk && !upper || leg)) { t.rgb = gam(vec3(${PLAIN}) * cloth(px, false)); t.a = 0.; }
      }
      if (uPart < .5) { gl_FragColor = vec4(dot(t.rgb, vec3(.25, .5, .25)), 0., 0., 1.); return; }
      // On heads the fourth channel is free. Pack the two pairs of moving
      // lid margins into it, with no extra sampler or texture array on stage.
      float extra = uHead > .5 ? texture2D(uMargins, vUv / vec2(.6,.2)).r : 0.;
      if (uHead < .5) {
        // Skin among the clothes: neither dyed cloth nor far from the colour of this person's face.
        vec3 q = lin(t.rgb) / max(uSkin, vec3(.01)); float hi = max(q.r, max(q.g, q.b)), lo = min(q.r, min(q.g, q.b));
        extra = (1. - smoothstep(.16, .5, abs(t.a - .502) * 2.)) * (1. - smoothstep(1.7, 2.3, hi / max(lo, .001))) * smoothstep(.12, .3, hi) * (1. - smoothstep(1.5, 2.2, hi));
        if (exposed >= 0.) extra = exposed;
      }
      gl_FragColor = vec4(vec2(t.r - t.b, t.g - (t.r + t.b) * .5) * .5 + .50196, t.a, extra);
    }`,
})
copy.uniforms.uMend = { value: 0 }
copy.uniforms.uRelief = { value: null }
copy.uniforms.uMargins = { value: null }
copy.uniforms.uHelmet = { value: false }
copy.uniforms.uWrap = { value: false }
copy.uniforms.uEar = { value: false }
copy.uniforms.uTail = { value: false }
copy.uniforms.uCleanJaw = { value: false }
copy.uniforms.uOpenShirt = { value: false }
copy.uniforms.uCrew = { value: false }
quad.material = copy
