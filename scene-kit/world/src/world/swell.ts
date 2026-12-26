import * as THREE from 'three'
import { effectValue, type Effects } from '../effects/controls'

// Oceanographic convention here is direction of travel, clockwise from -Z.
// Each train packs the wave vector (radians/m), height (m) and phase (radians).
// Keep the low frequencies explicit so boats, birds and water share one surface.
const tau = 2 * Math.PI
const trains = [
  [9.8, .052, 0, 1.53], [5.4, .024, -.46, 4.12], [3.7, .013, .74, .6], [2.4, .007, 2.37, 3.2],
].map(([length, height, turn, start]) => {
  const k = tau / length
  return { k, height, turn, start, frequency: Math.sqrt(9.81 * k) }
})

export const swellUniforms = {
  uSwell: { value: trains.map(() => new THREE.Vector4()) },
  uWaveStrength: { value: 1 }, uWaveTime: { value: 0 },
  uWaveTurn: { value: new THREE.Vector2(1, 0) },
}
let speed = 1, angle = 0, previous = NaN, phase = 0

export function configureWaves(options: Effects) {
  speed = effectValue(options,'waveSpeed')
  angle = (effectValue(options,'waveDirection') - 90) * Math.PI / 180
  swellUniforms.uWaveStrength.value = effectValue(options,'waveStrength')
  // The short-wave texture was generated around a bearing of .5 radians.
  swellUniforms.uWaveTurn.value.set(Math.cos(angle - .5), Math.sin(angle - .5))
}

/** Advance even on skipped draws. Start a take at its absolute film time;
 * integrate subsequent speed changes without shifting the crests abruptly. */
export function advanceWaves(time: number, rough: number) {
  const dt = time - previous
  phase = dt >= 0 && dt < .5 ? phase + dt * speed : time * speed
  previous = time
  swellUniforms.uWaveTime.value = phase
  const height = swellUniforms.uWaveStrength.value * (.075 + .925 * rough)
  trains.forEach(({k,turn,start,frequency,height:h}, i) => {
    swellUniforms.uSwell.value[i].set(k*Math.cos(angle+turn), k*Math.sin(angle+turn), height*h, (start - frequency*phase) % tau)
  })
}

export function swellHeight(x: number, z: number) {
  let height = 0
  for (const w of swellUniforms.uSwell.value) height += w.z * Math.sin(x*w.x + z*w.y + w.w)
  return height
}

// xy is the exact gradient of height z. Use the same trains for lighting,
// displacement and mooring motion. The camera never enters the phase.
export const SWELL = /* glsl */ `
  uniform vec4 uSwell[${trains.length}];
  vec3 swellAt(vec2 metres) {
    vec3 surface = vec3(0.);
    for (int i = 0; i < ${trains.length}; i++) {
      vec4 w = uSwell[i];
      float phase = dot(metres, w.xy) + w.w;
      surface += vec3(w.xy * cos(phase), sin(phase)) * w.z;
    }
    return surface;
  }`

/** Stencil masks retain the exact mapped shoreline. A single connected grid
 * gives short, world-aligned edges under the camera and long ones past the
 * swell fade. No per-tile subdivision cracks or per-frame geometry uploads. */
export function swellGrid() {
  const axis = Array.from({length: 80}, (_,i) => (i+1)*.25)
  for (let i=1;i<=38;i++) axis.push(20 + i*.25 + .029*i*i)
  axis.push(80, 120, 240, 512, 1024, 2048)
  const xs = [...axis.map(x => -x).reverse(),0,...axis], n = xs.length
  const positions = [], indices = []
  for (const z of xs) for (const x of xs) positions.push(x,0,z)
  for (let i=0;i<n-1;i++) for (let j=0;j<n-1;j++) {
    const a = i*n+j
    indices.push(a,a+n,a+1,a+1,a+n,a+n+1)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setIndex(indices)
  return g
}

configureWaves({})
