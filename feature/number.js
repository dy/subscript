/**
 * Numbers with configurable prefix notation
 *
 * Configurable via parse.number: { '0x': 16, '0b': 2, '0o': 8 }
 */
import { parse, lookup, prec, next, err, skip, idx, cur } from '../parse.js';

const PERIOD = 46, _0 = 48, _9 = 57, _E = 69, _e = 101, PLUS = 43, MINUS = 45, UNDERSCORE = 95;
const _a = 97, _f = 102, _A = 65, _F = 70;

// Strip underscores only if present (avoid allocation for common case)
const strip = s => s.indexOf('_') < 0 ? s : s.replaceAll('_', '');

// Decimal digit, or a separator: 1_000_000
const digit = c => (c >= _0 && c <= _9) || c === UNDERSCORE;

// A point after digits is the number's, 1. too, but not a range's (1..5, where op/range.js is)
// nor a member's (1.name). A number has one: the second is a member's, 1..name
const point = (c = cur.charCodeAt(idx + 1)) =>
  c === PERIOD ? !prec['..'] : !(parse.id(c) && c > _9 && c !== UNDERSCORE && c !== _e && c !== _E);
const exp = (c = cur.charCodeAt(idx + 1)) => (c >= _0 && c <= _9) || c === PLUS || c === MINUS;

// Decimal number: 123, 1.5, 1e-3, 1_000 (only a separator makes it NaN)
const num = (a, c, from = idx) => {
  next(digit);
  if (cur.charCodeAt(idx) === PERIOD && point()) skip(), next(digit);
  if (((c = cur.charCodeAt(idx)) === _e || c === _E) && exp()) skip(2), next(digit);
  // 1.2.3, 1...5
  if (cur.charCodeAt(idx) === PERIOD && ((c = cur.charCodeAt(idx + 1)) === PERIOD ? !prec['..'] : c >= _0 && c <= _9)) err();
  const str = cur.slice(from, idx);
  return (a = +str) != a && (a = +strip(str)) != a ? err() : [, a];
};

// Char test for prefix base (with underscore support)
const charTest = base => c =>
  c === UNDERSCORE ||
  (c >= _0 && c <= _9 && c - _0 < base) ||
  (base === 16 && (c >= _a && c <= _f || c >= _A && c <= _F));

// Default: no prefixes
parse.number = null;

// .1 (but not .. range)
lookup[PERIOD] = a => !a && cur.charCodeAt(idx + 1) >= _0 && cur.charCodeAt(idx + 1) <= _9 && num();

// 0-9: check parse.number for prefix config
for (let i = _0; i <= _9; i++) lookup[i] = a => a ? void 0 : num();
lookup[_0] = (a, base) => {
  if (a) return;
  for (const pre in parse.number) {
    if (pre[0] === '0' && (cur.charCodeAt(idx + 1) | 32) === pre.charCodeAt(1)) {
      skip(2);
      const str = strip(next(charTest(base = parse.number[pre])));
      return [, parseInt(str, base)];
    }
  }
  return num();
};
