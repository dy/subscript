// Loops: while, do-while, for, for await, break, continue, return - parse half
import { expr, skip, parse, word, keyword, parens, idx, cur, next, seek, loc, err, until, within } from '../parse.js';
import { body, follows, ends } from './if.js';

const STATEMENT = 5, SEQ = 10, CPAREN = 41, SEMI = 59;

// (init; test; step), an empty slot null, (x in o) or (x of xs). The head's own `in` ends what stands before it:
// `for (var x = 1 in o)` walks `o` (the grammar's [~In], Annex B.3.5). `of` takes one expression, a comma ends it;
// outside a head it is a name: `a⏎of[0] = 1` is two statements.
const slot = () => expr(STATEMENT) ?? null;
const forHead = () => (skip(), within(CPAREN, () => {
  let head = until(() => word('in'), slot), at;
  parse.space(), at = idx;
  if (word('in')) head ?? err(), skip(2), head = loc(['in', head, slot() ?? err()], at);
  else if (word('of')) skip(2), head = loc(['of', head, expr(SEQ) ?? err()], at);
  else if (parse.space() === SEMI) {
    head = [';', head];
    while (parse.space() === SEMI) loc(head), skip(), head.push(slot());
  }
  return head;
}));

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

// `break`, `continue` and `return` end with their line, what they take begins on it
const jump = (w, read) => keyword(w, STATEMENT + 1, a => !ends() && (a = read()) ? [w, a] : [w]);
// a label is the last of its statement: `break else` has none
const label = (from = idx, name = next(parse.id)) =>
  ends() || !cur[idx] || cur[idx] === ';' || cur[idx] === '}' ? name : void seek(from);
jump('break', label);
jump('continue', label);
jump('return', () => expr(STATEMENT));
