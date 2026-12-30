// Variable declarations: let, const, var - eval half
import { operator, compile } from '../parse.js';
import { bind } from './bind.js';

const varOp = (...decls) => {
  decls = decls.map(d => {
    // Just identifier: let x
    if (typeof d === 'string') return ctx => { ctx[d] = undefined; };
    // Assignment: let x = 1
    if (d[0] === '=') {
      const set = bind(d[1]), v = compile(d[2]);
      return ctx => set(v(ctx), ctx, ctx);
    }
    return compile(d);
  });
  return ctx => { for (const d of decls) d(ctx); };
};
operator('let', varOp);
operator('const', varOp);
operator('var', varOp);
