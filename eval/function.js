// Function declarations and expressions - eval half
import { operator } from '../parse.js';
import { method } from './block.js';
import { named } from './scope.js';
import './var.js';

operator('function', (name, params, body) => named(name, () => {
  const run = method(params, body);
  return ctx => function (...args) { return run(ctx, args, this); };
}));

// An arrow of statements: `this` is the one around it
operator('=>', (params, body) => {
  if (body?.[0] !== '{}') return;
  const run = method(params?.[0] === '()' ? params[1] : params, body[1], []);
  return ctx => (...args) => run(ctx, args);
});

operator('function*', (name, params, body) => {
  throw Error('Generator functions are not supported in evaluation');
});
