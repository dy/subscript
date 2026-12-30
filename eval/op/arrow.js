// Arrow function operator - eval half
import { operator } from '../../parse.js';
import { func, scope } from '../scope.js';

operator('=>', (a, b) => {
  // A `{}` body is a block: an object needs parens, `({…})`
  const isBlock = b?.[0] === '{}', run = func(a?.[0] === '()' ? a[1] : a, isBlock ? b[1] : b, !isBlock);
  return ctx => (...args) => run(scope(ctx), args);
});
