// Optional chaining operators - eval half
import { operator, compile } from '../../parse.js';
import { toKey, unsafeName, elems, link, SKIP } from '../access.js';

operator('?.', (a, b) => (a = compile(a), b = toKey(b), unsafeName(b) ? () => undefined : link(a, o => o[b], true)));
operator('?.[]', (a, b) => (a = compile(a), b = compile(b), link(a, (o, ctx) => {
  const key = toKey(b(ctx));
  return unsafeName(key) ? undefined : o[key];
}, true)));
operator('?.()', (a, b) => {
  const args = elems(b);
  const invoke = (f, o, ctx) => f == null ? SKIP : Reflect.apply(f, o, args(ctx));
  const op = a[0], member = op === '.' || op === '?.', optional = op === '?.' || op === '?.[]';

  // Keep `this` of a method, and whether its own access is optional.
  if (member || ((op === '[]' || op === '?.[]') && a.length === 3)) {
    const obj = compile(a[1]), key = member ? toKey(a[2]) : compile(a[2]);
    return link(obj, (o, ctx, k = member ? key : toKey(key(ctx))) => unsafeName(k) ? SKIP : invoke(o[k], o, ctx), optional, true);
  }
  return link(compile(a), (f, ctx) => invoke(f, undefined, ctx), false, true);
});
