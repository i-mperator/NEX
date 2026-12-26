import {MAX_IMPORTS,MODULE_BYTES,localSourceName} from './names.mjs'

export const ARCHIVE_LIMIT=96*1024

// A bounded, flat ZIP for Home. Only the files the resolver actually read
// can be exported. The OS supplies its own @ modules from ROM.
export function sourceArchive(project,entry) {
  const root=project.units.at(-1)
  const files=project.units.slice(0,-1).filter(u=>!u.name.startsWith('@'))
  files.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
  files.unshift({name:entry,text:root.text})
  return encodeArchive(files)
}

function encodeArchive(files) {
  if (files.length>MAX_IMPORTS+1) throw RangeError('too many project files')

  const names=new Set(),encoder=new TextEncoder()
  const entries=files.map(({name,text})=>{
    const key=localSourceName(name).toLowerCase()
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

// Read only the stored format emitted above and by the NEXUS Home tools.
// Re-encoding a bounded selection checks the CRCs, both sets of headers,
// offsets and end record, without implementing a general ZIP extractor.
export function readSourceArchive(bytes) {
  const invalid=()=>{throw SyntaxError('invalid NEX project archive')}
  if (!(bytes instanceof Uint8Array) || bytes.length>ARCHIVE_LIMIT) invalid()
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
  const files=[]
  let at=0
  while (at+30<=bytes.length && view.getUint32(at,true)===0x04034b50) {
    const size=view.getUint32(at+18,true)
    const length=view.getUint16(at+26,true)
    if (files.length>MAX_IMPORTS || size>MODULE_BYTES || length>23 ||
        at+30+length+size>bytes.length) invalid()
    at+=30
    const name=utf8.decode(bytes.subarray(at,at+length))
    at+=length
    const text=utf8.decode(bytes.subarray(at,at+size))
    at+=size
    if (files.length>1 && name<=files.at(-1).name) invalid()
    files.push({name,text})
  }
  if (!files.length) invalid()
  const copy=encodeArchive(files).bytes
  if (copy.length!==bytes.length || !copy.every((b,i)=>b===bytes[i])) invalid()
  return files
}
