# API Reference

## Quick Start

```js
import subscript from 'subscript'

// compile and evaluate
let fn = subscript('x + 1')
fn({ x: 2 })  // 3

// or one-liner
subscript('a * b')({ a: 3, b: 4 })  // 12
```


## Evaluate

### Function Call

```js
subscript('a + b')({ a: 1, b: 2 })  // 3
```

Parses and compiles on each call. Use for dynamic expressions.

### Template Tag *(cached)*

```js
subscript`a + b`({ a: 1, b: 2 })  // 3

// same template reuses compiled function
const check = () => subscript`x > 0`
check() === check() // true (cached)

// embed values
const limit = 10
subscript`x > ${limit}`({ x: 15 })  // true
```

### Interpolation

```js
const double = x => x * 2
subscript`${double}(x)`({ x: 5 })  // 10

// embed objects
const math = { pi: 3.14 }
subscript`${math}.pi * r * r`({ r: 2 })  // 12.56

// embed AST nodes
subscript`${['+', 'a', 'b']} * 2`({ a: 1, b: 2 }) // 6
```

**Detection rules:**

| Value | Detected As | Result |
|-------|-------------|--------|
| `5`, `"hi"`, `true` | Primitive | Literal `[, value]` |
| `{a: 1}` | Object | Literal `[, obj]` |
| `x => x * 2` | Function | Literal `[, fn]` |
| `[1, 2, 3]` | Array (number first) | Literal `[, arr]` |
| `'varName'` | String | Identifier (AST) |
| `['+', 'a', 'b']` | Array (string first) | AST node |
| `[, 100]` | Array (undefined first) | AST literal |



## Parse / Compile

```js
import { parse, compile } from 'subscript'

let ast = parse('a + b')
// ['+', 'a', 'b']

let fn = compile(ast)
fn({ a: 1, b: 2 })  // 3
```


## Parse-only entry

Each preset is split into a **parse half** (`feature/`) and an **eval half** (`eval/`). To skip the runtime, import only the parse half:

```js
// just the parser — no compile / operator handlers
import { parse } from 'subscript/feature/jessie.js'

parse('let x = 1; x * 2')
```

Top-level `subscript`, `justin`, `jessie` import both halves; mix individual halves directly when you want a custom subset (`subscript/feature/loop.js` + `subscript/eval/loop.js`).


## Presets

### Subscript

Minimal [common syntax](https://en.wikipedia.org/wiki/Comparison_of_programming_languages_(syntax)) for _JavaScript_, _C_, _C++_, _Java_, _C#_, _PHP_, _Swift_, _Objective-C_, _Kotlin_, _Perl_ etc.:

* `a.b`, `a[b]`, `a(b)` — property access
* `a * b`, `a / b`, `a % b` — multiplicative
* `+a`, `-a`, `a + b`, `a - b` — additive
* `a < b`, `a <= b`, `a > b`, `a >= b` — comparison
* `a == b`, `a != b` — equality
* `!a`, `a && b`, `a || b` — logical
* `~a`, `a | b`, `a & b`, `a ^ b`, `a << b`, `a >> b` — bitwise
* `a++`, `a--`, `++a`, `--a` — increment/decrement
* `a = b`, `a += b`, `a -= b`, `a *= b`, `a /= b`, `a %= b` — assignment
* `a |= b`, `a &= b`, `a ^= b`, `a >>= b`, `a <<= b` — bitwise assignment
* `a, b`, `a; b` — sequences
* `"abc"` — double-quoted strings
* `0.1`, `1.2e3` — decimal numbers

```js
import subscript from 'subscript'

subscript('a.b + c * 2')({ a: { b: 1 }, c: 3 })  // 7
```

### Justin

_Just-in_ is no-keywords JS subset, _JSON_ + _expressions_ ([thread](https://github.com/endojs/Jessie/issues/66)) — extends subscript with:

+ `'abc'` — single-quoted strings
+ `0x1f`, `0b11`, `0o17` — hex, binary, octal
+ `a === b`, `a !== b` — strict equality
+ `a ** b`, `a **= b` — exponentiation
+ `a ?? b`, `a ??= b` — nullish coalescing
+ `a >>> b`, `a >>>= b`, `a ||= b`, `a &&= b` — JS-specific operators
+ `a?.b`, `a?.[b]`, `a?.(b)` — optional chaining
+ `a ? b : c` — ternary
+ `a in b` — membership
+ `...a` — spread
+ `[a, b]`, `{a: b}`, `{a}` — collections
+ `(a, b) => c` — arrow functions
+ `` `a ${x} b` ``, `` tag`...` `` — templates
+ `// foo`, `/* bar */` — comments
+ `true`, `false`, `null`, `undefined`, `NaN`, `Infinity` — literals

```js
import justin from 'subscript/justin.js'

justin`{ x: 1, y: 2+2 }.x`({})  // 1
```

### Jessie

Extends Justin with statements — practical JS subset (inspired by [Jessie](https://github.com/endojs/Jessie)).

+ `if (c) a`, `if (c) a else b`
+ `while (c) body`, `do { body } while (c)`
+ `for (init; cond; step) body`, `for (x of iter) body`, `for (x in obj) body`
+ `{ a; b }` — block scope
+ `let x`, `const x = 1`, `var x = 1`, `const {a, b} = x`
+ `break`, `continue`, `return x` (inside functions only)
+ `throw x`, `try { } catch (e) { } finally { }`
+ `function f(a, b) { }`, `async function`, `function*`, `await`, `yield`, `yield*`
+ `class X { }`, `class X extends Y { }`, `*gen() {}` methods, `static *gen() {}`
+ `using x = res` (explicit resource management; contextual — `using` stays a valid identifier)
+ `typeof x`, `void x`, `delete x`, `x instanceof Y`
+ `new X()`, `new X(a, b)`
+ `import`, `export`
+ `switch (x) { case a: ...; default: ... }`
+ `{ get x() {}, set y(v) {} }`
+ `/pattern/flags` — regex

```js
import jessie from 'subscript/jessie.js'

jessie`
  function fac(n) {
    if (n <= 1) return 1;
    return n * fac(n - 1)
  };
  fac(5)
`({})  // 120

// Top-level return is invalid (same as JS) — use expressions:
jessie`a + b`({ a: 1, b: 2 })  // 3
```

#### Async/Await

Async functions return promises. `await` works in return position:

```js
// Works: await in return
jessie`async function f() { return await Promise.resolve(42) }`({ Promise })

// Limitation: await in assignment returns Promise, not value
// let x = await y; x * 2  →  NaN (x is Promise)
```

#### Differences from JS

A valid program gives the values, errors and effects of strict JS, except:

+ The top of a program is its context: `let`, `const`, `function` and `class` there become properties of the context, and `f()` gets the context as `this`. Inside a function or a block they are its own.
+ A name that is not there reads `undefined`, and assigning it creates it in the context.
+ `arguments` is such a name: use `...args`.
+ `await` gives a value only in `return` (see above).
+ `using`, `function*`, `yield`, `for await` and `new.target` parse but are not evaluated: they throw.
+ `import` and `export` do nothing.
+ A label stands only on a loop.
+ `super.x` is read and called, not assigned.
+ `(a?.b)()` and `delete a?.b.c` give `undefined` and `true` where `a.b` is nullish and JS throws.
+ `#x` of a class is hidden from enumeration, not from code outside the class.
+ `name` and `length` of a function or a class are not those of its source, `f + ''` is not the source, and messages of errors differ.
+ `constructor`, `prototype` and `__*` read `undefined` ([safety](./README.md#safety)).

A program is not checked. What JS refuses may run: `const` assigned again, a name read before its `let` (`undefined`) or declared twice, `break` outside a loop, a `try {}` alone.

#### ASI (Automatic Semicolon Insertion)

Jessie supports JS-style ASI – newlines at statement level act as semicolons:

```js
jessie('a = 1\nb = 2\na + b')({})  // 3
```

ASI precedence can be customized via `prec.asi`:

```js
import { prec } from 'subscript/parse.js'

prec.asi = 0       // disable ASI (require explicit semicolons)
prec.asi = 150     // ASI even inside expressions (newline always separates)
delete prec.asi    // restore default (prec[';'])

import 'subscript/feature/asi.js
```


## Extend Parser

### `binary(op, prec, right?)`

Binary operator `a ⚬ b`, optionally right-associative.

```js
import { binary } from 'subscript'

binary('%%', 110)  // modulo precedence
// parses: a %% b → ['%%', 'a', 'b']
```

### `unary(op, prec, post?)`

Unary operator, either prefix `⚬a` or postfix `a⚬`

```js
import { unary } from 'subscript'

unary('√', 150)       // prefix: √x
unary('°', 150, true) // postfix: x°
```

### `nary(op, prec, right?)`

N-ary (sequence) operator like a; b; or a, b, allows empty slots.

```js
import { nary } from 'subscript'

nary(';', 10, true)  // a; b; c → [';', 'a', 'b', 'c']
```

### `group(op, prec)`

Group construct, like `[a]`, `{a}` etc.

```js
import { group } from 'subscript'

group('()', 200)  // (a) → ['()', 'a']
group('[]', 200)  // [a] → ['[]', 'a']
```

### `access(op, prec)`

Member access operator, like `a[b]`, `a(b)` etc.

```js
import { access } from 'subscript'

access('()', 180)  // a(b) → ['()', 'a', 'b']
access('[]', 180)  // a[b] → ['[]', 'a', 'b']
```

### `literal(op, value)`

Keyword literals:

```js
import { literal } from 'subscript'

literal('nil', null)
literal('yes', true)
```

### `token(op, prec, map)`

Low-level token handler:

```js
import { token } from 'subscript'

// Ternary: a ? b : c
token('?', 25, left => {
  if (!left) return  // needs left operand
  const then = expr(0)
  skip()  // skip ':'
  const els = expr(24)
  return ['?', left, then, els]
})
```

### `until(is, read)`

A delimiter that is an operator or a name elsewhere. Every expression in `read` ends where `is` takes what stands next, except in brackets. `until(null, read)` lifts the delimiter around.

```js
import { keyword, until, expr, word, skip } from 'subscript'

// ML: let x = a in b, where `in` is membership too
keyword('let', 200, () => {
  const head = until(() => word('in'), () => expr(5))
  skip(2)  // skip 'in'
  return ['let', head, expr(5)]
})
// let x = (a in b) in c → ['let', ['=', 'x', ['()', ['in', 'a', 'b']]], 'c']
```

### `within(end, read)`

What a bracket encloses, where one `expr(prec, end)` is not enough. `read` begins past the opening bracket, `end` is the code of the closing one.

```js
import { token, within, until, expr, word, skip } from 'subscript'

// Python: [x * 2 for x in xs]
token('[', 200, left => !left && within(93, () => {
  const item = until(() => word('for'), () => expr())
  skip(3)  // skip 'for'
  const name = until(() => word('in'), () => expr())
  skip(2)  // skip 'in'
  return ['for', name, expr(), item]
}))
// → ['for', 'x', 'xs', ['*', 'x', [, 2]]]
```

### `eol()`

Goes to the next token: is it on a new line?

```js
import { keyword, eol, expr } from 'subscript'

// Ruby: puts, or puts x on one line
keyword('puts', 5, () => eol() ? ['puts'] : ['puts', expr(5)])
```

> [!NOTE]
> When extending operators that share a prefix (like `=`, `==`, `===`), **import shorter operators first** so longer ones are checked first in the token chain.
> This applies to: `=`/`==`/`===`, `!`/`!=`/`!==`, `|`/`||`, `&`/`&&`, etc.


## Extend Compiler

### `operator(op, handler)`

Register evaluator for an operator.

```js
import { operator, compile } from 'subscript'

operator('%%', (a, b) => {
  const ea = compile(a), eb = compile(b)
  return ctx => ((ea(ctx) % eb(ctx)) + eb(ctx)) % eb(ctx)
})

subscript`-5 %% 3`()  // 1 (true modulo)
```

Pass `ctx` on to the evaluators of the parts, and read a name with one of its own, `compile('name')`, rather than as `ctx.name`: inside a function or a block of the program `ctx` is a scope of it, not your context.

### `operators`

Registry object. Override or inspect:

```js
import { operators } from 'subscript'

operators['+']  // current handler
```

### `prop(node, fn)`

Helper for property access patterns. Lives in `eval/access.js` since it's runtime-only:

```js
import { compile, operator } from 'subscript'
import { prop } from 'subscript/eval/access.js'

operator('delete', a => prop(a, (obj, key) => delete obj[key]))
```



## Named Exports

```js
import {
  // Parser
  parse,        // parse(code) → AST
  token,        // define token
  binary,       // define binary op
  unary,        // define unary op
  nary,         // define sequence op
  group,        // define grouping
  access,       // define accessor
  literal,      // define literal

  // Compiler
  compile,      // compile(ast) → fn
  operator,     // register op handler
  operators,    // op registry
  prop,         // prop access helper
  codegen,      // ast → source string
} from 'subscript'
```

## Syntax Tree

AST has simplified lispy tree structure (inspired by [frisk](https://ghub.io/frisk) / [nisp](https://github.com/ysmood/nisp)), opposed to [ESTree](https://github.com/estree/estree):

* portable to any language, not limited to JS;
* reflects execution sequence, rather than code layout;
* has minimal overhead, directly maps to operators;
* simplifies manual evaluation and debugging;
* has conventional form and one-liner docs:

```js
'x'              // identifier
[, 1]            // literal
['+', 'a', 'b']  // binary
['-', 'a']       // unary prefix
['++', 'a', null]  // unary postfix
['?', a, b, c]   // ternary
['if', cond, then, else] // control flow
```

See full [spec](./spec.md)
