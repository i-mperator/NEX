import assert from 'node:assert/strict'

// A deep structural diff of two full frames can consume more memory than the renderer.
export function assertBytes(actual, expected, label = 'bytes') {
  assert.equal(actual.length, expected.length, label + ' length')
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== expected[i]) {
      assert.fail(`${label} at byte ${i}: got ${actual[i]}, expected ${expected[i]}`)
    }
  }
}

export function assertP6(ppm, indices, palette) {
  const header = Buffer.from('P6\n320 192\n255\n')
  assert.equal(indices.length, 320 * 192, 'reference frame size')
  assert.equal(ppm.length, header.length + 3 * indices.length, 'P6 size')
  assertBytes(ppm.subarray(0, header.length), header, 'P6 header')
  let pos = header.length
  for (let i = 0; i < indices.length; i++) {
    const color = palette[indices[i]]
    for (let channel = 0; channel < 3; channel++, pos++) {
      if (ppm[pos] !== color[channel]) {
        assert.fail(`P6 at byte ${pos}, pixel ${i}, channel ${channel}: got ${ppm[pos]}, expected ${color[channel]}`)
      }
    }
  }
}
