/**
 * Ternary conditional operator - parse half
 *
 * a ? b : c → conditional expression
 */
import { token, expr, next, parse } from '../../parse.js';

const ASSIGN = 20;

// Between `?` and `:` an `in` is membership, in a for head too (loop.js)
token('?', ASSIGN, (a, b, c, noIn = parse.noIn) =>
  a && (parse.noIn = false, b = expr(ASSIGN - 1), parse.noIn = noIn, b) && next(c => c === 58) && (c = expr(ASSIGN - 1), ['?', a, b, c]));
