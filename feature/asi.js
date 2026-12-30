// ASI: layered onto parser via hooks.
// Parser core has no awareness of `;`, newlines, or block ends — everything
// dialect-specific (statement separator, line-break-sensitive call/access,
// `}` as implicit terminator) lives here.
import { parse, prec, cur, idx, seek } from '../parse.js';

const SPACE = 32, LF = 10, SEMI = 59, BLOCK_END = 125, BRACKET = 91, PAREN = 40, PLUS = 43, MINUS = 45, SLASH = 47;
// prec.asi customizable before importing (default: prec[';']).
const lvl = prec.asi ?? prec[';'];
// One statement of a list: the next one is left to the loop that reads the list,
// so the depth of a parse is the nesting of its source, not its length.
const ONE = lvl - .25;

// Cache pristine parse.space / parse.step on first load so re-imports REPLACE
// (not chain) — otherwise `prec.asi=0; await import('./asi.js?v=disabled')`
// would leave previous ASI layers active.
const baseSpace = parse._baseSpace ??= parse.space;
const baseStep = parse._baseStep ??= parse.step;
const isNode = a => Array.isArray(a) || typeof a === 'string';

// A node is a *statement* (vs an expression) when its operator sits at
// statement precedence — `;` and the statement keywords register at or just
// above prec[';']. A bare `{…}` is a block statement when its body is one, and
// a label is one with its statement.
// Used to decide ASI before `[`/`(`/`+`/`-`/`/`: a statement can't be indexed, called
// or be an operand, so `{a;b}[x]` and `if(c){}\n(x)` split, while `a\n(b)` stays a call.
const STMT = (prec[';'] ?? 5) + 1;
const isStmt = n => Array.isArray(n) &&
  (prec[n[0]] <= STMT || (n[0] === '{}' && isStmt(n[1])) || (n[0] === ':' && isStmt(n[2])));

// A class's member with a body ends at its `}`: `m() {} [k]() {}` is two.
const isMember = n => n[0] === ':' || n[0] === 'get' || n[0] === 'set' || n[0] === 'static';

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
// consumed, so the surrounding expression knows to terminate.
parse.space = (cc, from) => {
  for (;;) {
    from = idx;
    cc = baseSpace();
    while (from < idx) if (cur.charCodeAt(from++) === LF) { parse.newline = true; line = idx; break; }
    if (cc === SEMI && hasLineBreak(idx + 1)) {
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
parse.enter = () => (line = -1, parse.newline = parse.semi = false);

// `}` closes a block — outer context sees an implicit newline. A hard semicolon
// consumed inside a group belongs to that group (`for (;\n;) a`).
parse.exit = (p, end) => { if (end === BLOCK_END) parse.newline = true; parse.semi = false; };

// Wrap iteration step: bail at high prec when `;\n` consumed; fire ASI before
// `[`/`(`/`++`/`--` that begin a new statement; fire ASI when no operator continues
// across a newline.
parse.step = (a, p, cc, expr) => {
  if (parse.semi && p >= lvl) return false;
  if (a && !isNode(a)) return null;
  if (isNode(a)) {
    // `[` continues an expression as a member index, but on a new line or
    // after a statement or a member it starts one. `(` continues an expression as a call;
    // it only starts a new statement after a statement node, or — at
    // sub-expression precedence — acts as a boundary on a new line (`let a\n(x)`).
    // `++`/`--` on a new line, after a comment too, belongs to what follows it, never
    // to `a`. After a statement `+` and `-` are signs and `/` begins a regex.
    const brk = (cc === BRACKET || cc === PAREN) && lineBreak(), sign = cc === PLUS || cc === MINUS;
    if (parse.semi ||
      (cc === BRACKET && (brk || isStmt(a) || isMember(a))) ||
      (cc === PAREN && (isStmt(a) || (brk && p >= lvl))) ||
      (sign && line === idx && cur.charCodeAt(idx + 1) === cc) ||
      ((sign || cc === SLASH) && isStmt(a)))
      return asi(a, p, expr) ?? null;
  }
  else parse.semi = false; // a statement begins: the `;` before it is spent
  const nl = parse.newline;
  return baseStep(a, p, cc, expr) ?? (isNode(a) && nl ? asi(a, p, expr) ?? null : null);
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
