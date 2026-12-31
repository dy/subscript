// If/else statement - parse half. else consumed internally.
import { parse, skip, expr, err, keyword, parens, word, idx, seek, eol } from '../parse.js';

const STATEMENT = 5, SEMI = 59;

// block() - parse required { body }: statements, or a class's members at 1 (asi.js tells them so)
export const block = (p = STATEMENT - .5) =>
  (parse.space() === 123 || err('Expected {'), skip(), expr(p, 125) || null);

// body() - parse { body } or single statement. A `;` that ends its line is an empty one.
export const body = () =>
  parse.space() !== 123 || parse.semi === idx ? expr(STATEMENT + .5) : (skip(), expr(STATEMENT - .5, 125) || null);

// Check for `else` after optional semicolon.
// follows(w) - the same check for any word closing a body: a do's `while`.
export const follows = (w, from = idx) => {
  if (parse.space() === SEMI) skip();
  parse.space();
  if (word(w)) return skip(w.length), true;
  return seek(from), false;
};

// ends() - does a line break end the statement here (asi.js)?
export const ends = () => eol() && !!parse.asi;

// if (cond) body [else body] - self-contained
keyword('if', STATEMENT + 1, () => {
  parse.space();
  const node = ['if', parens(), body()];
  if (follows('else')) node.push(body());
  return node;
});
