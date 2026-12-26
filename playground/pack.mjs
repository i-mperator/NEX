// Produce one offline file. There is no runtime module loader or CDN.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Script} from 'node:vm'
import {keys} from '../core/surface.mjs'
import {DOCUMENT_SIZE} from '../core/filter.mjs'
import {palette} from '../profiles/raster.mjs'
import {mixerBytes} from '../tools/music.mjs'
import {oscillatorTable} from '../core/tones.mjs'
import {songs} from '../core/music.mjs'
import {scorePattern} from '../core/score.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
const digest=s=>createHash('sha256').update(s).digest('base64')
const {version}=JSON.parse(read('package.json'))
const examples=['garden','koi','relay','eclipse','lens','root','main','compass','lantern','fib',
  'histogram','caps','stats','tidy','calc',...songs.map(s=>s.id)]
const samples=Object.fromEntries(examples.map(id=>[id,read('examples/'+id+'.nex')]))
const songsData=songs.map(({id,bpm})=>Array.from(scorePattern(samples[id],bpm)))
const library=Object.entries(JSON.parse(read('sdk.json')).files)
  .filter(([,entry])=>entry.role==='library')
  .map(([path])=>['@'+path.split('/').at(-1),read(path)])

// These modules use one-line named imports and declaration exports. Check
// the result as a classic worker so new syntax or collisions fail the build.
const modules=['core/frontend','core/names','core/project','core/archive','core/emit','profiles/raster',
  'core/raster','core/scalar','core/filter','core/trace','core/surface','core/live','core/score','playground/program','playground/worker']
const bundle=names=>names.map(file=>
  read(file+'.mjs').replace(/^(?:import \{.*\}|export \*) from '.*'$/gm,'')
    .replace(/^export (?=(?:async function|function|const) )/gm,'')).join('\n;\n')
const worker="'use strict';\n"+bundle(modules)
new Script(worker)
const css=read('playground/theme.css')
const js=["'use strict'",'const workerSource='+json(worker),'const samples='+json(samples),
  'const DOCUMENT_SIZE='+DOCUMENT_SIZE,
  'const library='+json(library),'const keys='+json(keys),'const palette='+json(palette),
  'const mixer='+json(Buffer.from(mixerBytes()).toString('base64')),
  'const table='+json([...oscillatorTable()]),'const songPatterns='+json(songsData),
  bundle(['core/names','core/archive','core/diagnostic','core/music','core/sound','playground/deck','playground/documents','playground/trace']),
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
