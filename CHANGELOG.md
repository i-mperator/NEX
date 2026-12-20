# Changelog

Changes here describe work on the development branch. Version identifiers and release dates are added when a release is approved.

## Unreleased

### Added

- An independent host compiler build and a reproducible SDK archive with per-file roles and SHA-256 digests.
- Six standard modules for math, graphics, numeric labels, input and notes.
- Shared conformance examples for Wasm and NEXUS OS, and English documentation for the language and host profiles.

### Changed

- Shared raster constants and the portable mixer live with the compiler. Host builds and tests no longer require OS sources or QEMU.
- Imported functions are checked before unreachable library code is omitted. Standalone function calls retain their side effects.

### Fixed

- The native raster test compares the P6 payload with palette-expanded RGB bytes and reports a bounded diagnostic on failure.

See [the release policy](docs/releases.md) for versioning and pre-release checks.
