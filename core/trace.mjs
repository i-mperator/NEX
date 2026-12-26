import {parse} from './frontend.mjs'
import {emitWasm,detachedChannel} from './emit.mjs'
import {callScalar,parseScalar} from './scalar.mjs'
import {DOCUMENT_SIZE,filterInstance,validateFilter} from './filter.mjs'

// A trace is an opt-in execution. It never replaces the module exported
// by the compiler. Each step references a deduplicated source location.
export const TRACE_LIMIT=2048

function traceCoordinates(unit) {
  const starts=[0]
  for (let i=0;i<unit.text.length;i++) if (unit.text[i]==='\n') starts.push(i+1)
  return offset=>{
    let lo=0,hi=starts.length
    while (lo+1<hi) {
      const mid=(lo+hi)>>1
      if (starts[mid]<=offset) lo=mid
      else hi=mid
    }
    const column=1+[...unit.text.slice(starts[lo],offset)].length
    return {line:lo+1,column}
  }
}

function traceValue(bits,type) {
  return type==='bool' ? bits!==0 : type==='i32' ? bits|0 : bits>>>0
}

export function traceProgram(project,args=[],{name=project.name || 'main.nex',document:input,limit=TRACE_LIMIT}={}) {
  if (!Number.isInteger(limit) || limit<1 || limit>TRACE_LIMIT) throw RangeError('Invalid trace limit')
  const locations=new WeakMap()
  const functions=parse(project,{locations})
  const entry=functions.at(-1),filter=input!==undefined
  if (filter) {
    validateFilter(functions)
    if (args.length>1) throw RangeError('Expected at most one filter argument')
  }
  const sources=typeof project==='string' ? [{name:'',text:project}] : project.units
  const coordinates=new Map(sources.map(unit=>[unit.name,traceCoordinates(unit)]))
  const probes=[],stack=[],sites=[],steps=[]
  const result={profile:filter?'filter':'scalar',limit,sites,steps}
  const stopped=Error('Trace step limit reached')

  function observe(fn,node,event,width) {
    return probes.push({fn,node,event,width})-1
  }
  function describe({fn,node,event}) {
    const {file,offset,word}=locations.get(event==='param'?fn:node)
    const site={file:file||name,...coordinates.get(file)(offset),fn:fn.id,op:node.op}
    switch (event) {
      case 'enter': site.op='call';break
      case 'param': site.op='param';site.name=node.id;site.type=node.type;break
      default:
        if (node.op==='set') {
          const v=node.variable
          site.op=word==='let'?'let':word==='for'?(v.id?'from':'until'):'set'
          if (v.id) site.name=v.id
          site.type=v.type
        } else if (node.op==='if' || node.op==='while') {
          site.type='bool'
          if (node.iterator) {site.op='for';site.name=node.iterator.id}
        } else if (node.op==='return') site.type=fn.type
        else if (node.op==='discard') site.type=node.value.type
    }
    return site
  }
  function record(probe,extra={}) {
    probe.site??=sites.push(describe(probe))-1
    const row={site:probe.site,depth:stack.length-1,...extra}
    steps.push(row)
    return row
  }

  // This is the only observer imported by the instrumented module. 'at'
  // precedes evaluation, so a trap in the caller after a nested return
  // still points at the caller's statement. Never re-evaluate an operand.
  function step(bits,id) {
    if (steps.length>=limit) throw stopped
    const probe=probes[id],{node,event}=probe
    const current=stack.at(-1)
    switch (event) {
      case 'enter':
        stack.push({})
        record(probe)
        break
      case 'at':
        current.at=probe
        current.iterator=undefined
        current.bounds=undefined
        break
      case 'iterator':
        current.iterator=traceValue(bits,node.iterator.type)
        break
      case 'offset':
        if ((bits>>>0)>DOCUMENT_SIZE-probe.width)
          current.bounds={offset:bits>>>0,width:probe.width,capacity:DOCUMENT_SIZE}
        break
      case 'subscript':
        if ((bits>>>0)>=node.count) current.bounds={index:bits>>>0,length:node.count}
        break
      case 'done':
        record(probe)
        break
      case 'param': case 'value': {
        const row=record(probe)
        row.value=traceValue(bits,sites[row.site].type)
        if (current.iterator!==undefined && node.iterator) row.index=current.iterator
        if (node.op==='return') stack.pop()
        break
      }
    }
    return bits
  }

  const bytes=emitWasm(functions,{bufferSize:filter?DOCUMENT_SIZE:0,observe})
  const module=new WebAssembly.Module(bytes)
  const imports={nexus:detachedChannel,debug:{step}}
  try {
    if (filter) {
      const arg=args.length ? parseScalar(args[0],'u32') : 0
      const data=filterInstance(module,imports)(input,arg)
      result.bytes=data.length
    } else {
      const api=new WebAssembly.Instance(module,imports).exports
      result.value=callScalar(entry,api,args)
    }
    result.status='ok'
  } catch (error) {
    if (error===stopped || (error instanceof WebAssembly.RuntimeError && steps.length>=limit)) {
      result.status='limit'
      result.message=error.message
    } else if (error instanceof WebAssembly.RuntimeError && stack.at(-1)?.at) {
      const {at,bounds}=stack.at(-1)
      record(at,{trap:true,...bounds})
      result.status='trap'
      if (bounds?.length) result.message='Array index '+bounds.index+' outside length '+bounds.length
      else if (bounds?.capacity)
        result.message='Buffer offset '+bounds.offset+', width '+bounds.width+', capacity '+bounds.capacity
      else result.message='WebAssembly trap in '+at.fn.id
    } else if (filter && steps.length && error instanceof RangeError) {
      result.status='error'
      result.message=error.message
    } else throw error
  }
  return result
}

export function formatTrace(report) {
  const lines=report.steps.map(row=>{
    const site=report.sites[row.site]
    const path=site.file.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'?')
    const position=path+':'+site.line+':'+site.column
    const name=site.name ? ' '+site.name : ''
    const type=site.type ? ':'+site.type : ''
    const iterator=row.index===undefined ? '' : '['+row.index+']'
    const value=row.value===undefined ? '' : ' = '+row.value
    const prefix=position+'  '+'  '.repeat(Math.min(20,row.depth))+site.fn+'  '
    return prefix+(row.trap?'trap at ':'')+site.op+name+iterator+type+value
  })
  lines.push(report.message ?? (report.profile==='filter' ? 'Output '+report.bytes+' bytes' : 'Result '+report.value))
  return lines.join('\n')
}
