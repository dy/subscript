// Variable declarations: let, const, var - eval half
import { operator, operators, compile } from '../parse.js';
import './seq.js';
import { bind } from './bind.js';
import { hoist, lexical as declared } from './scope.js';

const lexical = (...list) => {
  list = list.map(d => d[0] === '=' ? [bind(d[1]), compile(d[2])] : [bind(d), () => undefined]);
  return ctx => { for (const [set, v] of list) set(v(ctx), ctx); };
};
operator('let', lexical);
operator('const', (...list) => {
  if (list.some(d => d[0] !== '=')) throw SyntaxError('Missing initializer in const declaration');
  return lexical(...list);
});
// The name of a `var` is there already: the function has made it. The top of a program is no function, so the context gets it here
operator('var', (...list) => {
  list = list.map(d => {
    if (d[0] !== '=') { const at = compile.find(d)?.at ?? (ctx => ctx); return ctx => { const o = at(ctx); if (!(d in o)) o[d] = undefined; }; }
    const set = bind(d[1], true), v = compile(d[2]);
    return ctx => set(v(ctx), ctx);
  });
  return ctx => { for (const run of list) run(ctx); };
});

// Statements where functions or classes are declared
const seq = operators[';'];
operator(';', (...all) => {
  declared([';', ...all]);
  const [fns, rest] = hoist(all);
  if (fns.length || rest.some((n, i) => n !== all[i])) return seq(...fns, ...rest);
});
