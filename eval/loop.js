// Loops - eval half
import { operator, compile } from '../parse.js';
import { block, captures, declared, isJump, JUMP } from './block.js';
import { inside, scope } from './scope.js';
import { bind } from './bind.js';

// `each` calls turn(ctx) for every turn of a loop, and the value is the last one's. `continue` ends a turn, and `break` the loop
const loop = (body, label, each) => {
  body = block(body);
  return ctx => {
    let res;
    const turn = ctx => { try { res = body(ctx); } catch (e) { if (!isJump(e, 'continue', label)) throw e; } };
    try { each(ctx, turn); } catch (e) { if (!isJump(e, 'break', label)) throw e; }
    return res;
  };
};

operator('while', (cond, body, label) => (cond = compile(cond), loop(body, label, (ctx, turn) => { while (cond(ctx)) turn(ctx); })));
operator('do', (body, cond, label) => (cond = compile(cond), loop(body, label, (ctx, turn) => { do turn(ctx); while (cond(ctx)); })));

operator('for', ([op, init, ...rest], body, label) => {
  const own = declared([init]);
  if (op === ';') return inside(own, () => {
    const [start, cond, step] = [init, rest[0] ?? [, true], rest[1]].map(n => n == null ? () => {} : compile(n));
    // A function made in a turn keeps the names of that turn
    const next = captures([op, init, ...rest, body]) ? ctx => ({ ...ctx }) : ctx => ctx;
    return loop(body, label, (ctx, turn) => {
      start(ctx = scope(ctx));
      for (ctx = next(ctx); cond(ctx); ctx = next(ctx), step(ctx)) turn(ctx);
    });
  });
  // for (x in o), for (let x of xs). In for (var x = 1 in o) x is 1 before `o` is read
  let start = () => {};
  if (init[0] === 'var' && init[1][0] === '=') start = compile(init), init = init[1][1];
  const from = compile(rest[0]);
  return inside(own, () => {
    const set = bind(['let', 'const', 'var'].includes(init[0]) ? init[1] : init, !own.length);
    return loop(body, label, (ctx, turn) => {
      start(ctx);
      const go = (v, s = scope(ctx)) => { set(v, s); turn(s); };
      if (op === 'in') for (const k in from(ctx)) go(k);
      else for (const v of from(ctx)) go(v);
    });
  });
});

// label: for (…) …
operator(':', (label, n) => ['for', 'while', 'do'].includes(n?.[0]) ? compile([...n, label]) : undefined);

for (const kind of ['break', 'continue']) operator(kind, label => () => { throw [JUMP, kind, label]; });
operator('return', v => (v = v === undefined ? () => undefined : compile(v), ctx => { throw [JUMP, 'return', v(ctx)]; }));
