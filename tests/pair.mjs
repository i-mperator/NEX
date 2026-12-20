import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {runPair} from '../core/pair.mjs'

const source=name=>readFileSync('examples/'+name+'.nex','utf8')
const send='fn tx(n:u32)->u32{if send(n){return 893;}return 892;}'
const receive='fn rx(n:u32)->u32{return recv_or(n);}'
const done='fn exit()->u32{return 99;}'
const slow='fn wait()->u32{while true{}return 1;}'
const result=(value,sent=0,received=0)=>({value,sent,received})

test('the pair command uses isolated workers and agrees with the guest example',async()=>{
  assert.deepEqual(await runPair(source('ask'),source('reply'),{x:7,y:11}),
    {left:result(60,1,1),right:result(49,1,1),mismatch:false})
  const args=['examples/ask.nex','--pair','examples/reply.nex']
  assert.equal(execFileSync('./nexc',[...args,'7','11'],{encoding:'utf8'}),'left = 60\nright = 49\nsent 1 / 1\n')
  assert.equal(execFileSync('./nexc',[...args,'-1','1'],{encoding:'utf8'}),
    'left = 4294967290\nright = 4294967289\nsent 1 / 1\n')
  assert.match(spawnSync('./nexc',[...args,'1.2'],{encoding:'utf8'}).stderr,/decimal/)
})

test('independent pairs transfer all bits in both directions and retain the final acknowledgement',async()=>{
  const values=[0,0xffffffff,0x80000000,37,0x7fffffff,-1]
  for(let i=0;i<values.length;i+=2) {
    await Promise.all(values.slice(i,i+2).map(async (v,j)=>{
      const x=j?v:7,y=j?7:v
      const res=await runPair(j?send:receive,j?receive:send,{x,y})
      assert.deepEqual(j?res.left:res.right,result(893,1))
      assert.deepEqual(j?res.right:res.left,result(v>>>0,0,1))
    }))
  }
  const signed=await runPair(send,'fn rx(n:i32)->i32{return i32(recv_or(u32(n)));}',{x:0x80000000})
  assert.equal(signed.right.value,-2147483648)
})

test('matching calls reuse the same channel without crossing consecutive messages',async()=>{
  const n=25000
  const client=`fn client(n:u32)->u32{
    if peer()!=2 {return 1;}
    let sum:u32=0;
    for i in 0..n {
      let x:u32=i*0x7f4a7c15+33;
      if !send(x) {return 5;}
      let reply:u32=recv_or(123);
      if reply!=(x^68) {return 6;}
      sum=sum+reply;
    }
    return sum;
  }`
  const server=`fn server(n:u32)->u32{
      if peer()!=1 {return 7;}
      let v:u32=0;
      for i in 0..n {v=recv_or(112);if !send(v^68){return 8;}}
      return v;
  }`
  let sum=0,last
  for(let i=0;i<n;i++) {last=(Math.imul(i,0x7f4a7c15)+33)>>>0;sum=(sum+(last^68))>>>0}
  const res=await runPair(client,server,{x:n,y:n,timeoutMs:10000})
  assert.deepEqual(res,{left:result(sum,n,n),right:result(last,n,n),mismatch:false})
})

test('ordinary completion, rejected send/send or receive/receive and fallback after a final reply',async()=>{
  for (const [a,b,x,y,mismatch] of [
    [send,send,892,892,true],[receive,receive,71,91,true],
    [done,receive,99,91,false],[send,done,892,99,false]
  ]) assert.deepEqual(await runPair(a,b,{x:71,y:91}),{left:result(x),right:result(y),mismatch})
  const reply=await runPair(send,'fn f()->u32{return recv_or(10)+recv_or(42)+peer();}',{x:135})
  assert.deepEqual(reply.right,result(177,0,1))
})

test('reject invalid entry points and values before launch, cancel a blocked pair and reuse the runner',async()=>{
  await assert.rejects(runPair(slow,'fn bad(x:buf)->u32{return 2;}'),/right:.*scalar/)
  await assert.rejects(runPair('fn f()->bool{return true;}',done),/left:.*scalar/)
  await assert.rejects(runPair(receive,send,{x:0x100000000}),/i32 or u32/)
  await assert.rejects(runPair(receive,send,{timeoutMs:0}),/timeoutMs/)
  await assert.rejects(runPair(receive,slow,{timeoutMs:140}),/timed out/)
  const ctrl=new AbortController()
  const run=runPair(slow,send,{signal:ctrl.signal})
  setTimeout(()=>ctrl.abort(),100)
  await assert.rejects(run,{name:'AbortError'})
  await assert.rejects(runPair(done,done,{signal:ctrl.signal}),{name:'AbortError'})
  assert.deepEqual((await runPair(receive,send,{y:991})).left,result(991,0,1))
})
