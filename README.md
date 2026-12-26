# ![NEX](docs/images/aurora.webp)

<p align="center">
  <strong>NEX is an experimental statically typed language with a Node.js compiler.</strong><br>
  A function can compute a square root, color a pixel or choose the next chord.
</p>

<p align="center">
  <a href="docs/playground.md"><strong>Playground</strong></a> &nbsp;·&nbsp;
  <a href="#run-your-first-program"><strong>Quick&nbsp;start</strong></a> &nbsp;·&nbsp;
  <a href="docs/NEX.md">Language</a> &nbsp;·&nbsp;
  <a href="docs/architecture.md">Compiler</a> &nbsp;·&nbsp;
  <a href="docs/sdk.md">SDK</a> &nbsp;·&nbsp;
  <a href="https://github.com/i-mperator/NEXUS-OS">NEXUS&nbsp;OS&nbsp;↗</a>
</p>

<p align="center">
  <a href="examples/eclipse.nex"><img src="docs/images/eclipse.png" width="49%" alt="Eclipse, an orange solar corona drawn over a forest by the pixel function"></a>
  <a href="examples/orbit.nex"><img src="docs/images/orbit.svg" width="49%" alt="Orbit, the first 16 steps of the eight-note score at 104 BPM"></a>
  <br>
  <sub><a href="examples/eclipse.nex">Eclipse</a> draws a 320 × 192 landscape. <a href="examples/orbit.nex">Orbit</a> opens with G4 and G3. Select either preview to read its source.</sub>
</p>

## Try NEX in the browser

Open [NEX Playground](docs/playground.md) to grow a flower in Star Garden. Press **Music** to watch the flowers respond to each voice, or select **Orbit** to edit the score and export it to NEXUS OS. In [Koi Pond](docs/playground.md#koi-pond), drag across the water or let the music make ripples. For a small puzzle, try **Relay**. Each tap flips one row and one column. Light up all 16 cells, or press Enter for a hint.

For a two-file program, choose **Quarter turn**. It calls [Compass](examples/compass.nex) and rotates its result by 90°. Choose **Export → Project** to [carry both files into NEXUS OS](docs/integration.md#transfer-a-project). Use **Open** to bring a `.nex.zip` archive back into the editor.

The standalone page includes the compiler and six standard modules. Build it with `make playground` or download the `nex-playground` artifact from [Verify NEX](https://github.com/i-mperator/NEX/actions/workflows/verify.yml).

## Run your first program

Use **Node.js 22 or 24** on Linux x86-64. From the project root you can compile to WebAssembly without installing npm packages or building the OS.

[`examples/root.nex`](examples/root.nex) imports the integer square root function from the standard library.

```nex
use "@math.nex";

fn run(n:u32)->u32 {
    return isqrt(n);
}
```

```sh
./nexc examples/root.nex --check
./nexc examples/root.nex --run 1764
```

The [checker](docs/cli.md) prints the function signature. The second command prints **`42`**. Try `1763` to get `41`. The [guest walkthrough](docs/integration.md#shared-examples) runs the same source through the independent compiler inside NEXUS OS.

<details>
<summary>Compile and call the WebAssembly module directly</summary>

```sh
mkdir -p build
./nexc examples/root.nex \
  -o build/root.wasm

node <<'JS'
const fs = require('node:fs')
const code = fs.readFileSync(
  'build/root.wasm'
)
WebAssembly.instantiate(code)
  .then(({instance: app}) => {
    const {run} = app.exports
    console.log(run(1764))
  })
JS
```

</details>

## Draw Eclipse and hear Orbit

Both previews come from the examples in this repository. [`pixel(x, y)`](examples/eclipse.nex) returns a palette index. [`score(t)`](examples/orbit.nex) returns a bit mask that selects notes for one sixteenth of a bar.

```sh
mkdir -p build
./nexc examples/eclipse.nex \
  -o build/eclipse.elf
./build/eclipse.elf \
  > build/eclipse.ppm
./nexc examples/orbit.nex \
  -o build/orbit.wav 104
```

Open `build/eclipse.ppm` in a PPM viewer and play `build/orbit.wav` in an audio player. To change the opening chord, edit the first `return 0x90;` in `orbit.nex` to `return 0x91;`. Render to a **new filename** to hear E5 join the two Gs.

The two repositories also share a [landscape drawn in NEX](docs/images/horizon.nex). Compile it in place of `eclipse.nex` to see both the sun and moon views used in the links at the bottom of these pages.

## More ways to run NEX

| Try | Run from the repository root |
| --- | --- |
| [Trace a call across two files](docs/tracing.md) | `./nexc examples/main.nex --trace 6` |
| [Emit C11](examples/fib.nex) | `./nexc examples/fib.nex -o build/fib.c` |
| Build an object file | `./nexc examples/fib.nex -o build/fib.o` |
| [Filter text](docs/cli.md#filter-a-document) | `./nexc examples/caps.nex --filter examples/fib.nex` |
| [Show a byte histogram](docs/playground.md#document-filters) | `./nexc examples/histogram.nex --filter examples/fib.nex > build/counts.bin` |
| Pair [ask](examples/ask.nex) and [reply](examples/reply.nex) | `./nexc examples/ask.nex --pair examples/reply.nex 7 11` |

The pair prints `left = 60` and `right = 49`. The sender passes `7 × 7` through a word channel. The receiver adds `11` and sends the sum back. See [runtime profiles and standard modules](docs/profiles.md) for entry points and limits.

## Build and test

For the complete suite, install GNU Make, GCC with C11 and UndefinedBehaviorSanitizer support, and Python 3.10 or later. The [setup guide](docs/getting-started.md) includes Ubuntu commands.

```sh
make -j1 all
make -j1 test
make -j1 sdk
```

These targets build the examples, run the compiler and profile tests serially, test an extracted SDK and write `build/nex-sdk.zip`. You can also download `nex-sdk.zip` from a successful [main branch verification](https://github.com/i-mperator/NEX/actions/workflows/verify.yml?query=branch%3Amain) for 14 days while signed in to GitHub. The [SDK manifest](sdk.json) identifies the compiler, modules and media code shared with [NEXUS OS](https://github.com/i-mperator/NEXUS-OS).

## Scope

NEX is in pre-release development. Syntax, the SDK and profile interfaces can change. General programs target C11 or WebAssembly within their host interfaces. The Linux x86-64 ELF emitter accepts the restricted raster profile. The language uses fixed-width integers, buffers and a bounded module graph. There is no general package manager. Some diagnostics are in Russian.

Only run trusted programs. Successful compilation does not guarantee termination or safe native execution.

## Explore the project

- **Learn** · [Setup and examples](docs/getting-started.md) · [Language reference](docs/NEX.md) · [Profiles and library](docs/profiles.md)
- **Build** · [Compiler architecture](docs/architecture.md) · [SDK guide](docs/sdk.md) · [OS integration](docs/integration.md)
- **Develop** · [Developer guide](docs/development.md) · [Contributing](CONTRIBUTING.md) · [Release process](docs/releases.md) · [Changelog](CHANGELOG.md)

[Security](SECURITY.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Apache 2.0](LICENSE) · [Third-party notices](THIRD_PARTY.md)

[![Compile inside NEXUS OS](docs/images/desktop.webp)](https://github.com/i-mperator/NEXUS-OS#compile-inside-the-guest)
