import assert from 'node:assert/strict'
import {test} from 'node:test'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,readdirSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {sourceArchive} from '../core/archive.mjs'

function command(...args) {
  const result=spawnSync('./nexc',args,{encoding:'utf8',timeout:8500})
  assert.ifError(result.error)
  assert.equal(result.signal,null)
  return result
}
function output(...args) {
  const result=command(...args)
  assert.equal(result.status,0,result.stderr)
  assert.equal(result.stderr,'')
  return result.stdout.trim()
}

test('the CLI reports a version and checks a program without running it',()=>{
  assert.equal(output('--version'),JSON.parse(readFileSync('package.json')).version)
  assert.match(output('--help'),/--run/)
  assert.equal(output('examples/root.nex','--check'),'OK run(n:u32) -> u32')
  assert.deepEqual(JSON.parse(output('examples/root.nex','--check','--json')),{
    ok:true,file:'examples/root.nex',modules:['@math.nex'],
    entry:{name:'run',params:[{name:'n',type:'u32'}],result:'u32'}
  })
  assert.equal(output('examples/root.nex','--run','1764'),'42')
  assert.equal(output('examples/fib.nex','--run','0x0_a'),'55')
  assert.equal(output('examples/lantern.nex','--run','0b1111_0001'),'5')
})

test('machine-readable errors locate the source unit and produce no build files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-check-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'check.nex')
  writeFileSync(path,'use "helper.nex"; fn f()->u32{return 42;}')
  writeFileSync(join(dir,'helper.nex'),'fn g()->u32 {\n    return missing;\n}')
  const result=command(path,'--check','--json')
  assert.equal(result.status,1)
  assert.equal(result.stderr,'')
  assert.deepEqual(JSON.parse(result.stdout),{ok:false,
    diagnostic:{file:'helper.nex',line:2,column:12,message:'unknown variable missing'}})
  writeFileSync(path,'fn g()->u32 {return true;}')
  const root=command(path,'--check','--json')
  assert.equal(root.status,1)
  assert.equal(JSON.parse(root.stdout).diagnostic.file,path)
  const missing=command(join(dir,'missing.nex'),'--check','--json')
  assert.equal(missing.status,1)
  assert.equal(JSON.parse(missing.stdout).ok,false)
  assert.deepEqual(readdirSync(dir).sort(),['check.nex','helper.nex'])
})

test('scalar calls share typed input validation and can be interrupted',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-run-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'program with spaces.nex')
  const run=(...args)=>output(file,'--run',...args)
  writeFileSync(file,'fn test(n:i32,b:bool)->i32{return b ? n : -n;}')
  assert.equal(run('-37','false'),'37')
  assert.equal(run('-2_147_483_648','1'),'-2147483648')
  for(const args of [['--run','0','2'],['--run'],['--run','2147483648','true'],['--check','bad']]) {
    const result=command(file,...args)
    assert.equal(result.status,1)
    assert.equal(result.stdout,'')
    assert.doesNotMatch(result.stderr,/at file:/)
  }
  writeFileSync(file,'fn value()->bool{return 17<21;}')
  assert.equal(run(),'true')
  writeFileSync(file,'fn f(n:u32)->u32{return n;}')
  assert.equal(run('0xffff_ffff'),'4294967295')
  assert.equal(command(file,'--run','4294967296').status,1)
  writeFileSync(file,'fn wait()->u32{while true {} return 1;}')
  assert.match(output(file,'--check'),/OK wait/)
  const timeout=command(file,'--run')
  assert.equal(timeout.status,1)
  assert.match(timeout.stderr,/timed out/)
})

test('pack checks the dependency graph before creating a new file',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-pack-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file=join(dir,'main.nex'),zip=join(dir,'turn.nex.zip')
  const valid='fn f()->u32{return 1;}'
  const bad=[
    'use "absent.nex"; '+valid,
    'fn f()->u32{return false;}',
    valid+'\0',Buffer.from([255]),valid+'//'+ 'я'.repeat(4096)
  ]
  for (const source of bad) {
    writeFileSync(file,source)
    assert.equal(command(file,'--pack',zip).status,1)
  }
  writeFileSync(file,valid)
  symlinkSync(file,join(dir,'link.nex'))
  assert.equal(command(join(dir,'link.nex'),'--pack',zip).status,1)
  assert.equal(command(file,'--pack',zip,'extra').status,1)
  assert.equal(command(file,'--pack',zip+'.txt').status,1)
  assert.deepEqual(readdirSync(dir).sort(),['link.nex','main.nex'])
  assert.equal(output('examples/main.nex','--pack',zip),'main.nex\ncompass.nex')
  const first=readFileSync(zip)
  const reserved=join(dir,'@root.nex')
  writeFileSync(reserved,'use "main.nex"; '+valid)
  assert.match(command(reserved,'--pack',zip).stderr,/simple \.nex file name/)
  assert.equal(command(file,'--pack',zip).status,1)
  assert.deepEqual(readFileSync(zip),first)
  const copy=join(dir,'copy.nex.zip')
  output('examples/main.nex','--pack',copy)
  assert.deepEqual(readFileSync(copy),first)
})

test('archive commands never resolve missing local files beside the ZIP',t=>{
  const dir=mkdtempSync(join(tmpdir(),'nex-source-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const zip=join(dir,'a project.nex.zip')
  output('examples/main.nex','--pack',zip)
  assert.equal(output(zip,'--run','6'),'135')
  const summary=JSON.parse(output(zip,'--check','--json'))
  assert.deepEqual(summary.modules,['@input.nex','compass.nex'])
  assert.equal(summary.entry.name,'turn')
  const text='use "other.nex"; fn run()->u32{return found();}'
  writeFileSync(join(dir,'other.nex'),'fn found()->u32{return 73;}')
  writeFileSync(zip,sourceArchive({units:[{name:'',text}]},'entry.nex').bytes)
  assert.match(command(zip,'--check').stderr,/module unavailable: other\.nex/)
  assert.match(command(zip,'--run').stderr,/module unavailable: other\.nex/)
  writeFileSync(zip,Buffer.alloc(96*1024+1))
  assert.equal(command(zip,'--check').status,1)
  assert.deepEqual(readdirSync(dir).sort(),['a project.nex.zip','other.nex'])
})
