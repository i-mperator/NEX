import {readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {emitWasm} from '../core/emit.mjs'
import {parse} from '../core/frontend.mjs'
import {oscillatorTable} from '../core/tones.mjs'
import {songs,waveFile,readScore,writeScore} from '../core/music.mjs'

export function mixerBytes() {
  const source=readFileSync(new URL('../profiles/dsp.nex',import.meta.url),'utf8')
  return emitWasm(parse(source))
}

export function exportScore(input,output,tempo) {
  let track
  if (input.endsWith('.nxm')) track=readScore(readFileSync(input))
  else if (!input.endsWith('.nex')) throw Error('expected .nex or .nxm')
  const builtin=songs.find(song=>song.id===basename(input,'.nex'))
  const bpm=tempo===undefined?track?.bpm??builtin?.bpm??104:Number(tempo)
  if (!Number.isInteger(bpm) || bpm<60 || bpm>180) throw RangeError('expected 60–180 BPM')
  if (!track) {
    // User loops cannot hold the exporter indefinitely. Only the resulting
    // chord bytes cross into the player, never the supplied source module.
    const path=fileURLToPath(new URL('track.mjs',import.meta.url))
    const result=spawnSync(process.execPath,[path,input,'-',String(bpm)],{timeout:5000})
    if (result.error) throw result.error
    if (result.status!==0 || result.stdout.length!==256)
      throw Error(result.stderr.toString().trim() || 'score failed')
    track={bpm,pattern:result.stdout}
  }
  track.bpm=bpm
  const data=output.endsWith('.nxm')?writeScore(track):
    waveFile(new WebAssembly.Module(mixerBytes()),oscillatorTable(),[track])
  writeFileSync(output,data,{flag:'wx'})
}
