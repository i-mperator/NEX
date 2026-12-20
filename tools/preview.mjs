// Generate previews using the same NEX code as a running application.
import { writeFileSync } from 'node:fs'
import { readProject } from './project.mjs'
import { rasterTree, renderNex } from '../core/raster.mjs'
import { liveProgram, WIDTH, HEIGHT } from '../core/live.mjs'
const [source,output,seed,frames]=process.argv.slice(2)
const program=readProject(source,{library:true})
function interactive() {
  const game=liveProgram(program,Number(seed))
  let pixels
  for(let i=0;i<Number(frames);i++) pixels=game.next()
  if (!pixels) throw Error('No frame for '+source)
  const image=Uint8Array.from({length:WIDTH*HEIGHT*4},(_,i)=>
    pixels[Math.floor(i/(4*WIDTH))*WIDTH+Math.floor(i/2)%WIDTH])
  const inks=game.inks
  if (!inks) return image
  const rgb=Buffer.alloc(inks.length*3)
  inks.forEach((v,i)=>rgb.writeUIntBE(v,i*3,3))
  return Buffer.concat([image,rgb])
}
writeFileSync(output,frames ? interactive() : renderNex(rasterTree(program)))
