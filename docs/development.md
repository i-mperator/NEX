# Developing NEX

Start with [setup](getting-started.md), then read [the compiler architecture](architecture.md). Use one build job for predictable output and a single Node test worker. The tests execute small native programs, so use a trusted checkout on Linux x86-64 with an executable build directory.

## Focused checks

```sh
make -j1 all
node --test --test-concurrency=1 tests/compiler.mjs tests/project.mjs
node --test --test-concurrency=1 tests/library.mjs tests/raster.mjs
node --test --test-concurrency=1 tests/records.mjs tests/narrow.mjs tests/arrays.mjs
make -j1 test-host
make -j1 test-sdk
```

The full `make -j1 test` target covers both host and distribution checks. A stale SDK manifest is a failure. Refresh it only after inspecting which distributed bytes changed. Use `make clean` to remove the standard sample outputs. Other per-test files stay under the ignored `build/` directory.

For the offline editor, see [Playground verification](playground.md#verify-the-ui). The browser test is separate from the Node-only checks.

## Where a change belongs

| Change | Implementation | Evidence to add |
|---|---|---|
| Source archive | [Stored ZIP reader and writer](../core/archive.mjs) | Member limits, CLI and browser round trips, damaged data and isolation from neighboring files |
| Grammar or type rule | [Front end](../core/frontend.mjs) | Accepted example, rejected input with location, semantics on C11 and Wasm |
| Records or buffers | [Emitters](../core/emit.mjs) and front end | Exact end offsets, unaligned words, overlap and signed loads |
| Raster emission | [ELF emitter](../core/elf.mjs) and [raster validation](../core/raster.mjs) | Compare P6 header and RGB payload against palette-expanded Wasm output |
| Standard module | [nexlib](../nexlib) and [SDK builder](../tools/sdk.py) | Import graph, edge values, manifest and ROM membership |
| Sound or animation | [Profiles](profiles.md) | Round trips, invalid input and a stable reference result |

Large binary failures should identify the first different byte and a small sample. Use [the byte helpers](../tests/helpers/bytes.mjs) to avoid materializing very large assertion diffs.

## Changing a compiler feature

Keep a small source case in the suite that owns the rule. Check emitted C and Wasm results, including the zero, boundary and invalid cases. If the feature affects a restricted profile, make the validator accept or reject it explicitly. Update the language reference and shared vectors where the guest supports the same operation. Include any known host and guest divergence in the integration notes.

The four mixer digests in [fixtures/mixer.json](../fixtures/mixer.json) were captured from the earlier C mixer, including the synchronized light masks. They are shared with the OS audio driver test. Derive a replacement from a reviewed reference, with a description of the intended behavior change. Avoid regenerating an expectation from the implementation under test alone.
