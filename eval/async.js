// Async/await/yield - eval half
import { operator, compile } from '../parse.js';
import { named } from './scope.js';

operator('async', fn => {
  // The name is the async function's
  if (fn[0] === 'function' && fn[1]) return named(fn[1], () => compile(['async', ['function', null, ...fn.slice(2)]]));
  const inner = compile(fn);
  return ctx => {
    const f = inner(ctx);
    return async function(...args) { return f.apply(this, args); };
  };
});
operator('await', a => (a = compile(a), async ctx => await a(ctx)));
operator('yield', a => (a = a ? compile(a) : null, ctx => { throw { __yield__: a ? a(ctx) : undefined }; }));
operator('yield*', a => (a = compile(a), ctx => { throw { __yield_all__: a(ctx) }; }));
