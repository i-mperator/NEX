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

## Pack a source project

```sh
./nexc examples/main.nex --run 6
./nexc examples/main.nex --pack turn.nex.zip
```

The first command prints `135`. The second checks the program without executing it, then creates a new file and prints the included names. Choose a fresh output path ending in `.nex.zip`. An existing output is never overwritten.

The ZIP contains the selected entry first and each transitive local import once, in ASCII order. It excludes unrelated files and `@` libraries. The receiving NEX installation or NEXUS OS image supplies those libraries. A fixed date and stored entries make repeated exports identical for the same file names and bytes.

A portable entry and its dependencies each need a simple name of at most 23 ASCII characters including `.nex`. Start with a letter, digit, underscore or hyphen. Subsequent characters may also include dots. Names must be unique ignoring ASCII case. Use regular UTF-8 files of 1–8,192 bytes without NUL. The resolver accepts up to eight imports in total, including `@` modules. Host type checking cannot guarantee that a program fits the guest compiler or selects a supported guest profile.
