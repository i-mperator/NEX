import {parentPort,workerData} from 'node:worker_threads'
import {endpoint} from './channel.mjs'
import {detachedChannel} from './emit.mjs'

const {words,side,program}=workerData
const port=endpoint(words,side)
try {
  const {module,entry,arg,signed}=program
  const instance=new WebAssembly.Instance(module,{nexus:{...detachedChannel,...port}})
  const value=instance.exports[entry](arg)
  parentPort.postMessage({value:signed?value:value>>>0,...port.counts()})
} finally {
  port.close()
}
