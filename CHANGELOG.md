# Changelog

Changes here describe work on the development branch. Version identifiers and release dates are added when a release is approved.

## Unreleased

### Added

- [Execution traces](docs/tracing.md) for scalar programs and filters, with source locations, JSON output, array failure details and playback in Playground.

- [Document filters in Playground](docs/playground.md#document-filters) with five examples, separate file input, hex output and interactive byte counts.

- [Koi Pond](docs/playground.md#koi-pond), an interactive NEX example with signed height fields, touch controls and eight music inputs.

- [Fixed-size array fields](docs/NEX.md#fixed-size-array-fields), checked subscripts and `countof` in C11 and Wasm. The SDK includes a [binary histogram filter](examples/histogram.nex).

- Open a [source archive](docs/cli.md#reopen-a-project) from NEX or NEXUS Home in the Playground. The CLI can check or run the same archive directly.
- Multi-file projects in the [Playground](docs/playground.md#work-with-several-files). Follow a diagnostic into another draft and export the entry with its local imports.
- [`nexc --pack`](docs/cli.md#pack-a-source-project) and a [two-file example](examples/main.nex). The browser and CLI share the source archive writer.
- [Relay](examples/relay.nex), an input-driven puzzle with eight levels, keyboard and touch controls, hints and undo.
- [Integer match expressions](docs/NEX.md#match-expressions) with constant labels and a required fallback. [Compass](examples/compass.nex) is a runnable example shared with the guest compiler.
- [CLI checks and scalar calls](docs/cli.md), including JSON diagnostics and a supervised Wasm runner. The browser and CLI share argument validation.
- A 16-bar score view, NXM export and opt-in Web Audio in the Playground. The player feeds eight voice levels to live programs using the same SDK mixer as NEXUS OS.
- A [standalone browser playground](docs/playground.md) with a worker time limit, live and raster previews, scalar calls and source, WebAssembly, C11 and PNG exports.
- [Star Garden](examples/garden.nex), an interactive scene where eight flowers respond to the eight voices in the NEXUS player.
- Lazy conditional expressions, binary literals and digit separators across C11, WebAssembly and Linux raster programs. The SDK includes a bit-mask example shared with the guest compiler.
- An independent host compiler build and a reproducible SDK archive with per-file roles and SHA-256 digests.
- Six standard modules for math, graphics, numeric labels, input and notes.
- Shared conformance examples for Wasm and NEXUS OS, and English documentation for the language and host profiles.

### Changed

- [CLI filters](docs/cli.md#filter-a-document) use bounded input reads and a supervised Wasm process. Traps and timeouts discard the entire result.

- Shared raster constants and the portable mixer live with the compiler. Host builds and tests no longer require OS sources or QEMU.
- Imported functions are checked before unreachable library code is omitted. Standalone function calls retain their side effects.

### Fixed

- The native raster test compares the P6 payload with palette-expanded RGB bytes and reports a bounded diagnostic on failure.

See [the release policy](docs/releases.md) for versioning and pre-release checks.
