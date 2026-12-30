// The same source gives the same value, error and effects in Jessie and in JavaScript. The reference is the engine that runs the test
import test, { is } from 'tst'
import jessie from '../jessie.js'

// One program a line, a function body
export const programs = {
  return: `
    for (let x of xs) return x; return 9
    for (let x of xs) { if (x == 2) return x } return 9
    for (let i = 0; i < 3; i++) if (i == 1) return i; return 9
    let i = 0; while (true) { i++; if (i > 2) return i } return 9
    let i = 0; do { i++; if (i > 2) return i } while (true); return 9
    for (let k in o) return k; return 9
    for (let x of xs) for (let y of xs) if (y == 2) return [x, y]; return 9
    for (let x of xs) return; return 9
    switch (1) { case 1: for (let x of xs) return x } return 9
    for (let x of xs) switch (x) { case 2: return "two" } return 9
    for (let x of xs) try { return x } finally { log("f") } return 9
    for (let x of xs) try { if (x == 1) continue; if (x == 2) break; log(x) } finally { log("f" + x) } return 9
    const g = () => { for (let x of xs) return x * 10; return 0 }; for (let x of xs) if (g() == 10) return "ok"; return 9
    const f = () => { return 2 }; try { return 1 } finally { f() }
    try { return 1 } finally { return 2 }
    try { throw 1 } catch (e) { return e } finally { log("f") }
    if (1) return 5; return 6
    { return 5 } return 6
    { { return 5 } } return 6
    xs.forEach(x => { for (let y of xs) return y; log("bad") }); return 1`,
  loops: `
    let r = []; for (let i = 0; i < 3; i++) r.push(() => i); return r.map(f => f())
    let r = []; for (const x of xs) r.push(() => x); return r.map(f => f())
    let r = []; for (const k in o) r.push(() => k); return r.map(f => f())
    let i = 9; for (let i = 0; i < 3; i++); return i
    let x = 9; for (let x of xs); return x
    let x = 9; for (x of xs); return x
    let k = 9; for (k in o); return k
    let s = 0; for (let i = 0; i < 5; i++) { if (i == 1) continue; if (i == 4) break; s += i } return s
    let s = 0; for (const [i, x] of xs.entries()) s += i * x; return s
    let i = 0; do i++; while (i < 3); return i
    let i = 0; do { i++; continue } while (i < 3); return i
    for (var i = 0; i < 3; i++); return i
    let q = {}; for (q.x of xs); return q.x
    let x; for ([x] of [[1]]); return x
    let s = 0; for (;;) { if (++s > 3) break } return s
    for (let x of n) log(x)
    let r = 0; for (let x of xs) { if (x == 2) continue; r += x } return r
    try { for (let x of xs) throw x } catch (e) { return e }
    let a = 0; for (const { p = 7 } of [{}, { p: 1 }]) a += p; return a
    let s = 0; for (let i = 0, j = 10; i < j; i++, j--) s++; return s`,
  try: `
    try { throw 1 } catch (e) {} return 2
    try { throw 1 } catch {} return 2
    try { throw 1 } catch { log("c") } return 2
    try { throw 1 } catch { return 5 } return 2
    try { throw { message: "m" } } catch ({ message }) { return message }
    try { throw [1, 2] } catch ([a, b = 3]) { return [a, b] }
    try { throw {} } catch ({ a = 4 }) { return a }
    try { throw 1 } finally { log("f") }
    try { log("t") } finally { log("f") } return 1
    try { throw 1 } catch (e) { throw e + 1 } finally { log("f") }
    let e = 9; try { throw 1 } catch (e) { e = 2 } return e
    let x = 9; try { throw 1 } catch (e) { x = e } return x
    let x = 9; try { throw 1 } catch (e) { let x = e } return x
    let f; try { throw 1 } catch (e) { f = () => e } return f()
    let message = "o"; try { throw { message: "m" } } catch ({ message }) { log(message) } return message
    try { throw n } catch ({ a }) { return a }
    try { n.a } catch (e) { return e instanceof TypeError }
    try { try { throw 1 } finally { log("in") } } catch (e) { return e }
    try { throw undefined } catch (e) { return e === undefined }
    try { throw 1 } catch (e) { return typeof e } 
    try { throw 1 } catch (e) {} return typeof e
    for (;;) { try { break } finally { log("f") } } return 1
    try {} catch (e) { log(1) } return 3
    try { throw 1 } catch (e) {} finally { log("f") } return 3`,
  delete: `
    let q = { a: 1 }; delete q.a; return q
    let q = { a: 1 }; return [delete q.a, q]
    let q = { a: 1 }; return [delete q?.a, q]
    let q = { a: 1 }; return [delete q["a"], q]
    let q = { a: 1 }; return [delete q?.["a"], q]
    return delete n?.a
    return delete n?.[k("a")]
    return delete n?.b.c
    return delete n?.b[k("c")]
    return delete n?.b?.c
    let q = { b: { c: 1 } }; return [delete q?.b.c, q]
    let q = { b: { c: 1 } }; return [delete q.b?.c, q]
    let q = { b: { c: 1 } }; return [delete q?.b["c"], q]
    return delete n.a
    return delete o.zz?.b
    return delete o.zz.b
    let q = { a: 1 }; return [delete (q.a), q]
    let q = { a: 1 }; return [delete (q?.a), q]
    return delete k(1)
    return delete n?.f()
    return delete 1
    let q = { f() { return this } , a: 1 }; return [delete q?.f().a, q.a]
    let q = [1, 2]; return [delete q[k(0)], q.length, 0 in q]
    return delete n[k("a")]`,
  scope: `
    let x = 1; { let x = 2 } return x
    let x = 1; { x = 2 } return x
    let x = 1; if (1) { let x = 2 } return x
    let x = 1; if (1) { x = 2 } return x
    let x = 1; const f = () => { let x = 2; return x }; f(); return x
    let x = 1; const f = () => { x = 2 }; f(); return x
    const f = n => { let a = n; if (n) f(n - 1); return a }; return f(3)
    function f(n) { let a = n; if (n) f(n - 1); return a } return f(3)
    function f(n) { const { a } = { a: n }; if (n) f(n - 1); return a } return f(3)
    const mk = () => { let c = 0; return () => ++c }; const a = mk(), b = mk(); a(); a(); return [a(), b()]
    function mk() { let c = 0; return () => ++c } const a = mk(), b = mk(); a(); a(); return [a(), b()]
    function g() { function h() { return 1 } return h() } g(); return typeof h
    let f = function h() { return typeof h }; return [f(), typeof h]
    const f = () => { var v = 1; { var v = 2 } return v }; return f()
    { var v = 3 } return v
    { let v = 3 } return typeof v
    let x = 1; { x++ } return x
    let x = 1; { x += 2 } return x
    let x = 1; const f = () => { x++ }; f(); return x
    let i = 5; const f = () => { for (let i = 0; i < 2; i++); }; f(); return i
    let y = 1; const f = (y) => { y = 5 }; f(0); return y
    let y = 1; const f = (a) => { { y = a } }; f(7); return y
    return h(); function h() { return 3 }
    class A { constructor() { this.x = 1 } get2() { return this.x + 1 } } return new A().get2()
    const f = (toString) => toString; return f(4)
    const f = () => { let s = 0; const g = x => { s += x }; g(1); g(2); return s }; return f()`,
  switch: `
    switch (2) { case 1: return 1; case 2: return 2 } return 3
    let r = []; switch (1) { case 1: r.push(1); case 2: r.push(2); break; case 3: r.push(3) } return r
    let r = []; switch (9) { case 1: r.push(1); default: r.push("d"); case 2: r.push(2) } return r
    let r = []; switch (2) { default: r.push("d"); case 2: r.push(2) } return r
    let r = 0; for (let x of xs) { switch (x) { case 2: continue; default: r += x } } return r
    switch (k(1)) { case k(0): case k(1): log("one"); break; case k(2): log("two") } return 1
    let x = 1; switch (1) { case 1: let x = 2 } return x`,
  class: `
    class A { m() { return 1 } } return new A().m()
    class A { m() { return 1 } n() { return 2 } } return new A().m()
    class A { constructor(x) { this.x = x } } return new A(5).x
    class A { constructor(x) { this.x = x } get2() { return this.x * 2 } } return new A(5).get2()
    class A { x = 1; y = this.x + 1 } return new A().y
    class A { x } return "x" in new A()
    class A { static z = 3 } return A.z
    class A { static f() { return this.z } static z = 4 } return A.f()
    class A { get v() { return 7 } } return new A().v
    class A { set v(x) { this.w = x } } const a = new A(); a.v = 3; return a.w
    class A { static get v() { return 7 } } return A.v
    class A { #p = 1; q() { return this.#p } } return new A().q()
    class A { ["m" + 1]() { return 8 } } return new A().m1()
    class A { m() { return "A" } } class B extends A { } return new B().m()
    class A { constructor(x) { this.x = x } } class B extends A { } return new B(3).x
    class A { constructor(x) { this.x = x } } class B extends A { constructor() { super(4); this.y = 1 } } const b = new B(); return [b.x, b.y]
    class A { m() { return 1 } } class B extends A { m() { return super.m() + 1 } } return new B().m()
    class A {} return new A() instanceof A
    class A {} return A()
    class A { constructor() { return { z: 1 } } } return new A().z
    class A {} return A.name
    const A = class B { m() { return typeof B } }; return [new A().m(), typeof B]
    class A { m() {} } return Object.keys(new A())
    class A { async m() { return 1 } } return typeof new A().m().then`,
  object: `
    return ({ a: 1, f() { return this.a } }).f()
    return ({ get x() { return 5 } }).x
    const o = { a: 2, get x() { return this.a } }; return o.x
    const o = { set x(v) { this.y = v } }; o.x = 4; return o.y
    const o = { a: 1, f() { return () => this.a } }; return o.f()()
    const f = function() { return this }; return f()
    const g = () => function () { return typeof this }; return g()()
    const f = xs.at; return f(0)
    return (true && xs.at)(0)
    const o = { f() { return this === o } }; return [o.f(), (o.f)(), o["f"](), o?.f()]
    const o = { f() { return typeof this } }; return (0, o.f)()
    let f = function () { return this }; { return (f)() }
    return ({ a: 1, f: function() { return this.a } }).f()`,
  label: `
    let r = []; outer: for (let i of [1, 2]) for (let j of [1, 2]) { if (j == 2) continue outer; r.push([i, j]) } return r
    let r = []; outer: for (let i of [1, 2]) for (let j of [1, 2]) { if (j == 2) break outer; r.push([i, j]) } return r`,
  assign: `
    let a = 1, b = 2; [a, b] = [b, a]; return [a, b]
    let a; ({ a } = { a: 3 }); return a
    let o = {}; ({ a: o.x, b: o["y"] = 5 } = { a: 3 }); return o
    let a; return [a] = [1, 2]
    let a = 1; let b = a++ + a; return b
    let b = 3; b += b--; return b
    let b = 3; b *= (b = 2, 5); return b
    let q = { a: 1 }; q.a += (q.a = 5, 1); return q.a
    let b = 0; b ||= (b = 4, 5); return b
    let q = { a: 1 }; q[k("a")] += k(2); return q`,
  const: `
    const c = 1; c = 2; return c
    const c = 1; c++; return c
    { log1; let log1 = 1 } return 1
    let x = 1; { const y = x; let x = 2 } return 1
    const f = () => { return z; let z = 1 }; return f()
    for (let x of x) ; return 1
    let b = 1; return ((b = b) => b)()
    return ((a = b, b = 1) => a)()
    return ((a, b = a) => [a, b])(1)
    let b = 1; return ((a = b) => { let b = 2; return [a, b] })()`,
  function: `
    const { c } = { c: 1 }; c = 2; return c
    function f() { 5 } return f()
    async function f() { return 1 } return typeof f().then
    const f = (a, ...r) => r.length; return f(1, 2, 3)`,
  refused: `
    for (const x of xs) xs.forEach(() => { break })
    for (const x of xs) { const f = () => { continue }; f() }
    a: for (const x of xs) (() => { break a })()
    for (const x of xs) break a
    switch (1) { case 1: continue }
    break
    class A { static { return 1 } }
    let a; let a
    let a; const a = 1
    let a; var a
    let a; { var a }
    let a; function a() {}
    const f = a => { let a = 1; return a }
    try { throw 1 } catch (e) { let e = 2 }
    switch (1) { case 1: let a; default: let a }
    const a; return a
    yield 1
    switch (1) { case 1: k(1)); }
    switch (1) { case 1: k(1) ] }
    switch (1) { case 1 k(1) }
    switch (1) { default k(1) }`,
  allowed: `
    let a = 1; { let a = 2 } return a
    const f = a => { var a; return a }; return f(1)
    const f = a => { function a() { return 2 } return a() }; return f(1)
    function a() { return 1 } function a() { return 2 } return a()
    function a() {} var a = 1; return a
    return a(); function a() { return 1 } var a
    class A { m() { return 1 } } function f() { return new A().m() } return f()
    for (let i = 0; i < 1; i++) { let i = 5; return i }
    try { throw 1 } catch (e) { { let e = 2; return e } }
    a: for (const x of xs) for (const y of xs) { if (y == 2) continue a; if (x == 2) break a; log(y) }
    switch (1) { case 1: for (;;) { break } log(1); break; default: log(2) }
    class A { ; m() { return 1 }; } return new A().m()
    class A { constructor() { this.y = (() => typeof super.toString)() } } return new A().y
    class A { x = 1; get v() { return this.x } } class B extends A { x = super.v } return new B().x
    class A {} class B extends A { constructor() {} } return new B()
    class A {} class B extends A { constructor() { super(); super() } } return new B()
    return (() => { let b = 1; const f = (a = () => b) => { var b = 2; return a() }; return f() })()
    switch (k(1)) {}
    switch (1) { default: }`
}

// What a program does: the value it returns or the error it throws, and what it logs
const outcome = run => {
  const out = [], log = x => (out.push(x), x)
  const e = { log, k: log, o: { a: 1, b: { c: 2 } }, n: null, xs: [1, 2, 3], TypeError, Object }
  let res
  try { res = run(e), res = typeof res === 'function' ? 'function' : JSON.stringify(res) }
  catch (err) { res = 'throws ' + (err instanceof Error ? err.constructor.name : JSON.stringify(err)) }
  return res + ' ' + JSON.stringify(out)
}

// Programs of a group that a dialect answers differently, [source, JavaScript, dialect]
export const differ = (run, group) => programs[group].trim().split('\n').map(p => p.trim()).flatMap(p => {
  const src = `(() => { ${p} })()`
  const js = outcome(e => new Function(...Object.keys(e), `"use strict"; return ${src}`)(...Object.values(e)))
  const got = outcome(e => run(src)(e))
  return js === got ? [] : [[p, js, got]]
})

for (const group in programs) test(`js: ${group}`, () => is(differ(jessie, group), []))
