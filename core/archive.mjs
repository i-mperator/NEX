import {MAX_IMPORTS,MODULE_BYTES,validModuleName} from './names.mjs'

// A bounded, flat ZIP for Home. Only the files the resolver actually read
// can be exported. The OS supplies its own @ modules from ROM.
export function sourceArchive(project,entry) {
  const root=project.units.at(-1)
  const files=project.units.slice(0,-1).filter(u=>!u.name.startsWith('@'))
  files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
  files.unshift({name:entry,text:root.text})
  if (files.length>MAX_IMPORTS+1) throw RangeError('too many project files')

  const names=new Set(),encoder=new TextEncoder()
  const entries=files.map(({name,text})=>{
    if (!validModuleName(name,true)) throw SyntaxError('expected a simple .nex file name')
    const key=name.toLowerCase()
    if (names.has(key)) throw SyntaxError('duplicate file name: '+name)
    names.add(key)
    const data=encoder.encode(text)
    if (!data.length || data.length>MODULE_BYTES || text.includes('\0'))
      throw RangeError('expected 1 to 8192 UTF-8 bytes: '+name)
    let crc=0xffffffff
    for (const byte of data) {
      crc^=byte
      for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    return {name:encoder.encode(name),data,crc:~crc}
  })
  // ZIP method 0 (stored). No host paths, local timestamps or extra fields.
  // https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT sections 4.3.7–4.3.16.
  const size=entries.reduce((n,f)=>n+30+46+2*f.name.length+f.data.length,22)
  const bytes=new Uint8Array(size), view=new DataView(bytes.buffer)
  let offset=0
  function u16(n) {view.setUint16(offset,n,true);offset+=2}
  function u32(n) {view.setUint32(offset,n,true);offset+=4}
  function put(data) {bytes.set(data,offset);offset+=data.length}
  function header(file) {
    u16(10) // version 1.0, flags, method, 1980-01-01 at midnight
    u16(0);u16(0);u16(0);u16(33)
    u32(file.crc);u32(file.data.length);u32(file.data.length)
    u16(file.name.length);u16(0)
  }
  for (const file of entries) {
    file.offset=offset
    u32(0x04034b50);header(file);put(file.name);put(file.data)
  }
  const directory=offset
  for (const file of entries) {
    u32(0x02014b50);u16(0x0314);header(file)
    u16(0);u16(0);u16(0)
    u32(0x81a40000) // regular file, 0644
    u32(file.offset);put(file.name)
  }
  const length=offset-directory
  u32(0x06054b50);u16(0);u16(0);u16(entries.length);u16(entries.length)
  u32(length);u32(directory);u16(0)
  return {bytes,names:files.map(f=>f.name)}
}
