/**
 * Ternary conditional operator - parse half
 *
 * a ? b : c → conditional expression
 */
import { token, expr, next, until } from '../../parse.js';

const ASSIGN = 20;

const part = () => expr(ASSIGN - 1);

// `?` and `:` enclose what stands between them, as brackets do: no delimiter around ends it
token('?', ASSIGN, (a, b, c) => a && (b = until(null, part)) && next(c => c === 58) && (c = part(), ['?', a, b, c]));
