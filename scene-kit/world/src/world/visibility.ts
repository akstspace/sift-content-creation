import * as THREE from 'three'
import type { Walls } from './sight'
import type { FacadePart } from './types'

/** Perspective occlusion by a continuous, front-facing wall. The test is
 * conservative: no sampled horizon, gaps between buildings stay open even
 * if smaller than a pixel. Every corner must project inside the SAME wall. */
export class WallCover {
  private readonly origin = new THREE.Vector3()
  private readonly planes: number[] = []
  set(camera: THREE.PerspectiveCamera, chunks: Iterable<Walls>) {
    this.planes.length = 0
    const eye = this.origin.setFromMatrixPosition(camera.matrixWorld)
    const p = camera.projectionMatrix.elements
    // Mirrors use oblique clipping and can see underneath a wall. Reject
    // only by their actual frustum. Include shifted perspective lenses.
    if (eye.y <= 0 || p[2] || p[6] || !camera.isPerspectiveCamera) return
    const near = camera.near * Math.hypot(1, (1+Math.abs(p[8]))/p[0], (1+Math.abs(p[9]))/p[5])
    for (const chunk of chunks) {
      const {walls:w} = chunk
      for (let i=0;i<w.length;i+=5) {
        // Low garden enclosures may be hedges or have open slits.
        if (w[i+4] <= 2.5) continue
        const x = w[i] + chunk.x - eye.x, z = w[i+1] + chunk.z - eye.z
        const dx = w[i+2] - w[i], dz = w[i+3] - w[i+1], length = Math.hypot(dx,dz)
        if (length < 1) continue
        const ux = dx/length, uz = dz/length, depth = z*ux - x*uz, left = x*ux + z*uz
        if (depth <= near + .15 || depth >= Math.min(140,camera.far)) continue
        if (left > 140 || left+length < -140) continue
        this.planes.push(ux,uz,depth,left+.08,left+length-.08,w[i+4]-eye.y-.08)
      }
    }
  }
  hides(box: THREE.Box3) {
    const w = this.planes, { min, max } = box, eye = this.origin
    if (!w.length || min.y < 0) return false
    const x0 = min.x-eye.x, x1 = max.x-eye.x, z0 = min.z-eye.z, z1 = max.z-eye.z, top = max.y-eye.y
    next: for (let i=0;i<w.length;i+=6) {
      const ux = w[i], uz = w[i+1], depth = w[i+2]
      for (let k=0;k<4;k++) {
        const x = k&1 ? x1 : x0, z = k&2 ? z1 : z0, behind = z*ux - x*uz
        if (behind <= depth+.1 || top*depth >= w[i+5]*behind) continue next
        const u = (x*ux + z*uz)*depth
        if (u <= w[i+3]*behind || u >= w[i+4]*behind) continue next
      }
      return true
    }
    return false
  }
}

/** Local bounds including the shader's maximum motion at wind 2. A baked
 * tree card can turn through 360 degrees in different views of one frame. */
const bounds = new WeakMap<THREE.BufferGeometry, THREE.Box3>()
export function copyBounds(g: THREE.BufferGeometry) {
  const cached = bounds.get(g)
  if (cached) return cached
  if (!g.boundingBox) g.computeBoundingBox()
  const b = g.boundingBox!.clone(), { sway, mat, tide } = g.attributes
  if (sway) {
    let reach = 0, card = false
    for (let i=0;i<sway.count;i++) {
      reach = Math.max(reach, 2.4*sway.getY(i) + 3.8*(sway.getZ(i)+sway.getW(i)))
      if (mat.getX(i)>255.5) card=true
    }
    if (card) {
      const radius = Math.max(-b.min.x,b.max.x)
      b.min.z=Math.min(b.min.z,-radius); b.max.z=Math.max(b.max.z,radius)
    }
    b.expandByScalar(reach)
  }
  if (tide) b.expandByScalar(.3 + .05*b.getSize(new THREE.Vector3()).length())
  // Steering, cranks, swinging limbs and cab occupants move in the vertex shader.
  if (g.attributes.drive) b.expandByScalar(1)
  bounds.set(g,b.expandByScalar(.005))
  return b
}

interface Batch {
  mesh: THREE.InstancedMesh
  boxes: THREE.Box3[]
  matrices: Float32Array
  colours: Float32Array
  culled: boolean
  sphere: THREE.Sphere | null
}
interface Part { mesh: THREE.Mesh; box: THREE.Box3 }

/** A locked shot keeps its complete instance buffers for gameplay, shadows
 * and probe selection. Compact a temporary draw list per independent view. */
export class FilmVisibility {
  enabled = true
  readonly stats = { views:0, tested:0, outside:0, covered:0, skipped:0 }
  private readonly vp = new THREE.Matrix4()
  private readonly frustum = new THREE.Frustum()
  private readonly cover = new WallCover()
  private batches: Batch[] = []
  private parts: Part[] = []
  private hidden: THREE.Mesh[] = []
  private partial: Batch[] = []
  private walls: Walls[] = []
  private readonly matrix = new THREE.Matrix4()
  private readonly box = new THREE.Box3()
  // The figure mesh contains zero placeholders. Pose and hands are sampled
  // from textures in body space before applying each actor's instance matrix.
  private readonly actor = new THREE.Box3(new THREE.Vector3(-2,-1.5,-2),new THREE.Vector3(2,3,2))

  reset() { Object.assign(this.stats,{views:0,tested:0,outside:0,covered:0,skipped:0}) }
  clear() {
    this.restore()
    for (const {mesh,culled,sphere} of this.batches) {
      mesh.frustumCulled=culled; mesh.boundingSphere=sphere
    }
    this.parts=[]; this.batches=[]; this.walls=[]
  }
  lock(group: THREE.Group, copies: THREE.Group, walls: Iterable<Walls>) {
    this.clear()
    group.updateWorldMatrix(true,true)
    this.walls = Array.from(walls)
    const m = new THREE.Matrix4()
    for (const item of copies.children) {
      const mesh = item as THREE.InstancedMesh
      if (!mesh.isInstancedMesh || !mesh.count || !mesh.instanceColor || mesh.layers.mask!==1) continue
      const local = copyBounds(mesh.geometry)
      const sphere=mesh.boundingSphere, culled=mesh.frustumCulled
      // Recompute after snapshot() repacks the instances. Keep Three's sort
      // centre, but expand the radius for wind and waves. Each sun cascade
      // can now skip entire batches outside its own (independent) frustum.
      if (sphere) mesh.boundingSphere=sphere.clone()
      else mesh.computeBoundingSphere()
      const bound=mesh.boundingSphere!
      const boxes = Array.from({length:mesh.count}, (_,i) => {
        mesh.getMatrixAt(i,m)
        const far = this.box.copy(local).applyMatrix4(m), c = bound.center
        const distance = (k: 'x'|'y'|'z') => Math.max(Math.abs(far.min[k]-c[k]),Math.abs(far.max[k]-c[k]))
        bound.radius=Math.max(bound.radius,Math.hypot(distance('x'),distance('y'),distance('z')))
        return local.clone().applyMatrix4(m.premultiply(mesh.matrixWorld))
      })
      mesh.frustumCulled=true
      this.batches.push({mesh,boxes,culled,sphere,matrices:mesh.instanceMatrix.array.slice(0,mesh.count*16) as Float32Array,
        colours:mesh.instanceColor.array.slice(0,mesh.count*3) as Float32Array})
    }
    group.traverse(o=>{
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh || mesh.layers.mask!==1) return
      const {box,ball} = mesh.geometry.userData as FacadePart
      if (!box || !ball) return
      const [x0,z0,x1,z1,y] = box
      const b = new THREE.Box3(new THREE.Vector3(x0,2*ball[1]-y,z0),new THREE.Vector3(x1,y,z1))
      // Loose awnings and drapes extend past the rigid wall.
      const bottom = b.min.y
      b.expandByScalar(1.5)
      if (bottom >= 0) b.min.y = 0
      this.parts.push({mesh,box:b.applyMatrix4(mesh.matrixWorld)})
    })
  }
  private reject(b: THREE.Box3) {
    this.stats.tested++
    if (!this.frustum.intersectsBox(b)) { this.stats.outside++; return true }
    if (this.cover.hides(b)) { this.stats.covered++; return true }
    return false
  }
  private skip(mesh: THREE.Mesh) {
    // The sun sees both layer zero and this reserved shadow-only layer.
    mesh.layers.set(30); this.hidden.push(mesh); this.stats.skipped++
  }
  private moving = (object: THREE.Object3D) => {
    const mesh = object as THREE.InstancedMesh
    if (!mesh.isInstancedMesh || mesh.layers.mask!==1 || !mesh.count || mesh.frustumCulled) return
    const {drive,who} = mesh.geometry.attributes
    if (!drive && !who) return
    // Reject a moving group only as a whole: its extra attributes (occupancy,
    // steering, actor IDs) must always index the original simulation rows.
    const local = who ? this.actor : copyBounds(mesh.geometry)
    for (let i=0;i<mesh.count;i++) {
      mesh.getMatrixAt(i,this.matrix)
      if (!this.reject(this.box.copy(local).applyMatrix4(this.matrix.premultiply(mesh.matrixWorld)))) return
    }
    this.skip(mesh)
  }
  begin(camera: THREE.Camera, shadows: boolean, scene?: THREE.Scene) {
    if (!this.enabled || camera.layers.mask !== 1 || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return
    this.stats.views++
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth)
    this.cover.set(camera as THREE.PerspectiveCamera,this.walls)
    scene?.traverseVisible(this.moving)
    for (const {mesh,box} of this.parts) if (mesh.visible && this.reject(box)) this.skip(mesh)
    for (const batch of this.batches) {
      const {mesh,boxes,matrices,colours} = batch
      if (!mesh.visible || mesh.count!==boxes.length) continue
      // The main render also populates the sun's cascades. A partly visible
      // batch must keep all its casters then. Probe and mirror passes render
      // without updating shadows, so can compact down to individual copies.
      const whole = shadows && mesh.castShadow
      let n=0, changed=false
      for (let i=0;i<boxes.length;i++) {
        if (this.reject(boxes[i])) continue
        if (whole) { n=mesh.count; break }
        if (i!==n) {
          if (!changed) { this.partial.push(batch); changed=true }
          mesh.instanceMatrix.array.set(matrices.subarray(16*i,16*i+16),16*n)
          mesh.instanceColor!.array.set(colours.subarray(3*i,3*i+3),3*n)
        }
        n++
      }
      if (!n) this.skip(mesh)
      else if (n!==mesh.count) {
        mesh.count=n
        mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
        if (!changed) this.partial.push(batch)
      }
    }
  }
  restore() {
    for (const mesh of this.hidden) mesh.layers.mask=1
    for (const {mesh,boxes,matrices,colours} of this.partial) {
      mesh.count=boxes.length
      mesh.instanceMatrix.array.set(matrices); mesh.instanceColor!.array.set(colours)
      mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
    }
    this.hidden.length=this.partial.length=0
  }
}
