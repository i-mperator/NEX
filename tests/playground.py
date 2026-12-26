"""Run the built file with networking disabled. No development server required."""
from pathlib import Path
import os
import re
import subprocess
import tempfile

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


def open_page(browser, width, height, locale, **kwargs):
    page = browser.new_page(viewport={'width': width, 'height': height}, locale=locale,
                            offline=True, reduced_motion='reduce', **kwargs)
    page.set_default_timeout(6500)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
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
        mobile(browser)
    finally:
        browser.close()
assert not errors, errors
assert not requests, requests
print('PASS offline NEX Playground, draft recovery, worker limits, input, downloads and layouts')
