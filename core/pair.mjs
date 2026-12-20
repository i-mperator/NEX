import {Worker} from 'node:worker_threads'
import {parse} from './frontend.mjs'
import {emitWasm} from './emit.mjs'
import {newChannel,mismatched} from './channel.mjs'

function compile(source,arg,label) {
  if (!Number.isInteger(arg) || arg< -0x80000000 || arg>0xffffffff)
    throw RangeError(label+' argument must fit i32 or u32')
  try {
    const tree=parse(source)
    const main=tree.at(-1)
    const integer=type=>type==='u32' || type==='i32'
    if (main.id==='score' || main.id==='pixel' || main.params.length>1 ||
        !main.params.every(p=>integer(p.type)) || !integer(main.type))
      throw SyntaxError('expected a scalar function with zero or one integer argument')
    return {entry:main.id,signed:main.type==='i32',arg,module:new WebAssembly.Module(emitWasm(tree))}
  } catch (e) {
    throw new SyntaxError(label+': '+e.message,{cause:e})
  }
}

// The parent only supervises. All blocking waits occur on private workers.
// Both programs are compiled before either can start. Use trusted sources.
export async function runPair(left,right,{x=0,y=0,timeoutMs=5000,signal}={}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs<1 || timeoutMs>0x7fffffff)
    throw RangeError('invalid timeoutMs')
  signal?.throwIfAborted()
  const programs=[compile(left,x,'left'),compile(right,y,'right')]
  const words=newChannel()
  const workers=[]
  function start(program,side) {
    const worker=new Worker(new URL('./pair-worker.mjs',import.meta.url),{
      workerData:{program,words,side},execArgv:[]
    })
    workers.push(worker)
    return new Promise((resolve,reject)=>{
      worker.once('error',reject)
      worker.once('message',resolve)
      worker.once('exit',code=>reject(Error('worker exited without a result: '+code)))
    })
  }
  let timer,abort
  try {
    const jobs=programs.map(start)
    const cancellation=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('pair timed out after '+timeoutMs+' ms')),timeoutMs)
      abort=()=>reject(signal.reason)
      signal?.addEventListener('abort',abort,{once:true})
    })
    const [a,b]=await Promise.race([Promise.all(jobs),cancellation])
    return {left:a,right:b,mismatch:mismatched(words)}
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
    await Promise.all(workers.map(worker=>worker.terminate()))
  }
}
