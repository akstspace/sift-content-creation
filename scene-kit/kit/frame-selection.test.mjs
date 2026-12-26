import assert from 'node:assert/strict'
import test from 'node:test'
import { EventEmitter } from 'node:events'
import { checkShaders, watchShaders } from './stage.mjs'
import { selectFrames } from './frame-selection.mjs'

test('one rejected shader fails its shot even if later frames succeed', () => {
  const page = new EventEmitter(), next = new EventEmitter()
  watchShaders(page, 'opening')
  watchShaders(next, 'second')
  const log = text => page.emit('console', { type: () => 'error', text: () => text })
  log('Failed to load resource: 503')
  assert.doesNotThrow(() => checkShaders(page))
  log('THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false\nundeclared identifier')
  log('THREE.WebGLProgram: Shader Error 1')
  assert.throws(() => checkShaders(page), /opening: shader compilation failed.*Shader Error 0/)
  assert.doesNotThrow(() => checkShaders(next))
  next.emit('console',{type:()=> 'warning',text:()=> 'No room on the street sheet for vending'})
  assert.throws(() => checkShaders(next), /second: No room on the street sheet for vending/)
})

test('inspection uses zero-based inclusive ranges in simulation order', () => {
  assert.deepEqual(selectFrames('47, 21-24,0,20-21,23', 48), [0,20,21,22,23,24,47])
  assert.deepEqual(selectFrames('0', 1), [0])
})

test('invalid, reversed, missing and excessive frame selections fail before recording', () => {
  for (const spec of [undefined, '', '4,', '3-1', '-1', '1.2', '1-48', '3;4', true]) {
    assert.throws(() => selectFrames(spec, 48), /frame/i)
  }
  assert.throws(() => selectFrames('0-100000000', 100000001), /120/)
})
