// Comprehensive jessie feature tests
import test, { is, throws } from 'tst'
import { parse, compile } from '../subscript.js'
import { prec } from '../parse.js'
import '../jessie.js'

const run = (code, ctx = {}) => compile(parse(code))(ctx)

// === exports ===

test('jessie: exports', async () => {
  const mod = await import('../jessie.js')
  is(typeof mod.parse, 'function')
})

// === inherits justin ===

test('jessie: inherits justin', () => {
  is(parse('a && b'), ['&&', 'a', 'b'])
  is(parse('true'), [, true])
  is(parse('a?.b'), ['?.', 'a', 'b'])
  is(parse('a ?? b'), ['??', 'a', 'b'])
  is(parse('x => x'), ['=>', 'x', 'x'])
  is(parse('[1, 2]'), ['[]', [',', [, 1], [, 2]]])
  is(parse('{a: 1}'), ['{}', [':', 'a', [, 1]]])
})

// === reserved words as member property names ===
// After `.`/`?.` the grammar is an IdentifierName - reserved words are plain names.

test('jessie: reserved words in member access', () => {
  is(parse('record.class.name'), ['.', ['.', 'record', 'class'], 'name'])
  is(parse('record.function.kind'), ['.', ['.', 'record', 'function'], 'kind'])
  is(parse('a.if.else'), ['.', ['.', 'a', 'if'], 'else'])
  is(parse('a?.class'), ['?.', 'a', 'class'])
  is(parse('a?.function'), ['?.', 'a', 'function'])
  is(parse('a. class'), ['.', 'a', 'class'])  // whitespace before name
  is(parse('a.#x'), ['.', 'a', '#x'])         // private name still works
  is(parse('a.b(class X{})'), ['()', ['.', 'a', 'b'], ['class', 'X', null, null]])  // class arg unaffected
  is(run('o.class + o.function', { o: { class: 2, function: 3 } }), 5)
})

// === variables ===

test('jessie: variables', () => {
  is(parse('let x = 1'), ['let', ['=', 'x', [, 1]]])
  is(parse('const y = 2'), ['const', ['=', 'y', [, 2]]])
  is(run('let x = 5; x * 2', {}), 10)
})

// === control flow ===

test('jessie: control flow', () => {
  is(parse('if (x) y'), ['if', 'x', 'y'])
  is(parse('while (x) y'), ['while', 'x', 'y'])
  is(parse('for (;;) x'), ['for', [';', null, null, null], 'x'])
})

test('jessie: standalone if statement', () => {
  is(parse('if (x) y')[0], 'if')
  is(parse('if (x) y').length, 3, 'no else branch')

  const ast = parse('if (x < 0) return -1')
  is(ast[0], 'if')
  is(ast[2][0], 'return')

  let ctx = { x: true, y: 0 }
  run('if (x) y = 1', ctx)
  is(ctx.y, 1)

  ctx = { x: false, y: 0 }
  run('if (x) y = 1', ctx)
  is(ctx.y, 0, 'false condition skips body')
})

// Bracketless nested if/else with body-terminating `;\n` used to lose the
// inner else: ASI set `parse.semi=true` from the `;\n` after `x=1`, and the
// upcoming else-body's parse.step bailed at statement precedence. Regression
// test for that specific dangling-else parse path.
test('jessie: bracketless nested if/else with newlines', () => {
  const src = `if (a)
  if (b) x=1;
  else x=2;
else
  if (b) x=3;
  else x=4;`
  is(parse(src), [';',
    ['if', 'a',
      ['if', 'b', ['=', 'x', [, 1]], ['=', 'x', [, 2]]],
      ['if', 'b', ['=', 'x', [, 3]], ['=', 'x', [, 4]]]],
    null])

  // Same logic, runtime check across all four (a,b) inputs
  const fn = `(a, b) => {
    let res = 0;
    if (a)
      if (b) res = 1;
      else res = 2;
    else
      if (b) res = 3;
      else res = 4;
    return res;
  }`
  const f = run(fn)
  is(f(1, 1), 1, '1,1 → inner-then')
  is(f(1, 0), 2, '1,0 → inner-else')
  is(f(0, 1), 3, '0,1 → outer-else inner-then')
  is(f(0, 0), 4, '0,0 → outer-else inner-else')
})

// === blocks ===

test('jessie: blocks', () => {
  is(parse('{ x; y }'), ['{}', [';', 'x', 'y']])
})

test('jessie: block vs object detection', () => {
  // Blocks - detected by statement keywords
  is(parse('{a;b}'), ['{}', [';', 'a', 'b']])
  is(parse('{let x=1}'), ['{}', ['let', ['=', 'x', [, 1]]]])
  is(parse('{return x}'), ['{}', ['return', 'x']])
  is(parse('{if(1)2}'), ['{}', ['if', [, 1], [, 2]]])

  // Objects - no statement keywords
  is(parse('{}'), ['{}', null])
  is(parse('{a}'), ['{}', 'a'])
  is(parse('{a:1}'), ['{}', [':', 'a', [, 1]]])
  is(parse('{a,b}'), ['{}', [',', 'a', 'b']])

  // Objects - keyword property names
  is(parse('{for:1}'), ['{}', [':', 'for', [, 1]]])
  is(parse('{for:1, title:2}'), ['{}', [',', [':', 'for', [, 1]], [':', 'title', [, 2]]]])
  is(parse('{let:1}'), ['{}', [':', 'let', [, 1]]])
  is(parse('{new:1}'), ['{}', [':', 'new', [, 1]]])
  is(parse('{undefined:1}'), ['{}', [':', 'undefined', [, 1]]])
  is(parse('{if:1, while:2, for:3}'), ['{}', [',', [':', 'if', [, 1]], [':', 'while', [, 2]], [':', 'for', [, 3]]]])
  is(run('{for:1, title:2}'), {for: 1, title: 2})

  // Block evaluation - creates scope, returns last value
  is(run('{let x=1; x+1}'), 2)
  is(run('{let x=1}; x', {x: 5}), 5)  // block scope doesn't leak

  // Object evaluation
  is(run('{}'), {})
  is(run('{a}', {a: 5}), {a: 5})
  is(run('{a:1}'), {a: 1})
})

test('jessie: arrow block vs object', () => {
  is(parse('x => { y }'), ['=>', 'x', ['{}', 'y']])

  // Arrow with block body - returns undefined unless explicit return
  is(run('(()=>{1})()'), undefined)
  is(run('(()=>{a})()'), undefined)
  is(run('(()=>{return 1})()'), 1)
  is(run('(()=>{let x=1; return x})()'), 1)

  // Arrow with expression body - returns value
  is(run('(()=>1)()'), 1)
  is(run('(()=>a)()', {a: 5}), 5)

  // Arrow returning object - needs parens
  is(run('(()=>({a}))()', {a: 5}), {a: 5})
  is(run('(()=>({a:1}))()'), {a: 1})
})

// === return/break/continue ===

test('jessie: return/break/continue', () => {
  is(parse('return x'), ['return', 'x'])
  is(parse('break'), ['break'])
  is(parse('continue'), ['continue'])
})

// === typeof/new ===

test('jessie: typeof', () => {
  is(parse('typeof x'), ['typeof', 'x'])
  is(run('typeof x', { x: 42 }), 'number')
})

test('jessie: new', () => {
  is(parse('new X()')[0], 'new')
  is(parse('new X(a, b)')[1][0], '()')
  is(parse('new a.b.C()')[0], 'new')
  is(parse('new X(a).m(b)'), ['()', ['.', ['new', ['()', 'X', 'a']], 'm'], 'b'])
})

// === try/catch/finally/throw ===

test('jessie: try basic', () => {
  is(parse('try { x }')[0], 'try')
  is(parse('try { x }')[1], 'x')
})

test('jessie: try-catch', () => {
  const ast = parse('try { x } catch (e) { y }')
  is(ast[0], 'try')
  is(ast[1], 'x')
  is(ast[2][0], 'catch')
  is(ast[2][1], 'e')
  is(ast[2][2], 'y')
})

test('jessie: try-finally', () => {
  const ast = parse('try { x } finally { y }')
  is(ast[0], 'try')
  is(ast[1], 'x')
  is(ast[2][0], 'finally')
  is(ast[2][1], 'y')
})

test('jessie: try-catch-finally', () => {
  const ast = parse('try { a } catch (e) { b } finally { c }')
  is(ast[0], 'try')
  is(ast[1], 'a')
  is(ast[2][0], 'catch')
  is(ast[2][1], 'e')
  is(ast[2][2], 'b')
  is(ast[3][0], 'finally')
  is(ast[3][1], 'c')
})

test('jessie: throw', () => {
  is(parse('throw x')[0], 'throw')
  is(parse('throw x')[1], 'x')
  is(parse('throw new Error()')[0], 'throw')
})

// ES2019 optional catch binding: `catch { ... }` (no parameter)
test('jessie: optional catch binding `catch { }`', () => {
  const ast = parse('try { x } catch { y }')
  is(ast[0], 'try')
  is(ast[1], 'x')
  is(ast[2][0], 'catch')
  is(ast[2][1], null) // no binding
  is(ast[2][2], 'y')
})

// Shebang line at file start - skipped to allow `#!/usr/bin/env node` style scripts
test('jessie: shebang `#!` line at file start', () => {
  is(parse('#!/usr/bin/env node\nconst x = 1')[0], 'const')
})

// ASI inserts statement break before `(` after `;\n` so a parenthesized
// expression on a new line starts a new statement rather than being absorbed
// as a call on the previous value.
test('jessie: ASI inserts statement break before `(` after `;\\n`', () => {
  // `let a = 1;\n(1+2)` should parse as two statements, NOT as `let a = 1(1+2)`
  is(parse('let a = 1;\n(1+2)'),
    [';', ['let', ['=', 'a', [, 1]]], ['()', ['+', [, 1], [, 2]]]])
  // `foo();\n(1+2)` should be two statements, NOT `foo()(1+2)`
  is(parse('foo();\n(1+2)'),
    [';', ['()', 'foo', null], ['()', ['+', [, 1], [, 2]]]])
})

// Regression: ASI must fire after a bare let/var/const declaration when the
// next line begins with `(`. Otherwise the call/group operator inside the
// decl initializer's expression-precedence recursion swallows the paren as a
// call on the declarator. Standard JS treats `let a\n(...)` as two
// statements: a declaration and a parenthesized expression statement.
test('jessie: ASI fires after let/var/const decl before `\\n(`', () => {
  // bare `let a` then `(...)` — must be two statements, not `(let a)(...)`
  is(parse('let a\n(1+2)'),
    [';', ['let', 'a'], ['()', ['+', [, 1], [, 2]]]])
  // `let a = 1` (with init) then `(...)` — must NOT eat paren as a call
  is(parse('let a = 1\n(1+2)'),
    [';', ['let', ['=', 'a', [, 1]]], ['()', ['+', [, 1], [, 2]]]])
  // var
  is(parse('var a\n(1+2)'),
    [';', ['var', 'a'], ['()', ['+', [, 1], [, 2]]]])
  // const
  is(parse('const a = 1\n(1+2)'),
    [';', ['const', ['=', 'a', [, 1]]], ['()', ['+', [, 1], [, 2]]]])
})

test('jessie: try-catch compile', () => {
  let ctx = { r: 0 }
  run('try { r = 1 } catch (e) { r = 2 }', ctx)
  is(ctx.r, 1)

  ctx = { r: 0, err: null }
  run('try { throw "oops" } catch (e) { err = e; r = 2 }', ctx)
  is(ctx.r, 2)
  is(ctx.err, 'oops')
})

test('jessie: finally always runs', () => {
  let ctx = { r: 0, f: 0 }
  run('try { r = 1 } finally { f = 1 }', ctx)
  is(ctx.r, 1)
  is(ctx.f, 1)

  ctx = { r: 0, f: 0 }
  run('try { throw 1 } catch (e) { r = e } finally { f = 1 }', ctx)
  is(ctx.r, 1)
  is(ctx.f, 1)
})

// === function declaration ===

test('jessie: function declaration', () => {
  const ast = parse('function f(a) { return a }')
  is(ast[0], 'function')
  is(ast[1], 'f')
  is(ast[2], 'a')
  is(ast[3][0], 'return')
})

test('jessie: function anonymous', () => {
  const ast = parse('function () { x }')
  is(ast[0], 'function')
  is(ast[1], '')
  is(ast[2], null)
  is(ast[3], 'x')
})

test('jessie: function multiple params', () => {
  const ast = parse('function add(a, b) { return a + b }')
  is(ast[0], 'function')
  is(ast[2][0], ',')
  is(ast[2][1], 'a')
  is(ast[2][2], 'b')
})

test('jessie: function compile', () => {
  let ctx = {}
  run('function double(x) { return x * 2 }', ctx)
  is(typeof ctx.double, 'function')
  is(ctx.double(5), 10)

  ctx = { factor: 3 }
  run('function mult(x) { return x * factor }', ctx)
  is(ctx.mult(4), 12)
})

test('jessie: early return', () => {
  let ctx = {}
  run('function guard(x) { if (x < 0) return -1; return x * 2 }', ctx)
  is(ctx.guard(-5), -1, 'early return on negative')
  is(ctx.guard(5), 10, 'normal path')

  ctx = {}
  run('function grade(s) { if (s >= 90) return "A"; if (s >= 80) return "B"; return "C" }', ctx)
  is(ctx.grade(95), 'A')
  is(ctx.grade(85), 'B')
  is(ctx.grade(70), 'C')

  ctx = { called: false }
  run('function maybe(x) { if (!x) return; called = true }', ctx)
  ctx.maybe(false)
  is(ctx.called, false, 'early return prevented side effect')
  ctx.maybe(true)
  is(ctx.called, true, 'no early return, side effect happened')
})

test('jessie: function rest param', () => {
  const ast = parse('function f(a, ...rest) { return rest }')
  is(ast[2][0], ',')
  is(ast[2][2][0], '...')

  let ctx = {}
  run('function sum(first, ...nums) { let t = first; for (let n of nums) t = t + n; return t }', ctx)
  is(ctx.sum(1, 2, 3, 4), 10)
})

// === destructuring ===

test('jessie: array destructure', () => {
  let ctx = {}
  run('let [a, b] = [1, 2]', ctx)
  is(ctx.a, 1)
  is(ctx.b, 2)
})

test('jessie: array destructure skip', () => {
  let ctx = {}
  run('let [a, , c] = [1, 2, 3]', ctx)
  is(ctx.a, 1)
  is(ctx.c, 3)
})

test('jessie: array destructure rest', () => {
  let ctx = {}
  run('let [first, ...rest] = [1, 2, 3, 4]', ctx)
  is(ctx.first, 1)
  is(ctx.rest.join(','), '2,3,4')
})

test('jessie: object destructure', () => {
  let ctx = { obj: { x: 10, y: 20 } }
  run('let {x, y} = obj', ctx)
  is(ctx.x, 10)
  is(ctx.y, 20)
})

test('jessie: object destructure rename', () => {
  let ctx = { obj: { x: 10 } }
  run('let {x: renamed} = obj', ctx)
  is(ctx.renamed, 10)
})

test('jessie: destructure default value', () => {
  let ctx = {}
  run('let [a, b = 99] = [1]', ctx)
  is(ctx.a, 1)
  is(ctx.b, 99)

  ctx = { obj: { x: 10 } }
  run('let {x, y = 42} = obj', ctx)
  is(ctx.x, 10)
  is(ctx.y, 42)
})

test('jessie: nested array destructure', () => {
  let ctx = {}
  run('let [a, [b, c]] = [1, [2, 3]]', ctx)
  is(ctx.a, 1)
  is(ctx.b, 2)
  is(ctx.c, 3)
})

test('jessie: object rest destructure', () => {
  let ctx = {}
  run('let {a, ...rest} = {a: 1, b: 2, c: 3}', ctx)
  is(ctx.a, 1)
  is(ctx.rest.b, 2)
  is(ctx.rest.c, 3)
})

// === module syntax (parse only) ===

test('jessie: import path', () => {
  const ast = parse("import './module.js'")
  is(ast[0], 'import')
  is(ast[1][1], './module.js')
})

test('jessie: default and destructured parameters', () => {
  const ctx = () => ({ o: { p: 3, q: [4, 5] }, d: 9 })
  const run = (src, ctx) => compile(parse(src))(ctx)
  for (const [params, args, expected] of [
    ['x = 4', '', 4],
    ['x = 4', 'null', null],
    ['y, x = y + d', '1', 10],
    ['{ p: x }', 'o', 3],
    ['{ x = 1 } = {}', '', 1],
    ['{ q: [, x] }', 'o', 5],
    ['[a, x = 2]', '[1]', 2],
    ['a, { p }, ...x', '1, o, 2, 3', [2, 3]],
    ['{}, x', 'o, 1', 1]
  ]) {
    is(run(`((${params}) => x)(${args})`, ctx()), expected, `(${params}) => x`)
    is(run(`function f(${params}) { return x }; f(${args})`, ctx()), expected, `function f(${params})`)
  }
  const outer = { x: 0, p: 0 }
  run('((x = 4, { p }) => x)(1, { p: 2 })', outer)
  is(outer, { x: 0, p: 0 }, 'parameters stay local')
})

// each pattern in every place that binds names, valued beside the host engine
test('jessie: binding patterns as JS binds', () => {
  const env = () => ({ o: { p: 3, q: [4, 5], n: null, 'a-b': 8, 0: 9 }, k: 'p', s: new Set([1, 2]), *g() { yield 1; yield 2; throw Error('read too far') } })
  const value = fn => { try { return JSON.stringify(fn(env())) } catch (e) { return e.constructor.name } }
  const bad = []
  for (const [pattern, arg] of [
    ['x', '1'], ['{ p: x = 5 }', 'o'], ['{ n: x = 5 }', 'o'], ['{ z: x = 5 }', 'o'], ['{ x = 5 }', '{}'], ['{ z: { x } = { x: 7 } }', 'o'],
    ["{ 'a-b': x }", 'o'], ['{ 0: x }', 'o'], ['{ [k]: x }', 'o'], ['{ [k + "p"]: x = k }', 'o'], ['{ p, 0: y, ...x }', 'o'], ['{ q: [, x] }', 'o'],
    ['[x]', 's'], ['[, x]', '"ab"'], ['[...x]', 's'], ['[...[, x]]', 's'], ['[y, x]', 'g()'], ['[y, x = y]', '[1]'], ['[[x]]', '[[1]]'],
    ['{ p: x }', 'null'], ['[x]', 'null'], ['[x]', '1'], ['[{}, x]', '[null, 1]'], ['[{}, x]', '[0, 1]'], ['{ length: x }', '"abc"']
  ]) for (const src of [
    `((${pattern}) => x)(${arg})`,
    `(function (${pattern}) { return x })(${arg})`,
    `({ f(${pattern}) { return x } }).f(${arg})`,
    `(() => { let r = { set v(${pattern}) { this.x = x } }; r.v = ${arg}; return r.x })()`,
    `(() => { let ${pattern} = ${arg}; return x })()`,
    `(() => { let r; for (let ${pattern} of [${arg}]) r = x; return r })()`
  ]) {
    const js = value(new Function('env', `const { o, k, s, g } = env; return ${src}`)), got = value(env => compile(parse(src))(env))
    js === got || bad.push(`${src}: ${got}, in JS ${js}`)
  }
  is(bad, [])
})

test('jessie: import default', () => {
  const ast = parse("import X from './x.js'")
  is(ast[0], 'import')
  is(ast[1][0], 'from')
  is(ast[1][1], 'X')
})

test('jessie: import named', () => {
  const ast = parse("import { a, b } from './x.js'")
  is(ast[0], 'import')
  is(ast[1][0], 'from')
  is(ast[1][1][0], '{}')
})

test('jessie: import star', () => {
  const ast = parse("import * as M from './x.js'")
  is(ast[0], 'import')
  is(ast[1][1][0], 'as')
  is(ast[1][1][1], '*')
  is(ast[1][1][2], 'M')
})

test('jessie: export const', () => {
  const ast = parse('export const x = 1')
  is(ast[0], 'export')
  is(ast[1][0], 'const')
})

test('jessie: export default', () => {
  const ast = parse('export default x')
  is(ast[0], 'export')
  is(ast[1][0], 'default')
})

test('jessie: export from', () => {
  const ast = parse("export { a } from './x.js'")
  is(ast[0], 'export')
  is(ast[1][0], 'from')
})

test('jessie: from, as and of are names outside their clauses', () => {
  for (const w of ['from', 'as', 'of'])
    is(parse(`let a = 1\n${w}[0] = a`), [';', ['let', ['=', 'a', [, 1]]], ['=', ['[]', w, [, 0]], 'a']], w + ' starts a statement')
  is(parse('a\nas(1)'), [';', 'a', ['()', 'as', [, 1]]])
  is(parse('x = from + as + of'), ['=', 'x', ['+', ['+', 'from', 'as'], 'of']])
  is(parse("import x\nfrom 'y'"), ['import', ['from', 'x', [, 'y']]])
  is(parse("export { a as 'b c' }"), ['export', ['{}', ['as', 'a', [, 'b c']]]])
  is(parse('for (const [a, of] of x) f(of)'), ['for', ['of', ['const', ['[]', [',', 'a', 'of']]], 'x'], ['()', 'f', 'of']])
  throws(() => parse('a of b'))
})

// === for-of/for-in ===

test('jessie: for-of', () => {
  const ast = parse('for (let x of arr) y')
  is(ast[0], 'for')
  is(ast[1][0], 'of')
  is(ast[1][1][0], 'let')

  let ctx = { arr: [1, 2, 3], sum: 0 }
  run('for (let x of arr) sum = sum + x', ctx)
  is(ctx.sum, 6)
})

test('jessie: for-in/of head re-association', () => {
  // The head's right side is a full expression: ops looser than `in`/`of`
  // (assignment, sequence) must not steal the in/of node — `for (k in o = x)`
  // iterates `o = x`, not assigns to `(k in o)`.
  is(parse('for (s in cm = x) y'), ['for', ['in', 's', ['=', 'cm', 'x']], 'y'])
  is(parse('for (s of a = xs) y'), ['for', ['of', 's', ['=', 'a', 'xs']], 'y'])
  is(parse('for (s in a, b) y'), ['for', ['in', 's', [',', 'a', 'b']], 'y'])
  // multi-level spine: the descent crosses every looser op, not just the top one
  is(parse('for (k in a = b, c) y'), ['for', ['in', 'k', [',', ['=', 'a', 'b'], 'c']], 'y'])
  is(parse('for (k in o == q) y'), ['for', ['in', 'k', ['==', 'o', 'q']], 'y'])
  // an operator as tight as `in` after the source is the source's: the head's keyword is the leftmost
  is(parse('for (k in a > b) y'), ['for', ['in', 'k', ['>', 'a', 'b']], 'y'])
  is(parse('for (k in a in b) y'), ['for', ['in', 'k', ['in', 'a', 'b']], 'y'])
  is(parse('for (const k in a > b ? c : d) y'), ['for', ['in', ['const', 'k'], ['?', ['>', 'a', 'b'], 'c', 'd']], 'y'])
  is(parse('for (k in a instanceof B, c) y'), ['for', ['in', 'k', [',', ['instanceof', 'a', 'B'], 'c']], 'y'])
  is(parse('for (; k in a > b;) y'), ['for', [';', null, ['>', ['in', 'k', 'a'], 'b'], null], 'y'])
  // the head's own keyword is the one read in the head itself: not in a group, a function, a declarator
  is(parse('for (k[a in b] in c > d) y'), ['for', ['in', ['[]', 'k', ['in', 'a', 'b']], ['>', 'c', 'd']], 'y'])
  is(parse('for (i = (a in b > c);;) y'), ['for', [';', ['=', 'i', ['()', ['>', ['in', 'a', 'b'], 'c']]], null, null], 'y'])
  is(parse('for (k in x => { for (q in a > b) z }) y')[1][2][2], ['{}', ['for', ['in', 'q', ['>', 'a', 'b']], 'z']])
  is(parse('for (const {k = a in b} of c) y'), ['for', ['of', ['const', ['{}', ['=', 'k', ['in', 'a', 'b']]]], 'c'], 'y'])
  is(parse('for (let i;\n k in a;\n) y'), ['for', [';', ['let', 'i'], ['in', 'k', 'a'], null], 'y'])
  // `of` and `let` as names in a head
  is(parse('for (let of of xs) y'), ['for', ['of', ['let', 'of'], 'xs'], 'y'])
  is(parse('for (let of = 1;;) y'), ['for', [';', ['let', ['=', 'of', [, 1]]], null, null], 'y'])
  // the registry keeps membership's own precedence, which ASI tells statements by
  is(prec.in, prec['<'])
  // an operator's level is not that of what else begins with it: a regex, a sign, a generator, a method's body
  is([prec['/'], prec['*'], prec['+'], prec['-']], [prec['%'], prec['%'], prec['-'], 110])
  // decl capture: the declaration stays on the iteration variable
  is(parse('for (let x of a = xs) y'), ['for', ['of', ['let', 'x'], ['=', 'a', 'xs']], 'y'])
  is(parse('for (const x in a = xs) y'), ['for', ['in', ['const', 'x'], ['=', 'a', 'xs']], 'y'])
  // `of` takes an assignment expression whole: a comparison and a conditional after it are the source's
  is(parse('for (const g of n > 2 ? a : b) y'), ['for', ['of', ['const', 'g'], ['?', ['>', 'n', [, 2]], 'a', 'b']], 'y'])
  is(parse('for (x of a || b) y'), ['for', ['of', 'x', ['||', 'a', 'b']], 'y'])
  is(parse('for (x of a < b) y'), ['for', ['of', 'x', ['<', 'a', 'b']], 'y'])
  // a comma in a decl head parses as extra declarators — they are really
  // comma-continuations of the source (`for (let x in null, {k: 0})`,
  // test262 for-in/head-decl-expr)
  is(parse('for (let x in null, {k: 0}) y'),
    ['for', ['in', ['let', 'x'], [',', [, null], ['{}', [':', 'k', [, 0]]]]], 'y'])
  is(parse('for (let k in a, b, c) y'), ['for', ['in', ['let', 'k'], [',', 'a', 'b', 'c']], 'y'])
  // 3-part heads and plain in-op expressions stay untouched
  is(parse('for (a = 1; a in b; a++) x')[1][0], ';')
  is(parse('for (x in obj) x'), ['for', ['in', 'x', 'obj'], 'x'])
})

// === accessor get/set ===

test('jessie: get accessor', () => {
  const ast = parse('get x() { return 1 }')
  is(ast[0], 'get')
  is(ast[1], 'x')
})

test('jessie: set accessor', () => {
  const ast = parse('set x(v) { y = v }')
  is(ast[0], 'set')
  is(ast[1], 'x')
  is(ast[2], 'v')
})

// === ASI (automatic semicolon insertion) ===

test('jessie: ASI basic', () => {
  const ast = parse('a\nb')
  is(ast[0], ';')
  is(ast[1], 'a')
  is(ast[2], 'b')
})

test('jessie: ASI before ++ and -- on a new line', () => {
  is(parse('a\n++b'), [';', 'a', ['++', 'b']])
  is(parse('a = b\n--c'), [';', ['=', 'a', 'b'], ['--', 'c']])
  is(parse('a // x\n++\nb'), [';', 'a', ['++', 'b']])
  is(parse('a++\nb'), [';', ['++', 'a', null], 'b'])
  is(parse('a ++'), ['++', 'a', null])
  is(parse('a +\n++b'), ['+', 'a', ['++', 'b']])
  is(run('let a = 1, b = 1\na\n++b\n;[a, b]'), [1, 2])
  is(run('let a = 1\n++a\na'), 2)
})

test('jessie: ASI before ++ and -- sees a line break through comments', () => {
  is(parse('a\n/* c */ ++b'), [';', 'a', ['++', 'b']])
  is(parse('a /*\n*/ --b'), [';', 'a', ['--', 'b']])
  is(parse('a\n/* c */ // d\n/* e */ ++b'), [';', 'a', ['++', 'b']])
  is(parse('a /* c */ ++\nb'), [';', ['++', 'a', null], 'b'])
  is(parse('a /* c */ [b]'), ['[]', 'a', 'b'])
  parse('ab\n++c'), is(parse('a+ ++b'), ['+', 'a', ['++', 'b']], 'a line break of the source before')
})

test('jessie: ASI after a statement before + - /', () => {
  is(parse('return\n-a'), [';', ['return'], ['-', 'a']])
  is(parse('if (a) { b }\n+c'), [';', ['if', 'a', 'b'], ['+', 'c']])
  is(parse('if (a) { b }\n/c/.test(d)'), [';', ['if', 'a', 'b'], ['()', ['.', ['//', 'c'], 'test'], 'd']])
  is(parse('a: while (b) { c }\n-d'), [';', [':', 'a', ['while', 'b', 'c']], ['-', 'd']])
  is(parse('if (a) b\n-c'), ['if', 'a', ['-', 'b', 'c']], 'an expression goes on')
  is(parse('a\n/b/c'), ['/', ['/', 'a', 'b'], 'c'])
  is(run('let f = a => { if (a) { a++ }\n/x/.test("x") && a++; return\n-a }; f(1)'), undefined)
})

test('jessie: a `;` before a line break belongs to its group', () => {
  is(parse('for (;\n;) a'), ['for', [';', null, null, null], 'a'])
  is(parse('for (a; b;\n) c'), ['for', [';', 'a', 'b', null], 'c'])
})

test('jessie: a list of statements of any length', () => {
  for (const s of ['a\n', 'a;', 'a;b\n', 'a; // b\n', '++a\n', 'if (a) { b }\n'])
    for (const w of [s => s, s => `{${s}}`, s => `function f() {${s}}`]) {
      let t = parse(w(s.repeat(2e4)))
      while (t[0] !== ';') t = t.at(-1)
      is(t.length > 2e4, true, s)
    }
  is(parse('a; import b from "c"; export d'), [';', 'a', ['import', ['from', 'b', [, 'c']]], ['export', 'd']])
})

// ECMA-262 §12.10: a line break ends a statement where the next token can't go on from it
test('jessie: ASI after a declaration, a block or an arrow with a body', () => {
  const f = ['function', 'f', null, null], b = ['()', 'b']
  for (const [s, n] of [
    ['function f() {}', f], ['async function f() {}', ['async', f]], ['function* f() {}', ['function*', 'f', null, null]],
    ['class A {}', ['class', 'A', null, null]], ['{ a }', ['{}', 'a']], ['a: { c }', [':', 'a', ['{}', 'c']]],
    ['x = () => {}', ['=', 'x', ['=>', ['()', null], ['{}', null]]]], ['let a', ['let', 'a']], ['let a, c', ['let', 'a', 'c']]
  ]) {
    is(parse(s + '\n-b'), [';', n, ['-', 'b']], s)
    is(parse(s + '\n+b'), [';', n, ['+', 'b']], s)
    is(parse(s + '\n/b/'), [';', n, ['//', 'b']], s)
    is(parse(s + '\n(b)'), [';', n, b], s)
    is(parse(s + '\n`b`'), [';', n, [, 'b']], s)
    is(parse(s + ' // c\n-b'), [';', n, ['-', 'b']], s)
  }
  is(parse('x = function () {}\n-b'), ['=', 'x', ['-', ['function', '', null, null], 'b']], 'an expression goes on')
  is(parse('x = {}\n-b'), ['=', 'x', ['-', ['{}', null], 'b']])
  is(run('let a = 5, b\n-a'), -5)
})

test('jessie: no ASI before ( and ` on a new line within an expression', () => {
  is(parse('x = a\n(b)'), ['=', 'x', ['()', 'a', 'b']])
  is(parse('return a\n(b)'), ['return', ['()', 'a', 'b']])
  is(parse('x = a\n`b`'), ['=', 'x', ['``', 'a', [, 'b']]])
  is(parse('a++\n(b)'), [';', ['++', 'a', null], ['()', 'b']])
  is(run('let f = x => x + 1\nlet a = f\n(2)\na'), 3)
})

test('jessie: a tag after an earlier line', () => {
  is(parse('a\nb`c`'), [';', 'a', ['``', 'b', [, 'c']]])
  is(run('let a = 1\nlet s = t`x${a}`\ns', { t: (p, v) => p.join('_') + v }), 'x_1')
})

test('jessie: a block on a new line after a call or an empty body', () => {
  const call = ['()', 'a', null], b = ['{}', 'b']
  is(parse('a()\n{ b }'), [';', call, b])
  is(parse('class A { static { a()\n{ b } } }'), ['class', 'A', null, ['static', ['{}', [';', call, b]]]])
  is(parse('switch (c) { case 1: a()\n{ b } }'), ['switch', 'c', ['case', [, 1], [';', call, b]]])
  is(parse('class A { a()\n{ b } }'), ['class', 'A', null, [':', 'a', ['function', null, null, 'b']]], 'a method')
  is(parse('x = { a()\n{ b } }'), ['=', 'x', ['{}', [':', 'a', ['function', null, null, 'b']]]])
  is(parse('while (a);\n{ b }'), [';', ['while', 'a', undefined], b])
})

test('jessie: a method named by a keyword', () => {
  for (const k of ['delete', 'return', 'if', 'for', 'typeof', 'new', 'function', 'class', 'let', 'break', 'in']) {
    const m = [':', k, ['function', null, 'a', 'b']]
    is(parse(`x = { ${k}(a) { b } }`), ['=', 'x', ['{}', m]])
    is(parse(`class A { ${k}(a) { b } static ${k}(a) { b } }`), ['class', 'A', null, [';', m, ['static', m]]])
  }
  is(run('({ delete(k) { return k + 1 } }).delete(2)'), 3)
  is(parse('x = { a: async function () {}, b: typeof(c) }'),
    ['=', 'x', ['{}', [',', [':', 'a', ['async', ['function', '', null, null]]], [':', 'b', ['typeof', ['()', 'c']]]]]])
  is(parse('a: { if (b) break a\nc }'), [':', 'a', ['{}', [';', ['if', 'b', ['break', 'a']], 'c']]], 'a label is no key')
})

test('jessie: an async function is called whole', async () => {
  is(parse('(async function () {}())'), ['()', ['()', ['async', ['function', '', null, null]], null]])
  is(await run('(async function () { return 1 }())'), 1)
})

test('jessie: a list of statements of any length runs', () => {
  is(run('let a = 0;' + 'a++\n'.repeat(4e4) + 'a'), 4e4)
})

test('jessie: ASI flat arrays', () => {
  // 2 stmts - both forms should be identical
  is(parse('a;b'), [';', 'a', 'b'])
  is(parse('a\nb'), [';', 'a', 'b'])

  // 3 stmts - flat array, not nested
  is(parse('a;b;c'), [';', 'a', 'b', 'c'])
  is(parse('a\nb\nc'), [';', 'a', 'b', 'c'])
  is(parse('a;b\nc'), [';', 'a', 'b', 'c'])
  is(parse('a\nb;c'), [';', 'a', 'b', 'c'])

  // 4 stmts - all variations flat
  is(parse('a;b;c;d'), [';', 'a', 'b', 'c', 'd'])
  is(parse('a\nb\nc\nd'), [';', 'a', 'b', 'c', 'd'])
  is(parse('a;b\nc;d'), [';', 'a', 'b', 'c', 'd'])
})

test('jessie: ASI return', () => {
  const ast = parse('return\nx')
  is(ast[0], ';')
  is(ast[1][0], 'return')
  is(ast[2], 'x')
})

test('jessie: ASI separates returned accessor keyword identifiers', () => {
  is(parse('return set;\nfor (const x of xs) { y(x) }'),
    [';', ['return', 'set'], ['for', ['of', ['const', 'x'], 'xs'], ['()', 'y', 'x']]])
  is(parse('return get;\nwhile (x) { y }'),
    [';', ['return', 'get'], ['while', 'x', 'y']])
})

test('jessie: no ASI before . after block expression with semicolon', () => {
  is(parse(`f(() => {
    x;
  }).g`), ['.', ['()', 'f', ['=>', ['()', null], ['{}', 'x']]], 'g'])
})

test('jessie: ASI custom precedence', async () => {
  const { prec, parse } = await import('../parse.js')

  // Default: ASI at statement level (prec[';'] = 5)
  // Newline continues expression when inside higher-precedence context
  is(parse('a + b\nc'), [';', ['+', 'a', 'b'], 'c'])
  is(parse('a\n+ b'), ['+', 'a', 'b'], 'continuation token binds')

  // Disable ASI and reimport feature fresh
  prec.asi = 0
  parse.asi = null
  await import('../feature/asi.js?v=disabled')
  let threw = false
  try { parse('a\nb') } catch { threw = true }
  is(threw, true, 'asi=0 disables ASI')

  // High precedence: ASI triggers inside expressions
  prec.asi = 150
  parse.asi = null
  await import('../feature/asi.js?v=high')
  is(parse('a + b\nc'), ['+', 'a', [';', 'b', 'c']], 'ASI inside + rhs')
  is(parse('f(a\nb)'), ['()', 'f', [';', 'a', 'b']], 'ASI inside brackets')
  is(parse('[a, b\nc]'), ['[]', [',', 'a', [';', 'b', 'c']]])
  is(parse('`${a\nb}`'), ['`', [, ''], [';', 'a', 'b'], [, '']])

  // Restore default
  delete prec.asi
  parse.asi = null
  await import('../feature/asi.js?v=restore')
  is(parse('a\nb'), [';', 'a', 'b'])
})

// === compile integration ===

test('jessie: compile integration', () => {
  is(run('1 + 2', {}), 3)
  is(run('let x = 5; x * 2', {}), 10)
  is(run('((x) => x * 2)(5)', {}), 10)

  let ctx = { result: 0 }
  run('if (1) result = 42', ctx)
  is(ctx.result, 42)

  ctx = { sum: 0 }
  run('for (let i = 0; i < 5; i++) sum = sum + i', ctx)
  is(ctx.sum, 10)
})

// === JSON roundtrip ===

test('jessie: JSON roundtrip - variables', () => {
  let ast = parse('let x')
  let restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['let', 'x'])

  ast = parse('let x = 1')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['let', ['=', 'x', [null, 1]]])

  ast = parse('const y = 2')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['const', ['=', 'y', [null, 2]]])
})

test('jessie: JSON roundtrip - for loops', () => {
  let ast = parse('for (x of arr) x')
  let restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['for', ['of', 'x', 'arr'], 'x'])
  let result = []
  run('for (x of arr) result.push(x)', { arr: [1, 2, 3], result })
  is(result, [1, 2, 3])

  ast = parse('for (const x of arr) x')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['for', ['of', ['const', 'x'], 'arr'], 'x'])

  ast = parse('for (let x of arr) x')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['for', ['of', ['let', 'x'], 'arr'], 'x'])

  ast = parse('for (x in obj) x')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['for', ['in', 'x', 'obj'], 'x'])

  ast = parse('for (;;) break')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['for', [';', null, null, null], ['break']])
})

test('jessie: JSON roundtrip - try/catch', () => {
  let ast = parse('try { a } catch (e) { b }')
  let restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['try', 'a', ['catch', 'e', 'b']])

  ast = parse('try { a } finally { c }')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['try', 'a', ['finally', 'c']])

  ast = parse('try { a } catch (e) { b } finally { c }')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['try', 'a', ['catch', 'e', 'b'], ['finally', 'c']])
})

test('jessie: JSON roundtrip - functions', () => {
  let ast = parse('function f(a, b) { c }')
  let restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['function', 'f', [',', 'a', 'b'], 'c'])

  ast = parse('function(x) { y }')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['function', '', 'x', 'y'])

  ast = parse('x => x')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['=>', 'x', 'x'])

  ast = parse('(a, b) => a + b')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['=>', ['()', [',', 'a', 'b']], ['+', 'a', 'b']])
})

test('jessie: JSON roundtrip - property access', () => {
  let ast = parse('a.b')
  let restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['.', 'a', 'b'])

  ast = parse('a?.b')
  restored = JSON.parse(JSON.stringify(ast))
  is(restored, ['?.', 'a', 'b'])
})

test('jessie: compile from JSON-restored AST', () => {
  const cases = [
    ['let x = 5; x * 2', {}, 10],
    ['x => x * 2', {}, fn => fn(5) === 10],
    ['a.b', { a: { b: 42 } }, 42],
    ['a?.b', { a: { b: 42 } }, 42],
    ['a?.b', { a: null }, undefined],
  ]

  for (const [code, ctx, expected] of cases) {
    const ast = parse(code)
    const restored = JSON.parse(JSON.stringify(ast))
    const result = compile(restored)(ctx)
    if (typeof expected === 'function') {
      is(expected(result), true, code)
    } else {
      is(result, expected, code)
    }
  }
})

// === ASI with prefix-only operators ===

test('jessie: ASI before ! on new line', () => {
  is(parse('x\n!y'), [';', 'x', ['!', 'y']])
  is(parse('foo()\n!bar'), [';', ['()', 'foo', null], ['!', 'bar']])
  is(parse('let x = 1\n!y'), [';', ['let', ['=', 'x', [, 1]]], ['!', 'y']])
})

test('jessie: ASI before ~ on new line', () => {
  is(parse('x\n~y'), [';', 'x', ['~', 'y']])
})

test('jessie: ! and ~ still work normally', () => {
  is(parse('!x'), ['!', 'x'])
  is(parse('!!x'), ['!', ['!', 'x']])
  is(parse('~x'), ['~', 'x'])
  is(parse('x != y'), ['!=', 'x', 'y'])
  is(parse('x !== y'), ['!==', 'x', 'y'])
})

test('jessie: ASI before [ on new line', () => {
  is(parse('x\n[0]'), [';', 'x', ['[]', [, 0]]])
  is(parse('foo()\n[0]'), [';', ['()', 'foo', null], ['[]', [, 0]]])
})

test('jessie: no ASI before [ on same line or inside expression', () => {
  is(parse('x[0]'), ['[]', 'x', [, 0]])
  is(parse('x ["a"]'), ['[]', 'x', [, 'a']])
  is(parse('{x:1}["x"]'), ['[]', ['{}', [':', 'x', [, 1]]], [, 'x']])
})

test('jessie: no ASI before + on new line (continuation)', () => {
  is(parse('x\n+ y'), ['+', 'x', 'y'])
  is(parse('x\n- y'), ['-', 'x', 'y'])
})

test('jessie: no ASI before . on new line (continuation)', () => {
  is(parse('a\n.b'), ['.', 'a', 'b'])
})

test('jessie: ASI after `}` of statement block before `[` / `(`', () => {
  is(parse('{x;y}[a,b]=rhs'), [';', ['{}', [';', 'x', 'y']], ['=', ['[]', [',', 'a', 'b']], 'rhs']])
  is(parse('if (x) { y }\n[a]'), [';', ['if', 'x', 'y'], ['[]', 'a']])
  is(parse('if (x) { y }\n(z)'), [';', ['if', 'x', 'y'], ['()', 'z']])
})

test('jessie: no ASI before `(` after expression continuation', () => {
  is(parse('a\n(b)'), ['()', 'a', 'b'])
  is(parse('(function name(){\n  return 1\n})\n()'),
    ['()', ['()', ['function', 'name', null, ['return', [, 1]]]], null])
})

test('jessie: labeled control statements preserve control node shape', () => {
  is(parse('outer: while(c){ body }'), [':', 'outer', ['while', 'c', 'body']])
})

test('jessie: ASI after arrow block body before next let', () => {
  is(
    parse('let f = () => { return 1 }\nlet a = [1, 2]'),
    [';',
      ['let', ['=', 'f', ['=>', ['()', null], ['{}', ['return', [, 1]]]]]],
      ['let', ['=', 'a', ['[]', [',', [, 1], [, 2]]]]]
    ]
  )
})

test('jessie: a case tests an expression, its commas included', () => {
  is(parse('switch (x) { case a, b: y; break; case 1: z }'),
    ['switch', 'x', ['case', [',', 'a', 'b'], [';', 'y', ['break']]], ['case', [, 1], 'z']])
  is(parse('switch (x) { case a ? b : c, d, e: y }'),
    ['switch', 'x', ['case', [',', ['?', 'a', 'b', 'c'], 'd', 'e'], 'y']])
  throws(() => parse('switch (x) { case a,: y }'))
})

test('jessie: a switch cut short is an error, not a hang', () => {
  for (const src of ['switch (x) {', 'switch (x) { case 1: a', 'switch (x) { case 1: a) }', 'switch (x) { case 1: a; ] }', 'switch (x) { default: ) }'])
    throws(() => parse(src), src)
})

test('jessie: ASI stops before switch case boundary', () => {
  is(
    parse(`switch (x) {
      case 1:
        a
        b
      case 2:
        c
    }`),
    ['switch', 'x', ['case', [, 1], [';', 'a', 'b']], ['case', [, 2], 'c']]
  )
})

test('jessie: if with bracket body (no block)', () => {
  is(parse('if (x) [a]'), ['if', 'x', ['[]', 'a']])
})

test('jessie: for-of array destructure', () => {
  is(parse('for (let [a, b] of arr) { }'),
    ['for', ['of', ['let', ['[]', [',', 'a', 'b']]], 'arr'], null])
})
