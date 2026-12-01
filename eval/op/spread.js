// Spread operator - eval half: an object literal's `...x`, as the entries it adds (null and undefined add none).
// In an array literal and in call arguments `...x` is read by `elems` (eval/access.js).
import { operator, compile } from '../../parse.js';
import { unsafeName } from '../access.js';

operator('...', a => (a = compile(a), ctx => {
  const obj = a(ctx) ?? {}, entries = [];
  for (const key of Object.keys(obj)) if (!unsafeName(key)) entries.push([key, obj[key]]);
  return entries;
}));
