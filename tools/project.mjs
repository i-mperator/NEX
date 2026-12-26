import {basename,dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {openSync,closeSync,constants,fstatSync,readFileSync,readSync} from 'node:fs'
import {project,MODULE_BYTES,localSourceName} from '../core/project.mjs'

const libraries=fileURLToPath(new URL('../nexlib/',import.meta.url))
// A dependency name is one component. Open it without following a final
// symlink. A bounded read also handles a file that grows during loading.
function moduleText(path) {
  let fd
  try {
    fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    if (!fstatSync(fd).isFile()) return null
    const bytes=Buffer.alloc(MODULE_BYTES+1)
    let n=0
    while(n<bytes.length) {
      const count=readSync(fd,bytes,n,bytes.length-n,null)
      if (!count) break
      n+=count
    }
    if (n>MODULE_BYTES) throw RangeError('module too large: '+basename(path))
    return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,n))
  } catch (error) {
    if (error instanceof RangeError) throw error
    return null
  } finally {if (fd!==undefined) closeSync(fd)}
}

export function readProject(path,{library=false,bounded=false}={}) {
  const name=bounded ? localSourceName(basename(path)) : basename(path)
  const text=bounded ? moduleText(path) : readFileSync(path,'utf8')
  if (text==null) throw Error('expected a regular UTF-8 source file')
  return project(text,{
    name,library,
    resolve:file=>moduleText(file.startsWith('@')?join(libraries,file.slice(1)):join(dirname(path),file))
  })
}
