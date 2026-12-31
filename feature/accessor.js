/**
 * Object accessor properties (getters/setters) + method shorthand - parse half
 *
 *   { get x() { body } }         → ['{}', ['get', 'x', undefined, body]]
 *   { set x(v) { body } }        → ['{}', ['set', 'x', 'v', body]]
 *   { *g() { body } }            → ['{}', [':', 'g', ['function*', null, params, body]]]
 *   { m(p) { body } }            → ['{}', [':', 'm', ['function', null, params, body]]]
 */
import { token, expr, skip, next, parse, cur, idx, eol } from '../parse.js';

const BODY = 4.5 /* as block() of if.js */, ASSIGN = 20, TOKEN = 200;
const DQUOTE = 34, HASH = 35, SQUOTE = 39, OPAREN = 40, CPAREN = 41, PERIOD = 46, _0 = 48, _9 = 57, OBRACKET = 91, OBRACE = 123, CBRACE = 125;

// A member's name: an identifier, or the literal, `#private` or `[computed]` key it is, a number by its value as in
// a method and a field: `get 0x10() {}` is named 16.
const isDigit = c => c >= _0 && c <= _9;
const isKey = c => c === DQUOTE || c === SQUOTE || c === OBRACKET || c === HASH || isDigit(c) || c === PERIOD && isDigit(cur.charCodeAt(idx + 1));
const propertyKey = () => isKey(cur.charCodeAt(idx)) ? expr(TOKEN - .5) : next(parse.id);

const isMethodKey = a =>
  typeof a === 'string' ||
  (Array.isArray(a) && a.length < 3 && (a[0] === undefined || a[0] === '[]')); // `[k]`, not `a[k]`

// Shared parser for get/set — returns false if not valid accessor pattern (falls through to identifier)
// Returns false (not undefined) to signal "fall through without setting reserved"
const accessor = (kind) => (a, end = idx, at) => {
  if (a) return; // not prefix
  if (eol() && (parse.member !== end || parse.semi === idx)) return false; // a line break ends a statement, no member; a `;` both
  at = idx;
  const name = propertyKey();
  if (!name) return false; // no property name = not accessor (e.g. `{ get: 1 }`)
  parse.space();
  if (cur.charCodeAt(idx) !== OPAREN) return parse.member = at, false; // not followed by ( = not accessor, nor two fields
  skip();
  const params = expr(0, CPAREN);
  parse.space();
  if (cur.charCodeAt(idx) !== OBRACE) return false;
  skip();
  return [kind, name, params, expr(BODY, CBRACE)];
};

// TOKEN, like `#` and `*`, so they fire inside `static`'s operand (unary prec
// 175): static get x() {} → ['static', ['get', 'x', params, body]]
token('get', TOKEN, accessor('get'));
token('set', TOKEN, accessor('set'));

// Generator method: { *g() {} } / class { *g() {} } / static *g() {}
//   → [':', key, ['function*', null, params, body]]   (≡ g: function* () {})
// Prefix-only: infix `*` falls through to multiplication. Registered at TOKEN
// so it fires inside `static`'s operand; prefix `*` is never valid JS outside
// member position, so the wide precedence can't misparse.
// `key(params) { body }` after the `*`, or nothing where that shape is not there
const generator = (name, params) => {
  parse.space();
  if (!(name = propertyKey()) || parse.space() !== OPAREN) return;
  skip();
  params = expr(0, CPAREN) || null;
  if (parse.space() !== OBRACE) return;
  skip();
  return [':', name, ['function*', null, params, expr(BODY, CBRACE) || null]];
};
token('*', TOKEN, a => !a && (generator() || false)); // after another member, asi.js parts them

// Method shorthand: { foo() {} } / { async foo() {} } / class { static foo() {} }
//   → [':', key, ['function', null, params, body]]   (≡ foo: function () {})
// A function, not an arrow: the body is statement-shaped (`{ f() }` returns
// undefined, an arrow's `f()` would be its value) and `this` is the receiver.
// Accepts identifier, string-literal node [, "..."], ['async', key] from
// async.js, or ['static', key] from unary('static').
// The head `key(params)` is the call the `(` rule has read; the body after it
// makes it a method. (Reading the params here and declining without a body left
// the call rule to read them again: 2^depth for nested calls.)
token('{', ASSIGN - 1, a => {
  if (a?.[0] !== '()' || a.length < 3) return;
  // ['static', key] from unary('static'): unwrap, re-wrap the resulting method node.
  // ['async', key] from async.js: unwrap, wrap the method value in async.
  let key = a[1], wrap, isAsync;
  if (Array.isArray(key) && key[0] === 'static') wrap = 'static', key = key[1];
  if (Array.isArray(key) && key[0] === 'async') isAsync = true, key = key[1];
  // Accept identifier or string-literal node as key
  if (!isMethodKey(key)) return;
  let value = ['function', null, a[2], expr(BODY, CBRACE) || null];
  if (isAsync) value = ['async', value];
  const node = [':', key, value];
  return wrap ? [wrap, node] : node;
});
