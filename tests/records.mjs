import test from 'node:test'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {rasterTree} from '../core/raster.mjs'

const run=(tree,bufferSize=0)=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(tree,{bufferSize}))).exports

const packet='struct Packet {code:u8, x:i32, shown:bool, color:u32,}'
test('views alias packed bytes, maintain evaluation order and pass through calls in C11 and Wasm',()=>{
  const tree=parse(packet+`
    const Size:u32=sizeof(Packet);
    const Mark:u32=offsetof(Packet,shown);
    fn first(p:buf)->buf {write(p,0,1);return p;}
    fn second(p:buf)->u32 {write(p,0,10*read(p,0)+2);return 1;}
    fn view(p:buf)->Packet {return Packet(first(p),second(p));}
    fn update(a:Packet,p:buf)->Packet {
      a.code=a.code+2;
      if !a.shown {return a;}
      a.x=-2147483648+7;
      a.color=0xabcdef98;
      a.shown=a.x>=0;
      write(p,0,10*read(p,0)+3);
      return a;
    }
    fn f(p:buf)->u32 {
      let a:Packet=view(p);
      let b:Packet=Packet(p,1+Size);
      b=update(a,p);
      b.shown=!a.shown;
      return read(p,Mark+1)+Packet(p,1).code+Size+offsetof(Packet,color);
    }`)
  const bytes=[123,1,7,0,0,128,1,152,239,205,171,...Array(10).fill(0)]
  for (const n of [0,21,4096,8192,20480]) {
    const w=run(tree,n)
    const p=new Uint8Array(w.$memory.buffer,32,21)
    p[1]=255
    p[6]=240
    assert.equal(w.f(32),18)
    assert.deepEqual([...p],bytes)
  }
  writeFileSync('build/records.c',emitC(tree)+
    'int main(void) {uint8_t a[21]={0};uint8_t b[]={'+bytes.join(',')+'};a[1]=255;a[6]=240;'+
    'if(nex_f(a)!=18)return 1;for(int i=0;i<21;i++)if(a[i]!=b[i])return 2;return 0;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined','-fno-sanitize-recover=all',
                      'build/records.c','-o','build/records'])
  execFileSync('build/records')
})

test('the entire view must fit when bound, including unused lenses and wrapped addresses',()=>{
  const tree=parse(packet+`
    fn late(p:buf,i:u32)->u32 {
      let a:Packet=Packet(p,i);
      write(p,0,1);
      return 0;
    }
    fn fast(p:buf,i:u32)->u32 {return Packet(p,i).code;}`)
  for (const n of [1,9,10,4096,8192,20480,262144]) {
    const w=run(tree,n),memory=new Uint8Array(w.$memory.buffer)
    for (const i of [Math.max(0,n-9),n,n+1,0xffffffff,0xfffffff1]) {
      assert.throws(()=>w.late(0,i),WebAssembly.RuntimeError)
      assert.throws(()=>w.fast(0,i),WebAssembly.RuntimeError)
    }
    assert.equal(memory[0],0)
    if (n>=10) {
      memory[n-10]=222
      assert.equal(w.fast(0,n-10),222)
      assert.equal(w.late(0,n-10),0)
      assert.equal(memory[0],1)
    }
  }
  const w=run(tree)
  for(const [p,i] of [[262135,0],[1,262134],[0xffffffff,1],[128,-127]]) {
    assert.throws(()=>w.fast(p,i),WebAssembly.RuntimeError)
    assert.throws(()=>w.late(p,i),WebAssembly.RuntimeError)
  }
  assert.equal(w.fast(262134,0),0)
  assert.equal(w.fast(0,262134),0)
})

const wide=n=>'struct Wide{'+Array.from({length:n},(_,i)=>'n'+i+':u32').join(',')+'}'
test('large displacements and contextual names remain usable',()=>{
  const w=run(parse(wide(128)+`
    fn size()->u32 {return sizeof(Wide);}
    fn f(p:buf)->u32 {
      let a:Wide=Wide(p,1);
      a.n127=19;
      a.n32=a.n127+3;
      return read32(p,1+offsetof(Wide,n32));
    }`),513)
  assert.equal(w.size(),512)
  assert.equal(w.f(32),22)
  assert.equal(run(parse(`
    fn sizeof()->u32{return 5;}
    fn offsetof()->u32{return 6;}
    fn struct(u8:u32)->u32{return sizeof()+offsetof()+u8;}
  `)).struct(4),15)
  assert.throws(()=>rasterTree(packet+'fn bad(a:Packet)->u32{return a.code;}fn pixel(x:u32,y:u32)->u32{return 0;}'),/Записи/)
})

test('record types are nominal and cannot be fabricated from numbers or buffers',()=>{
  const body=s=>packet+'struct B {code:u8,x:i32,shown:bool,color:u32} fn f(a:Packet,b:B,p:buf)->u32{'+s+'return 1;}'
  for(const invalid of ['a=b;','a=0;','a=p;','p=a;','b.x=true;','b.shown=1;',
      'b.code=b.x;','let x:u32=u32(a);','a.v=3;','a=Packet(a,0);','a=Packet(p,-1);',
      'let x:u8=2;','a.x=sizeof(B);','let B:u32=0;','let x:u32=a.code.y;',
      'let z:u32=offsetof(B,missing);','let z:u32=sizeof(Missing);','a.code=0+a;'])
    assert.throws(()=>parse(body(invalid)),SyntaxError,invalid)
  for(const invalid of ['struct A {}','struct A {x:i32,x:u8}','struct A {x:buf}',
       'struct B {a:Packet}','struct Packet{x:u32}','struct sizeof{x:u32}',
       'const illegal:Packet=1;', 'fn Packet()->u32{return 1;}'])
    assert.throws(()=>parse(packet+invalid+'fn f()->u32{return 1;}'),SyntaxError,invalid)
  assert.throws(()=>parse(wide(129)+'fn f()->u32{return 1;}'),/128 fields/)
  assert.throws(()=>parse(Array.from({length:17},(_,i)=>'struct T'+i+'{x:u32}').join('')+'fn f()->u32{return 1;}'),/16 records/)
  assert.throws(()=>parse('fn f()->u32{return 1;}'+packet),/before functions/)
})
