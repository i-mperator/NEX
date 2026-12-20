import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {liveProgram} from '../core/live.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {filterProgram} from '../core/filter.mjs'

const source=`
fn choose(v:bool)->u32 {if v {return 31;} return 47;}
fn draw(p:buf,k:u32,t:u32)->u32 {
    fill(p,16384,4096,0xc0+t);
    fill(p,0,43,choose(offer(p,16384,k)));
    fill(p,16384,4096,0);
    return 0;
}`
test('offer snapshots only accepted bytes, preserving nested fill length and previous values',()=>{
  let outside
  const app=liveProgram(source,0,{offer(data){outside=data;return data.length>1}})
  assert.equal(app.document,null)
  const frame=app.next(4096)
  assert.ok(frame.slice(0,43).every(n=>n===31))
  assert.equal(frame[43],0)
  assert.ok(app.state.every(v=>v===0))
  assert.equal(outside.length,4096)
  outside.fill(0)
  app.document.fill(1)
  assert.deepEqual(app.document,new Uint8Array(4096).fill(192))
  assert.equal(app.next(0)[0],47)
  assert.equal(app.next(1)[0],47)
  assert.deepEqual(app.document,new Uint8Array(4096).fill(192))
  assert.equal(app.next(3)[0],31)
  assert.deepEqual([...app.document],[195,195,195])
  assert.throws(()=>app.next(4097),WebAssembly.RuntimeError)
  assert.deepEqual([...app.document],[195,195,195])
  const filter=filterProgram('fn filter(p:buf,n:u32,b:buf)->u32{if offer(p,0,n){return 1;}return 0;}')
  assert.equal(filter(new Uint8Array([5])).length,0)
})
test('offer rejects oversized documents, traps outside of the source range and evaluates arguments in order',()=>{
  const tree=parse(`
    fn record(p:buf,v:u32)->u32 {write(p,0,read(p,0)*10+v);return v;}
    fn address(p:buf)->buf {write(p,0,1);return p;}
    fn use(p:buf)->bool{return offer(address(p),record(p,2),record(p,3));}
    fn attempt(p:buf,i:u32,n:u32)->bool{return offer(p,i,n);}
  `)
  for (const size of [0,8192,20480,262144]) {
    const cap=size||262144,trace=[]
    const {use,attempt,$memory}=new WebAssembly.Instance(
      new WebAssembly.Module(emitWasm(tree,{bufferSize:size})),
      {nexus:{offer:(p,n)=>{trace.push([p,n]);return 1}}}).exports
    assert.equal(use(31),1)
    assert.equal(new Uint8Array($memory.buffer)[31],123)
    assert.equal(attempt(0,cap-4096,4096),1)
    assert.equal(attempt(0,cap,0),0)
    assert.equal(attempt(0,0,4097),0)
    for (const args of [[0,cap,1],[0,cap-1,2],[0,1,cap],[0,0,-1],[0,-1,1],[-1,1,1],[262140,2,3]])
      assert.throws(()=>attempt(...args),WebAssembly.RuntimeError)
    assert.deepEqual(trace,[[33,3],[cap-4096,4096]])
  }
  writeFileSync('build/offer.c',emitC(tree)+`
    static uint8_t bytes[8192];
    #ifdef NEX_OFFER
    _Bool nx_offer(const uint8_t *p,uint32_t n){return p==bytes+2 && n>=3;}
    #define EXPECTED 1
    #else
    #define EXPECTED 0
    #endif
    int main(void) {
      if(nex_use(bytes)!=EXPECTED || bytes[0]!=123)return 1;
      if(nex_attempt(bytes,2,4096)!=EXPECTED || nex_attempt(bytes,2,4097) || nex_attempt(bytes,2,0))return 2;
      return 0;
    }
  `)
  for(const flags of [[],['-DNEX_OFFER']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11',...flags,'build/offer.c','-o','build/offer'])
    execFileSync('build/offer')
  }
})
test('offer is a typed contextual function',()=>{
  for (const e of ['offer(p,0,-1)','offer(p,false,1)','offer(1,2,3)','offer(p,0)'])
    assert.throws(()=>parse('fn f(p:buf)->bool{return '+e+';}'),SyntaxError)
  const tree=parse('fn offer()->u32{return 64;}fn f()->u32{return offer();}')
  const module=new WebAssembly.Module(emitWasm(tree))
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.equal(new WebAssembly.Instance(module).exports.f(),64)
})
