// try/catch/finally/throw - eval half
import { operator, compile } from '../parse.js';
import { Jump, block, inside, lexical, names, scope } from './scope.js';
import { bind } from './bind.js';

operator('try', (body, ...clauses) => {
  const [caught, last] = ['catch', 'finally'].map(k => clauses.find(c => c?.[0] === k));
  const param = caught?.[1], decl = param == null ? null : lexical(['let', param]) ?? { names: [] };
  const [set, handle] = inside(decl, () => [decl && bind(param), caught && block(caught[2], names(param))]), end = last && block(last[1]);
  body = block(body);

  return ctx => {
    try { return body(ctx); }
    catch (e) {
      if (!handle || e instanceof Jump) throw e;
      if (!decl) return handle(ctx);
      const s = scope(ctx, decl);
      set(e, s);
      return handle(s);
    }
    finally { end?.(ctx); }
  };
});

operator('throw', val => (val = compile(val), ctx => { throw val(ctx); }));
