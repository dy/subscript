// Pratt parser core + operator registry + compile.
//
// Language-agnostic by design: the core (token / lookup / prec / the expr loop)
// assumes no particular language. The registrars below — binary, unary, nary,
// literal, group, access, member, keyword — are a shared toolkit of common
// operator *shapes*; each is parameterized by operator string + precedence, so a
// dialect composes its grammar from them. Keep language-specific rules in
// feature/*, not here.

// Character codes
const SPACE = 32;

// what ends every expression being read, besides its bracket: until()
let stop = null;

// a bracket's two ends, for expr() and within()
const open = (p, end) => (parse.enter?.(p, end), stop = null);
const close = (p, end, outer, cc = parse.space()) => (
  stop = outer,
  cc === end ? (idx++, parse.exit?.(p, end)) : err('Unclosed ' + String.fromCharCode(end - (end > 42 ? 2 : 1)))
);

// current string, index
export let idx, cur,

  // parse input string to AST
  parse = s => (idx = 0, cur = s, stop = null, parse.enter?.(), s = expr(), cur[idx] ? err() : s || ''),

  // display error with context
  err = (msg = 'Unexpected token', at = idx,
    lines = cur.slice(0, at).split('\n'),
    last = lines.pop(),
    before = cur.slice(Math.max(0, at - 40), at),
    ptr = '\u032D',
    chr = (cur[at] || ' ') + ptr,
    after = cur.slice(at + 1, at + 20)
  ) => {
    throw SyntaxError(`${msg} at ${lines.length + 1}:${last.length + 1}\n${before}${chr}${after}`)
  },

  // attach location to node (returns node for chaining)
  loc = (node, at = idx) => (Array.isArray(node) && (node.loc = at), node),

  // advance until condition meets
  next = (is, from = idx, l) => {
    while (l = is(cur.charCodeAt(idx))) idx += l;
    return cur.slice(from, idx);
  },

  // advance n characters
  skip = (n=1) => cur[idx+=n],

  // set position (for backtracking)
  seek = n => idx = n,

  // a + b - c. Pratt loop. Each iteration tries operator handlers via lookup,
  // then identifier (when no token yet). Dialect layers (e.g. ASI) override
  // operand() and step() to inject pre-empt or post-step decisions; default just inlines the
  // op-then-id rule. Given a token, reads on from it as the left operand.
  expr = (p = 0, end, token) => {
    let cc, newNode, outer = stop, is = end ? open(p, end) : outer;

    while ((cc = parse.space()) && cc !== end && !(is && is(cc)) && (newNode = token ? parse.step(token, p, cc) : parse.operand(p, cc))) token = newNode;

    if (end) close(p, end, outer, cc);

    return token;
  },

  // read() what a bracket encloses, past the opening one, and the closing one, `end`. No delimiter around ends it: until()
  within = (end, read, p = 0, outer = stop) => (open(p, end), read = read(), close(p, end, outer), read),

  // read() with a delimiter that elsewhere is an operator or a name, as `in` of ML's `let x = a in b` and Python's
  // `for x in xs`: where is() takes what stands next, every expression in it ends, down to a bracket.
  // null lifts the one around.
  until = (is, read, outer = stop) => (stop = is, read = read(), stop = outer, read),

  // is char a line break?
  br = c => c === 10 || c === 13 || c === 0x2028 || c === 0x2029,

  // go to the next token: is it on a new line, or past one in a comment?
  eol = (from = idx) => {
    for (parse.space(); from < idx;) if (br(cur.charCodeAt(from++))) return true;
    return false;
  },

  // peek at next non-space char without modifying idx
  peek = (from = idx) => { while (cur.charCodeAt(from) <= SPACE) from++; return cur.charCodeAt(from); },

  // is char an id?
  id = parse.id = c =>
    (c >= 97 && c <= 122) ||
    (c >= 65 && c <= 90) ||
    (c >= 48 && c <= 57) ||
    c == 36 || c == 95 ||
    (c >= 192 && c != 215 && c != 247),

  // check if word matches at current position
  word = (w, l = w.length) => cur.substr(idx, l) === w && !parse.id(cur.charCodeAt(idx + l)),

  // parse (...) group
  parens = () => (skip(), expr(0, 41)),

  // operator lookup table
  lookup = [],

  // precedence registry - features register via token(), others can read. An operator's level is the one it
  // had first: `/` is division's, whatever else begins with it
  prec = {},

  // create operator checker/mapper - for symbols and special cases.
  // `pre` ones only begin an operand: after one they are not tried
  token = (op, p = SPACE, map, pre = false, c = op.charCodeAt(0)) => (p = !lookup[c] && prec[op] || p, prec[op] ??= p, register({
    op, l: op.length, p, map,
    word: op.toUpperCase() !== op, pre
  })),

  binary = (op, p, right = false) => token(op, p, (a, b) => a && (b = expr(p - (right ? .5 : 0))) && [op, a, b]),

  unary = (op, p, post) => token(op, p, a => post ? (a && [op, a]) : (a = expr(p - .5)) && [op, a], !post),

  literal = (op, val) => token(op, 200, a => !a && [, val]),

  // nary list (`,` `;`). With no rhs after a separator, the empty slot is a
  // hole only when another separator follows (`[1,,2]`); a separator with
  // nothing else after it after a real lhs is trailing, and its slot is
  // dropped (`[1,2,]` is `[1,2]`). With no lhs either (leading elision like
  // `[,]`), the `[op, null]` shape is kept so the caller sees a single-hole
  // list rather than a parse failure. `trail` keeps the trailing slot
  // unconditionally, for separators whose positions are significant
  // (`;` → `for(;;)` is [;,null,null,null]).
  nary = (op, p, right, trail) =>
    token(op, p,
      (a, b, lhs = a) => (
        b = expr(p - (right ? .5 : 0)),
        (a?.[0] !== op) && (a = [op, a || null]),
        b?.[0] === op ? a.push(...b.slice(1)) :
        b ? a.push(b) :
        (trail || peek() === op.charCodeAt(0)) ? a.push(null) :
        lhs && a.length === 2 && (a = a[1]),
        a
      ))
  ,

  group = (op, p) => token(op[0], p, a => (!a && [op, expr(0, op.charCodeAt(1)) || null])),

  access = (op, p) => token(op[0], p, a => (a && [op, a, expr(0, op.charCodeAt(1)) || null])),

  // propName(p) - parse the right side of a name-access operator. A bare name
  // beats keyword/operator matching, so reserved words read as plain identifiers
  // (a.class). Non-name starts (digit, #, ...) fall back to expr(p), keeping the
  // door open for any dialect-defined token there. Uses the live parse.id.
  propName = (p, c) => (parse.space(), c = cur.charCodeAt(idx), parse.id(c) && (c < 48 || c > 57) ? next(parse.id) : expr(p)),

  // member(op, p) - binary operator whose right side is a name, not an expression
  // (a.b, a::b, a->b). Same [op, a, b] shape as binary().
  member = (op, p) => token(op, p, (a, b) => a && (b = propName(p)) && [op, a, b]),

  // keyword(op, p, fn) - prefix word token.
  // Records p in the prec registry (like token does) so dialects can
  // introspect keyword precedence.
  keyword = (op, p, map) => (prec[op] ??= p, register({
    op, l: op.length, p, map, word: true, pre: true
  }));

// One dispatcher per first char. Its op descriptors are filed by second char, so
// a position tries only what can be spelled there: the ops whose second char is
// the next one, longest first (newest first within one length), then the
// one-char ops. After them comes whatever handler the char had before
// token()/keyword() (number, string, custom lookup[c] assignments). curOp carries
// a committed text-match down the list: once an op's text matches, only same-name
// descriptors (overrides) may retry, until a failed map resets the commitment.
// It is carried only after an operand: where one is due, the `/=` of `x & /=/` begins a regex.
const dispatch = (ops, tail, by = [], one = ops.filter(d => d.l < 2),
  fn = (a, curPrec, curOp, from = idx, r, d, i, list = by[cur.charCodeAt(idx + 1)] || one) => {
    for (i = 0; i < list.length;) {
      d = list[i++];
      if (d.pre && a) continue;
      if (curOp ? d.op !== curOp :
        !((d.l < 3 || cur.substr(idx, d.l) === d.op) &&
          (!d.word || !parse.id(cur.charCodeAt(idx + d.l))) &&
          (!a || (curOp = d.op)))) continue;
      if (curPrec >= d.p) continue;
      idx += d.l;
      if (r = d.map(a)) return loc(r, from);
      idx = from, curOp = 0;
      d.word || a || tail || list[i] || err();
    }
    return tail?.(a, curPrec, curOp);
  }) => {
  for (const d of ops) if (d.l > 1) (by[d.op.charCodeAt(1)] ||= []).push(d);
  by.forEach(list => list.push(...one));
  // at() - the ops that can be spelled at idx, for a layer to look at
  return fn.at = () => by[cur.charCodeAt(idx + 1)] || one, fn.ops = ops, fn.tail = tail, fn;
};

// add op descriptor for its first char; pre-token handler stays as tail.
// Longest first: the longest operator spelled at a position is the token there
// (`<<` in `a < b << c`, not `<` cut short by its precedence), whatever order
// features load in. The sort is stable, so within one length the newest stays
// ahead: an override precedes what it overrides.
// Copy-on-write: each registration makes a fresh dispatcher, so a saved
// lookup[c] restored later (tests, embedders) still excludes it.
const register = (d, c = d.op.charCodeAt(0), fn = lookup[c]) =>
  lookup[c] = fn?.ops ? dispatch([d, ...fn.ops].sort((a, b) => b.l - a.l), fn.tail) : dispatch([d], fn);

// Skip space chars, return first non-space character.
// Wrappers (comment, asi) compose by reading the previous parse.space first.
parse.space = (cc) => {
  while ((cc = cur.charCodeAt(idx)) <= SPACE) idx++;
  return cc;
};

// What begins an expression at `p`, where `cc` stands: a prefix or a literal, else an identifier.
parse.operand = (p, cc, fn) => ((fn = lookup[cc]) && fn(null, p)) || next(parse.id);

// One turn of the loop past it: an operator goes on from `a`, or falsy ends the expression.
// Two hooks, not one: a layer over operands costs operators nothing.
parse.step = (a, p, cc, fn) => (fn = lookup[cc]) && fn(a, p);

// === Compile: AST → Evaluator ===


// Operator registry
export const operators = {};

// Register an operator (chainable for overrides)
export const operator = (op, fn, prev = operators[op]) =>
  (operators[op] = (...args) => fn(...args) || prev?.(...args));

// Compile AST to evaluator function
// Note: [, value] serializes to [null, value] in JSON, both forms accepted
export const compile = node => (
  !Array.isArray(node) ? compile.id(node) :
  node[0] == null ? (v => () => v)(node[1]) :  // == catches both undefined and null
  operators[node[0]]?.(...node.slice(1)) ?? err(`Unknown operator: ${node[0]}`, node?.loc)
);

// Identifier compiler hook. Eval layers can replace context lookup policy.
compile.id = node => node === undefined ? () => undefined : ctx => ctx?.[node];
// What holds an identifier, to write it: the context, or a scope of eval/scope.js
compile.at = () => ctx => ctx;

export default parse;
