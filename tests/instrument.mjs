import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {liveProgram,DRAW_SIZE} from '../core/live.mjs'
import {rasterTree} from '../core/raster.mjs'

const source=`fn draw(p:buf,k:u32,t:u32)->u32 {
    fill(p,20464,16,85);
    write(p,20464,77);
    if chime(43) && phrase(p,k) {write(p,0,read(p,20464));}
    fill(p,20464,16,1);
    return 0;
}`
test('instrument bindings, detached scenes and a complete copy of the last valid bar',()=>{
  const module=new WebAssembly.Module(emitWasm(parse(source)))
  assert.deepEqual(WebAssembly.Module.imports(module).map(x=>x.name),['chime','phrase'])
  assert.equal(liveProgram(source).next(20464)[0],0)
  const trace=[]
  const program=liveProgram(source,0,{
    chime(v){trace.push(v);return 1},
    phrase(bytes){trace.push(bytes);return 1}
  })
  assert.equal(program.next(20464)[0],77)
  assert.deepEqual(trace,[43,Uint8Array.of(77,...Array(15).fill(85))])
  assert.equal(program.state.at(-1),1)
  for(const k of [DRAW_SIZE-15,DRAW_SIZE,0x80000000,0xffffffff])
    assert.throws(()=>program.next(k),WebAssembly.RuntimeError)
  assert.deepEqual(trace.slice(2),[43,43,43,43])
})

test('C11 phrase is passed at the right byte offset, without requiring the channel runtime',()=>{
  writeFileSync('build/chime.c',emitC(parse(source))+`
    static uint8_t bytes[20480];
    #ifdef NEX_AUDIO
    _Bool nx_chime(uint32_t v) {return v==43;}
    _Bool nx_phrase(const uint8_t *p) {return p==bytes+20464 && p[15]==85;}
    #define EXPECTED 77
    #else
    #define EXPECTED 0
    #endif
    int main(void) {
        return nex_draw(bytes,20464,0) || bytes[0]!=EXPECTED;
    }`)
  for(const extra of [[],['-DNEX_AUDIO']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11',...extra,'build/chime.c','-o','build/chime'])
    execFileSync('build/chime')
  }
})

test('instrument type checks and contextual names',()=>{
  for (const body of ['chime(false)','phrase(p,-1)','phrase(0,0)','phrase(p)','chime()'])
    assert.throws(()=>parse('fn f(p:buf)->bool{return '+body+';}'),SyntaxError)
  assert.throws(()=>rasterTree('fn pixel(x:u32,y:u32)->u32{if chime(y){return 1;}return x;}'),/звука/)
  const old=parse('fn chime()->u32{return 9;}fn phrase(a:u32)->u32{return a+chime();}')
  const module=new WebAssembly.Module(emitWasm(old))
  assert.deepEqual(WebAssembly.Module.imports(module),[])
  assert.equal(new WebAssembly.Instance(module).exports.phrase(9),18)
})
