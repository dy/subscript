// Loops: while, do-while, for, for await, break, continue, return - parse half
import { expr, skip, parse, word, keyword, parens, idx, next, seek, prec, token, binary, err } from '../parse.js';
import { body, follows } from './if.js';

const STATEMENT = 5, CBRACE = 125, SEMI = 59;

// A for head reads below every other expression, and only there do its own `in` and `of`
// bind, looser than all of their source: `for (k in a > b, c)`. Anywhere else `in` is
// membership and `of` a name, as `case` is outside a switch: `a⏎of[0] = 1` is two statements.
// Must come AFTER op/membership.js: of two `in` that bind, the newer is tried first.
const HEAD = 0, inPrec = prec.in;
binary('in', HEAD);
token('of', HEAD, (a, b) => a && (b = expr(prec[','])) && ['of', a, b]); // a comma ends its source
prec.in = inPrec; // asi.js reads the registry: membership is no statement
const forHead = () => (skip(), expr(HEAD - 1, 41));

keyword('while', STATEMENT + 1, () => (parse.space(), ['while', parens(), body()]));
// A body's `;` stands before its `while` (`do x++; while (c)`), and the test's `)` ends
// the statement as a `}` does: `do {} while (c) return x` is two statements.
keyword('do', STATEMENT + 1, b => (
  b = body(), follows('while') || err('Expected while'), parse.space(),
  b = ['do', b, parens()], parse.asi && (parse.newline = true), b));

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
