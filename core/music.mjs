// Device-independent side of the NEXUS score format and kernel mixer.
// The only executable module used for playback is the trusted profiles/dsp.nex.
export const RATE=48000, BLOCK=960
export const songs=Object.freeze([
  {id:'orbit',title:'Орбита',bpm:104},
  {id:'polar',title:'Север',bpm:76},
  {id:'rain',title:'Ливень',bpm:128}
])

function validScore({bpm,pattern}) {
  if (!Number.isInteger(bpm) || bpm<60 || bpm>180) throw RangeError('Темп от 60 до 180')
  if (!(pattern instanceof Uint8Array) || !pattern.length || pattern.length>256 || pattern.length%16)
    throw RangeError('В партитуре должно быть от 1 до 16 полных тактов')
}

export function readScore(bytes) {
  function invalid() {throw SyntaxError('Повреждённая партитура NXM')}
  if (!(bytes instanceof Uint8Array) || bytes.length<42 || bytes.length>537 || (bytes.length-9)%33) invalid()
  const bars=(bytes.length-9)/33,text=String.fromCharCode(...bytes)
  if (text.slice(0,5)!==(bars===1?'NXM1\n':'NXM2\n') || !/^\d{3}\n$/.test(text.slice(5,9))) invalid()
  const bpm=Number(text.slice(5,8)),pattern=new Uint8Array(bars*16)
  for (let i=0;i<bars;i++) {
    const row=text.slice(9+33*i,42+33*i)
    if (!/^[0-9A-F]{32}\n$/.test(row)) invalid()
    for (let j=0;j<16;j++) pattern[i*16+j]=parseInt(row.slice(2*j,2*j+2),16)
  }
  validScore({bpm,pattern})
  return {bpm,pattern}
}

export function writeScore({bpm,pattern}) {
  validScore({bpm,pattern})
  let text=(pattern.length===16?'NXM1\n':'NXM2\n')+String(bpm).padStart(3,'0')+'\n'
  pattern.forEach((v,i)=>{
    text+=v.toString(16).padStart(2,'0').toUpperCase()
    if (i%16===15) text+='\n'
  })
  return new TextEncoder().encode(text)
}

export function songFrames({bpm,pattern}) {
  validScore({bpm,pattern})
  return Math.floor(RATE*15/bpm)*pattern.length
}

// Like the real AC97 driver, fill up to one 20 ms block per call and
// split it at each score boundary. Reuse the output between calls.
export function player(module,oscillators,tracks,volume=40) {
  if (!(oscillators instanceof Uint8Array) || oscillators.length!==2080) throw RangeError('oscillators')
  if (!Array.isArray(tracks) || !tracks.length) throw RangeError('playlist')
  const list=tracks.map(track=>{
    validScore(track)
    return {duration:Math.floor(RATE*15/track.bpm),pattern:Uint8Array.from(track.pattern)}
  })
  const {mix,meter,strike,dsp_size,$memory}=new WebAssembly.Instance(module).exports
  const table=dsp_size(),out=table+oscillators.length
  if (table>66*1024 || out%4 || out+4*BLOCK>$memory.buffer.byteLength) throw RangeError('audio bank')
  new Uint8Array($memory.buffer,table,oscillators.length).set(oscillators)
  const pcm=new Uint8Array($memory.buffer,out,4*BLOCK)
  let current=0,position=0,remaining=0,next=0,level=0
  function setVolume(percent) {
    if (!Number.isInteger(percent) || percent<0 || percent>100) throw RangeError('volume')
    level=percent
  }
  setVolume(volume)
  function trigger() {
    if (next===list[current].pattern.length) {
      next=0
      current=(current+1)%list.length
    }
    const song=list[current]
    position=next++
    remaining=song.duration
    strike(0,table,song.pattern[position],0)
  }
  return {
    setVolume,
    chime(mask) {
      return !!(level && Number.isInteger(mask) && mask>0 && mask<=255 && strike(0,table,mask,1))
    },
    get track() {return current},
    get step() {return position},
    get lights() {
      if (!level) return 0
      let v=(position&15)<<24
      for (let i=0;i<8;i++) v|=((meter(0,i)+2)>>2)<<(3*i)
      return v
    },
    render(n=BLOCK) {
      if (!Number.isInteger(n) || n<1 || n>BLOCK) throw RangeError('audio block')
      let done=0
      while (done<n) {
        if (!remaining) trigger()
        const len=Math.min(n-done,remaining)
        mix(0,table,out+4*done,len,level)
        done+=len
        remaining-=len
      }
      return n===BLOCK?pcm:pcm.subarray(0,4*n)
    }
  }
}

export function waveFile(module,oscillators,scores,level=40) {
  const size=scores.reduce((total,song)=>total+songFrames(song)*4,0)
  if (size>RATE*4*240) throw RangeError('До четырёх минут на запись')
  const play=player(module,oscillators,scores,level)
  const bytes=new Uint8Array(44+size),raw=new DataView(bytes.buffer)
  function tag(offset,text) {bytes.set(new TextEncoder().encode(text),offset)}
  tag(0,'RIFF')
  tag(8,'WAVEfmt ')
  tag(36,'data')
  for (const [i,v] of [[4,36+size],[16,16],[24,RATE],[28,RATE*4],[40,size]]) raw.setUint32(i,v,true)
  for (const [i,v] of [[20,1],[22,2],[32,4],[34,16]]) raw.setUint16(i,v,true)
  for (let i=44;i<bytes.length;i+=BLOCK*4)
    bytes.set(play.render(Math.min(BLOCK,(bytes.length-i)/4)),i)
  return bytes
}
