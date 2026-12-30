// Binding patterns: names of let/const/var, loops, parameters and destructuring assignment. Registers no operators
import { compile } from '../parse.js';
import { propKey, prop, unsafeName } from './access.js';

// Comma list into array: null → [], 'a' → ['a'], [',', 'a', 'b'] → ['a', 'b']
const list = a => !a ? [] : a[0] === ',' ? a.slice(1) : [a];

// First n values of an iterable
const take = (iterable, n, res = []) => { for (const v of iterable) if (res.push(v) >= n) break; return res; };

// Compile a binding pattern: x, x = 1, [a, , ...b], {a, b: c = 1, [k]: d, ...e}. The binder takes a value and declares its
// names in the scope it is given. One that is to `assign` writes them where they are, and members too: o.x
export const bind = (pattern, assign) => {
  if (typeof pattern === 'string') {
    const at = assign && compile.find?.(pattern)?.at;
    return at ? (v, ctx) => { at(ctx)[pattern] = v; } : (v, ctx) => { ctx[pattern] = v; };
  }
  const [op, a, b] = pattern;
  if (op === '=') {
    const set = bind(a, assign), def = compile(b);
    return (v, ctx) => set(v === undefined ? def(ctx) : v, ctx);
  }
  const items = list(a);
  if (op === '[]' && pattern.length < 3) {
    const set = params(a, assign), n = items.some(p => p?.[0] === '...') ? Infinity : items.length;
    return (v, ctx) => set(take(v, n), ctx);
  }
  if (op !== '{}') {
    const ref = prop(pattern, (obj, key) => [obj, key]);
    return (v, ctx) => { const at = ref(ctx); if (at) at[0][at[1]] = v; };
  }
  const props = items.map(p => {
    if (p[0] === '...') {
      const set = bind(p[1], assign);
      return (v, ctx, used) => {
        const rest = {};
        for (const k of Object.keys(v)) if (!unsafeName(k)) rest[k] = v[k];
        for (const k of used) delete rest[k];
        set(rest, ctx);
      };
    }
    // {k: x}, {'k': x}, {[k]: x}, {x}, {x = 1}
    const [, k, x] = p[0] === ':' ? p : [, p[0] === '=' ? p[1] : p, p];
    const key = propKey(k), set = bind(x, assign);
    return (v, ctx, used) => {
      const k = key(ctx);
      used.push(k);
      set(unsafeName(k) ? undefined : v[k], ctx);
    };
  });
  return (v, ctx) => {
    if (v == null) throw TypeError(`Cannot destructure ${v}`);
    const used = [];
    for (const set of props) set(v, ctx, used);
  };
};

// Compile function parameters, the elements of an array pattern: the binder takes an array of arguments
export const params = (ps, assign) => {
  ps = list(ps).map((p, i) => {
    if (p == null) return () => {};
    const rest = p[0] === '...', set = bind(rest ? p[1] : p, assign);
    return rest ? (args, ctx) => set(args.slice(i), ctx) : (args, ctx) => set(args[i], ctx);
  });
  return (args, ctx) => { for (const set of ps) set(args, ctx); };
};
