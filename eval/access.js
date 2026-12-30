// Property access - eval half
import { operator, compile } from '../parse.js';

const isObject = value => value != null && (typeof value === 'object' || typeof value === 'function');
// Coerce object keys once and preserve Symbol results.
export const toKey = key => isObject(key) ? Reflect.ownKeys({ [key]: 0 })[0] : key;
export const unsafeName = key => typeof key === 'string' && (key[0] === '_' && key[1] === '_' || key === 'constructor' || key === 'prototype');
export const unsafe = key => unsafeName(toKey(key));
compile.id = node => node === undefined || unsafe(node) ? () => undefined : ctx => ctx?.[node];

const err = msg => { throw Error(msg) };

// Compile a link of an access chain: fn(object, ctx) reads from or calls the object.
// In `a?.b.c` a nullish `a` skips the whole chain, not only `.b`: a link after `?.` has `raw`,
// which returns SKIP then for the next link to pass on, so only the chain's end makes it undefined.
export const SKIP = Symbol('skip');
export const link = (obj, fn, optional, may = optional || obj.raw) => {
  if (!may) return ctx => fn(obj(ctx), ctx);
  const get = obj.raw || obj;
  const raw = ctx => { const o = get(ctx); return o === SKIP || (optional && o == null) ? SKIP : fn(o, ctx); };
  return Object.assign(ctx => { const v = raw(ctx); return v === SKIP ? undefined : v; }, { raw });
};
// (a?.b).c - a group ends the chain
const group = fn => fn.raw ? ctx => fn(ctx) : fn;

// Elements of an array literal or of a call's arguments: a value is one, `...x` is every one x iterates
export const elems = (a, rest) => (
  a = !a ? [] : a[0] === ',' ? a.slice(1) : [a],
  rest = a.map(a => a?.[0] === '...'),
  a = a.map((a, i) => a == null ? () => undefined : compile(rest[i] ? a[1] : a)),
  rest.includes(true) ? ctx => a.flatMap((a, i) => rest[i] ? [...a(ctx)] : [a(ctx)]) :
  a.length === 1 ? (a = a[0], ctx => [a(ctx)]) : ctx => a.map(a => a(ctx))
);

operator('[]', (a, b) => {
  // Array literal: [1,2,3] - b is strictly undefined (AST length 2)
  if (b === undefined) return elems(a);
  // Member access: a[b]
  if (b == null) err('Missing index');
  a = compile(a); b = compile(b);
  return link(a, (o, ctx) => { const k = toKey(b(ctx)); return unsafeName(k) ? undefined : o[k]; });
});
operator('.', (a, b) => (a = compile(a), b = toKey(!b[0] ? b[1] : b), unsafeName(b) ? () => undefined : link(a, o => o[b])));
operator('()', (a, b) => {
  // Group: (expr) - no second argument means grouping, not call
  if (b === undefined) return a == null ? err('Empty ()') : group(compile(a));
  // Validate: no sparse arguments in calls
  const hasSparse = n => n?.[0] === ',' && n.slice(1).some(a => a == null || hasSparse(a));
  if (hasSparse(b)) err('Empty argument');
  const args = elems(b);
  // Inline call handling for x(), a.b(), a[b](), (x)()
  const guard = callGuard(a);
  return guard < 0 ? () => undefined : call(a, guard ?
    (obj, path, ctx) => (path = toKey(path), unsafeName(path) ? undefined : obj[path](...args(ctx))) :
    (obj, path, ctx) => obj[path](...args(ctx)));
});

// Left-value check (valid assignment target)
export const isLval = n =>
  typeof n === 'string' ||
  (Array.isArray(n) && (
    n[0] === '.' || n[0] === '?.' ||
    (n[0] === '[]' && n.length === 3) || n[0] === '?.[]' ||
    (n[0] === '()' && n.length === 2 && isLval(n[1])) ||
    n[0] === '{}'
  ));

// Simple call helper - handles x(), a.b(), a[b](), (x)()
const call = (a, fn, obj, path) => (
  a == null ? err('Empty ()') :
  a[0] === '()' && a.length == 2 ? group(call(a[1], fn)) :
  typeof a === 'string' ? ctx => fn(ctx, a, ctx) :
  a[0] === '.' ? (obj = compile(a[1]), path = a[2], link(obj, (o, ctx) => fn(o, path, ctx))) :
  a[0] === '?.' ? (obj = compile(a[1]), path = a[2], link(obj, (o, ctx) => fn(o, path, ctx), true)) :
  a[0] === '[]' && a.length === 3 ? (obj = compile(a[1]), path = compile(a[2]), link(obj, (o, ctx) => fn(o, path(ctx), ctx))) :
  a[0] === '?.[]' ? (obj = compile(a[1]), path = compile(a[2]), link(obj, (o, ctx) => fn(o, path(ctx), ctx), true)) :
  link(compile(a), (f, ctx) => fn([f], 0, ctx))
);

// Calls bypass member-read compilation to preserve `this`. Classify the key
// once: -1 blocked, 0 statically safe, 1 dynamic (guard at evaluation time).
const keyGuard = key => isObject(key) ? 1 : unsafeName(key) ? -1 : 0;
const callGuard = (a, op = a?.[0], key = a?.[2]) =>
  typeof a === 'string' ? keyGuard(a) :
  op === '()' && a.length == 2 ? callGuard(a[1]) :
  op === '.' || op === '?.' ? keyGuard(key) :
  (op === '[]' || op === '?.[]') && a.length === 3 ?
    Array.isArray(key) && key[0] == null ? keyGuard(key[1]) : 1 : 0;

// Guard property references used by assignment-style operators too.
export const prop = (a, fn, guard = callGuard(a)) => guard < 0 ? () => undefined : call(a, guard ?
  (obj, key, ctx) => (key = toKey(key), unsafeName(key) ? undefined : fn(obj, key, ctx)) : fn);
