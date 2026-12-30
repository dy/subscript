// try/catch/finally/throw - eval half
import { operator, compile } from '../parse.js';
import { block, isJump } from './block.js';
import { inside, names, scope } from './scope.js';
import { bind } from './bind.js';

operator('try', (body, ...clauses) => {
  const [caught, last] = ['catch', 'finally'].map(k => clauses.find(c => c?.[0] === k)), param = caught?.[1];
  body = block(body);
  const [set, handle] = inside(names(param), () => [param != null && bind(param), caught && block(caught[2])]);
  const end = last && block(last[1]);

  return ctx => {
    try { return body(ctx); }
    catch (e) {
      if (!handle || isJump(e)) throw e;
      const s = scope(ctx);
      if (set) set(e, s);
      return handle(s);
    }
    finally { end?.(ctx); }
  };
});

operator('throw', val => (val = compile(val), ctx => { throw val(ctx); }));
