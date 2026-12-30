// Switch - eval half
import { operator, compile } from '../parse.js';
import { Jump, hoist, inside, lexical, list, scope, within } from './scope.js';

operator('switch', (val, ...cases) => {
  // The cases are one block: its functions first, then the case that matches, or the default, and those after it
  const all = cases.map(c => list(c[0] === 'case' ? c[2] : c[1])), decl = lexical([';', ...all.flat()]), parts = all.map(hoist);
  const [fns, tests, steps] = inside(decl, () => [
    parts.flatMap(p => p[0]).map(compile), cases.map(c => c[0] === 'case' ? compile(c[1]) : null), within(['break'], () => parts.map(p => p[1].map(compile)))
  ]);
  val = compile(val);

  return ctx => {
    const v = val(ctx);
    if (decl) ctx = scope(ctx, decl);
    for (const fn of fns) fn(ctx);
    let i = tests.findIndex(test => test && test(ctx) === v), res;
    if (i < 0) i = tests.indexOf(null);
    try { if (i >= 0) for (; i < steps.length; i++) for (const step of steps[i]) res = step(ctx); }
    catch (e) { if (!(e instanceof Jump && e.kind === 'break' && e.value == null)) throw e; }
    return res;
  };
});
