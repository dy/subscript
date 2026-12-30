// Blocks, functions of statements and jumps out of them
import { operator, operators, compile } from '../parse.js';
import { func, inside, names, scope } from './scope.js';
import './seq.js';

// break, continue and return are thrown, up to the loop or the function they end: [JUMP, kind, label or value]
export const JUMP = Symbol('jump');
export const isJump = (e, kind, label) => e?.[0] === JUMP && (!kind || e[1] === kind && (e[2] == null || e[2] === label));

// The name of a function statement: function f() {}, async function f() {}
const fnName = n => n?.[0] === 'async' ? fnName(n[1]) : n?.[0] === 'function' ? n[1] : null;
const nameless = n => n[0] === 'async' ? ['async', nameless(n[1])] : ['function', null, ...n.slice(2)];

// Statements in the order they run, functions first. A function and a class are declared as by let
const hoist = all => [
  ...all.filter(fnName).map(n => ['let', ['=', fnName(n), nameless(n)]]),
  ...all.filter(n => !fnName(n)).map(n => n?.[0] === 'class' && n[1] ? ['let', ['=', n[1], n]] : n)
];
const seq = operators[';'];
operator(';', (...all) => seq(...hoist(all)));
export const list = n => hoist(n == null ? [] : n[0] === ';' ? n.slice(1) : [n]);
const steps = all => all.length === 1 ? all[0] : [';', ...all];

// Names statements declare: let and const in their block, var in the function, however deep it stands
export const declared = all => all.filter(n => n?.[0] === 'let' || n?.[0] === 'const').flatMap(names);
const FN = ['function', '=>', 'class', 'get', 'set'];
const vars = n => !Array.isArray(n) || n[0] == null || FN.includes(n[0]) ? [] : n[0] === 'var' ? names(n) : n.slice(1).flatMap(vars);

// Whether a function is made in a tree: it keeps the scope it is made in
export const captures = n => Array.isArray(n) && n[0] != null && (FN.includes(n[0]) || n.some(captures));

// Statements, in a scope if they declare something
export const block = n => {
  const all = list(n), own = declared(all);
  if (!own.length) return compile(steps(all));
  const run = inside(own, () => compile(steps(all)));
  return ctx => run(scope(ctx));
};
operator('{', block);

// A function of statements: its value is what it returns
export const method = (ps, body, self = ['this']) => {
  const all = list(body), [set, run] = func(ps, steps(all), [...vars(body), ...declared(all)], self);
  return (ctx, args, self) => {
    const s = scope(ctx);
    s.this = self;
    try { set(args, s); run(s); } catch (e) { if (isJump(e)) return e[2]; throw e; }
  };
};
