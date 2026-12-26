import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {compileProgram} from '../playground/program.mjs'
import {liveProgram,keys} from '../core/live.mjs'
import {rasterTree,renderNex} from '../core/raster.mjs'
import {readProject} from '../tools/project.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {parse} from '../core/frontend.mjs'
import {songs,readScore,writeScore} from '../core/music.mjs'
import {scorePattern} from '../core/score.mjs'

const read=path=>readFileSync(path,'utf8')
const library=new Map(Object.keys(JSON.parse(read('sdk.json')).files)
  .filter(name=>name.startsWith('nexlib/')).map(name=>['@'+name.slice(7),read(name)]))

test('the offline page is deterministic and contains no remote script or style',()=>{
  const path='build/nex-playground.html'
  const first=read(path)
  execFileSync(process.execPath,['playground/pack.mjs'],{timeout:5000})
  assert.equal(first,read(path))
  assert.doesNotMatch(first,/<script[^>]+src=|<link[^>]+href=|SCRIPT_HASH|STYLE_HASH/i)
  assert.match(first,/Apache License/)
  assert.match(first,/default-src 'none'/)
})

test('the browser example compiles to the same module and C source as the CLI core',()=>{
  const path='examples/root.nex'
  const {output}=compileProgram(read(path),'1_764',library)
  const tree=parse(readProject(path))
  assert.equal(output.value,42)
  assert.deepEqual(output.bytes,emitWasm(tree))
  assert.equal(output.c,emitC(tree))
  assert.equal(compileProgram(read('examples/compass.nex'),'0b0110',library).output.value,45)
  assert.equal(compileProgram(read('examples/lantern.nex'),'0b1111_0001',library).output.value,5)
  assert.equal(compileProgram(read('examples/fib.nex'),'31',library).output.value,1346269)
})

test('scalar calls respect sign, arity, boolean and unsigned boundaries',()=>{
  const result=(fn,args)=>compileProgram(fn,args,library).output.value
  const source='fn run(a:i32,b:bool)->i32{return b ? a : -a;}'
  assert.equal(result(source,'-0b10_00, false'),8)
  assert.equal(result(source,'-2147483648,1'),-2147483648)
  assert.equal(result('fn f()->bool{return false;}',''),false)
  assert.equal(result('fn f(n:u32)->u32{return n;}','0xFFFF_FFFF'),4294967295)
  for(const arg of ['2147483648,true','-1','1,2','1,true,3','3foo,0','1__2,0','1,'])
    assert.throws(()=>result(source,arg),RangeError)
  assert.throws(()=>result('fn f(n:u32)->u32{return n;}','-1'),RangeError)
})

test('raster pixels and live inputs match the native JS hosts',()=>{
  for (const id of ['lens','eclipse']) {
    const src=read('examples/'+id+'.nex')
    assert.deepEqual(compileProgram(src,'',library).output.pixels,renderNex(rasterTree(src)))
  }
  const path='examples/garden.nex'
  const browser=compileProgram(read(path),'37',library)
  const host=liveProgram(readProject(path),37)
  for (const k of [0,keys.mouse|(55<<8)|(23<<16),keys.action,keys.note,keys.reset]) {
    const frame=browser.frame(k)
    assert.deepEqual(frame.pixels,host.next(k))
    assert.deepEqual(frame.inks,host.inks)
    assert.equal(frame.frame,host.frames)
  }
  for (const levels of [0x1ffffff,0x7654321,0]) {
    const frame=browser.frame(0,0,levels)
    assert.deepEqual(frame.pixels,host.next(0,0,levels))
  }
  const paint=compileProgram(
    'fn update(p:buf,k:u32,t:u32)->u32{write(p,0,k);return t;}\n'+
    'fn paint(p:buf,x:u32,y:u32,t:u32)->u32{return read(p,0)^x^y;}','',library)
  assert.equal(paint.frame(14).pixels[163],14^3^1)
  assert.equal(paint.frame().done,true)
})

test('the score preview exports 16 bars at the selected tempo',()=>{
  for (const {id,bpm} of songs) {
    const src=read('examples/'+id+'.nex')
    const {output}=compileProgram(src,String(bpm),library)
    assert.equal(output.mode,'score')
    assert.equal(output.track.bpm,bpm)
    assert.deepEqual(output.track.pattern,scorePattern(src,bpm))
    assert.deepEqual(readScore(writeScore(output.track)),output.track)
  }
  const probe='fn score(t:u32,n:u32)->u32{return 256+n+t;}'
  for (const input of ['60','','180']) {
    const {output:{track}}=compileProgram(probe,input,library)
    assert.equal(track.bpm,Number(input)||104)
    assert.deepEqual(track.pattern,Uint8Array.from({length:256},(_,i)=>track.bpm+i))
  }
  for (const input of ['-2','59','181','1.2','0','fast'])
    assert.throws(()=>compileProgram(probe,input,library),RangeError)
  for (const source of ['fn score()->u32{return 0;}','fn score(i:i32)->i32{return i;}'])
    assert.throws(()=>compileProgram(source,'',library),/expected score/)
})

test('rejects filesystem imports, invalid entries and oversized UTF-8 before execution',()=>{
  for(const src of ['use "a.nex"; fn f()->u32{return 0;}',
      'use "@missing.nex"; fn f()->u32{return 0;}',
      'fn draw(p:buf)->u32{return 1;}','fn f(p:buf)->u32{return 0;}',''])
    assert.throws(()=>compileProgram(src,'',library),SyntaxError)
  assert.throws(()=>compileProgram('fn f()->u32{return 0;}//'+'я'.repeat(4090),'',library),RangeError)
})

test('a project runs the selected sources and includes only reachable local files',()=>{
  const source='use "z.nex"; use "a.nex"; fn run(n:u32)->u32{return step(n)+delta();}'
  const z=['z.nex','use "a.nex"; fn step(n:u32)->u32{return n+delta();}']
  const a=['a.nex','fn delta()->u32{return 1;}']
  const run=(modules,name='main.nex')=>compileProgram(source,'5',library,{name,modules}).output
  const files=[z,a,['unused.nex','invalid']]
  const first=run(files)
  assert.equal(first.value,7)
  assert.deepEqual(first.archive.names,['main.nex','a.nex','z.nex'])
  assert.deepEqual(first.archive.bytes,run([a,z]).archive.bytes)
  const edited=run([z,['a.nex','fn delta()->u32{return 3;}']])
  assert.equal(edited.value,11)
  assert.notDeepEqual(edited.archive.bytes,first.archive.bytes)
  assert.throws(()=>run([z]),/module unavailable: a.nex/)
  assert.throws(()=>run([z,['a.nex','use "main.nex";']]),/module cycle: main.nex/)
  assert.throws(()=>run(files,'A.nex'),/duplicate file name/)
  assert.throws(()=>run(files,'@test.nex'),/simple .nex file name/)
  assert.throws(()=>run(files,'longer-than-23-characters.nex'),/simple .nex file name/)
  const turn=compileProgram(read('examples/main.nex'),'6',library,{
    name:'main.nex',modules:[['compass.nex',read('examples/compass.nex')]]
  }).output
  assert.equal(turn.value,135)
  assert.deepEqual(turn.archive.names,['main.nex','compass.nex'])
})
