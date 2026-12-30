// Variable declarations: let, const, var - eval half
import { operator, compile } from '../parse.js';
import { toKey, unsafeName } from './access.js';

// Flatten comma into array: [',', a, b, c] → [a, b, c]
const flatten = items => items[0]?.[0] === ',' ? items[0].slice(1) : items;

// Destructure value into `to`, by default the context. Default values are read from the context
export const destructure = (pattern, value, ctx, to = ctx) => {
  if (typeof pattern === 'string') { to[pattern] = value; return; }
  const [op, ...raw] = pattern;
  const items = flatten(raw);
  if (op === '{}') {
    const used = [];
    for (const item of items) {
      if (item == null) continue; // empty pattern: {}
      // Rest: {...rest}
      if (Array.isArray(item) && item[0] === '...') {
        const rest = {};
        for (const k in value) if (!used.includes(k) && !unsafeName(k)) rest[k] = value[k];
        to[item[1]] = rest;
        break;
      }
      let key, binding, def;
      // Shorthand: {x} → item is 'x'
      // With default: {x = 1} → ['=', 'x', default]
      // Rename: {x: y} → [':', 'x', 'y']
      if (typeof item === 'string') { key = binding = item }
      else if (item[0] === '=') { typeof item[1] === 'string' ? (key = binding = item[1]) : ([, key, binding] = item[1]); def = item[2] }
      else { [, key, binding] = item }
      used.push(key = toKey(key));
      let val = unsafeName(key) ? undefined : value[key];
      if (val === undefined && def) val = compile(def)(ctx);
      destructure(binding, val, ctx, to);
    }
  }
  else if (op === '[]') {
    let i = 0;
    for (const item of items) {
      if (item === null) { i++; continue; }
      if (Array.isArray(item) && item[0] === '...') { destructure(item[1], value.slice(i), ctx, to); break; }
      let binding = item, def;
      if (Array.isArray(item) && item[0] === '=') [, binding, def] = item;
      let val = value[i++];
      if (val === undefined && def) val = compile(def)(ctx);
      destructure(binding, val, ctx, to);
    }
  }
};

// Function parameters: returns a binder of arguments to names in `l`. A pattern or a default value
// binds as an element of an array pattern does
export const params = ps => {
  ps = !ps ? [] : ps[0] === ',' ? ps.slice(1) : [ps];
  if (ps.every(p => typeof p === 'string')) return (args, l) => ps.forEach((p, i) => l[p] = args[i]);
  ps = ['[]', [',', ...ps]];
  return (args, l, ctx) => destructure(ps, args, ctx, l);
};

const varOp = (...decls) => {
  decls = decls.map(d => {
    // Just identifier: let x
    if (typeof d === 'string') return ctx => { ctx[d] = undefined; };
    // Assignment: let x = 1
    if (d[0] === '=') {
      const [, pattern, val] = d;
      const v = compile(val);
      if (typeof pattern === 'string') return ctx => { ctx[pattern] = v(ctx); };
      return ctx => destructure(pattern, v(ctx), ctx);
    }
    return compile(d);
  });
  return ctx => { for (const d of decls) d(ctx); };
};
operator('let', varOp);
operator('const', varOp);
operator('var', varOp);
