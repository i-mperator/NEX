// Fixed NXA1 layout shared with os/art.c. No code, offsets or filenames
// are accepted from the file. The editor retains a private copy.
export const ART_W=32, ART_H=24, ART_FRAMES=4, ART_DATA=72
export const ART_PIXELS=ART_W*ART_H, ART_BYTES=ART_DATA+ART_FRAMES*ART_PIXELS

export function readArt(bytes) {
  function invalid() {throw SyntaxError('Повреждён рисунок NXA1')}
  if (!(bytes instanceof Uint8Array) || bytes.length!==ART_BYTES) invalid()
  if ([78,88,65,49,ART_W,ART_H,ART_FRAMES].some((v,i)=>bytes[i]!==v) || bytes[7]>2) invalid()
  const data=Uint8Array.from(bytes)
  const view=new DataView(data.buffer)
  const colors=Uint32Array.from({length:16},(_,i)=>view.getUint32(8+4*i,true))
  if (colors.some(color=>color>0xffffff) || data.subarray(ART_DATA).some(i=>i>15)) invalid()
  const frames=Array.from({length:ART_FRAMES},(_,i)=>
    data.subarray(ART_DATA+i*ART_PIXELS,ART_DATA+(i+1)*ART_PIXELS))
  return {data,colors,frames,mode:data[7]}
}

// GIF LZW over 16 palette entries. Grow the code width in sync with
// the decoder, which learns a new dictionary entry one code later.
function encodeFrame(frame,scale) {
  const packed=[],dictionary=new Map()
  const clear=16,finish=17
  let next=18,width=5,word=0,bits=0,prefix=-1
  function send(code) {
    word|=code<<bits
    bits+=width
    while (bits>=8) {
      packed.push(word&255)
      bits-=8
      word>>>=8
    }
  }
  send(clear)
  const w=ART_W*scale,h=ART_H*scale
  for (let y=0;y<h;y++) {
    const row=Math.floor(y/scale)*ART_W
    for (let x=0;x<w;x++) {
      const color=frame[row+Math.floor(x/scale)]
      if (prefix<0) {prefix=color;continue}
      const key=prefix*16+color,known=dictionary.get(key)
      if (known!==undefined) {prefix=known;continue}
      send(prefix)
      if (next===4096) {
        send(clear)
        dictionary.clear()
        next=18
        width=5
      } else {
        dictionary.set(key,next++)
        if (next>(1<<width) && width<12) width++
      }
      prefix=color
    }
  }
  send(prefix)
  if (next===(1<<width) && width<12) width++
  send(finish)
  if (bits) packed.push(word)
  return packed
}

export function animationGif(bytes,bpm=104,scale=20) {
  const {frames,colors,mode}=readArt(bytes)
  if (!Number.isInteger(bpm) || bpm<60 || bpm>180) throw RangeError('tempo')
  if (!Number.isInteger(scale) || scale<1 || scale>32) throw RangeError('scale')
  const result=[]
  const text=s=>result.push(...new TextEncoder().encode(s))
  const le=v=>result.push(v&255,v>>8)
  const dimensions=()=>{le(ART_W*scale);le(ART_H*scale)}
  text('GIF89a')
  dimensions()
  result.push(0xb3,0,0)
  for(const color of colors) result.push(color>>16,(color>>8)&255,color&255)
  result.push(0x21,0xff,11)
  text('NETSCAPE2.0')
  result.push(3,1,0,0,0)
  // Mode 0 follows groups of four score steps. Other modes count
  // 6 or 3 foreground frames, each lasting three 100 Hz guest ticks.
  const duration=mode===0?Math.floor(720000/bpm)/120:mode===1?18:9
  for(const [i,frame] of frames.entries()) {
    result.push(0x21,0xf9,4,4)
    le(Math.round((i+1)*duration)-Math.round(i*duration))
    result.push(0,0,0x2c,0,0,0,0)
    dimensions()
    result.push(0,4)
    const stream=encodeFrame(frame,scale)
    for(let j=0;j<stream.length;j+=255) {
      const block=stream.slice(j,j+255)
      result.push(block.length,...block)
    }
    result.push(0)
  }
  result.push(0x3b)
  return Uint8Array.from(result)
}
