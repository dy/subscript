// Switch - eval half
import { operator, compile } from '../parse.js';
import { declared, isJump, list } from './block.js';
import { inside, scope } from './scope.js';

operator('switch', (val, ...cases) => {
  val = compile(val);
  // Cases are one block: [test, statements]
  cases = cases.map(c => [c[0] === 'case' ? c[1] : null, list(c.at(-1))]);
  cases = inside(cases.flatMap(c => declared(c[1])), () => cases.map(([test, all]) => [test && compile(test), all.map(n => compile(n))]));

  return ctx => {
    const v = val(ctx), s = scope(ctx);
    let i = cases.findIndex(([test]) => test && test(s) === v), r;
    if (i < 0) i = cases.findIndex(([test]) => !test);
    try { if (i >= 0) for (; i < cases.length; i++) for (const stmt of cases[i][1]) r = stmt(s); }
    catch (e) { if (!isJump(e, 'break')) throw e; }
    return r;
  };
});
