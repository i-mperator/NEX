import {project,MODULE_BYTES,localSourceName} from '../core/project.mjs'
import {parse} from '../core/frontend.mjs'
import {sourceArchive} from '../core/archive.mjs'
import {emitC,emitWasm,detachedChannel} from '../core/emit.mjs'
import {validateLive,liveInstance,DRAW_SIZE,STATE_SIZE,WIDTH,HEIGHT} from '../core/live.mjs'
import {validateRaster} from '../core/raster.mjs'
import {sampleScore} from '../core/score.mjs'
import {W,H} from '../profiles/raster.mjs'
import {parseScalar,callScalar} from '../core/scalar.mjs'
import {DOCUMENT_SIZE,validateFilter,filterInstance} from '../core/filter.mjs'
import {traceProgram} from '../core/trace.mjs'

function draftProject(source,library,group) {
  if (!source.trim()) throw SyntaxError('Write a function or select an example.')
  if (new TextEncoder().encode(source).length>MODULE_BYTES) throw RangeError('Source exceeds 8192 UTF-8 bytes.')
  const name=group ? localSourceName(group.name) : 'main.nex'
  const local=new Map(group?.modules)
  return project(source,{name,library:!group,
    resolve:name=>name.startsWith('@') ? library.get(name) : local.get(name)})
}

export function traceDraft(source,input,library,group,documentBytes,name) {
  const unit=draftProject(source,library,group)
  const args=input.trim() ? input.split(',') : []
  return traceProgram(unit,args,{document:documentBytes,name:group?.name || name})
}

// This function and its returned frame callbacks run only in a dedicated
// worker in the browser. The host can terminate an unbounded NEX loop.
export function compileProgram(source,input,library,group,documentBytes) {
  const unit=draftProject(source,library,group)
  const tree=parse(unit)
  const entry=tree.at(-1)
  const signature=entry.id+'('+entry.params.map(p=>p.type).join(', ')+') → '+entry.type
  const live=entry.id==='draw' || entry.id==='paint'
  const raster=entry.id==='pixel'
  const filter=entry.id==='filter' && entry.params.some(p=>p.type==='buf')
  if (filter) validateFilter(tree)
  const direct=entry.id==='draw'
  if (live) validateLive(tree)
  if (raster) {
    if (unit.length>6000) throw RangeError('The raster profile allows up to 6000 characters.')
    validateRaster(tree)
  }
  const bufferSize=filter ? DOCUMENT_SIZE : live ? direct ? DRAW_SIZE : STATE_SIZE : 0
  const bytes=emitWasm(tree,{bufferSize})
  const output={bytes,c:emitC(tree),signature}
  if (group) output.archive=sourceArchive(unit,group.name)
  if (entry.id==='score') {
    const bpm=parseScalar(input.trim() || '104','u32')
    if (bpm<60 || bpm>180) throw RangeError('Expected 60–180 BPM')
    const pattern=sampleScore(tree,bpm,bytes)
    return {output:{...output,mode:'score',track:{bpm,pattern}}}
  }
  const module=new WebAssembly.Module(bytes)
  if (filter) {
    // When discovering a filter in a new draft, let the user provide its
    // document before executing. A deliberately empty document is valid.
    const options={...output,mode:'filter',argument:entry.params.length===4}
    if (documentBytes!==undefined) {
      const arg=options.argument ? parseScalar(input.trim() || '0','u32') : 0
      options.result=filterInstance(module)(documentBytes,arg)
    }
    return {output:options}
  }
  if (live) {
    const seed=parseScalar(input.trim() || '0','u32')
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
  const value=callScalar(entry,api,input.trim() ? input.split(',') : [])
  return {output:{...output,mode:'scalar',value}}
}
