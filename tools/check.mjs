import {parse} from '../core/frontend.mjs'
import {readProject} from './project.mjs'

// A check resolves and type-checks a complete project without executing or
// emitting it. It does not impose a target-specific entry convention.
export function check(path,json) {
  try {
    const source=readProject(path)
    const tree=parse(source)
    const entry=tree.at(-1)
    const params=entry.params.map(p=>({name:p.id,type:p.type}))
    const modules=source.units.slice(0,-1).map(u=>u.name)
    if (json) console.log(JSON.stringify({ok:true,file:path,modules,
      entry:{name:entry.id,params,result:entry.type}}))
    else console.log('OK '+entry.id+'('+params.map(p=>p.name+':'+p.type).join(', ')+') -> '+entry.type)
  } catch (error) {
    if (!json) throw error
    const location=/^(?:(@?[\w.-]+\.nex):)?(\d+):(\d+): ([\s\S]*)$/.exec(error.message)
    const diagnostic=location ? {file:location[1]||path,line:+location[2],column:+location[3],message:location[4]}
                              : {file:path,message:error.message}
    console.log(JSON.stringify({ok:false,diagnostic}))
    process.exitCode=1
  }
}
