// ASI: layered onto parser via hooks.
// Parser core has no awareness of `;`, newlines, or block ends — everything
// dialect-specific (statement separator, line-break-sensitive call/access,
// `}` as implicit terminator) lives here.
import { parse, prec, cur, idx, seek, next, peek } from '../parse.js';

const SPACE = 32, LF = 10, SEMI = 59, BLOCK_END = 125, BRACKET = 91, PAREN = 40, PERIOD = 46, SLASH = 47, ZERO = 48, NINE = 57, BACKTICK = 96, BRACE = 123;
// prec.asi customizable before importing (default: prec[';']).
const lvl = prec.asi ?? prec[';'];
// One statement of a list: the next one is left to the loop that reads the list,
// so the depth of a parse is the nesting of its source, not its length.
const ONE = lvl - .25;
// An object is read at ACCESS or below; above it an arrow's body, a class's static block
// and a member's name after `static` and `async`. What follows a `:` is read at LABEL.
const SEQ = 10, LABEL = 18.5, ACCESS = 170;

// Cache pristine parse.space / parse.step and the group hooks on first load so re-imports REPLACE
// (not chain) — otherwise `prec.asi=0; await import('./asi.js?v=disabled')`
// would leave previous ASI layers active.
const baseSpace = parse._baseSpace ??= parse.space;
const baseStep = parse._baseStep ??= parse.step;
const baseEnter = parse._baseEnter ??= parse.enter ?? (() => {});
const baseExit = parse._baseExit ??= parse.exit ?? (() => {});
const isNode = a => Array.isArray(a) || typeof a === 'string';

// A node is a *statement* (vs an expression) when its operator sits at
// statement precedence — `;` and the statement keywords register at or just
// above prec[';']. A bare `{…}` is a block statement when its body is one, and
// a label is one with its statement. A declaration is one where a statement begins.
const STMT = (prec[';'] ?? 5) + 1;
const isStmt = n => Array.isArray(n) &&
  (prec[n[0]] <= STMT || (n[0] === '{}' && isStmt(n[1])) || (n[0] === ':' && isStmt(n[2])) || (n === first && isDecl(n)));
const isDecl = n => n[0] === 'async' ? isDecl(n[1]) : (n[0] === 'function' || n[0] === 'function*' || n[0] === 'class') && n[1];

// What the statement being read began with.
let first, block = false;
// The group being read, by the bracket that closes it, and those around it. One of members, as a class's
// or an object's, is told from a block, to other features too: parse.members. No statement begins in `(…)` and `[…]`.
const MEMBERS = 1;
let group;
const outer = [];
const within = g => parse.members = (group = g) === MEMBERS;
const inner = () => group === 41 || group === 93;

// A statement can't be indexed, called or be an operand. Over a line break nor can
// an arrow's `{…}`, or one a statement begins with.
const ends = n => isStmt(n) || (line === idx && (n[0] === '{}' ? n === first : isArrow(n)));
const isArrow = n => n[0] === 'async' ? isArrow(n[1]) : n[0] === '=>' && n[2][0] === '{}';
const isPostfix = n => (n[0] === '++' || n[0] === '--') && n[2] === null;

// A class's member with a body ends at its `}`: `m() {} [k]() {}` is two.
const isMember = n => n[0] === ':' || n[0] === 'get' || n[0] === 'set' || (n[0] === 'static' && Array.isArray(n[1]));

// LF immediately preceding the next non-space at i (used to detect `;\n`).
const hasLineBreak = (i, c) => {
  while ((c = cur.charCodeAt(i)) <= SPACE) {
    if (c === LF) return true;
    i++;
  }
  return false;
};

// True iff an LF immediately precedes idx (only whitespace between).
// Computed on demand — robust against nested expr() calls eating the LF.
const lineBreak = (i = idx, c) => {
  while (i-- > 0 && (c = cur.charCodeAt(i)) <= SPACE) if (c === LF) return true;
  return false;
};

// Where the last token after a line break begins, comments between them or not.
let line = -1;

// Override space: scan whitespace region for LFs (parse.js's space is
// LF-agnostic), and swallow `;\n` runs into ASI machinery (a `;` that ends a line
// leaves no empty slot). parse.semi records that a hard terminator was
// consumed, so the surrounding expression knows to terminate. A `;` in `(…)`
// ends no statement: it parts a for head, whose slots are three on any lines.
parse.space = (cc, from) => {
  for (;;) {
    from = idx;
    cc = baseSpace();
    while (from < idx) if (cur.charCodeAt(from++) === LF) { parse.newline = true; line = idx; break; }
    if (cc === SEMI && !inner() && hasLineBreak(idx + 1)) {
      seek(idx + 1);
      parse.newline = parse.semi = true;
      continue;
    }
    return cc;
  }
};

// Sub-expression boundary: clear sticky flags on entry so outer state
// doesn't bleed into `(...)`, `[...]`, `{...}`. Top-level parse() also calls
// this with no args.
parse.enter = (p, end) => {
  baseEnter(p, end);
  end ? outer.push(group) : outer.length = 0;
  within(end === BLOCK_END && !p && !block ? MEMBERS : end); // statements are read above 0
  line = -1, block = parse.newline = parse.semi = false;
};

// `}` closes a block — outer context sees an implicit newline. A hard semicolon
// consumed inside a group belongs to that group.
parse.exit = (p, end) => { baseExit(p, end); if (end === BLOCK_END) parse.newline = true; parse.semi = false; within(outer.pop()); };

// Whether `cc`, which may go on from `a`, begins a statement instead:
// `[` on a new line (not in `(…)` and `[…]`) or after a member; `{`, a method's body among members, on a new line
// elsewhere; `(` and `\`` over a line break after `a++`, or after a literal within an
// expression (`let a = 1\n(b)`); `++`/`--` on a new line, after a comment too. All do after
// a statement, where `+` and `-` are signs and `/` begins a regex: `{a;b}[x]` and
// `if(c){}\n(x)` split, while `a\n(b)` stays a call. A `.5` goes on from nothing: on a new
// line, after a member and after a statement it is the next one's number.
const begins = (a, p, cc) =>
  cc === PERIOD ? isDigit(cur.charCodeAt(idx + 1)) && (line === idx || isMember(a) || ends(a)) :
  cc === BRACE ? line === idx && !parse.members && a[0] === '()' :
  (cc === BRACKET ? (lineBreak() && !inner()) || isMember(a) :
  cc === PAREN || cc === BACKTICK ? (line === idx && isPostfix(a)) || (a[0] == null && p >= lvl && lineBreak()) :
  cc !== SLASH && line === idx && cur.charCodeAt(idx + 1) === cc) || ends(a);
const opens = [];
for (const c of '{[(`/+-.') opens[c.charCodeAt(0)] = true;
const isDigit = c => c >= ZERO && c <= NINE;

// Wrap iteration step: bail at high prec when `;\n` consumed; fire ASI before
// a token that begins a new statement; fire ASI when no operator continues
// across a newline.
parse.step = (a, p, cc, expr) => {
  if (parse.semi && p >= lvl) return false;
  if (a && !isNode(a)) return null;
  if (!isNode(a)) {
    parse.semi = false; // a statement begins: the `;` before it is spent
    const from = idx, starts = !inner() && (p < lvl || p === STMT - .5 || (p === LABEL && !parse.members));
    // a member may have a keyword's name: `delete(k) {}`
    if (parse.members && (p <= SEQ || p > ACCESS) && cc > NINE && parse.id(cc)) {
      if (a = next(parse.id), peek() === PAREN) return a;
      seek(from);
    }
    block = cc === BRACE && (starts || p > ACCESS);
    a = baseStep(null, p, cc, expr);
    if (starts) first = a;
    return a;
  }
  // an operand ends with the statement it is in: the `;` is there for both
  if (parse.semi || (opens[cc] && begins(a, p, cc))) return asi(a, p, expr) ?? (parse.semi = true, null);
  if (cc === BACKTICK) parse.newline = false; // a tag goes on over a line break
  const nl = parse.newline;
  return baseStep(a, p, cc, expr) ?? (nl ? asi(a, p, expr) ?? null : null);
};

const asi = parse.asi = (a, p, expr, b, items) => {
  if (p >= ONE) return;
  parse.semi = false;
  // Bail if the inner expr didn't actually consume anything. Without this, a
  // lookup handler that returns a non-array sentinel (e.g. switch.js's
  // `reserve` flagging `case`/`default` inside a switch body) lets expr return
  // a truthy token without advancing idx, and the outer ASI loop appends to its
  // semicolon-list forever. Nothing before a `;` is an empty statement.
  const beforeIdx = idx;
  b = expr(ONE);
  if (b ? idx === beforeIdx : cur.charCodeAt(idx) !== SEMI) return;
  items = b?.[0] === ';' ? b.slice(1) : [b || null];
  return a?.[0] === ';' ? (a.push(...items), a) : [';', a, ...items];
};
