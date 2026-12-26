import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {emitC, emitWasm, detachedChannel} from '../core/emit.mjs'
import {keys, liveProgram, liveTree, DRAW_SIZE, STATE_OFFSET} from '../core/live.mjs'
import {readProject} from '../tools/project.mjs'

const source=readProject('examples/koi.nex',{library:true})
const tree=liveTree(source)
const width=41, height=24, cells=width*height
const touch=(x,y)=>keys.mouse | (x<<8) | (y<<16)
const key=i=>keys.note | i<<keys.noteShift

test('the signed height solver follows an independent stencil and leaves the rim fixed',()=>{
  const module=new WebAssembly.Module(emitWasm(tree,{bufferSize:DRAW_SIZE}))
  const {advance,splash,$memory}=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  const a=new Int16Array($memory.buffer,0,cells)
  const b=new Int16Array($memory.buffer,a.byteLength,cells)
  assert.equal(splash(0,0,0,3000),width+1)
  assert.equal(a[width+1],1800)
  assert.equal(splash(0,255,255,-2050),cells-width-2)
  assert.equal(a[cells-width-2],-1800)
  for(let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
    a[x+y*width]=(x*83+y*571)%3601-1800
    b[x+y*width]=(x*947-y*129+5000)%3601-1800
  }
  let now=a.slice(),old=b.slice()
  for(let step=0;step<64;step++) {
    const next=new Int16Array(cells)
    for (let y=1;y<height-1;y++) for(let x=1;x<width-1;x++) {
      const i=x+y*width
      let total=2*now[i]
      for(const d of [width,1,-1,-width]) total+=now[i+d]
      const v=Math.trunc(total/3)-old[i]
      next[i]=Math.max(-1800,Math.min(1800,Math.trunc(v*31/32)))
    }
    const [input,output]=step&1 ? [b,a] : [a,b]
    advance(input.byteOffset,output.byteOffset)
    assert.deepEqual(input,now)
    assert.deepEqual(output,next)
    old=now
    now=next
  }
})

test('controls disturb the pond, preserve the border and reset all hidden state',()=>{
  const app=liveProgram(source,73)
  const initial=app.next().slice(), state=app.state.slice(), day=app.inks
  assert.ok(new Set(initial).size>=12)
  assert.equal(new Set(day).size,16)
  const night=app.next(keys.action)
  assert.notDeepEqual(day,app.inks)
  assert.ok(night.every(v=>v<16))
  const quiet=liveProgram(source,73)
  quiet.next()
  const drops=new Set()
  for(let i=0;i<8;i++) {
    app.next(keys.reset)
    app.next(key(i))
    const heights=new Int16Array(app.state.buffer,app.state.byteOffset+10+2*cells,cells)
    // The second tick injects a drop in the previously displayed plane.
    const expected=3+5*i+(6+(i*7)%13)*width
    const reference=new Int16Array(state.buffer,10+2*cells,cells)
    assert.equal(heights[expected],Math.min(1800,reference[expected]+960))
    drops.add(expected)
  }
  assert.equal(drops.size,8)
  for(let t=0;t<120;t++) {
    const event=t===0 ? keys.enter : touch(t*71&255,t*53&255)|keys.drag
    const frame=app.next(event,0,(t*1345973)&0xfffffff)
    assert.ok(frame.every(v=>v<16))
    const fields=new Int16Array(app.state.buffer,app.state.byteOffset+10,2*cells)
    for(let i=0;i<fields.length;i++) {
      const x=i%width,y=Math.floor(i/width)%height
      if (!x || !y || x===width-1 || y===height-1) assert.equal(fields[i],0)
      else assert.ok(Math.abs(fields[i])<=1800)
    }
    assert.ok(app.state.subarray(10+4*cells).every(v=>v===0))
  }
  assert.deepEqual(app.next(keys.reset),initial)
  assert.deepEqual(app.state,state)
  assert.deepEqual(app.inks,day)
  assert.notDeepEqual(app.next(0,0,7<<21),quiet.next())
  app.next(keys.reset)
  app.next(keys.enter)
  quiet.next()
  app.next()
  assert.notDeepEqual(quiet.next(),app.next())
})

test('generated C11 and live Wasm agree on pixels, palette and state across input traces',()=>{
  assert.ok(readFileSync('examples/koi.nex').length<=8192)
  const app=liveProgram(source,0xdeadbeef)
  const trace=[0,keys.action,keys.enter,key(0),key(7),touch(2,91),
    touch(115,40)|keys.drag,touch(255,255),keys.reset,keys.enter,keys.action,
    ...Array(24).fill(0)].map((event,t)=>[event>>>0,t===8 ? 0 : (t*196613)&0xfffffff])
  writeFileSync('build/koi.c',emitC(tree)+`
    #include <stdio.h>
    int main(void) {
      uint8_t canvas[${DRAW_SIZE}]={0};
      const uint32_t events[][2]={${trace.map(pair=>'{'+pair+'}')}};
      for (unsigned i=0;i<sizeof events/sizeof *events;i++) {
        if (nex_draw(canvas,events[i][0],i,0xdeadbeef,0,events[i][1])) return 1;
        if (fwrite(canvas,1,sizeof canvas,stdout)!=sizeof canvas) return 2;
      }
      return 0;
    }`)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
                       '-fno-sanitize-recover=all','build/koi.c','-o','build/koi'],{timeout:15000})
  const bytes=execFileSync('build/koi',{timeout:10000,maxBuffer:DRAW_SIZE*trace.length+1})
  assert.equal(bytes.length,DRAW_SIZE*trace.length)
  for(let t=0;t<trace.length;t++) {
    const [event,music]=trace[t]
    const frame=app.next(event,0,music)
    const raw=bytes.subarray(t*DRAW_SIZE,(t+1)*DRAW_SIZE)
    assert.ok(raw.subarray(0,frame.length).equals(frame),'pixels at '+t)
    for(let i=0;i<16;i++) assert.equal(raw.readUInt32LE(frame.length+4*i),app.inks[i])
    assert.ok(raw.subarray(STATE_OFFSET).equals(app.state),'state at '+t)
  }
})
