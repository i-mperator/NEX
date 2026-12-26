// The CLI supervises this process. User loops cannot hold its caller open.
import {readDocument,readProject} from './project.mjs'
import {DOCUMENT_SIZE,filterProgram} from '../core/filter.mjs'
import {parse} from '../core/frontend.mjs'
import {emitWasm,detachedChannel} from '../core/emit.mjs'
import {callScalar} from '../core/scalar.mjs'

try {
  const params=process.argv.slice(2)
  const filter=params[0]==='--filter'
  if (filter || params[0]==='--run') params.shift()
  const [path,...args]=params
  const source=readProject(path)
  if (filter) {
    const run=filterProgram(source)
    const input=readDocument(args[0],DOCUMENT_SIZE)
    process.stdout.write(run(input,Number(args[1]??0)))
  } else {
    const tree=parse(source)
    const module=new WebAssembly.Module(emitWasm(tree))
    const api=new WebAssembly.Instance(module,{nexus:detachedChannel}).exports
    console.log(callScalar(tree.at(-1),api,args))
  }
} catch (error) {
  console.error(error.message)
  process.exitCode=1
}
