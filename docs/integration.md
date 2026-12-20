# NEX and NEXUS OS

The NEX repository owns the host CLI, source resolver, library, portable profiles and examples. [NEXUS OS](https://github.com/i-mperator/NEXUS-OS) owns the guest compiler, executable loader, system calls and disk formats. NEX can be built with no OS checkout. An OS source build needs the SDK identified by its lock.

## Supply a local SDK

From this repository run

```sh
make -j1 check-sdk
make -j1 sdk
```

The manifest is [sdk.json](../sdk.json). The path and role of each input are part of the contract. The OS pins the exact SHA-256 of these manifest bytes, its schema and the NEX development version. A version match alone is insufficient.

From the OS checkout you can point `NEX_ROOT` at this NEX checkout or the `nex-sdk` directory extracted from `build/nex-sdk.zip`. The OS verifies the files before use. The [OS compatibility register](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/integration.md) records the consumer side of this relationship.

## Shared examples

The [conformance vectors](../fixtures/conformance.json) supply the same source names, arguments and expected values to the SDK and guest tests. The host runs [root.nex](../examples/root.nex) as Wasm. In a NEXUS OS guest, save that file as `root.nex` on Home, then enter

```text
build root.nex 1764
run root.elf 1763
```

The results are `42` and `41`. The host loader reads `nexlib/math.nex` and the guest loader reads its ROM copy. Both resolve `@math.nex` independently of the current application folder.

## Updating the boundary

When an SDK input changes, run `make refresh-sdk` and review the manifest diff. Run `make -j1 test`, then test the updated SDK in a separate OS worktree before proposing a new lock. For incompatible manifest layout changes, bump the manifest schema and update the consumer in a coordinated change. Preserve explicit module roles and old valid format fixtures.

Each repository can release independently. The [release policy](releases.md) documents how to record tested pairs. The repositories can be private during preparation, so cross-repository links require access to both.
