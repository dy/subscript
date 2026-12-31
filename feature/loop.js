// Loops: while, do-while, for, for await, break, continue, return - parse half
import { expr, skip, parse, word, keyword, parens, idx, next, seek, loc, err } from '../parse.js';
import { body, follows } from './if.js';

const STATEMENT = 5, SEQ = 10, CPAREN = 41, CBRACE = 125, SEMI = 59;

// Where a for head begins `in` is its own, no membership: `for (var x = 1 in o)` walks `o` (the grammar's
// [~In], Annex B.3.5). In brackets it is membership again, and so between `?` and `:` (op/ternary.js).
const { enter, exit } = parse, outer = [];
parse.enter = (p, end) => { end ? outer.push(parse.noIn) : outer.length = 0; parse.noIn = false; enter?.(p, end); };
parse.exit = (p, end) => { parse.noIn = outer.pop(); exit?.(p, end); };

// (init; test; step), an empty slot null, (x in o) or (x of xs). `of` takes one expression, a comma ends it.
// Outside a head `of` is a name: `a⏎of[0] = 1` is two statements.
const slot = () => expr(STATEMENT) ?? null;
const forHead = () => {
  skip(), parse.enter(0, CPAREN), parse.noIn = true;
  let head = slot(), at;
  parse.noIn = false, parse.space(), at = idx;
  if (word('in')) skip(2), head = loc(['in', head, slot() ?? err()], at);
  else if (word('of')) skip(2), head = loc(['of', head, expr(SEQ) ?? err()], at);
  else if (parse.space() === SEMI) {
    head = [';', head];
    while (parse.space() === SEMI) loc(head), skip(), head.push(slot());
  }
  parse.space() === CPAREN || err('Unclosed ('), skip(), parse.exit(0, CPAREN);
  return head;
};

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
