// Function declarations and expressions - eval half
import { operator } from '../parse.js';
import { method, named } from './scope.js';
import './var.js';

operator('function', (name, params, body) => {
  return named(name, () => {
    const run = method(params, body);
    return ctx => function (...args) { return run(ctx, args, this); };
  });
});

operator('function*', () => {
  throw Error('Generator functions are not supported in evaluation');
});
