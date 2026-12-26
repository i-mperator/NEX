import {hostFunctions} from './frontend.mjs'

function importsOf(functions) {
  const used=new Set(functions.flatMap(f=>f.imports ?? []))
  return hostFunctions.filter(id=>used.has(id))
}

// Expressions can call functions with effects. Sequence every operand left to
// right, even when the target language leaves evaluation order unspecified.
export function emitC(functions) {
  const cType = t => t==='u32'?'uint32_t':t==='i32'?'int32_t':t==='bool'?'_Bool':'uint8_t *'
  const lines = ['#include <stdint.h>']
  if (functions.some(f=>f.usesRanges)) lines.push('#include <string.h>')
  if (functions.some(f=>f.usesIndexed)) lines.push('#include <stdlib.h>')
  const imports=importsOf(functions)
  if (imports.some(id=>['send','recv_or','peer'].includes(id))) lines.push(
    '#ifdef NEX_CHANNEL',
    'extern _Bool nx_send(uint32_t);',
    'extern uint32_t nx_recv_or(uint32_t);',
    'extern uint32_t nx_peer(void);',
    '#else',
    'static inline _Bool nx_send(uint32_t v) {(void)v; return 0;}',
    'static inline uint32_t nx_recv_or(uint32_t fallback) {return fallback;}',
    'static inline uint32_t nx_peer(void) {return 0;}',
    '#endif')
  if (imports.some(id=>id==='chime' || id==='phrase')) lines.push(
    '#ifdef NEX_AUDIO',
    'extern _Bool nx_chime(uint32_t);',
    'extern _Bool nx_phrase(const uint8_t *);',
    '#else',
    'static inline _Bool nx_chime(uint32_t mask) {(void)mask; return 0;}',
    'static inline _Bool nx_phrase(const uint8_t *p) {(void)p; return 0;}',
    '#endif')
  if (imports.includes('inks')) lines.push(
    '#ifdef NEX_INKS',
    'extern _Bool nx_inks(const uint8_t *);',
    '#else',
    'static inline _Bool nx_inks(const uint8_t *p) {(void)p;return 0;}',
    '#endif')
  if (imports.includes('offer')) lines.push(
    '#ifdef NEX_OFFER',
    'extern _Bool nx_offer(const uint8_t *,uint32_t);',
    '#else',
    'static inline _Bool nx_offer(const uint8_t *p,uint32_t n) {(void)p;(void)n;return 0;}',
    '#endif')
  if (imports.includes('wait_input')) lines.push(
    '#ifdef NEX_WAIT_INPUT',
    'extern _Bool nx_wait_input(void);',
    '#else',
    'static inline _Bool nx_wait_input(void) {return 0;}',
    '#endif')
  const decl = v => cType(v.type)+' v'+v.slot
  const line = s => lines.push(s)
  // Packed words may be unaligned and alias ordinary buffer accesses.
  const word = (p,i,bytes) => Array.from({length:bytes},(_,k)=>
    '(uint32_t)'+p+'['+i+'+'+k+'u] << '+k*8).join(' | ')
  function store(p,i,x,bytes) {
    if (bytes===1) line(p+'['+i+'] = (uint8_t)'+x+';')
    else for(let j=0;j<bytes;j++) line(p+'['+i+'+'+j+'u] = (uint8_t)((uint32_t)'+x+' >> '+8*j+');')
  }
  let serial = 0, signed=false,shift=false
  // C signed overflow and negative right shifts are not portable. Generate
  // arithmetic on unsigned bits, then recover the representable i32 value.
  function i32(bits) {
    signed=true
    return 'nx_i32('+bits+')'
  }
  function asr(value,bits) {
    signed=shift=true
    return 'nx_asr('+value+', '+bits+')'
  }
  function fieldOffset(n) {
    if (!n.subscript) return n.offset
    const index=expression(n.subscript)
    line('if ('+index+' >= '+n.count+'u) abort();')
    return n.offset+'u + '+index+' * '+n.bytes+'u'
  }
  function expression(n) {
    if (n.op === 'const') return n.type==='i32' ? i32(n.value+'u') : n.value+'u'
    const temp = 't'+serial++
    let code
    if (n.op === 'put') {
      const p=expression(n.buffer),i=expression(n.index)
      if (n.bytes.length) {
        line('static const uint8_t '+temp+'_s[] = {'+n.bytes.join(',')+'};')
        line('for (uint32_t j=0;j<'+n.bytes.length+'u;j++) '+p+'['+i+'+j] = '+temp+'_s[j];')
      } else line('(void)'+p+';')
      line('uint32_t '+temp+' = '+i+' + '+n.bytes.length+'u;')
      return temp
    }
    if (n.op==='match') {
      line(cType(n.type)+' '+temp+';')
      line('switch ((uint32_t)'+expression(n.subject)+') {')
      for (const {key,value} of n.arms) {
        line('case '+key+'u: {')
        line(temp+' = '+expression(value)+'; break;')
        line('}')
      }
      line('default: {')
      line(temp+' = '+expression(n.fallback)+';')
      line('}}')
      return temp
    }
    if (n.op==='choice') {
      line(cType(n.type)+' '+temp+';')
      line('if ('+expression(n.test)+') {')
      line(temp+' = '+expression(n.yes)+';')
      line('} else {')
      line(temp+' = '+expression(n.no)+';')
      line('}')
      return temp
    }
    if (n.op === '&&' || n.op === '||') {
      line('_Bool '+temp+' = '+expression(n.a)+';')
      line('if ('+(n.op==='||' ? '!' : '')+temp+') {')
      line(temp+' = '+expression(n.b)+';')
      line('}')
      return temp
    }
    if (n.op==='cast') {
      const arg=expression(n.value)
      code=n.type==='u32' ? '(uint32_t)'+arg : i32('(uint32_t)'+arg)
    } else if (n.op==='neg') code=i32('0u - (uint32_t)'+expression(n.value))
    else if (n.op==='~' && n.type==='i32') code=i32('~(uint32_t)'+expression(n.value))
    else if (n.op === '!' || n.op === '~') code = n.op+expression(n.value)
    else if (n.op === 'var') code = 'v'+n.slot
    else if (n.op === 'host') code = 'nx_'+n.id+'('+n.args.map(expression).join(', ')+')'
    else if (n.op === 'span') code='nx_'+n.id+'('+n.args.map(expression).join(' + ')+')'
    else if (n.op==='offer') {
      const [p,i,nbytes]=n.args.map(expression)
      code='('+nbytes+'-1u < 4096u && nx_offer('+p+' + '+i+', '+nbytes+'))'
    }
    else if (n.op === 'record') code = n.args.map(expression).join(' + ')
    else if (n.op === 'field') {
      const base=expression(n.base),offset=fieldOffset(n)
      code=n.bytes===1 ? base+'['+offset+']' : word(base,offset,n.bytes)
      if (n.type==='i32') {
        // A left shift in u32 followed by an arithmetic shift in i32
        // folds to a sign-extending load on targets with that operation.
        const distance=(32-n.bytes*8)+'u'
        code=n.bytes===4?i32(code):asr(i32('(uint32_t)('+code+') << '+distance),distance)
      }
    }
    else if (n.op === 'call') code = 'nex_'+n.id+'('+n.args.map(expression).join(', ')+')'
    else if (n.op === 'read') code = expression(n.args[0])+'['+expression(n.args[1])+']'
    else if (n.op==='read32' || n.op==='read16') {
      const [p,i]=n.args.map(expression)
      code=word(p,i,n.op==='read16'?2:4)
    } else if (n.op==='div_or' || n.op==='rem_or') {
      const [a,b,fallback]=n.args.map(expression)
      const op=n.op==='div_or'?' / ':' % '
      const value=n.type==='u32' ? a+op+b : i32('(uint32_t)((int64_t)'+a+op+b+')')
      if (n.args[1].op==='const' && !n.args[1].value) {
        // Keep operand effects even when a literal zero selects the fallback.
        line('(void)'+a+';')
        code=fallback
      } else code=b+' ? '+value+' : '+fallback
    } else {
      const a = expression(n.a), b = expression(n.b)
      const right=['<<','>>'].includes(n.op) ? '('+b+' & 31u)' : b
      if (n.type!=='i32') code=a+' '+n.op+' '+right
      else if (n.op==='/' || n.op==='%') {
        // Only division by -1 can overflow a signed 32-bit result.
        code=n.b.op==='const' && (n.b.value|0)!==-1 ? a+' '+n.op+' '+b
          : i32('(uint32_t)((int64_t)'+a+' '+n.op+' '+b+')')
      } else if (n.op==='>>') code=asr(a,right)
      else code=i32('(uint32_t)'+a+' '+n.op+' (uint32_t)'+right)
    }
    line(cType(n.type)+' '+temp+' = '+code+';')
    return temp
  }
  function body(nodes) {
    for (const n of nodes) {
      switch (n.op) {
        case 'if':
          line('if ('+expression(n.test)+') {')
          body(n.yes)
          line('} else {')
          body(n.no)
          line('}')
          break
        case 'while':
          line(n.iterator ? 'for (;; ++v'+n.iterator.slot+') {' : 'for (;;) {')
          line('if (!'+expression(n.test)+') break;')
          body(n.body)
          line('}')
          break
        case 'continue': case 'break': line(n.op+';'); break
        case 'fill': {
          const [p,i,nbytes,v]=n.args.map(expression)
          // A zero length is legal and still evaluates all arguments.
          if (n.args[2].op==='const' && !n.args[2].value)
            line('(void)'+p+'; (void)'+i+'; (void)'+v+';')
          else line('memset('+p+' + '+i+', (uint8_t)'+v+', '+nbytes+');')
          break
        }
        case 'copy': {
          const [p,i,q,j,nbytes]=n.args.map(expression)
          line('memmove('+p+' + '+i+', '+q+' + '+j+', '+nbytes+');')
          break
        }
        case 'storeField': {
          const base=expression(n.base),offset=fieldOffset(n)
          store(base,offset,expression(n.value),n.bytes)
          break
        }
        case 'write': case 'write16': case 'write32': {
          const [p,i,x] = n.args.map(expression)
          store(p,i,x,n.op==='write'?1:n.op==='write16'?2:4)
          break
        }
        case 'set': line('v'+n.variable.slot+' = '+expression(n.value)+';'); break
        case 'discard': line('(void)'+expression(n.value)+';'); break
        case 'return': line('return '+expression(n.value)+';'); break
        default: throw Error(n.op)
      }
    }
  }
  for (const f of functions) {
    line(cType(f.type)+' nex_'+f.id+'('+(f.params.map(decl).join(', ') || 'void')+') {')
    for (const v of f.vars.slice(f.params.length)) line(decl(v)+';')
    body(f.body)
    line('}')
  }
  if (signed) lines.splice(1,0,
    'static inline int32_t nx_i32(uint32_t x) {',
    '    return x <= INT32_MAX ? (int32_t)x : -1 - (int32_t)(UINT32_MAX - x);',
    '}')
  if (shift) lines.splice(4,0,
    'static inline int32_t nx_asr(int32_t x, uint32_t n) {',
    '#ifndef NEX_PORTABLE_SHIFT',
    '    if (((int32_t)-3 >> 1) == -2) return x >> n;',
    '#endif',
    '    uint32_t v = (uint32_t)x;',
    '    return nx_i32(x < 0 ? ~((~v) >> n) : v >> n);',
    '}')
  return lines.join('\n')+'\n'
}

// WebAssembly MVP. All values lower to i32. buf is a byte offset.
function leb(n, signed=false) {
  n = signed ? n|0 : n>>>0
  const out = []
  for (;;) {
    const byte = n & 127
    n = signed ? n>>7 : n>>>7
    if (n === (signed && byte&64 ? -1 : 0)) return [...out,byte]
    out.push(byte|128)
  }
}
const vec = bytes => leb(bytes.length).concat(bytes)
const list = entries => leb(entries.length).concat(entries.flat())
const section = (id,bytes) => [id].concat(vec(bytes))
const exportName = str => vec([...new TextEncoder().encode(str)])
const ops = {'+':106,'-':107,'*':108,'/':110,'%':112,'&':113,'|':114,'^':115,'<<':116,'>>':118,
  '==':70,'!=':71,'<':73,'>':75,'<=':77,'>=':79}

const signedOps = {'/':109,'%':111,'>>':117,'<':72,'>':74,'<=':76,'>=':78}
function wasmBody(f,bufferSize,bindings,observe) {
  const scratch=f.usesRanges?5:f.usesDivision || f.usesOffer?3:f.usesPut || f.usesRecords || f.usesSpan || bufferSize?2:f.usesMatch || f.usesIndexed?1:0
  const count = f.vars.length - f.params.length + scratch
  const out = count ? [1,...leb(count),127] : [0]
  let ifDepth=0, loop
  // The trace import is an identity function on i32. It sees the value
  // already on the stack, including effects of nested calls, exactly once.
  function probe(node,event,keep=false,width=0) {
    if (!observe) return
    const site=observe(f,node,event,width)
    if (!keep) out.push(65,0)
    out.push(65,...leb(site,true),16,...leb(bindings.length-1))
    if (!keep) out.push(26)
  }
  function statement(n) {
    if (n.op!=='while') probe(n,'at')
    emit(n)
    switch (n.op) {
      case 'write': case 'write16': case 'write32':
      case 'fill': case 'copy': case 'storeField': probe(n,'done')
    }
  }
  function fieldAddress(n) {
    emit(n.base)
    if (!n.subscript) return
    const slot=leb(f.vars.length)
    // An exported function may receive a raw record address. Check the
    // extent before adding a scaled index so the addition cannot wrap.
    const max=262144-n.offset-n.bytes*n.count
    out.push(34,...slot,65,...leb(max,true),75,4,64,0,11,32,...slot)
    // The base stays on the operand stack across nested expressions.
    emit(n.subscript)
    probe(n,'subscript',true)
    out.push(34,...slot,65,...leb(n.count,true),79,4,64,0,11,32,...slot)
    if (n.bytes!==1) out.push(65,n.bytes===2?1:2,116)
    out.push(106)
  }
  function emit(n) {
    switch (n.op) {
      case 'const': out.push(65,...leb(n.value,true)); break
      case 'var': out.push(32,...leb(n.slot)); break
      case 'cast': emit(n.value); break
      case 'neg': out.push(65,0); emit(n.value); out.push(107); break
      case '!': emit(n.value); out.push(69); break
      case '~': emit(n.value); out.push(65,127,115); break
      case 'match': {
        // Only a taken arm can overwrite this scratch local. No later
        // comparison runs on that path, even if the arm contains a match.
        const slot=leb(f.vars.length)
        emit(n.subject)
        out.push(33,...slot)
        for (const {key,value} of n.arms) {
          out.push(32,...slot,65,...leb(key,true),70,4,127) // i32.eq, if (result i32)
          emit(value)
          out.push(5)
        }
        emit(n.fallback)
        for (let i=0;i<n.arms.length;i++) out.push(11)
        break
      }
      case 'choice':
        emit(n.test); out.push(4,127) // if (result i32), select would evaluate both arms
        emit(n.yes); out.push(5)
        emit(n.no); out.push(11)
        break
      case '&&': case '||':
        emit(n.a); out.push(4,127) // if (result i32)
        if (n.op === '&&') emit(n.b); else out.push(65,1)
        out.push(5)
        if (n.op === '||') emit(n.b); else out.push(65,0)
        out.push(11)
        break
      case 'host': n.args.forEach(emit); out.push(16,...leb(bindings.indexOf(n.id))); break
      case 'call': n.args.forEach(emit); out.push(16,...leb(bindings.length+n.index)); break
      case 'div_or': case 'rem_or': {
        const slot=f.vars.length
        // All three arguments are ready before any scratch local is used,
        // so nested calls cannot overwrite an outer operand.
        n.args.forEach(emit)
        for(let i=2;i>=0;i--) out.push(33,...leb(slot+i))
        out.push(32,...leb(slot+1),4,127,32,...leb(slot))
        const div=n.op==='div_or'
        if(n.type==='i32') {
          // Widen for INT_MIN / -1, then wrap the result to i32.
          out.push(172,32,...leb(slot+1),172,div?127:129,167)
        } else out.push(32,...leb(slot+1),div?110:112)
        out.push(5,32,...leb(slot+2),11)
        break
      }
      case 'put': {
        const index=leb(f.vars.length),ptr=leb(f.vars.length+1)
        emit(n.buffer)
        emit(n.index)
        if (bufferSize) probe(n,'offset',true,n.bytes.length)
        out.push(34,...index)
        if (bufferSize) {
          if (n.bytes.length>bufferSize) throw RangeError('string exceeds buffer')
          // Check the whole write once, before the first byte changes.
          out.push(65,...leb(bufferSize-n.bytes.length,true),75,4,64,0,11,32,...index)
        }
        out.push(106,33,...ptr)
        n.bytes.forEach((v,i)=>out.push(32,...ptr,65,...leb(v,true),58,0,...leb(i)))
        out.push(32,...index,65,...leb(n.bytes.length,true),106)
        break
      }
      case 'fill': case 'copy': {
        const copy=n.op==='copy',slot=f.vars.length
        const local=i=>leb(slot+i)
        // Store length at +4, beyond temporaries used by any expression
        // evaluating the fill byte. The stack holds the checked address.
        n.args.slice(0,copy?5:3).forEach(emit)
        out.push(33,...local(4))
        for(let i=copy?3:1;i>=0;i--) out.push(33,...local(i))
        if (bufferSize) {
          out.push(32,...local(4),65,...leb(bufferSize,true),75,4,64,0,11)
          for(const i of copy?[1,3]:[1]) {
            // index > capacity - length, after ruling out subtraction wrap
            out.push(32,...local(i),65,...leb(bufferSize,true),32,...local(4),107,75,4,64,0,11)
          }
        }
        out.push(32,...local(0),32,...local(1),106)
        if (copy) out.push(32,...local(2),32,...local(3),106)
        else emit(n.args[3])
        out.push(32,...local(4),252,...(copy?[10,0,0]:[11,0]))
        break
      }
      case 'offer': {
        const [ptr,index,length]=[0,1,2].map(i=>leb(f.vars.length+i))
        n.args.forEach(emit)
        out.push(33,...length,33,...index,33,...ptr)
        // Check the source range before applying the smaller export limit.
        // Subtract only checked unsigned distances to avoid address wrap.
        const cap=bufferSize || 262144
        out.push(32,...length,65,...leb(cap,true),75,4,64,0,11)
        out.push(32,...index,65,...leb(cap,true),32,...length,107,75,4,64,0,11)
        out.push(32,...ptr,65,...leb(262144,true),32,...length,107,32,...index,107,75,4,64,0,11)
        out.push(32,...length,65,1,107,65,...leb(4096,true),73,4,127)
        out.push(32,...ptr,32,...index,106,32,...length,16,...leb(bindings.indexOf(n.id)),5,65,0,11)
        break
      }
      case 'record': case 'span': {
        // Check the whole range once, including address wrap even when a
        // caller passes its own base to an exported Wasm function.
        const index=leb(f.vars.length),ptr=leb(f.vars.length+1)
        const max=262144-n.bytes
        n.args.forEach(emit)
        if (bufferSize) probe(n,'offset',true,n.bytes)
        out.push(33,...index,34,...ptr,65,...leb(max,true),75,4,64,0,11)
        if (bufferSize) {
          const limit=Math.max(0,bufferSize-n.bytes+1)
          out.push(32,...index,65,...leb(limit,true),79,4,64,0,11)
        }
        out.push(32,...index,65,...leb(max,true),32,...ptr,107,75,4,64,0,11)
        out.push(32,...ptr,32,...index,106)
        if (n.op==='span') out.push(16,...leb(bindings.indexOf(n.id)))
        break
      }
      case 'field':
        fieldAddress(n)
        out.push(n.bytes===4?40:(n.type==='i32'?44:45)+(n.bytes===2?2:0),0,...leb(n.offset))
        if (n.type==='bool') out.push(69,69) // normalize any nonzero byte
        break
      case 'storeField':
        fieldAddress(n);emit(n.value)
        out.push(n.bytes===4?54:n.bytes===2?59:58,0,...leb(n.offset))
        break
      case 'read': case 'write': case 'read16': case 'write16': case 'read32': case 'write32': {
        const bytes=n.op.endsWith('32')?4:n.op.endsWith('16')?2:1
        emit(n.args[0]); emit(n.args[1])
        if (bufferSize) {
          probe(n,'offset',true,bytes)
          // Save the index before the unsigned check. An out-of-range write
          // traps before evaluating its value, just like guest NEXC.
          const index=leb(f.vars.length),ptr=leb(f.vars.length+1)
          const limit=Math.max(0,bufferSize-bytes+1),max=262144-bytes
          out.push(33,...index,34,...ptr,65,...leb(max,true),75,4,64,0,11)
          out.push(32,...index,65,...leb(limit,true),79,4,64,0,11)
          out.push(32,...index,65,...leb(max,true),32,...ptr,107,75,4,64,0,11)
          out.push(32,...ptr,32,...index)
        }
        out.push(106)
        if (n.args.length===3) { emit(n.args[2]); out.push(bytes===4?54:bytes===2?59:58,0,0) }
        else out.push(bytes===4?40:bytes===2?47:45,0,0)
        break
      }
      case 'set': emit(n.value); probe(n,'value',true); out.push(33,...leb(n.variable.slot)); break
      case 'discard': emit(n.value); probe(n,'value',true); out.push(26); break
      case 'return': emit(n.value); probe(n,'value',true); out.push(15); break
      case 'if':
        emit(n.test); probe(n,'value',true); out.push(4,64)
        ifDepth++
        n.yes.forEach(statement); out.push(5)
        n.no.forEach(statement); out.push(11)
        ifDepth--
        break
      case 'while': {
        const outer=loop
        loop={depth:ifDepth,exit:n.iterator?2:1}
        out.push(2,64,3,64)
        probe(n,'at')
        if (observe && n.iterator) {
          out.push(32,...leb(n.iterator.slot))
          probe(n,'iterator',true)
          out.push(26)
        }
        emit(n.test); probe(n,'value',true); out.push(69,13,1)
        // A counted loop has an inner block. Branching to its end
        // runs the increment before testing the condition again.
        if (n.iterator) out.push(2,64)
        n.body.forEach(statement)
        if (n.iterator) {
          const i=leb(n.iterator.slot)
          out.push(11,32,...i,65,1,106,33,...i)
        }
        out.push(12,0,11,11)
        loop=outer
        break
      }
      case 'break': case 'continue':
        probe(n,'done')
        out.push(12,...leb(ifDepth-loop.depth+(n.op==='break'?loop.exit:0)))
        break
      default:
        if (!Object.hasOwn(ops,n.op)) throw Error(n.op)
        emit(n.a); emit(n.b)
        // Signed division by -1 traps on INT_MIN in Wasm. Multiplication
        // by the same constant gives the defined wrapping result.
        if (n.a.type==='i32' && n.op==='/' && n.b.value===0xffffffff) out.push(108)
        else out.push(n.a.type==='i32' ? signedOps[n.op] ?? ops[n.op] : ops[n.op])
    }
  }
  if (observe) {
    probe(f,'enter')
    for (const param of f.params) {
      out.push(32,...leb(param.slot))
      probe(param,'param',true)
      out.push(26)
    }
  }
  f.body.forEach(statement)
  return vec(out.concat(11))
}

// Local tools do not grant NEX programs a connection by default.
export const detachedChannel=Object.freeze({send:()=>0,recv_or:fallback=>fallback,peer:()=>0,chime:()=>0,
  phrase:()=>0,inks:()=>0,offer:()=>0,wait_input:()=>0})

export function emitWasm(fs,{bufferSize=0,observe}={}) {
  if (!Number.isInteger(bufferSize) || bufferSize<0 || bufferSize>262144) throw RangeError('bufferSize')
  const types = fs.map(f=>[96,...vec(f.params.map(()=>127)),1,127])
  // Imports precede all defined functions in the function index space,
  // but have their own types appended after the existing type indices.
  const bindings=importsOf(fs)
  const imports=bindings.map(id=>{
    const index=types.length
    types.push([96,...vec(id==='peer' || id==='wait_input'?[]:id==='offer'?[127,127]:[127]),1,127])
    return [...exportName('nexus'),...exportName(id),0,...leb(index)]
  })
  if (observe) {
    const index=types.length
    types.push([96,2,127,127,1,127]) // (value, site) -> value
    imports.push([...exportName('debug'),...exportName('step'),0,...leb(index)])
    bindings.push('$trace')
  }
  const exports = fs.map(f=>[...exportName(f.id),0,...leb(bindings.length+f.index)])
  exports.push([...exportName('$memory'),2,0])
  return Uint8Array.from([0,97,115,109,1,0,0,0].concat(
    section(1,list(types)), imports.length?section(2,list(imports)):[], section(3,list(fs.map(f=>leb(f.index)))),
    section(5,[1,1,4,4]), section(7,list(exports)), section(10,list(fs.map(f=>wasmBody(f,bufferSize,bindings,observe))))))
}
