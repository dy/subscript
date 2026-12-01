// Unary keyword operators - eval half
import { operator, compile } from '../../parse.js';
import { elems } from '../access.js';

operator('typeof', a => (a = compile(a), ctx => typeof a(ctx)));
operator('void', a => (a = compile(a), ctx => (a(ctx), undefined)));
operator('delete', a => {
  if (a[0] === '.') {
    const obj = compile(a[1]), key = a[2];
    return ctx => delete obj(ctx)[key];
  }
  if (a[0] === '[]') {
    const obj = compile(a[1]), key = compile(a[2]);
    return ctx => delete obj(ctx)[key(ctx)];
  }
  return () => true;
});
operator('new', (call) => {
  const target = compile(call?.[0] === '()' ? call[1] : call);
  const args = elems(call?.[0] === '()' ? call[2] : null);
  return ctx => new (target(ctx))(...args(ctx));
});
