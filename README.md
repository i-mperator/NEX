# NEX

NEX is an experimental statically typed programming language. Its compiler runs on Node.js and emits C11, object files through a C compiler, WebAssembly and Linux x86-64 executables for a restricted raster profile.

A small NEX program can also run inside [NEXUS OS](https://github.com/i-mperator/NEXUS-OS). The OS has its own guest compiler. This repository builds and tests independently of the OS.

## Run your first program

On Linux x86-64, use Node.js 22 or 24. Save the repository layout intact and run the commands below from its root. The CLI uses Node built-ins and needs no npm installation.

[examples/root.nex](examples/root.nex) imports an integer square root from the bundled library.

```nex
use "@math.nex";

fn run(n:u32)->u32 {
    return isqrt(n);
}
```

```sh
mkdir -p build
./nexc examples/root.nex -o build/root.wasm
node -e 'const fs=require("node:fs")
const m=new WebAssembly.Module(fs.readFileSync("build/root.wasm"))
console.log(new WebAssembly.Instance(m).exports.run(1764))'
```

The result is `42`. Try `1763` to get `41`. The [integration guide](docs/integration.md) shows how the same source is checked in a QEMU guest.

## Build and test

For the native examples and complete local suite, install GNU Make, GCC with C11 and UndefinedBehaviorSanitizer support, and Python 3. See [installation and examples](docs/getting-started.md) for the Ubuntu setup.

```sh
make -j1 all
make -j1 test
make -j1 sdk
```

The first target builds the sample outputs. The test target runs the compiler and profile tests serially and exercises an extracted SDK. The last command writes `build/nex-sdk.zip` for local use.

## What can I build?

| Input | Command | Result |
|---|---|---|
| [Fibonacci](examples/fib.nex) | `./nexc examples/fib.nex -o build/fib.c` | C11 source with the function `nex_fib` |
| [Raster program](examples/lens.nex) | `./nexc examples/lens.nex -o build/lens.elf` | A Linux x86-64 executable that writes a P6 image |
| [Text filter](examples/caps.nex) | `./nexc examples/caps.nex --filter examples/fib.nex` | Transformed bytes on standard output |
| [Two programs](examples/ask.nex) | `./nexc examples/ask.nex --pair examples/reply.nex 7 11` | Paired execution over a word channel |
| [Score](examples/polar.nex) | `./nexc examples/polar.nex -o build/north.wav` | A stereo WAV file rendered offline |

## Status and limits

NEX is in pre-release development. Syntax, the SDK and profile interfaces can change. Support is centered on Linux x86-64. The ELF path accepts checked pixel functions. Other programs can use the C11 and Wasm paths subject to their host interfaces. The language has fixed-width integer and buffer operations, a bounded module graph and no general-purpose package manager. Some diagnostics are in Russian.

Only run trusted programs. Compiling a source file does not establish that it will terminate or that a native executable is safe to run.

## Documentation

- [Installation and usage](docs/getting-started.md) includes the host commands and output formats.
- [Language reference](docs/NEX.md) describes the grammar, types, records, expressions and modules.
- [Profiles and standard library](docs/profiles.md) covers buffers, filters, scenes, pairs and media.
- [Compiler architecture](docs/architecture.md) follows the source through both portable backends and the raster emitter.
- [SDK usage](docs/sdk.md) and [OS integration](docs/integration.md) describe the distribution boundary.
- [Developer guide](docs/development.md) and [release process](docs/releases.md) explain testing and version changes.

See [Contributing](CONTRIBUTING.md), [Security](SECURITY.md), [Code of Conduct](CODE_OF_CONDUCT.md) and [Changelog](CHANGELOG.md). The repository includes the [Apache License 2.0](LICENSE). See [dependencies and distribution](THIRD_PARTY.md) for host tool notices.
