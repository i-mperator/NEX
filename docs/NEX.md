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

An ordinary name such as `use "helpers.nex";` resolves next to a loose entry file. When the entry comes from a [source archive](cli.md#reopen-a-project), the resolver looks only inside that archive for ordinary names. Standard modules start with `@` and resolve inside `nexlib/`. Libraries may only import other libraries. Leaf names must end in `.nex`, use the permitted ASCII filename characters, and fit in 23 characters, including the optional prefix. Paths and directory traversal are excluded.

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

Integers use decimal (`1_024`), hexadecimal (`0xff_00`) or binary (`0b1100_0011`) notation. A single underscore can separate adjacent digits. A sign is a unary operator. Bare positive integers fit in `u32` and can also match `i32` up to 2,147,483,647.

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

The conditional expression `test ? yes : no` binds below `||` and associates to the right. The condition must have type `bool`. Both arms are checked. The result can be `bool` or a matching integer type. Two bare positive integers give `u32`, so use `i32(1)` for a signed result if both alternatives are positive. Buffers and record references cannot be selected this way.

The condition runs once. Only the chosen arm runs, so `n > 0 ? read(p, n-1) : 0` skips the read when `n` is zero. In a constant declaration, both arms must be valid constant expressions. See [lantern.nex](../examples/lantern.nex) for a bit-mask example.

`&&` and `||` short-circuit. `!` negates booleans. Use `~` for bitwise inversion. Division and remainder with `/` and `%` require a nonzero literal divisor. For runtime divisors use `div_or(a,b,fallback)` and `rem_or(a,b,fallback)`. All three arguments are evaluated once, including the fallback. Signed division truncates toward zero. The exceptional quotient of the minimum signed integer and −1 wraps to the minimum signed integer.

## Match expressions

Use `match` to choose a result from a small set of integers.

```nex
fn sides(kind:u32)->u32 {
    return match(kind) {
        1 => 3,
        2 => 4,
        3 => 6,
        _ => 0,
    };
}
```

`sides(2)` returns `4`. The subject runs once. Only the matching result runs, or the final `_` result when no label matches. A trailing comma is optional.

- Use a `u32` or `i32` subject and 1 to 16 distinct constant labels of that type. A positive bare subject defaults to `u32`. Labels are compared by value, so `1` and `0b1` are duplicates.
- Every arm must produce the same integer type or every arm must produce `bool`. Bare positive numbers adapt to a signed arm if they fit. An all-bare result is `u32`.
- All arms are checked. In a constant declaration, the subject and every result must also be constant. An existing function or record named `match` keeps its normal call syntax.

[Compass](../examples/compass.nex) uses constant expressions such as `Up | Right` to translate the four direction bits to degrees. Try `./nexc examples/compass.nex --run 6` for northeast (45 degrees).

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

### Fixed-size array fields

Use `[storage; length]` to lay out consecutive elements in a packed record. The length is a positive `u32` constant expression. One array counts as one field. Its elements have the same storage and conversion rules as a scalar field of that type. Records can occupy up to 20,480 bytes. The entire view must also fit the selected profile when constructed.

```nex
struct Strip { tag:u8, level:[u16; 3], ready:bool }

fn peak(p:buf)->u32 {
    let strip:Strip = Strip(p,0);
    let best:u32 = 0;
    for i in 0..countof(Strip,level) {
        if strip.level[i]>best {
            best = strip.level[i];
        }
    }
    strip.ready = true;
    return best;
}
```

`sizeof(Strip)` is 8. `offsetof(Strip,level)` is 1 and `countof(Strip,level)` is 3. The second sample starts at byte 3 and `ready` occupies byte 7. A buffer containing `00 04 00 34 12 05 00 00` yields 4,660 and the last byte becomes 1.

- Index from zero with a `u32`. Even a single-element array needs `[0]`. Arrays stay in their record. Pass the record to share a view.
- A literal or named constant outside the array is a compile error. For other indices, the program evaluates the index once and checks it before reading or evaluating a store's right-hand side. An invalid index traps in Wasm and the guest. Generated C11 calls `abort()`. The C caller remains responsible for the underlying allocation.
- Use `i < countof(Strip,level) && strip.level[i] > 0` to guard a dynamic read. An existing function or record named `countof` keeps its normal call syntax.

The [histogram filter](../examples/histogram.nex) counts bytes with 256 counters. The [array tests](../tests/arrays.mjs) compare C11 and Wasm against a byte layout calculated independently.

### Byte literals and strings

Single quotes denote byte literals. `put` writes a UTF-8 string literal into a buffer. Use the byte count for offsets. The [text suite](../tests/text.mjs) covers escape processing and end-of-buffer writes.

## Grammar outline

The grammar below omits the precedence rules and semantic checks described above. Built-ins can require special arguments or a particular host profile.

```text
file   = import* (constant | record)* function+
module = import* (constant | record)* function*
import = "use" '"' ["@"] module_name ".nex" '"' ";"
constant = "const" id ":" ("u32" | "i32" | "bool") "=" expr ";"
record = "struct" id "{" member ("," member)* [","] "}"
member = id ":" (storage | "[" storage ";" constant_expr "]")
storage = "u32" | "i32" | "bool" | "u8" | "i8" | "u16" | "i16"
field = "." id ["[" expr "]"]
function = "fn" id "(" [param ("," param)*] ")" "->" type block
param  = id ":" type
type   = "u32" | "i32" | "bool" | "buf" | record_name
block  = "{" statement* "}"
statement = "let" param "=" expr ";" | id [field] "=" expr ";"
          | id "(" [expr ("," expr)*] ")" ";"
          | "return" expr ";" | ("write" | "write16" | "write32") "(" expr "," expr "," expr ")" ";"
          | "fill" "(" expr "," expr "," expr "," expr ")" ";"
          | "copy" "(" expr "," expr "," expr "," expr "," expr ")" ";"
          | conditional | "while" expr block | ("break" | "continue") ";"
          | "for" id "in" expr ".." expr block
conditional = "if" expr block ["else" (block | conditional)]
atom   = primary [field]
primary = ("!" | "~" | "-") atom | id | integer | byte | "true" | "false" | "(" expr ")"
       | "match" "(" expr ")" "{" (constant_expr "=>" expr ",")+ "_" "=>" expr [","] "}"
       | ("i32" | "u32") "(" expr ")"
       | "sizeof" "(" record_name ")" | ("offsetof" | "countof") "(" record_name "," id ")"
       | "put" "(" expr "," expr "," string ")"
       | id "(" [expr ("," expr)*] ")" | ("read" | "read16" | "read32") "(" expr "," expr ")"
constant_expr = expr  // restricted to constant operands and operations
expr   = atom (binary_op atom)* ["?" expr ":" expr]
integer = digit (["_"] digit)* | "0x" hex (["_"] hex)* | "0b" bit (["_"] bit)*
bit = "0" | "1"
```
