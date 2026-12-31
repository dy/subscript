import test, { is, throws } from 'tst'
import { parse, compile } from '../../subscript.js'
// Template is already loaded via subscript → jessie → justin

const run = (code, ctx = {}) => compile(parse(code))(ctx)

test('template: basic', t => {
  is(parse('`hello`'), [, 'hello'])
  is(run('`hello`'), 'hello')
})

test('template: interpolation', t => {
  is(parse('`a ${x} b`'), ['`', [, 'a '], 'x', [, ' b']])
  is(parse('`${x}${y}`'), ['`', [, ''], 'x', [, ''], 'y', [, '']])
  is(run('`hello ${name}!`', { name: 'world' }), 'hello world!')
  is(run('`${a} + ${b} = ${a + b}`', { a: 2, b: 3 }), '2 + 3 = 5')
})

test('template: expressions', t => {
  is(run('`result: ${x * 2}`', { x: 5 }), 'result: 10')
  is(run('`${a > b ? "yes" : "no"}`', { a: 5, b: 3 }), 'yes')
})

test('template: null and undefined values', t => {
  is(run('`a ${x} b`', { x: null }), 'a null b')
  is(run('`a ${x} b`'), 'a undefined b')
  is(run('`${x}`', { x: null }), 'null')
  is(run('`${x}`', { x: [1, null, 2] }), '1,,2')
})

test('template: escapes', t => {
  is(run('`a\\nb`'), 'a\nb')
  is(run('`a\\tb`'), 'a\tb')
  is(run('`\\${x}`'), '${x}')
})

test('template: a line break is \\n, as in JS', t => {
  for (const br of ['\n', '\r\n', '\r']) {
    is(parse('`a' + br + 'b`'), [, 'a\nb'])
    is(run('`' + br + '${x}' + br + br + '`', { x: 1 }), '\n1\n\n')
    is(run('tag`a' + br + '`', { tag: s => s[0] }), 'a\n')
  }
  is(run('`a\\r\\nb`'), 'a\r\nb', 'an escape stays as written')
  throws(() => run('"a\r\nb"'), /Bad string at 1:3/, 'only in templates: a string ends on its line')
})

test('template: a NUL is a character of the text', t => {
  is(parse('`a\0b`'), [, 'a\0b'])
  is(parse('`\0${x}\0`'), ['`', [, '\0'], 'x', [, '\0']])
  throws(() => parse('`a\0'), /Unterminated template/)
})

test('template: empty', t => {
  is(parse('``'), [, ''])
  is(run('``'), '')
})

test('literal spans: empty, escaped boundaries, long text and reuse', () => {
  const long = 'λ🙂abc'.repeat(2000)
  for (const quote of ['"', "'", '`']) {
    const cases = ['', 'a', long, '\\n' + long, long + '\\n', '\\n\\t',
      long + '\\uD83D\\uDE00' + long, 'a\\\r\nb', '\\' + quote]
    for (const text of cases) {
      const src = quote + text + quote, expected = Function('return ' + src)()
      is(parse(src), [, expected])
      is(parse(src), [, expected], 'same input again')
      is(parse(quote + 'other' + quote), [, 'other'], 'different input after it')
    }
    throws(() => parse(quote + long), /string|template/i)
    throws(() => parse(quote + long + '\\'), /string|template/i)
    is(parse(quote + quote), [, ''], 'empty input after errors')
  }
  is(parse('`a\\${x}${`b${y}`}c`'), ['`', [, 'a${x}'], ['`', [, 'b'], 'y', [, '']], [, 'c']])
})

test('template: nested', t => {
  is(run('`outer ${`inner ${x}`}`', { x: 1 }), 'outer inner 1')
})

test('template: tagged', t => {
  is(parse('tag`hello`'), ['``', 'tag', [, 'hello']])
  is(parse('tag`a ${x} b`'), ['``', 'tag', [, 'a '], 'x', [, ' b']])
  is(parse('tag`${x}${y}`'), ['``', 'tag', [, ''], 'x', [, ''], 'y', [, '']])

  // Test tagged template execution
  const upper = (strings, ...values) =>
    strings.reduce((acc, str, i) => acc + str + (values[i]?.toString().toUpperCase() || ''), '')
  is(run('tag`hello ${name}!`', { tag: upper, name: 'world' }), 'hello WORLD!')
})

test('template: a literal in a tagged template is a value', t => {
  const tag = (strings, ...values) => [[...strings], values]
  is(run('tag`a${1}b`', { tag }), [['a', 'b'], [1]])
  is(run('tag`${"x"}`', { tag }), [['', ''], ['x']])
  is(run('tag`${true}${null}`', { tag }), [['', '', ''], [true, null]])
  is(run('tag`${`q`} ${x}`', { tag, x: 2 }), [['', ' ', ''], ['q', 2]])
})

test('template: tagged with member access', t => {
  is(parse('a.b`hello`'), ['``', ['.', 'a', 'b'], [, 'hello']])

  // Test compile
  const upper = (strings, ...values) =>
    strings.reduce((acc, str, i) => acc + str + (values[i]?.toString().toUpperCase() || ''), '')
  is(run('obj.tag`hi ${x}!`', { obj: { tag: upper }, x: 'there' }), 'hi THERE!')
})
