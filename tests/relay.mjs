import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emitWasm,detachedChannel} from '../core/emit.mjs'
import {keys,liveProgram,liveTree,DRAW_SIZE} from '../core/live.mjs'
import {readProject} from '../tools/project.mjs'

const source=readProject('examples/relay.nex',{library:true})
const game=(seed=0)=>liveProgram(source,seed)
const board=app=>app.state[0] | app.state[1]<<8
const click=(x,y)=>keys.mouse | x<<8 | y<<16

// Compute the row/column masks geometrically, independently of beam().
function cross(i) {
  let bits=0
  for(let j=0;j<16;j++) if (i%4===j%4 || (i>>2)===(j>>2)) bits|=1<<j
  return bits
}

test('the compiled Relay transform solves all 65,536 boards',()=>{
  const module=new WebAssembly.Module(emitWasm(liveTree(source),{bufferSize:DRAW_SIZE}))
  const {transform}=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  for(let board=0;board<=0xffff;board++) {
    const taps=transform(board^0xffff)
    assert.ok(taps>=0 && taps<=0xffff)
    let result=board
    for(let i=0;i<16;i++) if (taps&(1<<i)) result^=cross(i)
    assert.equal(result,0xffff)
  }
})

test('all eight levels and seeded variants respond to hints and wait between turns',()=>{
  for (const seed of [0,1,0xdeadbeef,0xffffffff]) {
    const app=game(seed)
    app.next()
    for (let level=0;level<8;level++) {
      const first=app.next(keys.note | level<<keys.noteShift).slice()
      assert.equal(app.state[2],level)
      assert.notEqual(board(app),0xffff)
      assert.ok(first.every(v=>v<16))
      assert.equal(app.inks.length,16)
      assert.equal(app.waiting,true)
      let moves=0
      while (board(app)!==0xffff && moves<16) {
        const old=board(app)
        app.next(keys.enter)
        assert.equal(board(app),old)
        const chosen=app.state[3]
        app.next(keys.action)
        assert.equal(board(app),old^cross(chosen))
        assert.ok(app.waiting)
        moves++
      }
      assert.equal(board(app),0xffff)
      assert.equal(app.state[4],moves)
      assert.deepEqual(app.next(keys.reset),first)
    }
  }
})

test('pointer, keyboard, next level and bounded undo agree',()=>{
  const app=game()
  const original=app.next().slice()
  const before=board(app)
  assert.deepEqual(app.next(click(255,255)),original)
  assert.deepEqual(app.next(click(50,18)|keys.drag),original)
  app.next(click(70,38))
  assert.equal(board(app),0xffff)
  const solved=app.next().slice()
  assert.notDeepEqual(solved,original)
  assert.deepEqual(app.next(click(17,66)),original)
  assert.deepEqual(app.next(keys.action),solved)
  app.next(click(142,66))
  assert.equal(app.state[2],1)
  app.next(keys.note)
  app.next(keys.up)
  app.next(keys.left)
  assert.equal(app.state[3],0)
  app.next(keys.up)
  app.next(keys.left)
  assert.equal(app.state[3],15)
  app.next(click(142,66))
  assert.equal(app.state[3],5)
  for(let j=0;j<72;j++) app.next(click(50,18))
  assert.equal(board(app),before)
  assert.equal(app.state[6],64)
  for(let j=0;j<65;j++) app.next(keys.undo)
  assert.equal(board(app),before)
  assert.equal(app.state[4],8)
  assert.equal(app.state[6],0)
  assert.deepEqual(app.next(keys.reset),original)
})
