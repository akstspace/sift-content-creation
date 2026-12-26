import * as THREE from 'three'
import { blurRadius, LENS } from './lens'
import { env } from './world/materials'
import { fx } from './effects/controls'
import { AO, AO_BLUR } from './effects/occlusion'
import { BLOOM_DOWN, BLOOM_UP, BLOOM_COMPOSITE } from './effects/bloom'
import { VOLUME } from './effects/volume'
import { FOG } from './effects/fog'
import { GRADE, GRADE_CONSTANTS } from './effects/grade'
import { GRAIN, FIXED_OVERLAY } from './effects/grain'

export type Quality = 'low' | 'medium' | 'high' | 'ultra'
export interface Tier {
  /** antialiasing samples */ samples: number
  ao: boolean; bloom: boolean; shafts: boolean
  /** water reflections, as a share of the screen size; 0 is off */ mirror: number
  shadow: number; shadowFar: number
  /** 0..1, how many people are about */ life: number
  /** 0..1, how dense the lawns are; 0 leaves the blades out */ grass: number
  /** view distance in metres */ range: number
  /** distance up to which mouldings, railings and pipes on buildings are drawn */ detail: number
  /** size of wall and ground textures, of their relief, and of the shopfronts */
  texture: number; relief: number; shopfront: number
  maxScale: number
}
export const TIERS: Record<Quality, Tier> = {
  low: { samples: 2, ao: false, bloom: false, shafts: false, mirror: 0, shadow: 1024, shadowFar: 120, life: 0.35, grass: 0, range: 420, detail: 60, texture: 512, relief: 512, shopfront: 512, maxScale: 1 },
  medium: { samples: 4, ao: false, bloom: true, shafts: false, mirror: 0, shadow: 2048, shadowFar: 180, life: 0.6, grass: 0.35, range: 520, detail: 95, texture: 768, relief: 512, shopfront: 768, maxScale: 1.25 },
  high: { samples: 4, ao: true, bloom: true, shafts: true, mirror: 0.5, shadow: 3072, shadowFar: 260, life: 0.85, grass: 0.8, range: 640, detail: 140, texture: 1024, relief: 768, shopfront: 1024, maxScale: 1.5 },
  ultra: { samples: 4, ao: true, bloom: true, shafts: true, mirror: 1, shadow: 4096, shadowFar: 340, life: 1, grass: 1, range: 800, detail: 220, texture: 1024, relief: 1024, shopfront: 1024, maxScale: 2 },
}

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...more })
const u = <T>(value: T) => ({ value })

const DEPTH = /* glsl */ `
  uniform sampler2D tDepth; uniform vec2 uClip, uK;
  float viewZ(vec2 uv) { float d = textureLod(tDepth, uv, 0.).r; return uClip.x * uClip.y / ((uClip.y - uClip.x) * d - uClip.y); }
  vec3 viewAt(vec2 uv) { float z = viewZ(uv); return vec3((uv * 2. - 1.) * uK * -z, z); }`

/** Draws the world into an HDR buffer, then adds contact shadows, glow and sun shafts, and maps the result to the screen. */
export class Pipeline {
  private main!: THREE.WebGLRenderTarget
  private occ = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false }))
  private glow = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
  private rays = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false })
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private w = 0; private h = 0; private samples = -1
  private depth = { tDepth: u<THREE.Texture | null>(null), uClip: u(new THREE.Vector2()), uK: u(new THREE.Vector2()) }
  private sunUv = u(new THREE.Vector3())

  private ao = pass({ ...this.depth, uPx: u(new THREE.Vector2()), uStudio: u(false), uFloor: u(new THREE.Vector4()), uAoRadius: fx.uAoRadius }, DEPTH + AO)
  private aoBlur = pass({ tMap: u<THREE.Texture | null>(null), uDir: u(new THREE.Vector2()) }, AO_BLUR)
  private down = pass({ tMap: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()), uFirst: u(0), uBloomThreshold: fx.uBloomThreshold }, BLOOM_DOWN)
  private up = pass({ tMap: u<THREE.Texture | null>(null), uPx: u(new THREE.Vector2()) }, BLOOM_UP, { blending: THREE.AdditiveBlending })
  private atmosphere = {
    uCameraWorld: u(new THREE.Matrix4()), uSunDir: env.uSunDir, uSunCol: env.uSunCol, uNight: env.uNight,
    uFogDensity: fx.uFogDensity, uFogHeight: fx.uFogHeight, uFogBase: fx.uFogBase,
  }
  private beams = Array.from({ length: 4 }, () => new THREE.Vector4())
  private colours = this.beams.map(() => new THREE.Color())
  private shaft = pass({
    ...this.depth, ...this.atmosphere, uSun: this.sunUv, uAspect: u(1), uVolume: fx.uVolume,
    uBeamPos: u(this.beams), uBeamCol: u(this.colours), uBeamCount: u(0),
  }, DEPTH + VOLUME)
  /** How bright the picture is on the whole, one pixel each, now and a frame ago */
  private seen = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }))
  private seenAt = -Infinity
  private meter = pass({ tMap: u<THREE.Texture | null>(null), tWas: u<THREE.Texture | null>(null), uRate: u(1) }, /* glsl */ `
    uniform sampler2D tMap, tWas; uniform float uRate;
    void main() {
      // What is ahead counts most, as with a camera; the sun itself hardly at all.
      float s = 0., n = 0.;
      for (int y = 0; y < 9; y++) for (int x = 0; x < 12; x++) {
        vec2 q = (vec2(float(x), float(y)) + .5) / vec2(12., 9.), o = q - vec2(.5, .48); float w = exp(-dot(o, o) * 5.);
        s += log(clamp(dot(texture2D(tMap, q).rgb, vec3(.2126, .7152, .0722)), .004, 3.)) * w; n += w;
      }
      gl_FragColor = vec4(mix(texture2D(tWas, vec2(.5)).r, s / n, uRate), 0., 0., 1.);
    }`)
  focus = 0
  aperture = 0
  private cache?: ReturnType<typeof filmLayers>
  private last = pass({
    ...this.depth, uLens: u(new THREE.Vector2()), uExposure: u(0),
    tSeen: u<THREE.Texture | null>(null), tMap: u<THREE.Texture | null>(null), tAo: u<THREE.Texture | null>(null), tGlow: u<THREE.Texture | null>(null), tRays: u<THREE.Texture | null>(null),
    ...this.atmosphere, ...fx, uStudio: this.ao.uniforms.uStudio, uHorizon: env.uHorizon, uWeatherTime: env.uTime, uGrainTime: env.uTime,
    tGrade: u<THREE.Texture | null>(null), tOverlay: u<THREE.Texture | null>(null),
    uOn: u(new THREE.Vector3()), uPx: u(new THREE.Vector2()), uSharp: u(0),
  }, /* glsl */ `
    uniform sampler2D tMap, tAo, tGlow, tRays, tSeen, tGrade, tOverlay; uniform vec3 uOn, uSunCol; uniform float uNight, uSharp, uExposure, uAoStrength, uBloomStrength; uniform vec2 uPx; varying vec2 vUv;
    ${DEPTH}
    ${LENS}
${FOG}
${GRADE}
${GRAIN}
${BLOOM_COMPOSITE}
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb;
      if (uLens.y > 0.) c = focusImage(vUv, c);
      if (uSharp > 0.) {
        vec3 a = texture2D(tMap, vUv + vec2(uPx.x, 0.)).rgb, b = texture2D(tMap, vUv - vec2(uPx.x, 0.)).rgb, d = texture2D(tMap, vUv + vec2(0., uPx.y)).rgb, e = texture2D(tMap, vUv - vec2(0., uPx.y)).rgb;
        c = clamp(c + (c * 4. - a - b - d - e) * uSharp, min(c, min(min(a, b), min(d, e))), max(c, max(max(a, b), max(d, e))));
      }
      float lum = dot(c, vec3(.2126, .7152, .0722));
      if (uOn.x > 0.) {
        float a = pow(clamp(texture2D(tAo, vUv).r, .12, 1.), uAoStrength);
        a = mix(a, 1., smoothstep(.7, 2.6, lum) * .75);
        c *= mix(vec3(a), vec3(1.), .12 * vec3(1.15, 1., .85));
      }
      if (uFogDensity > 0.) c = applyFog(c, viewAt(vUv));
      if (uOn.z > 0.) c += texture2D(tRays, vUv).rgb;
      if (uOn.y > 0.) c = bloomLight(c, texture2D(tGlow, vUv).rgb, uNight, uBloomStrength);
      c *= 1. + uNight * 1.3; // eyes adapt after dark
      // and in a shady street, though never all the way
      // A dark sweep or a wall of deep blue panels should not wash out the talent.
      float gain = pow((uStudio ? .19 : .27) / exp(texture2D(tSeen, vec2(.5)).r), .45);
      c *= uExposure > 0. ? uExposure : clamp(gain, .82, uStudio ? 1.18 : mix(1.55, 1.2, uNight));
      #ifdef FILM_LAYERS
        vec4 grade = texelFetch(tGrade, ivec2(0), 0);
        vec2 mask = texelFetch(tOverlay, ivec2(gl_FragCoord.xy), 0).rg;
      #else
        vec4 grade = coefficients();
        vec2 mask = overlay(vUv, gl_FragCoord.xy);
      #endif
      c *= mask.x;
      gl_FragColor = vec4(gradeLinear(c, grade.rgb), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb = filmGrain(gradeDisplay(gl_FragColor.rgb, grade.a), gl_FragCoord.xy, mask.y);
    }`, { toneMapped: true })

  constructor(private gl: THREE.WebGLRenderer, private film = false, studio = false) {
    this.ao.uniforms.uStudio.value = studio
    this.quad.frustumCulled = false
    if (film && gl.extensions.has('EXT_color_buffer_float')) {
      const {renderCache} = Math.random as {renderCache?: (build:typeof filmLayers)=>ReturnType<typeof filmLayers>}
      const cache = this.cache = renderCache ? renderCache(filmLayers) : filmLayers()
      this.last.defines.FILM_LAYERS = 1
      this.last.uniforms.tGrade.value = cache.grade.texture
      this.last.uniforms.tOverlay.value = cache.overlay.texture
      gl.domElement.addEventListener('webglcontextrestored', () => { cache.dirty = true })
    }
    // Bright colours fade towards white here as on film, instead of turning into neon.
    gl.toneMapping = THREE.AgXToneMapping
    gl.toneMappingExposure = 1.15
  }

  private fit(tier: Tier) {
    const s = this.gl.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x), h = Math.max(2, s.y)
    if (w === this.w && h === this.h && tier.samples === this.samples) return
    this.w = w; this.h = h; this.samples = tier.samples
    this.main?.depthTexture?.dispose()
    this.main?.dispose()
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type)
    depthTexture.format = THREE.DepthStencilFormat
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: tier.samples, stencilBuffer: true, depthTexture })
    for (const t of this.occ) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2))
    this.glow.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))
    this.rays.setSize(Math.ceil(w / 4), Math.ceil(h / 4))
  }
  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.gl.setRenderTarget(to)
    this.gl.render(this.quad, this.cam)
  }

  resetExposure(gain = 0) {
    this.seenAt = -Infinity
    this.last.uniforms.uExposure.value = gain
  }

  private toSun = new THREE.Vector3()
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, tier: Tier, sharp = 0, captureReady = false) {
    const { gl } = this
    this.fit(tier)
    gl.setRenderTarget(this.main)
    gl.render(scene, camera)

    const auto = gl.autoClear, { w, h } = this
    gl.autoClear = false
    const k = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom
    this.depth.tDepth.value = this.main.depthTexture
    this.depth.uClip.value.set(camera.near, camera.far)
    this.depth.uK.value.set(k * camera.aspect, k)

    this.atmosphere.uCameraWorld.value.copy(camera.matrixWorld)
    const ao = tier.ao && fx.uAoStrength.value > 0, bloom = tier.bloom && fx.uBloomStrength.value > 0
    if (ao) {
      const [a, b] = this.occ
      this.ao.uniforms.uPx.value.set(2 / w, 2 / h)
      const m = camera.matrixWorld.elements
      this.ao.uniforms.uFloor.value.set(m[1], m[5], m[9], m[13] + .0009)
      this.draw(this.ao, a)
      this.aoBlur.uniforms.tMap.value = a.texture; this.aoBlur.uniforms.uDir.value.set(2 / w, 0); this.draw(this.aoBlur, b)
      this.aoBlur.uniforms.tMap.value = b.texture; this.aoBlur.uniforms.uDir.value.set(0, 2 / h); this.draw(this.aoBlur, a)
    }
    if (bloom) {
      this.glow.forEach((t, i) => {
        const from = i ? this.glow[i - 1] : this.main
        this.down.uniforms.tMap.value = from.texture; this.down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); this.down.uniforms.uFirst.value = i ? 0 : 1
        this.draw(this.down, t)
      })
      for (let i = this.glow.length - 1; i > 0; i--) {
        const from = this.glow[i]
        this.up.uniforms.tMap.value = from.texture; this.up.uniforms.uPx.value.set(1 / from.width, 1 / from.height)
        this.draw(this.up, this.glow[i - 1])
      }
    }
    // During film startup meter each preview independently. Only a ready capture can lock it.
    if (!this.film || !Number.isFinite(this.seenAt)) {
      const now = env.uTime.value, d = Math.abs(now - this.seenAt), [a, b] = this.seen, m = this.meter.uniforms
      if (!this.film || captureReady) this.seenAt = now
      m.tMap.value = this.main.texture; m.tWas.value = a.texture; m.uRate.value = d > 3 ? 1 : 1 - Math.exp(-d * 2.6)
      this.draw(this.meter, b)
      this.seen = [b, a]
    }
    let rays = 0
    if (tier.shafts && fx.uVolume.value > 0 && fx.uFogDensity.value > 0) {
      let n = 0
      scene.traverseVisible(o => {
        const lamp = o as THREE.PointLight
        if (n >= this.beams.length || !lamp.isPointLight || lamp.intensity <= 0 || !camera.layers.test(lamp.layers)) return
        const m = lamp.matrixWorld.elements
        this.beams[n].set(m[12], m[13], m[14], lamp.distance || 30)
        this.colours[n++].copy(lamp.color).multiplyScalar(lamp.intensity)
      })
      this.shaft.uniforms.uBeamCount.value = n
      const s = this.toSun.copy(env.uSunDir.value).transformDirection(camera.matrixWorldInverse)
      this.sunUv.value.set(0, 0, 0)
      if (s.z < -0.15) {
        this.sunUv.value.set(0.5 + s.x / -s.z / k / camera.aspect / 2, 0.5 + s.y / -s.z / k / 2, (1 - env.uNight.value) * Math.min(1, (-s.z - 0.15) * 3))
      }
      if (n || this.sunUv.value.z > 0) {
        this.shaft.uniforms.uAspect.value = camera.aspect
        this.draw(this.shaft, this.rays)
        rays = 1
      }
    }
    const l = this.last.uniforms
    const cache = this.cache
    if (cache) {
      if (cache.dirty || cache.overlay.width !== w || cache.overlay.height !== h) {
        cache.overlay.setSize(w,h)
        this.draw(cache.mask,cache.overlay)
      }
      const {x,y} = fx.uWhiteBalance.value, contrast = fx.uCurve.value.x
      if (cache.dirty || x !== cache.key.x || y !== cache.key.y || contrast !== cache.key.z) {
        this.draw(cache.balance,cache.grade)
        cache.key.set(x,y,contrast)
      }
      cache.dirty = false
    }
    l.uLens.value.set(this.focus, blurRadius(this.focus, this.aperture, k, h))
    l.tMap.value = this.main.texture; l.tAo.value = this.occ[0].texture; l.tGlow.value = this.glow[0].texture; l.tRays.value = this.rays.texture; l.tSeen.value = this.seen[0].texture
    l.uOn.value.set(ao ? 1 : 0, bloom ? 1 : 0, rays); l.uPx.value.set(1 / w, 1 / h); l.uSharp.value = sharp
    this.draw(this.last, null)
    gl.autoClear = auto
  }
}

// Store both passes at full float precision. A half-float or filtered lookup
// can change the last bit after tone mapping, even with no visible banding.
function filmLayers() {
  const params = { depthBuffer:false, type:THREE.FloatType, minFilter:THREE.NearestFilter, magFilter:THREE.NearestFilter } as const
  return {
    grade: new THREE.WebGLRenderTarget(1,1,params),
    overlay: new THREE.WebGLRenderTarget(1,1,{ ...params, format:THREE.RGFormat }),
    mask: pass({}, FIXED_OVERLAY + `varying vec2 vUv; void main(){ gl_FragColor=vec4(overlay(vUv,gl_FragCoord.xy),0.,1.); }`),
    balance: pass({uWhiteBalance:fx.uWhiteBalance,uCurve:fx.uCurve}, GRADE_CONSTANTS + `void main(){ gl_FragColor=coefficients(); }`),
    dirty: true, key:new THREE.Vector3(),
  }
}
