// Class declarations and expressions - eval half
import { operator, compile } from '../parse.js';
import { propKey } from './access.js';
import { define } from './collection.js';
import { func, inside, list, method, named, scope, superOf, unset, usesSuper, value } from './scope.js';
import './var.js';

operator('instanceof', (a, b) => (a = compile(a), b = compile(b), ctx => a(ctx) instanceof b(ctx)));

// A member: { fixed (static), entries } for a method or an accessor, { fixed, key, run } for a field, { fixed, run } for a static block
const member = m => {
  const field = m[0] === '=', fixed = (field ? m[1] : m)[0] === 'static';
  if (fixed) m = field ? ['=', m[1][1], m[2]] : m[1];
  if (fixed && m?.[0] === '{}') return { fixed, run: method(null, m[1], false, []) };
  if ([':', 'get', 'set'].includes(m[0])) return { fixed, entries: compile(m) };
  return { fixed, key: propKey(field ? m[1] : m), run: field ? method(null, m[2], true) : () => undefined };
};
const isMaker = m => m[0] === ':' && m[1] === 'constructor';
// Private members are kept under their `#name`, out of enumeration
const isPrivate = k => k[0] === '#';

operator('class', (name, base, body) => named(name, () => {
  const all = list(body).filter(Boolean), maker = all.find(isMaker);
  const [, , ps, code] = maker?.[2] ?? [], sup = usesSuper(ps) | usesSuper(code);
  base = base && compile(base);
  // Members stand in a scope that knows the parent: `super` of an instance, or of the class
  const [make, members] = inside({ names: ['super'] }, () => [
    maker && func(ps, code, false, sup ? ['this', 'super'] : ['this']), all.filter(m => !isMaker(m)).map(member)
  ]);

  return ctx => {
    const Parent = base?.(ctx), home = base ? Parent.prototype : Object.prototype;
    const [inner, outer] = [home, base ? Parent : Function.prototype].map(parent => { const s = scope(ctx); s.super = parent; return s; });
    const cls = function (...args) {
      if (!new.target) throw TypeError(`Class constructor ${name ?? ''} cannot be invoked without 'new'`);
      const s = scope(inner);
      // Fields are set as soon as there is an instance
      let made = false;
      const init = self => {
        if (made) throw ReferenceError('Super constructor may only be called once');
        made = true, s.this = self;
        for (const set of fields) set(self);
        return self;
      };
      const construct = base ? (...args) => init(Reflect.construct(Parent, args, new.target)) : undefined;
      if (base && !make) return construct(...args);
      if (sup) s.super = superOf(home, () => value(s, 'this'), construct);
      if (base) unset(s, 'this'); else init(this);
      const res = make?.(s, args);
      return res !== null && (typeof res === 'object' || typeof res === 'function') ? res : value(s, 'this');
    };
    if (base) Object.setPrototypeOf(cls, Parent), Object.setPrototypeOf(cls.prototype, home);
    Object.defineProperty(cls, 'name', { value: name ?? '', configurable: true });

    // Methods and names of fields first, then what is static, in order
    const sets = members.map(({ fixed, entries, key, run }) => {
      const at = fixed ? outer : inner;
      if (entries) return define(fixed ? cls : cls.prototype, entries(at), false), null;
      const k = key?.(at);
      return self => { const v = run(at, [], self); if (key) define(self, [[k, v]], !isPrivate(String(k))); };
    });
    const fields = sets.filter((set, i) => set && !members[i].fixed);
    if (name) ctx[name] = cls;
    sets.forEach((set, i) => set && members[i].fixed && set(cls));
    return cls;
  };
}));
