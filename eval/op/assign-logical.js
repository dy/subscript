// Logical/nullish assignment operators + destructuring assignment - eval half
import { operator, compile } from '../../parse.js';
import { bind } from '../bind.js';
import { isLval, prop } from '../access.js';

const err = msg => { throw Error(msg) };

// Override = to support destructuring
operator('=', (a, b) => {
  // Handle let/const/var declarations: ['=', ['let', pattern], value]
  if (Array.isArray(a) && (a[0] === 'let' || a[0] === 'const' || a[0] === 'var')) {
    const set = bind(a[1]);
    b = compile(b);
    return ctx => set(b(ctx), ctx, ctx);
  }
  isLval(a) || err('Invalid assignment target');
  return (b = compile(b), prop(a, (obj, path, ctx) => obj[path] = b(ctx)));
});

operator('||=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] ||= b(ctx))));
operator('&&=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] &&= b(ctx))));
operator('??=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] ??= b(ctx))));
