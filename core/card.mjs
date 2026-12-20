import {readArt,ART_BYTES} from './animation.mjs'
import {readScore,writeScore} from './music.mjs'

export const CARD_MAX=3837
export function crc32(bytes) {
  let crc=-1
  for(const b of bytes) {
    crc^=b
    for(let i=0;i<8;i++) crc=(crc>>>1)^(crc&1?0xedb88320:0)
  }
  return (~crc)>>>0
}

// Keep captions within the NEXUS bitmap font and the space in the viewer.
function checkCaption(text) {
  if (typeof text!=='string' || text.length>48 || /[^\x20-\x7eА-Яа-яЁё·«»—–…№°→←↑↓×÷✓]/u.test(text))
    throw SyntaxError('Подпись до 48 знаков. Используй русский или английский алфавит и знаки препинания.')
}

export function writeCard(data,track,caption='') {
  checkCaption(caption)
  const {data:art}=readArt(data)
  const notes=writeScore(track),text=new TextEncoder().encode(caption)
  const raw=new Uint8Array(8+art.length+notes.length+text.length+4)
  const view=new DataView(raw.buffer)
  raw.set([78,88,86,49])
  view.setUint16(4,text.length,true)
  view.setUint16(6,notes.length,true)
  raw.set(art,8)
  raw.set(notes,8+ART_BYTES)
  raw.set(text,8+ART_BYTES+notes.length)
  view.setUint32(raw.length-4,crc32(raw.subarray(0,-4)),true)
  return raw
}

export function readCard(raw) {
  const fail=()=>{throw SyntaxError('Не удалось прочитать открытку NXV1')}
  if (!(raw instanceof Uint8Array) || raw.length<8+ART_BYTES+42+4 || raw.length>CARD_MAX) fail()
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  if (view.getUint32(0,false)!==0x4e585631) fail()
  const size=view.getUint16(4,true),notes=view.getUint16(6,true)
  const start=8+ART_BYTES,at=start+notes
  if (at+size+4!==raw.length || view.getUint32(raw.length-4,true)!==crc32(raw.subarray(0,-4))) fail()
  const art=readArt(raw.subarray(8,start))
  const track=readScore(raw.subarray(start,at))
  let caption
  try {caption=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(raw.subarray(at,-4))}
  catch {fail()}
  checkCaption(caption)
  return {art:art.data,track,caption}
}
