// refineSkin leaves skipped primitives untouched. Recognise its four children:
// (a,ab,ca), (b,bc,ab), (c,ca,bc), (ab,bc,ca).
function refined(g) {
  const i = g.index?.array
  if (!i?.length || i.length % 12) return false
  for (let t=0; t<i.length; t+=12) {
    if (i[t+1] !== i[t+9] || i[t+5] !== i[t+9] || i[t+4] !== i[t+10] ||
        i[t+8] !== i[t+10] || i[t+7] !== i[t+11] || i[t+2] !== i[t+11]) return false
  }
  return true
}

// Use round's weld precision across primitive boundaries, in either direction.
const key = p => `${Math.round(p.x*1e4)},${Math.round(p.y*1e4)},${Math.round(p.z*1e4)}`
function edge(a,b) {
  const x = key(a), y = key(b)
  return x < y ? x+'|'+y : y+'|'+x
}

// Test exactly the coordinates that will be written to the Float32 attribute.
function flat(out,a,b) {
  out.set(Math.fround((a.x+b.x)/2),Math.fround((a.y+b.y)/2),Math.fround((a.z+b.z)/2))
}

export function preserveWinding(T,scene) {
  const meshes = new Set(), changed = new Set()
  scene.traverse(m => { if (m.isSkinnedMesh && refined(m.geometry)) meshes.add(m.geometry) })
  const [a,b,c,ab,bc,ca,d,e,f,n,u,v] = Array.from({length:12}, () => new T.Vector3())
  const cross = (x,y,z) => u.subVectors(y,x).cross(v.subVectors(z,x))
  const valid = (x,y,z) => cross(a,x,z).dot(n)>0 && cross(b,y,x).dot(n)>0 &&
                           cross(c,z,y).dot(n)>0 && cross(x,y,z).dot(n)>0
  let fixes = new Set()
  function midpoint(g,i,out,x,y) {
    const p = g.attributes.position
    if (!fixes.size || !fixes.has(edge(x,y))) return out.fromBufferAttribute(p,i)
    flat(out,x,y)
    p.setXYZ(i,out.x,out.y,out.z)
    changed.add(g)
  }
  // A shared edge correction can expose another fold. Each pass only removes
  // bulges, and the common case needs one scan and no edge keys.
  do {
    const next = new Set()
    for (const g of meshes) {
      const i = g.index.array, p = g.attributes.position
      for (let t=0; t<i.length; t+=12) {
        a.fromBufferAttribute(p,i[t]); b.fromBufferAttribute(p,i[t+3]); c.fromBufferAttribute(p,i[t+6])
        midpoint(g,i[t+9],ab,a,b); midpoint(g,i[t+10],bc,b,c); midpoint(g,i[t+11],ca,c,a)
        n.copy(cross(a,b,c))
        if (!n.lengthSq() || valid(ab,bc,ca)) continue
        flat(d,a,b); flat(e,b,c); flat(f,c,a)
        // Try the smallest subsets first so unrelated bulges survive.
        for (const mask of [1,2,4,3,5,6,7]) {
          if (!valid(mask&1 ? d : ab, mask&2 ? e : bc, mask&4 ? f : ca)) continue
          if (mask&1) next.add(edge(a,b))
          if (mask&2) next.add(edge(b,c))
          if (mask&4) next.add(edge(c,a))
          break
        }
      }
    }
    fixes = next
  } while (fixes.size)
  for (const g of changed) {
    g.attributes.position.needsUpdate = true
    g.computeBoundingSphere(); g.computeBoundingBox()
  }
}
