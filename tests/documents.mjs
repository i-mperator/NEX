import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {compileProgram} from '../playground/program.mjs'
import {byteCounts,hexDump,textPreview} from '../playground/documents.mjs'
import {filterProgram} from '../core/filter.mjs'
import {readSourceArchive} from '../core/archive.mjs'

const read=id=>readFileSync('examples/'+id+'.nex','utf8')
const bytes=text=>new TextEncoder().encode(text)
const compile=(source,data,arg='',group)=>compileProgram(source,arg,new Map(),group,data).output

test('document views keep byte offsets, including zero and invalid text',()=>{
  const data=Uint8Array.of(0,9,10,13,34,65,127,128,255,1)
  assert.equal(hexDump(data),'0000  00 09 0A 0D 22 41 7F 80\n0008  FF 01')
  assert.equal(textPreview(data),null)
  assert.equal(textPreview(Uint8Array.of(0xf1,0xa0)),null)
  assert.equal(textPreview(bytes('a\u202eb')),null)
  assert.equal(textPreview(bytes('🌙\tЁж\r\n')), '🌙\tЁж\r\n')
  assert.equal(textPreview(new Uint8Array()),'')
  assert.equal(byteCounts(data),null)
  const dst=new Uint8Array(514)
  dst.set([0,32],1)
  dst.set([255,255],511)
  const bins=byteCounts(dst.subarray(1,513))
  assert.equal(bins.length,256)
  assert.equal(bins[0],8192)
  assert.equal(bins[255],65535)
})

test('the offline worker and CLI profile share all five filters and the full 8192-byte boundary',()=>{
  for (const [id,input] of [
    ['caps',bytes('Test Ёжик')], ['tidy',bytes('  alpha  \r\n beta \t\n')],
    ['stats',bytes('🌙\n')], ['calc',bytes('(8-1)*6')],
    ['histogram',Uint8Array.from({length:8192},(_,i)=>i&255)]
  ]) {
    const source=read(id), copy=input.slice()
    const output=compile(source,input)
    assert.equal(output.mode,'filter')
    assert.equal(output.argument,false)
    assert.deepEqual(output.result,filterProgram(source)(input))
    assert.deepEqual(input,copy)
    if (id==='histogram') assert.deepEqual(byteCounts(output.result),Array(256).fill(32))
  }
  assert.equal(textPreview(compile(read('calc'),bytes('6*7')).result),'42')
  assert.equal(textPreview(compile(read('caps'),bytes('ё')).result),'Ё')
})

test('discovering a filter never calls it until a document is supplied',()=>{
  const bad='fn filter(a:buf,n:u32,b:buf)->u32{return read(a,8192);}'
  assert.equal(compile(bad).result,undefined)
  assert.throws(()=>compile(bad,new Uint8Array()),WebAssembly.RuntimeError)
  assert.equal(compile(read('tidy'),new Uint8Array()).result.length,0)
  assert.throws(()=>compile(read('stats'),new Uint8Array(8193)),/input too large/)
  assert.throws(()=>compile('fn filter(a:buf)->u32{return 1;}'),/expected filter/)
  assert.throws(()=>compile('fn filter(a:buf,n:u32,b:buf)->u32{return 8193;}',bytes('')),/output too large/)
  assert.equal(compile('fn filter(x:u32)->u32{return x+2;}',undefined,'3').value,5)
})

test('a project can use a numeric argument without packing the provided data',()=>{
  const lib='fn add(n:u32)->u32{return n+1;}'
  const source='use "inc.nex"; fn filter(a:buf,n:u32,b:buf,x:u32)->u32{write32(b,0,add(x));return 4;}'
  const project={name:'main.nex',modules:[['inc.nex',lib]]}
  const out=compile(source,bytes('separate document'),'0xff_ff',project)
  assert.equal(out.argument,true)
  assert.deepEqual(out.result,Uint8Array.of(0,0,1,0))
  assert.throws(()=>compile(source,bytes(''),'-1',project),/Expected u32/)
  const members=readSourceArchive(out.archive.bytes)
  assert.deepEqual(members.map(m=>m.text),[source,lib])
})
