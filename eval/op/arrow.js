// Arrow function operator - eval half
import { operator } from '../../parse.js';
import { func, scope } from '../scope.js';

operator('=>', (ps, body) => {
  // A `{}` body is a block: an object needs parens, `({…})`. It has no value
  const isBlock = body?.[0] === '{}', [set, run] = func(ps?.[0] === '()' ? ps[1] : ps, isBlock ? ['{', body[1]] : body);
  return ctx => (...args) => { const s = scope(ctx); set(args, s); const r = run(s); return isBlock ? undefined : r; };
});
