import {basename,dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openSync,closeSync,constants,fstatSync,readFileSync,readSync} from 'node:fs'
import {project,MODULE_BYTES,localSourceName} from '../core/project.mjs'
import {readSourceArchive,ARCHIVE_LIMIT} from '../core/archive.mjs'

const libraries=fileURLToPath(new URL('../nexlib/',import.meta.url))
// Stop one byte past the limit even for inputs whose size changes
// while they are being read. The caller supplies the path policy.
function readUpTo(fd,limit) {
  const bytes=Buffer.alloc(limit+1)
  let n=0
  while(n<bytes.length) {
    const count=readSync(fd,bytes,n,bytes.length-n,null)
    if (!count) break
    n+=count
  }
  return bytes.subarray(0,n)
}

export function readDocument(path,limit) {
  const fd=openSync(path,constants.O_RDONLY)
  try {
    const bytes=readUpTo(fd,limit)
    if (bytes.length>limit) throw RangeError('input too large')
    return bytes
  } finally { closeSync(fd) }
}

// A dependency name is one component. Open it without following a final
// symlink. A bounded read also handles a file that grows during loading.
function readBounded(path,limit) {
  let fd
  try {
    fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    if (!fstatSync(fd).isFile()) return null
    const bytes=readUpTo(fd,limit)
    if (bytes.length>limit) throw RangeError('module too large: '+basename(path))
    return bytes
  } catch (error) {
    if (error instanceof RangeError) throw error
    return null
  } finally {if (fd!==undefined) closeSync(fd)}
}

function moduleText(path) {
  const bytes=readBounded(path,MODULE_BYTES)
  if (bytes==null) return null
  try {return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
  catch {return null}
}

export function readProject(path,{library=false,bounded=false}={}) {
  let name=basename(path),text,local
  if (name.endsWith('.nex.zip') && !bounded && !library) {
    const files=readSourceArchive(readBounded(path,ARCHIVE_LIMIT))
    name=files[0].name
    text=files[0].text
    local=new Map(files.slice(1).map(f=>[f.name,f.text]))
  } else {
    if (bounded) localSourceName(name)
    text=bounded ? moduleText(path) : readFileSync(path,'utf8')
    if (text==null) throw Error('expected a regular UTF-8 source file')
  }
  return project(text,{name,library,resolve(file) {
    if (file.startsWith('@')) return moduleText(join(libraries,file.slice(1)))
    // Archived sources never fall back to siblings on the host filesystem.
    return local ? local.get(file) : moduleText(join(dirname(path),file))
  }})
}
