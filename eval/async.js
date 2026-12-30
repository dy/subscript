// Async/await - eval half
import { operator, compile } from '../parse.js';
import { named } from './scope.js';

operator('async', fn => {
  // The name is the async function's
  const name = fn[0] === 'function' ? fn[1] : null;
  return named(name, () => {
    const inner = compile(name ? ['function', null, ...fn.slice(2)] : fn);
    return ctx => { const f = inner(ctx); return async function (...args) { return f.apply(this, args); }; };
  });
});
operator('await', a => (a = compile(a), async ctx => await a(ctx)));
for (const op of ['yield', 'yield*']) operator(op, () => { throw SyntaxError(`${op} stands only in a generator, and those are not evaluated`); });
