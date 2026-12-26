import assert from 'node:assert/strict'
import {test} from 'node:test'
import {ARCHIVE_LIMIT,sourceArchive,readSourceArchive} from '../core/archive.mjs'
import {readProject} from '../tools/project.mjs'

test('canonical project ZIPs keep the entry first and preserve source bytes',()=>{
  const units=[
    {name:'z.nex',text:'// 🧭\r\n'},
    {name:'@input.nex',text:'// supplied by ROM'},
    {name:'main.nex',text:'// angle\n'},
    {name:'',text:'// Поворот\n'}
  ]
  const {bytes}=sourceArchive({units},'turn.nex')
  const padded=new Uint8Array(bytes.length+12)
  padded.set(bytes,5)
  assert.deepEqual(readSourceArchive(padded.subarray(5,5+bytes.length)),[
    {name:'turn.nex',text:units.at(-1).text},units[2],units[0]
  ])
  const full=Array.from({length:9},(_,i)=>({name:i+'.nex',text:'é'.repeat(4096)}))
  const max=sourceArchive({units:full},'entry.nex')
  assert.equal(readSourceArchive(max.bytes).length,9)
  assert.throws(()=>sourceArchive({units:[...full,units[3]]},'entry.nex'),/too many/)
})

test('the archive reader checks both headers, lengths, checksums and every source byte',()=>{
  const {bytes}=sourceArchive(readProject('examples/main.nex'),'main.nex')
  assert.deepEqual(readSourceArchive(bytes).map(f=>f.name),['main.nex','compass.nex'])
  const directory=new DataView(bytes.buffer).getUint32(bytes.length-6,true)
  for (const index of [0,6,8,14,18,22,26,28,30,38,directory,directory+42,bytes.length-1]) {
    const changed=bytes.slice()
    changed[index]^=1
    assert.throws(()=>readSourceArchive(changed),undefined,'unexpectedly accepted change at '+index)
  }
  for (const data of [bytes.slice(0,-1),Uint8Array.of(...bytes,0),new Uint8Array(ARCHIVE_LIMIT+1)]) {
    assert.throws(()=>readSourceArchive(data),/invalid NEX project archive/)
  }
})
