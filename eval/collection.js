// Collection literals - eval half
// Block vs object detection (jessie):
//   ['{}', [';', ...]]     → ['{', body]     block with statements
//   ['{}', ['let', ...]]   → ['{', body]     block with declaration
//   ['{}', null]           → ['{}', null]    empty object {}
//   ['{}', 'a']            → ['{}', 'a']     object shorthand {a}
//   ['{}', [':', k, v]]    → ['{}', ...]     object literal
import { operator, compile } from '../parse.js';
import { propKey } from './access.js';

// Object inner: null, string, or array starting with : , ... get set
const isObject = a => a == null || typeof a === 'string' || [':', ',', '...', 'get', 'set'].includes(a[0]);

// Entries of a literal or a class as properties of an object: [key, value] or [key, descriptor, true]
export const define = (obj, entries, enumerable = true) => {
  for (const [k, v, accessor] of entries)
    if (enumerable && !accessor) obj[k] = v;
    else Object.defineProperty(obj, k, { ...accessor ? v : { value: v, writable: true }, enumerable, configurable: true });
  return obj;
};

operator('{}', (a, b) => {
  if (b !== undefined) return;
  // Block: not an object pattern
  if (!isObject(a)) return compile(['{', a]);
  // Object literal
  a = !a ? [] : a[0] !== ',' ? [a] : a.slice(1);
  const props = a.map(p => compile(typeof p === 'string' ? [':', p, p] : p));
  return ctx => define({}, props.flatMap(f => f(ctx)));
});

// Block statement. eval/block.js gives it a scope
operator('{', body => body ? compile(body) : () => undefined);

operator(':', (a, b) => (a = propKey(a), b = compile(b), ctx => [[a(ctx), b(ctx)]]));
