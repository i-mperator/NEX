import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { parse } from '../core/frontend.mjs'
import { emitC, emitWasm } from '../core/emit.mjs'

test('C11 and Wasm agree on arithmetic, memory and operand order', () => {
  const tree = parse(readFileSync('examples/fib.nex','utf8')+`
    fn inc(a:buf)->u32 {
      write(a, 0, read(a,0)+1);
      return read(a,0);
    }
    fn main(a:buf)->u32 {
      write(a,0,254);
      let result:u32 = inc(a) * 2 + inc(a);
      if (0 - 1) > 0x7fffffff {
        let x:u32 = 0xffffffff;
        result = result + (x >> 63) + (1 << 32);
      }
      return result + fib(10);
    }`)
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(emitWasm(tree))).exports
  assert.equal(wasm.main(0),567)
  writeFileSync('build/check.c', emitC(tree)+'int main(void) { uint8_t x; return nex_main(&x)!=567; }')
  execFileSync('gcc',['-O3','-std=c11','build/check.c','-o','build/check'])
  execFileSync('build/check')
})
for (const [body,expected] of [
  ['let x:u32 = true;', 'expected u32'],
  ['let x:u32 = x;', 'unknown variable'],
  ['if 1 {}','expected bool'],
  ['let x:u32=1; let x:u32=2;', 'duplicate variable'],
  ['return 2;','unreachable'],
  ['let x:u32=3%0;', 'modulus'],
  ['let x:u32=4294967296;', 'out of range'],
  ['if true {let z:u32=0;} z=0;', 'unknown variable'],
  ['let x:u32=foo();', 'unknown function'],
  ['let x:u32=read(0,0);','expected buf']
]) test('diagnostic: '+body, () => {
  assert.throws(()=>parse('fn f()->u32 {\n'+body+' return 0; }'), new RegExp('2:[0-9]+: .*'+expected))
})
test('large function and LEB128 constants',()=>{
  const statements = Array.from({length:180},(_,i)=>'let a'+i+':u32='+i+';').join('')
  const bytes = emitWasm(parse('fn f()->u32{'+statements+'return a179+0x80000000;}'))
  assert.equal(new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.f()>>>0,2147483827)
})

test('ranges, ordered effects and short circuit boolean expressions',()=>{
  const fs=parse(`
    fn advance(p:buf)->u32 {
      write(p,0,read(p,0)+1);
      return read(p,0);
    }
    fn eval(p:buf)->u32 {
      write(p,0,0);
      let value:u32=0;
      if false && advance(p)>0 || !false || advance(p)>0 { value=1; }
      for i in advance(p)..advance(p)+2 {
        let q:u32 = advance(p);
        for j in 0..i { value=value+q+j; }
      }
      for i in 0xffffffff..1 { value=0; }
      return value+read(p,0)+(~0/0x10000000);
    }`)
  // endpoints 1,4, then 3+(4+5)+(5+6+7) + initial 1 + 5 + 15
  const w=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(fs))).exports
  assert.equal(w.eval(0),51)
  writeFileSync('build/range.c',emitC(fs)+'int main(void) {uint8_t x; return nex_eval(&x)!=51;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','build/range.c','-o','build/range'])
  execFileSync('build/range')
})
for (const [body,expected] of [
  ['let x:u32=1/0;', 'divisor'], ['let x:u32=1/(1+2);', 'divisor'],
  ['if !1 {}','expected bool'],['let x:u32=~true;','expected u32'],
  ['if true && 3 {}','expected bool'],['if 0 || false {}','expected bool'],
  ['for i in false..2 {}','expected u32'],['for i in 0..1 {i=4;}','read-only'],
  ['for i in 0..2 {} return i;','unknown variable']
]) test('NEX 0.2 diagnostic: '+body, () => {
  assert.throws(()=>parse('fn f()->u32 {\n'+body+' return 0; }'),new RegExp(expected))
})

test('named constants, else-if and nearest loop exits agree on C11 and Wasm',()=>{
  const fs=parse(`
    const Width:u32 = 4;
    const Edge:u32 = Width * 3 / (Width - 1);
    const Last:u32 = 0xffffffff * 0xffffffff + Edge;
    const Active:bool = Last == 5 && !false;
    const Mask:u32 = ~(1 << 33);
    fn bump(a:buf)->u32 {
      write(a,0,read(a,0)+1);
      return read(a,0);
    }
    fn eval(p:buf)->u32 {
      write(p,0,0);
      let value:u32=0;
      for i in bump(p)..bump(p)+Width {
        if i==2 {continue;} else if i>4 {break;}
        let j:u32=0;
        while j<Last {
          j=j+1;
          if j==1 {continue;}
          if j>3 {break;} else if Active {value=value+i*j;}
        }
      }
      while true {
        for k in 0..Last {
          if k<Width {if Active {continue;}}
          value=value+1;
        }
        break;
      }
      return value+read(p,0)+(Mask&7)+Last/Edge;
    }`)
  // Outer indices 1,3,4; inner indices 2,3. Endpoints called exactly twice.
  const w=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(fs))).exports
  assert.equal(w.eval(0),49)
  writeFileSync('build/control.c',emitC(fs)+'int main(void){uint8_t b;return nex_eval(&b)!=49;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','build/control.c','-o','build/control'])
  execFileSync('build/control',[],{timeout:1000})
})

for(const [src,error] of [
  ['const x:u32=1; const x:bool=true;', /duplicate/],
  ['const x:u32=y; const y:u32=1;', /unknown/],
  ['const x:bool=1;',/expected bool/],
  ['const y:u32=7\u002F(3-3);',/divisor/],
  ['const p:buf=0;',/buf/],
  ['const q:u32=read(p,0);',/constant/],
  ['const x:u32=1; fn f(x:u32)->u32{return x;}',/duplicate/],
  ['fn h()->u32{return 1;} const x:u32=2;',/before/],
  ['const x:u32=0; fn h()->u32{x=2;return x;}',/read-only/],
  ['fn h()->u32{if true {break;} return 1;}',/loop/],
  ['fn h()->u32{continue; return 0;}',/loop/],
  ['fn h()->u32{while true {break; return 2;} return 0;}',/unreachable/]
]) test('NEX control diagnostic '+src,()=>{
  assert.throws(()=>parse(src+' fn extra()->u32{return 1;}'),error)
})

test('old programs can still use contextual names as ordinary identifiers',()=>{
  const tree=parse('fn break(const:u32)->u32{let continue:u32=const;continue=continue+1;return continue;}')
  const w=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(tree))).exports
  assert.equal(w.break(42),43)
})
