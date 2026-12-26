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

## Transfer a project

Choose **Quarter turn** in the [Playground](playground.md), then **Export → Project**. Alternatively, run `./nexc examples/main.nex --pack main.nex.zip` here. Keep the ZIP intact. From the directory containing the ZIP, point the Linux launcher at the archive.

```sh
bash ../nexus-os/nexus --try main.nex.zip --silent
```

Use the launcher in a built OS checkout or in the extracted portable kit. The guest sees `main.nex` and `compass.nex` on a temporary Home disk and reads `@input.nex` from ROM. In its terminal, run

```text
build main.nex 6
run main.elf 3
```

The results are `135` and `360`. Conflicting direction keys produce the sentinel `360`, which the rotation leaves unchanged. The guest disk disappears when QEMU exits. See the [launcher guide](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/getting-started.md) for the import limits.

## Bring guest edits back

Use the [Home project guide](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/OS.md#keep-a-project) to edit files on a separate writable disk. Shut down the guest before reading the image. Select the entry and each local import explicitly with `tools/home.py to-project`. It writes the named files in NEX archive order and leaves the rest of the disk private.

Choose **Open** in the Playground or use `./nexc edited.nex.zip --check --json`. Only the compiler resolves the imports and validates types. The Home export can carry incomplete work, so check the archive before sharing it.

## Updating the boundary

When an SDK input changes, run `make refresh-sdk` and review the manifest diff. Run `make -j1 test`, then test the updated SDK in a separate OS worktree before proposing a new lock. For incompatible manifest layout changes, bump the manifest schema and update the consumer in a coordinated change. Preserve explicit module roles and old valid format fixtures.

Each repository can release independently. The [release policy](releases.md) documents how to record tested pairs. The repositories can be private during preparation, so cross-repository links require access to both.
