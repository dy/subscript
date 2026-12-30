// Variable declarations: let, const, var - eval half
import { operator, compile } from '../parse.js';
import { bind } from './bind.js';
import './block.js';

// let and const declare in the scope they stand in. The names of var are there already, and one without a value keeps what it has
const varOp = assign => (...decls) => {
  decls = decls.map(d => d[0] === '=' ? [bind(d[1], assign), compile(d[2])] : [bind(d, assign), assign ? compile(d) : () => undefined]);
  return ctx => { for (const [set, v] of decls) set(v(ctx), ctx); };
};
operator('let', varOp());
operator('const', varOp());
operator('var', varOp(true));
