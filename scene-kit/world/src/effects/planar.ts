import * as THREE from 'three'
import { Mirror } from '../world/water'
import { env } from '../world/materials'
import { fx } from './controls'
import { CAUSTICS } from './caustics'
import { SWELL, swellUniforms } from '../world/swell'

/** Horizontal, opaque studio receiver. Heading in radians clockwise from -Z, dimensions in metres. */
export class PlanarSurface {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private readonly mirror: Mirror
  private readonly size = new THREE.Vector2()
  private readonly frustum = new THREE.Frustum()
  private readonly vp = new THREE.Matrix4()
  private readonly hide: THREE.Object3D[] = []
  private disposed = false

  constructor(scene: THREE.Scene, x: number, y: number, z: number, width: number, depth: number,
    heading: number, colour: number, reflectivity: number, roughness: number, waterDepth = 0) {
    const view = {
      uMirror: { value: null as THREE.Texture | null }, uMirrorM: { value: new THREE.Matrix4() }, uHasMirror: { value: 0 },
    }
    const material = new THREE.ShaderMaterial({
      lights: true,
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...view, ...swellUniforms,
        uBase: { value: new THREE.Color(colour) }, uStrength: { value: THREE.MathUtils.clamp(reflectivity, 0, 1) },
        uRoughness: { value: THREE.MathUtils.clamp(roughness, 0, 1) },
        uWaterDepth: { value: waterDepth }, uNight: env.uNight, uSunDir: env.uSunDir,
        uCaustics: fx.uCaustics, uSunCol: env.uSunCol,
      },
      vertexShader: THREE.ShaderLib.shadow.vertexShader
        .replace('#include <common>', `#include <common>\n${SWELL}\nuniform float uWaterDepth; uniform mat4 uMirrorM; varying vec4 vMirror; varying vec3 vSurface;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          if (uWaterDepth > 0.) {
            vec3 wave = swellAt((modelMatrix * vec4(position,1.)).xz);
            transformed.y += wave.z * min(1., uWaterDepth * 2.5);
          }`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSurface = (modelMatrix * vec4(transformed, 1.)).xyz; vMirror = uMirrorM * vec4(vSurface, 1.);'),
      fragmentShader: /* glsl */ `
        #include <common>
        #include <bsdfs>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        #include <shadowmask_pars_fragment>
        uniform sampler2D uMirror;
        uniform mat4 uMirrorM;
        uniform vec3 uBase;
        uniform float uStrength, uRoughness, uHasMirror;
        uniform float uWaterDepth, uWaveTime, uWaveStrength, uNight, uCaustics;
        uniform vec2 uWaveTurn;
        uniform vec3 uSunDir, uSunCol;
        varying vec3 vSurface;
        varying vec4 vMirror;
        ${SWELL}
        ${CAUSTICS}
        void main() {
          float shadow = getShadowMask();
          vec3 c = uBase * mix(.59, 1., shadow);
          vec3 eye = normalize(cameraPosition - vSurface);
          float grazing = pow(1. - clamp(eye.y, 0., 1.), 5.);
          vec2 ripple = vec2(0.);
          if (uWaterDepth > 0.) {
            vec3 swell = swellAt(vSurface.xz);
            vec2 along = mat2(uWaveTurn,vec2(-uWaveTurn.y,uWaveTurn.x)) * vec2(.87758,.47943);
            vec2 across = vec2(-along.y,along.x);
            vec2 at = vec2(dot(vSurface.xz,along),dot(vSurface.xz,across));
            vec3 phase = at.x * vec3(7.5,13.3,-4.2) + at.y * vec3(-2.2,6.1,18.3) - uWaveTime * vec3(8.76,11.98,13.57);
            vec3 fine = cos(phase) * (1. - smoothstep(vec3(.8),vec3(3.),fwidth(phase)));
            vec2 detail = vec2(dot(fine,vec3(.012,.008,-.002)),dot(fine,vec3(-.004,.004,.008)));
            vec2 slope = (swell.xy + (along * detail.x + across * detail.y) * uWaveStrength) * min(1.,uWaterDepth * 2.5);
            vec3 N = normalize(vec3(-slope.x,1.,-slope.y));
            grazing = pow(1. - clamp(dot(N,eye), 0., 1.), 5.);
            vec3 ray = refract(-eye, N, .75);
            vec3 light = refract(-uSunDir, N, .75);
            float path = uWaterDepth / max(.6, -light.y);
            vec2 bed = vSurface.xz + ray.xz * uWaterDepth / max(.6, -ray.y);
            float caustic = causticLight(bed - light.xz * path, uWaveTime, path) * min(1.,uWaveStrength);
            c += uBase * uSunCol * shadow * (1.-uNight) * smoothstep(.03,.38,uSunDir.y)
               * caustic * uCaustics * exp(-.9 * path);
            // Project the deflected ray through the reflected camera, so
            // highlights change direction along with the camera and wind.
            vec3 R = reflect(-eye,N);
            vec4 bent = uMirrorM * vec4(vSurface + R * min(8., .7*distance(cameraPosition,vSurface)), 1.);
            ripple = bent.xy / max(.001,bent.w) - vMirror.xy / max(.001,vMirror.w);
            float glint = pow(max(0., dot(R,uSunDir)),mix(600.,60.,uRoughness));
            c += uSunCol * shadow * glint * (1.-uNight) * 1.8;
          }
          if (uHasMirror > .5 && vMirror.w > 0.) {
            vec2 uv = vMirror.xy / vMirror.w + ripple;
            float radius = float(textureSize(uMirror, 0).y) * .075 * uRoughness * uRoughness;
            float weight = mix(uStrength, 1., grazing * (1. - uRoughness));
            vec2 edge = min(uv, 1.-uv);
            if (uWaterDepth > 0.) weight *= smoothstep(0., .028, min(edge.x,edge.y));
            c = mix(c, textureLod(uMirror, uv, log2(1. + radius)).rgb, weight);
          }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const segments = (length: number) => waterDepth > 0 ? Math.min(192, Math.max(2,Math.ceil(length*5))) : 1
    const geometry = new THREE.PlaneGeometry(width, depth, segments(width), segments(depth)).rotateX(-Math.PI / 2)
    geometry.computeBoundingSphere()
    if (waterDepth > 0) geometry.boundingSphere!.radius += Math.min(.3,waterDepth)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.position.set(x, y, z)
    this.mesh.rotation.y = -heading
    this.mesh.receiveShadow = true
    this.mirror = new Mirror(1, 1, 0, false, { receiver: this.mesh, level: y, ...view })
    scene.add(this.mesh)
  }

  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.disposed || !this.mesh.visible || this.mesh.parent !== scene || !camera.layers.test(this.mesh.layers)
      || this.mesh.material.uniforms.uStrength.value === 0) return
    camera.updateWorldMatrix(true, false)
    this.mesh.updateWorldMatrix(true, false)
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    if (!this.frustum.intersectsObject(this.mesh)) return
    const { x, y } = renderer.getDrawingBufferSize(this.size)
    const scale = Math.min(.5, 1536 / Math.max(x, y, 1))
    this.mirror.setSize(Math.ceil(x * scale), Math.ceil(y * scale))
    this.mirror.update(renderer, scene, camera, this.hide)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.mesh.removeFromParent()
    this.mirror.dispose()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
