# Follow a program in NEX

A trace records one WebAssembly run of a scalar function or document filter. You can read the steps in the terminal or move through them in [Playground](playground.md#play-back-an-execution). Moving through a recording cannot change the program or call a function again.

## Follow two source files

```sh
./nexc examples/main.nex --trace 6
```

Start at [main.nex](../examples/main.nex). The input `6` sets the Up and Right bits. The call to [compass.nex](../examples/compass.nex) returns `45`. Look for this step in the caller.

```text
main.nex:5:5  turn  let bearing:u32 = 45
```

The next statement adds 90 and returns `135`. Each location names the source file, line and column of a statement or function declaration. Lines and columns start at one. A column counts Unicode code points. A tab counts as one character.

Call depth increases on entry and falls after the return. Look for parameter values, assignments, condition results and loop indices. A counted loop evaluates its endpoints once. Its trace shows `from` and `until` before the loop tests. Statements in skipped branches have no events. Multiple statements can start on one line.

## Find a failed subscript

Save the following as `bounds.nex`.

```nex
struct Pair {values:[u16;2]}
fn filter(a:buf,n:u32,b:buf,k:u32)->u32 {
    let pair:Pair=Pair(b,0);
    pair.values[k]=1;
    return 4;
}
```

```sh
./nexc bounds.nex --trace-filter examples/fib.nex 1
./nexc bounds.nex --trace-filter examples/fib.nex 2
```

The first run reports four output bytes. The second stops at line 4 with index 2 and length 2. Only indices 0 and 1 are valid. A constant out-of-range subscript produces a compile error before a recording can start.

`--trace-filter` reports the output length. Use [`--filter`](cli.md#filter-a-document) to obtain the output bytes in a separate run. A recorded value can reveal document contents. Review any trace before sharing it.

## Read the recording as JSON

```sh
./nexc examples/main.nex --trace --json 6
./nexc examples/histogram.nex --trace-filter --json examples/fib.nex
```

The same commands accept a [source ZIP](cli.md#reopen-a-project) instead of a source file. In an archive the first member supplies the entry name.

| Field | Meaning |
|---|---|
| `profile` | `scalar` or `filter` |
| `limit` | Maximum number of recorded events |
| `sites` | Locations with `file`, `line`, `column`, `fn` and `op`, plus `name` and `type` when applicable |
| `steps` | Events in execution order. Each has a zero-based `site` index and a call `depth` starting at 0. |
| `value` or `bytes` | Scalar result or filter output length on success |
| `status` | `ok`, `limit`, `trap` or `error` |
| `message` | Reason for an incomplete execution or rejected filter result |

For an event `s`, use `report.sites[s.site]` to find the statement. A completed evaluation may include `s.value`. Loop tests can also carry `s.index`. A trapped subscript can carry `trap: true`, `index` and `length`. For a failed fixed-width buffer access, `offset`, `width` and `capacity` identify the attempted byte range. Buffer and record values are Wasm offsets. No memory snapshot is included.

A completed trace exits with status 0. A partial recording exits with status 2 and writes the recording to standard output. Setup, type, input or process errors use status 1 and standard error. Scripts should handle an absent recording in that case.

## Limits

Recording stops at 2,048 events if execution needs more. The CLI has a separate three-second process deadline and a 1 MiB output limit. The browser uses its worker timeout. A terminated process or worker may have no recording to return.

The recorded statements describe the host execution. A recording does not cover individual machine instructions, a live scene, scheduler events, a channel partner or a guest process. To compare a guest program with the host, see [Replay a Home program](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/OS.md#replay-a-home-program).
