import {assertBytes} from './helpers/bytes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC, emitWasm} from '../core/emit.mjs'

const source=`
const Min:i32 = -2147483648;
const Extreme:i32 = Min / -1;
const Last:i32 = ~i32(0x80000000);
const Zero:i32 = Min % -1;
const Direction:bool = Min < 0 && (Min >> 31) == -1;
fn add(a:i32,b:i32)->i32 {return a+b;}
fn product(a:i32,b:i32)->i32 {return a*b;}
fn compare(a:i32,b:i32)->i32 {
    if 0<a && a>b {return 1;}
    if a<b {return -1;}
    if a>=b && b<=a && a!=b {return 2;}
    return 0;
}
fn difference(a:i32,b:i32)->i32 {return a-b;}
fn negate(a:i32)->i32 {return -a;}
fn inv(a:i32)->i32 {return ~a;}
fn scaled(a:i32,n:u32)->i32 {return a<<n;}
fn lower(a:i32,n:u32)->i32 {return a>>n;}
fn quotient(a:i32)->i32 {return a / -1;}
fn offset(a:i32)->i32 {return a % -1;}
fn ratio(a:i32)->i32 {return a / -37;}
fn tail(a:i32)->i32 {return a % -37;}
fn combine(a:i32,b:i32)->i32 {return (a|b) ^ (a&~b);}
fn divide(a:i32,b:i32)->i32 {return div_or(a,b,13);}
fn remainder(a:i32,b:i32)->i32 {return rem_or(a,b,-13);}
fn unsigned(a:u32,b:u32)->u32 {return div_or(a,b,0xffff1234);}
fn modulo(a:u32,b:u32)->u32 {return rem_or(a,b,0xacdcffff);}
fn exchange(x:u32)->u32 {return u32(i32(x));}
fn loop()->i32 {
    let v:i32=0;
    for i in -5..4 {if i == -2 {continue;} v=v+i;}
    for i in (Last-1)..Last {v=add(v,1);}
    for i in 0..-1 {return Min;}
    if Direction && Extreme==Min && Zero==0 && Last==2147483647 {return v;}
    return 0;
}
`
const ops={
  add:(a,b)=>a+b,
  product:(a,b)=>a*b,
  difference:(a,b)=>a-b,
  compare:(a,b)=>a>b?(a>0n?1n:2n):a<b?-1n:0n,
  negate:a=>-a,
  inv:a=>~a,
  scaled:(a,b)=>a<<(b&31n),
  lower:(a,b)=>a>>(b&31n),
  quotient:a=>a/-1n,
  offset:a=>a%-1n,
  ratio:a=>a/-37n,
  tail:a=>a%-37n,
  combine:(a,b)=>(a|b)^(a&~b),
  divide:(a,b)=>b?a/b:13n,
  remainder:(a,b)=>b?a%b:-13n,
  unsigned:(a,b)=>b?BigInt.asUintN(32,a)/BigInt.asUintN(32,b):0xffff1234n,
  modulo:(a,b)=>b?BigInt.asUintN(32,a)%BigInt.asUintN(32,b):0xacdcffffn,
  exchange:a=>a
}

test('signed code agrees with BigInt on C11 (UBSan) and Wasm',()=>{
  const fs=parse(source)
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(fs))).exports
  assert.equal(wasm.loop(),-6) // sum(-5..3) minus the skipped -2, plus one
  const vectors=[]
  const edge=[-2147483648,-2147483647,-10000000,-1201,-37,-33,-32,-31,-2,-1,0,1,2,30,31,32,33,37,127,128,255,2147483646,2147483647]
  for(const a of edge) for(const b of edge) vectors.push([a,b])
  let seed=0x5ca7a
  const next=()=>seed=(Math.imul(seed,1664525)+1013904223)|0
  for(let i=0;i<2048;i++) vectors.push([next(),next()])
  const invocations=Object.entries(ops).map(([name,fn])=>
    'nex_'+name+'('+(fn.length===2?'a,b':'a')+')').join(', ')
  const harness=`
#include <stdio.h>
int main(void) {
    if (nex_loop()!=-6) return 1;
    int32_t xy[2];
    while (fread(xy,sizeof xy,1,stdin)) {
        int32_t a=xy[0], b=xy[1];
        uint32_t out[]={${invocations}};
        if (fwrite(out,sizeof out,1,stdout)!=1) return 2;
    }
}
`
  writeFileSync('build/signed.c',emitC(fs)+harness)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                      'build/signed.c','-o','build/signed'])
  const bytes=Buffer.from(new Int32Array(vectors.flat()).buffer)
  const results=execFileSync('build/signed',{input:bytes,timeout:5000})
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-DNEX_PORTABLE_SHIFT',
                      '-fsanitize=undefined','-fno-sanitize-recover=all','build/signed.c','-o','build/portable-shift'])
  assertBytes(execFileSync('build/portable-shift',{input:bytes,timeout:5000}),results)
  let k=0
  for (const [a,b] of vectors) {
    for (const [name,fn] of Object.entries(ops)) {
      const expected=Number(BigInt.asIntN(32,fn(BigInt(a),BigInt(b))))
      const label=name+'('+a+', '+b+')'
      assert.equal(wasm[name](a,b),expected,label)
      assert.equal(results.readInt32LE(k),expected,label)
      k+=4
    }
  }
  assert.equal(k,results.length)
})

test('signed conversions are explicit and preserve older contextual names',()=>{
  for (const s of [
    'let x:i32=2147483648;', 'let x:i32=-2147483649;', 'let x:u32=-1;',
    'let x:i32=1;let y:u32=1; x=x+y;', 'let x:i32=1;let y:u32=1; x=y;',
    'let s:i32=-n;', 'let s:i32=i32(true);', 'let s:i32=i32(n)>>-1;',
    'for i in -2..n {}', 'let x:i32=-8/0;', 'let x:i32=0; x=x/-0;'
  ]) assert.throws(()=>parse('fn f(n:u32)->u32{'+s+'return 0;}'), SyntaxError,s)
  const tree=parse('fn i32(i32:u32)->u32{return i32+1;} fn test()->u32{return i32(31);}')
  const wasm=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(tree))).exports
  assert.equal(wasm.test(),32)
})
