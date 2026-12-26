import {songs,RATE} from '../core/music.mjs'
import {soundDeck} from '../core/sound.mjs'

// A draft only supplies a table of note masks. Its Wasm never runs here.
// Web Audio uses the fixed SDK mixer and stays closed until a user gesture.
export function musicPanel({get,tr,mixer,table,patterns,failed}) {
  const panel=get('deck'),listen=get('listen'),tracks=get('track'),volume=get('volume')
  const roll=get('roll'),bars=get('measure'),voices=get('voices')
  const library=songs.map((song,i)=>({...song,pattern:Uint8Array.from(patterns[i])}))
  let sound,track,custom=false,pending,position=-1,previous=0
  for (const song of library) tracks.add(new Option(tr(song.id),song.id))
  for (let i=0;i<128;i++) roll.append(document.createElement('i'))
  for (let i=0;i<16;i++) {
    const button=document.createElement('button')
    button.textContent=String(i+1)
    button.onclick=()=>{
      if (!custom || !track) return
      if (sound) sound.seek(i*16)
      else showStep(i*16)
    }
    bars.append(button)
  }

  function showStep(step) {
    if (step===position) return
    const bar=step>>4
    get('bar').textContent=tr('bar')+' '+(bar+1)+' / 16'
    for (let col=0;col<16;col++) {
      const chord=track.pattern[bar*16+col]
      bars.children[col].setAttribute('aria-pressed',String(col===bar))
      for (let row=0;row<8;row++) {
        const cell=roll.children[row*16+col]
        cell.className=(chord&(1<<row) ? 'on' : '')+((step&15)===col ? ' now' : '')
      }
    }
    position=step
  }

  function lights(levels) {
    if (levels===previous) return
    previous=levels
    for (let i=0;i<8;i++) {
      const level=(levels>>(3*(7-i)))&7
      voices.children[i].style.setProperty('--level',level*100/7+'%')
    }
  }
  function update() {
    cancelAnimationFrame(pending)
    if (!track) return
    const preparing=sound?.progress!=null
    listen.setAttribute('aria-pressed',String(!!sound?.playing))
    listen.querySelector('span').textContent=preparing ? tr('cancel') : tr('music')
    listen.querySelector('use').setAttribute('href',sound?.playing?'#pauseIcon':'#noteIcon')
    get('speed').textContent=preparing ? Math.round(sound.progress*100)+'%' : track.bpm+' BPM'
    get('percent').textContent=volume.value+'%'
    if (custom) showStep(sound ? step() : Math.max(position,0))
    else lights(sound?.lights || 0)
    if (sound?.playing) pending=requestAnimationFrame(animate)
  }
  function step() {
    return Math.floor(sound.frame/Math.floor(RATE*15/track.bpm))%256
  }
  function animate() {
    if (!sound?.playing || !track) return
    if (custom) showStep(step())
    else lights(sound.lights)
    pending=requestAnimationFrame(animate)
  }
  function choose(song) {
    track=song
    position=-1
    if (sound) sound.select(track)
    else update()
  }
  tracks.onchange=()=>choose(library[tracks.selectedIndex])
  volume.oninput=()=>{
    if (sound) sound.setVolume(+volume.value)
    else update()
  }
  listen.onclick=()=>{
    if (!track) return
    if (!sound) {
      const at=position
      const bytes=Uint8Array.from(atob(mixer),c=>c.charCodeAt(0))
      sound=soundDeck(new WebAssembly.Module(bytes),Uint8Array.from(table),update,failed)
      sound.select(track)
      sound.setVolume(+volume.value)
      if (custom && at>0) sound.seek(at)
    }
    sound.toggle()
  }
  function close() {
    track=null
    sound?.stop()
    lights(0)
    panel.hidden=true
    bars.inert=true
  }
  window.addEventListener('pagehide',()=>sound?.stop())
  return {
    close,
    get lights() {return sound?.lights || 0},
    remember({bpm,pattern}) {
      // Keep just one session copy. An edit or failed compile cannot
      // mutate the tempo or note table playing in a scene.
      if (library.length===songs.length) tracks.add(new Option(tr('mine'),'mine'))
      library[songs.length]={id:'mine',bpm,pattern:pattern.slice()}
      tracks.value='mine'
    },
    open(mode,name,score) {
      close()
      custom=mode==='score'
      if (!custom && mode!=='live') return
      panel.hidden=false
      tracks.hidden=custom
      bars.inert=!custom
      get('scoreName').textContent=name
      choose(custom ? score : library[tracks.selectedIndex])
    },
    localize() {
      for (const option of tracks.options) option.textContent=tr(option.value)
      for (const button of bars.children) button.setAttribute('aria-label',tr('bar')+' '+button.textContent)
      if (custom && position>=0) get('bar').textContent=tr('bar')+' '+((position>>4)+1)+' / 16'
      update()
    }
  }
}
