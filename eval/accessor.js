// Object accessor properties (getters/setters) - eval half: an entry of a literal or a class, [key, descriptor, true]
import { operator } from '../parse.js';
import { propKey } from './access.js';
import { method } from './block.js';

operator('get', (key, params, body) => {
  key = propKey(key);
  const run = method(null, body);
  return ctx => [[key(ctx), { get() { return run(ctx, [], this); } }, true]];
});

operator('set', (key, param, body) => {
  key = propKey(key);
  const run = method(param, body);
  return ctx => [[key(ctx), { set(v) { run(ctx, [v], this); } }, true]];
});
