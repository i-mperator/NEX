export const W=320, H=192, N=W*H

const stops = [
  [0,7,10,16],[9,17,24,39],[28,44,55,80],[55,77,106,147],
  [89,142,190,228],[127,247,252,255],
  [128,40,25,32],[148,132,52,29],[176,231,96,34],[202,255,162,63],
  [226,255,211,137],[255,255,252,232]
]
export const palette = Array.from({length:256},(_,i)=>{
  const j=stops.findIndex(([k])=>k>=i)
  const [hi,...b]=stops[j], [lo,...a]=stops[j-1]??stops[j]
  return a.map((v,k)=>Math.round(v+(b[k]-v)*(i-lo)/(hi-lo||1)))
})
