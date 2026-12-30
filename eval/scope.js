// Scopes and jumps: what functions, blocks, loops, switch, catch and classes share. Registers no operators
import { compile } from '../parse.js';
import { unsafeName } from './access.js';
import { params } from './bind.js';

// Thrown by return, break and continue, and caught by what it leaves
export const Jump = class { constructor(kind, value) { this.kind = kind; this.value = value; } };

// === Names
// A name is found as it is compiled: so many scopes out. A scope holds the names declared in it and the scope around it, OUT.
// The outermost is the context, which has every other name: what a program declares at its top is the context's

const OUT = Symbol('out'), UNSET = Symbol('unset');
const early = k => { throw ReferenceError(`Cannot access '${k}' before initialization`); };

// Where the compiler stands: `names` of the scope, `consts` of them, the place `up` from it, and `exits`, what a jump can leave
let here = { exits: [] };
const stand = (place, make) => { const was = here; here = { ...was, ...place }; try { return make(); } finally { here = was; } };

// Compile what stands in a scope: its evaluators are to be given one, made by `scope`. Without names to declare there is none
export const inside = (decl, make, exits = here.exits) => stand(decl ? { consts: null, ...decl, up: here, exits } : { exits }, make);
// Names of let, const, class and function stand from the start of their scope, unreadable until they are given a value
export const scope = (outer, decl) => { const s = { [OUT]: outer }; if (decl) for (const k of decl.names) s[k] = UNSET; return s; };

const out = (s, d) => { while (d--) s = s[OUT]; return s; };
export const value = (s, k) => s[k] === UNSET ? early(k) : s[k];
// What stands for the scope where its name can't be written: throws as it is, after the value is evaluated
const locked = (s, k) => ({ get [k]() { return value(s, k); }, set [k](v) { value(s, k); throw TypeError(`Assignment to constant variable '${k}'`); } });

compile.find = name => {
  if (!here.up || typeof name !== 'string') return;
  let d = 0, place = here;
  while (place.up && !place.names.includes(name)) d++, place = place.up;
  const own = !!place.up, fixed = place.consts?.includes(name), read = (!own || unsafeName(name)) && compile.id(name);
  return {
    own,
    read: read ? ctx => read(out(ctx, d)) : d ? ctx => value(out(ctx, d), name) : ctx => value(ctx, name),
    at: ctx => { const s = out(ctx, d); return own && (fixed || s[name] === UNSET) ? locked(s, name) : s; }
  };
};

// === Jumps

export const within = (kinds, make) => stand({ exits: [...here.exits, ...kinds] }, make);
export const leave = (kind, label) => {
  const to = label ? `${kind} ${label}` : kind;
  if (!here.exits.includes(to)) throw SyntaxError(`Illegal ${to}`);
};

// === What a tree declares

const FN = ['function', '=>', 'class', 'get', 'set'];
export const list = n => n == null ? [] : n[0] === ';' ? n.slice(1) : [n];

// Names a pattern binds
export const names = p => typeof p === 'string' ? [p] : !Array.isArray(p) ? [] :
  p[0] === '=' ? names(p[1]) : p[0] === ':' ? names(p[2]) : p.slice(1).flatMap(names);

// The name of a function declaration: function f() {}, async function f() {}
const fnName = n => n?.[0] === 'function' ? n[1] : n?.[0] === 'async' ? fnName(n[1]) : null;
const unnamed = n => n[0] === 'async' ? ['async', unnamed(n[1])] : ['function', null, ...n.slice(2)];

// Names statements declare for the scope they stand in, or null. let, const and class share a name with nothing: not each other,
// nor a function, a var or a name `taken` by a parameter
export const lexical = (n, taken = []) => {
  const all = list(n), of = kind => all.flatMap(n => n?.[0] === kind ? n.slice(1).flatMap(names) : []);
  const consts = of('const'), own = [...consts, ...of('let'), ...all.map(n => n?.[0] === 'class' && n[1]).filter(Boolean)];
  const fns = all.map(fnName).filter(Boolean), res = [...own, ...fns];
  if (own.length) {
    const others = [...fns, ...vars(n), ...taken], twice = own.find((k, i) => own.indexOf(k) !== i || others.includes(k));
    if (twice) throw SyntaxError(`'${twice}' has already been declared`);
  }
  return res.length ? { names: res, consts } : null;
};

// Names of var: they belong to the function, however deep they stand
const vars = n => !Array.isArray(n) || n[0] == null || FN.includes(n[0]) ? [] :
  n[0] === 'var' ? n.slice(1).flatMap(names) : n.slice(1).flatMap(vars);

// Whether a tree makes a function, which would keep the scope it is made in
export const captures = n => Array.isArray(n) && n[0] != null && (FN.includes(n[0]) || n.some(captures));

// Whether a function reads `super`. It is no value: only a member of it or a call. Functions and classes inside have their own
const LINK = ['.', '[]', '()'];
export const usesSuper = n => {
  if (n === 'super') throw SyntaxError("'super' stands only before a member or a call");
  if (!Array.isArray(n) || n[0] == null || n[0] === 'function' || n[0] === 'class') return false;
  const [op, a, ...rest] = n, uses = a === 'super' && rest.length > 0 && LINK.includes(op);
  const parts = [...uses || (op === ':' && typeof a === 'string') ? [] : [a], ...op === '.' || op === '?.' ? [] : rest];
  return parts.map(usesSuper).includes(true) || uses;
};

// Statements by the order they run in: function declarations, of one name the last, then the rest. A function and a class are declared as by let
export const hoist = all => [
  all.filter((n, i) => fnName(n) && !all.some((m, j) => j > i && fnName(m) === fnName(n))).map(n => ['let', ['=', fnName(n), unnamed(n)]]),
  all.filter(n => !fnName(n)).map(n => n?.[0] === 'class' && n[1] ? ['let', ['=', n[1], n]] : n)
];

// === Compile

const statements = n => n == null ? () => undefined : compile(fnName(n) || n[0] === 'class' ? [';', n] : n);

// Statements in a scope of their own, where they declare something
export const block = (n, taken) => {
  const decl = lexical(n, taken), run = inside(decl, () => statements(n));
  return decl ? ctx => run(scope(ctx, decl)) : run;
};

// Parameters and body of a function, run in the scope made for a call, which may have names of its `own`. The value is what it
// returns, or its expression's
export const func = (ps, body, expr, own = [], exits = ['return']) => {
  const given = [...names(ps), ...own], decl = expr ? null : lexical(body, names(ps)), locals = expr ? [] : vars(body);
  // A default value can't read its own parameter, or a later one, nor see what the body declares
  const unread = Array.isArray(ps) && (ps[0] === ',' ? ps.slice(1) : [ps]).some(p => Array.isArray(p) && p[0] !== '...') ? names(ps) : [];
  const set = inside({ names: given }, () => params(ps), []);
  const run = inside({ names: [...decl?.names ?? [], ...locals, ...given], consts: decl?.consts }, () => expr ? compile(body) : statements(body), exits);
  const extra = locals.filter(k => !given.includes(k)), late = decl?.names ?? [];
  return (s, args) => {
    for (const k of unread) s[k] = UNSET;
    set(args, s);
    for (const k of extra) s[k] = undefined;
    for (const k of late) s[k] = UNSET;
    try { const res = run(s); return expr ? res : undefined; }
    catch (e) { if (e instanceof Jump && e.kind === 'return') return e.value; throw e; }
  };
};

// `super`: members are the parent's, read, written and called on the `this` of the method. Called itself, it constructs
export const superOf = (home, self, construct = () => { throw SyntaxError('super() outside of a constructor'); }) => new Proxy(construct, {
  get: (_, k) => { const v = Reflect.get(home, k, self()); return typeof v === 'function' ? v.bind(self()) : v; },
  set: (_, k, v) => Reflect.set(home, k, v, self())
});

// A function with a `this` of its own
export const method = (ps, body, expr, exits) => {
  const parent = (usesSuper(ps) | usesSuper(body)) && compile('super');
  const run = func(ps, body, expr, parent ? ['this', 'super'] : ['this'], exits);
  return (outer, args, self) => {
    const s = scope(outer);
    s.this = self;
    if (parent) s.super = superOf(parent(outer), () => s.this);
    return run(s, args);
  };
};

// `this` of a constructor that is to call super(), until it does
export const unset = (s, k) => { s[k] = UNSET; };

// A function or class expression knows its own name. A program that is one alone declares it, so at the top the context gets it
export const named = (name, make) => {
  if (!name) return make();
  const top = !here.up, run = inside({ names: [name], consts: [name] }, make);
  return ctx => {
    const s = scope(ctx), res = s[name] = run(s);
    if (top && ctx) ctx[name] = res;
    return res;
  };
};
