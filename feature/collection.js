/**
 * Collection literals: arrays and objects (Justin feature) - parse half
 *
 * [a, b, c]
 * {a: 1, b: 2}
 * {a, b} (shorthand)
 */
import { group, binary, parse, peek, idx, cur, next, lookup } from '../parse.js';

const SEQ = 10, ASSIGN = 20, TOKEN = 200, NINE = 57, COLON = 58;

// {keyword: value}: a word before `:` is a key where an item begins, not in an operand: `a ? yield : b`
const step = parse.step;
const isKey = (i = idx) => { while (parse.id(cur.charCodeAt(i))) i++; return peek(i) === COLON; };
parse.step = (a, p, cc, expr) => !a && p <= SEQ && cc > NINE && lookup[cc] && parse.id(cc) && isKey() ? next(parse.id) : step(a, p, cc, expr);

// [a,b,c]
group('[]', TOKEN);

// {a:1, b:2, c:3}
group('{}', TOKEN);

// a: b (colon operator for object properties)
binary(':', ASSIGN - 1, true);
