import {player,BLOCK,RATE,songFrames} from './music.mjs'

// A real Web Audio loop needs no periodic JS callbacks to keep playing
// in a background tab. Include the onset once. By eight seconds all voices
// and echoes in the loop have passed through the initial silent state.
export const LEAD=8*RATE
export async function renderLoop(module,table,track,buffer,ready) {
  const synth=player(module,table,[track])
  const counts=songFrames(track)+LEAD
  const meters=new Uint32Array(Math.ceil(counts/BLOCK))
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1)
  if (left.length!==counts || right.length!==counts) throw RangeError('audio buffer')
  let start=performance.now()
  for(let base=0;base<counts;base+=BLOCK) {
    const n=Math.min(counts-base,BLOCK)
    const pcm=synth.render(n)
    const data=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength)
    for(let i=0;i<n;i++) {
      left[base+i]=data.getInt16(i*4,true)/32768
      right[base+i]=data.getInt16(i*4+2,true)/32768
    }
    meters[base/BLOCK]=synth.lights
    if (performance.now()-start>10) {
      if (!ready((base+n)/counts)) return null
      await new Promise(resolve=>setTimeout(resolve,0))
      start=performance.now()
    }
  }
  return {buffer,meters}
}

export function soundDeck(module,table,changed,failed) {
  let context,gain,source,mix,track
  let epoch=0,progress=null,offset=0,origin=0,volume=40
  const contextType=window.AudioContext||window.webkitAudioContext
  function moment() {
    if (!source) return offset
    const frames=Math.max(0,Math.floor((context.currentTime-origin)*RATE))
    const cycle=songFrames(track)
    return frames>=cycle+LEAD?LEAD+((frames-LEAD)%cycle):frames
  }
  function stop() {
    epoch++
    progress=null
    if (source) {
      offset=moment()
      source.stop()
      source.disconnect()
      source=null
    }
    changed()
  }
  async function start() {
    if (!contextType) {failed('Браузер без Web Audio. Музыку можно сохранить в WAV.');return}
    const attempt=++epoch
    progress=0
    changed()
    try {
      if (!context) {
        context=new contextType()
        gain=context.createGain()
        gain.gain.value=volume/40
        gain.connect(context.destination)
      }
      // A suspended context can also leave resume() pending indefinitely.
      // Allow the user to retry and keep the silent controls available.
      let timeout
      try {
        await Promise.race([context.resume(),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('audio timeout')),4000)
        })])
      } finally {clearTimeout(timeout)}
      if (attempt!==epoch) return
      if (context.state!=='running') throw Error('audio not allowed')
      if (!mix) {
        const buffer=context.createBuffer(2,songFrames(track)+LEAD,RATE)
        const prepared=await renderLoop(module,table,track,buffer,fraction=>{
          if (attempt!==epoch) return false
          progress=fraction
          changed()
          return true
        })
        if (attempt!==epoch || !prepared) return
        mix=prepared
      }
      const node=context.createBufferSource()
      node.buffer=mix.buffer
      node.loop=true
      node.loopStart=LEAD/RATE
      node.loopEnd=node.buffer.duration
      node.connect(gain)
      const now=context.currentTime
      node.start(now,offset/RATE)
      origin=now-offset/RATE
      source=node
    } catch {
      if (attempt!==epoch) return
      failed('Звук недоступен. Разреши воспроизведение и попробуй ещё раз.')
    }
    progress=null
    changed()
  }
  return {
    toggle() {if (source || progress!==null) stop(); else start()},
    stop,
    seek(step) {
      if (!track || !Number.isInteger(step) || step<0 || step>=track.pattern.length)
        throw RangeError('score position')
      const playing=!!source || progress!==null
      stop()
      offset=Math.floor(RATE*15/track.bpm)*step
      if (playing) start()
      else changed()
    },
    select(song) {
      const wasPlaying=!!source || progress!==null
      stop()
      track=song
      mix=null
      offset=0
      if (wasPlaying) start()
      else changed()
    },
    setVolume(value) {
      volume=Math.max(0,Math.min(100,value))
      if (gain) gain.gain.setTargetAtTime(volume/40,context.currentTime,.01)
      changed()
    },
    get progress(){return progress},
    get playing(){return !!source},
    get volume(){return volume},
    get frame(){return moment()},
    get lights() {return source && volume?mix.meters[Math.floor(moment()/BLOCK)]:0}
  }
}
