import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {readArt, ART_BYTES, animationGif} from '../core/animation.mjs'
import {readCard, writeCard, CARD_MAX} from '../core/card.mjs'
import {assertBytes} from './helpers/bytes.mjs'

// A four-frame NXA1 with one white pixel at a different location in each frame.
function drawing() {
  const art = new Uint8Array(ART_BYTES)
  art.set([78, 88, 65, 49, 32, 24, 4, 0])
  art.fill(255, 12, 15)
  for (let frame = 0; frame < 4; frame++) art[72 + frame * (32 * 24 + 1)] = 1
  return art
}

test('NXV1 retains a drawing, music and UTF-8 caption and rejects a corrupt byte', () => {
  const art = drawing()
  const track = {bpm: 120, pattern: Uint8Array.from({length: 256}, (_, i) => i % 8)}
  const encoded = writeCard(art, track, '✓'.repeat(48))
  assert.equal(encoded.length, CARD_MAX)
  const decoded = readCard(encoded)
  assertBytes(decoded.art, art, 'card data')
  assertBytes(decoded.track.pattern, track.pattern, 'note pattern')
  assert.equal(decoded.track.bpm, 120)
  assert.equal(decoded.caption, '✓'.repeat(48))
  encoded[90] ^= 1
  assert.throws(() => readCard(encoded), SyntaxError)
  assert.throws(() => writeCard(art, track, 'x'.repeat(49)), SyntaxError)
})

test('GIF CLI agrees with the encoder and rejects damaged drawings and overwrite attempts', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nex-media-'))
  try {
    const src = join(tmp, 'drawing.nxa'), dst = join(tmp, 'drawing.gif')
    const art = drawing()
    assert.equal(readArt(art).frames[3][3], 1)
    writeFileSync(src, art)
    const run = () => execFileSync('./nexc', [src, '-o', dst, '104'], {timeout: 5000, stdio: 'pipe'})
    run()
    const bytes = readFileSync(dst)
    assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a')
    assertBytes(bytes, animationGif(art, 104), 'GIF output')
    assert.throws(run)
    assertBytes(readFileSync(dst), bytes)
    rmSync(dst)
    art[72] = 16
    writeFileSync(src, art)
    assert.throws(run)
  } finally {
    rmSync(tmp, {recursive: true, force: true})
  }
})
