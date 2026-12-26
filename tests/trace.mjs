import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitWasm} from '../core/emit.mjs'
import {filterProgram} from '../core/filter.mjs'
import {traceProgram,TRACE_LIMIT,formatTrace} from '../core/trace.mjs'
import {readProject} from '../tools/project.mjs'
import {traceFrame,traceLabel} from '../playground/trace.mjs'

const read=path=>readFileSync(path,'utf8')
const rows=report=>report.steps.map(row=>({...report.sites[row.site],...row}))
const cli=(...args)=>spawnSync('./nexc',args,{encoding:'utf8',timeout:6500})

test('tracing preserves all shared scalar vectors and leaves normal Wasm independent of debug hooks',()=>{
  const vectors=JSON.parse(read('fixtures/conformance.json'))
  for (const {file,cases} of vectors) {
    const source=readProject('examples/'+file)
    const normal=emitWasm(parse(source))
    const located=emitWasm(parse(source,{locations:new WeakMap()}))
    assert.deepEqual(normal,located)
    const imports=WebAssembly.Module.imports(new WebAssembly.Module(normal))
    assert.ok(!imports.some(x=>x.module==='debug'))
    for (const [input,expected] of cases) {
      const report=traceProgram(source,[String(input)],{name:file})
      assert.equal(report.status,'ok',file)
      assert.equal(report.value,expected,file)
      assert.equal(rows(report).at(-1).op,'return')
      assert.equal(rows(report).at(-1).value,expected)
    }
  }
})

test('trace follows the actual imported function, then resumes at the caller',()=>{
  const report=traceProgram(readProject('examples/main.nex'),['0b0110'])
  const log=rows(report)
  assert.deepEqual(log.filter(x=>x.op==='call').map(x=>[x.file,x.fn,x.depth]),[
    ['main.nex','turn',0],['compass.nex','run',1]
  ])
  const bearing=log.find(x=>x.name==='bearing')
  assert.deepEqual([bearing.file,bearing.line,bearing.column,bearing.value],['main.nex',5,5,45])
  assert.deepEqual(log.filter(x=>x.op==='return').map(x=>x.value),[45,135])
  assert.match(formatTrace(report),/main\.nex:5:5  turn  let bearing:u32 = 45/)
  const text=cli('examples/main.nex','--trace','6')
  assert.equal(text.status,0,text.stderr)
  assert.equal(text.stdout,formatTrace(report)+'\n')
})

test('signed locals, booleans, short circuits and loop control use Wasm evaluation order',()=>{
  const source=`fn adjust(x:i32)->i32 {return x-1;}
fn run(keep:bool)->i32 {
    let n:i32=-1;
    for i in 0..5 {
        if i==1 {continue;}
        if i==3 {break;}
        n=keep && i!=0 ? adjust(n) : n;
    }
    return n;
}`
  for (const keep of [true,false]) {
    const report=traceProgram(source,[String(keep)])
    const log=rows(report)
    assert.equal(report.value,keep?-2:-1)
    assert.deepEqual(log.filter(x=>x.op==='for').map(x=>x.index),[0,1,2,3])
    assert.equal(log.find(x=>x.name==='keep').value,keep)
    assert.equal(log.find(x=>x.name==='n').value,-1)
    assert.equal(log.filter(x=>x.op==='call' && x.fn==='adjust').length,Number(keep))
    assert.deepEqual(log.filter(x=>['break','continue'].includes(x.op)).map(x=>x.op),['continue','break'])
  }
  const channels=traceProgram('fn run(x:u32)->u32{return recv_or(x);}', ['0xffffffff'])
  assert.equal(channels.value,4294967295)
})

test('the trace budget stops even an empty loop and does not invent an unfinished result',()=>{
  const source='fn run()->u32{while true{}return 1;}'
  const report=traceProgram(source,[],{limit:7})
  assert.equal(report.status,'limit')
  assert.equal(report.steps.length,7)
  assert.equal(report.sites.length,2)
  assert.ok(!Object.hasOwn(report,'value'))
  assert.throws(()=>traceProgram(source,[],{limit:0}),RangeError)
  assert.throws(()=>traceProgram(source,[],{limit:TRACE_LIMIT+1}),RangeError)
  const exact=traceProgram('fn run()->u32{return 1;}',[],{limit:2})
  assert.equal(exact.status,'ok')
  assert.equal(exact.value,1)
})

const sample=`struct Pair {values:[u16;2]}
fn mark(d:buf,x:u32)->u32 {
    write(d,0,10*read(d,0)+x);
    return x;
}
fn filter(s:buf,n:u32,d:buf,k:u32)->u32 {
    let pair:Pair=Pair(d,8);
    pair.values[mark(d,k)]=mark(d,2);
    return read(d,0);
}`

test('a dynamic index is evaluated once, a failed store skips the right side and keeps its call site',()=>{
  const document=Uint8Array.of(7,8)
  const valid=traceProgram(sample,['1'],{document})
  assert.equal(valid.status,'ok')
  assert.equal(valid.bytes,12)
  assert.equal(valid.bytes,filterProgram(sample)(document,1).length)
  assert.deepEqual(rows(valid).filter(x=>x.fn==='mark' && x.op==='return').map(x=>x.value),[1,2])
  const bad=traceProgram(sample,['2'],{document})
  assert.equal(bad.status,'trap')
  assert.equal(bad.bytes,undefined)
  const log=rows(bad)
  assert.deepEqual(log.filter(x=>x.fn==='mark' && x.op==='return').map(x=>x.value),[2])
  const end=log.at(-1)
  assert.deepEqual([end.trap,end.fn,end.index,end.length,end.line,end.column],[true,'filter',2,2,8,5])
  assert.match(bad.message,/index 2 outside length 2/)
  assert.deepEqual(document,Uint8Array.of(7,8))
})

test('the CLI keeps document output out of trace JSON and distinguishes a trap from a type error',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-trace-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const program=join(dir,'test.nex'),data=join(dir,'input')
  writeFileSync(program,sample)
  writeFileSync(data,'local document')
  const good=cli(program,'--trace-filter','--json',data,'1')
  assert.equal(good.status,0,good.stderr)
  assert.equal(JSON.parse(good.stdout).bytes,12)
  assert.doesNotMatch(good.stdout,/local document|input|test\.nex\//)
  const bad=cli(program,'--trace-filter','--json',data,'2')
  assert.equal(bad.status,2,bad.stderr)
  assert.equal(JSON.parse(bad.stdout).status,'trap')
  writeFileSync(program,'fn run()->u32{while true{}return 0;}')
  const loop=cli(program,'--trace','--json')
  assert.equal(loop.status,2,loop.stderr)
  assert.equal(JSON.parse(loop.stdout).steps.length,TRACE_LIMIT)
  writeFileSync(program,'fn run()->u32{return false;}')
  const error=cli(program,'--trace')
  assert.equal(error.status,1)
  assert.match(error.stderr,/expected u32/)
  assert.equal(error.stdout,'')
})

test('playback reconstructs both sides of a return without changing the trace',()=>{
  const report=traceProgram(readProject('examples/main.nex'),['6'])
  const copy=structuredClone(report)
  const nested=traceFrame(report,2)
  assert.deepEqual(nested.path,['turn','run'])
  const back=traceFrame(report,nested.caller)
  assert.deepEqual(back.path,['turn'])
  assert.equal(traceLabel(back.site,back.row),'let bearing = 45')
  assert.equal(back.caller,-1)
  assert.deepEqual(traceFrame(report,2),nested)
  assert.deepEqual(report,copy)
})

test('columns count Unicode characters and memory traps use the enclosing statement',()=>{
  const source='fn filter(a:buf,n:u32,b:buf)->u32{put(b,0,"🌙"); return read(a,8192);}'
  const report=traceProgram(source,[],{document:new Uint8Array()})
  const last=rows(report).at(-1)
  assert.equal(report.status,'trap')
  assert.equal(last.op,'return')
  assert.equal(last.column,[...source.slice(0,source.indexOf('return'))].length+1)
  assert.equal(last.trap,true)
  const tooLarge=traceProgram('fn filter(p:buf,n:u32,q:buf)->u32{return 8193;}',[],
                              {document:new Uint8Array()})
  assert.equal(tooLarge.status,'error')
  assert.equal(tooLarge.bytes,undefined)
  assert.match(tooLarge.message,/output too large/)
})

test('invalid byte spans report offset and width before a write operand can run',()=>{
  const header='struct Header {x:u32} fn side()->u32{return 9;} fn filter(a:buf,n:u32,b:buf)->u32 {'
  for (const [statement,offset,width] of [
    ['return read32(a,8190);',8190,4],
    ['write16(b,8191,side());return 2;',8191,2],
    ['return put(b,8191,"Ё");',8191,2],
    ['let h:Header=Header(b,8189);return h.x;',8189,4],
    ['write(b,0xffffffff,side());return 1;',0xffffffff,1]
  ]) {
    const report=traceProgram(header+statement+'}',[],{document:new Uint8Array()})
    assert.equal(report.status,'trap',statement)
    assert.equal(rows(report).some(x=>x.fn==='side'),false)
    const last=rows(report).at(-1)
    assert.deepEqual([last.offset,last.width,last.capacity],[offset,width,8192])
  }
})
