// Unary keyword operators - eval half
import { operator, compile } from '../../parse.js';
import { elems, prop } from '../access.js';

operator('typeof', a => (a = compile(a), ctx => typeof a(ctx)));
operator('void', a => (a = compile(a), ctx => (a(ctx), undefined)));
// Only a property is deleted: a name or a value is evaluated and left
operator('delete', a => (
  a = typeof a !== 'string' && prop(a, (obj, key) => delete obj[key]) || compile(a),
  ctx => (a(ctx), true)
));
operator('new', (call) => {
  const target = compile(call?.[0] === '()' ? call[1] : call);
  const args = elems(call?.[0] === '()' ? call[2] : null);
  return ctx => new (target(ctx))(...args(ctx));
});
