// Fixed-point phase increments (48 kHz) followed by signed samples of a
// full sine cycle. Both x86-64 and WebAssembly consume these exact bytes.
export function oscillatorTable() {
  const notes=[76,74,71,69,67,64,62,55]
  const bytes=new Uint8Array(2080),view=new DataView(bytes.buffer)
  notes.forEach((n,i)=>view.setUint32(i*4,Math.round(2**32*440*2**((n-69)/12)/48000),true))
  for(let i=0;i<1024;i++) view.setInt16(32+2*i,Math.round(32767*Math.sin(2*Math.PI*i/1024)),true)
  return bytes
}
