// The CLI supervises this process. User loops cannot hold its caller open.
import {readProject} from './project.mjs'
import {parse} from '../core/frontend.mjs'
import {emitWasm,detachedChannel} from '../core/emit.mjs'
import {callScalar} from '../core/scalar.mjs'

try {
  const [path,...args]=process.argv.slice(2)
  const tree=parse(readProject(path))
  const module=new WebAssembly.Module(emitWasm(tree))
  const api=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
  console.log(callScalar(tree.at(-1),api,args))
} catch (error) {
  console.error(error.message)
  process.exitCode=1
}
