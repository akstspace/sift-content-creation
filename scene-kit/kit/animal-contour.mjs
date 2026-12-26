import { surfaceOf } from './surface.mjs'

// Refine the library's skinned, triangulated coats in their bind pose. Sharing
// one midpoint per indexed edge and using welded endpoint normals also keeps
// colour boundaries closed where the exporter split a primitive in two.
export function refineSkin(T, g) {
  const { position, normal, skinIndex, skinWeight, color } = g.attributes
  if (!g.index || !skinIndex || !skinWeight || !normal || g.groups.length || Object.keys(g.morphAttributes).length) return
  if (Object.keys(g.attributes).some(k => !['position','normal','skinIndex','skinWeight','color'].includes(k))) return
  const count = position.count, attrs = {}, edges = new Map(), index = []
  for (const [name,attr] of Object.entries(g.attributes)) {
    const data = attrs[name] = []
    for (let i=0; i<count; i++) for (let j=0; j<attr.itemSize; j++) data.push(attr.getComponent(i,j))
  }
  const a = new T.Vector3(), b = a.clone(), na = a.clone(), nb = a.clone(), push = a.clone()
  function midpoint(i,j) {
    if (i > j) [i,j] = [j,i]
    const key = i * count + j
    if (edges.has(key)) return edges.get(key)
    const at = attrs.position.length / 3
    edges.set(key,at)
    a.fromBufferAttribute(position,i); b.fromBufferAttribute(position,j).sub(a)
    na.fromBufferAttribute(normal,i); nb.fromBufferAttribute(normal,j)
    a.addScaledVector(b,.5)
    // Keep soles flat and avoid rounding across thin ear margins. All twelve
    // animated quadrupeds use Y for height and have soles close to zero.
    if (a.y > .18 && na.dot(nb) > -.2) {
      push.copy(nb).multiplyScalar(nb.dot(b)).addScaledVector(na,-na.dot(b))
      a.add(push.multiplyScalar(.097).clampLength(0, Math.min(.055,.085*b.length())))
    }
    attrs.position.push(a.x,a.y,a.z)
    na.add(nb)
    if (na.lengthSq() < 1e-10) na.copy(nb)
    na.normalize(); attrs.normal.push(na.x,na.y,na.z)
    if (color) for (let k=0; k<color.itemSize; k++) attrs.color.push((color.getComponent(i,k) + color.getComponent(j,k)) * .5)
    // Blending joint *numbers* folds the skin towards unrelated bones. Merge
    // the two palettes, retaining the four largest influences in stable order.
    const joints = new Map()
    for (const v of [i,j]) for (let k=0; k<4; k++) {
      const joint = skinIndex.getComponent(v,k), weight = skinWeight.getComponent(v,k)
      if (weight > 0) joints.set(joint,(joints.get(joint) ?? 0) + weight)
    }
    const top = [...joints].sort(([ia,wa],[ib,wb]) => wb-wa || ia-ib).slice(0,4)
    const sum = top.reduce((total,[,w])=>total+w,0)
    for (let k=0; k<4; k++) {
      attrs.skinIndex.push(top[k]?.[0] ?? 0)
      attrs.skinWeight.push(sum ? (top[k]?.[1] ?? 0) / sum : Number(k === 0))
    }
    return at
  }
  for (let i=0; i<g.index.count; i+=3) {
    const x = g.index.getX(i), y = g.index.getX(i+1), z = g.index.getX(i+2)
    const xy = midpoint(x,y), yz = midpoint(y,z), zx = midpoint(z,x)
    index.push(x,xy,zx, y,yz,xy, z,zx,yz, xy,yz,zx)
  }
  for (const [name,data] of Object.entries(attrs)) {
    const Attribute = name === 'skinIndex' ? T.Uint16BufferAttribute : T.Float32BufferAttribute
    g.setAttribute(name,new Attribute(data,g.attributes[name].itemSize))
  }
  g.setIndex(index)
  g.computeBoundingSphere(); g.computeBoundingBox()
  return true
}

/** After rounding the normals, before applying the grain of the coat. */
export function refineHerd(T, scene, asset) {
  const coats = new Map(), bounds = new T.Box3()
  scene.traverse(mesh => {
    if (!mesh.isSkinnedMesh || !refineSkin(T,mesh.geometry)) return
    bounds.union(mesh.geometry.boundingBox)
    const mat = mesh.material
    if (!mat.isMeshStandardMaterial || mat.map) return
    const family = surfaceOf(asset,mat.name,mesh.name)
    if (family !== 'hair' && family !== 'fleece') return
    // Split primitives share bones, even when each has a cloned Skeleton.
    const key = [family,mesh.skeleton?.bones[0]?.uuid,...mesh.matrixWorld.elements].join(':')
    if (!coats.has(key)) coats.set(key,[])
    coats.get(key).push(mesh)
  })
  for (const meshes of coats.values()) if (meshes.length > 1) blendCoat(T,meshes,bounds)
}

// Weld only the colour samples. A primitive can have several indices for
// every corner, and another primitive can touch it at just one point.
function coatGraph(T, meshes) {
  const sites = new Map(), parts = new Map()
  for (const mesh of meshes) {
    const { index, attributes:{ position } } = mesh.geometry
    const tint = mesh.material.color.clone().convertLinearToSRGB()
    const vertices = []
    parts.set(mesh,vertices)
    for (let i=0; i<position.count; i++) {
      const key = `${position.getX(i)},${position.getY(i)},${position.getZ(i)}`
      if (!sites.has(key)) sites.set(key,new Map())
      const site = sites.get(key)
      if (!site.has(mesh)) site.set(mesh,{site, tint, p:new T.Vector3().fromBufferAttribute(position,i), ring:new Map()})
      vertices.push(site.get(mesh))
    }
    for (let i=0; i<index.count; i+=3) {
      const a = vertices[index.getX(i)], b = vertices[index.getX(i+1)], c = vertices[index.getX(i+2)]
      a.ring.set(b.site,b).set(c.site,c)
      b.ring.set(c.site,c).set(a.site,a)
      c.ring.set(a.site,a).set(b.site,b)
    }
  }

  return {sites,parts}
}

function blendCoat(T, meshes, bounds) {
  const {sites,parts} = coatGraph(T,meshes)
  // Two copies must also share a neighbour: only a complete common edge
  // joins their fans. Give a three-colour junction one common sample too.
  const band = new Set()
  for (const site of sites.values()) {
    if (site.size < 2) continue
    const ends = new Map(), seam = new Set()
    for (const v of site.values()) for (const end of v.ring.keys()) {
      if (ends.has(end)) seam.add(ends.get(end)).add(v)
      else ends.set(end,v)
    }
    if (!seam.size) continue
    const [hub] = seam, mean = new T.Color(0)
    for (const v of seam) {
      mean.add(v.tint)
      v.hub = hub
      if (v !== hub) for (const [end,n] of v.ring) hub.ring.set(end,n)
    }
    hub.tint = mean.multiplyScalar(1/seam.size)
    band.add(hub)
  }

  // Two simultaneous passes round the sawteeth of the outline. Limit the
  // reach on long flank triangles; small markings get a finer feather.
  // Work in perceptual colour so cream doesn't swamp a dark neighbour.
  const height = bounds.max.y - bounds.min.y, sample = new T.Color()
  if (!band.size || height <= 0) return
  for (let pass=0; pass<2; pass++) {
    for (const v of [...band]) for (const n of v.ring.values()) band.add(n.hub ?? n)
    for (const v of band) {
      const mean = new T.Color(0)
      for (const n of v.ring.values()) {
        const weight = Math.min(1,.032*height/v.p.distanceTo(n.p))
        mean.add(sample.lerpColors(v.tint,(n.hub ?? n).tint,weight))
      }
      v.next = v.tint.clone().lerp(mean.multiplyScalar(1/v.ring.size),.68)
    }
    for (const v of band) v.tint = v.next
  }

  // Keep the original sole colour, even when it shares a coat material.
  const base = new T.Color()
  for (const [mesh,vertices] of parts) {
    if (!vertices.some(v => v.hub)) continue
    const old = mesh.material, g = mesh.geometry, source = old.vertexColors && g.attributes.color
    const color = source || new T.Float32BufferAttribute(vertices.length*3,3)
    for (let i=0; i<vertices.length; i++) {
      const v = vertices[i].hub ?? vertices[i]
      const amount = T.MathUtils.smoothstep((v.p.y-bounds.min.y)/height,.085,.14)
      if (band.has(v) && amount) sample.copy(v.tint).convertSRGBToLinear().lerp(old.color,1-amount)
      else sample.copy(old.color)
      if (source) sample.multiply(base.fromBufferAttribute(source,i))
      color.setXYZ(i,sample.r,sample.g,sample.b) // Preserve any authored alpha.
    }
    g.setAttribute('color',color)
    // Three multiplies vertex colour by the base before cover() and the
    // wet finish. Clone locally, retaining the hooks Material.copy omits.
    const mat = mesh.material = old.clone()
    mat.onBeforeCompile = old.onBeforeCompile
    mat.customProgramCacheKey = old.customProgramCacheKey
    mat.color.set(0xffffff)
    mat.vertexColors = true
  }
}
