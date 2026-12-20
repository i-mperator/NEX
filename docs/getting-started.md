# Install and run NEX

Use an x86-64 Linux host for all native checks. A local checkout or an extracted SDK is enough to use the compiler. The CLI is an executable Node script with relative imports. Keep `nexc`, `core/`, `profiles/`, `tools/` and `nexlib/` together.

If cloning with Git, use Git 2.30 or later for this [SHA-256 repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/about-repositories#about-sha-256-repositories). From the repository directory, `git rev-parse --show-object-format` reports the local object format. An extracted source archive also works.

## Prerequisites

| Task | Tools |
|---|---|
| Compile to C11 or WebAssembly, run a filter or pair | Node.js 22 or 24, including built-in WebAssembly and worker support |
| Compile to a native object | GCC with C11 support, or a suitable compiler selected by `CC` |
| Run a generated raster executable | Linux x86-64 with permission to execute files in the output directory |
| Build, run the regression suite and package the SDK | GNU Make, GCC, libc development files, libubsan and Python 3.10 or later |

On Ubuntu 24.04, install Node.js 22 or 24 first using your usual Node distribution. Check the major version. The default system package on some distributions may be older.

```sh
sudo apt-get update
sudo apt-get install -y build-essential libubsan1 python3
node --version
gcc --version
python3 --version
```

From a source checkout, run `make -j1 all` and `make -j1 test`. An extracted SDK has its own [usage instructions](sdk.md). If an extractor dropped the executable bit, use `node nexc` in place of `./nexc`.

## Compile and call a function

All examples below run from the project root. Start in an empty output directory. C, object, ELF and Wasm targets can replace existing files.

```sh
mkdir -p build
./nexc examples/fib.nex -o build/fib.wasm
node -e 'const fs=require("node:fs")
const binary=new WebAssembly.Module(fs.readFileSync("build/fib.wasm"))
console.log(new WebAssembly.Instance(binary).exports.fib(10))'
```

The result is `55`. The next example calls the same function from C.

```sh
./nexc examples/fib.nex -o build/fib.o
cat > build/main.c <<'EOF'
#include <stdint.h>
#include <stdio.h>
extern uint32_t nex_fib(uint32_t);
int main(void) {
    printf("%u\n", (unsigned)nex_fib(10));
    return 0;
}
EOF
gcc -std=c11 build/main.c build/fib.o -o build/fib
./build/fib
```

To inspect generated code use `./nexc examples/fib.nex -o build/fib.c`.

## Transform a file

```sh
printf 'Hello, мир!\n' > build/input.txt
./nexc examples/caps.nex --filter build/input.txt
```

The example produces `HELLO, МИР!`. The filter API accepts up to 8,192 input bytes and bounds its separate output buffer. Only use filters you trust.

## Run two programs

```sh
./nexc examples/ask.nex --pair examples/reply.nex 7 11
```

The two results are 60 and 49. Each program sends one word. Read the [sender](../examples/ask.nex) and [peer](../examples/reply.nex) together to follow the exchange.

## Write an image or a score

```sh
./nexc examples/lens.nex -o build/lens.elf
./build/lens.elf > build/lens.ppm
wc -c build/lens.ppm
./nexc examples/polar.nex -o build/polar.nxm
./nexc build/polar.nxm -o build/polar.wav
```

The P6 file occupies 184,335 bytes including its header. A score can be rendered offline without audio hardware. Use fresh filenames for NXM, WAV and GIF outputs. The exporters refuse to replace them. The optional final argument sets an integer tempo between 60 and 180.

See the [language reference](NEX.md) and [profile guide](profiles.md) before writing a new entry point.
