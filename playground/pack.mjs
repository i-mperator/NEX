// Produce one offline file. There is no runtime module loader or CDN.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script} from 'node:vm'
import {keys} from '../core/surface.mjs'
import {palette} from '../profiles/raster.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
const digest=s=>createHash('sha256').update(s).digest('base64')
const {version}=JSON.parse(read('package.json'))
const examples=['garden','eclipse','lens','root','lantern','fib']
const samples=Object.fromEntries(examples.map(id=>[id,read('examples/'+id+'.nex')]))
const library=Object.entries(JSON.parse(read('sdk.json')).files)
  .filter(([,entry])=>entry.role==='library')
  .map(([path])=>['@'+path.split('/').at(-1),read(path)])

// These modules use one-line named imports and declaration exports. Check
// the result as a classic worker so new syntax or collisions fail the build.
const modules=['core/frontend','core/project','core/emit','profiles/raster',
  'core/raster','core/scalar','core/surface','core/live','playground/program','playground/worker']
const worker="'use strict';\n"+modules.map(file=>
  read(file+'.mjs').replace(/^(?:import \{.*\}|export \*) from '.*'$/gm,'')
    .replace(/^export (?=(?:function|const) )/gm,'')).join('\n;\n')
new Script(worker)
const css=read('playground/theme.css')
const js=["'use strict'",'const workerSource='+json(worker),'const samples='+json(samples),
  'const library='+json(library),'const keys='+json(keys),'const palette='+json(palette),
  read('playground/app.js')].join(';\n')
new Script(js)
if (/<\/(?:script|style)/i.test(js+css)) throw Error('Unexpected closing tag')
const html=read('playground/index.html')
  .replace('SCRIPT_HASH',()=>digest(js)).replace('STYLE_HASH',()=>digest(css))
  .replace('VERSION',()=>version)
  .replace('LICENSE_TEXT',()=>read('LICENSE').replaceAll('&','&amp;').replaceAll('<','&lt;'))
  .replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>js)
mkdirSync('build',{recursive:true})
writeFileSync('build/nex-playground.html',html)
