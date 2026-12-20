import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'

const run=(tree,bufferSize)=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(tree,{bufferSize}))).exports

test('unaligned little endian words and eager nested division, including literal zero',()=>{
  const tree=parse(`
    fn record(p:buf,x:u32)->u32 {write(p,0,10*read(p,0)+x);return x;}
    fn f(p:buf)->u32 {
      let a:u32=div_or(record(p,1)*18,record(p,2),rem_or(record(p,3),0,99));
      write32(p,read(p,0)-122,(a<<24)|0x0321ba);
      write32(p,5,div_or(0xffffffff,0,read32(p,1)));
      return read32(p,div_or(a,3,7));
    }`)
  const bytes=[123,186,33,3,9,186,33,3,9]
  for(const size of [0,9,8192]) {
    const w=run(tree,size)
    assert.equal(w.f(31),0x21ba0903)
    assert.deepEqual([...new Uint8Array(w.$memory.buffer,31,9)],bytes)
  }
  writeFileSync('build/words.c',emitC(tree)+
    'int main(void) {uint8_t a[9]={0};uint8_t b[]={'+bytes.join(',')+'};'+
    'if(nex_f(a)!=0x21ba0903)return 1;for(int i=0;i<9;i++)if(a[i]!=b[i])return 2;return 0;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                      'build/words.c','-o','build/words'])
  execFileSync('build/words')
})

test('four bytes must fit before a store value is evaluated',()=>{
  const tree=parse(`
    fn change(p:buf)->u32 {write(p,0,1);return 0xffffffff;}
    fn get(p:buf,i:u32)->u32{return read32(p,i);}
    fn store(p:buf,i:u32)->u32{write32(p,i,change(p));return get(p,i);}`)
  for (const n of [1,2,3,4,7,4096,8192]) {
    const w=run(tree,n)
    for (const i of [Math.max(0,n-3),n-2,n-1,n,0xffffffff,0xfffffffd]) {
      assert.throws(()=>w.store(32,i),WebAssembly.RuntimeError)
      assert.throws(()=>w.get(32,i),WebAssembly.RuntimeError)
    }
    assert.ok(new Uint8Array(w.$memory.buffer).every(x=>x===0))
    if (n>=4) assert.equal(w.store(32,n-4),-1)
  }
})

test('checked word operations are contextual and reject type mismatches',()=>{
  for (const s of ['write32(n,0,n);','write32(p,-1,n);','write32(p,1,-1);',
                   'return read32(p,false);','return div_or(n,2,-1);',
                   'return rem_or(0,1,true);','return div_or(1,2);']) {
    assert.throws(()=>parse('fn f(p:buf,n:u32)->u32{'+s+'return 0;}'),SyntaxError)
  }
  const tree=parse(`
    fn div_or()->u32{return 3;}
    fn read32()->u32{return 2;}
    fn test(write32:u32)->u32 {write32=div_or()*read32()+write32;return write32;}`)
  assert.equal(run(tree,0).test(10),16)
})
