import test from 'node:test'
import assert from 'node:assert/strict'
import {keys,liveProgram,WIDTH,HEIGHT} from '../core/live.mjs'
import {readProject} from '../tools/project.mjs'

const source=readProject('examples/garden.nex',{library:true})
const garden=(seed=0)=>liveProgram(source,seed)

test('all eight garden voices have a lane and independent light levels',()=>{
  const game=garden(0x76543210)
  const frame=game.next()
  assert.equal(frame.length,WIDTH*HEIGHT)
  assert.ok(frame.every(x=>x<16))
  assert.equal(game.inks.length,16)
  assert.deepEqual([...game.state.slice(0,8)],[22,25,28,31,34,37,40,43])
  const levels=[1,2,3,4,5,6,7,0]
  game.next(0,0,levels.reduce((bits,l)=>bits<<3|l,0))
  assert.deepEqual([...game.state.slice(16,24)],levels)
  game.next(keys.note | (7<<keys.noteShift))
  assert.equal(game.state[23],7)
})

test('replanting at screen edges stays in bounds, grows to the target, and resets',()=>{
  const game=garden(),reference=garden()
  game.next()
  const cold=game.inks
  game.next(keys.action)
  assert.notDeepEqual(game.inks,cold)
  const click=(x,y)=>game.next(keys.mouse|(x<<8)|(y<<16))
  click(0,0)
  assert.equal(game.state[8],5)
  click(159,95)
  assert.equal(game.state[8],6)
  click(255,255)
  for(let i=0;i<80;i++) game.next()
  assert.equal(game.state[8],78)
  assert.equal(game.state[15],12)
  for(let i=0;i<game.frames;i++) reference.next()
  assert.deepEqual(game.next(keys.reset),reference.next())
  assert.deepEqual(game.inks,cold)
  assert.deepEqual(game.state,reference.state)
})

test('music changes the visible bloom even on a background surface',()=>{
  const silent=garden(),playing=garden()
  assert.deepEqual(silent.next(),playing.next())
  assert.notDeepEqual(silent.next(keys.background),playing.next(keys.background,0,0xffffff))
  assert.deepEqual([...playing.state.slice(16,24)],Array(8).fill(7))
})

test('number keys select a flower for bounded keyboard adjustments',()=>{
  const game=garden()
  game.next()
  const original=game.state.slice(0,8)
  game.next(keys.note | (4<<keys.noteShift))
  game.next(keys.up)
  assert.equal(game.state[4],original[4]+4)
  for(let i=0;i<20;i++) game.next(keys.down)
  original[4]=12
  assert.deepEqual(game.state.slice(0,8),original)
  for(let i=0;i<20;i++) game.next(keys.up)
  assert.equal(game.state[4],78)
  assert.equal(game.state[12],78)
})

test('the 128-column desktop crop keeps all eight flower cores visible',()=>{
  const app=garden(0x76543210)
  const pixels=app.next(keys.background)
  for(let i=0;i<8;i++) {
    const row=(88-app.state[i])*160
    const lane=pixels.slice(row+16+i*16,row+32+i*16)
    assert.ok(lane.includes(15),'missing flower in lane '+i)
  }
})
