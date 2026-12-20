import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,readFileSync,symlinkSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {parse} from '../core/frontend.mjs'
import {emitWasm} from '../core/emit.mjs'
import {project} from '../core/project.mjs'
import {readProject} from '../tools/project.mjs'
import {readScore} from '../core/music.mjs'

const root='fn main(x:u32)->u32{return x;}'
const app='// проект\n use // перенос\n"left.nex" ; use "right.nex";use"left.nex";\n'+
  'const Step:u32=Offset+1;fn run(i:u32)->u32{return left(i)+right(i)+Step;}'
const files={
  'left.nex':'use "base.nex";const Offset:u32=Size*2;fn left(i:u32)->u32{return base(i)+Offset;}',
  'right.nex':'use "base.nex";struct Pos {x:i32,y:i32}fn right(i:u32)->u32{return base(i)+sizeof(Pos);}',
  'base.nex':'struct Star {id:u16, visible:bool}const Size:u32=sizeof(Star);fn base(i:u32)->u32{return 3*i;}'
}
const plan=(src,modules=files)=>project(src,{name:'main.nex',resolve:name=>modules[name]})
const run=src=>new WebAssembly.Instance(new WebAssembly.Module(emitWasm(parse(src)))).exports
function scratch(t) {
  const dir=mkdtempSync('build/project-')
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return file=>join(dir,file)
}

test('modules keep postorder, names, constants, records and a single root entry',()=>{
  const seen=[]
  const p=project(app,{resolve:key=>{seen.push(key);return files[key]}})
  assert.deepEqual(seen,['left.nex','base.nex','right.nex'])
  assert.deepEqual(p.units.map(u=>u.name),['base.nex','left.nex','right.nex',''])
  assert.equal(p.length,Object.values(files).join('').length+app.length)
  assert.equal(run(p).run(4),45)
  assert.equal(run(plan('use "c.nex";fn use(use:u32)->u32{return use+N;}',{'c.nex':'const N:u32=7;'})).use(3),10)
  assert.throws(()=>parse(plan('use "left.nex";')),/expected fn/)
  for (const [decl,error] of [
    ['const base:u32=1;',/duplicate constant base/],['struct base {x:bool}',/record name base/],
    ['fn base()->u32{return 0;}',/duplicate function base/],
    ['const C:u32=bar;',/unknown constant bar/],['const C:u32=base(1);',/constant/]
  ]) assert.throws(()=>parse(plan('use "base.nex";'+decl+root)),error)
  assert.throws(()=>parse(plan(root+'use "base.nex";')),/imports must precede/)
})

test('cycles, missing files, bad names and nested compile errors cite their own locations',()=>{
  const enter='use "a.nex";'+root
  assert.throws(()=>plan(enter,{}),/^SyntaxError: 1:6: module unavailable: a.nex/)
  assert.throws(()=>plan(enter,{'a.nex':'\n use "main.nex";'}),/a.nex:2:7: module cycle: main.nex/)
  const nested=body=>()=>parse(plan(enter,{'a.nex':'use "b.nex";','b.nex':body}))
  assert.throws(nested('use "a.nex";'),/b.nex:1:6: module cycle/)
  assert.throws(nested('// русский\nfn f()->u32{\n return missing;\n}'),/b.nex:3:9: unknown variable missing/)
  assert.throws(nested('fn f()->u32{return main(3);}'),/unknown function main/)
  assert.throws(nested(' //\0'),/b.nex:1:4: unexpected null/)
  for (const f of ['../a.nex','dir/a.nex','a\\b.nex','a.nex\n','a.NEX','a.txt','.a.nex','@.nex','@','a b.nex',
                   'м.nex','@@a.nex','x'.repeat(20)+'.nex']) {
    let read=false
    assert.throws(()=>project('use "'+f+'";'+root,{resolve:()=>{read=true;return ''}}),/module/)
    assert.equal(read,false)
  }
  assert.throws(()=>project(enter,{library:true}),/must start with @/)
  assert.throws(()=>plan('use "@a.nex";'+root,{'@a.nex':enter}),/@a.nex:1:6: library/)
  assert.throws(()=>plan('use a;'+root),/double quotes/)
  assert.throws(()=>plan('use "a.nex" '+root),/semicolon/)
})

test('file budget is measured in UTF-8 bytes and unique dependencies',()=>{
  const libs=Array.from({length:9},(_,i)=>'use "'+i+'.nex";')
  const full='//'+'я'.repeat(4095)
  const map=Object.fromEntries(libs.map((_,i)=>[i+'.nex',i===0?full:'']))
  assert.equal(parse(plan(libs.slice(0,8).join('').repeat(4)+root,map)).length,1)
  assert.throws(()=>plan(libs.join('')+root,map),/8 modules/)
  for (let i=0;i<8;i++) map[i+'.nex']=libs[i+1]
  assert.throws(()=>plan(libs[0]+root,map),/7.nex:1:6: limit/)
  assert.throws(()=>plan(libs[0]+root,{'0.nex':full+'x'}),/too large/)
})

test('disk resolution is relative to each root and refuses malformed files and symlinks',t=>{
  const path=scratch(t)
  writeFileSync(path('run.nex'),app)
  for (const key of Object.keys(files)) writeFileSync(path(key),files[key])
  assert.equal(run(readProject(path('run.nex'))).run(4),45)
  writeFileSync(path('base.nex'),Buffer.from([47,47,255]))
  assert.throws(()=>readProject(path('run.nex')),/left.nex:1:6: module unavailable: base.nex/)
  writeFileSync(path('base.nex'),' '.repeat(8193))
  assert.throws(()=>readProject(path('run.nex')),/left.nex:1:6: module too large: base.nex/)
  rmSync(path('base.nex'))
  symlinkSync('right.nex',path('base.nex'))
  assert.throws(()=>readProject(path('run.nex')),/module unavailable: base.nex/)
})

test('nexc composes C11, Wasm, raster ELF, filters, scores and both partners',t=>{
  const path=scratch(t)
  function write(name,content) {writeFileSync(path(name),content);return path(name)}
  function compile(src,name) {
    execFileSync('./nexc',[write('main.nex',src),'-o',path(name)],{timeout:10000})
    return readFileSync(path(name))
  }
  for (const key of Object.keys(files)) write(key,files[key])
  const c=compile(app,'run.c')
  const main=write('check.c',c.toString()+'int main(void){return nex_run(4)!=45;}')
  execFileSync('gcc',['-O2','-Wall','-Werror','-std=c11','-fsanitize=undefined',main,'-o',path('check')])
  execFileSync(path('check'))
  const w=new WebAssembly.Instance(new WebAssembly.Module(compile(app,'run.wasm')))
  assert.equal(w.exports.run(4),45)
  write('seven.nex','fn times(x:u32)->u32{return 7*x;}')
  const dep='use "seven.nex";'
  const pixel='fn pixel(x:u32,y:u32)->u32{return times(x)+y;}'
  assert.deepEqual(compile(dep+pixel,'img.elf'),compile('fn times(x:u32)->u32{return 7*x;}'+pixel,'flat.elf'))
  const score=readScore(compile(dep+'fn score(t:u32)->u32{return times(t);}','song.nxm'))
  assert.deepEqual(score.pattern,Uint8Array.from({length:256},(_,i)=>7*i))
  const filter=write('f.nex',dep+'fn filter(p:buf,n:u32,out:buf)->u32{write(out,0,times(read(p,0)));return 1;}')
  assert.equal(execFileSync('./nexc',[filter,'--filter',write('text','9')])[0],7*57%256)
  const left=write('a.nex',dep+'fn ask(a:u32)->u32{if send(times(a)){return recv_or(0);}return 0;}')
  const right=write('b.nex',dep+'fn reply(b:u32)->u32{let v:u32=recv_or(0);if send(times(b)+v){return v;}return 0;}')
  assert.match(execFileSync('./nexc',[left,'--pair',right,'2','3']).toString(),/left = 35\nright = 14\nsent 1 \/ 1/)
})
