"""Produce a content-addressed, deterministic NEX SDK from reviewed inputs."""
import argparse
import hashlib
import json
from pathlib import Path
from tempfile import NamedTemporaryFile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / 'sdk.json'
LIBRARIES = ('canvas', 'digits', 'input', 'math', 'notes', 'shapes')
CORE = ('animation', 'archive', 'card', 'channel', 'diagnostic', 'elf', 'emit', 'filter', 'frontend', 'live',
        'music', 'names', 'pair', 'pair-worker', 'project', 'raster', 'scalar', 'score', 'sound', 'surface', 'tones', 'trace')
TOOLS = ('check', 'music', 'preview', 'project', 'run', 'synth', 'track')
EXAMPLES = ('ask', 'calc', 'caps', 'compass', 'eclipse', 'fib', 'garden', 'histogram', 'koi', 'lantern', 'lens', 'main', 'orbit', 'polar',
            'rain', 'relay', 'reply', 'root', 'stats', 'tidy')


def collect():
    roles = {
        'cli': ['nexc'],
        'runtime': ['package.json', *(f'core/{n}.mjs' for n in CORE)],
        'profile': ['profiles/raster.mjs', 'profiles/dsp.nex'],
        'tool': [f'tools/{n}.mjs' for n in TOOLS],
        'library': [f'nexlib/{n}.nex' for n in LIBRARIES],
        'example': [f'examples/{n}.nex' for n in EXAMPLES],
        'fixture': ['fixtures/mixer.json', 'fixtures/conformance.json', 'fixtures/ranges.nex'],
        'documentation': ['LICENSE', 'docs/sdk.md'],
    }
    expected = set(roles['library'])
    actual = {f'nexlib/{p.name}' for p in (ROOT / 'nexlib').glob('*.nex')}
    if expected != actual:
        raise ValueError(f'Unexpected library set. Review {sorted(expected ^ actual)}')
    entries = {}
    payload = {}
    for kind, names in roles.items():
        for name in names:
            path = ROOT / name
            if (name in entries or path.resolve() != path or not path.is_file()
                    or not 0 < path.stat().st_size <= 1024 * 1024):
                raise ValueError(f'Invalid SDK input {name}')
            data = path.read_bytes()
            if kind == 'library' and (len(data) > 8192 or len(path.name) > 22):
                raise ValueError(f'Library exceeds module limits: {name}')
            entries[name] = dict(role=kind, size=len(data), sha256=hashlib.sha256(data).hexdigest())
            payload[name] = data
    manifest = dict(schema=1, version=json.loads(payload['package.json'])['version'], files=entries)
    raw = (json.dumps(manifest, indent=2, sort_keys=True) + '\n').encode()
    return raw, payload


def package(payload):
    dest = ROOT / 'build/nex-sdk.zip'
    dest.parent.mkdir(exist_ok=True)
    if dest.parent.resolve() != dest.parent:
        raise ValueError('Refusing to package through a linked build directory')
    with NamedTemporaryFile(dir=dest.parent, delete=False) as handle:
        tmp = Path(handle.name)
    try:
        with ZipFile(tmp, 'w') as archive:
            for name in sorted(payload):
                entry = ZipInfo('nex-sdk/' + name, (1980, 1, 1, 0, 0, 0))
                entry.create_system = 3
                entry.external_attr = (0o100755 if name == 'nexc' else 0o100644) << 16
                archive.writestr(entry, payload[name], compress_type=ZIP_DEFLATED)
        with ZipFile(tmp) as archive:
            if archive.testzip() is not None:
                raise ValueError('SDK archive verification failed')
        tmp.replace(dest)
    finally:
        tmp.unlink(missing_ok=True)
    print(f'{dest.name}  SHA-256 {hashlib.sha256(dest.read_bytes()).hexdigest()}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['refresh', 'check', 'pack'])
    action = parser.parse_args().action
    raw, payload = collect()
    if MANIFEST.is_symlink():
        raise ValueError('Expected sdk.json to be a regular file')
    if action == 'refresh':
        with NamedTemporaryFile(dir=ROOT, delete=False) as handle:
            tmp = Path(handle.name)
            handle.write(raw)
        try:
            tmp.chmod(0o644)
            tmp.replace(MANIFEST)
        finally:
            tmp.unlink(missing_ok=True)
    elif not MANIFEST.is_file() or MANIFEST.read_bytes() != raw:
        raise ValueError('Stale sdk.json. Review the change and run make refresh-sdk.')
    print(f'sdk.json  SHA-256 {hashlib.sha256(raw).hexdigest()}  ({len(payload)} inputs)')
    if action == 'pack':
        package({**payload, 'sdk.json': raw})


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit(f'SDK: {error}') from None
