// Logical/nullish assignment operators + destructuring assignment - eval half
import { operator, compile } from '../../parse.js';
import { bind } from '../bind.js';
import { isLval, prop } from '../access.js';

const err = msg => { throw Error(msg) };

// [a, b] = c, {a, b} = c
operator('=', (a, b) => {
  b = compile(b);
  if (a?.[0] === '{}' || (a?.[0] === '[]' && a.length === 2)) {
    const set = bind(a, true);
    return ctx => { const v = b(ctx); set(v, ctx); return v; };
  }
  isLval(a) || err('Invalid assignment target');
  return prop(a, (obj, path, ctx) => obj[path] = b(ctx));
});

operator('||=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] ||= b(ctx))));
operator('&&=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] &&= b(ctx))));
operator('??=', (a, b) => (isLval(a) || err('Invalid assignment target'), b = compile(b), prop(a, (o, k, ctx) => o[k] ??= b(ctx))));
