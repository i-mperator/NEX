# NEX language reference

The current dialect is a small, statically typed language with explicit integer widths and caller-provided buffers. [Try the compiler](getting-started.md) or inspect the [front end](../core/frontend.mjs). Target-specific entry points are documented in [profiles](profiles.md).

## Source structure

Write UTF-8 source. Identifiers start with an ASCII letter or underscore and can also contain decimal digits after the first character. `//` starts a line comment. Declare imports before constants, records and functions. A function can call earlier functions. End each function with an explicit return.

```nex
const Limit:u32 = 8;

fn sum(n:u32)->u32 {
    let total:u32 = 0;
    for i in 0..n {
        if i >= Limit { break; }
        total = total + i;
    }
    return total;
}
```

The function returns `6` for `sum(4)`. The range computes the bounds once in left-to-right order, includes the first bound and excludes the second. Its index is read-only. `break` and `continue` affect the current loop. A standalone call can discard a result. Its arguments and side effects still run.

## Imports

```nex
use "@math.nex";

fn run(n:u32)->u32 {
    return isqrt(n);
}
```

An ordinary name such as `use "helpers.nex";` is resolved next to the entry file. Standard modules start with `@` and resolve inside `nexlib/`. Libraries may only import other libraries. Leaf names must end in `.nex`, use the permitted ASCII filename characters, and fit in 23 characters, including the optional prefix. Paths and directory traversal are excluded.

The resolver loads at most eight distinct dependencies, each up to 8,192 bytes. It rejects cycles and resolves shared imports once. Names share a namespace. Even unused declarations are checked. The backends can omit unreachable imported functions while keeping entry-file functions.

## Types and operations

| Type | Meaning |
|---|---|
| `u32` | Unsigned 32-bit integer |
| `i32` | Signed 32-bit integer in two's complement |
| `bool` | `true` or `false`. Conditions must be boolean. |
| `buf` | Byte storage supplied by the caller or runtime |
| Record name | A typed view over storage with statically computed field offsets |
| `u8`, `i8`, `u16`, `i16` | Narrow integer storage available in record fields |

Conversions `u32(x)` and `i32(x)` preserve the bit pattern. Addition, subtraction and multiplication wrap modulo 2³². Shifts use the low five bits of the count. Signed right shifts extend the sign. Use values of the same integer type for ordinary arithmetic.

The infix operators below are grouped from lowest to highest precedence. Operators in a group associate left to right.

```text
||
&&
|
^
&
== !=
< > <= >=
<< >>
+ -
* / %
```

`&&` and `||` short-circuit. `!` negates booleans. Use `~` for bitwise inversion. Division and remainder with `/` and `%` require a nonzero literal divisor. For runtime divisors use `div_or(a,b,fallback)` and `rem_or(a,b,fallback)`. All three arguments are evaluated once, including the fallback. Signed division truncates toward zero. The exceptional quotient of the minimum signed integer and −1 wraps to the minimum signed integer.

## Buffers and records

`read` and `write` operate on bytes. `read16`, `read32`, `write16` and `write32` use little-endian words, including unaligned offsets. The entire requested word must fit. `fill` and `copy` operate on byte ranges. Check the host profile's buffer length before writing. A C caller must provide valid storage.

A record stores its fields consecutively in declaration order. There is no implicit alignment padding. Narrow signed fields extend their sign on load. `bool` occupies one byte. The current front end accepts up to 16 record declarations and 128 fields in total.

```nex
struct Point { x:i16, y:i16, active:bool }

fn stride()->u32 {
    return sizeof(Point);
}
```

This layout occupies five bytes. `offsetof(Point,active)` is four. See [record tests](../tests/records.mjs) and [narrow field tests](../tests/narrow.mjs) for views, stores and boundary behavior.

Single quotes denote byte literals. `put` writes a UTF-8 string literal into a buffer. Use the byte count for offsets. The [text suite](../tests/text.mjs) covers escape processing and end-of-buffer writes.

## Grammar outline

The grammar below omits the precedence rules and semantic checks described above. Built-ins can require special arguments or a particular host profile.

```text
file   = import* (constant | record)* function+
module = import* (constant | record)* function*
import = "use" '"' ["@"] module_name ".nex" '"' ";"
constant = "const" id ":" ("u32" | "i32" | "bool") "=" expr ";"
record = "struct" id "{" member ("," member)* [","] "}"
member = id ":" ("u32" | "i32" | "bool" | "u8" | "i8" | "u16" | "i16")
function = "fn" id "(" [param ("," param)*] ")" "->" type block
param  = id ":" type
type   = "u32" | "i32" | "bool" | "buf" | record_name
block  = "{" statement* "}"
statement = "let" param "=" expr ";" | id ["." id] "=" expr ";"
          | id "(" [expr ("," expr)*] ")" ";"
          | "return" expr ";" | ("write" | "write16" | "write32") "(" expr "," expr "," expr ")" ";"
          | "fill" "(" expr "," expr "," expr "," expr ")" ";"
          | "copy" "(" expr "," expr "," expr "," expr "," expr ")" ";"
          | conditional | "while" expr block | ("break" | "continue") ";"
          | "for" id "in" expr ".." expr block
conditional = "if" expr block ["else" (block | conditional)]
atom   = primary ["." id]
primary = ("!" | "~" | "-") atom | id | integer | byte | "true" | "false" | "(" expr ")"
       | ("i32" | "u32") "(" expr ")"
       | "sizeof" "(" record_name ")" | "offsetof" "(" record_name "," id ")"
       | "put" "(" expr "," expr "," string ")"
       | id "(" [expr ("," expr)*] ")" | ("read" | "read16" | "read32") "(" expr "," expr ")"
expr   = atom (binary_op atom)*
```
