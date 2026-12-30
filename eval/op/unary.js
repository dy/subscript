// Unary keyword operators - eval half
import { operator, compile } from '../../parse.js';
import { args, prop } from '../access.js';

operator('typeof', a => (a = compile(a), ctx => typeof a(ctx)));
operator('void', a => (a = compile(a), ctx => (a(ctx), undefined)));
// What is no property is evaluated and left; a name is no operand, as in strict JS
const isName = n => typeof n === 'string' || (n[0] === '()' && n.length === 2 && isName(n[1]));
operator('delete', a => {
  if (isName(a)) throw SyntaxError('Delete of a name');
  a = prop(a, (obj, key) => delete obj[key]);
  return ctx => a(ctx) ?? true;
});
operator('new', (call) => {
  const target = compile(call?.[0] === '()' ? call[1] : call);
  const list = args(call?.[0] === '()' ? call[2] : null);
  return ctx => new (target(ctx))(...list(ctx));
});
