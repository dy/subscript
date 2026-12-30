// Collection literals - eval half
// Block vs object detection (jessie):
//   ['{}', [';', ...]]     → ['{', body]     block with statements
//   ['{}', ['let', ...]]   → ['{', body]     block with declaration
//   ['{}', null]           → ['{}', null]    empty object {}
//   ['{}', 'a']            → ['{}', 'a']     object shorthand {a}
//   ['{}', [':', k, v]]    → ['{}', ...]     object literal
import { operator, compile } from '../parse.js';
import { propKey } from './access.js';
import { block } from './scope.js';
import './accessor.js';

// Object inner: null, string, or array starting with : , ... get set
const isObject = a => a == null || typeof a === 'string' || [':', ',', '...', 'get', 'set'].includes(a[0]);

// Entries of a literal or a class, [key, value] or [key, descriptor, true], as properties of an object
export const define = (obj, entries, enumerable = true) => {
  for (const [k, v, accessor] of entries)
    if (accessor) Object.defineProperty(obj, k, { ...v, enumerable, configurable: true });
    else if (enumerable && !Object.hasOwn(obj, k)) obj[k] = v;
    else Object.defineProperty(obj, k, { value: v, enumerable, configurable: true, writable: true });
  return obj;
};

operator('{}', (a, b) => {
  if (b !== undefined) return;
  // Block: not an object pattern
  if (!isObject(a)) return block(a);
  // Object literal
  a = !a ? [] : a[0] !== ',' ? [a] : a.slice(1);
  const props = a.map(p => compile(typeof p === 'string' ? [':', p, p] : p));
  return ctx => define({}, props.flatMap(f => f(ctx)));
});

// Block statement
operator('{', block);

operator(':', (a, b) => (a = propKey(a), b = compile(b), ctx => [[a(ctx), b(ctx)]]));
