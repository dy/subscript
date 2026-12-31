// Jessie reads a program as JavaScript does. The reference is the engine that runs the test: it takes the source or
// refuses it, and a tree, printed and run there, does what the source does
import test, { is, throws } from 'tst'
import jessie, { parse } from '../jessie.js'
import { codegen } from '../util/stringify.js'

const env = () => ({ o: { a: 1, b: 2 }, none: {}, n: null, xs: [1, 2, 3], c: 4 })

// What a program logs and returns, or the error it throws. Sloppy code: Annex B is a script's
const does = (src, out = []) => {
  const e = { log: (...x) => { out.push(x) }, ...env() }
  try { out.push(Function(...Object.keys(e), src)(...Object.values(e))) } catch (e) { out.push(e.name) }
  return JSON.stringify(out)
}
const takes = (read, src) => { try { return read(src), true } catch { return false } }
const engine = src => Function(src)

// The source is valid, and what is read of it does the same
const same = (src, tree = parse(src)) => {
  is(takes(engine, src), true, `the engine takes ${src}`)
  is(does(codegen(tree)), does(src), src)
}
const refused = src => is([takes(engine, src), takes(parse, src)], [false, false], `refused: ${src}`)

test('syntax: a for head is one on any lines', () => {
  const gaps = ['', ' ', '\n', '\n\n', ' // c\n', ' /* c */ \n', '\r\n']
  for (const init of ['', 'let i = 0', 'i = 0, j = 1'])
    for (const cond of ['', 'i < 3', 'i in o'])
      for (const step of ['', 'i++']) {
        const tree = ['for', [';', ...[init, cond, step].map(s => s ? parse(s) : null)], 'x']
        for (const a of gaps) for (const b of gaps) {
          const src = `for (${init};${a}${cond};${b}${step}) x`
          is(takes(engine, src), true)
          is(parse(src), tree, src)
          is(parse(`for (${a}${init}${b};${cond}${a};${step}${b}) x`), tree)
        }
      }
  same('let i = 0; for (;\ni < 3;\ni++) log(i)')
  same('let i = 0; for (;\n\n;\n) { log(i); if (i++ > 2) break }')
  same('for (let f = () => { log(1);\nreturn 0 };\nf();\n) {}')
  same('for (const x of xs\n[0] ? [1] : []) log(x)')
  same('for (let of;\nc;\nc = 0) log(of)')
  // no line break ends a statement there
  refused('for (a\nb; c; d) x')
  refused('for (;\na\nb;) x')
})

test('syntax: for (var x = 1 in o), Annex B.3.5', () => {
  const head = src => parse(src)[1]
  is(head('for (var x = 1 in o) c'), ['in', ['var', ['=', 'x', [, 1]]], 'o'])
  is(head('for (var x = 1 in o, n) c'), ['in', ['var', ['=', 'x', [, 1]]], [',', 'o', 'n']])
  is(head('for (var x = c || 1 in o in n) c'), ['in', ['var', ['=', 'x', ['||', 'c', [, 1]]]], ['in', 'o', 'n']])

  const programs = [
    'for (var x = 1 in o) log(x); return x',
    'for (var x = 1 in none) log(x); return x',
    'for (var x = 1 in n) log(x); return x',
    'for (var x = (log("x"), 1) in log("o"), o) log(x)',
    // `in` is membership in brackets, in a function, and between `?` and `:`
    'for (var x = ("a" in o) in none); return x',
    'for (var x = ["a" in o][0] in none); return x',
    'for (var x = c ? "a" in o : 1 in none); return x',
    'for (var x = c ? c ? "a" in o : 1 : 2 in none); return x',
    'for (var x = function () { return "a" in o } in none); return x()',
    'for (var x = () => { for (var y = 1 in o) log(y); return "a" in o } in none); return x()',
    // and in every head with a `;`
    'for (var x = c ? "a" in o : 1; x; x = 0) log(x)',
    'for (var x = c ? ("a" in o) : 1; x; x = 0) log(x)',
    'for (var x = "a"; x in o; x += "z") log(x)',
    'for (var x = 0; x < 2; "a" in o && x++) log(x)'
  ]
  for (const src of programs) {
    same(src)
    is(JSON.stringify(jessie(`((log) => { ${src} })(log)`)({ ...env(), log: x => x })), JSON.stringify(Function('log', ...Object.keys(env()), src)(x => x, ...Object.values(env()))), `run: ${src}`)
  }
  same('for (var x = k => k in o); return x("a")'.replace(')', ' in none)'))
  // something stands before the `in`, a name `let` too
  for (const src of ['for (in o) x', 'for (\nin o in n) x', 'for (in; c;) x']) refused(src)
  is(head('for (let in of) c'), ['in', 'let', 'of'])
  // what a head leaves is not its own: an error in one, then a membership
  throws(() => parse('for (var x = 1 +'))
  is(parse('a in b'), ['in', 'a', 'b'])
})

test('syntax: escapes of a string', () => {
  const both = s => is(parse(`"${s}"`), [, Function(`return "${s}"`)()], JSON.stringify(s))
  // \0 to \999, a digit or a letter after it
  for (let i = 0; i < 1000; i++) for (const s of new Set([`${i}`, `${i}`.padStart(2, 0), `${i}`.padStart(3, 0)])) for (const end of ['', '0', '7', '8', 'a']) both('\\' + s + end)
  both('\\033[1m\\0')
  // a line continued
  for (const br of ['\n', '\r', '\r\n', '\u2028', '\u2029']) both(`a\\${br}b`)
  both('a\u2028b')
})

test('syntax: /=/ where an operand is due', () => {
  const re = ['//', '=']
  is(parse('x & /=/'), ['&', 'x', re])
  is(parse('a && /=/.test(b)'), ['&&', 'a', ['()', ['.', re, 'test'], 'b']])
  for (const op of ['+', '-', '*', '/', '%', '**', '<', '>', '<=', '>=', '==', '!=', '===', '!==', '&', '|', '^', '<<', '>>', '>>>', '&&', '||', '??', 'in', 'instanceof', ',', '=', '+=', '/=', '&&=']) {
    is(parse(`a ${op} /=/`), [op, 'a', re], op)
    is(parse(`a ${op} /=b/g`), [op, 'a', ['//', '=b', 'g']], op)
    is(takes(engine, `a ${op} /=/`), true)
  }
  for (const op of ['+', '-', '!', '~', 'typeof', 'void', 'delete', 'new']) is(parse(`${op} /=/`), [op, re], op), is(takes(engine, `${op} /=/`), true)
  same('return c && /=/.test("a=b")')
  same('return c ? !/=/.test("a") : /=/')
  same('return new /=/.constructor("a")')
  refused('a./=/')
  // after one it is the operator, over a line break too
  is(parse('a /= b'), ['/=', 'a', 'b'])
  is(parse('a\n/= b'), ['/=', 'a', 'b'])
  is(parse('a /= /=/ / b'), ['/=', 'a', ['/', re, 'b']])
})

test('syntax: a member of a number: 1..x', () => {
  is(parse('1..x'), ['.', [, 1], 'x'])
  is(parse('0..x'), ['.', [, 0], 'x'])
  is(parse('1_0..x.y'), ['.', ['.', [, 10], 'x'], 'y'])
  is(parse('1..x + 1.'), ['+', ['.', [, 1], 'x'], [, 1]])
  for (const n of ['1.', '0.', '10.', '1.5', '.5', '1e3', '0x1', '1 ', '1. ', '1.\n', '1_0.'])
    for (const dot of ['.', '.\n', './**/', '?.']) same(`return ${n}${dot}toFixed(1)`)
  refused('1...x')
  refused('1...5')
  refused('1._x')
  refused('1.0..x')
  refused('0x1..x')
  refused('1..2')
  refused('1.2.3')
})

// In a process of its own: the operator would stay for the other tests
test.fork('syntax: 1..5 is a range where the dialect has one', { data: new URL('../', import.meta.url).href }, async ({ is }, root) => {
  const { default: jessie, parse } = await import(root + 'jessie.js')
  await import(root + 'feature/op/range.js')
  await import(root + 'eval/op/range.js')
  is(jessie('1..3')(), [1, 2, 3])
  is(jessie('1..<3')(), [1, 2])
  is(jessie('1.5..3')(), [1.5, 2.5])
  is(parse('1..x'), ['..', [, 1], 'x'])
  is(jessie('1.5.toFixed(0)')(), '2')
})

test('syntax: flags of a regex', () => {
  for (const f of ['d', 'v', 'g', 'dg', 'gv', 'dgimsuy', 'dgimsvy']) {
    is(parse(`/a/${f}`), ['//', 'a', f])
    is(jessie(`/a/${f}`)().flags, Function(`return /a/${f}`)().flags)
  }
  refused('/a/x')
  refused('/a/dx')
})

test('syntax: an empty statement with a label', () => {
  const l = [':', 'L', null]
  is(parse('L:;\na'), [';', l, 'a'])
  is(parse('L:;a'), [';', l, 'a'])
  is(parse('L:\n;\na'), [';', l, 'a'])
  is(parse('L: M:;\na'), [';', [':', 'L', [':', 'M', null]], 'a'])
  is(parse('if (a) L:;\nelse b'), ['if', 'a', l, 'b'])
  is(parse('while (a) L:;\nb'), [';', ['while', 'a', l], 'b'])
  is(parse('x => { L:;\na }'), ['=>', 'x', ['{}', [';', l, 'a']]])
  for (const src of ['L:;', 'L: ;\nlog(1)', 'L:;log(1)', '{ L:; }log(1)', 'L:;\nfor (const x of xs) log(x)', 'L: M:;\n{ log(1) }', 'if (n) L:;\nlog(1)', 'switch (1) { case 1: L:;\nlog(1); default: M:; }'])
    same(src)
  // a key has a value
  for (const src of ['({ a:; })', '({ a:;\n b })', '({ a: /**/ ; })', 'x = { a:;\n}', 'f({ a:; })', 'class A { a:; }']) refused(src)
})

test('syntax: a number after a member, or on a new line, is no name of it', () => {
  const fn = ['function', null, null, null]
  is(parse('class A { m() {} .5() {} }'), ['class', 'A', null, [';', [':', 'm', fn], [':', [, .5], fn]]])
  for (const m of ['m() {}', 'get a() {}', 'set a(v) {}', '*m() {}', 'async m() {}', 'async *m() {}', '["k"]() {}', '"k"() {}', '7() {}', '.7() {}', '#p() {}', 'static m() {}', 'static get a() {}', 'static {}', 'f = 1;', 'f;', 'f = 1\n', 'f = o.a\n', 'f\n', 'static f\n'])
    for (const next of ['.5() {}', '.5 = 2', '.5', 'get .5() {}', 'static .5() {}'])
      same(`class A { ${m} ${next} } return [A, A.prototype, new A].map(x => Object.getOwnPropertyNames(x).sort())`)

  refused('class A { f .5() {} }')
  refused('class A { static f .5() {} }')

  is(parse('a\n.5'), [';', 'a', [, .5]])
  same('let r = c\n.5.toFixed(1); return r')
  same('if (c) {} .5\nreturn c')
  same('return o\n.a')
  is(parse('a.b.c.0'), ['.', ['.', ['.', 'a', 'b'], 'c'], [, 0]], 'an index of a tuple is the dialect\'s own')
})

test('syntax: a for-of head walks one expression', () => {
  for (const x of ['x', 'const x', 'let x', 'var x', '[x]']) {
    refused(`for (${x} of a, b) ;`)
    refused(`for (${x} of a, b, c) ;`)
    refused(`for (${x} of a\n, b) ;`)
    for (const [read, src] of [[parse, `for await (${x} of a, b) ;`], [engine, `async () => { for await (${x} of a, b) ; }`]]) is(takes(read, src), false, src)
    is(takes(engine, `for (${x} of (a, b)) ;`), true)
    is(parse(`for (${x} of (a, b)) c`), ['for', ['of', parse(x), ['()', [',', 'a', 'b']]], 'c'])
  }
  same('for (var x of (1, xs)) log(x)')
  same('for (var x in 1, o) log(x)')
})

test('syntax: a line break in a comment is one after yield and async', () => {
  const each = body => `for (const x of (function* () { ${body} })()) log(x)`
  for (const gap of ['\n', ' // c\n', ' /* c\n */ ', ' /* c */ \n']) {
    same(each(`yield${gap}log(1)`))
    same(each(`log(yield${gap})`))
    same(`const async = 2, y = 3; let x; x = async${gap}y => 1; return typeof x`)
    same(`const async = 2; async${gap}function f() { return 1 } return typeof f()`)
    same(`return${gap}1`)
    refused(`throw${gap}1`)
    same(`for (const x of xs) { log(x); break${gap}log(2) }`)
  }
  same(each('yield /* c */ 1'))
  same('let x = async /* c */ y => 1; return typeof x')
  // the line break before the word is not after it
  for (const src of ['c\nreturn 1 c', 'c\nthrow 1 c', 'c\nreturn /a/x', 'a: for (;;) { c\nbreak a c }', 'a: for (;;) { c\ncontinue a c }']) refused(src)
  same('a: for (const x of xs) { log(x)\nbreak a }')
})

test('syntax: a keyword is a key where an item begins, not in an operand', () => {
  const words = ['if', 'return', 'typeof', 'class', 'yield', 'let', 'async', 'new', 'true', 'null', 'get', 'in', 'function', 'case', 'default', 'this']
  for (const w of words) same(`return { ${w}: 1 }`), same(`return { a: 0, ${w} : 1, b: 2 }.${w}`), same(`return { a: 0, ${w}\n: 1 }`)
  const each = body => `for (const x of (function* () { ${body} })()) log(x)`
  // printed, the name and the operator are one: the tree tells them
  is(parse('a ? yield : b'), ['?', 'a', ['yield'], 'b'])
  is(parse('switch (x) { case yield: b }'), ['switch', 'x', ['case', ['yield'], 'b']])
  is(parse('({ yield: a ? yield : b })'), ['()', ['{}', [':', 'yield', ['?', 'a', ['yield'], 'b']]]])
  is(parse('a ? undefined : b'), ['?', 'a', parse('undefined'), 'b'])
  same(each('log(c ? yield : 2)'))
  same(each('log(n ? 1 : c ? yield : 2)'))
  same(each('return { a: c ? yield : 2 }'))
  same(each('switch (undefined) { case yield: log(1) }'))
  same('return typeof (c ? this : 1)')
  same('return [c ? undefined : 1, c ? null : 1, c ? true : 1]')
})

test('syntax: let is a name in a for head before `in`', () => {
  same('var let = "z"; for (let in o) log(let)')
  same('for (let of of xs) log(of)')
  same('for (let of in o) log(of)')
  refused('for (let of xs) x')
})

test('syntax: a line break parts the two tokens it is between, no later ones', () => {
  for (const src of ['a\nb c', 'c\n1 2', "c\n'b' c", 'c = 1\nn = 2 c', 'if (c) {}\nn c', 'let a = 1\na a', '{ c\nn c }', 'c;\nn c', 'c /*\n*/ n c', '() => { c\nn c }', 'c\nc 1n'])
    refused(src)
  same('log(1)\nlog(2)\n\nlog(3) // c\nlog(4) /*\n*/ log(5)')
  // a generator's `*` begins a member after a line break or a body
  for (const src of ['class A { a *x() {} }', '({ a *x() {} })']) refused(src)
  for (const src of ['a\n*x() { yield 1 }', 'a() {} *x() { yield 1 }']) same(`class A { ${src} } return [...new A().x()]`)
  same('if (c) {} log(1)\nfor (const x of xs) {} log(2)\ndo {} while (n) log(3)')
  same('if (n) log(1);\nelse log(2);\n{ log(3);\n}\n;log(4);\n;\nlog(5)')
  same('switch (c) { case 4: log(1);\nlog(2);\ncase 5: log(3)\nlog(4); default: log(5);\n}')
  // a `;` that begins a line is another one (read as the one before it, it has no end)
  is(parse('a;\n;b'), [';', 'a', null, 'b'])
  for (const src of ['log(1);\n;', '{ log(1);\n; }', 'log(1)\n;\n;log(2)']) same(src)
  // what is tried and left moves nothing
  same('const async = x => x, get = 1, a = 2\nlog(async(1))\nlog(get)\nlog(a\n* get)\nreturn async `${ 1 }`[0][0]')
})

test('syntax: a parse leaves nothing to the next one, read or refused', () => {
  for (const src of ['', '\n', ';\n', 'a', 'a;\n', 'a;\n(', '{ a;\n', '{ a }', 'x = {}\n)', 'x = { a\nb }', '[a\nb]', 'class A { get\nx }', 'switch (a) { case 1: a;\nb c }'])
    for (let twice = 0; twice < 2; twice++) {
      takes(parse, src)
      refused('c n'), takes(parse, src)
      refused(' n c'), takes(parse, src)
      is(parse('do a; while (b) c'), [';', ['do', 'a', 'b'], 'c']), takes(parse, src)
      is(parse('{ a;\n}\nb'), [';', ['{}', 'a'], 'b'])
    }
})

test('syntax: a `}` ends a statement and a member, not an operand', () => {
  for (const x of ['{}', '{ a: 1 }', '() => {}', 'async () => {}', 'function () {}', 'async function () {}', 'class {}', 'class { m() {} }', 'new class {}', 'n ? {} : {}', '{} + {}', 'y = {}']) {
    for (const src of [`x = ${x}`, `return ${x}`, `throw ${x}`, `var x = ${x}`, `if (c) x = ${x}`, `L: x = ${x}`, `class A { a = ${x}`, `class A { static a = ${x}`]) {
      const end = src.startsWith('class') ? ' }' : ''
      refused(`${src} b${end}`), refused(`() => { ${src} b${end} }`)
      for (const gap of ['\n', ';', ' // c\n', ' /*\n*/ ']) is(takes(parse, `${src}${gap}b${end}`), true, `${src}${gap}b${end}`)
    }
    refused('x = `${' + x + '}` b'), refused('f`${' + x + '}` b'), refused(`o[${x}] b`)
    refused(`f(${x} b)`), refused(`[${x} b]`), refused(`({ a: ${x} b })`)
    same(`return [{ a: ${x}, b: 1 }, ${x}].length`)
  }
  for (const src of ['{}', 'if (n) {}', 'if (n) {} else {}', 'for (;n;) {}', 'do {} while (n)', 'try {} catch {}', 'switch (n) {}', 'L: {}', 'L: while (n) {}', 'function f() {}', 'async function f() {}', 'class A {}', 'class A { m() {} }', 'class A extends class {} {}'])
    for (const next of ['log(1)', 'function g() {}', '{ log(2) }']) same(`${src} ${next}`), same(`{ ${src} ${next} }`)
  for (const m of ['m() {}', 'get a() {}', 'set a(v) {}', '*m() {}', 'async m() {}', 'async *m() {}', '[c]() {}', "'k'() {}", '#k() {}'])
    for (const s of ['', 'static ']) for (const next of ['b', 'static b = 1', '*g() {}', '[c]', 'get g() {}']) same(`class A { ${s}${m} ${next} }`)
  same('class A { static {} static { log(1) } b }')
  // no block after `export`, but a list
  for (const src of ['export {} y', 'export { a } y', "export { a } from 'c' y", 'export default {} y', 'export const a = {} y', 'let { a } y']) throws(() => parse(src), SyntaxError, src)
  for (const src of ['{}', '{ a as b, c as default }'])
    for (const next of ['(y)', '[y]', '-y', '`y`', '/a/g', 'y']) is(parse(`export ${src}\n${next}`), [';', parse(`export ${src}`), parse(next)], `${src} ${next}`)
  for (const src of ['function () {}', 'function f() {}', 'async function () {}', 'class {}', 'class A {}'])
    is(parse(`export default ${src} y`)[0], ';', src), is(parse(`export default ${src}\ny`)[0], ';', src)
})

test('syntax: a line break after `get` and `set` ends a statement, not a member', () => {
  const kinds = (src, o = Function(`return ${src}`)()) => Object.entries(Object.getOwnPropertyDescriptors(o)).map(([k, d]) => k + (d.get ? ' get' : d.set ? ' set' : '')).filter(k => !/^(length|name|prototype)/.test(k))
  for (const gap of ['\n', '\r', '\n\n', ' // c\n', ' /*\n*/ '])
    for (const name of ['x', "'x'", '[1]', '1', 'get', 'if'])
      for (const [kw, args] of [['get', '()'], ['set', '(v)']])
        for (const body of [' {}', '\n{}']) {
          const m = kw + gap + name + args + body, node = parse(`x = { ${kw} ${name}${args}${body} }`)[2][1]
          is(kinds(`{ ${m} }`).length, 1, m), is(kinds(`class { static ${m} }`).length, 1, m) // the engine has one member
          is(parse(`x = { ${m} }`)[2][1], node, m)
          is(parse(`class A { ${m} }`)[3], node, m)
          is(parse(`class A { static ${m} }`)[3], ['static', node], m)
          is(parse(`x = { a, ${m}, b }`)[2][1], [',', 'a', node, 'b'], m)
        }
  // without a `(` they are no two fields
  for (const src of ['get\nx', 'get\nx = 1', 'set\nx;', "get\n'x'", 'get\n[c]', 'get\nget', 'static get\nx', 'a\nget\nx', 'get // c\nx']) refused(`class A { ${src} }`)
  for (const src of ['get;\nx', 'get\n;x', 'get\n= 1', 'get = 1\nx', 'a = c\nget', 'x\nget', 'static\nx', 'async\nx']) same(`class A { ${src} }`)
  for (const src of ['get as b', 'get\nas b', 'a, set as b']) is(parse(`import { ${src} } from 'c'`)[0], 'import', src)
  // a `;` does end it, and there is a field of that name
  same('class A { get;\nx() {} }')
  is(parse('class A { get;\nx() {} }')[3][1], 'get')
  is(parse('class A { get\n*x() {} }')[3][1], 'get')
  is(parse('class A { get\n= 1 }')[3], ['=', 'get', [, 1]])
  // statements, in a member and after one too
  const three = [';', 'get', ['()', 'x', null], ['{}', 'a']]
  for (const [src, at] of [['', t => t], ['() => {', t => t[2][1]], ['class A { m() {', t => t[3][2][3]], ['class A { static {', t => t[3][1][1]]])
    is(at(parse(src + 'get\nx()\n{ a }' + src.replace(/[^{]/g, '').replace(/{/g, '}'))), three, src)
  // the word of a member stood where `get` ends, in the source before: read, or refused
  for (const src of ['({b})', '({b}', '({b} c']) takes(parse, src), is(parse('get\nx()\n{ a }'), three, src)
})

test('syntax: a string and a regex end on their line', () => {
  for (const br of ['\n', '\r', '\r\n', '\u2028', '\u2029']) {
    for (const src of [`/a${br}b/`, `/${br}/`, `/[${br}]/`, `/a\\${br}b/`, `/[\\${br}]/`, `/a${br}`, `/a\\${br}`]) refused('return ' + src)
    for (const q of `'"`) {
      const s = `${q}a${br}b${q}`
      br < '\u2028' ? (refused(`return ${s}`), refused(`return ({ ${s}: 1 })`), refused(`return ${q}${br}${q}`)) : same(`return ${s}`)
      same(`return ${q}a\\${br}b${q}`)
    }
    same('return `a' + br + 'b${ 1 }' + br + '`')
    same(`let a = 4, b = 2, g = 1; return a /${br}b /${br}g`)
  }
  throws(() => parse("f('a\n', b)"), /Bad string at 1:5/)
  throws(() => parse('x = /a\n/'), /Unterminated regex at 1:7/)
  for (const src of ["'", "'a", "'\\", "'\n", '/a', '/a\\', '/[', '/a\\\n']) refused('return ' + src)
})

test('syntax: a comma parts what brackets hold, no line break and no `;`', () => {
  const members = ['a', 'a: 1', 'a: {}', 'a: () => {}', 'a() {}', 'get a() {}', '*a() {}', 'async a() {}', '[c]: 1', '[c]() {}', "'a'() {}", '...o']
  for (const m of members) for (const next of ['b: 1', 'b() {}', '*b() {}', 'get b() {}', '[c]() {}'])  {
    for (const gap of [' ', '\n', ';', ';\n', ' // c\n']) {
      if (/^(a: 1|...o|a)$/.test(m) && next[0] === '*' && !/;/.test(gap)) continue // a product
      refused(`var a; return { ${m}${gap}${next} }`)
    }
    for (const gap of [',', ',\n', '\n,', ' // c\n, ']) same(`var a = 1; return Object.keys({ ${m}${gap}${next} })`)
  }
  for (const head of [p => `var ${p} = o`, p => `(${p} = o)`, p => `function f(${p}) {}`, p => `(${p}) => {}`, p => `for (const ${p} of xs) {}`])
    refused(head('{ a\nb }')), refused(head('{ a; b }')), same(head('{ a,\nb\n}'))
  for (const list of [x => `return [${x}]`, x => `return (${x})`, x => `log(${x})`, x => `return o[${x}]`, x => `if (${x}) log(1)`, x => 'return `${' + x + '}`']) {
    for (const x of ['c\nn', 'c;n', 'c;\nn', 'c\n++c', 'c++\nn', '{}\nn', ';']) refused(list(x))
    for (const x of ['\nc\n', 'xs\n[1]', 'n && 1\n(c)', 'c\n+ c', 'c\n, n', '(() => { c\nn })()']) same(list(x))
  }
  for (const src of ["import { a\nb } from 'c'", 'export { a\nb }', 'export { a; b }']) throws(() => parse(src), SyntaxError, src)
  // so in an object the next line goes on: it is an index there
  same('return { a: xs\n[1] }.a')
  is(parse('x = { a: b\n[c] }')[2][1], [':', 'a', ['[]', 'b', 'c']])
  refused('return { c\n[c]() {} }') // no method named `c[c]`
  // a class has fields
  same('class A { a\nb\n*g() {}\n[c]\n*h() {} static x\n*i() {} }')
  is(parse('class A { a\n*g() {} }')[3], [';', 'a', [':', 'g', ['function*', null, null, null]]])
  same('class A { a = () => {}\n*g() {} }')
  same('class A { get\n*g() {} in }') // `in` is tried as an operator first
  for (const src of ['class A { a *g() {} }', 'class A { a = n\n*g() {} }', 'c\n*g() {}', 'class A { a b }']) refused(src)
})

test('syntax: two statements have a `;`, a line break or a `}` between them', () => {
  const lists = [x => x, x => `{ ${x} }`, x => `(() => { ${x} })()`, x => `switch (1) { case 1: ${x} }`, x => `switch (1) { default: ${x}\ncase 2: }`, x => `for (const y of [1]) { ${x} }`]
  for (const list of lists) {
    for (const src of ['log(1) log(2)', 'c n', 'let x = 1 log(x)', 'var x = {} log(x)', 'x => {} c', 'debugger (c)', 'debugger -c', 'if (n) c n', 'throw c n']) refused(list(src))
    for (const src of ['log(1)\nlog(2)', 'log(1); log(2);', 'log(1);\nlog(2);\n', 'log(1);;log(2)', ';\n;log(1)', '', ';', '{ log(1) } log(2)', '{} ++c\nlog(c)', 'L: { log(1) } --c\nlog(c)', 'if (n) {} log(1)', 'if (n) log(1); else log(2)\nlog(3)', 'function f() {} (c)', 'do {} while (n) log(1)', 'let x = c\n++x\nlog(x)', 'log(c ? n : 1)', 'log({ case: 1, default: 2 }.case)', 'L: { break L } log(1)']) same(list(src))
  }
  refused('for (;;) { break (c) }'), refused('for (;;) { continue -c }')
  for (const next of ['++y', '-y', '(y)', '[y]', '/a/g']) throws(() => parse(`export {} ${next}`), SyntaxError, next), is(parse(`export {}\n${next}`)[0], ';', next)
  // a case holds what it did: no empty statements
  is(parse('switch (a) { case 1: ;; b;; c; case 2: ; case 3: d; default: }'),
    ['switch', 'a', ['case', [, 1], [';', 'b', 'c']], ['case', [, 2], null], ['case', [, 3], 'd'], ['default', null]])
})

test('syntax: a module path ends with its line', () => {
  for (const src of ["import 'c'", "import a from 'c'", "import { a } from 'c'", "import * as a from 'c'", "import a, { b } from 'c'", "export { a } from 'c'", "export * from 'c'"]) {
    const tree = parse(src)
    for (const next of ['-y', '+y', '++y', '(y)', '[y]', '`y`', '/a/g', 'y', 'if (y) z'])
      for (const gap of ['\n', ';', ' // c\n']) is(parse(src + gap + next), [';', tree, parse(next)], src + gap + next)
    throws(() => parse(`${src} y`), SyntaxError)
  }
  // a call of `import` goes on, as a string does
  is(parse("import('c')\n-y"), ['import', ['-', ['()', [, 'c']], 'y']])
  is(parse("'c'\n-y"), ['-', [, 'c'], 'y'])
})

test('syntax: any statement has a label', () => {
  for (const src of ['L: return c', 'L: var x = 1, y = 2; return x + y', 'L: throw c', 'for (;;) { log(1)\nL: break }', 'K: for (const x of xs) { log(x)\nL: continue K }', 'L: M: return 1', 'L: if (c) return 1\nreturn 2', 'L: { log(1); break L; log(2) }', 'L: function f() {} return typeof f', 'L: log(1), log(2)'])
    same(src), same('c\n' + src)
  // a key's value is none
  same('var let = 1; return { a: let, b: 2 }')
  is(parse('({ a: let, b: 1 })'), ['()', ['{}', [',', [':', 'a', 'let'], [':', 'b', [, 1]]]]])
  refused('L: let x = 1')
  is(parse('({ a: import.meta.url, b: 1 })'), ['()', ['{}', [',', [':', 'a', ['.', ['.', 'import', 'meta'], 'url']], [':', 'b', [, 1]]]]])
})

test('syntax: line breaks and spaces are all of JavaScript', () => {
  for (const br of ['\n', '\r', '\r\n', '\u2028', '\u2029']) {
    same(`let x = 1${br}x++${br}return x`)
    same(`log(1);${br}return${br}2`)
    same(`log(1) /*${br}*/ log(2)`)
    same(`log(1) // c${br}log(2) //${br}log(3) //`)
    same(`if (n) log(1);${br}else log(2)${br}log(3)`)
    same(`let x = 1, y = 2${br}x${br}++y${br}return [x, y]`)
    refused(`c${br}n c`)
  }
  for (const s of ['\t', '\v', '\f', '\xa0', '\u1680', '\u2003', '\u202f', '\u3000', '\ufeff']) {
    same(`${s}let${s}x${s}=${s}1${s};${s}return${s}x${s}+${s}c${s}`)
    same(`return /x/g${s}.flags`)
    same(`let é${s}= 1; return é${s}+ 1`)
    refused(`c${s}n`)
  }
})
