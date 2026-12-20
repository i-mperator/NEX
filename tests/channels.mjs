import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm,detachedChannel} from '../core/emit.mjs'
import {filterProgram} from '../core/filter.mjs'
import {liveProgram} from '../core/live.mjs'
import {rasterTree} from '../core/raster.mjs'

const source=`
  fn touch(v:u32)->u32 {
      if send(v) {return recv_or(43);}
      return 13;
  }
  fn work(a:u32)->u32 {
      if peer()==0 || !send(a) {return touch(a+1);}
      return touch(a-1)+recv_or(touch(0x80000000));
  }
`
const tree=parse(source)

test('Wasm imports only used endpoints and preserves call order and ordinary functions',()=>{
  const module=new WebAssembly.Module(emitWasm(tree))
  assert.deepEqual(WebAssembly.Module.imports(module).map(x=>x.name),['send','recv_or','peer'])
  assert.equal(new WebAssembly.Instance(module,{nexus:detachedChannel}).exports.work(0),13)
  const trace=[]
  const nexus={
    peer(){trace.push('peer');return 2},
    send(v){trace.push('send '+(v>>>0));return 1},
    recv_or(v){trace.push('recv '+(v>>>0));return v+1}
  }
  assert.equal(new WebAssembly.Instance(module,{nexus}).exports.work(0),89)
  assert.deepEqual(trace,['peer','send 0','send 4294967295','recv 43','send 2147483648','recv 43','recv 44'])
  for (const [body,names] of [['return peer();',['peer']],['return recv_or(7);',['recv_or']],
       ['if send(7){return 1;}return 0;',['send']],['return 1;',[]]]) {
    const m=new WebAssembly.Module(emitWasm(parse('fn f()->u32{'+body+'}')))
    assert.deepEqual(WebAssembly.Module.imports(m).map(x=>x.name),names)
  }
})

test('C11 supports detached and supplied channel bindings',()=>{
  writeFileSync('build/channel.c',emitC(tree)+`
    #ifdef NEX_CHANNEL
    static unsigned i;
    static uint32_t words[7];
    uint32_t nx_peer(void) {words[i++]=2;return 2;}
    _Bool nx_send(uint32_t v) {words[i++]=v;return 1;}
    uint32_t nx_recv_or(uint32_t v) {words[i++]=v;return v+1;}
    int main(void) {
        uint32_t expected[]={2,0,0xffffffff,43,0x80000000,43,44};
        if(nex_work(0)!=89 || i!=7)return 1;
        for(unsigned j=0;j<i;j++)if(words[j]!=expected[j])return 2;
        return 0;
    }
    #else
    int main(void) {return nex_work(0)!=13;}
    #endif`)
  for (const extra of [[],['-DNEX_CHANNEL']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11',...extra,'build/channel.c','-o','build/channel'])
    execFileSync('build/channel')
  }
})

test('default detached tools, frame callbacks, type errors and contextual names',()=>{
  const filter=filterProgram('fn filter(p:buf,n:u32,q:buf)->u32 {write32(q,0,recv_or(9)+peer());return 4;}')
  assert.deepEqual([...filter(new Uint8Array())],[9,0,0,0])
  const draw='fn draw(p:buf,k:u32,t:u32)->u32{write(p,0,recv_or(123));return 0;}'
  assert.equal(liveProgram(draw).next()[0],123)
  assert.equal(liveProgram(draw,0,{recv_or:()=>119}).next()[0],119)
  assert.throws(()=>rasterTree('fn pixel(x:u32,y:u32)->u32{return peer();}'),/канала/)
  for (const s of ['return send(0);','return peer(0);','return recv_or(-3);','if send(true){}return 0;'])
    assert.throws(()=>parse('fn f()->u32{'+s+'}'),SyntaxError)
  const old=parse('fn send()->u32{return 1;}fn recv_or()->u32{return 2;}fn peer(a:u32)->u32{return a+send()+recv_or();}')
  const module=new WebAssembly.Module(emitWasm(old))
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.equal(new WebAssembly.Instance(module).exports.peer(99),102)
})
