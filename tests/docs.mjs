import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs'
import {dirname, join, relative, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'

const root = process.cwd()
const read = path => readFileSync(path, 'utf8')
const documents = ['.', 'docs', '.github'].flatMap(dir =>
  readdirSync(dir).filter(name => name.endsWith('.md')).map(name => join(dir, name)))

test('documentation links resolve in the source checkout', () => {
  for (const doc of documents) {
    for (const [, href] of read(doc).matchAll(/\]\(([^ )]+)\)/g)) {
      if (/^https:\/\//.test(href)) continue
      const [path, fragment] = href.split('#')
      const target = path ? resolve(dirname(doc), decodeURIComponent(path)) : resolve(doc)
      const local = relative(root, target)
      assert.ok(!local.startsWith('..') && !local.startsWith('build/') && existsSync(target),
        `${doc} links to missing or generated ${href}`)
      if (fragment) {
        const ids = [...read(target).matchAll(/^#{1,6}\s+(.+)$/gm)]
          .map(m => m[1].toLowerCase().replace(/[^\w -]/g, '').replaceAll(' ', '-'))
        assert.ok(ids.includes(fragment), `${doc} has an invalid fragment ${fragment}`)
      }
    }
  }
})

test('the README and language guide compile and return the documented results', () => {
  const snippets = ['README.md', 'docs/NEX.md'].flatMap(doc =>
    [...read(doc).matchAll(/```nex\n([\s\S]*?)```/g)].map(m => m[1]))
  assert.equal(snippets[0], read('examples/root.nex'))
  assert.equal(snippets.length, 6)
  const tmp = mkdtempSync(join(tmpdir(), 'nex-doc-'))
  try {
    for (const [i, source] of snippets.entries()) {
      const file = join(tmp, 'example.nex'), output = join(tmp, 'example.wasm')
      writeFileSync(file, source)
      execFileSync('./nexc', [file, '-o', output], {timeout: 5000})
      const functions = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(output))).exports
      if (i === 1) assert.equal(functions.sum(4), 6)
      else if (functions.sides) assert.deepEqual([0,1,2,3,4].map(functions.sides), [0,3,4,6,0])
      else if (functions.stride) assert.equal(functions.stride(), 5)
      else if (functions.peak) {
        const bytes = new Uint8Array(functions.$memory.buffer, 0, 8)
        bytes.set([0,4,0,0x34,0x12,5,0,0])
        assert.equal(functions.peak(0), 4660)
        assert.deepEqual([...bytes], [0,4,0,0x34,0x12,5,0,1])
      } else assert.equal(functions.run(1764), 42)
    }
  } finally {
    rmSync(tmp, {recursive: true, force: true})
  }
})
