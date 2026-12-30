// Defer operator - eval half
import { operator, compile } from '../../parse.js';

// Kept in the context, from any scope of the program
operator('defer', (a, at = compile.at('__deferred__')) => (a = compile(a), ctx => { (at(ctx).__deferred__ ||= []).push(() => a(ctx)); }));
