import {assertBytes,assertP6} from './helpers/bytes.mjs'
import {palette} from '../profiles/raster.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {parse} from '../core/frontend.mjs'
import {emitC,emitWasm} from '../core/emit.mjs'
import {project} from '../core/project.mjs'
import {readProject} from '../tools/project.mjs'
import {rasterTree,renderNex} from '../core/raster.mjs'
import {emitRasterELF} from '../core/elf.mjs'

const source=name=>readProject('nexlib/'+name+'.nex',{library:true})
const run=(p,nexus={})=>new WebAssembly.Instance(
  new WebAssembly.Module(emitWasm(parse(p),{bufferSize:20480})),{nexus}).exports

test('standalone calls preserve left-to-right effects and still count in a raster',()=>{
  const src=`
    fn add(p:buf,x:u32)->u32 {write(p,0,read(p,0)*10+x);return x;}
    fn put3(p:buf,a:u32,b:u32,c:u32)->bool {write(p,1,100*a+10*b+c);return true;}
    fn f(p:buf)->u32 {
        put3(p,add(p,1),add(p,2),add(p,3));
        put(p,3,"x");
        return read(p,0)+read(p,1)+read(p,3);
    }`
  assert.equal(run(src).f(0),366)
  writeFileSync('build/drop.c',emitC(parse(src))+
    'int main(void){uint8_t p[4]={0};return nex_f(p)!=366;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
                      '-fno-sanitize-recover=all','build/drop.c','-o','build/drop'])
  execFileSync('build/drop')
  const tree=rasterTree('fn sq(x:u32)->u32{return x*x;}fn pixel(x:u32,y:u32)->u32{sq(y);return sq(x)+y;}')
  writeFileSync('build/drop.elf',emitRasterELF(tree),{mode:0o755})
  const output=execFileSync('build/drop.elf',{timeout:3000,maxBuffer:190000})
  assertP6(output,renderNex(tree),palette)
  for (const body of ['read(p,0);','div_or(1,2,3);','u32(5);','1+2;','f(p);','chime();','put(p,1,"y")+1;'])
    assert.throws(()=>parse('fn f(p:buf)->u32{'+body+'return 0;}'),SyntaxError)
  assert.throws(()=>rasterTree('fn pixel(x:u32,y:u32)->u32{chime(x);return y;}'),/канала/)
})

test('only reachable library functions survive, public root functions retain their indices',()=>{
  const lib=`
    fn unused()->bool{return chime(127);}
    fn mul(x:u32)->u32{return x*5;}
    fn spare(p:buf)->u32{return put(p,0,"hidden");}
    fn add(a:u32,b:u32)->u32{return a+mul(b);}
    fn extra(y:u32)->u32{return y+2;}`
  const input=project('use "ops.nex";fn test(x:u32)->u32{return add(mul(x),add(1,x));}'+
                      'fn end()->u32{return 42;}',{resolve:()=>lib})
  const tree=parse(input)
  assert.deepEqual(tree.map(f=>[f.id,f.index]),[['mul',0],['add',1],['test',2],['end',3]])
  const wasm=run(input)
  assert.equal(wasm.test(9),275)
  assert.equal(wasm.end(),42)
  assert.doesNotMatch(emitC(tree),/unused|spare|extra|chime/)
  assert.throws(()=>parse(project('use "ops.nex";fn run()->u32{return 9;}',
    {resolve:()=>lib+'fn broken()->u32{return unknown;}'})),/ops.nex:.*unknown variable/)
  const live=project('use "game.nex";fn paint(p:buf,x:u32,y:u32,t:u32)->u32{return read(p,0);}',
    {resolve:()=>lib+'fn update(p:buf,k:u32,t:u32)->u32{write(p,0,extra(t));return 0;}'})
  const g=run(live)
  g.update(0,0,7)
  assert.equal(g.paint(0,0,0,7),9)
})

test('integer math covers every u32 square boundary and all 256 phases',()=>{
  const m=run(source('math'))
  for (let i=0;i<65536;i++) {
    assert.equal(m.isqrt(i*i),i)
    assert.equal(m.isqrt((i+1)**2-1),i)
  }
  for (let i=0;i<256;i++) {
    assert.equal(m.sin256(i),m.sin256(i+256))
    assert.equal(m.cos256(i),m.sin256(i+64))
    assert.ok(Math.abs(m.sin256(i)-256*Math.sin(i*Math.PI/128))<1)
  }
  for (const i of [-2147483648,-2,-1,0,1,3,2147483647]) {
    assert.equal(m.magnitude(i)>>>0,Math.abs(i))
    assert.equal(m.clamp(i,-1,2),Math.min(2,Math.max(-1,i)))
  }
})

test('canvas handles offscreen and extreme signed coordinates without touching the state',()=>{
  const n=run(source('canvas'),{inks:pos=>+(pos===15360)})
  const pixels=new Uint8Array(n.$memory.buffer,0,20480)
  pixels.fill(99)
  assert.equal(n.clear(0,0),15360)
  const xs=[-2147483648,-160,-1,0,1,95,96,159,160,2147483647]
  for (let i=0;i<xs.length;i++) for (let j=0;j<xs.length;j++) {
    const x=xs[i],y=xs[j],w=xs[(j+i+5)%10],h=xs[(2*i+j+3)%10]
    const right=Math.min(160,x+w),bottom=Math.min(96,y+h)
    const expected=Math.max(0,right-Math.max(0,x))*Math.max(0,bottom-Math.max(0,y))
    n.clear(0,0)
    assert.equal(n.rect(0,x,y,w,h,4),expected)
    for (let k=0;k<15360;k++) {
      const u=k%160,v=Math.floor(k/160)
      assert.equal(pixels[k],u>=x && u<right && v>=y && v<bottom?4:0)
    }
    assert.equal(n.dot(0,x,y,99),+(x>=0 && x<160 && y>=0 && y<96))
  }
  assert.ok(pixels.subarray(15360).every(v=>v===99))
  assert.equal(n.tint(0,-1,54),0)
  assert.equal(n.tint(0,16,54),0)
  assert.equal(n.tint(0,15,0xfacebeef),1)
  assert.deepEqual([...pixels.slice(15420,15424)],[239,190,206,0])
  assert.equal(n.palette(0),1)
})

test('clipped lines, discs, rings and nine-digit numbers agree with independent oracles and C11',()=>{
  const s=run(source('shapes'))
  const pixels=new Uint8Array(s.$memory.buffer,0,20480)
  pixels.fill(77,15360)
  for (const [x,y,r] of [[0,0,12],[80,48,30],[160,95,20],[0,-7,11],[2,3,0],[-100,85,255]]) {
    pixels.fill(0,0,15360)
    const n=s.disc(0,x,y,r,1)
    assert.equal(n,pixels.filter(v=>v===1).length)
    for (let i=0;i<15360;i++)
      assert.equal(pixels[i],+((i%160-x)**2+(Math.floor(i/160)-y)**2<=r*r))
  }
  for (let r=0;r<=255;r++) {
    pixels.fill(0,0,15360)
    const count=s.ring(0,80,48,r,5)
    assert.equal(count,pixels.filter(v=>v===5).length)
    for (let i=0;i<15360;i++) if (pixels[i])
      assert.ok(Math.abs(r-Math.hypot(i%160-80,Math.floor(i/160)-48))<1)
  }
  assert.equal(s.line(0,-4096,22,4096,22,3),160)
  assert.equal(s.line(0,0,-1,0,96,4),96)
  assert.equal(s.line(0,4097,0,0,0,3),0)
  for (const x of [0,5,80,95,159]) for (const y of [0,48,95]) {
    pixels.fill(0,0,15360)
    const n=s.line(0,x,y,80,48,5)
    assert.equal(n,Math.max(Math.abs(x-80),Math.abs(y-48))+1)
    assert.equal(pixels.filter(v=>v===5).length,n)
    assert.equal(pixels[x+160*y],5)
    assert.equal(pixels[80+160*48],5)
  }
  assert.ok(pixels.subarray(15360).every(v=>v===77))
  const d=run(source('digits'))
  assert.equal(d.number(0,-4,4,0xffffffff,4),39)
  assert.equal(d.number(0,0,0,0,5),3)
  assert.equal(d.number(0,61,44,123456789,8),35)
  const c=emitC(parse(source('digits')))+
    '#include <stdio.h>\nint main(void){uint8_t p[20480]={0};nex_number(p,-4,4,~0u,4);'+
    'nex_number(p,0,0,0,5);nex_number(p,61,44,123456789,8);return fwrite(p,1,20480,stdout)!=20480;}'
  writeFileSync('build/digits.c',c)
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',
                      '-fno-sanitize-recover=all','build/digits.c','-o','build/digits'])
  assertBytes(execFileSync('build/digits',{timeout:3000}),Buffer.from(d.$memory.buffer,0,20480),'digits')
})

test('note row, key position, beat and held bits use the desktop wire format',()=>{
  const n=run(source('notes')),input=run(source('input'))
  for (let i=0;i<8;i++) {
    assert.equal(n.note_key(0x02000000|(i<<26)),128>>i)
    assert.equal(n.note_key(i<<26),0)
    for (let v=0;v<8;v++) assert.equal(n.level(v<<(i*3),i),v)
  }
  assert.equal(n.level(-1,8),0)
  for (let step=0;step<16;step++) assert.equal(n.beat(step<<24),step)
  assert.equal(input.mouse_x(0x805f9f80),159)
  assert.equal(input.mouse_y(0x805f9f80),95)
  assert.equal(input.pressed(0x805f9f80,128),1)
  assert.equal(input.pressed(0x805f9f80,3),0)
})
