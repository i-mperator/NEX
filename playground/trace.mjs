// Static playback. A user can move in either direction without executing
// the program again. Only the focused event and its neighbors need DOM nodes.
export function traceFrame(report,index) {
  const {steps,sites}=report
  const row=steps[index],site=sites[row.site]
  const path=[]
  for (let i=0;i<=index;i++) {
    const event=steps[i]
    path[event.depth]=sites[event.site].fn
  }
  path.length=row.depth+1
  let caller=-1
  if (row.depth>0) {
    for (let i=index+1;i<steps.length;i++) if (steps[i].depth<row.depth) {caller=i;break}
  }
  return {row,site,path,caller}
}

export function traceLabel(site,row) {
  const suffix=row.value===undefined ? '' : ' = '+row.value
  if (row.trap) {
    if (row.length) return 'index '+row.index+' ≥ '+row.length
    if (row.capacity) return row.offset+' + '+row.width+' > '+row.capacity
    return 'trap · '+site.op
  }
  if (site.op==='call') return site.fn+'(…)'
  if (site.op==='return') return 'return '+row.value
  if (site.op==='param' || site.op==='set') return site.name+suffix
  if (site.op==='let') return 'let '+site.name+suffix
  if (site.op==='for') return 'for '+site.name+' = '+row.index+' → '+row.value
  if (site.op==='discard') return site.fn+' · '+row.value
  if (site.op==='storeField') return site.fn+' · write'
  return site.op+(site.name?' '+site.name:'')+suffix
}

export function tracePanel({get,tr,resolve,jump}) {
  const dialog=get('history'),seek=get('traceCursor'),list=get('stepList')
  const excerpt=get('traceSource'),summary=get('traceResult')
  let report,index,frame,target
  const span=s=>{
    const node=document.createElement('span')
    node.textContent=s
    return node
  }
  function showSource({file,line,column}) {
    const source=resolve(file)
    target=source.target
    get('traceJump').hidden=!target
    get('traceFile').textContent=file+':'+line+':'+column
    const lines=source.text.split('\n')
    excerpt.replaceChildren()
    const first=Math.max(1,Math.min(line-2,lines.length-4))
    for (let i=first;i<first+5 && i<=lines.length;i++) {
      const row=document.createElement('code')
      row.append(span(String(i)))
      const text=lines[i-1]
      if (i===line) {
        row.dataset.active=''
        const start=[...text].slice(0,column-1).join('').length
        const part=text.slice(start)
        const token=part.match(/^[a-zA-Z_]\w*/)?.[0] || ''
        const mark=document.createElement('mark')
        mark.textContent=token
        row.append(text.slice(0,start),mark,part.slice(token.length))
      } else row.append(text)
      excerpt.append(row)
    }
    const active=excerpt.querySelector('mark')
    excerpt.scrollLeft=0
    if (active) {
      const delta=active.getBoundingClientRect().left-excerpt.getBoundingClientRect().left
      if (delta>excerpt.clientWidth-65) excerpt.scrollLeft=delta-65
    }
  }
  function showList() {
    // Reuse the buttons so keyboard focus survives a change of position.
    const count=Math.min(report.steps.length,6)
    const start=Math.max(0,Math.min(index-2,report.steps.length-count))
    list.start=start+1
    for (let i=0;i<count;i++) {
      const k=start+i,row=report.steps[k],site=report.sites[row.site]
      if (!list.children[i]) {
        const li=document.createElement('li'),button=document.createElement('button')
        button.onclick=()=>show(Number(button.dataset.index))
        li.append(button)
        list.append(li)
      }
      const button=list.children[i].firstChild
      button.dataset.index=k
      button.setAttribute('aria-current',k===index?'step':'false')
      const label=traceLabel(site,row)
      button.replaceChildren(span(String(k+1)),span(label))
      button.title=site.file+':'+site.line+' · '+label
    }
  }
  function show(at) {
    index=Math.max(0,Math.min(at,report.steps.length-1))
    frame=traceFrame(report,index)
    const {row,site,path,caller}=frame
    const label=traceLabel(site,row)
    const count=(index+1)+' / '+report.steps.length
    get('callPath').textContent=path.join(' → ')
    get('callPath').title=path.join(' → ')
    get('traceDepth').textContent=tr('traceDepth')+' '+path.length
    get('traceValue').textContent=label+(site.type && !row.trap ? '  ·  '+site.type : '')
    get('traceValue').toggleAttribute('data-trap',Boolean(row.trap))
    get('traceCount').textContent=count
    seek.value=String(index+1)
    seek.setAttribute('aria-valuetext',count+' · '+site.file+':'+site.line+' · '+label)
    get('traceOut').disabled=caller===-1
    get('traceHome').disabled=get('tracePrev').disabled=index===0
    get('traceEnd').disabled=get('traceNext').disabled=index===report.steps.length-1
    showSource(site)
    showList()
  }
  seek.oninput=()=>show(Number(seek.value)-1)
  get('tracePrev').onclick=()=>show(index-1)
  get('traceNext').onclick=()=>show(index+1)
  get('traceHome').onclick=()=>show(0)
  get('traceEnd').onclick=()=>show(report.steps.length-1)
  get('traceOut').onclick=()=>show(frame.caller)
  get('traceJump').onclick=()=>{
    const {line,column}=frame.site
    dialog.close()
    jump(target,line,column)
  }
  dialog.onclose=()=>{
    report=frame=target=null
    list.replaceChildren()
    excerpt.replaceChildren()
    for (const id of ['traceResult','traceFile','callPath','traceDepth','traceValue','traceCount'])
      get(id).textContent=''
    get('callPath').title=''
    seek.removeAttribute('aria-valuetext')
    seek.value='1'
  }
  return data=>{
    report=data
    summary.dataset.state=report.status
    summary.textContent=report.status==='limit' ? tr('traceLimit')
      : report.message ?? (report.profile==='filter' ? tr('docResult')+' · '+report.bytes+' '+tr('bytes')
          : tr('traceReturn')+' · '+report.value)
    seek.max=String(report.steps.length)
    dialog.showModal()
    show(report.status==='ok' ? 0 : report.steps.length-1)
    dialog.scrollTop=0
    seek.focus({preventScroll:true})
  }
}
