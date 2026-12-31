// Switch/case/default - parse half
// AST: ['switch', val, ['case', test, body], ['default', body], ...]
import { parse, expr, skip, keyword, parens, err, word, within, until } from '../parse.js';

const STATEMENT = 5, ASSIGN = 20, COMMA = 44, COLON = 58, CBRACE = 125;

// caseBody() - statements as a block's, up to the next case, default or }, with no empty ones
const last = c => (c === 99 || c === 100) && (word('case') || word('default'));
const caseBody = (b = until(last, () => expr(STATEMENT - .5))) =>
  b?.[0] !== ';' ? b ?? null : (b = b.filter(n => n != null)).length > 2 ? b : b[1] ?? null;

// caseTest() - an expression, commas and all, that stops short of the case's `:`
const caseTest = (a = expr(ASSIGN - .5)) => {
  if (parse.space() !== COMMA) return a;
  for (a = [',', a]; parse.space() === COMMA;) skip(), a.push(expr(ASSIGN - .5) || err());
  return a;
};

// clauses() - each `case` and `default` with its statements
const clauses = () => {
  const cases = [];
  while (parse.space() !== CBRACE) {
    const node = word('case') ? (skip(4), ['case', caseTest()]) :
      word('default') ? (skip(7), ['default']) : err('Expected case or default');
    parse.space() === COLON && skip();
    cases.push([...node, caseBody()]);
  }
  return cases;
};

// switch (x) { ... }
keyword('switch', STATEMENT + 1, a => parse.space() === 40 && (
  a = parens(), parse.space() === 123 || err('Expected {'), skip(),
  ['switch', a, ...within(CBRACE, clauses, STATEMENT)]));
