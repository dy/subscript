// Binding patterns: names of let/const/var, loops, parameters and destructuring assignment. Registers no operators
import { compile } from '../parse.js';
import { toKey, unsafeName } from './access.js';

const err = msg => { throw Error(msg) };

// Comma list into array: null → [], 'a' → ['a'], [',', 'a', 'b'] → ['a', 'b']
const list = a => !a ? [] : a[0] === ',' ? a.slice(1) : [a];

// First n values of an iterable
const take = (iterable, n, res = []) => { for (const v of iterable) if (res.push(v) >= n) break; return res; };

// Compile a binding pattern: x, x = 1, [a, , ...b], {a, b: c = 1, [k]: d, ...e}. The binder writes the names
// it takes from a value into `to`; default values and computed keys are read from the context
export const bind = pattern => {
  if (typeof pattern === 'string') return (v, ctx, to) => { to[pattern] = v; };
  const [op, a, b] = pattern;
  if (op === '=') {
    const set = bind(a), def = compile(b);
    return (v, ctx, to) => set(v === undefined ? def(ctx) : v, ctx, to);
  }
  const items = list(a);
  if (op === '[]') {
    const set = params(a), n = items.some(p => p?.[0] === '...') ? Infinity : items.length;
    return (v, ctx, to) => set(take(v, n), ctx, to);
  }
  if (op !== '{}') err('Invalid binding');
  const props = items.map(p => {
    if (p[0] === '...') {
      const set = bind(p[1]);
      return (v, ctx, to, used) => {
        const rest = {};
        for (const k of Object.keys(v)) if (!unsafeName(k)) rest[k] = v[k];
        for (const k of used) delete rest[k];
        set(rest, ctx, to);
      };
    }
    // {k: x}, {'k': x}, {[k]: x}, {x}, {x = 1}
    const [, k, x] = p[0] === ':' ? p : [, p[0] === '=' ? p[1] : p, p];
    const key = typeof k === 'string' ? () => k : compile(k[0] === '[]' ? k[1] : k), set = bind(x);
    return (v, ctx, to, used) => {
      const k = toKey(key(ctx));
      used.push(k);
      set(unsafeName(k) ? undefined : v[k], ctx, to);
    };
  });
  return (v, ctx, to) => {
    if (v == null) throw TypeError(`Cannot destructure ${v}`);
    const used = [];
    for (const set of props) set(v, ctx, to, used);
  };
};

// Compile function parameters, the elements of an array pattern: the binder takes an array of arguments
export const params = ps => {
  ps = list(ps).map((p, i) => {
    if (p == null) return () => {};
    const rest = p[0] === '...', set = bind(rest ? p[1] : p);
    return rest ? (args, ctx, to) => set(args.slice(i), ctx, to) : (args, ctx, to) => set(args[i], ctx, to);
  });
  return (args, ctx, to) => { for (const set of ps) set(args, ctx, to); };
};
