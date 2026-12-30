// Function declarations and expressions - eval half
import { operator, compile } from '../parse.js';
import { RETURN } from './op/arrow.js';
import { params as bindParams } from './bind.js';

operator('function', (name, params, body) => {
  body = body ? compile(body) : () => undefined;
  const bind = bindParams(params);
  return ctx => {
    const fn = (...args) => {
      const l = {};
      const fnCtx = new Proxy(l, {
        get: (l, k) => k in l ? l[k] : ctx[k],
        set: (l, k, v) => ((k in l ? l : ctx)[k] = v, true),
        has: (l, k) => k in l || k in ctx
      });
      bind(args, fnCtx, l);
      try { return body(fnCtx); }
      catch (e) { if (e === RETURN) return e[0]; throw e; }
    };
    if (name) ctx[name] = fn;
    return fn;
  };
});

operator('function*', (name, params, body) => {
  throw Error('Generator functions are not supported in evaluation');
});
