import {parse} from './frontend.mjs'
import {emitWasm,detachedChannel} from './emit.mjs'

import {liveInstance,DRAW_SIZE,STATE_SIZE} from './surface.mjs'
export * from './surface.mjs'

export function liveTree(source) {
  return validateLive(parse(source))
}

export function validateLive(functions) {
  const update=functions.find(f=>f.id==='update')
  const paint=functions.at(-1)
  const valid=(f,n)=>f?.type==='u32' && f.params.length===n &&
    f.params.every((param,i)=>param.type===(i===0?'buf':'u32'))
  if (paint.id==='draw') {
    if (![3,4,5,6].some(n=>valid(paint,n))) throw SyntaxError('expected draw(buf,keys,t[,seed[,held[,music]]]) -> u32')
    return functions
  }
  if (![3,4,5,6].some(n=>valid(update,n))) throw SyntaxError('expected update(buf,keys,t[,seed[,held[,music]]]) -> u32')
  if (paint.id!=='paint' || !valid(paint,4)) throw SyntaxError('expected paint(buf,x,y,t) -> u32')
  return functions
}

export function liveProgram(source,seed=0,host={}) {
  const tree=liveTree(source),direct=tree.at(-1).id==='draw'
  const bytes=emitWasm(tree,{bufferSize:direct?DRAW_SIZE:STATE_SIZE})
  return liveInstance(new WebAssembly.Module(bytes),direct,seed,host,detachedChannel)
}
