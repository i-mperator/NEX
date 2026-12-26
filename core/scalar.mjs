// Host integer input follows the source literal notation and the parameter's type.
export function parseScalar(raw,type) {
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

export function callScalar(entry,api,args) {
  const scalar=t=>t==='bool' || t==='u32' || t==='i32'
  if (!scalar(entry.type) || entry.params.some(p=>!scalar(p.type)))
    throw SyntaxError('Expected a function with only u32, i32 or bool parameters and result.')
  if (args.length!==entry.params.length)
    throw RangeError('Expected '+entry.params.length+' arguments, received '+args.length)
  const values=args.map((s,i)=>parseScalar(s,entry.params[i].type))
  const result=api[entry.id](...values)
  return entry.type==='bool' ? Boolean(result) : entry.type==='u32' ? result>>>0 : result
}
