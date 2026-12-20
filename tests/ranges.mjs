import {assertBytes} from './helpers/bytes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {liveProgram,DRAW_SIZE,STATE_OFFSET} from '../core/live.mjs'

const run=(tree,n)=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(tree,{bufferSize:n}))).exports

test('fill and overlapping ranges agree with copyWithin on Wasm and C',()=>{
  const tree=parse(readFileSync('fixtures/ranges.nex','utf8'))
  const n=8192
  const p=Buffer.from(Array.from({length:n},(_,i)=>(i*31+17)&255))
  const expected=Buffer.from(p)
  for(let i=0;i<512;i++) {
    const j=i*3571%7000
    const k=j+i*113%415
    const len=i*4177%749
    if(i%3===0) expected.fill((i*853+3)&255,j,j+len)
    else if(i%3===1) expected.copyWithin(k,j,j+len)
    else expected.copyWithin(j,k,k+len)
  }
  expected[0]=123
  expected[1]=65
  expected.fill(6,2,7)
  for (const bound of [0,n]) {
    const w=run(tree,bound)
    const mem=Buffer.from(w.$memory.buffer)
    p.copy(mem)
    assert.equal(w.filter(0,n,n),n)
    assert.deepEqual(mem.subarray(n,2*n),expected)
    assert.deepEqual(mem.subarray(0,n),p)
  }
  writeFileSync('build/ranges.c',emitC(tree)+`
    #include <stdio.h>
    int main(void) {
      uint8_t input[8192],output[8192]={0};
      if(fread(input,1,sizeof input,stdin)!=sizeof input)return 1;
      unsigned len=nex_filter(input,sizeof input,output);
      if(len!=8192 || fwrite(output,1,len,stdout)!=len)return 2;
    }`)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                      'build/ranges.c','-o','build/ranges'])
  assertBytes(execFileSync('build/ranges',{input:p,timeout:3000}),expected)
})

test('guard the whole range before any operation, including the fill value',()=>{
  const w=run(parse(`
    fn byte(p:buf)->u32 {write(p,0,9);return 123;}
    fn f(p:buf,i:u32,n:u32)->u32 {fill(p,i,n,byte(p));return read(p,0);}
    fn c(p:buf,i:u32,q:buf,j:u32,n:u32)->u32 {copy(p,i,q,j,n);return 0;}`),10)
  const mem=Buffer.from(w.$memory.buffer)
  mem.fill(0x33,40,50)
  const saved=Buffer.from(mem)
  for(const [offset,len] of [[11,0],[10,1],[9,2],[0,11],[1,-1],[-1,0],[-7,10]]) {
    assert.throws(()=>w.f(2,offset,len),WebAssembly.RuntimeError)
    assert.throws(()=>w.c(2,offset,40,0,len),WebAssembly.RuntimeError)
    assert.throws(()=>w.c(2,0,40,offset,len),WebAssembly.RuntimeError)
    assert.deepEqual(mem,saved)
  }
  assert.equal(w.f(2,10,0),9)
  assert.equal(w.c(2,10,40,10,0),0)
  assert.equal(w.c(2,0,40,0,10),0)
  assert.equal(mem[2],51)
  for (const s of ['fill(p,1,1,-1);','copy(p,1,0,1,1);','copy(p,1,p,1,false);'])
    assert.throws(()=>parse('fn f(p:buf)->u32{'+s+'return 0;}'),SyntaxError)
})

test('direct frame persists, accepts all event lanes, and owns exactly five pages',()=>{
  const game=liveProgram(`
    fn draw(p:buf,k:u32,t:u32,s:u32,held:u32,music:u32)->u32 {
      if t==2 {return 1;}
      if t==0 {fill(p,0,15360,s);}
      write(p,t,held);
      write32(p,16384,music);
      write(p,20479,k);
      return 0;
    }`,52)
  assert.equal(STATE_OFFSET,16384)
  assert.equal(DRAW_SIZE,20480)
  const a=game.next(7,53,0xabcd1234)
  assert.equal(a.length,15360)
  assert.equal(a[0],5)
  a.fill(0) // Guest memory is private even when the host reuses its output.
  assert.deepEqual([...game.state.slice(0,4)],[52,18,205,11])
  assert.equal(game.state.at(-1),7)
  const b=game.next(8,7)
  assert.deepEqual([...b.slice(0,3)],[5,7,52])
  assert.equal(b.at(-1),52)
  assert.equal(game.next(),null)
  assert.equal(game.next(),null)
  assert.equal(game.frames,2)
  assert.throws(()=>liveProgram('fn draw(p:buf,n:u32)->u32{return 0;}'),/expected draw/)
  assert.throws(()=>liveProgram('fn draw(p:buf,n:u32,t:u32)->u32{fill(p,1,20480,0);return 0;}').next(),
                WebAssembly.RuntimeError)
})
