// Class declarations and expressions - eval half
import { operator, compile } from '../parse.js';
import { args, propKey, toKey, unsafeName } from './access.js';
import { define } from './collection.js';
import { inside, named, scope } from './scope.js';
import { method } from './block.js';
import './var.js';

operator('instanceof', (a, b) => (a = compile(a), b = compile(b), ctx => a(ctx) instanceof b(ctx)));

// What `super.x` reads from, in a scope of members: no program can spell the name
const HOME = 'super.';
const member = key => {
  const home = compile(HOME), self = compile('this');
  return ctx => { const k = toKey(key(ctx)); return unsafeName(k) ? undefined : Reflect.get(Object(home(ctx)), k, self(ctx)); };
};
operator('.', (a, b) => a === 'super' ? member(() => b) : undefined);
operator('[]', (a, b) => a === 'super' ? member(compile(b)) : undefined);
operator('()', (a, b) => {
  if (a?.[1] !== 'super' || a[0] === '()') return;
  const self = compile('this');
  a = compile(a); b = args(b);
  return ctx => a(ctx).apply(self(ctx), b(ctx));
});

operator('class', (name, base, body) => named(name, () => {
  base = base && compile(base);
  let make;
  const list = (!body ? [] : body[0] === ';' ? body.slice(1) : [body]).filter(Boolean);
  const members = inside([HOME], () => list.map(m => {
    if (m[0] === '=' && m[1][0] === 'static') m = ['static', ['=', m[1][1], m[2]]];
    const fixed = m[0] === 'static';
    if (fixed) m = m[1];
    const [op, key, value] = m;
    // `super()` is a name of the constructor
    if (op === ':' && key === 'constructor') return make = inside(['this', 'super'], () => method(value[2], value[3], [])), {};
    if ([':', 'get', 'set'].includes(op)) return { fixed, entries: compile(m) };
    if (op === '{}') return { fixed, run: method(null, key) };
    return { fixed, key: propKey(op === '=' ? key : m), run: method(null, op === '=' ? ['return', value] : null) };
  }));

  return ctx => {
    const Parent = base?.(ctx), fields = [], inits = [];
    const cls = function (...args) {
      if (!new.target) throw TypeError('Class constructor must be called with new');
      const s = scope(inner), init = self => { s.this = self; for (const set of fields) set(self); };
      s.super = (...args) => init(Reflect.construct(Parent, args, new.target));
      if (!base) init(this); else if (!make) s.super(...args);
      const res = make?.(s, args);
      return Object(res) === res ? res : s.this;
    };
    if (base) Object.setPrototypeOf(cls, Parent), Object.setPrototypeOf(cls.prototype, Parent.prototype);
    if (name) ctx[name] = cls;
    const [inner, outer] = [Parent?.prototype, Parent].map(home => ({ ...scope(ctx), [HOME]: home }));
    for (const { fixed, entries, key, run } of members) {
      const s = fixed ? outer : inner, k = key?.(s);
      if (entries) define(fixed ? cls : cls.prototype, entries(s), false);
      // Private members are kept under their `#name`, out of enumeration
      else if (run) (fixed ? inits : fields).push(self => { const v = run(s, [], self); if (key) define(self, [[k, v]], k[0] !== '#'); });
    }
    for (const set of inits) set(cls);
    return cls;
  };
}));
