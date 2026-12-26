// Resolve explicit source dependencies without coupling the grammar or
// the browser compiler to a filesystem. Each file retains its own offsets.
import {MAX_IMPORTS,MODULE_BYTES,validModuleName} from './names.mjs'
export * from './names.mjs'

export function project(text,{name='',resolve,library=false}={}) {
  const active=new Set(),done=new Set(),units=[]
  const encoder=new TextEncoder()
  let length=0
  function visit(key,source,root) {
    let at=0
    const fail=(message,offset=at)=>{
      const lines=source.slice(0,offset).split('\n')
      const prefix=root?'':key+':'
      throw new SyntaxError(prefix+lines.length+':'+([...lines.at(-1)].length+1)+': '+message)
    }
    if (source.includes('\0')) fail('unexpected null byte',source.indexOf('\0'))
    active.add(key)
    const space=/(?:[ \r\t\n]+|\/\/[^\n]*)+/y
    function skip() {
      space.lastIndex=at
      if (space.test(source)) at=space.lastIndex
    }
    skip()
    while (source.startsWith('use',at) && !/[a-zA-Z0-9_]/.test(source[at+3]??'')) {
      at+=3
      skip()
      if (source[at]!=='"') fail('expected a module in double quotes')
      const end=source.indexOf('"',++at)
      if (end<0) fail('expected a module in double quotes',at-1)
      const mark=at
      const file=source.slice(at,end)
      if (!validModuleName(file)) fail('expected a simple .nex module name',mark)
      if ((library || key.startsWith('@')) && !file.startsWith('@'))
        fail('library imports must start with @',mark)
      at=end+1
      skip()
      if (source[at]!==';') fail('expected semicolon')
      at++
      skip()
      if (active.has(file)) fail('module cycle: '+file,mark)
      if (done.has(file)) continue
      if (active.size+done.size>MAX_IMPORTS) fail('limit of 8 modules',mark)
      let content
      try {content=resolve?.(file)}
      catch (e) {fail(e.message,mark)}
      if (typeof content!=='string') fail('module unavailable: '+file,mark)
      if (encoder.encode(content).length>MODULE_BYTES) fail('module too large: '+file,mark)
      visit(file,content,false)
    }
    length+=source.length
    units.push({name:root?'':key,text:source,body:at})
    active.delete(key)
    done.add(key)
  }
  visit(name,text,true)
  // Preserve the entry name for trace playback, including archived projects.
  // The root unit still uses an empty diagnostic prefix.
  return {units,length,name}
}
