import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {liveProgram} from '../core/live.mjs'
import {emitC,emitWasm,detachedChannel} from '../core/emit.mjs'

const source=`
fn rest(k:u32)->bool {return k==0 && wait_input();}
fn draw(p:buf,k:u32,t:u32)->u32 {
    if rest(k) {write(p,0,t+1);} else {write(p,0,0);}
    return 0;
}`
test('wait_input signals the player, with one frame per explicit next call',()=>{
  const app=liveProgram(source)
  assert.equal(app.waiting,false)
  for(const [k,v] of [[0,1],[0,2],[5,0],[0,4],[12,0]]) {
    assert.equal(app.next(k)[0],v)
    assert.equal(app.waiting,!k)
  }
  assert.equal(app.frames,5)
  const legacy=liveProgram(`
    fn update(p:buf,k:u32,t:u32)->u32 {return 0;}
    fn paint(p:buf,x:u32,y:u32,t:u32)->u32 {if x==0 && wait_input() {return 61;}return 0;}`)
  assert.equal(legacy.next()[0],61)
  assert.equal(legacy.waiting,true)
})
test('wait_input remains contextual and returns false without a window',()=>{
  const tree=parse(source)
  const module=new WebAssembly.Module(emitWasm(tree,{bufferSize:20480}))
  const {rest}=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  assert.equal(rest(0),0)
  assert.equal(rest(1),0)
  const shadow=parse('fn wait_input(n:u32)->u32{return n+2;}fn f()->u32{return wait_input(9);}')
  const custom=new WebAssembly.Module(emitWasm(shadow))
  assert.deepEqual(WebAssembly.Module.imports(custom),[])
  assert.equal(new WebAssembly.Instance(custom).exports.f(),11)
  for(const code of ['fn f()->bool{return wait_input(1);}','fn f()->u32{return wait_input();}',
                       'const C:bool=wait_input(); fn f()->bool{return C;}'])
    assert.throws(()=>parse(code),SyntaxError)
  writeFileSync('build/wait-input.c',emitC(tree)+`
    #ifdef NEX_WAIT_INPUT
    static int calls;
    _Bool nx_wait_input(void) {calls++;return 1;}
    int main(void) {return !nex_rest(0) || nex_rest(1) || calls!=1;}
    #else
    int main(void) {return nex_rest(0) || nex_rest(1);}
    #endif
  `)
  for(const flags of [[],['-DNEX_WAIT_INPUT']]) {
    execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11',...flags,'build/wait-input.c','-o','build/wait-input'])
    execFileSync('build/wait-input')
  }
})
