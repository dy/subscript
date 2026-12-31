// Switch/case/default - parse half
// AST: ['switch', val, ['case', test, body], ['default', body], ...]
import { parse, expr, skip, keyword, parens, err, word, within } from '../parse.js';

const STATEMENT = 5, ASSIGN = 20, COMMA = 44, COLON = 58, SEMI = 59, CBRACE = 125;

// caseBody() - parse statements until next case/default/}.
// Each iteration clears parse.semi: a preceding `;\n` sets the ASI sticky
// flag, which would otherwise make parse.step bail (`parse.semi && p >= lvl`)
// at the very first token of the next statement — the loop would then push
// nulls forever (see if.js's `else` body for the same pattern).
const caseBody = (c) => {
  const stmts = [];
  while ((c = parse.space()) !== CBRACE && !word('case') && !word('default')) {
    if (c === SEMI) { skip(); continue; }
    parse.semi = false;
    stmts.push(expr(STATEMENT + .5) || err());
  }
  return stmts.length > 1 ? [';', ...stmts] : stmts[0] || null;
};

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
    const node = word('case') ? (skip(4), parse.semi = false, ['case', caseTest()]) :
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
