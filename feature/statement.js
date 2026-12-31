// Additional JS statements: debugger, with, labeled statements (parse-only)
// debugger              → ['debugger']
// with (obj) body       → ['with', obj, body]
// label: while (…) …    → [':', label, ['while', …]]
// label: ;              → [':', label, null]
import { parse, keyword, token, parens, expr, idx, next, seek, prec } from '../parse.js';
import { body } from './if.js';

const STATEMENT = 5, ASSIGN = 20, SEMI = 59;

// debugger statement
keyword('debugger', STATEMENT + 1, () => ['debugger']);

// with statement
keyword('with', STATEMENT + 1, () => (parse.space(), ['with', parens(), body()]));

// Labeled statement: `label: while (…) …`. A statement's keyword outranks the object-property
// `:`, which would read its right side too low to reach it, as a name. So where a word of
// statement level follows, the right side is a statement; else the property `:` handles it.
// `let` is a name there: `L: let x` is no statement, `{ a: let, b }` is an object.
// A `;` is an empty statement: the one that ends its line is read by now (asi.js), another is
// left to the list.
token(':', ASSIGN - 1, (a, from, w) => {
  if (typeof a !== 'string') return;
  if (parse.space() === SEMI || parse.semi === idx) return [':', a, null];
  from = idx, w = next(parse.id), seek(from);
  return prec[w] === STATEMENT + 1 && w !== 'let' && [':', a, expr(STATEMENT + .5)];
});
