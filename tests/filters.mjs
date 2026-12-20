import {assertBytes} from './helpers/bytes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {emitC} from '../core/emit.mjs'
import {parse} from '../core/frontend.mjs'
import {filterProgram} from '../core/filter.mjs'

const examples=[
  '',
  ' \t\r\nПривет, Ёжик!  \nhello БРО\t ',
  'абвгдеёжзийклмнопрстуфхцчшщъыьэюя 🪐\r\r\n со\tмной',
  'xx\r\na\tb   \r\n  \rDone\t',
  'a '.repeat(4096),
  'я'.repeat(4096),
  'x\0X'
]
const expected={
  stats(text) {
    const lines=(text.match(/\r\n|\n|\r/g)?.length??0)+Number(text.length>0 && !/[\r\n]$/.test(text))
    const words=text.match(/[^\x09-\x0d ]+/g)?.length??0
    return 'Строк '+lines+'   Слов '+words+'   Знаков '+[...text].length+'   Байт '+Buffer.byteLength(text)
  },
  tidy:text=>text.replace(/\r\n?/g,'\n').replace(/[ \t]+$/gm,''),
  caps:text=>text.replace(/[a-zа-яё]/gu,c=>c.toUpperCase())
}

for (const name of Object.keys(expected)) test('document filter '+name+' agrees on C11, Wasm and reference',()=>{
  const path='examples/'+name+'.nex'
  const source=readFileSync(path,'utf8')
  const run=filterProgram(source)
  writeFileSync('build/'+name+'.c',emitC(parse(source))+`
    #include <stdio.h>
    int main(void) {
      uint8_t input[8192]={0},output[8192]={0};
      unsigned n=fread(input,1,sizeof input,stdin);
      unsigned used=nex_filter(input,n,output);
      if (used>sizeof output) return 1;
      return fwrite(output,1,used,stdout)!=used;
    }`)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','build/'+name+'.c','-o','build/'+name])
  for (const text of examples) {
    const input=Buffer.from(text)
    const result=Buffer.from(expected[name](text))
    assertBytes(Buffer.from(run(input)),result)
    assertBytes(execFileSync('build/'+name,[],{input,timeout:2000}),result)
    assert.equal(input.toString(),text)
  }
  assertBytes(execFileSync('./nexc',[path,'--filter',path]),Buffer.from(expected[name](source)))
})
test('documents use two bounded, disjoint, zero-initialized buffers',()=>{
  const input=new Uint8Array(8192).fill(13)
  const run=filterProgram('fn filter(p:buf,n:u32,q:buf,i:u32)->u32 {write(p,0,9);write(q,i,read(p,n-1));return n;}')
  assert.equal(run(input,8191).at(-1),13)
  assert.equal(input[0],13)
  assert.equal(run(input,0)[8191],0)
  assert.throws(()=>run(input,8192), WebAssembly.RuntimeError)
  assert.throws(()=>run(input,0xffffffff), WebAssembly.RuntimeError)
  assert.throws(()=>run(new Uint8Array(8193)),/input too large/)
  assert.throws(()=>run(input,-1),/u32/)
  assert.throws(()=>filterProgram('fn filter(s:buf,n:u32,q:buf)->u32{return 0-1;}')(input),/output too large/)
  assert.throws(()=>filterProgram('fn filter(s:buf,n:bool,q:buf)->u32{return 0;}'),/expected filter/)
})
