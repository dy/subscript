// Optional chaining operators - eval half
import { operator, compile } from '../../parse.js';
import { toKey, unsafeName, args } from '../access.js';

// Links of a chain: a.b, a[b], a(b) and their `?.` forms. A group `(a)` is none, so it ends the chain
const MEMBER = ['.', '[]', '?.', '?.[]'], CALL = ['()', '?.()'];
const is = (n, ops) => Array.isArray(n) && n.length > 2 && ops.includes(n[0]);
const optional = n => (is(n, MEMBER) || is(n, CALL)) && (n[0][0] === '?' || optional(n[1]));

// A link reads from a value, or calls it, and hands the result to the next link, with the object a member
// was read from: `this` of a call. A nullish value before `?.` goes no further, so in `a?.b.c` it skips `.c` too
const link = ([op, , b], next, take = (obj, key) => obj[key]) => {
  const go =
    CALL.includes(op) ? (b = args(b), (v, self, ctx) => next(Reflect.apply(v, self, b(ctx)), undefined, ctx)) :
    op.endsWith('.') ? (b = toKey(!b[0] ? b[1] : b), unsafeName(b) ? () => undefined : (v, self, ctx) => next(take(v, b), v, ctx)) :
    (b = compile(b), (v, self, ctx, k = toKey(b(ctx))) => unsafeName(k) ? undefined : next(take(v, k), v, ctx));
  return op[0] === '?' ? (v, self, ctx) => v == null ? undefined : go(v, self, ctx) : go;
};

// (a.b)?.(), delete (a.b) - a group is still the member it holds
const ref = n => n[0] === '()' && n.length === 2 && Array.isArray(n[1]) ? ref(n[1]) : n;

// Links up to the first `?.`, and the member it calls, are read here; what is before them compiles as usual
const chain = (n, next, call) => (
  call && (n = ref(n)),
  optional(n) || (call && is(n, MEMBER)) ? chain(n[1], link(n, next), CALL.includes(n[0])) :
  (n = compile(n), ctx => next(n(ctx), undefined, ctx))
);

// delete a?.b.c - the last link deletes in place of reading. A chain that ends before it has nothing to delete
operator('delete', a => {
  if (!is(a = ref(a), MEMBER) || !optional(a)) return;
  const run = chain(a[1], link(a, v => v, (obj, key) => delete obj[key]));
  return ctx => run(ctx) ?? true;
});

// (a?.b)() - the group ends the chain, so what is called may be nothing, but keeps `this`
operator('()', (a, b) => {
  if (b === undefined || a?.[0] !== '()' || !is(a = ref(a), MEMBER) || !optional(a)) return;
  const callee = chain(a, (v, self) => [v, self], true), list = args(b);
  return ctx => { const [v, self] = callee(ctx) ?? []; return Reflect.apply(v, self, list(ctx)); };
});

// A chain without `?.` is left to eval/access.js
for (const op of [...MEMBER, ...CALL]) operator(op, (...n) => optional(n = [op, ...n]) ? chain(n, v => v) : undefined);
