import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {rasterTree} from '../core/raster.mjs'

test('UTF-8 put, byte literals, escapes and left-to-right writes on C11 and Wasm',()=>{
  const tree=parse(String.raw`
    const NL:u32='\n';
    fn begin(p:buf)->buf {write(p,0,'A');return p;}
    fn f(p:buf)->u32 {
      let i:u32=put(begin(p),read(p,0)-64,"Я // ☀");
      i=put(p,put(p,i,"\n\t\""),"\\\0'");
      write(p,i,NL+'0');
      write(p,i+1,'\xC1');
      return put(p,put(p,i+2,"\x00\x7f\x80\xae\xFE\xffA\\xFFы"),"");
    }`)
  const expected=Buffer.concat([Buffer.from("AЯ // ☀\n\t\"\\\0':"),
    Buffer.from([193,0,127,128,174,254,255]),Buffer.from('A\\xFFы')])
  for(const size of [0,4096]) {
    const w=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(tree,{bufferSize:size}))).exports
    assert.equal(w.f(128),expected.length)
    assert.deepEqual(Buffer.from(w.$memory.buffer,128,expected.length),expected)
  }
  writeFileSync('build/text.c',emitC(tree)+
    'int main(void) {uint8_t a[64]={0}; uint32_t n=nex_f(a);'+
    'uint8_t b[]={'+expected.join(',')+'};if(n!=sizeof b)return 2;'+
    'for (uint32_t i=0;i<n;i++) {if(a[i]!=b[i])return 1;}return 0;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','build/text.c','-o','build/text'])
  execFileSync('build/text')
})
test('put checks the entire range before writing a byte',()=>{
  const f=parse('fn f(p:buf,i:u32)->u32{return put(p,i,"Я");}')
  const w=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(f,{bufferSize:4096}))).exports
  for (const i of [4095,4096,0xffffffff])
    assert.throws(()=>w.f(0,i),WebAssembly.RuntimeError)
  assert.equal(new Uint8Array(w.$memory.buffer)[4095],0)
  assert.equal(w.f(0,4094),4096)
  assert.throws(()=>emitWasm(f,{bufferSize:1}),RangeError)
  assert.throws(()=>rasterTree('fn f(p:buf)->u32{return put(p,0,"text");}'),/buf/)
})
for (const [value,pattern] of [
  ["'я'",/one byte/], ["''",/one byte/], ["'ab'",/one byte/],
  ["'\\x0'",/two hex/], ["'\\xj2'",/two hex/], ["'\\x0я'",/two hex/], ["'\\x'",/two hex/],
  [String.raw`'\q'`,/escape/],['put(p,0,"abc)',/quoted/],
  ['put(p,1,1)',/quoted/],['put(p,false,"a")',/u32/]
]) test('text diagnostic '+value,()=>{
  assert.throws(()=>parse('fn f(p:buf)->u32{return '+value+';}'),pattern)
})
