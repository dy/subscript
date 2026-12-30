// Loops, break, continue, return - eval half
import { operator, compile } from '../parse.js';
import { Jump, block, captures, inside, leave, lexical, scope, within } from './scope.js';
import { bind } from './bind.js';

// A loop goes by turns: `each` calls turn(ctx) for every one. `continue` ends a turn and `break` the loop,
// a bare one or one by the loop's label. The value is the last turn's
const loop = (body, label, each) => {
  body = within(['break', 'continue', ...label ? [`break ${label}`, `continue ${label}`] : []], () => block(body));
  const mine = (e, kind) => e instanceof Jump && e.kind === kind && (e.value == null || e.value === label);
  return ctx => {
    let res;
    const turn = ctx => { try { res = body(ctx); } catch (e) { if (!mine(e, 'continue')) throw e; } };
    try { each(ctx, turn); } catch (e) { if (!mine(e, 'break')) throw e; }
    return res;
  };
};

operator('while', (cond, body, label) => (cond = compile(cond), loop(body, label, (ctx, turn) => { while (cond(ctx)) turn(ctx); })));
operator('do', (body, cond, label) => (cond = compile(cond), loop(body, label, (ctx, turn) => { do turn(ctx); while (cond(ctx)); })));

operator('for', (head, body, label) => {
  // Without a closure to keep them, turns share one scope
  const kept = captures(head) || captures(body);
  if (head?.[0] === ';') {
    const decl = lexical(head[1]);
    return inside(decl, () => {
      const [init, cond, step] = [head[1], head[2] ?? [, true], head[3]].map(n => n == null ? () => {} : compile(n));
      return loop(body, label, (ctx, turn) => {
        if (decl) ctx = scope(ctx, decl);
        // A closure keeps the turn it is made in
        const next = decl && kept ? () => { ctx = { ...ctx }; } : () => {};
        init(ctx);
        for (next(); cond(ctx); next(), step(ctx)) turn(ctx);
      });
    });
  }
  if (head?.[0] !== 'in' && head?.[0] !== 'of') throw SyntaxError('Invalid for head');
  let [op, target, from] = head;
  const decl = lexical(target);
  return inside(decl, () => {
    const set = bind(['let', 'const', 'var'].includes(target[0]) ? target[1] : target, !decl);
    from = compile(from);
    return loop(body, label, (ctx, turn) => {
      let s = decl ? scope(ctx, decl) : ctx;
      const values = from(s), go = v => {
        if (decl && kept) s = scope(ctx, decl);
        set(v, s);
        turn(s);
      };
      if (op === 'in') for (const k in values) go(k);
      else for (const v of values) go(v);
    });
  });
});

// label: loop
operator(':', (label, n) => typeof label === 'string' && ['for', 'while', 'do'].includes(n?.[0]) ? compile([...n, label]) : undefined);

for (const kind of ['break', 'continue']) operator(kind, label => (leave(kind, label), () => { throw new Jump(kind, label); }));
operator('return', v => (leave('return'), v = v === undefined ? () => undefined : compile(v), ctx => { throw new Jump('return', v(ctx)); }));
