import {parse} from './frontend.mjs'
import {emitWasm,detachedChannel} from './emit.mjs'

export const DOCUMENT_SIZE=8192

export function validateFilter(functions) {
  const entry=functions.at(-1)
  const types=entry.params.map(p=>p.type).join(',')
  if (entry.id!=='filter' || entry.type!=='u32' || !['buf,u32,buf','buf,u32,buf,u32'].includes(types))
    throw new SyntaxError('expected filter(buf,len,buf[,arg]) -> u32')
  return functions
}

export function filterProgram(source) {
  const functions=validateFilter(parse(source))
  return filterInstance(new WebAssembly.Module(emitWasm(functions,{bufferSize:DOCUMENT_SIZE})))
}

// A fresh instance gives each call a private input and a zeroed output.
// Execute only trusted finite programs when using this in-process API.
export function filterInstance(module,imports={nexus:detachedChannel}) {
  return (input,arg=0)=>{
    if (!(input instanceof Uint8Array)) throw TypeError('expected bytes')
    if (input.length>DOCUMENT_SIZE) throw RangeError('input too large')
    if (!Number.isInteger(arg) || arg<0 || arg>0xffffffff) throw RangeError('expected u32')
    const {filter,$memory}=new WebAssembly.Instance(module,imports).exports
    const bytes=new Uint8Array($memory.buffer)
    bytes.set(input)
    const length=filter(0,input.length,DOCUMENT_SIZE,arg)>>>0
    if (length>DOCUMENT_SIZE) throw RangeError('output too large')
    return bytes.slice(DOCUMENT_SIZE,DOCUMENT_SIZE+length)
  }
}
