// UI strings deliberately stay separate from the compiler's diagnostics.
const strings={
  guide:['Guide','Справка'], open:['Open','Открыть'], export:['Export','Экспорт'],
  sample:['Program','Программа'], input:['Input','Ввод'], run:['Run','Запустить'], stop:['Stop','Стоп'],
  music:['Music','Музыка'], track:['Track','Мелодия'], volume:['Volume','Громкость'], bar:['Bar','Такт'],
  score:['Score','Партитура'], bars:['Go to bar','Перейти к такту'], roll:['Eight voices over sixteen steps','Восемь голосов на шестнадцати шагах'],
  orbit:['Orbit','Орбита'], polar:['North','Север'], rain:['Rain','Ливень'],
  useScore:['Use in scenes','Для сцен'], mine:['My score','Моя музыка'], toGarden:['Open Star Garden','Открыть сад'],
  copied:['Saved as “My score” for this tab. Choose a scene and press Music.',
          'В этой вкладке доступна «Моя музыка». Открой сцену и нажми «Музыка».'],
  scoreHint:['Choose a bar to see its 16 steps. Set BPM to 60–180, then run again.',
             'Выбери такт, чтобы увидеть его 16 шагов. Для смены темпа введи 60–180 и запусти снова.'],
  soundHelp:['Music starts only on request. In a live scene, choose one of the three tracks to send its voice levels to your program. In a score, pick a bar to seek. Editing, switching drafts and running again stop playback.',
             'Нажми «Музыка», чтобы включить звук. В сцене выбери мелодию, и программа получит уровни восьми голосов. В партитуре можно перейти к такту. При правке, смене примера и новом запуске музыка останавливается.'],
  scoreFile:['Note masks and tempo for NEXUS OS','Ноты и темп для NEXUS OS'],
  audioError:['Audio unavailable. Allow playback and try Music again.','Звук недоступен. Разреши воспроизведение и попробуй снова.'],
  source:['NEX source code','Исходный код NEX'], restore:['Restore','Вернуть'],
  preview:['Preview','Результат'], screen:['Program display','Экран программы'],
  pause:['Pause','Пауза'], resume:['Play','Пуск'], step:['Step','Шаг'], jump:['Go to error','К ошибке'],
  trace:['Trace','Шаги'], traceTitle:['Execution trace','Ход программы'],
  traceHelp:['Trace runs a scalar program or a document filter and records up to 2,048 steps. Use the slider to read the recording. Caller resumes after a nested call. Source opens the line in a draft. Built-in @ files are read-only.',
             'Кнопка «Шаги» запускает вычисление или фильтр и записывает до 2048 шагов. Листай запись ползунком. «Выше» переходит к следующей команде внешней функции. «К коду» открывает нужную строку. Модули @ доступны для чтения.'],
  traceReady:['Trace recorded.','Шаги записаны.'], traceStopped:['Trace stopped.','Запись остановлена.'],
  traceLimit:['Step limit reached. The result is unknown.','Достигнут предел шагов. Результат неизвестен.'],
  traceReturn:['Result','Результат'], traceStack:['Call stack','Стек вызовов'],
  traceDepth:['Depth','Глубина'], traceJump:['Source','К коду'], traceSource:['Source location','Строка программы'],
  traceSteps:['Steps','Шаги'], tracePrev:['Previous step','Предыдущий шаг'], traceNext:['Next step','Следующий шаг'],
  traceHome:['First','Начало'], traceEnd:['Last','Конец'], traceOut:['Caller','Выше'],
  touch:['Voice keys','Клавиши голосов'], voices:['Send a key from 1 to 8','Отправить клавишу от 1 до 8'],
  draft:['Current source including unsaved edits','Текущий текст со всеми изменениями'],
  module:['Compiled module for a compatible host','Модуль для совместимой среды'],
  generated:['Source for a C11 toolchain','Исходный код на C11'],
  close:['Close','Закрыть'], cancel:['Cancel','Отмена'], revert:['Restore the original text?','Вернуть исходный текст?'],
  discard:['This will discard changes to the current program, input and document.','Правки кода, параметры и документ этой программы будут сброшены.'],
  first:['Edit and run','Редактирование и запуск'],
  how:['Run compiles the last function. For a number or a boolean, enter comma-separated arguments in Input. Try root with 1764, or paste the example below and try 12.',
       'Запуск вызывает последнюю функцию. Для чисел и логических значений укажи аргументы через запятую. Попробуй root с 1764 или вставь пример ниже и введи 12.'],
  limits:['For graphics, end with pixel(x,y), draw or update + paint. Input sets the unsigned seed for live scenes. You can import the six bundled @ modules. The root file may use up to 8,192 UTF-8 bytes.',
          'Для графики заверши код функцией pixel(x,y), draw или парой update и paint. Для сцен ввод задаёт беззнаковое зерно. Доступны шесть модулей с @. Предел файла — 8192 байта UTF-8.'],
  keyboard:['Keyboard','Клавиатура'],
  shortcuts:['Ctrl/⌘ + Enter runs your draft. Focus a live screen for arrows, Space, Enter, R and keys 1–8. Step advances one frame. A paused scene also steps on input.',
             'Ctrl/⌘ + Enter запускает код. На экране сцены действуют стрелки, пробел, Enter, R и 1–8. «Шаг» показывает следующий кадр. На паузе ввод тоже делает один шаг.'],
  privacy:['Offline session','Автономный режим'],
  local:['Drafts stay in this tab until it closes. Export your source before leaving. Execution uses a time-limited worker. The preview has no file system or peer process. Only run trusted programs on a native host.',
         'Черновики живут в открытой вкладке. Сохрани код перед выходом. Время работы ограничено. В просмотре нет файловой системы и второго процесса. Запускай на компьютере только проверенный код.'],
  compile:['Compiling…','Компиляция…'], waiting:['Waiting for input','Ожидание ввода'],
  stale:['Previous output','Прошлый запуск'], stopped:['Stopped. Run to restart.','Остановлено. Нажми «Запустить» для перезапуска.'],
  edited:['Draft changed. Run to update the result.','Код или ввод изменён. Нажми «Запустить», чтобы обновить результат.'],
  filter:['Document filter','Фильтр'], histogram:['Byte counts','Гистограмма байтов'],
  caps:['Uppercase','Заглавные буквы'], tidy:['Trim line ends','Концы строк'],
  stats:['Text statistics','Объём текста'], calc:['Calculator','Калькулятор'],
  filterHint:['Edit the text or load up to 8,192 bytes. Apply to run the filter. Downloads keep the exact output bytes.',
              'Введи текст или выбери файл до 8192 байт. Нажми «Пуск». Сохраняются точные байты результата.'],
  filterHelp:['Try Byte counts with BANANA. Byte 0x41 occurs three times. The slider follows the chart from 00 to FF. Load data opens a file as read-only bytes. Clear returns to text. Each draft has its own input in this tab.',
              'Выбери «Гистограмма байтов». В BANANA байт 0x41 встречается три раза. Ползунок показывает частоту от 00 до FF. Кнопка «Файл» читает байты без изменений. «Очистить» возвращает ввод текста. У каждого черновика свой ввод.'],
  docText:['Input text','Исходный текст'], loadData:['Load data','Файл'], clearData:['Clear','Очистить'],
  applyFilter:['Apply','Пуск'], docResult:['Output','Результат'], viewText:['Text','Текст'],
  viewCounts:['Counts · u16','Частоты · u16'], saveData:['Save output','Сохранить результат'],
  binIndex:['Byte value','Значение байта'], occurrences:['Occurrences','Вхождений'],
  docLimit:['A document can be at most 8,192 bytes.','Документ должен занимать не больше 8192 байт.'],
  docReadError:['Cannot read the selected file.','Не удалось прочитать файл.'],
  docReady:['Apply to process this document.','Нажми «Пуск» для обработки документа.'],
  docEmpty:['The output is empty.','Пустой результат.'], argument:['Argument','Параметр'],
  live:['Live','Сцена'], raster:['Raster','Графика'], scalar:['Value','Значение'],
  idle:['Ready','Готово'], ok:['Compiled to WebAssembly','Собрано в WebAssembly'], done:['Program finished','Программа завершена'],
  paused:['Paused','Пауза'], timeout:['Time limit reached. Check the loops, then run again.','Время вышло. Проверь циклы и запусти снова.'],
  worker:['Could not start the worker. Use a current browser with WebAssembly enabled.','Не удалось запустить обработчик. Нужен современный браузер с WebAssembly.'],
  frame:['Frame','Кадр'], line:['Ln','Стр'], col:['Col','Стб'], bytes:['bytes','байт'],
  imported:['Opened as text. Review it before running.','Файл открыт как текст. Проверь код перед запуском.'],
  project:['Project','Проект'],
  main:['Quarter turn','Поворот на 90°'],
  projectOpen:['Project opened. Review the files, select an entry and press Run.',
               'Проект открыт. Проверь файлы, выбери главный и нажми «Запустить».'],
  projectError:['Choose up to 9 different .nex files with simple names (23 ASCII characters or fewer).',
                'Выбери до 9 разных файлов .nex. Используй простые имена до 23 символов латиницей.'],
  archiveError:['Choose a .nex.zip exported by NEX or the NEXUS Home tools. This file is damaged or unsupported.',
                'Выбери .nex.zip из NEX или утилиты Home. Файл повреждён или его формат не поддерживается.'],
  projectHelp:['Try Quarter turn. In Open, choose a .nex.zip archive or select several .nex files together. Imports see only this group and the built-in @ modules. Choose a file in Program to edit it. Run the entry and export Project to save its source and local imports in a ZIP. Other files stay in the tab.',
               'Попробуй «Поворот на 90°». Через «Открыть» выбери архив .nex.zip или несколько файлов .nex. Видны только файлы из этой группы и встроенные модули с @. Переключайся между ними в списке «Программа». Запусти главный файл и выбери «Экспорт» → «Проект». В ZIP войдут он и его локальные импорты.'],
  fileError:['Open a UTF-8 .nex file of up to 8,192 bytes.','Открой файл .nex в UTF-8 объёмом до 8192 байт.'],
  empty:['Write a function or pick an example.','Напиши функцию или выбери пример.'],
  limit:['Source exceeds 8,192 UTF-8 bytes.','Исходник превышает 8192 байта UTF-8.'],
  exportFirst:['Run this draft to enable compiled formats.','Для экспорта сборки сначала запусти этот код.'],
  exportOk:['Generated code needs the matching host interface.','Для работы кода нужна совместимая среда.'],
  koi:['Koi Pond','Пруд кои'], drops:['Ripples','Волны'], dropKeys:['Drop water at one of eight points','Создать волну в одной из восьми точек'],
  pondLight:['Light','Свет'], pondRain:['Rain','Дождь'], pondReset:['Reset','Сброс'],
  koiHint:['Drag to make ripples · 1–8 to drop water · Space changes light · Enter toggles rain · R resets',
           'Веди пальцем или мышью по воде · 1–8 — капли · Пробел — свет · Enter — дождь · R — сброс'],
  relay:['Relay','Реле'], stages:['Levels','Уровни'], chooseLevel:['Choose a level from 1 to 8','Выбрать уровень от 1 до 8'],
  relayHint:['Light all cells. Tap to flip a row and column. Arrows + Space to play · Enter hints · Ctrl/⌘ Z undoes · R resets',
             'Зажги всё поле. Касание меняет ряд и столбец. Стрелки и пробел — ход · Enter — подсказка · Ctrl/⌘ Z — отмена · R — сброс'],
  garden:['Star Garden','Звёздный сад'], eclipse:['Eclipse','Затмение'], lens:['Light rings','Кольца света'],
  compass:['Compass','Компас'], root:['Square root','Квадратный корень'], fib:['Fibonacci','Фибоначчи'], lantern:['Lantern','Фонарь'],
  gardenHint:['Click to plant · 1–8 to select · ↑ ↓ to grow or trim · Space to change sky · R to reset',
              'Щелчок — посадить · 1–8 — выбрать · ↑ ↓ — высота · Пробел — небо · R — сброс'],
  liveHint:['Focus the screen for arrows, Space, Enter, R and 1–8. Input sets the seed.',
            'Выбери экран для управления стрелками, пробелом, Enter, R и 1–8. Ввод задаёт зерно.'],
  rasterHint:['Change the pixel function and run again. Save the result with PNG.',
              'Измени функцию pixel и запусти снова. Кадр можно сохранить в PNG.'],
  scalarHint:['Edit the input and run again. Separate multiple arguments with commas.',
              'Измени ввод и запусти снова. Несколько аргументов разделяй запятыми.']
}

const $=id=>document.getElementById(id)
const source=$('source'),input=$('input'),sample=$('sample'),screenCanvas=$('screen')
const encoder=new TextEncoder()
let ru=navigator.language.startsWith('ru')
const tr=key=>strings[key][Number(ru)]
const drafts=new Map()
const defaults={garden:'0',koi:'0',relay:'0',root:'1764',main:'6',compass:'0b0110',lantern:'0b1111_0001',fib:'31',
  ...Object.fromEntries(songs.map(song=>[song.id,String(song.bpm)]))}
let active='',draft
function addDraft(id,name,text,arg='',group=null) {
  drafts.set(id,{name,group,original:text,source:text,initial:arg,input:arg,top:0,left:0,start:0,end:0})
  const option=new Option(Object.hasOwn(strings,id) ? tr(id) : name,id)
  if (group) {
    group.members.set(name,id)
    group.element.append(option)
  } else sample.add(option)
}
function groupLabel(index) {
  return index ? tr('project')+' '+index : tr('project')+' · '+tr('main')
}
function addGroup(index) {
  const element=document.createElement('optgroup')
  element.dataset.index=index
  element.label=groupLabel(index)
  sample.append(element)
  return {members:new Map(),element}
}
let demo
for (const [id,text] of Object.entries(samples)) {
  const grouped=id==='main' || id==='compass'
  if (grouped && !demo) demo=addGroup('')
  addDraft(id,id+'.nex',text,defaults[id],grouped ? demo : null)
}
let statusKey='idle',statusKind='ok',rawMessage='',locationHint=null
function status(key,kind='ok',message='') {
  statusKey=key
  statusKind=kind
  rawMessage=message
  $('status').parentElement.dataset.state=kind
  $('status').textContent=message || tr(key)
  const info=diagnostic(message)
  const target=info.file ? draft?.group?.members.get(info.file) : active
  locationHint=info.line && info.column && target ? {...info,target} : null
  $('jump').hidden=!locationHint
}

function moveEditor() {
  $('numbers').scrollTop=source.scrollTop
  $('highlight').style.transform='translate('+-source.scrollLeft+'px,'+-source.scrollTop+'px)'
}
function position() {
  const before=source.value.slice(0,source.selectionStart).split('\n')
  $('cursor').textContent=tr('line')+' '+before.length+'    '+tr('col')+' '+([...before.at(-1)].length+1)
}
function highlight() {
  const text=source.value
  const lines=1+(text.match(/\n/g)?.length || 0)
  $('numbers').textContent=Array.from({length:lines},(_,i)=>i+1).join('\n')
  const tokens=/\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\d\w*|[A-Za-z_]\w*/g
  const layer=document.createDocumentFragment()
  let at=0
  for (const match of text.matchAll(tokens)) {
    const [word]=match
    const end=match.index+word.length
    const type=word.startsWith('//') ? 'comment' : /^['"]/.test(word) ? 'str'
      : /^\d/.test(word) ? 'num' : /^(fn|let|const|struct|use|return|if|else|match|while|for|in|continue|break|true|false)$/.test(word) ? 'kw'
      : /^(buf|bool|[ui](8|16|32))$/.test(word) ? 'type'
      : text[end]==='(' || /^(sizeof|offsetof|countof)$/.test(word) ? 'func' : ''
    if (!type) continue
    layer.append(text.slice(at,match.index))
    const span=document.createElement('span')
    span.className=type
    span.textContent=word
    layer.append(span)
    at=end
  }
  layer.append(text.slice(at)+'\n')
  $('highlight').replaceChildren(layer)
  const n=encoder.encode(text).length
  $('size').textContent=n+' / 8192 '+tr('bytes')
  $('dirty').hidden=draft.source===draft.original && draft.input===draft.initial && !documents.dirty
  $('restore').disabled=$('dirty').hidden
  moveEditor()
  position()
}
source.addEventListener('scroll',moveEditor)
document.addEventListener('selectionchange',position)
$('jump').onclick=()=>{
  if (!locationHint) return
  const {target,line,column}=locationHint
  focusSource(target,line,column)
}
function focusSource(target,line,column,inspect=false) {
  if (target!==active) {
    const message=rawMessage
    selectDraft(target,false,inspect)
    if (!inspect) status('worker','error',message)
  }
  const lines=source.value.split('\n')
  const i=Math.min(line-1,lines.length-1)
  const start=lines.slice(0,i).reduce((p,line)=>p+line.length+1,0)
  const at=start+[...lines[i]].slice(0,column-1).join('').length
  source.focus()
  source.setSelectionRange(at,at+(source.value.codePointAt(at)>65535 ? 2 : 1))
  source.scrollTop=(i-3)*parseFloat(getComputedStyle(source).lineHeight)
  source.scrollLeft=Math.max(0,(at-start-6)*parseFloat(getComputedStyle(source).fontSize)*.6)
  moveEditor()
}

let worker=null,timer,deadline,busy=false,building=false,recording=false
let built=null,shown=null,paused=false,waiting=false,events=0,held=0,hasInput=false
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const blobURL=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}))
const context=screenCanvas.getContext('2d',{alpha:false})
const audio=musicPanel({get:$,tr,mixer,table,patterns:songPatterns,failed:()=>status('audioError','error')})
let imageData
const documents=documentPanel({
  get:$,tr,changed:editDraft,status,limit:DOCUMENT_SIZE,
  run:()=>$('run').click(),
  save:(bytes,ext)=>download(new Blob([bytes],{type:'application/octet-stream'}),stem()+'-result.'+ext)
})
const showTrace=tracePanel({
  get:$,tr,
  resolve(file) {
    if (file===draft.name) return {text:draft.source,target:active}
    const target=draft.group?.members.get(file)
    if (target) return {text:drafts.get(target).source,target}
    const module=library.find(([name])=>name===file)
    return {text:module?.[1] || '',target:null}
  },
  jump:(...args)=>focusSource(...args,true)
})
const canPlay=()=>Boolean(worker && built?.mode==='live')
function controls() {
  const live=canPlay()
  $('pause').disabled=$('step').disabled=!live
  $('pause').querySelector('span').textContent=tr(paused?'resume':'pause')
  $('pause').querySelector('use').setAttribute('href',paused?'#runIcon':'#pauseIcon')
  const runLabel=tr(building?'stop':'run')
  $('run').querySelector('span').textContent=runLabel
  $('mobileRun').setAttribute('aria-label',runLabel)
  $('controls').hidden=shown?.mode!=='live'
  $('transport').hidden=documents.visible || shown?.mode==='score' || shown?.mode==='scalar'
  $('docRun').textContent=tr(building?'stop':'applyFilter')
  $('trace').hidden=building || Boolean(built && !['scalar','filter'].includes(built.mode))
  input.disabled=built?.mode==='filter' && !built.argument
  $('scoreActions').hidden=!built?.track
  if (!built?.track) $('toGarden').hidden=true
  $('inputLabel').textContent=shown?.mode==='score' ? 'BPM' : tr(documents.visible?'argument':'input')
  for (const button of $('voices').children) button.disabled=!live
  $('png').disabled=!(built && shown?.picture)
  $('mode').toggleAttribute('data-stale',Boolean(shown && !built))
  $('mode').textContent=!shown ? '' : !built ? tr('stale') : tr(shown.mode)+
    (shown.width ? '  ·  '+shown.width+' × '+shown.height : '')
  const example=shown?.mode==='live' && draft.source===draft.original && ['garden','relay','koi'].includes(active)
  const relay=example && active==='relay', pond=example && active==='koi'
  $('pond').hidden=!pond
  for (const button of $('pond').children) button.disabled=!live
  $('hint').textContent=documents.visible ? tr('filterHint') : shown ? tr((example ? active : shown.mode)+'Hint') : ''
  $('buttonLabel').textContent=tr(relay?'stages':pond?'drops':'touch')
  $('voices').setAttribute('aria-label',tr(relay?'chooseLevel':pond?'dropKeys':'voices'))
  $('signature').textContent=shown?.signature ?? ''
  screenCanvas.toggleAttribute('data-live',live)
  screenCanvas.tabIndex=live ? 0 : -1
  frameLabel()
}
function frameLabel() {
  $('frame').textContent=shown?.mode==='live' ? tr('frame')+' '+shown.frame : ''
}
function paint(pixels,inks) {
  if (screenCanvas.width!==shown.width || screenCanvas.height!==shown.height) {
    screenCanvas.width=shown.width
    screenCanvas.height=shown.height
    imageData=null
  }
  imageData??=context.createImageData(shown.width,shown.height)
  const data=imageData.data
  for (let i=0;i<pixels.length;i++) {
    const n=pixels[i],off=i*4
    if (inks && n<16) {
      const color=inks[n]
      data[off]=color>>>16
      data[off+1]=(color>>>8)&255
      data[off+2]=color&255
    } else {
      const color=palette[n]
      data[off]=color[0]
      data[off+1]=color[1]
      data[off+2]=color[2]
    }
    data[off+3]=255
  }
  context.putImageData(imageData,0,0)
  shown.picture=true
}

function dispose() {
  clearTimeout(timer)
  clearTimeout(deadline)
  worker?.terminate()
  worker=null
  building=busy=hasInput=waiting=recording=false
  held=events=0
}
function fail(key,message='') {
  if (!recording) built=null
  audio.close()
  dispose()
  controls()
  status(key,'error',message)
}
function request(payload) {
  busy=true
  deadline=setTimeout(()=>fail('timeout'),building ? 2500 : 1200)
  worker.postMessage(payload)
}
function next() {
  clearTimeout(timer)
  if (busy || !canPlay() || document.hidden) return
  request({type:'frame',events,held,music:audio.lights})
  hasInput=false
  events=0
}
function schedule() {
  clearTimeout(timer)
  if (busy || !canPlay() || document.hidden) return
  if (hasInput || (!paused && !waiting)) timer=setTimeout(next,hasInput ? 0 : 48)
}
function reportLive() {
  status(paused?'paused':waiting?'waiting':'ok')
}
function receive(data) {
  clearTimeout(deadline)
  busy=building=false
  if (data.error) return fail('worker',data.error)
  if (data.report) {
    dispose()
    controls()
    if (data.report.status==='ok') status('traceReady')
    else status('traceStopped','draft')
    showTrace(data.report)
    return
  }
  if (data.mode) {
    built={bytes:data.bytes,c:data.c,mode:data.mode,track:data.track,archive:data.archive,argument:data.argument}
    documents.present(data,active==='histogram' && draft.source===draft.original)
    shown={mode:data.mode,width:data.width,height:data.height,frame:0,signature:data.signature,picture:false}
    screenCanvas.hidden=documents.visible || data.mode==='scalar' || data.mode==='score'
    $('number').hidden=data.mode!=='scalar'
    $('score').hidden=data.mode!=='score'
    audio.open(data.mode,draft.name,data.track)
    if (data.mode==='scalar') {
      $('call').textContent=data.signature.split('(')[0]+'('+input.value.trim()+')'
      $('value').textContent=String(data.value)
      $('hex').textContent=typeof data.value==='boolean' ? 'bool' :
        '0x'+(data.value>>>0).toString(16).padStart(8,'0').toUpperCase()
    }
    if (!data.pixels && !screenCanvas.hidden) context.clearRect(0,0,screenCanvas.width,screenCanvas.height)
  }
  if (data.pixels) paint(data.pixels,data.inks)
  if (data.frame!=null) shown.frame=data.frame
  const changed=waiting!==Boolean(data.waiting)
  waiting=Boolean(data.waiting)
  if (data.done || shown.mode!=='live') {
    dispose()
    status(data.mode==='filter' && !data.result ? 'docReady' : data.done?'done':'ok')
    controls()
    return
  }
  if (data.mode || changed) {
    controls()
    reportLive()
  } else frameLabel()
  schedule()
}
function runProgram(trace=false) {
  audio.close()
  dispose()
  recording=trace
  if (!recording) {
    built=null
    documents.invalidate()
  }
  paused=reduced.matches
  if (documents.visible && documents.tooLarge) return fail('docLimit')
  if (!draft.source.trim()) return fail('empty')
  if (encoder.encode(draft.source).length>MODULE_BYTES) return fail('limit')
  building=true
  controls()
  status('compile','busy')
  try {
    const instance=worker=new Worker(blobURL)
    instance.onmessage=e=>{ if (instance===worker) receive(e.data) }
    instance.onerror=e=>{
      e.preventDefault()
      if (instance===worker) fail('worker')
    }
    const group=draft.group && {name:draft.name,modules:[...draft.group.members]
      .filter(([,id])=>id!==active).map(([name,id])=>[name,drafts.get(id).source])}
    const documentBytes=documents.visible ? documents.bytes : undefined
    request({type:recording?'trace':'run',source:draft.source,input:draft.input,library,group,documentBytes,name:draft.name})
  } catch { fail('worker') }
}
$('trace').onclick=()=>{if (!$('trace').hidden) runProgram(true)}
$('run').onclick=()=>{
  if (!building) return runProgram()
  dispose()
  controls()
  status('stopped','draft')
}
$('mobileRun').onclick=()=>{
  $('run').click()
  document.querySelector('.result').scrollIntoView({block:'start'})
}
$('pause').onclick=()=>{
  paused=!paused
  reportLive()
  controls()
  schedule()
}
$('step').onclick=()=>{
  paused=true
  hasInput=true
  controls()
  reportLive()
  schedule()
}
document.addEventListener('visibilitychange',()=>{
  if (document.hidden) {
    clearTimeout(timer)
    events=held=0
    hasInput=false
  } else schedule()
})
reduced.addEventListener('change',()=>{
  if (reduced.matches && canPlay() && !paused) $('pause').click()
})

function send(bits) {
  if (!canPlay()) return
  events|=bits
  hasInput=true
  schedule()
}
$('light').onclick=()=>send(keys.action)
$('shower').onclick=()=>send(keys.enter)
$('restart').onclick=()=>send(keys.reset)
function numberKey(i) {
  const button=$('voices').children[i]
  button.classList.add('lit')
  setTimeout(()=>button.classList.remove('lit'),180)
  send(keys.note|(i<<keys.noteShift))
}
for (let i=0;i<8;i++) {
  const button=document.createElement('button')
  button.textContent=String(i+1)
  button.onclick=()=>numberKey(i)
  $('voices').append(button)
}
const commands={ArrowLeft:keys.left,ArrowRight:keys.right,ArrowUp:keys.up,ArrowDown:keys.down,
  ' ':keys.action,Enter:keys.enter,r:keys.reset,R:keys.reset}
screenCanvas.onkeydown=e=>{
  if (!canPlay() || e.altKey) return
  if (e.ctrlKey || e.metaKey) {
    if (!e.shiftKey && e.key.toLowerCase()==='z') {
      e.preventDefault()
      if (!e.repeat) send(keys.undo)
    }
    return
  }
  if (/^[1-8]$/.test(e.key)) { e.preventDefault(); if (!e.repeat) numberKey(+e.key-1); return }
  const bit=commands[e.key]
  if (!bit) return
  e.preventDefault()
  if (e.repeat) return
  held|=bit&15
  send(bit)
}
screenCanvas.onkeyup=e=>{
  const bit=commands[e.key]&15
  if (held&bit) { held&=~bit; send(0) }
}
screenCanvas.onblur=()=>{ if (held) { held=0;send(0) } }
function point(e) {
  if (!canPlay() || !e.isPrimary) return
  const rect=screenCanvas.getBoundingClientRect()
  const x=Math.min(159,Math.max(0,Math.floor((e.clientX-rect.left)*160/rect.width)))
  const y=Math.min(95,Math.max(0,Math.floor((e.clientY-rect.top)*96/rect.height)))
  $('coord').textContent=x+', '+y
  const press=e.type==='pointerdown'
  if (press) {
    if (e.button!==0) return
    screenCanvas.focus({preventScroll:true})
    screenCanvas.setPointerCapture(e.pointerId)
  } else if (!screenCanvas.hasPointerCapture(e.pointerId)) return
  if (!press && events&keys.mouse && !(events&keys.drag)) return
  events&=~(keys.mouse|keys.drag|0xffff00)
  send(keys.mouse|(x<<8)|(y<<16)|(press?0:keys.drag))
}
screenCanvas.onpointerdown=screenCanvas.onpointermove=point
screenCanvas.onpointerleave=()=>{ $('coord').textContent='' }

function editDraft() {
  documents.invalidate()
  draft.source=source.value
  draft.input=input.value
  audio.close()
  dispose()
  built=null
  status('edited','draft')
  controls()
  highlight()
}
source.oninput=input.oninput=editDraft
source.onpaste=e=>{
  const pasted=e.clipboardData?.getData('text/plain')
  if (pasted && source.value.length+pasted.replace(/\r\n?/g,'\n').length-
      (source.selectionEnd-source.selectionStart)>source.maxLength) {
    e.preventDefault()
    status('limit','error')
  }
}
function selectDraft(id,reset=false,inspect=false) {
  if (draft) Object.assign(draft,{top:source.scrollTop,left:source.scrollLeft,
    start:source.selectionStart,end:source.selectionEnd})
  audio.close()
  dispose()
  shown=built=null
  paused=false
  draft=drafts.get(id)
  active=sample.value=id
  if (reset) Object.assign(draft,{source:draft.original,input:draft.initial,top:0,left:0,start:0,end:0})
  documents.attach(draft,id,reset)
  $('filename').textContent=draft.name
  source.value=draft.source
  input.value=draft.input
  source.setSelectionRange(draft.start,draft.end)
  source.scrollTop=draft.top
  source.scrollLeft=draft.left
  highlight()
  $('number').hidden=$('score').hidden=true
  screenCanvas.hidden=documents.visible
  context.clearRect(0,0,screenCanvas.width,screenCanvas.height)
  controls()
  if (inspect) status('traceSource','draft')
  else if (!Object.hasOwn(samples,id)) status(draft.group?'projectOpen':'imported','draft')
  else if (documents.dirty || draft.source!==draft.original || (draft.group && [...draft.group.members.values()]
    .some(key=>drafts.get(key).source!==drafts.get(key).original))) status('edited','draft')
  else runProgram()
}
sample.onchange=()=>selectDraft(sample.value)
$('open').onclick=()=>$('file').click()
let importCount=0,requestId=0
$('file').onchange=async()=>{
  const files=[...$('file').files]
  $('file').value=''
  if (!files.length) return
  const request=++requestId
  if (files.length>1) {
    const unique=new Set(files.map(f=>f.name.toLowerCase()))
    if (files.length>MAX_IMPORTS+1 || unique.size!==files.length || files.some(f=>!validModuleName(f.name,true)))
      return status('projectError','error')
  }
  const zipped=files.length===1 && files[0].name.endsWith('.nex.zip')
  try {
    let batch=[]
    if (zipped) {
      if (files[0].size>ARCHIVE_LIMIT) throw Error()
      const bytes=new Uint8Array(await files[0].arrayBuffer())
      if (request!==requestId) return
      batch=readSourceArchive(bytes)
    } else {
      for (const file of files) {
        if ((files.length>1 && !file.size) || file.size>MODULE_BYTES || !/\.nex$/i.test(file.name)) throw Error()
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
        if (request!==requestId) return
        if (text.includes('\0')) throw Error()
        const name=file.name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,120)
        batch.push({name,text})
      }
    }
    // Read the entire selection before registering a single draft. Never
    // resolve an import against earlier selections, even with the same name.
    const index=++importCount
    const group=zipped || batch.length>1 ? addGroup(index) : null
    const first='import-'+index
    batch.forEach(({name,text},i)=>addDraft(i ? first+'-'+i : first,name,text.replace(/\r\n?/g,'\n'),'',group))
    // Archive order preserves an explicit entry even when one dependency
    // happens to be called main.nex.
    selectDraft(zipped ? first : group?.members.get('main.nex') ?? first)
  } catch {
    if (request===requestId) status(zipped?'archiveError':'fileError','error')
  }
}

function download(blob,name) {
  const link=document.createElement('a')
  link.download=name
  link.href=URL.createObjectURL(blob)
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
function stem() {
  return draft.name.replace(/\.nex$/i,'').replace(/[^\p{L}\d._-]/gu,'_').slice(0,80) || 'program'
}
$('export').onclick=()=>{
  for (const button of document.querySelectorAll('[data-save]')) {
    button.hidden=(button.dataset.save==='nxm' && !built?.track) ||
      (button.dataset.save==='nex.zip' && !built?.archive)
    button.disabled=button.dataset.save!=='nex' && !built
  }
  $('archiveNames').textContent=built?.archive?.names.join(' · ') || ''
  $('exportHint').textContent=tr(built?'exportOk':'exportFirst')
  $('save').showModal()
}
for (const button of document.querySelectorAll('[data-save]')) button.onclick=()=>{
  const ext=button.dataset.save
  if (ext!=='nex' && !built) return
  const body=ext==='nex' ? draft.source : ext==='wasm' ? built.bytes :
    ext==='nxm' ? writeScore(built.track) : ext==='nex.zip' ? built.archive.bytes : built.c
  const type=ext==='wasm' ? 'application/wasm' : ext==='nex.zip' ? 'application/zip' : 'text/plain;charset=utf-8'
  download(new Blob([body],{type}),stem()+'.'+ext)
  $('save').close()
}
$('png').onclick=()=>{
  const name=stem()+(shown.frame ? '-'+shown.frame : '')+'.png'
  screenCanvas.toBlob(blob=>{ if (blob) download(blob,name) },'image/png')
}
$('useScore').onclick=()=>{
  if (!built?.track) return
  audio.remember(built.track)
  $('toGarden').hidden=active==='garden'
  status('copied')
}
$('toGarden').onclick=()=>{
  selectDraft('garden')
  sample.focus()
}
$('restore').onclick=()=>$('revert').showModal()
$('confirmRestore').onclick=()=>{
  $('revert').close()
  selectDraft(active,true)
}
$('guide').onclick=()=>$('help').showModal()
for (const button of document.querySelectorAll('[data-close]'))
  button.onclick=()=>button.closest('dialog').close()
function localize() {
  document.documentElement.lang=ru?'ru':'en'
  $('lang').lang=ru?'en':'ru'
  $('lang').textContent=ru?'EN':'RU'
  $('lang').setAttribute('aria-label',ru?'English':'Русский')
  for (const node of document.querySelectorAll('[data-i]')) node.textContent=tr(node.dataset.i)
  for (const node of document.querySelectorAll('[data-label]')) node.setAttribute('aria-label',tr(node.dataset.label))
  for (const option of sample.options) if (Object.hasOwn(samples,option.value)) option.textContent=tr(option.value)
  for (const group of sample.querySelectorAll('optgroup')) group.label=groupLabel(group.dataset.index)
  audio.localize()
  documents.localize()
  status(statusKey,statusKind,rawMessage)
  controls()
  if (draft) highlight()
}
$('lang').onclick=()=>{ ru=!ru;localize() }
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]')) return
  if ((e.ctrlKey || e.metaKey) && e.key==='Enter') {
    e.preventDefault()
    if (!e.repeat) $(e.shiftKey?'trace':'run').click()
  } else if (e.key==='Enter' && e.target===input) {
    e.preventDefault()
    if (!e.repeat) runProgram()
  }
})
localize()
selectDraft('garden')
