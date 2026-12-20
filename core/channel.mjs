// One pair of synchronous endpoints. This memory belongs only to the two
// host adapters, never to either WebAssembly module. No polling or queue.
const STATE=0, ACK=1, DATA=3, MISMATCH=5
const IDLE=0, SEND=1, RECEIVE=2, CLOSED=3
export function newChannel() {
  return new Int32Array(new SharedArrayBuffer(6*Int32Array.BYTES_PER_ELEMENT))
}
export function mismatched(words) {return Atomics.load(words,MISMATCH)!==0}

// Only one call per side may be outstanding. The first caller publishes
// its operation. The second caller knows the pending operation belongs
// to the opposite side, which cannot reuse its slot until acknowledged.
export function endpoint(words,side) {
  const other=1-side
  let sent=0,received=0
  function notify(status) {
    Atomics.store(words,ACK+other,status)
    Atomics.notify(words,ACK+other,1)
  }
  function close() {
    const waiting=Atomics.exchange(words,STATE,CLOSED)
    if (waiting===SEND || waiting===RECEIVE) notify(-1)
  }
  function exchange(op,value) {
    const failure=op===SEND?0:value
    Atomics.store(words,DATA+side,value)
    Atomics.store(words,ACK+side,0)
    const pending=Atomics.compareExchange(words,STATE,IDLE,op)
    if (pending===CLOSED) return failure
    if (pending===IDLE) {
      // A separate acknowledgement preserves a completed exchange when
      // the partner returns immediately after delivering the last word.
      while (Atomics.load(words,ACK+side)===0) Atomics.wait(words,ACK+side,0)
      if (Atomics.load(words,ACK+side)<0) return failure
    } else if (pending===op) {
      Atomics.store(words,MISMATCH,1)
      close()
      return failure
    } else {
      const writer=op===SEND?side:other
      Atomics.store(words,DATA+1-writer,Atomics.load(words,DATA+writer))
      Atomics.store(words,STATE,IDLE)
      notify(1)
    }
    if (op===SEND) {sent++;return 1}
    received++
    return Atomics.load(words,DATA+side)>>>0
  }
  return {
    close,
    counts:()=>({sent,received}),
    send:v=>exchange(SEND,v),
    recv_or:v=>exchange(RECEIVE,v),
    peer:()=>Atomics.load(words,STATE)===CLOSED?0:other+1
  }
}
