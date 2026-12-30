// Names of functions and blocks
import { operator, compile } from '../parse.js';
import { args } from './access.js';
import { params } from './bind.js';

// A scope is an object of the names declared in it, with the scope around it as OUT. The outermost is the context, which has
// every other name. How many scopes out a name is, is known when compiled: `here` lists the names of each, the innermost first
const OUT = Symbol('out');
let here = [];
export const inside = (names, make) => { const was = here; here = [names, ...was]; try { return make(); } finally { here = was; } };
export const scope = ctx => ({ [OUT]: ctx });

compile.at = name => {
  const i = here.findIndex(names => names.includes(name)), up = i < 0 ? here.length : i;
  return up ? ctx => { for (let i = up; i--;) ctx = ctx[OUT]; return ctx; } : ctx => ctx;
};
const id = compile.id;
compile.id = name => {
  const get = id(name), at = compile.at(name);
  return !here.length || here[0].includes(name) ? get : ctx => get(at(ctx));
};

// f(): a name of the context is called on it, as a member. One of a scope has no `this`
operator('()', (f, list) => {
  while (f?.[0] === '()' && f.length < 3) f = f[1];
  if (list === undefined || !here.some(names => names.includes(f))) return;
  f = compile(f); list = args(list);
  return ctx => f(ctx)(...list(ctx));
});

// Names a pattern binds
export const names = p => typeof p === 'string' ? [p] : !p || p[0] == null ? [] :
  p[0] === '=' ? names(p[1]) : p[0] === ':' ? names(p[2]) : p.slice(1).flatMap(names);

// Parameters and a body, [set(args, s), run(s)] for the scope of a call. The body may have names of its `own`, which parameters don't see
export const func = (ps, body, own = [], self = []) => {
  self = [...self, ...names(ps)];
  return [inside(self, () => params(ps)), inside([...own, ...self], () => compile(body))];
};

// A function or a class knows its own name. At the top of a program the context gets it
export const named = (name, make) => {
  if (!name) return make();
  const top = !here.length, run = top ? make() : inside([name], make);
  return ctx => { const s = top ? ctx : scope(ctx); return s[name] = run(s); };
};
