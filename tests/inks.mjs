import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {liveProgram} from '../core/live.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {rasterTree} from '../core/raster.mjs'

const source=`
fn draw(p:buf,k:u32,t:u32)->u32 {
    if t==0 || k!=0 {
        for j in 0..16 {write32(p,20416+j*4,0xaa001122+j*65536+k);}
        if !inks(p,20416) {return 1;}
        fill(p,20416,64,0);
    }
    for i in 0..16 {fill(p,i*960,960,i);}
    return 0;
}`
const colors=Array.from({length:16},(_,i)=>0x1122+65536*i)
test('a surface keeps the last copied color table, with a matching ROM preview',()=>{
  const game=liveProgram(source)
  assert.equal(game.inks,null)
  const frame=game.next()
  assert.deepEqual([...game.inks],colors)
  assert.equal(frame[959],0)
  assert.equal(frame[960],1)
  assert.equal(frame.at(-1),15)
  game.inks.fill(0)
  game.next()
  assert.deepEqual([...game.inks],colors)
  game.next(3)
  assert.deepEqual([...game.inks],colors.map(c=>c+3))
  writeFileSync('build/inks.nex',source)
  execFileSync('node',['tools/preview.mjs','build/inks.nex','build/inks.bin','0','1'])
  const preview=readFileSync('build/inks.bin')
  assert.equal(preview.length,61440+48)
  for(let i=0;i<16;i++) {
    assert.equal(preview.readUIntBE(61440+i*3,3),colors[i])
    assert.ok(preview.subarray(i*3840,(i+1)*3840).every(v=>v===i))
  }
})

test('inks checks 64 bytes, the host receives a single valid address',()=>{
  const tree=parse('fn color(a:buf,i:u32)->bool {return inks(a,i);}')
  for(const size of [0,63,64,4096,20480]) {
    const module=new WebAssembly.Module(emitWasm(tree,{bufferSize:size}))
    let called=0
    const {color}=new WebAssembly.Instance(module,{nexus:{inks:p=>{called++;return +(p>=0)}}}).exports
    for(const [p,i] of [[0,(size||262144)-63],[0,-1],[0xffffffff,1],[262081,0]]) {
      assert.throws(()=>color(p,i),WebAssembly.RuntimeError)
      assert.equal(called,0)
    }
    if(size!==63) assert.equal(color(0,(size||262144)-64),1)
  }
  writeFileSync('build/inks.c',emitC(tree)+`
    static uint8_t bytes[65];
    #ifdef NEX_INKS
    _Bool nx_inks(const uint8_t *p){return p==bytes+1;}
    #define EXPECTED 1
    #else
    #define EXPECTED 0
    #endif
    int main(void){return nex_color(bytes,1)!=EXPECTED;}
  `)
  for(const flags of [[],['-DNEX_INKS']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11',...flags,'build/inks.c','-o','build/inks'])
    execFileSync('build/inks')
  }
})

test('palette parameters, profile and earlier identifiers',()=>{
  for(const expr of ['inks(1,2)','inks(p,-1)','inks(p)','inks(p,1,2)'])
    assert.throws(()=>parse('fn f(p:buf)->bool{return '+expr+';}'),SyntaxError)
  assert.throws(()=>rasterTree(source),SyntaxError)
  const tree=parse('fn inks(n:u32)->u32{return n*2;}fn f()->u32{return inks(7);}')
  const module=new WebAssembly.Module(emitWasm(tree))
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.equal(new WebAssembly.Instance(module).exports.f(),14)
})
