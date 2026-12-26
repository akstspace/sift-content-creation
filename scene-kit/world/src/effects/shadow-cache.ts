import * as THREE from 'three'
import type { SunLight } from 'three/addons/lights/SunLight.js'
import { SunLightShadow } from 'three/addons/lights/SunLightShadow.js'

// Small, static film sets only. Never reuse a truncated snapshot.
const MAX_VALUES = 131072
const MAX_OBJECTS = 8192

// As in the renderer, edits to vertex/index data must set needsUpdate. Include
// identities as well: replacing an attribute usually starts its version at 0.
function attribute(key: unknown[], a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  if (!a?.array || key.length >= MAX_VALUES) return false
  key.push(a, a.array, a.itemSize, a.count, a.normalized)
  if ('isInterleavedBufferAttribute' in a) {
    if (a.data instanceof THREE.InstancedInterleavedBuffer || a.data.onUploadCallback !== THREE.InterleavedBuffer.prototype.onUploadCallback) return false
    key.push(a.data, a.data.version, a.data.stride, a.offset)
  } else {
    if (!a.isBufferAttribute || a.onUploadCallback !== THREE.BufferAttribute.prototype.onUploadCallback) return false
    key.push(a.version, a.gpuType, (a as THREE.InstancedBufferAttribute).meshPerAttribute)
  }
  return true
}

function material(key: unknown[], m: THREE.Material) {
  // The PCF pass uses its own MeshDepthMaterial. Colour-only shader patches
  // are fine, but cuts or displacement from textures can change independently.
  if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial ||
        m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshLambertMaterial) ||
      m.onBeforeRender !== THREE.Material.prototype.onBeforeRender || m.clippingPlanes?.length ||
      m.alphaHash || m.alphaToCoverage || m.alphaMap || (m.map && m.alphaTest > 0) ||
      ('displacementMap' in m && m.displacementMap) || key.length >= MAX_VALUES) return false
  key.push(m, m.version, m.visible, m.side, m.shadowSide, m.wireframe, m.wireframeLinewidth,
    m.alphaTest, m.depthWrite, m.depthTest, m.depthFunc, m.polygonOffset, m.polygonOffsetFactor,
    m.polygonOffsetUnits, m.clipShadows, m.clipIntersection, m.map, m.map?.version)
  return true
}

function caster(key: unknown[], mesh: THREE.Object3D) {
  const base = THREE.Object3D.prototype
  if (!(mesh instanceof THREE.Mesh) || 'isSkinnedMesh' in mesh || 'isBatchedMesh' in mesh ||
      mesh.onBeforeShadow !== base.onBeforeShadow || mesh.onAfterShadow !== base.onAfterShadow ||
      mesh.onBeforeRender !== base.onBeforeRender || mesh.onAfterRender !== base.onAfterRender ||
      mesh.intersectsFrustum !== THREE.Mesh.prototype.intersectsFrustum || mesh.updateMatrix !== base.updateMatrix ||
      mesh.updateMatrixWorld !== base.updateMatrixWorld || mesh.updateWorldMatrix !== base.updateWorldMatrix) return false
  const instances = mesh instanceof THREE.InstancedMesh ? mesh : null
  if (instances?.count === 0) return true
  if (!instances && 'boundingSphere' in mesh) return false
  const g = mesh.geometry, a = g.attributes
  if (mesh.customDepthMaterial !== undefined || mesh.morphTargetInfluences || instances?.morphTexture ||
      Object.keys(g.morphAttributes).length || 'isInstancedBufferGeometry' in g || g.indirect ||
      !a.position || a.who || a.drive || a.sway || a.wind || a.tide || a.bone || a.bones || a.skinIndex || a.skinWeight ||
      a.instanceMatrix || a.instanceColor) return false

  mesh.updateWorldMatrix(true, false, true)
  const sphere = instances ? instances.boundingSphere : g.boundingSphere
  key.push(mesh, mesh.layers.mask, ...mesh.matrixWorld.elements, mesh.frustumCulled,
    sphere?.center.x, sphere?.center.y, sphere?.center.z, sphere?.radius,
    g, 'version' in g ? g.version : undefined, g.drawRange.start, g.drawRange.count)
  if (instances) {
    const { count, instanceMatrix } = instances
    if (!Number.isInteger(count) || count < 0 || count > instanceMatrix.count || instanceMatrix.itemSize !== 16 ||
        instanceMatrix.meshPerAttribute !== 1 || key.length + count * 16 > MAX_VALUES ||
        !attribute(key, instanceMatrix) || (instances.instanceColor && !attribute(key, instances.instanceColor))) return false
    // setMatrixAt itself doesn't increment the upload version.
    key.push(count)
    for (let i = 0; i < count * 16; i++) key.push(instanceMatrix.array[i])
  }
  if (g.index && !attribute(key, g.index)) return false
  for (const name in a) {
    key.push(name)
    if (!attribute(key, a[name])) return false
  }
  key.push(g.groups.length)
  for (const group of g.groups) {
    if (key.length >= MAX_VALUES) return false
    key.push(group.start, group.count, group.materialIndex)
  }
  const materials = mesh.material
  if (!Array.isArray(materials)) return material(key, materials)
  key.push(materials.length)
  for (const m of materials) if (!material(key, m)) return false
  return true
}

function snapshot(key: unknown[], scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: SunLight) {
  const shadow = sun.shadow, lightView = shadow.camera, map = shadow.map
  if (!map?.depthTexture || map.scissorTest || !map.depthBuffer || shadow.mapPass || !shadow.autoUpdate || shadow.needsUpdate ||
      shadow.updateMatrices !== SunLightShadow.prototype.updateMatrices || !scene.matrixWorldAutoUpdate ||
      !sun.castShadow || !sun.layers.test(camera.layers) || camera instanceof THREE.ArrayCamera || scene.overrideMaterial) return false

  // Match WebGLShadowMap: a non-default shadow layer overrides the view
  // layers. A parent missing the layer still has potentially casting children.
  const layers = (lightView.layers.mask & ~1) !== 0 ? lightView.layers : camera.layers
  let found = false, budget = MAX_OBJECTS
  function visit(o: THREE.Object3D, depth: number): boolean {
    if (--budget < 0 || depth > 128 || key.length > MAX_VALUES) return false
    if (!o.visible) return true
    if ('isLOD' in o) return false // may change child visibility during projection
    if (o === sun) found = true
    else if (o.castShadow) {
      // Disabling the renderer's update would also skip other lights.
      if ('isLight' in o || (o.layers.test(layers) && !caster(key, o))) return false
    }
    for (const child of o.children) if (!visit(child, depth + 1)) return false
    return true
  }
  if (!visit(scene, 0) || !found) return false

  camera.updateWorldMatrix(true, false, true)
  sun.updateWorldMatrix(true, false, true)
  const extents = shadow.getFrameExtents(), depth = map.depthTexture
  key.push(scene, camera, camera.layers.mask, camera.near, camera.far, camera.fov, camera.aspect, camera.zoom,
    camera.coordinateSystem, camera.reversedDepth, ...camera.matrixWorld.elements,
    ...camera.projectionMatrix.elements, ...camera.projectionMatrixInverse.elements,
    sun, sun.layers.mask, ...sun.matrixWorld.elements, shadow, shadow.radius, shadow.bias, shadow.normalBias,
    shadow.mapType, shadow.mapSize.x, shadow.mapSize.y, extents.x, extents.y, map.width, map.height,
    map.samples, map.texture, map.texture.version, depth.version, depth.type, depth.format, depth.compareFunction,
    lightView, lightView.layers.mask, lightView.near, lightView.far, lightView.zoom, lightView.coordinateSystem,
    lightView.reversedDepth, ...lightView.projectionMatrix.elements)
  // SunLight fits both cascade cameras itself; reject nonstandard rigs.
  if (shadow.getViewportCount() !== 2) return false
  for (let i = 0; i < 2; i++) {
    const c = shadow.getCamera(i)
    if (c.parent || c.pivot || c.view?.enabled || !c.matrixAutoUpdate || !c.matrixWorldAutoUpdate) return false
    key.push(c, c.zoom, c.scale.x, c.scale.y, c.scale.z)
  }
  return key.length <= MAX_VALUES
}

/** One previous main-view PCF pass. Call immediately before drawing. A miss
 * assumes that draw updates the atlas; reset on failure, skipped draws, context
 * loss or any other render that can overwrite it. */
export class ShadowCache {
  private previous: unknown[] = []
  private next: unknown[] = []
  private target?: THREE.RenderTarget
  private depth?: THREE.DepthTexture

  readonly reset = () => {
    this.target?.removeEventListener('dispose', this.reset)
    this.depth?.removeEventListener('dispose', this.reset)
    this.target = this.depth = undefined
    this.previous.length = this.next.length = 0
  }

  canReuse(scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: SunLight): boolean {
    const map = sun.shadow.map
    if (this.target && (map !== this.target || map.depthTexture !== this.depth)) this.reset()
    if (!map?.depthTexture || !snapshot(this.next, scene, camera, sun)) {
      this.reset()
      return false
    }
    if (!this.target) {
      this.target = map
      this.depth = map.depthTexture
      this.target.addEventListener('dispose', this.reset)
      this.depth.addEventListener('dispose', this.reset)
    }
    const { previous, next } = this
    const same = previous.length === next.length && previous.every((v, i) => !Number.isNaN(v) && Object.is(v, next[i]))
    this.previous = next
    this.next = previous
    previous.length = 0
    return same
  }
}
