// Arrow function operator - eval half
import { operator, compile } from '../../parse.js';
import { params } from '../bind.js';

// RETURN: array to hold value - reused, no allocation per throw
export const RETURN = [];

operator('=>', (a, b) => {
  // Normalize params: () → [], x → [x], (a, b) → [a, b]
  const bind = params(a?.[0] === '()' ? a[1] : a);
  // Arrow body: {} is always block (need parens for object: ({...}))
  // Block body returns undefined unless explicit return
  const isBlock = b?.[0] === '{}';
  b = compile(isBlock ? ['{', b[1]] : b);
  return ctx => (...args) => {
    const l = {};
    const fnCtx = new Proxy(l, {
      get: (l, k) => k in l ? l[k] : ctx?.[k],
      set: (l, k, v) => ((k in l ? l : ctx)[k] = v, true),
      has: (l, k) => k in l || (ctx ? k in ctx : false)
    });
    bind(args, fnCtx, l);
    try { const r = b(fnCtx); return isBlock ? undefined : r; }
    catch (e) { if (e === RETURN) return e[0]; throw e; }
  };
});
