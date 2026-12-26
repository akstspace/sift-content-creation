import * as THREE from 'three'
import { unpackPicture } from './unpack'

export interface SurfaceMeta { as: 'surface'; m: [number, number]; mean: [number, number, number]; bump?: number; rough?: number }
export interface OpeningMeta { as: 'opening'; size: [number, number]; aspect: number; glass: number }
export type Meta = Record<string, SurfaceMeta | OpeningMeta | { as: 'image' | 'cutout'; aspect?: number; cover?: number }>

// Discard the packed entry after creating its reusable compressed Blob.
const urls = new Map<string,string>()
export function pictureUrl(key:string) {
  if (!key.startsWith('webp:')) return key
  const cached = urls.get(key)
  if (cached) return cached
  const pack = (globalThis as { GT_WEBP?:Record<string,string> }).GT_WEBP
  if (!pack?.[key]) throw new Error(`Missing packed picture: ${key}`)
  const url = URL.createObjectURL(new Blob([unpackPicture(pack[key])],{type:'image/webp'}))
  urls.set(key,url)
  delete pack[key]
  return url
}

export function image(url: string): Promise<HTMLImageElement> {
  return new Promise((ok, no) => {
    const i = new Image()
    i.onload = () => ok(i)
    i.onerror = () => no(new Error('A texture could not be decoded'))
    i.src = pictureUrl(url)
  })
}

/** A plain texture that fills itself in once decoded. */
export function texture(url: string, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const t = new THREE.Texture()
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = aniso
  t.premultiplyAlpha = false
  void image(url).then((i) => { t.image = i; t.needsUpdate = true })
  return t
}

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
quad.frustumCulled = false
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const copy = new THREE.ShaderMaterial({
  uniforms: { map: { value: null } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
})
/** Height from brightness, slope from height. xy = normal, z = height, w = small-scale contrast (used for roughness). */
const slope = new THREE.ShaderMaterial({
  uniforms: { map: { value: null }, bump: { value: 1 }, px: { value: 1 / 1024 } }, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  fragmentShader: /* glsl */ `
    uniform sampler2D map; uniform float bump, px; varying vec2 vUv;
    float h(vec2 o) { vec3 c = textureLod(map, fract(vUv + o * px), 0.).rgb; return sqrt(dot(c, vec3(.3, .59, .11))); }
    void main() {
      float c = h(vec2(0.));
      float l = h(vec2(-1., 0.)), r = h(vec2(1., 0.)), d = h(vec2(0., -1.)), u = h(vec2(0., 1.));
      float l2 = h(vec2(-3., 0.)), r2 = h(vec2(3., 0.)), d2 = h(vec2(0., -3.)), u2 = h(vec2(0., 3.));
      vec2 g = vec2(l - r, d - u) * 2.2 + vec2(l2 - r2, d2 - u2) * 1.4;
      vec3 n = normalize(vec3(g * bump, 1.));
      gl_FragColor = vec4(n.xy * .5 + .5, c, clamp(abs(c - (l + r + d + u + l2 + r2 + d2 + u2) / 8.) * 6., 0., 1.));
    }`,
})

/** A stack of same-sized textures in one GPU object, so a whole street needs one material. */
export class Stack {
  readonly color: THREE.WebGLArrayRenderTarget
  readonly bumps?: THREE.WebGLArrayRenderTarget
  /** `bumps`: size of the relief layers that go with the colours, 0 for none */
  constructor(readonly size: number, readonly depth: number, { bumps = 0, repeat = true }: { bumps?: number | boolean; repeat?: boolean } = {}) {
    if (bumps === true) bumps = size
    const o = { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping, anisotropy: 8, generateMipmaps: true } as const
    this.color = new THREE.WebGLArrayRenderTarget(size, size, depth, { ...o, colorSpace: THREE.SRGBColorSpace })
    if (bumps) this.bumps = new THREE.WebGLArrayRenderTarget(bumps, bumps, depth, o)
  }
  /** Draw decoded images into layers. Mipmaps are built once, after the last one. */
  fill(gl: THREE.WebGLRenderer, items: { layer: number; img: TexImageSource; bump?: number }[]) {
    const was = gl.getRenderTarget(), auto = gl.autoClear
    gl.autoClear = false
    for (const [k, rt] of [this.color, this.bumps].entries()) {
      if (!rt) continue
      quad.material = k ? slope : copy
      items.forEach(({ layer, img, bump }, i) => {
        const t = new THREE.Texture(img as never)
        t.colorSpace = k ? THREE.NoColorSpace : THREE.SRGBColorSpace
        t.generateMipmaps = !k; t.minFilter = k ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter
        t.needsUpdate = true
        ;(quad.material as THREE.ShaderMaterial).uniforms.map.value = t
        slope.uniforms.bump.value = bump ?? 1; slope.uniforms.px.value = 1 / rt.width
        rt.texture.generateMipmaps = i === items.length - 1
        gl.setRenderTarget(rt, layer)
        gl.render(quad, flat)
        t.dispose()
      })
      rt.texture.generateMipmaps = true
    }
    gl.setRenderTarget(was)
    gl.autoClear = auto
  }
  dispose() { this.color.dispose(); this.bumps?.dispose() }
}
