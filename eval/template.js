// Template literals - eval half
import { operator, compile } from '../parse.js';

operator('`', (...parts) => (parts = parts.map(compile), ctx => parts.reduce((s, p) => `${s}${p(ctx)}`, '')));
operator('``', (tag, ...parts) => {
  tag = compile(tag);
  const strings = [], exprs = [];
  // Strings and expressions alternate: a literal at an odd place is a value, `${1}`
  parts.forEach((p, i) => i % 2 ? exprs.push(compile(p)) : strings.push(p[1]));
  const strs = Object.assign([...strings], { raw: strings });
  return ctx => tag(ctx)(strs, ...exprs.map(e => e(ctx)));
});
