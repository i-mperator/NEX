# Compiler architecture

The compiler is a set of ECMAScript modules. The CLI accepts source paths, gathers dependencies and selects an emitter or runtime by the requested output. The host can compile ordinary functions without an OS image or emulator.

```mermaid
flowchart LR
  Source[".nex entry + dependencies"] --> Resolver["Project resolver"]
  Resolver --> Front["Typed front end"]
  Front --> C["C11 emitter"]
  C --> Obj["C compiler → object"]
  Front --> Wasm["Wasm emitter"]
  Wasm --> Runtime["Profiles and host calls"]
  Front --> Raster["Raster validation"]
  Raster --> Linux["x86-64 Linux ELF"]
```

## Reading the code

1. [nexc](../nexc) chooses a profile. [tools/project.mjs](../tools/project.mjs) bounds dependency reads and keeps standard modules relative to the installed compiler.
2. [core/project.mjs](../core/project.mjs) resolves import order, detects cycles and retains source locations. The resolver accepts an injected loader to support non-filesystem consumers.
3. [core/frontend.mjs](../core/frontend.mjs) parses declarations and statements, checks types and expression rules, and handles reachability of imported functions. Errors can include the source module and location.
4. [core/emit.mjs](../core/emit.mjs) lowers the typed functions to C11 or Wasm. Native symbols use a `nex_` prefix. In Wasm, scalar values use `i32`. A `buf` is a byte offset. The module exports linear memory as `$memory` when applicable.
5. [core/raster.mjs](../core/raster.mjs) validates the bounded graphics profile. [core/elf.mjs](../core/elf.mjs) directly encodes a Linux x86-64 executable. [tests/raster.mjs](../tests/raster.mjs) compares the P6 payload to Wasm results expanded through the palette.

## Runtime boundaries

The C API uses `uint32_t`, `int32_t`, `_Bool` and byte pointers. A native caller provides correct memory and host services. The Wasm emitter imports used host functions under `nexus`. The filter and interactive wrappers instantiate their own modules with profile-specific buffer limits. The pair runtime places blocking channel operations in separate workers. See [profiles](profiles.md) for entry points.

For an [array field](NEX.md#fixed-size-array-fields), the front end computes the storage width, element count and byte offset. It folds a literal index into a displacement. A computed index stays in the typed tree. Both emitters evaluate the base and index before the value of a store. Wasm keeps the address on the operand stack across nested calls. The C11 emitter uses unsigned offsets and byte accesses, including for unaligned words.

For a `match` expression the front end resolves the integer labels and checks all result types. C11 uses a `switch` with one block per arm. Wasm keeps the subject in a scratch local until it enters the selected arm. The Linux raster emitter and guest compiler keep it in the accumulator across comparisons. The raster cost limit includes every arm.

The audio tool produces a score in a separate process and instantiates the fixed mixer source in Wasm for playback. The same source compiles to C for the OS. The [Playground](playground.md) and NEXUS OS's Vitrazh editor share [the Web Audio player](../core/sound.mjs). Both consume fixed-length note masks from a worker. The player runs the trusted mixer, loops a stereo buffer and keeps voice levels aligned with the audio clock. Graphics and audio tests compare concrete bytes.

## Execution tracing

[core/trace.mjs](../core/trace.mjs) asks the parser for a separate source map and the Wasm emitter for observation calls. A probe passes a value already on the operand stack and a site number to a host function. Returning the same 32-bit pattern preserves evaluation order. The observer keeps the pending statement for each call so a nested return cannot misattribute a subsequent trap.

Regular Wasm output omits the observation import. The [trace tests](../tests/trace.mjs) check this property, compare the shared scalar cases, and exercise an indexed assignment whose operands mutate a buffer. [Playground](playground.md#play-back-an-execution) navigates the recorded events without executing the program again.

## Source projects

The browser worker receives a snapshot of one selection. Its resolver reads local names from that snapshot and `@` names from the embedded library. The CLI uses bounded file reads for `--pack`. Both paths use [the same name rules](../core/names.mjs) and [diagnostic parser](../core/diagnostic.mjs). A [source archive](../core/archive.mjs) visits the resolved units, places the entry first and omits library units. It never enumerates the source directory.

On input, the reader takes bounded slices from the local headers, decodes UTF-8 strictly and checks the original bytes against the writer's deterministic representation. This covers the central directory, CRCs and record offsets without a decompressor. The CLI and the Playground both accept archives from NEX and the NEXUS Home tools. The first member identifies the entry. Imported files resolve inside that selection, with only `@` modules supplied by the compiler.

## SDK boundary

[tools/sdk.py](../tools/sdk.py) enumerates allowed files by role, records each size and digest in [sdk.json](../sdk.json) and emits an archive with fixed entry metadata. Consumers can verify the manifest without executing the compiler. See [integration](integration.md) for the version policy.

The independent guest compiler belongs to [NEXUS OS](https://github.com/i-mperator/NEXUS-OS). It targets the guest loader and system calls. The portable contract consists of source files, language semantics, documented profiles, data formats and test vectors. Sharing this contract does not make the executable formats interchangeable.
