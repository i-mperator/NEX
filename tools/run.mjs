// The CLI supervises this process. User loops cannot hold its caller open.
import {readDocument,readProject} from './project.mjs'
import {DOCUMENT_SIZE,filterProgram} from '../core/filter.mjs'
import {parse} from '../core/frontend.mjs'
import {emitWasm,detachedChannel} from '../core/emit.mjs'
import {callScalar} from '../core/scalar.mjs'

const params=process.argv.slice(2)
const mode=['--run','--filter','--trace','--trace-filter'].includes(params[0]) ? params.shift() : '--run'
const [path,...args]=params
const tracing=mode==='--trace' || mode==='--trace-filter'
const json=tracing && args[0]==='--json'
if (json) args.shift()

try {
  const source=readProject(path)
  if (tracing) {
    const {traceProgram,formatTrace}=await import('../core/trace.mjs')
    const options={name:source.name}
    if (mode==='--trace-filter') {
      if (!args.length || args.length>2) throw Error('Expected a document path and an optional number')
      options.document=readDocument(args.shift(),DOCUMENT_SIZE)
    }
    const report=traceProgram(source,args,options)
    console.log(json ? JSON.stringify(report) : formatTrace(report))
    if (report.status!=='ok') process.exitCode=2
  } else if (mode==='--filter') {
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
