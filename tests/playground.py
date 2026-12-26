"""Run the built file with networking disabled. No development server required."""
from pathlib import Path
import os
import re
import subprocess
import tempfile
import time
from zipfile import ZipFile

from playwright.sync_api import sync_playwright, expect

OUTPUT = Path('build/ui')
OUTPUT.mkdir(exist_ok=True)
URL = Path('build/nex-playground.html').resolve().as_uri()
AXE = Path('build/axe.js')
errors = []
requests = []


def check_page(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.evaluate("""() => [...document.querySelectorAll('button:not([hidden])')]
        .filter(b=>b.offsetWidth).every(b=>b.scrollWidth <= b.offsetWidth + 1)""")
    if AXE.exists():
        # Evaluate the test library through the browser driver. The offline
        # application keeps its restrictive script policy throughout the test.
        if not page.evaluate('typeof axe === "object"'):
            page.evaluate(AXE.read_text() + '\n;void 0')
        issues = page.evaluate("""async () => (await axe.run(document, {
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}
        })).violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary])])""")
        assert not issues, issues


def capture(page, name):
    page.screenshot(path=OUTPUT / (name + '.png'), full_page=True)


def open_page(browser, width, height, locale, audio=None, **kwargs):
    page = browser.new_page(viewport={'width': width, 'height': height}, locale=locale,
                            offline=True, reduced_motion='reduce', **kwargs)
    page.set_default_timeout(6500)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    if audio == 'denied':
        page.add_init_script("window.AudioContext=class { constructor(){throw Error('disabled')} }")
    elif audio == 'silent':
        page.add_init_script("""
        window.opens=0
        window.AudioContext=class extends window.AudioContext {
            constructor(options) {
                super({...options,sinkId:{type:'none'}})
                window.testAudio=this
                window.opens++
            }
            createBufferSource() {
                const node=super.createBufferSource()
                const start=node.start.bind(node)
                node.start=(at,offset)=>{node.seekOffset=offset; start(at,offset)}
                window.lastSource=node
                node.onended=()=>{node.hasEnded=true}
                return node
            }
        }
        """)
    page.goto(URL)
    expect(page.locator('#png')).to_be_enabled()
    return page


def download(page, ext, root):
    page.locator('#export').click()
    with page.expect_download() as waiting:
        page.locator('[data-save="'+ext+'"]').click()
    file = waiting.value
    path = root / file.suggested_filename
    file.save_as(path)
    return path


def desktop(browser):
    page = open_page(browser, 1440, 900, 'en-US')
    screen = page.locator('#screen')
    editor = page.locator('#source')
    status = page.locator('#status')
    args = page.locator('#input')
    pick = page.locator('#sample')
    run = page.locator('#run')
    expect(page.locator('#frame')).to_have_text('Frame 1')
    expect(page.locator('#pause')).to_have_text('Play')
    capture(page, 'desktop')
    assert page.locator('.status').evaluate('el=>el.getBoundingClientRect().bottom<=innerHeight')
    check_page(page)
    page.keyboard.press('Tab')
    expect(page.locator('#lang')).to_be_focused()
    assert page.evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'")
    before = screen.evaluate('c=>c.toDataURL()')
    screen.press('Space')
    expect(page.locator('#frame')).to_have_text('Frame 2')
    assert screen.evaluate('c=>c.toDataURL()') != before
    screen.click(position={'x': 65, 'y': 85})
    expect(page.locator('#frame')).to_have_text('Frame 3')
    page.locator('#step').click()
    expect(page.locator('#frame')).to_have_text('Frame 4')
    page.locator('#pause').click()
    expect(page.locator('#frame')).to_have_text(re.compile(r'^Frame ([6-9]|\d{2,})$'))
    page.locator('#pause').click()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        with page.expect_download() as waiting:
            page.locator('#png').click()
        waiting.value.save_as(root / 'frame.png')
        png = (root / 'frame.png').read_bytes()
        assert png[:8] == b'\x89PNG\r\n\x1a\n' and png[16:24] == b'\0\0\0\xa0\0\0\0\x60'
        pick.select_option('koi')
        expect(page.locator('#buttonLabel')).to_have_text('Ripples')
        expect(page.locator('#frame')).to_have_text('Frame 1')
        water = screen.evaluate('c=>c.toDataURL()')
        capture(page, 'koi')
        screen.press('Space')
        expect(page.locator('#frame')).to_have_text('Frame 2')
        assert screen.evaluate('c=>c.toDataURL()') != water
        page.locator('#shower').click()
        expect(page.locator('#frame')).to_have_text('Frame 3')
        page.locator('#restart').click()
        expect(page.locator('#frame')).to_have_text('Frame 4')
        assert screen.evaluate('c=>c.toDataURL()') == water
        assert download(page, 'nex', root).read_bytes() == Path('examples/koi.nex').read_bytes()
        check_page(page)
        pick.select_option('relay')
        expect(page.locator('#pond')).to_be_hidden()
        expect(page.locator('#buttonLabel')).to_have_text('Levels')
        expect(page.locator('#frame')).to_have_text('Frame 1')
        initial = screen.evaluate('c=>c.toDataURL()')
        capture(page, 'relay')
        screen.press('Space')
        expect(page.locator('#frame')).to_have_text('Frame 2')
        assert screen.evaluate('c=>c.toDataURL()') != initial
        screen.press('Control+z')
        expect(page.locator('#frame')).to_have_text('Frame 3')
        assert screen.evaluate('c=>c.toDataURL()') == initial
        page.locator('#voices button').last.click()
        expect(page.locator('#frame')).to_have_text('Frame 4')
        assert screen.evaluate('c=>c.toDataURL()') != initial
        check_page(page)
        pick.select_option('compass')
        expect(page.locator('#value')).to_have_text('45')
        args.fill('0b1001')
        args.press('Enter')
        expect(page.locator('#value')).to_have_text('225')
        pick.select_option('root')
        expect(page.locator('#value')).to_have_text('42')
        args.fill('1763')
        args.press('Enter')
        expect(page.locator('#value')).to_have_text('41')
        capture(page, 'scalar')
        check_page(page)
        wasm = download(page, 'wasm', root)
        cli = root / 'cli.wasm'
        subprocess.run(['./nexc', 'examples/root.nex', '-o', cli], check=True, timeout=5)
        assert wasm.read_bytes() == cli.read_bytes()
        assert download(page, 'nex', root).read_bytes() == Path('examples/root.nex').read_bytes()
        assert 'nex_run(' in download(page, 'c', root).read_text()
        bad = 'fn run(n:u32)->u32 {\n    return ghost;\n}'
        editor.fill(bad)
        editor.press('Control+Enter')
        expect(status).to_contain_text('unknown variable')
        capture(page, 'error')
        page.locator('#jump').click()
        expect(editor).to_be_focused()
        assert editor.evaluate('e=>e.selectionStart') == bad.index('ghost')
        page.locator('#export').click()
        expect(page.locator('[data-save=wasm]')).to_be_disabled()
        page.keyboard.press('Escape')
        pick.select_option('eclipse')
        expect(page.locator('#mode')).to_contain_text('320 × 192')
        pick.select_option('root')
        expect(editor).to_have_value(bad)
        expect(args).to_have_value('1763')
        page.locator('#restore').click()
        page.keyboard.press('Escape')
        expect(editor).to_have_value(bad)
        page.locator('#restore').click()
        page.locator('#confirmRestore').click()
        expect(page.locator('#value')).to_have_text('42')
        editor.fill('')
        run.click()
        expect(status).to_contain_text('Write a function')
        editor.fill('fn f(n:u32)->u32{while true {} return n;}')
        run.click()
        expect(status).to_have_text('Compiling…')
        run.click()
        expect(status).to_contain_text('Stopped')
        run.click()
        expect(status).to_contain_text('Time limit reached', timeout=5500)
        code = b'// </script><img src=x onerror=alert(1)>\nfn run()->u32{return 23;}'
        page.locator('#file').set_input_files({'name': 'safe.nex', 'mimeType': 'text/plain', 'buffer': code})
        expect(status).to_contain_text('Review')
        expect(page.locator('img')).to_have_count(0)
        expect(page.locator('#value')).not_to_be_visible()
        run.click()
        expect(page.locator('#value')).to_have_text('23')
        page.locator('#file').set_input_files({'name': 'bad.nex', 'mimeType': 'text/plain', 'buffer': b'\xff'})
        expect(status).to_contain_text('UTF-8')
        expect(editor).to_have_value(code.decode())
        editor.fill('fn draw(p:buf,k:u32,t:u32)->u32{write(p,20480,k);return 0;}')
        run.click()
        expect(page.locator('.status')).to_have_attribute('data-state', 'error')
        pick.select_option('garden')
        expect(page.locator('#png')).to_be_enabled()
    page.close()


def trace(browser):
    page = open_page(browser, 1440, 900, 'en-US')
    pick = page.locator('#sample')
    args = page.locator('#input')
    source = page.locator('#source')
    view = page.locator('#history')
    file = page.locator('#traceFile')
    step = page.locator('#traceCursor')
    value = page.locator('#traceValue')
    result = page.locator('#traceResult')
    trace = page.locator('#trace')
    pick.select_option('main')
    expect(page.locator('#value')).to_have_text('135')
    trace.click()
    expect(view).to_be_visible()
    expect(step).to_be_focused()
    expect(result).to_have_text('Result · 135')
    expect(file).to_have_text('main.nex:4:1')
    expect(page.locator('#tracePrev')).to_be_disabled()
    step.press('ArrowRight')
    step.press('ArrowRight')
    expect(file).to_have_text('compass.nex:4:1')
    expect(page.locator('#callPath')).to_have_text('turn → run')
    expect(page.locator('#traceSource mark')).to_have_text('fn')
    capture(page, 'trace')
    check_page(page)
    page.locator('#traceOut').click()
    expect(value).to_contain_text('let bearing = 45')
    expect(file).to_have_text('main.nex:5:5')
    page.locator('#traceEnd').click()
    expect(value).to_contain_text('return 135')
    expect(page.locator('#traceNext')).to_be_disabled()
    page.locator('#tracePrev').click()
    page.locator('#tracePrev').click()
    expect(value).to_contain_text('return 45')
    page.locator('#traceJump').click()
    expect(view).not_to_be_visible()
    expect(source).to_be_focused()
    expect(page.locator('#filename')).to_have_text('compass.nex')
    assert source.evaluate('e=>e.selectionStart') == source.input_value().index('return match')

    # A library can be inspected but cannot be edited or replaced from here.
    pick.select_option('root')
    expect(page.locator('#value')).to_have_text('42')
    page.keyboard.press('Control+Shift+Enter')
    expect(view).to_be_visible()
    step.press('ArrowRight')
    step.press('ArrowRight')
    expect(file).to_contain_text('@math.nex')
    expect(page.locator('#traceJump')).to_be_hidden()
    page.keyboard.press('Escape')
    expect(page.locator('#value')).to_have_text('42')

    # Stopping the recorded run neither creates an output nor overwrites the draft.
    source.fill('fn wait()->u32 {while true {}return 0;}')
    args.fill('')
    trace.click()
    expect(result).to_contain_text('Step limit reached')
    expect(page.locator('#traceCount')).to_have_text('2048 / 2048')
    assert page.locator('#stepList button').count() == 6
    step.press('Home')
    expect(page.locator('#traceCount')).to_have_text('1 / 2048')
    page.keyboard.press('Escape')
    expect(source).to_have_value('fn wait()->u32 {while true {}return 0;}')

    pick.select_option('histogram')
    expect(page.locator('#binLabel')).to_have_text('0x41 A')
    trace.click()
    expect(result).to_contain_text('512')
    page.keyboard.press('Escape')
    expect(page.locator('#docSave')).to_be_enabled()
    source.fill('struct Pair {values:[u16;2]}\n'
                'fn filter(a:buf,n:u32,b:buf,k:u32)->u32 {\n'
                '    let p:Pair=Pair(b,0);\n'
                '    p.values[k]=1;\n'
                '    return 2;\n}')
    args.fill('2')
    trace.click()
    expect(result).to_contain_text('Array index 2 outside length 2')
    expect(file).to_have_text('histogram.nex:4:5')
    expect(page.locator('#traceSource mark')).to_have_text('p')
    expect(page.locator('#docSave')).to_be_disabled()
    capture(page, 'trace-bounds')
    check_page(page)
    page.locator('#traceJump').click()
    assert source.evaluate('e=>e.selectionStart') == source.input_value().index('p.values')
    args.fill('1')
    page.locator('#docRun').click()
    expect(page.locator('#docSave')).to_be_enabled()
    expect(page.locator('#docInput')).to_have_value('BANANA')
    page.close()


def documents(browser):
    page = open_page(browser, 1440, 900, 'en-US')
    pick = page.locator('#sample')
    status = page.locator('#status')
    editor = page.locator('#docInput')
    result = page.locator('#docOutput')
    mode = page.locator('#docView')
    apply = page.locator('#docRun')
    save = page.locator('#docSave')
    picker = page.locator('#docPicker')

    def upload(name, data):
        picker.set_input_files({'name':name, 'mimeType':'application/octet-stream', 'buffer':data})

    def output(root):
        with page.expect_download() as waiting:
            save.click()
        path = root / waiting.value.suggested_filename
        waiting.value.save_as(path)
        return path.read_bytes()

    pick.select_option('histogram')
    expect(page.locator('#binLabel')).to_have_text('0x41 A')
    expect(page.locator('#binValue')).to_have_text('3')
    expect(editor).to_have_value('BANANA')
    expect(page.locator('#docResultLength')).to_have_text('512 bytes')
    page.locator('#binIndex').press('ArrowRight')
    expect(page.locator('#binLabel')).to_have_text('0x42 B')
    expect(page.locator('#binValue')).to_have_text('1')
    capture(page, 'counts')
    check_page(page)
    mode.select_option('hex')
    expect(result).to_contain_text('0080  00 00 03 00 01 00')
    mode.select_option('counts')
    data = bytes(range(256))*32
    upload('all.bin',data)
    expect(editor).to_have_attribute('readonly','')
    expect(page.locator('#docName')).to_have_text('all.bin')
    expect(page.locator('#docLength')).to_have_text('8192 / 8192 bytes')
    expect(save).to_be_disabled()
    apply.click()
    expect(page.locator('#binValue')).to_have_text('32')
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root/'input.bin').write_bytes(data)
        expected = subprocess.check_output(['./nexc', 'examples/histogram.nex',
                                            '--filter', root/'input.bin'], timeout=6)
        assert output(root) == expected == b'\x20\x00'*256
        upload('large.bin',data+b'x')
        expect(status).to_contain_text('8,192 bytes')
        expect(page.locator('#docName')).to_have_text('all.bin')
        pick.select_option('caps')
        expect(result).to_contain_text('ПРИВЕТ, МИР!')
        editor.fill('<img src=x> hello, ё!')
        expect(save).to_be_disabled()
        apply.click()
        expect(result).to_have_text('<IMG SRC=X> HELLO, Ё!')
        expect(result.locator('img')).to_have_count(0)
        assert output(root) == '<IMG SRC=X> HELLO, Ё!'.encode()
        editor.fill('я'*4097)
        apply.click()
        expect(status).to_contain_text('8,192 bytes')
        expect(save).to_be_disabled()
        page.locator('#docClear').click()
        apply.click()
        expect(result).to_have_text('The output is empty.')
        assert output(root) == b''
        pick.select_option('histogram')
        expect(page.locator('#docName')).to_have_text('all.bin')
        expect(save).to_be_disabled()
        page.locator('#restore').click()
        page.locator('#confirmRestore').click()
        expect(editor).to_have_value('BANANA')
        expect(page.locator('#binValue')).to_have_text('3')
        code = b'fn filter(a:buf,n:u32,b:buf,k:u32)->u32{copy(b,0,a,0,n);write(b,n,k);return n+1;}'
        page.locator('#file').set_input_files({'name':'test.nex','mimeType':'text/plain','buffer':code})
        expect(status).to_contain_text('Review')
        expect(page.locator('#documents')).to_be_hidden()
        page.locator('#run').click()
        expect(status).to_contain_text('Apply to process')
        expect(editor).to_have_value('')
        expect(save).to_be_disabled()
        page.locator('#input').fill('0xff')
        upload('mixed.dat',b'\0\x80\xff\r\n')
        expect(page.locator('#docName')).to_have_text('mixed.dat')
        apply.click()
        expect(result).to_contain_text('00 80 FF 0D 0A FF')
        assert output(root) == b'\0\x80\xff\r\n\xff'
        page.locator('#source').fill('fn filter(p:buf,n:u32,q:buf)->u32{while true{}return 0;}')
        apply.click()
        expect(status).to_contain_text('Time limit reached',timeout=5500)
        expect(save).to_be_disabled()
        expect(page.locator('#docName')).to_have_text('mixed.dat')
        # A document is separate from project members and compiled code.
        entry = b'use "size.nex"; fn filter(a:buf,n:u32,b:buf)->u32{copy(b,0,a,0,size(n));return n;}'
        helper = b'fn size(n:u32)->u32{return n;}'
        page.locator('#file').set_input_files([
            {'name':'main.nex', 'mimeType':'text/plain', 'buffer':entry},
            {'name':'size.nex', 'mimeType':'text/plain', 'buffer':helper},
        ])
        expect(status).to_contain_text('Project opened')
        page.locator('#run').click()
        expect(status).to_contain_text('Apply to process')
        expect(editor).to_have_value('')
        payload = b'only in the document\x00\xff'
        upload('local.bin',payload)
        expect(page.locator('#docName')).to_have_text('local.bin')
        apply.click()
        expect(save).to_be_enabled()
        assert output(root) == payload
        zipped = download(page, 'nex.zip', root)
        with ZipFile(zipped) as archive:
            assert archive.namelist() == ['main.nex', 'size.nex']
            assert archive.read('main.nex') == entry
            assert archive.read('size.nex') == helper
        assert payload not in zipped.read_bytes()
        (root/'payload.bin').write_bytes(payload)
        assert subprocess.check_output(['./nexc', zipped, '--filter', root/'payload.bin'],
                                       timeout=6) == payload
        pick.select_option('calc')
        expect(result).to_have_text('42')
        check_page(page)
    page.close()


def projects(browser):
    page = open_page(browser, 1280, 800, 'en-US')
    pick = page.locator('#sample')
    status = page.locator('#status')
    editor = page.locator('#source')
    args = page.locator('#input')
    importer = page.locator('#file')
    value = page.locator('#value')
    run = page.locator('#run')

    def source(name, data):
        return {'name': name, 'mimeType': 'text/plain', 'buffer': data}

    pick.select_option('main')
    expect(value).to_have_text('135')
    expect(editor).to_have_value(Path('examples/main.nex').read_text())
    page.locator('#export').click()
    expect(page.locator('#archiveNames')).to_have_text('main.nex · compass.nex')
    capture(page, 'project')
    check_page(page)
    page.keyboard.press('Escape')
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        demo = download(page, 'nex.zip', root)
        assert demo.name == 'main.nex.zip'
        cli = root / 'cli.nex.zip'
        subprocess.run(['./nexc', 'examples/main.nex', '--pack', cli], check=True, timeout=5)
        assert cli.read_bytes() == demo.read_bytes()

        # Open the entry second. A diagnostic must lead to the other draft.
        broken = b'fn sample(n:u32)->u32 {\n    return missing;\n}'
        main = source('main.nex', b'use "helper.nex"; fn run(n:u32)->u32{return sample(n);}')
        unused = source('scratch.nex', b'unrelated, intentionally incomplete')
        importer.set_input_files([source('helper.nex', broken), main, unused])
        expect(status).to_contain_text('Project opened')
        expect(page.locator('#filename')).to_have_text('main.nex')
        expect(value).not_to_be_visible()
        args.fill('6')
        run.click()
        expect(status).to_contain_text('helper.nex:2:12:')
        page.locator('#jump').click()
        expect(editor).to_be_focused()
        expect(page.locator('#filename')).to_have_text('helper.nex')
        assert editor.evaluate('e=>e.selectionStart') == broken.index(b'missing')
        fixed = 'fn sample(n:u32)->u32{return n+1;}'
        editor.fill(fixed)
        pick.select_option(label='main.nex')
        expect(args).to_have_value('6')
        run.click()
        expect(value).to_have_text('7')
        with ZipFile(download(page, 'nex.zip', root)) as archive:
            assert archive.namelist() == ['main.nex', 'helper.nex']
            assert archive.read('helper.nex') == fixed.encode()
            assert archive.read('main.nex') == main['buffer']

        # Unreadable batches must not install even their valid first file.
        count = pick.locator('option').count()
        for files, message in [
            ([main, source('MAIN.nex', b'// duplicate')], 'different'),
            ([main, source('@input.nex', b'// ROM')], 'different'),
            ([main, source('bad.nex', b'\xff')], 'UTF-8'),
            ([main, source('bad.nex', b'x' * 8193)], 'UTF-8'),
            ([main, source('bad.nex', b'\x00')], 'UTF-8')
        ]:
            run.click()
            expect(status).to_contain_text('Compiled')
            importer.set_input_files(files)
            expect(status).to_contain_text(message)
            expect(pick.locator('option')).to_have_count(count)
            expect(value).to_have_text('7')

        # Another selection cannot see helper.nex from the previous group.
        importer.set_input_files([main, unused])
        expect(status).to_contain_text('Project opened')
        args.fill('6')
        run.click()
        expect(status).to_contain_text('module unavailable: helper.nex')
        page.locator('#export').click()
        expect(page.locator('[data-save="nex.zip"]')).to_be_hidden()
        page.keyboard.press('Escape')

        # Open an archive whose entry is not main.nex. A sibling with that
        # name is just a dependency. Keep the entry first when re-exporting.
        entry = root / 'angle.nex'
        entry.write_text('use "main.nex"; fn turn(n:u32)->u32{return angle(n)+90;}')
        (root / 'main.nex').write_text('fn angle(n:u32)->u32{return n;}')
        packed = root / 'quarter.nex.zip'
        subprocess.run(['./nexc', entry, '--pack', packed], check=True, timeout=5)
        importer.set_input_files(packed)
        expect(status).to_contain_text('Project opened')
        expect(page.locator('#filename')).to_have_text('angle.nex')
        expect(value).not_to_be_visible()
        args.fill('45')
        run.click()
        expect(value).to_have_text('135')
        assert download(page, 'nex.zip', root).read_bytes() == packed.read_bytes()
        count = pick.locator('option').count()
        importer.set_input_files(source('bad.nex.zip', packed.read_bytes()[:-1]))
        expect(status).to_contain_text('damaged or unsupported')
        expect(pick.locator('option')).to_have_count(count)
        expect(editor).to_have_value(entry.read_text())
        expect(value).to_have_text('135')

    page.set_viewport_size({'width': 360, 'height': 780})
    page.locator('#lang').click()
    pick.select_option('main')
    expect(page.locator('#filename')).to_have_text('main.nex')
    expect(status).to_contain_text('WebAssembly')
    expect(value).to_have_text('135')
    page.locator('#export').click()
    expect(page.locator('[data-save="nex.zip"]')).to_contain_text('Проект')
    check_page(page)
    page.close()


def music(browser):
    page = open_page(browser, 1280, 850, 'en-US', audio='silent')
    pick = page.locator('#sample')
    listen = page.locator('#listen')
    volume = page.locator('#volume')
    editor = page.locator('#source')
    screen = page.locator('#screen')
    editor.fill('fn draw(p:buf,k:u32,t:u32,s:u32,h:u32,m:u32)->u32{write(p,0,m>0 ? 1 : 0);return 0;}')
    editor.press('Control+Enter')
    expect(listen).to_be_visible()
    before = screen.evaluate('c=>c.toDataURL()')
    page.locator('#track').select_option('polar')
    expect(page.locator('#speed')).to_have_text('76 BPM')
    assert page.evaluate('window.opens') == 0
    listen.click()
    expect(listen).to_have_attribute('aria-pressed', 'true', timeout=15000)
    start = page.evaluate('window.testAudio.currentTime')
    assert page.evaluate("""() => testAudio.state==='running' && testAudio.sinkId.type==='none'
        && lastSource.loop && lastSource.buffer.numberOfChannels===2
        && lastSource.buffer.getChannelData(0).some(sample=>Math.abs(sample)>0.001)""")
    # Advancing the paused preview proves the sixth argument reaches the worker.
    for _ in range(45):
        page.locator('#step').click()
        page.wait_for_timeout(60)
        if screen.evaluate('c=>c.toDataURL()') != before:
            break
    assert screen.evaluate('c=>c.toDataURL()') != before
    assert page.evaluate('window.testAudio.currentTime') > start
    expect(page.locator('#voices button[style]').first).to_be_visible()
    volume.press('Home')
    expect(page.locator('#percent')).to_have_text('0%')
    frame = page.locator('#frame').inner_text()
    page.locator('#step').click()
    expect(page.locator('#frame')).not_to_have_text(frame)
    assert screen.evaluate('c=>c.toDataURL()') == before
    assert page.evaluate("[...document.querySelectorAll('#voices button')].every(b=>!parseFloat(b.style.getPropertyValue('--level')))")
    volume.press('ArrowRight')
    page.locator('#track').select_option('rain')
    expect(page.locator('#speed')).to_have_text('128 BPM', timeout=15000)
    expect(listen).to_have_attribute('aria-pressed', 'true')
    pick.select_option('orbit')
    expect(page.locator('#score')).to_be_visible()
    expect(listen).to_have_attribute('aria-pressed', 'false')
    end = time.monotonic() + 3
    while not page.evaluate('window.lastSource.hasEnded') and time.monotonic() < end:
        page.wait_for_timeout(30)
    assert page.evaluate('window.lastSource.hasEnded && window.opens===1')
    expect(page.locator('#track')).to_be_hidden()
    expect(page.locator('#bar')).to_have_text('Bar 1 / 16')
    expect(page.locator('#roll i')).to_have_count(128)
    expect(page.locator('#roll i.now')).to_have_count(8)
    expect(page.locator('#roll i.on').first).to_be_visible()
    capture(page, 'score')
    check_page(page)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        exported = download(page, 'nxm', root)
        cli = root / 'cli.nxm'
        subprocess.run(['./nexc', 'examples/orbit.nex', '-o', cli], check=True, timeout=5)
        assert exported.name == 'orbit.nxm'
        assert cli.read_bytes() == exported.read_bytes()
    page.locator('#measure button').nth(8).click()
    expect(page.locator('#bar')).to_have_text('Bar 9 / 16')
    listen.click()
    expect(listen).to_have_attribute('aria-pressed', 'true', timeout=15000)
    expect(page.locator('#roll i').first).not_to_have_class(re.compile('now'))
    assert page.evaluate('window.lastSource.seekOffset') == (48000 * 15 // 104) * 128 / 48000
    listen.click()
    expect(listen).to_have_attribute('aria-pressed', 'false')
    page.locator('#input').fill('59')
    page.locator('#run').click()
    expect(page.locator('#status')).to_contain_text('60–180')
    expect(page.locator('#deck')).to_be_hidden()
    page.locator('#export').click()
    expect(page.locator('[data-save=nxm]')).to_be_hidden()
    page.keyboard.press('Escape')
    page.locator('#input').fill('160')
    page.locator('#run').click()
    expect(page.locator('#speed')).to_have_text('160 BPM')
    page.locator('#useScore').click()
    expect(page.locator('#status')).to_contain_text('My score')
    page.locator('#toGarden').click()
    # The scene still contains the edited probe. Return without running it.
    expect(page.locator('#status')).to_contain_text('Draft changed')
    expect(page.locator('#deck')).to_be_hidden()
    page.locator('#restore').click()
    page.locator('#confirmRestore').click()
    expect(page.locator('#track')).to_have_value('mine')
    expect(page.locator('#speed')).to_have_text('160 BPM')
    expect(listen).to_have_attribute('aria-pressed', 'false')
    assert page.evaluate('window.opens') == 1
    listen.click()
    expect(listen).to_have_attribute('aria-pressed', 'true', timeout=15000)
    assert page.evaluate('window.lastSource.buffer.length') == 48000 * 8 + (48000 * 15 // 160) * 256
    pick.select_option('orbit')
    expect(listen).to_have_attribute('aria-pressed', 'false')
    page.locator('#input').fill('120')
    pick.select_option('garden')
    expect(page.locator('#track option[value=mine]')).to_have_count(1)
    expect(page.locator('#speed')).to_have_text('160 BPM')
    page.close()

    denied = open_page(browser, 992, 750, 'ru-RU', audio='denied')
    denied.locator('#listen').click()
    expect(denied.locator('#status')).to_contain_text('Звук недоступен')
    expect(denied.locator('#listen')).to_have_attribute('aria-pressed', 'false')
    denied.locator('#step').click()
    expect(denied.locator('#frame')).to_have_text('Кадр 2')
    check_page(denied)
    denied.close()


def mobile(browser):
    page = open_page(browser, 390, 844, 'ru-RU', has_touch=True, is_mobile=True)
    expect(page.locator('#run')).to_contain_text('Запустить')
    capture(page, 'mobile')
    check_page(page)
    assert page.locator('.status').bounding_box()['y'] < page.locator('.source').bounding_box()['y']
    screen = page.locator('#screen')
    screen.tap(position={'x': 145, 'y': 54})
    expect(page.locator('#frame')).to_have_text('Кадр 2')
    page.locator('#voices button').last.tap()
    expect(page.locator('#frame')).to_have_text('Кадр 3')
    page.locator('#guide').tap()
    expect(page.locator('#help')).to_be_visible()
    page.locator('#help [data-close]').tap()
    page.locator('#sample').select_option('relay')
    expect(page.locator('#buttonLabel')).to_have_text('Уровни')
    bounds = screen.bounding_box()
    screen.tap(position={'x': bounds['width'] * 70 / 160, 'y': bounds['height'] * 38 / 96})
    expect(page.locator('#frame')).to_have_text('Кадр 2')
    capture(page, 'relay-mobile')
    check_page(page)
    page.locator('#sample').select_option('koi')
    expect(page.locator('#buttonLabel')).to_have_text('Волны')
    expect(page.locator('#frame')).to_have_text('Кадр 1')
    screen.tap(position={'x': 145, 'y': 54})
    expect(page.locator('#frame')).to_have_text('Кадр 2')
    page.locator('#light').tap()
    expect(page.locator('#frame')).to_have_text('Кадр 3')
    capture(page, 'koi-mobile')
    check_page(page)
    page.set_viewport_size({'width': 320, 'height': 720})
    check_page(page)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('#sample').select_option('histogram')
    expect(page.locator('#binValue')).to_have_text('3')
    page.locator('#docInput').fill('ёлка')
    page.locator('#docRun').tap()
    expect(page.locator('#docLength')).to_have_text('8 / 8192 байт')
    expect(page.locator('#binValue')).to_have_text('3')
    capture(page, 'counts-mobile')
    check_page(page)
    page.locator('#trace').tap()
    expect(page.locator('#traceTitle')).to_have_text('Ход программы')
    expect(page.locator('#history')).to_be_visible()
    page.locator('#traceEnd').tap()
    expect(page.locator('#traceValue')).to_contain_text('return 512')
    capture(page, 'trace-mobile')
    check_page(page)
    page.set_viewport_size({'width': 320, 'height': 720})
    check_page(page)
    page.locator('#history [data-close]').tap()
    expect(page.locator('#history')).not_to_be_visible()
    check_page(page)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.locator('#sample').select_option('rain')
    expect(page.locator('#bar')).to_have_text('Такт 1 / 16')
    page.locator('#measure button').last.tap()
    page.locator('#useScore').tap()
    expect(page.locator('#toGarden')).to_have_text('Открыть сад')
    expect(page.locator('#bar')).to_have_text('Такт 16 / 16')
    page.evaluate('window.scrollTo(0,0)')
    capture(page, 'score-mobile')
    check_page(page)
    page.set_viewport_size({'width': 320, 'height': 720})
    check_page(page)
    page.locator('#sample').select_option('garden')
    expect(page.locator('#png')).to_be_enabled()
    check_page(page)
    page.locator('#source').fill('fn run(n:u32)->u32{return n+11;}')
    page.locator('#mobileRun').tap()
    expect(page.locator('#value')).to_have_text('11')
    page.locator('#lang').tap()
    expect(page.locator('#run')).to_contain_text('Run')
    page.set_viewport_size({'width': 320, 'height': 720})
    check_page(page)
    page.close()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or p.chromium.executable_path)
    try:
        desktop(browser)
        documents(browser)
        trace(browser)
        projects(browser)
        mobile(browser)
        music(browser)
    finally:
        browser.close()
assert not errors, errors
assert not requests, requests
print('PASS offline NEX Playground, trace playback, document filters, project isolation, ZIP parity, draft recovery, worker limits, input, score export, Web Audio and layouts')
