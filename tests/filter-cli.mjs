import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const prefix='fn filter(s:buf,n:u32,d:buf,arg:u32)->u32 {'
function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'nex-filters-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const program=join(dir,'copy.nex'),file=join(dir,'input.bin')
  return (body,bytes,arg='0')=>{
    writeFileSync(program,prefix+body+'}')
    writeFileSync(file,bytes)
    const result=spawnSync('./nexc',[program,'--filter',file,arg],{timeout:8000})
    assert.ifError(result.error)
    assert.equal(result.signal,null)
    return result
  }
}

test('supervised filters preserve zeros, ill-formed UTF-8, unsigned arguments and empty output',t=>{
  const run=fixture(t)
  const body='copy(d,0,s,0,n);if n!=0 {write(d,0,arg);}return n;'
  for(const size of [0,1,8192]) {
    const input=Buffer.from(Uint8Array.from({length:size},(_,i)=>(i*31)&255))
    const result=run(body,input,'0xffffffff')
    assert.equal(result.status,0,result.stderr.toString())
    assert.equal(result.stderr.length,0)
    if (size) input[0]=255
    assert.deepEqual(result.stdout,input)
  }
})

test('bad input, an oversized result and a trap never expose a partial document',t=>{
  const run=fixture(t)
  for(const [code,input,arg,why] of [
    ['return n;',Buffer.alloc(8193),0,/input too large/],
    ['return n;',Buffer.alloc(1),-1,/expected u32/],
    ['write(d,0,9);return 8193;',Buffer.alloc(0),0,/output too large/],
    ['write(d,0,9);write(d,8192,0);return 1;',Buffer.alloc(0),0,/unreachable|bounds/i]
  ]) {
    const result=run(code,input,String(arg))
    assert.equal(result.status,1)
    assert.equal(result.stdout.length,0)
    assert.match(result.stderr.toString(),why)
  }
})

test('a looping document filter is stopped by nexc itself',t=>{
  const run=fixture(t)
  const result=run('write(d,0,123);while true {}return 1;',Buffer.of(1,2))
  assert.equal(result.status,1)
  assert.equal(result.stdout.length,0)
  assert.match(result.stderr.toString(),/filter execution timed out after 3 seconds/)
})
