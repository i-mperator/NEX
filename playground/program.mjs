import {project,MODULE_BYTES} from '../core/project.mjs'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm,detachedChannel} from '../core/emit.mjs'
import {liveTree,liveInstance,DRAW_SIZE,STATE_SIZE,WIDTH,HEIGHT} from '../core/live.mjs'
import {rasterTree} from '../core/raster.mjs'
import {W,H} from '../profiles/raster.mjs'

function valueOf(raw,type) {
  const s=raw.trim()
  if (type==='bool' && (s==='true' || s==='false')) return Number(s==='true')
  if (/^-?(0x[\da-fA-F](?:_?[\da-fA-F])*|0b[01](?:_?[01])*|\d(?:_?\d)*)$/.test(s)) {
    const n=Number(s.replace(/^-|_/g,''))*(s.startsWith('-') ? -1 : 1)
    if (type==='u32' && n>=0 && n<=4294967295) return n
    if (type==='i32' && n>=-2147483648 && n<=2147483647) return n
    if (type==='bool' && (n===0 || n===1)) return n
  }
  throw RangeError('Expected '+type+' input')
}

function scalarCall(entry,input) {
  const scalar=t=>t==='bool' || t==='u32' || t==='i32'
  if (!scalar(entry.type) || entry.params.some(p=>!scalar(p.type)))
    throw SyntaxError('Use a scalar function, pixel, draw or update + paint as the entry point.')
  const args=input.trim() ? input.split(',') : []
  if (args.length!==entry.params.length)
    throw RangeError('Expected '+entry.params.length+' arguments, received '+args.length)
  return args.map((s,i)=>valueOf(s,entry.params[i].type))
}

// This function and its returned frame callbacks run only in a dedicated
// worker in the browser. The host can terminate an unbounded NEX loop.
export function compileProgram(source,input,library) {
  if (!source.trim()) throw SyntaxError('Write a function or select an example.')
  if (new TextEncoder().encode(source).length>MODULE_BYTES) throw RangeError('Source exceeds 8192 UTF-8 bytes.')
  const unit=project(source,{name:'main.nex',library:true,resolve:name=>library.get(name)})
  const parsed=parse(unit)
  const entry=parsed.at(-1)
  const signature=entry.id+'('+entry.params.map(p=>p.type).join(', ')+') → '+entry.type
  const live=entry.id==='draw' || entry.id==='paint'
  const raster=entry.id==='pixel'
  const direct=entry.id==='draw'
  const tree=live ? liveTree(unit) : raster ? rasterTree(unit) : parsed
  const bufferSize=live ? direct ? DRAW_SIZE : STATE_SIZE : 0
  const bytes=emitWasm(tree,{bufferSize})
  const module=new WebAssembly.Module(bytes)
  const output={bytes,c:emitC(tree),signature}
  if (live) {
    const seed=valueOf(input.trim() || '0','u32')
    const scene=liveInstance(module,direct,seed,{},detachedChannel)
    return {
      output:{...output,mode:'live',width:WIDTH,height:HEIGHT},
      frame(events=0,held=0,music=0) {
        const pixels=scene.next(events,held,music)
        return pixels ? {pixels:pixels.slice(),inks:scene.inks,frame:scene.frames,waiting:scene.waiting}
                      : {done:true,frame:scene.frames}
      }
    }
  }
  const api=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  if (raster) {
    const pixels=new Uint8Array(W*H)
    for (let i=0;i<pixels.length;i++) pixels[i]=api.pixel(i%W,Math.floor(i/W))
    return {output:{...output,mode:'raster',width:W,height:H,pixels}}
  }
  const args=scalarCall(entry,input)
  const result=api[entry.id](...args)
  const value=entry.type==='bool' ? Boolean(result) : entry.type==='u32' ? result>>>0 : result
  return {output:{...output,mode:'scalar',value}}
}
