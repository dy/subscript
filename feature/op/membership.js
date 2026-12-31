/**
 * Membership operator - parse half
 *
 * in: key in object (a for head has an `in` and an `of` of its own: loop.js)
 */
import { token, expr, parse } from '../../parse.js';

const COMP = 90;

token('in', COMP, (a, b) => a && !parse.noIn && (b = expr(COMP)) && ['in', a, b]);
