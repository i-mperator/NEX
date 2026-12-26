import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {execFileSync, spawnSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC, emitWasm} from '../core/emit.mjs'
import {rasterTree} from '../core/raster.mjs'
import {filterProgram} from '../core/filter.mjs'

const wasm = (tree, bufferSize=0) => new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(tree,{bufferSize}))).exports

function native(tree, name, harness) {
  const base='build/arrays-'+name
  writeFileSync(base+'.c',emitC(tree)+'\n'+harness+'\n')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
                       '-fno-sanitize-recover=all',base+'.c','-o',base],{timeout:10000})
  execFileSync(base,[],{timeout:3000})
  return base
}

const layout=`
  const N:u32=match(3){3=>17, _=>0};
  struct Group {
    prefix:u8, unsigned8:[u8;N], signed8:[i8;N], unsigned16:[u16;N],
    signed16:[i16;N], unsigned32:[u32;N], signed32:[i32;N], flags:[bool;N],
    last:[u16;1]
  }
  struct Mirror { raw:[u8;sizeof(Group)], flags:[u8;countof(Group,flags)] }
`

test('packed array loads and stores agree with an independent little-endian layout',()=>{
  const tree=parse(layout+`
    fn size()->u32 {return sizeof(Group);}
    fn count()->u32 {return sizeof(Mirror);}
    fn offset()->u32 {return offsetof(Group,flags);}
    fn writeAll(p:buf)->u32 {
      let a:Group=Group(p,2);
      let alias:Group=Group(p,2);
      a.prefix=0xf5;
      for i in 0..countof(Group,unsigned8) {
        let v:u32=i*0x1020304+0xfedcba98;
        a.unsigned8[i]=v;
        a.signed8[i]=i32(v);
        a.unsigned16[i]=v;
        a.signed16[i]=i32(v);
        a.unsigned32[i]=v;
        a.signed32[i]=i32(v);
        a.flags[i]=alias.signed8[i]<0 && alias.signed16[i]<0;
      }
      a.last[0]=alias.unsigned8[16]+alias.unsigned16[0];
      return alias.last[0];
    }
    fn sample(a:Group,i:u32)->u32 {
      return (a.flags[i] ? 1 : 0) + u32(a.signed8[i]) + u32(a.signed16[i]) +
             u32(a.signed32[i]) + a.unsigned8[i] + a.unsigned16[i] + a.unsigned32[i];
    }`)
  const n=17,size=1+15*n+2, flags=1+14*n
  const data=new Uint8Array(size+4).fill(0x55)
  const view=new DataView(data.buffer,2,size), sums=[]
  view.setUint8(0,0xf5)
  for (let i=0;i<n;i++) {
    const v=(i*0x1020304+0xfedcba98)>>>0
    const a=1+i,b=1+2*n+2*i,c=1+6*n+4*i
    view.setUint8(a,v)
    view.setInt8(a+n,v)
    view.setUint16(b,v,true)
    view.setInt16(b+2*n,v,true)
    view.setUint32(c,v,true)
    view.setInt32(c+4*n,v,true)
    const s=view.getInt8(a+n),t=view.getInt16(b+2*n,true),u=view.getInt32(c+4*n,true)
    const on=Number(s<0 && t<0)
    view.setUint8(flags+i,on)
    sums.push((on+s+t+u+(v&255)+(v&65535)+v)>>>0)
  }
  view.setUint16(size-2,view.getUint8(n)+view.getUint16(1+2*n,true),true)
  const last=view.getUint16(size-2,true)
  for (const limit of [0,size+2,4096,8192,20480]) {
    const w=wasm(tree,limit)
    assert.deepEqual([w.size(),w.count(),w.offset()],[size,size+n,flags])
    const out=new Uint8Array(w.$memory.buffer,32,data.length)
    out.fill(0x55)
    assert.equal(w.writeAll(32),last)
    assert.deepEqual(out,data)
    for (let i=0;i<n;i++) assert.equal(w.sample(34,i)>>>0,sums[i])
    out[2+flags]=0xfe
    assert.equal(w.sample(34,0)>>>0,(sums[0]+1-data[2+flags])>>>0)
  }
  native(tree,'layout',`
    #include <string.h>
    int main(void) {
      uint8_t expected[]={${data}}, p[sizeof expected];
      uint32_t sums[]={${sums}};
      memset(p,0x55,sizeof p);
      if (nex_size()!=${size} || nex_count()!=${size+n} || nex_offset()!=${flags}) return 1;
      if (nex_writeAll(p)!=${last} || memcmp(p,expected,sizeof p)) return 2;
      for(unsigned i=0;i<${n};i++) if(nex_sample(p+2,i)!=sums[i]) return 3;
      return 0;
    }`)
})

test('check each subscript exactly once before the value, including nested calls and lazy branches',()=>{
  const tree=parse(`
    struct Row { order:[u8;2], item:[u32;2], sentinel:u32 }
    fn mark(p:buf,digit:u32,k:u32)->u32 {
      write32(p,0,read32(p,0)*10+digit);
      return k;
    }
    fn access(p:buf,i:u32)->u32 {
      let r:Row=Row(p,4);
      r.item[mark(p,1,i)]=mark(p,2,0x76543210);
      return Row(p,mark(p,3,4)).item[mark(p,4,i)];
    }
    fn get(r:Row,i:u32)->u32 {return r.item[r.order[i]];}
    fn nested(p:buf,i:u32)->u32 {
      let r:Row=Row(p,4);
      r.order[0]=1;
      r.order[1]=0;
      r.item[r.order[rem_or(i,2,0)]]=r.item[match(i){0=>0,_=>1}]+7;
      return get(r,i);
    }
    fn lazy(r:Row,i:u32)->u32 {
      return i<countof(Row,item) && r.item[i]!=0 ? r.item[i] : 42;
    }
    fn direct(r:Row,i:u32)->u32 {return r.item[i];}`)
  for (const limit of [0,18,4096]) {
    const w=wasm(tree,limit), d=new DataView(w.$memory.buffer)
    assert.equal(w.access(0,1),0x76543210)
    assert.equal(d.getUint32(0,true),1234)
    assert.equal(w.nested(0,1),0x76543217)
    assert.equal(w.nested(0,0),0x7654321e)
    for (const i of [2,3,0x40000000,0xffffffff]) {
      d.setUint32(0,0,true)
      const before=new Uint8Array(d.buffer,4,14).slice()
      assert.throws(()=>w.access(0,i),WebAssembly.RuntimeError)
      assert.equal(d.getUint32(0,true),1)
      assert.deepEqual(new Uint8Array(d.buffer,4,14),before)
      assert.throws(()=>w.get(4,i),WebAssembly.RuntimeError)
      assert.equal(w.lazy(4,i),42)
    }
    d.setUint8(4,2)
    assert.throws(()=>w.get(4,0),WebAssembly.RuntimeError)
    assert.throws(()=>w.direct(0xfffffffc,1),WebAssembly.RuntimeError)
    assert.throws(()=>w.direct(d.byteLength-9,1),WebAssembly.RuntimeError)
  }
  const exe=native(tree,'order',`
    int main(int argc, char **argv) {
      uint8_t p[18]={0};
      if (argc>1) {
        if (argv[1][0]=='w') nex_access(p,2);
        else nex_direct(p+4,2);
        return 1;
      }
      if(nex_access(p,1)!=0x76543210u || p[0]!=210 || p[1]!=4) return 2;
      if(nex_nested(p,1)!=0x76543217u || nex_nested(p,0)!=0x7654321eu) return 3;
      return nex_lazy(p+4,UINT32_MAX)!=42;
    }`)
  // Index two is inside the backing allocation but aliases the sentinel.
  for (const mode of ['read','write']) {
    const fail=spawnSync(exe,[mode],{timeout:3000})
    assert.equal(fail.signal,'SIGABRT',fail.stderr?.toString())
  }
})

test('array declarations have fixed sizes, typed indices and precise diagnostics',()=>{
  const pre='struct A { cells:[u16;1], flag:bool } '
  const bad=s=>pre+'fn f(a:A)->u32{'+s+'return 0;}'
  for(const [code,reason] of [
    ['struct X{v:[u8;0]}',/length must be positive/],
    ['struct X{v:[u8;0xffffffff+1]}',/length must be positive/],
    ['struct X{v:[u32;0xffffffff]}',/exceeds 20480/],
    ['struct X{v:[u8;20480],extra:bool}',/exceeds 20480/],
    ['struct X{v:[i32;i32(2)]}',/expected u32/],
    ['struct X{v:[u8;unknown]}',/unknown constant/],
    ['struct X{v:[u8;read(p,0)]}',/unavailable in constants/],
    ['struct X{v:[buf;4]}',/expected integer or bool/],
    ['struct X{v:[[u8;2];3]}',/expected integer or bool/],
    [bad('a.cells=0;'),/needs an index/],
    [bad('a.cells[true]=1;'),/expected u32/],
    [bad('a.cells[i32(0)]=1;'),/expected u32/],
    [bad('a.cells[0]=true;'),/expected u32/],
    [bad('a.cells[1]=1;'),/index out of bounds/],
    [bad('a.cells[0]=a.cells[0xffffffff];'),/index out of bounds/],
    [bad('a.flag[0]=true;'),/expected array field/],
    [bad('a.flag=a.flag[0];'),/expected array field/],
    [bad('a.cells[0]=countof(A,flag);'),/expected array field/],
    [pre+'const End:u32=countof(A,cells);\nfn f(a:A)->u32{return a.cells[End];}',/2:31: array index out of bounds/]
  ]) assert.throws(()=>parse(code),reason,code)
  assert.equal(wasm(parse('struct Full{x:[u32;5120]} fn size()->u32{return sizeof(Full);}')).size(),20480)
  assert.equal(wasm(parse('fn countof(i:u32)->u32{return i;}fn f()->u32{return countof(7);}')).f(),7)
  assert.equal(wasm(parse('struct countof{x:u8} fn f(p:buf)->u32{return countof(p,0).x;}')).f(0),0)
  assert.equal(wasm(rasterTree(pre+'fn pixel(x:u32,y:u32)->u32{return countof(A,cells);}')).pixel(2,3),1)
  assert.throws(()=>rasterTree(pre+'fn f(a:A)->u32{return a.cells[0];} fn pixel(x:u32,y:u32)->u32{return 0;}'),/Записи/)
})

test('the SDK histogram counts empty, repeated and full-range binary inputs',()=>{
  const histogram=filterProgram(readFileSync('examples/histogram.nex','utf8'))
  for (const input of [new Uint8Array(),Uint8Array.of(0,1,1,127,255,255,255),
                       new Uint8Array(8192).fill(255),Uint8Array.from({length:8192},(_,i)=>i&255)]) {
    const bins=histogram(input),view=new DataView(bins.buffer,bins.byteOffset,bins.length)
    assert.equal(bins.length,512)
    const expected=Array(256).fill(0)
    for(const byte of input) expected[byte]++
    for(let i=0;i<256;i++) assert.equal(view.getUint16(i*2,true),expected[i])
  }
})
