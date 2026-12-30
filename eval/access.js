// Property access - eval half
import { operator, compile } from '../parse.js';

const isObject = value => value != null && (typeof value === 'object' || typeof value === 'function');
// Coerce object keys once and preserve Symbol results.
export const toKey = key => isObject(key) ? Reflect.ownKeys({ [key]: 0 })[0] : key;
export const unsafeName = key => typeof key === 'string' && (key[0] === '_' && key[1] === '_' || key === 'constructor' || key === 'prototype');
export const unsafe = key => unsafeName(toKey(key));
compile.id = node => node === undefined || unsafe(node) ? () => undefined : ctx => ctx?.[node];

const err = msg => { throw Error(msg) };

// The name of a property as a literal, a class or a pattern spells it: x, 'x', [x]
export const propKey = k => typeof k === 'string' ? () => k : (k = compile(k[0] === '[]' ? k[1] : k), ctx => toKey(k(ctx)));

// Elements of an array literal or of a call's arguments: a value is one, `...x` is every one x iterates
export const elems = (a, rest) => (
  a = !a ? [] : a[0] === ',' ? a.slice(1) : [a],
  rest = a.map(a => a?.[0] === '...'),
  a = a.map((a, i) => a == null ? () => undefined : compile(rest[i] ? a[1] : a)),
  rest.includes(true) ? ctx => a.flatMap((a, i) => rest[i] ? [...a(ctx)] : [a(ctx)]) :
  a.length === 1 ? (a = a[0], ctx => [a(ctx)]) : ctx => a.map(a => a(ctx))
);

// Arguments of a call: elements, none of them empty
const hasSparse = n => n?.[0] === ',' && n.slice(1).some(a => a == null || hasSparse(a));
export const args = a => hasSparse(a) ? err('Empty argument') : elems(a);

operator('[]', (a, b) => {
  // Array literal: [1,2,3] - b is strictly undefined (AST length 2)
  if (b === undefined) return elems(a);
  // Member access: a[b]
  if (b == null) err('Missing index');
  a = compile(a); b = compile(b);
  return ctx => { const o = a(ctx), k = toKey(b(ctx)); return unsafeName(k) ? undefined : o[k]; };
});
operator('.', (a, b) => (a = compile(a), b = toKey(!b[0] ? b[1] : b), unsafeName(b) ? () => undefined : ctx => a(ctx)[b]));
operator('()', (a, b) => {
  // Group: (expr) - no second argument means grouping, not call
  if (b === undefined) return a == null ? err('Empty ()') : compile(a);
  b = args(b);
  while (a?.[0] === '()' && a.length === 2) a = a[1];
  const guard = callGuard(a);
  if (guard < 0) return () => undefined;
  // A value has no `this`, nor has a name declared in the program. a.b(), a[b]() and names of the context do
  if (typeof a === 'string' ? compile.find?.(a)?.own : a && !isLval(a)) return a = compile(a), ctx => a(ctx)(...b(ctx));
  return call(a, guard ?
    (obj, path, ctx) => (path = toKey(path), unsafeName(path) ? undefined : obj[path](...b(ctx))) :
    (obj, path, ctx) => obj[path](...b(ctx)));
});

// Left-value check (valid assignment target)
export const isLval = n =>
  typeof n === 'string' ||
  (Array.isArray(n) && (
    n[0] === '.' || n[0] === '?.' ||
    (n[0] === '[]' && n.length === 3) || n[0] === '?.[]' ||
    (n[0] === '()' && n.length === 2 && isLval(n[1]))
  ));

// What a reference stands for, an object and a key of it: x, a.b, a[b], (x)
const call = (a, fn, obj, path) => (
  a == null ? err('Empty ()') :
  a[0] === '()' && a.length == 2 ? call(a[1], fn) :
  typeof a === 'string' ? (obj = compile.find?.(a)?.at) ? ctx => fn(obj(ctx), a, ctx) : ctx => fn(ctx, a, ctx) :
  a[0] === '.' ? (obj = compile(a[1]), path = a[2], ctx => fn(obj(ctx), path, ctx)) :
  a[0] === '?.' ? (obj = compile(a[1]), path = a[2], ctx => { const o = obj(ctx); return o == null ? undefined : fn(o, path, ctx); }) :
  a[0] === '[]' && a.length === 3 ? (obj = compile(a[1]), path = compile(a[2]), ctx => fn(obj(ctx), path(ctx), ctx)) :
  a[0] === '?.[]' ? (obj = compile(a[1]), path = compile(a[2]), ctx => { const o = obj(ctx); return o == null ? undefined : fn(o, path(ctx), ctx); }) :
  (a = compile(a), ctx => fn([a(ctx)], 0, ctx))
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
