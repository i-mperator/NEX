// Interactive NEXUS ABI. Run only trusted, finite updates in-process.
export const WIDTH=160, HEIGHT=96, STATE_SIZE=4096
export const STATE_OFFSET=16384, DRAW_SIZE=STATE_OFFSET+STATE_SIZE
export const keys=Object.freeze({
  left:1,right:2,up:4,down:8,action:16,enter:32,reset:64,mouse:128,background:0x1000000,
  note:0x2000000,noteShift:26,undo:0x20000000,duplicate:0x40000000,drag:0x80000000
})

// Allow the same surface runtime in a self-contained offline tool.
// The caller supplies a trusted, already compiled module and its ABI.
export function liveInstance(module,direct,seed=0,host={},defaults={}) {
  const nexus={...defaults,...host}
  if (host.phrase) nexus.phrase=address=>host.phrase(new Uint8Array($memory.buffer,address,16).slice())
  let inks=null,pending=null,document=null,waiting=false
  nexus.wait_input=()=>{waiting=true;return 1}
  nexus.offer=(address,n)=>{
    const bytes=new Uint8Array($memory.buffer,address,n).slice()
    if (host.offer && !host.offer(bytes.slice())) return 0
    document=bytes
    return 1
  }
  nexus.inks=address=>{
    const data=new DataView($memory.buffer,address,64)
    pending=Uint32Array.from({length:16},(_,i)=>data.getUint32(i*4,true)&0xffffff)
    return 1
  }
  const {update,paint,draw,$memory}=new WebAssembly.Instance(module,{nexus}).exports
  const tick=direct?draw:update
  const surface=direct && new Uint8Array($memory.buffer,0,WIDTH*HEIGHT)
  const pixels=new Uint8Array(WIDTH*HEIGHT)
  let t=0,done=false
  return {
    state: new Uint8Array($memory.buffer,direct?STATE_OFFSET:0,STATE_SIZE),
    get inks() {return inks?.slice() ?? null},
    get document() {return document?.slice() ?? null},
    get waiting() {return waiting},
    get frames() {return t},
    next(events=0,held=0,music=0) {
      // The player can gate its clock with waiting. Explicit steps still
      // advance exactly once, including releases with no bits set.
      waiting=false
      if (done || tick(0,events,t,seed,held&15,music&0xfffffff)) {done=true;return null}
      if (direct) pixels.set(surface)
      else for (let y=0;y<HEIGHT;y++)
        for (let x=0;x<WIDTH;x++) pixels[y*WIDTH+x]=paint(0,x,y,t)
      if (pending) {inks=pending;pending=null}
      t=(t+1)>>>0
      return pixels
    }
  }
}
