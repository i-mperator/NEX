# NEX SDK

This is the host compiler and its portable inputs. On Linux x86-64 use Node.js 22 or 24, including the built-in WebAssembly runtime. Generating an object file also requires GCC or a compatible C11 compiler.

From the extracted `nex-sdk` directory, run the following commands. Use `node nexc` if the ZIP extractor discarded the executable bit.

```sh
node nexc examples/root.nex --check
node nexc examples/root.nex --run 1764
node nexc examples/root.nex -o root.wasm
node -e 'const fs=require("node:fs"), m=new WebAssembly.Module(fs.readFileSync("root.wasm"))
console.log(new WebAssembly.Instance(m).exports.run(1764))'
```

Both executions return `42`. This example imports `@math.nex` from the standard modules next to the compiler. Keep the directory layout intact.

Use `node nexc examples/main.nex --trace 6` to see `compass.nex` return `45` before the caller returns `135`. Add `--json` immediately after `--trace` for a machine-readable recording. Trace data can contain input values.

Use `node nexc examples/fib.nex -o fib.c` for C11. On Linux x86-64, `node nexc examples/lens.nex -o lens.elf` creates a raster program. Running `./lens.elf > lens.ppm` produces a 320 × 192 RGB image. Only execute programs from trusted sources.

Try a program with local and standard imports. The first command prints `135`. The second creates a new source ZIP for the Linux NEXUS OS launcher, which accepts it with `--try turn.nex.zip`.

```sh
node nexc examples/main.nex --run 6
node nexc examples/main.nex --pack turn.nex.zip
```

The ZIP includes `main.nex` and `compass.nex`. The receiving compiler supplies `@input.nex`. The pack command leaves existing output files intact. Run `node nexc turn.nex.zip --check --json` to check the archive in memory. Then `node nexc turn.nex.zip --run 3` returns `360` for conflicting directions. This reader accepts the layout written by NEX and NEXUS Home. Keep the ZIP intact when transferring it.

For a binary filter, run the following in a fresh directory with the extracted SDK.

```sh
printf 'BANANA' > sample.txt
node nexc examples/histogram.nex --filter sample.txt > counts.bin
node -e 'console.log(require("node:fs").readFileSync("counts.bin").readUInt16LE(65 * 2))'
```

The result is `3`, the count for the letter `A`. Each of the 256 little-endian counters occupies two bytes. A filter accepts at most 8,192 input bytes.

To render a Koi Pond preview with seed 0, run `node tools/preview.mjs examples/koi.nex koi.bin 0 12`. This writes the twelfth frame in the OS library format, 320 × 192 indexed pixels followed by 16 RGB triples.

The SDK includes the CLI, portable profiles, standard modules, examples, comparison fixtures, package metadata and license. The full source checkout provides the development Makefile and tests. The SHA-256 of `sdk.json` identifies this SDK for consumers. Point the NEXUS OS build variable `NEX_ROOT` at this directory to use a verified copy.

The development interface can change. Check the consuming project's lock before updating. See `LICENSE` for the terms of this package.
