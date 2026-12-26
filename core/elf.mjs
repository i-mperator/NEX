import {palette,W,H,N} from '../profiles/raster.mjs'

// x86-64 Linux, freestanding P6 renderer. Input is a checked rasterTree.
// Private call convention: push arguments left to right, return a u32 in
// EAX. RBP and R12–R14 are preserved. No libc, assembler or external linker.
export function emitRasterELF(fs) {
  const code=[]
  const labels=new Map(), fixups=[]
  const byte=(...xs)=>code.push(...xs)
  const word=x=>byte(x&255,(x>>>8)&255,(x>>>16)&255,x>>>24)
  const label=id=>labels.set(id,code.length)
  function rel(id,...opcode) {
    byte(...opcode)
    fixups.push([id,code.length])
    word(0)
  }

  // Render the complete PPM into stack memory, then write it to stdout.
  const header=new TextEncoder().encode(`P6\n${W} ${H}\n255\n`)
  const size=header.length+N*3
  byte(0x48,0x81,0xec);word((size+15)&~15) // sub rsp, aligned size
  byte(0x48,0x89,0xe7)                       // mov rdi,rsp
  rel('header',0x48,0x8d,0x35)              // lea rsi,[rip+header]
  byte(0xb9);word(header.length)
  byte(0xf3,0xa4, 0x49,0x89,0xfc)           // rep movsb; mov r12,rdi
  byte(0x45,0x31,0xed)                       // y = r13d = 0
  label('row')
  byte(0x45,0x31,0xf6)                       // x = r14d = 0
  label('column')
  byte(0x41,0x56,0x41,0x55)
  rel('fn_pixel',0xe8)
  byte(0x48,0x83,0xc4,16, 0x0f,0xb6,0xc0)   // add rsp,16; movzx eax,al
  rel('palette',0x48,0x8d,0x35)
  byte(0x8b,0x04,0x86)                       // mov eax,[rsi+rax*4]
  byte(0x66,0x41,0x89,0x04,0x24)            // store R and G
  byte(0xc1,0xe8,16,0x41,0x88,0x44,0x24,2) // store B
  byte(0x49,0x83,0xc4,3)
  byte(0x41,0xff,0xc6,0x41,0x81,0xfe);word(W)
  rel('column',0x0f,0x82)
  byte(0x41,0xff,0xc5,0x41,0x81,0xfd);word(H)
  rel('row',0x0f,0x82)
  byte(0x48,0x89,0xe6,0xba);word(size)       // rsi=rsp, edx=size
  label('write')
  byte(0xb8);word(1)
  byte(0xbf);word(1)
  byte(0x0f,5,0x85,0xc0)                    // write(1, rsi, edx); test eax,eax
  rel('exit',0x0f,0x8e)                     // return 1 on a failed write
  byte(0x48,1,0xc6,0x29,0xc2)
  rel('write',0x0f,0x85)                    // retry a short write
  byte(0x31,0xff)
  label('exit')
  byte(0xb8);word(60)
  byte(0x0f,5)

  const alu={'+':[1,0xc8],'-':[0x29,0xc8],'*':[0x0f,0xaf,0xc1],
    '&':[0x21,0xc8],'|':[9,0xc8],'^':[0x31,0xc8],'<<':[0xd3,0xe0],'>>':[0xd3,0xe8],
    '/':[0x31,0xd2,0xf7,0xf1],
    '%':[0x31,0xd2,0xf7,0xf1,0x89,0xd0]}
  const setcc={'==':0x94,'!=':0x95,'<':0x92,'>':0x97,'<=':0x96,'>=':0x93}
  const signedCC={'<':0x9c,'>':0x9f,'<=':0x9e,'>=':0x9d}
  for (const f of fs) {
    label('fn_'+f.id)
    byte(0x55,0x48,0x89,0xe5)               // push rbp; mov rbp,rsp
    const params=f.params.length
    byte(0x48,0x81,0xec);word((f.vars.length-params)*8)
    function slot(i) {
      word(i<params ? (params+1-i)*8 : -(1+i-params)*8)
    }
    function expr(n) {
      if(n.op==='const') { byte(0xb8);word(n.value);return }
      if(n.op==='var') { byte(0x8b,0x85);slot(n.slot);return }
      if(n.op==='div_or' || n.op==='rem_or') {
        const done=Symbol(),normal=Symbol(),div=n.op==='div_or'
        expr(n.args[0]);byte(0x50)
        expr(n.args[1]);byte(0x50)
        expr(n.args[2])
        byte(0x59,0x5a,0x85,0xc9) // pop ecx; pop edx; test divisor
        rel(done,0x0f,0x84)
        byte(0x89,0xd0)
        if(n.type==='i32') {
          byte(0x83,0xf9,0xff)
          rel(normal,0x0f,0x85)
          if(div) byte(0xf7,0xd8)
          else byte(0x31,0xc0)
          rel(done,0xe9)
          label(normal)
          byte(0x99,0xf7,0xf9)
        } else byte(0x31,0xd2,0xf7,0xf1)
        if(!div) byte(0x89,0xd0)
        label(done)
        return
      }
      if(n.op==='call') {
        for(const a of n.args) {expr(a);byte(0x50)}
        rel('fn_'+n.id,0xe8)
        byte(0x48,0x81,0xc4);word(8*n.args.length)
        return
      }
      if(n.op==='cast') {expr(n.value);return}
      if(n.op==='neg') {expr(n.value);byte(0xf7,0xd8);return}
      if(n.op==='!') {expr(n.value);byte(0x83,0xf0,1);return}
      if(n.op==='~') {expr(n.value);byte(0xf7,0xd0);return}
      if(n.op==='match') {
        const done=Symbol()
        expr(n.subject)
        for (const {key,value} of n.arms) {
          const next=Symbol()
          byte(0x3d);word(key) // cmp eax,imm32 keeps the subject for the next label
          rel(next,0x0f,0x85)
          expr(value);rel(done,0xe9)
          label(next)
        }
        expr(n.fallback)
        label(done)
        return
      }
      if(n.op==='choice') {
        const no=Symbol(),done=Symbol()
        expr(n.test);byte(0x85,0xc0)
        rel(no,0x0f,0x84)
        expr(n.yes)
        rel(done,0xe9)
        label(no)
        expr(n.no)
        label(done)
        return
      }
      expr(n.a)
      if(n.op==='&&' || n.op==='||') {
        const done=Symbol()
        byte(0x85,0xc0)
        rel(done,0x0f,n.op==='&&'?0x84:0x85)
        expr(n.b)
        label(done)
        return
      }
      byte(0x50)
      expr(n.b)
      byte(0x89,0xc1,0x58)                  // ecx = right; pop left into rax
      const signed=n.a.type==='i32'
      const cc=(signed && signedCC[n.op]) || setcc[n.op]
      if (signed && n.op==='>>') byte(0xd3,0xf8)
      else if (signed && (n.op==='/' || n.op==='%')) {
        if (n.b.value===0xffffffff) {
          if (n.op==='/') byte(0xf7,0xd8)
          else byte(0x31,0xc0)
        } else {
          byte(0x99,0xf7,0xf9) // cdq; idiv ecx
          if(n.op==='%') byte(0x89,0xd0)
        }
      } else if(alu[n.op]) byte(...alu[n.op])
      else if(cc) byte(0x39,0xc8,0x0f,cc,0xc0,0x0f,0xb6,0xc0)
      else throw Error('Unsupported operation '+n.op)
    }
    function body(nodes) {
      for (const n of nodes) {
        if (n.op==='if') {
          const no=Symbol(),done=Symbol()
          expr(n.test);byte(0x85,0xc0)
          rel(no,0x0f,0x84)
          body(n.yes)
          rel(done,0xe9)
          label(no)
          body(n.no)
          label(done)
        } else if(n.op==='return') {
          expr(n.value);byte(0xc9,0xc3)     // leave; ret
        } else if(n.op==='discard') {
          expr(n.value)
        } else if(n.op==='set') {
          expr(n.value);byte(0x89,0x85);slot(n.variable.slot)
        } else throw Error('Unsupported statement '+n.op)
      }
    }
    body(f.body)
  }
  label('header');byte(...header)
  label('palette')
  for (const rgb of palette) byte(...rgb,0)

  // ELF header, a read/execute PT_LOAD and a non-executable PT_GNU_STACK.
  const offset=64+2*56, base=0x400000
  const file=new Uint8Array(offset+code.length), view=new DataView(file.buffer)
  const u16=(p,x)=>view.setUint16(p,x,true)
  const u32=(p,x)=>view.setUint32(p,x,true)
  file.set([127,69,76,70,2,1,1])
  u16(16,2);u16(18,62);u32(20,1);u32(24,base+offset);u32(32,64)
  u16(52,64);u16(54,56);u16(56,2)
  u32(64,1);u32(68,5);u32(80,base);u32(88,base)
  u32(96,file.length);u32(104,file.length);u32(112,4096)
  u32(120,0x6474e551);u32(124,6);u32(168,16)
  file.set(code,offset)
  for(const [id,p] of fixups) {
    if(!labels.has(id)) throw Error('Unresolved label '+String(id))
    u32(offset+p,labels.get(id)-p-4)
  }
  return file
}
