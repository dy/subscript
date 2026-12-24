// Loops: while, do-while, for, for await, break, continue, return - parse half
import { expr, skip, parse, word, keyword, parens, idx, next, seek, prec, token, err } from '../parse.js';
import { body, follows } from './if.js';

const STATEMENT = 5, CBRACE = 125, SEMI = 59, COMP = 90;

// `of` relates a for head's target to its source; elsewhere it is a name, as `case` is
// outside a switch, so `a⏎of[0] = 1` is two statements.
let inHead = 0;
// Its source is an assignment expression, so everything looser than the keyword and tighter
// than a comma is the source's own: `for (x of a > b ? c : d)` iterates the conditional.
token('of', COMP, (a, b) => inHead && a && (b = expr(prec[','])) && ['of', a, b]);

keyword('while', STATEMENT + 1, () => (parse.space(), ['while', parens(), body()]));
// A body's `;` stands before its `while` (`do x++; while (c)`), and the test's `)` ends
// the statement as a `}` does: `do {} while (c) return x` is two statements.
keyword('do', STATEMENT + 1, b => (
  b = body(), follows('while') || err('Expected while'), parse.space(),
  b = ['do', b, parens()], parse.asi && (parse.newline = true), b));

// A for-in/of head is not a plain expression: the grammar makes everything right of
// the keyword the iteration source, while expression precedence binds relational
// `in`/`of` tighter than assignment/sequence/ternary/logical — `for (k in o = x)`
// would parse as `(k in o) = x`, stranding the wrappers around the whole head,
// and an operator as tight as `in` takes it as its left side: `(k in a) > b`.
// Splice them back: the head's own keyword is the leftmost one on the spine of ops
// no tighter than `in`; swap that node for its own right operand.
const DECL = { let: 1, const: 1, var: 1 };
const head = (h, spine = h, parent, at, over) => {
  // decl: `for (let k in o)` / `for (let k in o = x)` land as [let [in k o]] /
  // [let [= [in k o] x]] — re-associate the declarator, keep the declaration
  // on the iteration variable. A comma in the source (`let x in null, {k: 0}`)
  // parses as EXTRA DECLARATORS ([let [in x null] {k:0}]) — those trailing
  // "declarators" are really comma-continuations of the source expression.
  if (DECL[h?.[0]] && Array.isArray(h[1]))
    return (spine = head(h[1]))?.[0] === 'in' || spine?.[0] === 'of'
      ? [spine[0], [h[0], spine[1]], h.length > 2 ? [',', spine[2], ...h.slice(2)] : spine[2]] : h;
  for (; Array.isArray(spine) && prec[spine[0]] <= prec.in && !DECL[spine[0]]; parent = spine, spine = spine[1])
    if (spine[0] === 'in' || spine[0] === 'of') at = spine, over = parent;
  return over ? (over[1] = at[2], [at[0], at[1], h]) : h;
};

const forHead = () => { inHead++; try { return head(parens()); } finally { inHead--; } };

// for / for await
keyword('for', STATEMENT + 1, () => {
  parse.space();
  // for await (x of y)
  if (word('await')) {
    skip(5);
    return (parse.space(), ['for await', forHead(), body()]);
  }
  return ['for', forHead(), body()];
});

keyword('break', STATEMENT + 1, () => {
  parse.asi && (parse.newline = false);
  const from = idx;
  const c = parse.space();
  if (!c || c === CBRACE || c === SEMI || parse.newline) return ['break'];
  const label = next(parse.id);
  if (!label) return ['break'];
  const cc = parse.space();
  if (!cc || cc === CBRACE || cc === SEMI || parse.newline) return ['break', label];
  seek(from);
  return ['break'];
});
keyword('continue', STATEMENT + 1, () => {
  parse.asi && (parse.newline = false);
  const from = idx;
  const c = parse.space();
  if (!c || c === CBRACE || c === SEMI || parse.newline) return ['continue'];
  const label = next(parse.id);
  if (!label) return ['continue'];
  const cc = parse.space();
  if (!cc || cc === CBRACE || cc === SEMI || parse.newline) return ['continue', label];
  seek(from);
  return ['continue'];
});
keyword('return', STATEMENT + 1, () => {
  parse.asi && (parse.newline = false);
  const c = parse.space();
  return !c || c === CBRACE || c === SEMI || parse.newline ? ['return'] : ['return', expr(STATEMENT)];
});
