import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'

const run=(tree,n)=>new WebAssembly.Instance(new WebAssembly.Module(emitWasm(tree,{bufferSize:n}))).exports

test('every signed and unsigned 16-bit value survives packed fields and unaligned accesses',()=>{
  const tree=parse(`
    struct Code {head:i8, small:i16, whole:u16}
    fn signed(p:buf,x:u32)->i32 {
        let c:Code=Code(p,2);
        c.head=i32(x);
        c.small=i32(x);
        c.whole=x;
        write16(p,7,x);
        return (c.head<<16)+c.small;
    }
    fn unsigned(p:buf)->u32 {
        return Code(p,2).whole*65536 + read16(p,7);
    }`)
  for(const n of [0,9,8192]) {
    const w=run(tree,n)
    const b=new Uint8Array(w.$memory.buffer,100,10)
    b.fill(179)
    for(let i=0;i<65536;i++) {
      const expected=(i<<24>>24)*65536+(i<<16>>16)
      assert.equal(w.signed(100,0xdead0000+i),expected)
      assert.equal(w.unsigned(100)>>>0,i*65537)
    }
    assert.deepEqual([...b],[179,179,255,255,255,255,255,255,255,179])
  }
  writeFileSync('build/narrow.c',emitC(tree)+`
    int main(void) {
        uint8_t bytes[10]={179,179,0,0,0,0,0,0,0,179};
        for(int i=0;i<65536;i++) {
            int value=(i%256-((i&128)?256:0))*65536+i-((i&32768)?65536:0);
            if(nex_signed(bytes,0xdead0000u+i)!=value || nex_unsigned(bytes)!=i*65537u) return 1;
            if(bytes[0]!=179 || bytes[1]!=179 || bytes[9]!=179) return 2;
        }
        return 0;
    }`)
  for (const flags of [[],['-DNEX_PORTABLE_SHIFT']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                        ...flags,'build/narrow.c','-o','build/narrow'])
    execFileSync('build/narrow')
  }
})

test('guarded accesses reject a wrapped base and offset before evaluating the store value',()=>{
  for(const [suffix,bytes] of [['',1],['16',2],['32',4]]) {
    const tree=parse(`
      fn touch(p:buf)->u32 {write(p,0,42);return 123;}
      fn get(p:buf,n:u32)->u32 {return read${suffix}(p,n);}
      fn putval(p:buf,n:u32,flag:buf)->u32 {write${suffix}(p,n,touch(flag));return 0;}`)
    const w=run(tree,17)
    const used=new Uint8Array(w.$memory.buffer,500,1)
    for(const [p,n] of [[0,18-bytes],[0xffffffff,1],[0,0xfffffffe],[262145-bytes,0],[262144-bytes,1]]) {
      assert.throws(()=>w.get(p,n),WebAssembly.RuntimeError)
      assert.throws(()=>w.putval(p,n,500),WebAssembly.RuntimeError)
      assert.equal(used[0],0)
    }
    assert.equal(w.putval(262144-17,17-bytes,500),0)
    assert.equal(used[0],42)
    assert.equal(w.get(262144-17,17-bytes),123)
  }
})
test('small storage types stay in fields and preserve nominal function names',()=>{
  for(const type of ['i8','i16','u16']) {
    assert.throws(()=>parse('fn f(n:'+type+')->u32{return 0;}'),/only in fields/)
    assert.throws(()=>parse('struct '+type+'{v:u32}'),/reserved/)
  }
  const tree=parse('fn read16()->u32{return 42;}fn g(write16:u32)->u32{write16=read16();return write16;}')
  assert.equal(run(tree,0).g(10),42)
  for(const arg of ['s.bad=-1;','s.good=read16(p,0);','write16(p,1,s.good);','s.good=true;'])
    assert.throws(()=>parse('struct V{good:i16,bad:u16}fn f(p:buf)->u32{let s:V=V(p,0);'+arg+'return 0;}'),SyntaxError)
})
