# Runtime profiles and NEXLIB

A profile specifies an entry point, available host calls and storage. A well-typed program can still fail profile validation. Consult the entry signature for the selected output.

## Filters

Implement `fn filter(src:buf, n:u32, dst:buf)->u32`, optionally with a fourth `u32` argument. The result is the number of bytes written. The host supplies separate 8,192-byte input and output buffers. Input length is measured in bytes. An oversized result is rejected.

- [caps.nex](../examples/caps.nex) changes the case of English and Russian UTF-8 letters.
- [stats.nex](../examples/stats.nex) counts text properties.
- [tidy.nex](../examples/tidy.nex) normalizes spacing.
- [calc.nex](../examples/calc.nex) evaluates arithmetic in a text filter.
- [histogram.nex](../examples/histogram.nex) counts all 256 byte values, including zero. It returns 512 bytes of little-endian `u16` counters in ascending byte order.

The [command line](cli.md#filter-a-document) and [Playground](playground.md#document-filters) share the Wasm binding in [core/filter.mjs](../core/filter.mjs). Each call starts with new linear memory. Input begins at offset 0, the zeroed output at 8,192. The binding returns exactly the prefix specified by the result length, including any embedded zeros. The in-process JavaScript API has no deadline of its own. Use it only for trusted, terminating programs.

## Paired programs

Run `./nexc examples/ask.nex --pair examples/reply.nex 7 11`. A worker executes each Wasm program. Each entry takes zero or one integer argument and returns a scalar integer. `send` and `recv_or` exchange one 32-bit word at a time. `peer` reports whether a partner is present. A broken or mismatched exchange is reported. The pair supervisor has a timeout. Do not rely on this mechanism to isolate untrusted native code.

## Raster and interactive drawing

[Raster validation](../core/raster.mjs) accepts `fn pixel(x:u32,y:u32)->u32`. The renderer uses the low byte of each result as an index into the 256-color palette in [profiles/raster.mjs](../profiles/raster.mjs). A frame is 320 × 192. The Linux backend emits the 15-byte P6 header and 184,320 bytes of RGB data.

The host raster profile limits source length to 6,000 characters and expanded expression cost to 512 per function. It rejects loops, record use, buffer operations and host effects. Its cost model counts helper bodies at their call sites. Run [lens.nex](../examples/lens.nex) and [eclipse.nex](../examples/eclipse.nex) as examples.

The interactive [live host](../core/live.mjs) supports two other arrangements.

| Entry points | Layout |
|---|---|
| `update(buf,keys,t[,seed[,held[,music]]])` and `paint(buf,x,y,t)` | A 4,096-byte state buffer with a per-pixel painting function |
| `draw(buf,keys,t[,seed[,held[,music]]])` | A 20,480-byte region with a 160 × 96 indexed canvas, palette space and 4,096 bytes of state starting at offset 16,384 |

All scalar arguments and results in these entries are `u32`. Interactive host functions include color updates, input waiting, note playback and document offers when the runtime provides the corresponding capability. See [surface.mjs](../core/surface.mjs) for event fields.

### Star Garden

[Garden](../examples/garden.nex) uses `draw` and four standard modules. Each flower grows in a 20-pixel lane. A click changes the height in that lane. Keys 1 through 8 light the flowers from left to right. Up and Down adjust the selected flower. Space switches the palette and R restores the starting layout. The eight three-bit music levels control the light independently. A silent player still animates the stems.

The first eight bytes of state hold target heights, the next eight hold current heights and the next eight hold light levels. The seed stores eight four-bit heights, lowest lane first. Zero selects the built-in arrangement. The [test](../tests/garden.mjs) drives this surface from Node.

## Scores, drawings and cards

`fn score(t:u32)->u32` or `fn score(t:u32,n:u32)->u32` produces a chord mask. The host samples 256 consecutive sixteenth-note positions and retains the low byte. The optional CLI argument to `-o song.wav` or `-o song.nxm` sets tempo. Try [orbit.nex](../examples/orbit.nex), [polar.nex](../examples/polar.nex) and [rain.nex](../examples/rain.nex).

| Format | Meaning |
|---|---|
| NXM1 and NXM2 | Text scores, one bar or multiple bars respectively. Valid tempos are 60–180 BPM. |
| WAV | Offline stereo PCM at 48 kHz, rendered using [dsp.nex](../profiles/dsp.nex). |
| NXA1 | Four 32 × 24 frames, a color table and a mode, with a fixed size of 3,144 bytes. Use `./nexc input.nxa -o output.gif`. |
| NXV1 | A drawing, a score, an optional caption and a CRC32. The card API lives in [card.mjs](../core/card.mjs). |

## Standard modules

| Module | Examples of exported helpers | Dependency |
|---|---|---|
| [math](../nexlib/math.nex) | `isqrt`, `magnitude`, `sin256`, `cos256` | None |
| [canvas](../nexlib/canvas.nex) | `clear`, `rect`, `dot`, `tint` | math |
| [shapes](../nexlib/shapes.nex) | `line`, `disc`, `ring` | canvas |
| [digits](../nexlib/digits.nex) | `digit`, `number` | canvas |
| [input](../nexlib/input.nex) | `pressed`, `mouse_x`, `mouse_y` | None |
| [notes](../nexlib/notes.nex) | `beat`, `level`, `note_key` | None |

Use `use "@shapes.nex";` to import the shapes module and its dependencies. Inspect [the library suite](../tests/library.mjs) for clipped coordinates, number rendering, integer boundaries and event fields.
