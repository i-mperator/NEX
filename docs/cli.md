# Check and run a NEX program

Use `./nexc --help` for the command list or `./nexc --version` for the compiler version. An extracted SDK also supports `node nexc`.

## Check without running

```sh
./nexc examples/root.nex --check
./nexc examples/root.nex --check --json
```

The first command prints `OK run(n:u32) -> u32`. The checker reads the project and type-checks all declarations, including imported code. It does not execute the program, write a build product or enforce any particular runtime profile. A successful check alone cannot tell you whether the program terminates or fits the guest compiler.

JSON mode writes one object on standard output and exits with status 0 on success or 1 on error. Use the exit status in scripts. On success, `modules` lists resolved imports and `entry` describes the final function.

```json
{"ok":true,"file":"examples/root.nex","modules":["@math.nex"],"entry":{"name":"run","params":[{"name":"n","type":"u32"}],"result":"u32"}}
```

On failure the object contains `ok: false` and one `diagnostic` with a file and message. Syntax errors include a one-based line and column when available. Columns count Unicode code points. A module error refers to the source unit where it occurred.

## Run a scalar function

```sh
./nexc examples/root.nex --run 1764
./nexc examples/fib.nex --run 10
./nexc examples/lantern.nex --run 0b1111_0001
```

The three results are `42`, `55` and `5`. The final function may take zero or more `u32`, `i32` or `bool` arguments and return one scalar. Supply each argument separately. Decimal, binary and hexadecimal inputs support single separators between digits. For booleans use `true`, `false`, `1` or `0`. Out-of-range numbers and mismatched argument counts fail.

The host instantiates WebAssembly in a separate Node process with a three-second timeout, including loading and compilation. Host devices and peer channels are detached. Use the [profile tools](profiles.md) for graphics, music, paired programs and byte filters. Native output still requires a trusted execution environment.

## Trace a call

Run `./nexc examples/main.nex --trace 6` to follow the call from `main.nex` into `compass.nex`. For a document filter use `./nexc examples/histogram.nex --trace-filter examples/fib.nex`. Add `--json` immediately after the trace flag for machine-readable events. See [the trace guide](tracing.md) for the exit statuses, limits and a failed array access.

## Filter a document

Write the result to a new path. A shell opens a redirected file before it starts the compiler, so choosing the input path as the destination can destroy the input.

```sh
printf BANANA > letters.txt
./nexc examples/caps.nex --filter letters.txt
./nexc examples/histogram.nex --filter letters.txt > counts.bin
node -e "const b = require('node:fs').readFileSync('counts.bin'); console.log(b.length, b.readUInt16LE(2 * 65))"
```

The first filter returns `BANANA` without appending a newline. The last command prints `512 3`. Each of the 256 counters takes two bytes. Offset 130 holds the count for the letter `A`. For a graphical view, open [Byte counts in Playground](playground.md#document-filters).

Use `./nexc program.nex --filter input.bin 42` to supply an optional unsigned 32-bit argument. It defaults to zero. A [project archive](#reopen-a-project) can replace `program.nex`. The document is always a separate file.

The [filter profile](profiles.md#filters) accepts 0–8,192 bytes. The CLI reads at most 8,193 bytes to detect overflow. A child process loads the program, compiles it to Wasm and runs it within a three-second deadline. If loading fails, execution traps, the result is too large or the deadline expires, the CLI exits unsuccessfully with a diagnostic on standard error and no result bytes on standard output. Shell redirection can still create an empty file.

## Pack a source project

```sh
./nexc examples/main.nex --run 6
./nexc examples/main.nex --pack turn.nex.zip
```

The first command prints `135`. The second checks the program without executing it, then creates a new file and prints the included names. Choose a fresh output path ending in `.nex.zip`. An existing output is never overwritten.

The ZIP contains the selected entry first and each transitive local import once, in ASCII order. It excludes unrelated files and `@` libraries. The receiving NEX installation or NEXUS OS image supplies those libraries. A fixed date and stored entries make repeated exports identical for the same file names and bytes.

A portable entry and its dependencies each need a simple name of at most 23 ASCII characters including `.nex`. Start with a letter, digit, underscore or hyphen. Subsequent characters may also include dots. Names must be unique ignoring ASCII case. Use regular UTF-8 files of 1–8,192 bytes without NUL. The resolver accepts up to eight imports in total, including `@` modules. Host type checking cannot guarantee that a program fits the guest compiler or selects a supported guest profile.

## Reopen a project

Use the archive from the previous section or a project exported from [NEXUS Home](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/OS.md#keep-a-project).

```sh
./nexc turn.nex.zip --check --json
./nexc turn.nex.zip --run 6
```

For the unmodified example, the checker reports `turn` as the entry function and the runner prints `135`. The entry is always the first member, even if another file is named `main.nex`. Local imports can only read other members of that same archive. The compiler still supplies the standard `@` library. An absent local file is an error.

The reader accepts NEX source archives of up to 96 KiB. It checks the complete byte layout, including CRCs, ordering and fixed metadata. A general ZIP tool may change these fields even if the source text stays the same. In that case select the individual sources in [Playground](playground.md) and export them again. Opening or checking the archive never extracts its files.
