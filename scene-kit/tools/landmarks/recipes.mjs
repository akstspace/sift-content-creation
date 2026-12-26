import { Build } from './build.mjs'
import india from './india.mjs'
import asia from './asia.mjs'
import europe from './europe.mjs'
import world from './world.mjs'
import attractions from './attractions.mjs'

export const recipes = Object.freeze({ ...india, ...asia, ...europe, ...world, ...attractions })

export function landmark(id, file) {
  if (!Object.hasOwn(recipes,id)) throw new Error(`Unknown landmark: ${id}`)
  const b = new Build()
  recipes[id](b)
  const solid = b.solid.map(l => l.map(v => Math.round(v * 10) / 10))
  return { ...b.write(file,id), solid }
}
