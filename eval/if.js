// If/else - eval half
import { operator, compile } from '../parse.js';
import { block } from './block.js';

operator('if', (cond, body, alt) => {
  cond = compile(cond); body = block(body); alt = block(alt);
  return ctx => cond(ctx) ? body(ctx) : alt(ctx);
});
