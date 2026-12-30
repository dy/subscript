// Sequence operators - eval half: returns last evaluated value
import { operator, compile } from '../parse.js';

// Takes the list whole: each argument of a call takes a place on the stack
export const seq = args => (args = args.map(n => compile(n)), ctx => {
  let r;
  for (const arg of args) r = arg(ctx);
  return r;
});
operator(',', (...args) => seq(args));
operator(';', (...args) => seq(args));
