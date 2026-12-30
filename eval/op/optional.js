// Optional chaining operators - eval half
import { operator, compile } from '../../parse.js';
import { toKey, unsafeName, args } from '../access.js';

// Links of a chain: a.b, a[b], a(b) and their `?.` forms. A group `(a)` is none, so it ends the chain
const MEMBER = ['.', '[]', '?.', '?.[]'], CALL = ['()', '?.()'];
const is = (n, ops) => Array.isArray(n) && n.length > 2 && ops.includes(n[0]);
const optional = n => (is(n, MEMBER) || is(n, CALL)) && (n[0][0] === '?' || optional(n[1]));

// A link reads from a value, or calls it, and hands the result to the next link, with the object a member
// was read from: `this` of a call. A nullish value before `?.` goes no further, so in `a?.b.c` it skips `.c` too
const link = ([op, , b], next) => {
  const go =
    CALL.includes(op) ? (b = args(b), (v, self, ctx) => next(Reflect.apply(v, self, b(ctx)), undefined, ctx)) :
    op.endsWith('.') ? (b = toKey(!b[0] ? b[1] : b), unsafeName(b) ? () => undefined : (v, self, ctx) => next(v[b], v, ctx)) :
    (b = compile(b), (v, self, ctx, k = toKey(b(ctx))) => unsafeName(k) ? undefined : next(v[k], v, ctx));
  return op[0] === '?' ? (v, self, ctx) => v == null ? undefined : go(v, self, ctx) : go;
};

// (a.b)?.() - a group keeps `this`
const ref = n => n[0] === '()' && n.length === 2 && Array.isArray(n[1]) ? ref(n[1]) : n;

// Links up to the first `?.`, and the member it calls, are read here; what is before them compiles as usual
const chain = (n, next, call) => (
  call && (n = ref(n)),
  optional(n) || (call && is(n, MEMBER)) ? chain(n[1], link(n, next), CALL.includes(n[0])) :
  (n = compile(n), ctx => next(n(ctx), undefined, ctx))
);

// delete a?.b.c - a chain that ends before its last link has nothing to delete, as one with `?.` there
operator('delete', a => optional(a) && ['.', '[]'].includes(a[0]) ? compile(['delete', [a[0] === '.' ? '?.' : '?.[]', a[1], a[2]]]) : undefined);

// A chain without `?.` is left to eval/access.js
for (const op of [...MEMBER, ...CALL]) operator(op, (...n) => optional(n = [op, ...n]) ? chain(n, v => v) : undefined);
