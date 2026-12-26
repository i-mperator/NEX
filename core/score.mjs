import {parse} from './frontend.mjs'
import {emitWasm,detachedChannel} from './emit.mjs'

// A score is sampled at 256 consecutive sixteenth-note positions. Like
// the kernel's score wrapper, store the low byte of each returned chord.
export function scorePattern(source,argument=0) {
  return sampleScore(parse(source),argument)
}

export function sampleScore(functions,argument=0,bytes) {
  const entry=functions.at(-1)
  if (entry.id!=='score' || entry.type!=='u32' || ![1,2].includes(entry.params.length) ||
      entry.params.some(param=>param.type!=='u32')) throw SyntaxError('expected score(t:u32[, n:u32]) -> u32')
  const module=new WebAssembly.Module(bytes ?? emitWasm(functions))
  const {score}=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  return Uint8Array.from({length:256},(_,t)=>score(t,argument))
}
