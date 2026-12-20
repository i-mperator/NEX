import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync as file,writeFileSync,rmSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {player,songs,songFrames,readScore,writeScore,waveFile,BLOCK} from '../core/music.mjs'
import {scorePattern} from '../core/score.mjs'
import {oscillatorTable} from '../core/tones.mjs'
import {mixerBytes} from '../tools/music.mjs'

const tracks=songs.map(song=>({...song,pattern:scorePattern(file('examples/'+song.id+'.nex','utf8'),song.bpm)}))
const table=oscillatorTable(),mod=new WebAssembly.Module(mixerBytes())
const sha=raw=>createHash('sha256').update(raw).digest('hex')

test('NEX synthesizer in Wasm agrees with all PCM and light masks from the original C mixer',()=>{
  const {profiles}=JSON.parse(file('fixtures/mixer.json','utf8'))
  for (const [index,key] of ['orbit','strings','full','rest'].entries()) {
    const song=index===2?{bpm:180,pattern:new Uint8Array(256).fill(255)}:
      index===3?{bpm:104,pattern:new Uint8Array(256)}:tracks[index]
    const app=player(mod,table,[song])
    const raw=Buffer.alloc(400*(4+4*BLOCK))
    for (let i=0;i<400;i++) {
      if (index===1) {
        if (i%69===7) app.setVolume((17*i)%101)
        if (i%7===3) app.chime(1<<(i%8))
        if (i%47===11) app.chime(0x49)
        if (i===264) app.setVolume(0)
        if (i===296) app.setVolume(100)
      }
      if (index===2 && !(i%3)) app.chime(255)
      const block=app.render(),offset=i*3844
      raw.writeUInt32LE(app.lights,offset)
      raw.set(block,offset+4)
    }
    assert.equal(sha(raw),profiles[key].sha256,key)
  }
})

test('arbitrary audio chunk sizes preserve phase, tempo, echoes and the next song boundary',()=>{
  const list=tracks.map(t=>({...t,pattern:t.pattern.slice(0,16)}))
  const wave=waveFile(mod,table,list),view=new DataView(wave.buffer)
  assert.equal(String.fromCharCode(...wave.slice(8,12)),'WAVE')
  assert.equal(view.getUint32(4,true),wave.length-8)
  assert.equal(view.getUint32(24,true),48000)
  assert.equal(view.getUint16(22,true),2)
  assert.equal(view.getUint16(34,true),16)
  assert.equal(view.getUint32(40,true),wave.length-44)
  const p=player(mod,table,list)
  assert.throws(()=>p.render(961),RangeError)
  assert.throws(()=>p.render(0),RangeError)
  assert.throws(()=>p.setVolume(110),RangeError)
  assert.equal(p.chime(0x100),false)
  let written=44
  for(const [index,song] of list.entries()) {
    let n=songFrames(song)
    while(n) {
      const pcm=p.render(Math.min(n,(written*37)%BLOCK+1))
      assert.equal(p.track,index)
      assert.deepEqual(pcm,wave.subarray(written,written+pcm.length))
      written+=pcm.length
      n-=pcm.length/4
    }
    assert.equal(p.step,15)
  }
  assert.equal(written,wave.length)
  p.render(1)
  assert.equal(p.track,0)
  assert.equal(p.step,0)
})

test('NXM round-trips 1..16 bars and rejects malformed files before playback',()=>{
  for (let bars=1;bars<=16;bars++) {
    const track={bpm:60+8*(bars-1),pattern:Uint8Array.from({length:bars*16},(_,i)=>i)}
    const raw=writeScore(track)
    assert.equal(raw.length,9+33*bars)
    assert.equal(raw[3],bars===1?49:50)
    assert.deepEqual(readScore(raw),track)
  }
  const bytes=writeScore(tracks[0])
  for(const [i,v] of [[0,0],[3,49],[4,32],[5,57],[8,0],[9,97],[11,129],[41,13],[536,48]]) {
    const invalid=bytes.slice()
    invalid[i]=v
    assert.throws(()=>readScore(invalid))
  }
  for(const n of [0,41,42,100,536,538]) assert.throws(()=>readScore(new Uint8Array(n)))
  for(const bpm of [0,181,58.5,NaN]) assert.throws(()=>writeScore({bpm,pattern:tracks[1].pattern}))
  assert.throws(()=>writeScore({bpm:100,pattern:new Uint8Array(17)}))
  assert.throws(()=>player(mod,table,[]))
})

test('nexc exports NXM and WAV from scores and standalone files, refusing overwrites',()=>{
  const dir=mkdtempSync('build/score-')
  function run(src,name,...args) {
    return spawnSync('./nexc',[src,'-o',dir+'/'+name,...args],{encoding:'utf8',timeout:8000})
  }
  try {
    const src='examples/polar.nex'
    assert.equal(run(src,'song.nxm').status,0)
    const song=file(dir+'/song.nxm')
    assert.deepEqual(readScore(song),{bpm:76,pattern:tracks[1].pattern})
    assert.notEqual(run(src,'song.nxm','114').status,0)
    assert.deepEqual(file(dir+'/song.nxm'),song)
    assert.equal(run(src,'direct.wav','135').status,0)
    assert.equal(run(dir+'/song.nxm','loaded.wav','135').status,0)
    const direct=file(dir+'/direct.wav')
    assert.equal(sha(direct),sha(file(dir+'/loaded.wav')))
    assert.equal(direct.length,44+256*Math.floor(720000/135)*4)
    const fast=dir+'/tempo.nex'
    writeFileSync(fast,'fn score(t:u32,n:u32)->u32{return n+t;}')
    assert.equal(run(fast,'custom.nxm','160').status,0)
    const custom=readScore(file(dir+'/custom.nxm'))
    assert.equal(custom.pattern[0],160)
    assert.equal(custom.pattern[255],159)
    assert.notEqual(run(fast,'bad.nxm','181').status,0)
    assert.match(run('examples/fib.nex','bad.nxm').stderr,/expected score/)
    assert.throws(()=>file(dir+'/bad.nxm'))
  } finally {rmSync(dir,{recursive:true})}
})
