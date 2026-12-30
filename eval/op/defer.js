// Defer operator - eval half
import { operator, compile } from '../../parse.js';

// Kept in the context of the program, wherever it stands
operator('defer', a => {
  const at = compile.find?.('__deferred__')?.at ?? (ctx => ctx);
  a = compile(a);
  return ctx => { (at(ctx).__deferred__ ||= []).push(a); };
});
