// Module names must fit one Home entry, including a possible ROM prefix.
export const MAX_IMPORTS=8, MODULE_BYTES=8192

export function validModuleName(name,local=false) {
  return typeof name==='string' && name.length<=23 && !(local && name.startsWith('@'))
    && /^@?[A-Za-z0-9_-][A-Za-z0-9._-]*\.nex$/.test(name)
}

export function localSourceName(name) {
  if (!validModuleName(name,true)) throw SyntaxError('expected a simple .nex file name')
  return name
}
