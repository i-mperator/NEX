// Recursive descent into a typed tree shared by both emitters.
const priorities = [
  ['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='],
  ['<<', '>>'], ['+', '-'], ['*', '/', '%']
]
const reserved = new Set('fn if else let while for in return true false u32 buf bool read write'.split(' '))
const smallTypes=['u8','i8','u16','i16']
const recordLimit=20480 // largest view shared with the guest draw profile
export const hostFunctions=Object.freeze(['send','recv_or','peer','chime','phrase','inks','offer','wait_input'])

// All integer values are stored as 32-bit patterns. Only operations
// sensitive to the sign of a value need a different interpretation.
function calculate(op, a, b, signed) {
  if (signed) { a |= 0; b |= 0 }
  switch(op) {
    case '+': return a+b
    case '-': return a-b
    case '*': return Math.imul(a,b)
    case '/': return Math.trunc(a/b)
    case '%': return a%b
    case '<<': return a<<b
    case '>>': return signed ? a>>b : a>>>b
    case '&': return a&b
    case '|': return a|b
    case '^': return a^b
    case '&&': return a && b
    case '||': return a || b
    case '==': return a===b
    case '!=': return a!==b
    case '<': return a<b
    case '>': return a>b
    case '<=': return a<=b
    case '>=': return a>=b
    default: throw Error(op)
  }
}

function tokenize(source) {
  return [...source.matchAll(/\/\/[^\n]*|\s+|"(?:[^"\\\n\r]|\\.)*"|'(?:[^'\\\n\r]|\\.)*'|\d\w*|[A-Za-z_]\w*|==|!=|<=|>=|<<|>>|->|=>|&&|\|\||\.\.|./gu)]
    .filter(([s]) => !/^\s|^\/\//.test(s))
}

export function parse(input,{locations}={}) {
  const units=typeof input==='string'?[{text:input,body:0,name:''}]:input.units
  let source,tokens,file,previous
  let pos = 0, fn, defining = false, loops = 0
  const functions = new Map(), constants = new Map(), records = new Map()
  const calls=units.length>1?[]:null
  let totalFields=0
  const peek = () => tokens[pos]?.[0]
  // Opt-in source mapping. Keep normal trees, including their serialization,
  // independent of project paths and of any debugging metadata.
  function locate(node,at) {
    if (locations) locations.set(node,{file,offset:tokens[at].index,word:tokens[at][0]})
    return node
  }
  function error(message, at = pos) {
    const lines = source.slice(0, tokens[at]?.index ?? source.length).split('\n')
    throw new SyntaxError((file?file+':':'')+`${lines.length}:${[...lines.at(-1)].length+1}: ${message}`)
  }
  function take(t) {
    if (peek() !== t) return false
    ++pos
    return true
  }
  function need(t) {
    if (!take(t)) error(`expected '${t}', got '${peek() ?? 'EOF'}'`)
  }
  function name() {
    const id = peek()
    if (!id || !/^[a-zA-Z_]/.test(id) || reserved.has(id)) error('expected identifier')
    ++pos
    return id
  }
  function type() {
    if (take('u32')) return 'u32'
    if (take('i32')) return 'i32'
    if (take('bool')) return 'bool'
    if (take('buf')) return 'buf'
    if (smallTypes.includes(peek())) error(peek()+' only in fields')
    if (records.has(peek())) return name()
    error('expected type')
  }
  function record() {
    if (functions.size!==previous) error('declare records before functions',pos-1)
    if (records.size===16) error('limit of 16 records')
    const id=name()
    if (['i32',...smallTypes,'sizeof','offsetof'].includes(id) || records.has(id) || constants.has(id) || functions.has(id))
      error('duplicate or reserved record name '+id,pos-1)
    const fields=new Map()
    let size=0
    need('{')
    do {
      if (totalFields++===128) error('limit of 128 fields')
      const key=name()
      if (fields.has(key)) error('duplicate field '+key,pos-1)
      need(':')
      const array=take('[')
      const storage=peek()
      if (!['i32','u32','bool',...smallTypes].includes(storage)) error('expected integer or bool field')
      pos++
      const bytes=storage==='bool'?1:Number(storage.slice(1))/8
      let count=0 // zero identifies a scalar, including when a field is one byte
      if (array) {
        need(';')
        const at=pos
        defining=true
        count=expr('u32').value
        defining=false
        if (!count) error('array length must be positive',at)
        need(']')
      }
      fields.set(key,{type:storage==='bool'?'bool':storage[0]+'32',offset:size,bytes,count})
      size+=bytes*(count || 1)
      if (size>recordLimit) error('record exceeds 20480 bytes',pos-1)
    } while (take(',') && peek()!=='}')
    need('}')
    records.set(id,{size,fields})
  }
  function field(type) {
    const spec=records.get(type)
    if (!spec) error('expected record')
    const id=name()
    if (!spec.fields.has(id)) error('unknown field '+id,pos-1)
    return spec.fields.get(id)
  }
  function element(type) {
    const member=field(type)
    if (!member.count) {
      if (peek()==='[') error('expected array field')
      return member
    }
    if (!take('[')) error('array field needs an index')
    const at=pos,index=expr('u32')
    need(']')
    if (index.op==='const') {
      if (index.value>=member.count) error('array index out of bounds',at)
      return {...member,offset:member.offset+index.value*member.bytes}
    }
    fn.usesIndexed=true
    return {...member,subscript:index}
  }
  function check(actual, expected) {
    if (actual !== expected) error(`expected ${expected}, got ${actual}`, pos-1)
  }
  // Only a bare number (including one in parentheses) is contextual.
  // A named constant or a cast has a fixed type even if its value is small.
  const literals = new WeakSet()
  function literal(value) {
    const n={op:'const',value,type:'u32'}
    literals.add(n)
    return n
  }
  function integer(n) {
    if (n.type!=='u32' && n.type!=='i32') error('expected u32 or i32',pos-1)
  }
  function asType(n, type) {
    if (literals.has(n) && (type==='u32' || (type==='i32' && n.value<=0x7fffffff)))
      return {...n,type}
    check(n.type,type)
    return n
  }
  function pair(a,b,op) {
    if (op==='&&' || op==='||') return [asType(a,'bool'),asType(b,'bool')]
    integer(a)
    if (op==='<<' || op==='>>') return [a,asType(b,'u32')]
    const type=a.type==='i32' || b.type==='i32' ? 'i32' : 'u32'
    return [asType(a,type),asType(b,type)]
  }
  function declare(id, type) {
    if (fn.names.has(id) || constants.has(id) || records.has(id)) error(`duplicate variable ${id}`)
    const v = {id, type, slot: fn.vars.length}
    fn.names.set(id, v)
    fn.vars.push(v)
    return v
  }
  function variable(id) {
    if (!fn.names.has(id)) error(`unknown variable ${id}`, pos-1)
    return fn.names.get(id)
  }
  function args(types) {
    need('(')
    const list = types.map((type,i) => {
      if (i) need(',')
      return expr(type)
    })
    need(')')
    return list
  }
  function quoted(quote) {
    const text=peek()
    if (!text?.startsWith(quote) || text.length<2) error('expected quoted literal')
    // Encode actual text once. Escapes afterwards can introduce individual
    // bytes such as 0xff without passing them through UTF-8 a second time.
    const bytes=new TextEncoder().encode(text.slice(1,-1))
    let length=0
    for (let i=0;i<bytes.length;i++) {
      let v=bytes[i]
      if (v===92) {
        v=bytes[++i]
        const c=String.fromCharCode(v)
        if (c==='n') v=10
        else if (c==='r') v=13
        else if (c==='t') v=9
        else if (c==='0') v=0
        else if (c==='x') {
          const pair=String.fromCharCode(bytes[i+1],bytes[i+2])
          if (!/^[\da-fA-F]{2}$/.test(pair)) error('expected two hex digits')
          v=parseInt(pair,16)
          i+=2
        } else if (c!=='\\' && c!=="'" && c!=='"') error('unknown escape')
      }
      bytes[length++]=v
    }
    pos++
    return bytes.subarray(0,length)
  }
  function atom() {
    const base=primary()
    if (take('.')) return {op:'field',base,...element(base.type)}
    return base
  }
  // A match is an expression. Labels use the constant evaluator, so the
  // backends only need to compare one integer against distinct bit patterns.
  function matchValue() {
    need('(')
    const subject=expr()
    integer(subject)
    need(')')
    need('{')
    const keys=new Set(), arms=[]
    const folded=defining
    let type
    function result() {
      const first=pos
      const value=expr()
      if (value.type!=='bool') integer(value)
      if (!literals.has(value)) type??=value.type
      return {first,value}
    }
    while (!take('_')) {
      if (peek()==='}' || !peek()) error('match needs a final _ arm')
      if (arms.length===16) error('match allows up to 16 labels')
      const at=pos
      defining=true
      const key=expr(subject.type).value
      defining=folded
      if (keys.has(key)) error('duplicate match label',at)
      keys.add(key)
      need('=>')
      arms.push({key,...result()})
      need(',')
    }
    if (!arms.length) error('match needs an integer label',pos-1)
    need('=>')
    const fallback=result()
    take(',')
    need('}')
    type??='u32'
    for (const {value,first} of [...arms,fallback]) {
      if (literals.has(value) && type==='i32' && value.value<=0x7fffffff) value.type=type
      else if (value.type!==type) error('match arms need matching integers or booleans',first)
    }
    if (folded) {
      const selected=arms.find(a=>a.key===subject.value)??fallback
      return {op:'const',type,value:selected.value.value}
    }
    fn.usesMatch=true
    return {op:'match',subject,arms:arms.map(({key,value})=>({key,value})),fallback:fallback.value,type}
  }
  function primary() {
    const prefix = peek()
    if (take('-')) {
      const value=atom()
      if (literals.has(value)) {
        if (value.value>0x80000000) error('negative integer out of range',pos-1)
      } else check(value.type,'i32')
      if (value.op==='const') return {op:'const',value:(-value.value)>>>0,type:'i32'}
      return {op:'neg',value,type:'i32'}
    }
    if (take('!') || take('~')) {
      const value = atom()
      if (prefix==='!') check(value.type,'bool')
      else integer(value)
      if (defining) return {op:'const', value:(prefix==='!'?!value.value:~value.value)>>>0, type:value.type}
      return {op:prefix, value, type:value.type}
    }
    if (take('(')) {
      const value = expr()
      need(')')
      return value
    }
    const token = peek()
    if (token?.startsWith("'")) {
      const bytes=quoted("'")
      if (bytes.length!==1) error('expected one byte',pos-1)
      return literal(bytes[0])
    }
    if (take('true') || take('false')) return {op:'const', value:+(token==='true'), type:'bool'}
    if (/^\d/.test(token)) {
      if (!/^(?:0b[01](?:_?[01])*|0x[\da-fA-F](?:_?[\da-fA-F])*|\d(?:_?\d)*)$/.test(token))
        error('invalid integer literal')
      const value=Number(token.replaceAll('_',''))
      if (value > 0xffffffff) error('integer out of range')
      ++pos
      return literal(value)
    }
    if ((token==='u32' || (token==='i32' && !functions.has(token))) && tokens[pos+1]?.[0]==='(') {
      pos+=2
      const value=expr()
      integer(value)
      need(')')
      if (value.op==='const') return {op:'const',value:value.value,type:token}
      return {op:'cast',value,type:token}
    }
    if (['sizeof','offsetof','countof'].includes(token) && tokens[pos+1]?.[0]==='(' &&
        !functions.has(token) && !records.has(token)) {
      pos+=2
      const key=name()
      if (!records.has(key)) error('unknown record '+key,pos-1)
      let value=records.get(key).size
      if (token!=='sizeof') {
        need(',')
        const member=field(key)
        if (token==='countof' && !member.count) error('expected array field',pos-1)
        value=token==='countof' ? member.count : member.offset
      }
      need(')')
      return {op:'const',type:'u32',value}
    }
    if (token==='match' && tokens[pos+1]?.[0]==='(' && !functions.has(token) && !records.has(token)) {
      pos++
      return matchValue()
    }
    if (defining && (peek()==='read' || tokens[pos+1]?.[0]==='('))
      error('function calls and memory are unavailable in constants')
    if (take('read')) return {op:'read', args:args(['buf','u32']), type:'u32'}
    const id = name()
    if (records.has(id) && peek()==='(') {
      fn.usesRecords=true
      return {op:'record',type:id,bytes:records.get(id).size,args:args(['buf','u32'])}
    }
    if (peek()==='(' && !functions.has(id) && hostFunctions.includes(id)) {
      fn.imports ??= []
      if (!fn.imports.includes(id)) fn.imports.push(id)
      if (id==='phrase' || id==='inks') {
        fn.usesSpan=true
        return {op:'span',id,args:args(['buf','u32']),bytes:id==='phrase'?16:64,type:'bool'}
      }
      if (id==='offer') {
        fn.usesOffer=true
        return {op:'offer',id,args:args(['buf','u32','u32']),type:'bool'}
      }
      return {op:'host',id,args:args(id==='peer' || id==='wait_input'?[]:['u32']),
        type:id==='peer' || id==='recv_or'?'u32':'bool'}
    }
    if ((id==='read32' || id==='read16') && peek()==='(' && !functions.has(id))
      return {op:id,args:args(['buf','u32']),type:'u32'}
    if ((id==='div_or' || id==='rem_or') && peek()==='(' && !functions.has(id)) {
      const operands=args([null,null,null])
      const type=operands.some(x=>x.type==='i32') ? 'i32' : 'u32'
      fn.usesDivision=true
      return {op:id,args:operands.map(x=>asType(x,type)),type}
    }
    if (id==='put' && peek()==='(' && !functions.has(id)) {
      need('(')
      const buffer=expr('buf')
      need(',')
      const index=expr('u32')
      need(',')
      const bytes=quoted('"')
      need(')')
      fn.usesPut=true
      return {op:'put',buffer,index,bytes,type:'u32'}
    }
    if (peek() !== '(' && constants.has(id)) return constants.get(id)
    if (defining) error(`unknown constant ${id}`,pos-1)
    if (peek() !== '(') return {op:'var', ...variable(id)}
    const callee = functions.get(id)
    if (!callee) error(`unknown function ${id}`,pos-1)
    const node={op:'call', id, index:callee.index, args:args(callee.params.map(v=>v.type)), type:callee.type}
    if (calls) calls[fn.index].push(node)
    return node
  }
  function binary(level) {
    if (level === priorities.length) return atom()
    let a = binary(level+1)
    while (priorities[level].includes(peek())) {
      const op = tokens[pos++][0]
      const logical = op === '&&' || op === '||'
      const [left,b] = pair(a,binary(level+1),op)
      a=left
      if ((op === '%' || op === '/') && (b.op !== 'const' || !b.value))
        error((op === '%' ? 'modulus' : 'divisor')+' must be a nonzero literal')
      const comparison = ['==','!=','<','>','<=','>='].includes(op)
      const type = logical || comparison ? 'bool' : a.type
      a = defining ? {op:'const',value:calculate(op,a.value,b.value,a.type==='i32')>>>0,type} : {op,a,b,type}
    }
    return a
  }
  function expr(expected) {
    let node = binary(0)
    if (take('?')) {
      const test=asType(node,'bool')
      let yes=expr()
      need(':')
      let no=expr()
      if (yes.type==='bool') check(no.type,'bool')
      else [yes,no]=pair(yes,no,'?:')
      const type=yes.type
      // A folded choice has a fixed type, even if the selected arm was a bare number.
      node=defining ? {op:'const',value:test.value ? yes.value : no.value,type}
                    : {op:'choice',test,yes,no,type}
    }
    return expected ? asType(node,expected) : node
  }
  function conditional() {
    const at=pos-1
    const test=expr('bool'), yes=block()
    const no = !take('else') ? [] : take('if') ? [conditional()] : block()
    return locate({op:'if',test,yes,no},at)
  }
  function block(loop=false) {
    if (loop) loops++
    const outer = fn.names
    fn.names = new Map(outer)
    const body = []
    need('{')
    while (!take('}')) {
      const at=pos
      if (['return','break','continue'].includes(body.at(-1)?.op)) error('unreachable statement')
      if ((peek()==='break' || peek()==='continue') && tokens[pos+1]?.[0]===';') {
        if (!loops) error('expected enclosing loop')
        body.push(locate({op:peek()},at))
        pos+=2
        continue
      }
      if (take('if')) {
        body.push(conditional())
        continue
      }
      if (take('for')) {
        // Evaluate both endpoints once, before introducing the read-only iterator.
        const id = name()
        need('in')
        const first=expr()
        need('..')
        const [from,until]=pair(first,expr(),'..')
        const iterator = declare(id,from.type)
        iterator.readonly = true
        const bound = {type:from.type,slot:fn.vars.length}
        fn.vars.push(bound)
        const ref = variable => ({op:'var',...variable})
        const set = (variable,value) => ({op:'set',variable,value})
        const loop = block(true)
        fn.names.delete(id)
        body.push(locate(set(iterator,from),at),locate(set(bound,until),at),
          locate({op:'while',test:{op:'<',a:ref(iterator),b:ref(bound),type:'bool'},body:loop,iterator},at))
        continue
      }
      if (take('while')) {
        body.push(locate({op:'while', test:expr('bool'), body:block(true)},at))
        continue
      }
      if (take('return')) {
        body.push({op:'return', value:expr(fn.type)})
      } else if ((peek()==='fill' || peek()==='copy') && tokens[pos+1]?.[0]==='(') {
        const op=tokens[pos++][0]
        fn.usesRanges=true
        body.push({op,args:args(op==='fill'?['buf','u32','u32','u32']:['buf','u32','buf','u32','u32'])})
      } else if (peek()==='write' || (['write32','write16'].includes(peek()) && tokens[pos+1]?.[0]==='(')) {
        const op=tokens[pos++][0]
        body.push({op,args:args(['buf','u32','u32'])})
      } else if (take('let')) {
        const id = name()
        need(':')
        const t = type()
        need('=')
        const value = expr(t)
        body.push({op:'set', variable:declare(id,t), value})
      } else if (tokens[pos+1]?.[0]==='(') {
        const at=pos,value=primary()
        if (!['call','put','host','span','offer'].includes(value.op)) error('expected a function call',at)
        body.push({op:'discard',value})
      } else {
        const id=name()
        if (constants.has(id)) error('constant is read-only',pos-1)
        const v = variable(id)
        if (v.readonly) error('loop index is read-only',pos-1)
        if (take('.')) {
          const member=element(v.type)
          need('=')
          body.push({op:'storeField',base:{op:'var',...v},...member,value:expr(member.type)})
        } else {
          need('=')
          body.push({op:'set', variable:v, value:expr(v.type)})
        }
      }
      need(';')
      locate(body.at(-1),at)
    }
    fn.names = outer
    if (loop) loops--
    return body
  }
  function declaration() {
    if (peek()==='use') error('imports must precede declarations in a project')
    if (take('struct')) {record();return}
    if (take('const')) {
      if (functions.size!==previous) error('declare constants before functions',pos-1)
      const id=name()
      if (constants.has(id) || records.has(id) || functions.has(id)) error(`duplicate constant ${id}`,pos-1)
      need(':')
      const t=type()
      if (t==='buf') error('constants cannot have type buf',pos-1)
      if (records.has(t)) error('constants cannot hold records',pos-1)
      need('=')
      defining=true
      const value=expr(t)
      defining=false
      need(';')
      constants.set(id,value)
      return
    }
    need('fn')
    const id = name()
    if (functions.has(id) || constants.has(id) || records.has(id)) error(`duplicate function ${id}`,pos-1)
    fn = locate({id, index:functions.size, vars:[], names:new Map()},pos-2)
    if (calls) calls.push([])
    need('(')
    if (!take(')')) {
      do {
        const key = name()
        need(':')
        declare(key,type())
      } while (take(','))
      need(')')
    }
    fn.params = fn.vars.slice()
    need('->')
    fn.type = type()
    fn.body = block()
    if (fn.body.at(-1)?.op !== 'return') error('function needs final return',pos-1)
    delete fn.names
    functions.set(id, fn)
  }
  for (const unit of units) {
    file=unit.name
    source=unit.text
    tokens=tokenize(source)
    pos=0
    while (pos<tokens.length && tokens[pos].index<unit.body) pos++
    previous=functions.size
    while (pos<tokens.length) declaration()
  }
  if (functions.size===previous) error('expected fn')
  const all=[...functions.values()]
  if (!previous) return all
  // Every root function is public in host objects. Imported functions
  // survive only when called or needed as paint's implicit update hook.
  const keep=new Set(all.slice(previous).map(f=>f.id))
  if (all.at(-1).id==='paint') keep.add('update')
  for (let i=all.length-1;i>=0;i--)
    if (keep.has(all[i].id)) for (const call of calls[i]) keep.add(call.id)
  const linked=[]
  for (const f of all) if (keep.has(f.id)) {
    // All callees precede f and have already received their new indices.
    for (const call of calls[f.index]) call.index=functions.get(call.id).index
    f.index=linked.length
    linked.push(f)
  }
  return linked
}
