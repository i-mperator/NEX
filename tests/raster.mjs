import {assertP6} from './helpers/bytes.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as file,writeFileSync as save} from 'node:fs'
import {execFileSync as run} from 'node:child_process'
import {rasterTree,renderNex} from '../core/raster.mjs'
import {emitRasterELF} from '../core/elf.mjs'
import {palette} from '../profiles/raster.mjs'

const source=file('examples/lens.nex','utf8')
const prefix='fn pixel(x:u32,y:u32)->u32 {'
const samples=[
  source,
  `${prefix}
   let dx:i32=i32(x)-128;
   let dy:i32=i32(y)-96;
   let a:i32=div_or(dx<<31,dy,rem_or(500,dx,-3));
   let b:u32=rem_or(x*9837,div_or(318,y,0),x+y);
   return u32(a ^ div_or(dx*119,dy,a)) + b;
   }`,
  `fn depth(n:i32)->i32 {
     if n<0 {return (n/-3) ^ (n%-7);}
     if n>=73 {return -n>>2;}
     return n;
   }
   ${prefix}
   let dx:i32 = i32(x)-160;
   let dy:i32 = i32(y)-96;
   let bound:i32 = (dx<<31)/-1;
   if dx>dy && dy<=0 {return u32(depth(dx)+depth(dy)+(bound>>31));}
   return u32((dx-dy)>>y) ^ u32(bound%-1);
   }`,
  file('examples/eclipse.nex','utf8'),
  `${prefix}
    return match(i32(x%4)-1){
      -1=>match(y%3){0=>x, 1=>y, _=>x+y},
      0=>rem_or(y, x, 12),
      1=>x<160 ? 17 : 98,
      _=>y ^ x,
    };
   }`,
  `${prefix}
    let band:bool = x<160 ? y<96 : y>=96;
    let dx:i32 = band ? -i32(x) : i32(y);
    return band || x==y ? u32(dx>>2) & 0b11_1111 : x>y ? 0x7f : 0xb0;
   }`,
  `fn odd(q:u32)->bool {return q%2!=0;}
   ${prefix}
   if !odd(x) && y>74 || x/32==5 {return ~y;}
   return (x+2*y)/7;
   }`,
  `fn choose(a:u32,b:u32,c:bool)->u32 { if c { return a; } return b; }
   ${prefix}
   let q:u32 = choose(x+11,y-1,x!=y);
   if y>=101 { x=x^q; } else { y=y | 32; }
   return choose(choose(x,y,q==0),x&y,x>y) + (q<<x) + (q>>y);
   }`,
  `fn val()->u32{return 0xffffffff;}
   ${prefix} if x<=95 {return (val()-x*23)%17;} return val()>>(x+y);}`
]
for(const [i,src] of samples.entries()) test('Linux ELF and Wasm match pixel for pixel #'+i,()=>{
  const tree=rasterTree(src)
  const path='build/sample-'+i+'.elf'
  save(path,emitRasterELF(tree),{mode:0o755})
  const ppm=run(path,{timeout:3000})
  assertP6(ppm,renderNex(tree),palette)
})
test('raster profile refuses loops, memory, indirect blowup and wrong entry point',()=>{
  assert.throws(()=>rasterTree(prefix+'while true {} return 0;}'),/while/)
  assert.throws(()=>rasterTree('fn f(p:buf)->u32{return read(p,0);}'+source),/buf/)
  assert.throws(()=>rasterTree('fn pixel()->u32{return 0;}'),/pixel/)
  const chain=Array.from({length:10},(_,i)=>'fn n'+(i+1)+'()->u32{return n'+i+'()+n'+i+'();}').join('')
  assert.throws(()=>rasterTree('fn n0()->u32{return 0;}'+chain+source),/512/)
  const choices=Array.from({length:9},(_,i)=>
    'fn n'+(i+1)+'()->u32{return true ? n'+i+'() : n'+i+'();}').join('')
  assert.throws(()=>rasterTree('fn n0()->u32{return 0;}'+choices+source),/512/)
})

test('raster profile inlines constants and still rejects counted loops',()=>{
  const fs=rasterTree('const Y:u32=32*3; '+prefix+'if y<Y {return 1;} else if x<5 {return 2;} return 3;}')
  const frame=renderNex(fs)
  assert.deepEqual([frame[0],frame[96*320],frame[96*320+5]],[1,2,3])
  assert.throws(()=>rasterTree(prefix+'for i in 0..10 {break;} return 0;}'),/while/)
})

test('P6 comparisons reject wrong lengths, headers and colors with bounded diagnostics',()=>{
  const header=Buffer.from('P6\n320 192\n255\n')
  const field=new Uint8Array(320*192)
  const frame=Buffer.concat([header,Buffer.alloc(3*field.length)])
  const black=[[0,0,0]]
  assertP6(frame,field,black)
  assert.throws(()=>assertP6(frame.subarray(1),field,black),/P6 size/)
  frame[1]=53
  assert.throws(()=>assertP6(frame,field,black),/P6 header at byte 1/)
  frame[1]=54
  frame[frame.length-1]=1
  assert.throws(()=>assertP6(frame,field,black),error=>
    error.message.includes('byte 184334, pixel 61439, channel 2') && error.message.length<128)
})
