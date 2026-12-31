/**
 * Collection literals: arrays and objects (Justin feature) - parse half
 *
 * [a, b, c]
 * {a: 1, b: 2}
 * {a, b} (shorthand)
 */
import { group, binary, parse, peek, idx, next, lookup, word } from '../parse.js';

const SEQ = 10, ASSIGN = 20, TOKEN = 200, COLON = 58;

// {keyword: value}: a word before `:` is a key where an item begins, not in an operand: `a ? yield : b`
const operand = parse.operand;
const isKey = d => peek(idx + d.l) === COLON && word(d.op);
parse.operand = (p, cc) => p <= SEQ && parse.id(cc) && lookup[cc]?.at?.().some(isKey) ? next(parse.id) : operand(p, cc);

// [a,b,c]
group('[]', TOKEN);

// {a:1, b:2, c:3}
group('{}', TOKEN);

// a: b (colon operator for object properties)
binary(':', ASSIGN - 1, true);
