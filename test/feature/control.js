import test, { is, throws } from 'tst'
import { parse, compile } from '../../subscript.js'
// Control flow features (if, loop, var) already included via jessie preset

const run = (code, ctx = {}) => compile(parse(code))(ctx)

test('control: if', t => {
  is(parse('if (a) b'), ['if', 'a', 'b'])
  is(parse('if (a) b else c'), ['if', 'a', 'b', 'c'])
  is(run('if (x) 1', { x: true }), 1)
  is(run('if (x) 1', { x: false }), undefined)
  is(run('if (x) 1 else 2', { x: true }), 1)
  is(run('if (x) 1 else 2', { x: false }), 2)
  // nested else if
  is(run('if (a) 1 else if (b) 2 else 3', { a: false, b: true }), 2)
  // comment before else
  is(parse('if (a) {} // comment\nelse {}'), ['if', 'a', null, null]);
  is(parse('if (a) {} /* comment */ else {}'), ['if', 'a', null, null]);
  is(run('if (x) 1 /* comment */ else 2', { x: true }), 1)
  is(run('if (x) 1 /* comment */ else 2', { x: false }), 2)
  is(run('if (x) 1 // comment\nelse 2', { x: false }), 2)
})

test('control: while', t => {
  is(parse('while (a) b'), ['while', 'a', 'b'])
  let ctx = { i: 0, sum: 0 }
  run('while (i < 3) (sum += i, i += 1)', ctx)
  is(ctx.sum, 3)
  is(ctx.i, 3)
})

test('control: for', t => {
  is(parse('for (i = 0; i < 3; i += 1) x'), ['for', [';', ['=', 'i', [, 0]], ['<', 'i', [, 3]], ['+=', 'i', [, 1]]], 'x'])
  is(parse('for (;;) x'), ['for', [';', null, null, null], 'x'])
  let ctx = { sum: 0 }
  run('for (i = 0; i < 5; i += 1) sum += i', ctx)
  is(ctx.sum, 10)
})

test('control: break', t => {
  is(parse('break'), ['break'])
  let ctx = { i: 0 }
  run('while (i < 10) ((if (i == 3) break), i += 1)', ctx)
  is(ctx.i, 3)
  ctx = { last: 0 }
  run('for (i = 0; i < 10; i += 1) (if (i == 5) break else (last = i))', ctx)
  is(ctx.last, 4)
})

test('control: continue', t => {
  is(parse('continue'), ['continue'])
  let ctx = { i: 0, sum: 0 }
  run('while (i < 5) (i += 1, (if (i == 3) continue), sum += i)', ctx)
  is(ctx.sum, 12) // 1+2+4+5
})

test('control: break/continue in sequence preserves prior value', t => {
  // break in middle of sequence - value before break should be returned from loop
  let ctx = { i: 0, values: [] }
  run('while (i < 5) (values.push(i), i += 1, (if (i == 3) break))', ctx)
  is(ctx.values.join(','), '0,1,2')
  is(ctx.i, 3)

  // continue in sequence - loop should skip remainder but continue iteration
  ctx = { i: 0, values: [] }
  run('while (i < 5) (i += 1, (if (i == 3) continue), values.push(i))', ctx)
  is(ctx.values.join(','), '1,2,4,5') // 3 is skipped
})

test('control: return', t => {
  is(parse('return 42'), ['return', [, 42]])
  is(parse('return'), ['return'])
})

test('control: block', t => {
  // blocks are just sequences, no wrapper node
  is(parse('if (1) { a }'), ['if', [, 1], 'a'])
  is(parse('if (1) { a; b }'), ['if', [, 1], [';', 'a', 'b']])
  is(parse('while (x) { y }'), ['while', 'x', 'y'])
  // blocks allow access to outer scope (like JS)
  let ctx = { x: 1 }
  run('if (1) { x = 2 }', ctx)
  is(ctx.x, 2) // outer modified (correct JS behavior)
})

test('control: let', t => {
  is(parse('let x'), ['let', 'x'])
  is(parse('let x = 1'), ['let', ['=', 'x', [, 1]]])
  let ctx = {}
  run('let x = 5', ctx)
  is(ctx.x, 5)
})

test('control: const', t => {
  is(parse('const x = 1'), ['const', ['=', 'x', [, 1]]])
  is(parse('const x'), ['const', 'x']) // no init - validation deferred to compile
  let ctx = {}
  run('const x = 42', ctx)
  is(ctx.x, 42)
})

test('control: var', t => {
  is(parse('var x'), ['var', 'x'])
  is(parse('var x = 5'), ['var', ['=', 'x', [, 5]]])
  is(parse('var x = 1, y = 2'), ['var', ['=', 'x', [, 1]], ['=', 'y', [, 2]]])
})

test('control: do-while', t => {
  const ast = parse('do { x } while (c)')
  is(ast[0], 'do')
  is(ast[2], 'c', 'condition')
  let ctx = { i: 0 }
  run('do { i += 1 } while (i < 3)', ctx)
  is(ctx.i, 3)
  // do-while runs at least once
  ctx = { i: 10 }
  run('do { i += 1 } while (i < 3)', ctx)
  is(ctx.i, 11)
  // a statement body: its `;` stands before `while`, on the line or across it
  is(parse('do x++; while (c)'), ['do', ['++', 'x', null], 'c'])
  is(parse('do x++;\nwhile (c)'), ['do', ['++', 'x', null], 'c'])
  is(parse('do ; while (c)'), ['do', undefined, 'c'])
  is(parse('do do x++; while (a) while (b)'), ['do', ['do', ['++', 'x', null], 'a'], 'b'])
  is(parse('do if (a) b; else c; while (d)'), ['do', ['if', 'a', 'b', 'c'], 'd'])
  is(parse('if (a) do b; while (c) else d'), ['if', 'a', ['do', 'b', 'c'], 'd'])
  is(parse('a: do x++; while (c)'), [':', 'a', ['do', ['++', 'x', null], 'c']])
  ctx = { i: 0 }
  run('do i += 1; while (i < 3)', ctx)
  is(ctx.i, 3)
  // the test's `)` ends the statement: what follows on the line is the next one
  is(parse('do { x } while (c) y'), [';', ['do', 'x', 'c'], 'y'])
  is(parse('do x++; while (c); return x'), [';', ['do', ['++', 'x', null], 'c'], ['return', 'x']])
  is(parse('x => { do x--; while (x) return x }'), ['=>', 'x', ['{}', [';', ['do', ['--', 'x', null], 'x'], ['return', 'x']]]])
  is(parse('do { x } while (c) `t`'), [';', ['do', 'x', 'c'], [, 't']])
  ctx = { i: 0 }
  run('do { i += 1 } while (i < 3) i = -i', ctx)
  is(ctx.i, -3)
  // a body with no `while` behind it
  throws(() => parse('do { x }'), /Expected while/)
  throws(() => parse('do x; whilst (c)'), /Expected while/)
})

test('control: for-in', t => {
  const ast = parse('for (let x in obj) y')
  is(ast[0], 'for')
  is(ast[1][0], 'in')
  is(ast[1][1][0], 'let')
  is(ast[1][1][1], 'x')
  is(ast[1][2], 'obj')
  is(ast[2], 'y')
  let ctx = { keys: [], obj: { a: 1, b: 2 } }
  run('for (let k in obj) keys.push(k)', ctx)
  is(ctx.keys.sort().join(','), 'a,b')
})

test('control: for with var multi-decl', t => {
  const ast = parse('for (var i = 0, j = 1; i < 3; i++) {}')
  is(ast[0], 'for')
  is(ast[1][0], ';')
  is(ast[1][1][0], 'var', 'multi-var declarators wrapped in single var')
  is(ast[1][1].length, 3, 'two declarators')
})

test('control: switch basic', t => {
  // Parse tests - AST: ['switch', val, ['case', test, body], ['default', body], ...]
  is(parse('switch (x) { case 1: a }')[0], 'switch')
  is(parse('switch (x) { case 1: a }')[1], 'x')
  is(parse('switch (x) { case 1: a }')[2][0], 'case')
  is(parse('switch (x) { case 1: a }')[2][1][1], 1) // literal AST: [null, 1]
  is(parse('switch (x) { case 1: a }')[2][2], 'a')
  is(parse('switch (x) { default: a }')[2][0], 'default')
  is(parse('switch (x) { default: a }')[2][1], 'a')
  // object property names inside switch case bodies
  is(parse('switch (x) { case 1: ({ default: a }) }')[2][2],
    ['()', ['{}', [':', 'default', 'a']]])

  // Multiple cases
  const ast = parse('switch (x) { case 1: a; case 2: b }')
  is(ast[2][0], 'case')
  is(ast[3][0], 'case')
})

// ASI inside a switch body: when an inner expr() call returns without
// consuming, the ASI loop must stop. Without the no-progress guard,
// the recursion appended to its semicolon-list until the array exceeded
// its max length and threw `Invalid array length`.
test('control: switch with multi-statement case bodies parses without ASI loop', t => {
  is(parse(`switch (x) {
    case 1:
      a
      b
    case 2:
      c
  }`)[0], 'switch')
})

test('control: case and default are names where no clause begins', () => {
  is(parse('switch (x) { case 1: return\ncase 2: b }'), ['switch', 'x', ['case', [, 1], ['return']], ['case', [, 2], 'b']])
  is(parse('switch (x) { case 1: a.case; default: ({ case: b, default: c }) }'),
    ['switch', 'x', ['case', [, 1], ['.', 'a', 'case']], ['default', ['()', ['{}', [',', [':', 'case', 'b'], [':', 'default', 'c']]]]]])
})

test('control: switch compile', t => {
  // Basic case match
  let ctx = { x: 1, y: 0 }
  run('switch (x) { case 1: y = 10 }', ctx)
  is(ctx.y, 10)

  // No match
  ctx = { x: 5, y: 0 }
  run('switch (x) { case 1: y = 10 }', ctx)
  is(ctx.y, 0)

  // Fallthrough
  ctx = { x: 1, y: 0 }
  run('switch (x) { case 1: y = 10; case 2: y = 20 }', ctx)
  is(ctx.y, 20, 'fallthrough')

  // Break stops fallthrough
  ctx = { x: 1, y: 0 }
  run('switch (x) { case 1: y = 10; break; case 2: y = 20 }', ctx)
  is(ctx.y, 10, 'break stops fallthrough')

  // Default
  ctx = { x: 99, y: 0 }
  run('switch (x) { case 1: y = 10; default: y = 99 }', ctx)
  is(ctx.y, 99, 'default case')
})
