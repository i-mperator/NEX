import {parse} from './frontend.mjs'
import {emitWasm} from './emit.mjs'
import {N,W} from '../profiles/raster.mjs'

// The interactive raster profile has no memory effects or unbounded loops.
// Count helper bodies at *each* call site, including both branches of an if.
export function rasterTree(source) {
  if (source.length>6000) throw RangeError('Лимит профиля — 6000 символов')
  return validateRaster(parse(source))
}

export function validateRaster(fs) {
  const costs=[]
  const reject=msg=>{throw new SyntaxError(msg)}
  function cost(n) {
    switch(n.op) {
      case 'var': case 'const': return 1
      case 'host': case 'span': case 'offer': reject('В генераторе кадра нет канала связи, звука или окна'); break
      case 'record': case 'field': case 'storeField': reject('Записи недоступны в генераторе кадра'); break
      case 'div_or': case 'rem_or': return 1+sum(n.args)
      case 'call': return 1+costs[n.index]+sum(n.args)
      case 'discard': case 'cast': case 'neg': case '!': case '~': case 'return': case 'set': return 1+cost(n.value)
      case 'match': return cost(n.subject)+n.arms.length+sum(n.arms.map(a=>a.value))+cost(n.fallback)
      case 'choice': return 1+cost(n.test)+cost(n.yes)+cost(n.no)
      case 'if': return 1+cost(n.test)+sum(n.yes)+sum(n.no)
      case 'while': reject('Для генератора кадра нужны конечные выражения без while'); break
      case 'read16': case 'write16': case 'read32': case 'write32':
      case 'fill': case 'copy': case 'put': case 'write': case 'read': reject('В генераторе кадра нет доступа к памяти'); break
      default: return 1+cost(n.a)+cost(n.b)
    }
  }
  const sum=nodes=>nodes.reduce((total,n)=>total+cost(n),0)
  for(const f of fs) {
    if (f.vars.some(v=>v.type==='buf') || f.type==='buf') reject('Тип buf недоступен в генераторе кадра')
    if ([f,...f.vars].some(v=>!['u32','i32','bool'].includes(v.type)))
      reject('Записи недоступны в генераторе кадра')
    const count=sum(f.body)
    if (count>512) reject('Слишком много операций для одной точки (лимит 512)')
    costs.push(count)
  }
  const main=fs.find(f=>f.id==='pixel')
  if (!main || main.type!=='u32' || main.params.length!==2 || main.params.some(v=>v.type!=='u32'))
    reject('Нужна функция fn pixel(x: u32, y: u32) -> u32')
  return fs
}
export function renderNex(fs) {
  const {pixel}=new WebAssembly.Instance(new WebAssembly.Module(emitWasm(fs))).exports
  const pixels=new Uint8Array(N)
  for(let i=0;i<N;i++) pixels[i]=pixel(i%W,Math.floor(i/W))
  return pixels
}
