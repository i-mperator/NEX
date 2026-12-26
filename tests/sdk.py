"""Verify the shipped bytes, then use an extracted SDK away from the source tree."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile
from zipfile import ZIP_STORED, ZipFile

archive = Path('build/nex-sdk.zip')
first = archive.read_bytes()
subprocess.run(['python3', 'tools/sdk.py', 'pack'], check=True, timeout=15)
assert archive.read_bytes() == first, 'SDK ZIP changed between builds'
manifest = json.loads(Path('sdk.json').read_bytes())
files = manifest['files']
expected = {'nex-sdk/sdk.json'} | {'nex-sdk/' + name for name in files}
assert len([f for f in files.values() if f['role'] == 'library']) == 6

with tempfile.TemporaryDirectory() as temp:
    root = Path(temp) / 'nex-sdk'
    with ZipFile(archive) as z:
        assert len(z.namelist()) == len(expected) and set(z.namelist()) == expected
        assert all('..' not in Path(n).parts and not Path(n).is_absolute() for n in z.namelist())
        assert z.getinfo('nex-sdk/nexc').external_attr >> 16 & 0o111
        assert z.read('nex-sdk/sdk.json') == Path('sdk.json').read_bytes()
        z.extractall(temp)
    for name, info in files.items():
        data = (root / name).read_bytes()
        assert len(data) == info['size'] and hashlib.sha256(data).hexdigest() == info['sha256'], name
    (root / 'nexc').chmod(0o755)

    def cli(*args):
        return subprocess.run([root / 'nexc', *args], cwd=temp, capture_output=True,
                              check=True, timeout=15).stdout

    summary = json.loads(cli(root / 'examples/root.nex', '--check', '--json'))
    assert summary['ok'] and summary['modules'] == ['@math.nex']
    assert cli(root / 'examples/root.nex', '--run', '1764') == b'42\n'
    traced = json.loads(cli(root / 'examples/main.nex', '--trace', '--json', '6'))
    assert traced['status'] == 'ok' and traced['value'] == 135
    assert {s['file'] for s in traced['sites']} == {'main.nex', 'compass.nex'}

    subprocess.run(['node', root/'tools/preview.mjs', root/'examples/koi.nex', 'koi.bin', '0', '12'],
                   cwd=temp, check=True, timeout=10)
    koi = (Path(temp)/'koi.bin').read_bytes()
    assert len(koi) == 320*192+48 and max(koi[:-48]) < 16
    assert len({koi[i:i+3] for i in range(len(koi)-48, len(koi), 3)}) == 16

    sample = Path(temp) / 'sample.txt'
    data = b'BANANA'
    sample.write_bytes(data)
    counts = cli(root / 'examples/histogram.nex', '--filter', sample)
    assert counts == b''.join(data.count(bytes([k])).to_bytes(2, 'little')
                              for k in range(256))

    entry = root / 'examples/main.nex'
    assert cli(entry, '--run', '9') == b'315\n'
    bundle = Path(temp) / 'turn.nex.zip'
    assert cli(entry, '--pack', bundle) == b'main.nex\ncompass.nex\n'
    assert cli(bundle, '--run', '3') == b'360\n'
    assert json.loads(cli(bundle, '--check', '--json'))['entry']['name'] == 'turn'
    with ZipFile(bundle) as z:
        assert z.namelist() == ['main.nex', 'compass.nex'] and z.testzip() is None
        for member in z.infolist():
            assert member.compress_type == ZIP_STORED
            assert member.date_time == (1980, 1, 1, 0, 0, 0)
            assert z.read(member) == (entry.parent / member.filename).read_bytes()

    for test in json.loads((root / 'fixtures/conformance.json').read_text()):
        cli(root / 'examples' / test['file'], '-o', 'program.wasm')
        script = """
        const spec = JSON.parse(process.argv[1])
        const mod = new WebAssembly.Module(require('node:fs').readFileSync('program.wasm'))
        const exported = new WebAssembly.Instance(mod).exports[spec.function]
        for (const [arg, expected] of spec.cases)
          require('node:assert/strict').equal(exported(arg) >>> 0, expected)
        """
        subprocess.run(['node', '-e', script, json.dumps(test)], cwd=temp, check=True, timeout=5)
    cli(root / 'examples/polar.nex', '-o', 'score.nxm')
    cli('score.nxm', '-o', 'audio.wav')
    with (Path(temp) / 'audio.wav').open('rb') as wave:
        assert wave.read(4) == b'RIFF'
    cli(root / 'examples/lens.nex', '-o', 'lens.elf')
    picture = subprocess.check_output(['./lens.elf'], cwd=temp, timeout=4)
    assert picture.startswith(b'P6\n320 192\n255\n') and len(picture) == 184335
    print('PASS extracted SDK, project ZIP, Wasm vectors, library imports, audio and raster output')
