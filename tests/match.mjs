import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {rasterTree} from '../core/raster.mjs'

const run=(text,bufferSize=0)=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(parse(text),{bufferSize}))).exports

test('integer labels keep their type and can be constant expressions',()=>{
  const api=run(`
    const Key:u32=0b1010;
    const Low:i32=match(Key){ 2*5 => -2_147_483_648, _ => 0 };
    const Visible:bool=match(Low){ 0=>false, _=>true, };
    fn f(x:i32)->i32 {
      return match(x){0=>1,Low=>2, -1=>Low, _=>x}+1;
    }
    fn g(n:u32)->bool {return match(n){Key=>Visible, 'x'=>n>0, 0xFFFF_FFFF=>true, _=>false};}
    fn h(n:u32)->u32 {return match(n+1){1=>2,2=>3,_=>5}*3;}
  `)
  assert.deepEqual([0,-2147483648,-1,50].map(api.f),[2,3,-2147483647,51])
  assert.deepEqual([10,120,-1,9].map(api.g),[1,1,1,0])
  assert.deepEqual([0,1,2].map(api.h),[6,9,15])
})

test('C11 and Wasm evaluate one subject and one arm including nested effects',()=>{
  const source=`
    fn stamp(p:buf,d:u32)->u32 {write(p,0,read(p,0)*10+d);return d;}
    fn run(p:buf,n:u32)->u32 {
      let x:u32=match(stamp(p,n)){
        0=>stamp(p,3),
        1=>stamp(p,4),
        2=>match(stamp(p,4)){4=>stamp(p,5),_=>stamp(p,8)},
        _=>stamp(p,6),
      };
      return read(p,0)*10+x;
    }
    fn signed(n:i32)->i32 {
      return match(n){-2147483648=>7, 0=>-2, _=>n};
    }
  `
  const api=run(source,1)
  const byte=new Uint8Array(api.$memory.buffer)
  for(const [input,answer] of [33,144,2455,366].entries()) {
    byte[0]=0
    assert.equal(api.run(0,input),answer)
  }
  assert.equal(api.signed(-2147483648),7)
  const path='build/match'
  writeFileSync(path+'.c',emitC(parse(source))+`
    int main(void) {
        uint8_t bytes[4]={0};
        return nex_run(bytes,0)!=33 || nex_run(bytes+1,1)!=144 ||
               nex_run(bytes+2,2)!=2455 || nex_run(bytes+3,3)!=366 ||
               nex_signed(INT32_MIN)!=7 || nex_signed(0)!=-2 || nex_signed(-1)!=-1;
    }
  `)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
    '-fno-sanitize-recover=all',path+'.c','-o',path])
  execFileSync(path,[],{timeout:3000})
})

test('scratch operands stay independent, including in an unchosen arm',()=>{
  const {f}=run(`fn f(p:buf,n:u32)->u32 {
    return div_or(64,match(n){0=>4,1=>div_or(12,2,1),2=>read(p,9),_=>8},
                  match(n){0=>1,_=>0});
  }`,1)
  assert.equal(f(0,0),16)
  assert.equal(f(0,1),10)
  assert.equal(f(0,3),8)
  assert.throws(()=>f(0,2),WebAssembly.RuntimeError)
  assert.throws(()=>rasterTree('fn pixel(x:u32,y:u32)->u32{return match(x){0=>y,_=>peer()};}'),SyntaxError)
})

test('bounded labels, required fallback and static errors in dead branches',()=>{
  const labels=Array.from({length:16},(_,i)=>i+'=>'+(i+1)+',').join('')
  const src=arms=>'fn f(n:u32)->u32{return match(n){'+arms+'};}'
  const {f}=run(src(labels+'_=>100'))
  assert.deepEqual([0,1,15,16].map(f),[1,2,16,100])
  assert.throws(()=>parse(src(labels+'16=>7,_=>0')),/16 labels/)
  assert.throws(()=>parse(src('1=>0,0b01=>1,_=>4')),/duplicate match label/)
  for(const arms of ['_=>0','1=>2','1=>2,','1=>2,_=>5,2=>4','1=>2,_=>true',
      'n=>2,_=>5','-1=>2,_=>3','true=>2,_=>3','1=>n,_=>-1','1=>2,2=>true,_=>true'])
    assert.throws(()=>parse(src(arms)),SyntaxError)
  for(const source of [
      'fn f()->u32{return match(true){1=>0,_=>1};}',
      'fn f(p:buf)->buf{return match(1){1=>p,_=>p};}',
      'fn f(n:i32)->i32{return match(n){0x80000000=>0,_=>-1};}',
      'fn f(n:u32)->i32{return match(n){0=>0xffffffff,_=>-1};}',
      'const X:u32=match(1){1=>2,_=>read(p,0)}; fn f()->u32{return X;}',
      'fn f(n:u32)->u32{return n/match(n){1=>1,_=>2};}'
    ]) assert.throws(()=>parse(source),SyntaxError)
})

test('match remains a usable identifier in pre-existing code',()=>{
  const api=run('fn match(n:u32)->u32{return n+1;} fn f(match:u32)->u32{return match(match);}')
  assert.equal(api.f(40),41)
})
