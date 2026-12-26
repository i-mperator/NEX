import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'

const run=(source,size=0)=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(parse(source),{bufferSize:size}))).exports

test('choice binds below || and nests to the right in either arm',()=>{
  const {classify,sign,small}=run(`
    const Mask:u32 = false ? 0x00_00 : 0b1100_0011;
    const Low:i32 = Mask==195 ? -2_147_483_648 : 0;
    const Enabled:bool = Low<0 ? true : false;
    fn classify(n:u32)->u32 {
      return n==0 || n==1 ? n==0 ? 11 : 12 : n==2 ? 13 : 14;
    }
    fn sign(n:i32)->i32 {return Enabled && n<0 ? Low : 0;}
    fn small(n:u32)->bool {return n<3 ? n!=0 : n==10;}
  `)
  assert.deepEqual([0,1,2,3].map(classify),[11,12,13,14])
  assert.deepEqual([-1,0,1].map(sign),[-2147483648,0,0])
  assert.deepEqual([0,1,2,3,10].map(small),[0,1,1,0,1])
})

test('C11 and Wasm evaluate the condition once and only call the selected arm',()=>{
  const source=`
    fn mark(p:buf,digit:u32)->u32 {
      write(p,0,read(p,0)*10+digit);
      return digit;
    }
    fn choose(p:buf,n:u32)->u32 {
      let x:u32=mark(p,1)==n ? mark(p,2) : mark(p,3);
      return read(p,0)*10+x;
    }
  `
  const wasm=run(source,1)
  const memory=new Uint8Array(wasm.$memory.buffer)
  for(const [input,answer] of [[1,122],[0,133]]) {
    memory[0]=0
    assert.equal(wasm.choose(0,input),answer)
  }
  writeFileSync('build/choice.c',emitC(parse(source))+`
    int main(void) {
        uint8_t a=0, b=0;
        return nex_choose(&a,1)!=122 || nex_choose(&b,0)!=133;
    }
  `)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
    '-fno-sanitize-recover=all','build/choice.c','-o','build/choice'])
  execFileSync('build/choice',[],{timeout:3000})
})

test('bounds checks run in the selected branch only',()=>{
  const {safe}=run('fn safe(p:buf,n:u32)->u32{return n==0 ? 11 : read(p,n);}',1)
  assert.equal(safe(0,0),11)
  assert.throws(()=>safe(0,1),WebAssembly.RuntimeError)
})

test('both arms are type checked, including the dead arm of a constant',()=>{
  for(const source of [
    'fn f()->u32{return 1 ? 2 : 3;}',
    'fn f()->u32{return true ? 2 : false;}',
    'fn f()->bool{return false ? 1 : true;}',
    'fn f(n:u32)->i32{return true ? -1 : n;}',
    'fn f()->i32{return true ? -1 : 0x8000_0000;}',
    'fn f(p:buf)->u32{let q:buf=true ? p : p;return 0;}',
    'struct A{x:u8} fn f(a:A)->u32{let b:A=true ? a : a;return 0;}',
    'fn f()->u32{return false ? 1;}',
    'fn f()->u32{return 9/(true ? 3 : 1);}',
    'const N:u32=true ? 0 : false; fn f()->u32{return N;}',
    'const N:u32=true ? 0 : 7; fn f()->i32{return N;}'
  ]) assert.throws(()=>parse(source),SyntaxError,source)
})

test('binary, hex and decimal allow single internal digit separators',()=>{
  const {mask}=run('fn mask()->u32{return (0b1111_0000 << 24) | 0x00_ab_cd_00 | 2_55;}')
  assert.equal(mask()>>>0,0xf0abcdff)
  for(const n of ['0b','0b2','0b10_2','0b_01','0b10_','0b1__1','0x_1','0x1__1','0x0_g',
                 '1_','1__0','1_000a','4_294_967_296','0x1_0000_0000','0b1'+'0'.repeat(32)])
    assert.throws(()=>parse('fn f()->u32{return '+n+';}'),/integer/,n)
})
