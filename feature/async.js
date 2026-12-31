// Async/await/yield: async function, async arrow, await, yield expressions - parse half
import { parse, unary, expr, skip, seek, keyword, cur, idx, word, peek, eol } from '../parse.js';

const TOKEN = 200, ACCESS = 170, PREFIX = 140, ASSIGN = 20, OPAREN = 40;

// await expr → ['await', expr]
unary('await', PREFIX);

// yield expr → ['yield', expr]
// yield* expr → ['yield*', expr]
// Restricted production: a LineTerminator after `yield` ends it (yields
// undefined; the next line is its own statement) — the operand never spans.
// The operand is an AssignmentExpression: a conditional, an assignment, an arrow.
keyword('yield', PREFIX, a => {
  if (eol()) return ['yield'];
  if (cur[idx] === '*') {
    skip();
    parse.space();
    return ['yield*', expr(ASSIGN - .5)];
  }
  return (a = expr(ASSIGN - .5)) ? ['yield', a] : ['yield'];
});

// async function name() {} → ['async', ['function', name, params, body]]
// async () => {} → ['async', ['=>', params, body]]
// async x => {} → ['async', ['=>', x, body]]
// async key( → ['async', key] (accessor.js's `(` builds the method)
// async *g() {} → [':', 'g', ['async', ['function*', ...]]]
// Restricted production: a LineTerminator after `async` makes it an identifier.
// TOKEN, like the other member-position prefixes, so it fires inside `static`.
keyword('async', TOKEN, () => {
  if (eol()) return;
  if (word('function')) return ['async', expr(ACCESS)]; // a call after it is the async function's
  // member head: key, #key, [key], "key", or a whole *g() {} method
  const from = idx, newline = parse.newline, semi = parse.semi;
  let m = expr(TOKEN - .5);
  if (m?.[0] === ':') return [':', m[1], ['async', m[2]]];
  if (m && peek() === OPAREN) return ['async', m];
  // arrow: async x => / async (...) =>
  if ((m || peek() === OPAREN) && (seek(from), m = expr(ASSIGN - .5))?.[0] === '=>') return ['async', m];
  // `async` is a name here: what the tries read leaves no ASI flag behind
  // (the `}` of a template's `${}` raises the newline flag: async`${x}`)
  parse.newline = newline, parse.semi = semi;
});
