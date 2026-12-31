// Stringify tests - AST to JS source codegen

import test, { is } from 'tst'
import '../jessie.js'
import { parse } from '../parse.js'
import { codegen } from '../util/stringify.js'
import fs from 'fs'

const gen = s => codegen(parse(s))

test('stringify: literal', () => {
  is(gen('1'), '1')
  is(gen('"abc"'), '"abc"')
  is(gen('true'), 'true')
  is(gen('false'), 'false')
  is(gen('null'), 'null')
})

test('stringify: identifier', () => {
  is(gen('a'), 'a')
  is(gen('abc'), 'abc')
})

test('stringify: arithmetic', () => {
  is(gen('1+2'), '1 + 2')
  is(gen('1-2'), '1 - 2')
  is(gen('1*2'), '1 * 2')
  is(gen('1/2'), '1 / 2')
  is(gen('1%2'), '1 % 2')
  is(gen('2**3'), '2 ** 3')
})

test('stringify: comparison', () => {
  is(gen('a<b'), 'a < b')
  is(gen('a>b'), 'a > b')
  is(gen('a<=b'), 'a <= b')
  is(gen('a>=b'), 'a >= b')
})

test('stringify: equality', () => {
  is(gen('a==b'), 'a == b')
  is(gen('a!=b'), 'a != b')
  is(gen('a===b'), 'a === b')
  is(gen('a!==b'), 'a !== b')
})

test('stringify: logical', () => {
  is(gen('a&&b'), 'a && b')
  is(gen('a||b'), 'a || b')
  is(gen('a??b'), 'a ?? b')
  is(gen('!a'), '!a')
})

test('stringify: bitwise', () => {
  is(gen('a&b'), 'a & b')
  is(gen('a|b'), 'a | b')
  is(gen('a^b'), 'a ^ b')
  is(gen('a<<b'), 'a << b')
  is(gen('a>>b'), 'a >> b')
  is(gen('~a'), '~a')
})

test('stringify: member', () => {
  is(gen('a.b'), 'a.b')
  is(gen('a.b.c'), 'a.b.c')
  is(gen('a[b]'), 'a[b]')
  is(gen('a[0]'), 'a[0]')
})

test('stringify: call', () => {
  is(gen('f()'), 'f()')
  is(gen('f(1)'), 'f(1)')
  is(gen('f(1,2)'), 'f(1, 2)')
  is(gen('a.f()'), 'a.f()')
})

test('stringify: unary', () => {
  is(gen('+a'), '+a')
  is(gen('-a'), '-a')
  is(gen('!a'), '!a')
  is(gen('~a'), '~a')
})

test('stringify: ternary', () => {
  is(gen('a?b:c'), 'a ? b : c')
})

test('stringify: assignment', () => {
  is(gen('a=b'), 'a = b')
  is(gen('a+=b'), 'a += b')
  is(gen('a-=b'), 'a -= b')
})

test('stringify: array', () => {
  is(gen('[]'), '[]')
  is(gen('[1]'), '[1]')
  is(gen('[1,2]'), '[1, 2]')
  is(gen('[1,2,3]'), '[1, 2, 3]')
})

test('stringify: object', () => {
  is(gen('({})'), '({})')
  is(gen('({a:1})'), '({a: 1})')
  is(gen('({a:1,b:2})'), '({a: 1, b: 2})')
})

test('stringify: arrow', () => {
  is(gen('x=>x'), 'x => x')
  is(gen('(x)=>x'), 'x => x')
  is(gen('(x,y)=>x+y'), '(x, y) => x + y')
})

test('stringify: template', () => {
  // Templates are compiled to strings by default
  is(gen('`abc`'), '"abc"')
})

test('stringify: var', () => {
  is(gen('let a'), 'let a')
  is(gen('let a=1'), 'let a = 1')
  is(gen('const a=1'), 'const a = 1')
})

test('stringify: if', () => {
  is(gen('if(a)b'), 'if (a) { b }')
  is(gen('if(a)b;else c'), 'if (a) { b } else { c }')
})

test('stringify: for', () => {
  is(gen('for(;;)a'), 'for (; ; ) { a }')
  is(gen('for(let i=0;i<10;i++)a'), 'for (let i = 0; i < 10; i++) { a }')
})

test('stringify: while', () => {
  is(gen('while(a)b'), 'while (a) { b }')
})

test('stringify: return', () => {
  is(gen('return'), 'return')
  is(gen('return a'), 'return a')
})

test('stringify: function', () => {
  is(gen('function f(){}'), 'function f() {  }')
  is(gen('function f(a){}'), 'function f(a) {  }')
  is(gen('function f(a,b){}'), 'function f(a, b) {  }')
})

test('stringify: sequence', () => {
  is(gen('a,b'), 'a, b')
  is(gen('a,b,c'), 'a, b, c')
})

test('stringify: regex', () => {
  is(gen('/abc/'), '/abc/')
  is(gen('/abc/gi'), '/abc/gi')
  is(gen('/a\\/b/'), '/a\\/b/')
})

// what is printed reads as the same program: parentheses it adds and empty statements it leaves out aside
test('stringify: printed source parses to the same tree', () => {
  const plain = n => {
    if (!Array.isArray(n) || n[0] == null) return n
    if (n[0] === '()' && n.length === 2) return plain(n[1])
    n = n.map(plain)
    if (n[0] === ';') n = n.filter(x => x != null)
    return n[0] !== ';' || n.length > 2 ? n : n[1] ?? null
  }
  const same = src => JSON.stringify(plain(parse(src))) === JSON.stringify(plain(parse(gen(src))))
  is([
    'class A extends B { constructor(k) { super(k); this.k = k } get(a) { return a } }',
    'class A { static x = 1; get v() { return 1 } set v(a) { b } static { c } *g() { yield 1 } async m() { d } #p = 2; y; ["z"] = 3; static async *q() { e } }',
    '({ get x() { return 1 }, set x(v) { y }, f() { z }, async g() { a }, *h() { b }, [k]: 1, "a-b": 2, "c d"() { e }, c, ...d })',
    'outer: for (;;) { break outer; continue outer; break; continue }',
    'try { a } catch { b }', 'try { a } catch ({ m }) { b } finally { c }', 'try {} catch (e) {}',
    'switch (x) { case 1: a; b; break; case 2: default: c }', 'function* g(a, b = 1) { yield a; yield* b }', 'async function* f() { yield }',
    'for await (x of y) { z }', 'with (a) b', 'debugger', 'import.meta.url', 'new.target', 'using x = y', 'export default function f() { a }',
    '- -a', '+ +a', 'a - -b', '[a, , b]', '[a, , ]', 'let [a, , ...b] = c'
  ].filter(src => !same(src)), [])

  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? walk(dir + '/' + d.name) : d.name.endsWith('.js') ? [dir + '/' + d.name] : [])
  const files = ['parse.js', 'subscript.js', 'justin.js', 'jessie.js', ...walk('feature'), ...walk('eval'), ...walk('util')]
  is(files.filter(f => !same(fs.readFileSync(f, 'utf8'))), [], 'every source file of this package')
})

test('stringify: a literal in a template stays a value', () => {
  for (const s of ['tag`a${1}b`', 'tag`${"x"}`', 'tag`${true}${null}`', '`a${1}b`', '`${"x"} ${y}`'])
    is(parse(gen(s)), parse(s), s)
})

test('stringify: the text of a template is escaped', () => {
  for (const text of ['a\\b', '\\', '\\n', '`', '${x}', '\r\n'])
    for (const tree of [['`', [, text], 'x', [, '']], ['``', 'tag', [, text]]])
      is(Function('x', 'tag', 'return ' + codegen(tree))('', s => s[0]), text)
})
