// Document bytes stay separate from source and only travel to the worker
// on an explicit run (or when opening a built-in with its sample data).
export function hexDump(bytes) {
  const lines=[]
  for(let i=0;i<bytes.length;i+=8) {
    const row=bytes.subarray(i,i+8)
    const hex=Array.from(row,v=>v.toString(16).padStart(2,'0')).join(' ')
    lines.push(i.toString(16).padStart(4,'0')+'  '+hex)
  }
  return lines.join('\n').toUpperCase()
}

export function textPreview(bytes) {
  let text
  try { text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes) }
  catch { return null }
  return /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/u.test(text) ? null : text
}

export function byteCounts(bytes) {
  if (bytes.length!==512) return null
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  return Array.from({length:256},(_,i)=>view.getUint16(i*2,true))
}

export function documentPanel({get,tr,changed,status,run,save,limit}) {
  const seeds={
    histogram:'BANANA', caps:'Hello, NEX!\nПривет, мир!',
    stats:'One small file.\nДве строки.', tidy:'  NEX   \n  NEXUS OS\t\n', calc:'(8 - 1) * 6'
  }
  const encoder=new TextEncoder()
  const records=new WeakMap()
  const editor=get('docInput'),mode=get('docView'),cursor=get('binIndex')
  const chart=get('counts'),picker=get('docPicker'),output=get('docOutput')
  let record,owner,revision=0,result,decoded,counts
  const printable=v=>v>=33 && v<127 ? '  '+String.fromCharCode(v) : ''
  const size=()=>record.file ? record.file.length : encoder.encode(record.text).length

  function counter() {
    if (!record) return
    const n=size()
    get('docLength').textContent=n+' / '+limit+' '+tr('bytes')
    editor.setAttribute('aria-invalid',String(n>limit))
    get('docLength').toggleAttribute('data-over',n>limit)
  }

  function showInput() {
    editor.readOnly=Boolean(record.file)
    editor.value=record.file ? hexDump(record.file) : record.text
    editor.scrollTop=0
    get('docName').textContent=record.file ? record.name : tr('docText')
    counter()
  }

  function plot() {
    if (!counts || mode.value!=='counts') return
    const i=Number(cursor.value), max=Math.max(1,...counts)
    const label='0x'+i.toString(16).padStart(2,'0').toUpperCase()+printable(i)
    get('binLabel').textContent=label
    get('binValue').textContent=String(counts[i])
    cursor.setAttribute('aria-valuetext',label+', '+tr('occurrences')+' '+counts[i])
    const ctx=chart.getContext('2d')
    ctx.clearRect(0,0,chart.width,chart.height)
    ctx.fillStyle='#21334a'
    for(let n=0;n<5;n++) ctx.fillRect(0,n*48,768,1)
    ctx.fillStyle='#ffac6944'
    ctx.fillRect(i*3-2,0,7,192)
    counts.forEach((value,k)=>{
      if (!value) return
      ctx.fillStyle=k===i ? '#ffac69' : k>=32 && k<127 ? '#72e0af' : '#92c7ff'
      const h=Math.max(3,Math.round(184*value/max))
      ctx.fillRect(k*3,192-h,3,h)
    })
    ctx.fillStyle='#ffcc99'
    ctx.fillRect(i*3-2,189,7,4)
  }

  function draw() {
    const bars=Boolean(result && counts && mode.value==='counts')
    get('countPlot').hidden=!bars
    output.hidden=bars
    output.toggleAttribute('data-hex',Boolean(result && mode.value==='hex'))
    get('docResultLength').textContent=result ? result.length+' '+tr('bytes') : ''
    get('docSave').disabled=mode.disabled=!result
    if (bars) {
      output.textContent=''
      plot()
    } else {
      output.textContent=!result ? tr('docReady') : !result.length ? tr('docEmpty')
        : mode.value==='text' ? decoded : hexDump(result)
    }
  }

  function invalidate() {
    result=decoded=counts=null
    if (record) draw()
    else output.textContent=''
    chart.getContext('2d').clearRect(0,0,chart.width,chart.height)
    get('binLabel').textContent=get('binValue').textContent=''
    cursor.removeAttribute('aria-valuetext')
    cursor.value='0'
  }

  function attach(draft,id,reset) {
    revision++
    owner=draft
    if (reset) records.delete(draft)
    if (Object.hasOwn(seeds,id) && !records.has(draft)) {
      records.set(draft,{text:seeds[id],original:seeds[id]})
    }
    record=records.get(draft)
    get('documents').hidden=!record
    if (record) showInput()
    else editor.value=get('docName').textContent=get('docLength').textContent=''
    invalidate()
  }

  function present(data,automaticCounts) {
    if (data.mode!=='filter') {get('documents').hidden=true;return}
    if (!record) {
      record={text:'',original:''}
      records.set(owner,record)
      showInput()
    }
    get('documents').hidden=false
    result=data.result
    decoded=result && textPreview(result)
    counts=result && byteCounts(result)
    get('viewText').disabled=decoded==null
    get('viewCounts').disabled=!counts
    mode.value=counts && automaticCounts ? 'counts' : decoded!=null ? 'text' : 'hex'
    if (counts) cursor.value=String(counts.indexOf(Math.max(...counts)))
    draw()
    output.scrollTop=0
  }

  function modify() {
    revision++
    counter()
    changed()
    if (size()>limit) status('docLimit','error')
  }

  editor.oninput=()=>{
    if (!record || record.file) return
    record.text=editor.value
    modify()
  }
  editor.onpaste=e=>{
    const text=e.clipboardData?.getData('text/plain')
    if (!editor.readOnly && text && editor.value.length+text.replace(/\r\n?/g,'\n').length-
          (editor.selectionEnd-editor.selectionStart)>editor.maxLength) {
      e.preventDefault()
      status('docLimit','error')
    }
  }
  get('docClear').onclick=()=>{
    record.text=''
    record.file=record.name=null
    showInput()
    modify()
    editor.focus()
  }
  get('docLoad').onclick=()=>picker.click()
  picker.onchange=async()=>{
    const file=picker.files[0]
    picker.value=''
    if (!file || !record) return
    const request=++revision
    if (file.size>limit) return status('docLimit','error')
    try {
      const bytes=new Uint8Array(await file.arrayBuffer())
      if (request!==revision) return
      if (bytes.length!==file.size) throw Error()
      record.file=bytes
      record.name=file.name.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/gu,'').trim().slice(0,96) || 'input.bin'
      showInput()
      modify()
    } catch { if (request===revision) status('docReadError','error') }
  }
  get('docRun').onclick=run
  get('docSave').onclick=()=>{
    if (result) save(result,decoded==null || mode.value==='counts' ? 'bin' : 'txt')
  }
  mode.onchange=()=>{draw();output.scrollTop=0}
  cursor.oninput=plot
  chart.onclick=e=>{
    const r=chart.getBoundingClientRect()
    cursor.value=String(Math.max(0,Math.min(255,Math.floor((e.clientX-r.left)*256/r.width))))
    plot()
  }

  return {
    attach,present,invalidate,
    get dirty() {return Boolean(record && (record.file || record.text!==record.original))},
    get visible() {return !get('documents').hidden},
    get tooLarge() {return Boolean(record && size()>limit)},
    get bytes() {return record ? record.file ?? encoder.encode(record.text) : undefined},
    localize() {
      if (!record) return
      if (!record.file) get('docName').textContent=tr('docText')
      counter()
      draw()
    }
  }
}
