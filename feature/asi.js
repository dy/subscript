// ASI: layered onto parser via hooks.
// Parser core has no awareness of `;`, newlines, or block ends — everything
// dialect-specific (statement separator, line-break-sensitive call/access,
// `}` as implicit terminator) lives here.
import { parse, prec, cur, idx, seek, next, peek, err, br } from '../parse.js';

const SPACE = 32, SEMI = 59, BLOCK_END = 125, COLON = 58, BRACKET = 91, PAREN = 40, PERIOD = 46, SLASH = 47, STAR = 42, ZERO = 48, NINE = 57, BACKTICK = 96, BRACE = 123;
// prec.asi customizable before importing (default: prec[';']).
const lvl = prec.asi ?? prec[';'];
// One statement of a list: the next one is left to the loop that reads the list,
// so the depth of a parse is the nesting of its source, not its length.
const ONE = lvl - .25;
// What follows a `:` is read at LABEL, a member after `static` and `async` at HEAD, a static block too, an arrow's
// body at BODY. A `{` read at another level is an object.
const SEQ = 10, LABEL = 18.5, ACCESS = 170, HEAD = 174.5, BODY = 199.5;

// Cache pristine parse.space / parse.step on first load so re-imports REPLACE
// (not chain) — otherwise `prec.asi=0; await import('./asi.js?v=disabled')`
// would leave previous ASI layers active.
const baseSpace = parse._baseSpace ??= parse.space;
const baseStep = parse._baseStep ??= parse.step;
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
// The group being read, by the bracket that closes it, and those around it. One of members, an object's or a
// class's, is told from a block by the level it is read at. In `(…)`, `[…]` and an object no statement begins,
// and no `;` stands nor is inserted.
const OBJECT = 0, CLASS = 1;
let group;
const outer = [];
const inner = () => group === 41 || group === 93 || group === OBJECT;
const members = () => group <= CLASS;

// A statement can't be indexed, called or be an operand. Over a line break nor can
// an arrow's `{…}`, or one a statement begins with.
const ends = n => isStmt(n) || (line === idx && (n[0] === '{}' ? n === first : isArrow(n)));
const isArrow = n => n[0] === 'async' ? isArrow(n[1]) : n[0] === '=>' && n[2][0] === '{}';
const isPostfix = n => (n[0] === '++' || n[0] === '--') && n[2] === null;

// A class's member with a body ends at its `}`: `m() {} [k]() {}` is two.
const isMember = n => n[0] === ':' || n[0] === 'get' || n[0] === 'set' || (n[0] === 'static' && Array.isArray(n[1]));

// A line break before the next non-space at i (used to detect `;\n`).
const hasLineBreak = (i, c) => {
  while ((c = cur.charCodeAt(i)) <= SPACE) {
    if (br(c)) return true;
    i++;
  }
  return false;
};

// True iff a line break immediately precedes idx (only whitespace between).
// Computed on demand — robust against nested expr() calls eating it.
const lineBreak = (i = idx, c) => {
  while (i-- > 0 && (c = cur.charCodeAt(i)) <= SPACE) if (br(c)) return true;
  return false;
};

// Where the last token after a line break begins, comments between them or not.
let line = -1;

// Override space: scan whitespace region for line breaks (parse.js's space
// knows none), and swallow `;\n` runs into ASI machinery (a `;` that ends a line
// leaves no empty slot). A `;` in `(…)` ends no statement: it parts a for head,
// whose slots are three on any lines.
// What stands before a token is kept as the token's position, so it is true of that
// token alone: parse.newline, a line break or a block's `}`; parse.semi, such a `;`.
parse.space = (cc, from) => {
  for (;;) {
    from = idx;
    cc = baseSpace();
    if (from === parse.newline) parse.newline = idx;
    if (from === parse.semi) parse.semi = idx;
    while (from < idx) if (br(cur.charCodeAt(from++))) { parse.newline = line = idx; break; }
    if (cc === SEMI && !inner() && hasLineBreak(idx + 1)) {
      parse.semi = seek(idx + 1);
      continue;
    }
    return cc;
  }
};

// Top-level parse() also calls this with no args: positions are of its source.
parse.enter = (p, end) => {
  end ? outer.push(group) : outer.length = 0;
  // members are read at 0 and 1, statements above, what a template's `${…}` holds above them: as in `(…)`
  group = end !== BLOCK_END ? end : p > STMT ? 41 : p <= CLASS && !block ? p : end;
  line = parse.newline = parse.semi = parse.member = -1, block = false;
};

// `}` closes a block — outer context sees an implicit newline.
parse.exit = (p, end) => { if (end === BLOCK_END) parse.newline = idx; group = outer.pop(); };

// Whether `cc`, which may go on from `a`, begins a statement instead:
// `[` on a new line or after a member; `{`, a method's body among members, on a new line
// elsewhere; `*` after a class's member; `(` and `\`` over a line break after `a++`, or after a literal within an
// expression (`let a = 1\n(b)`); `++`/`--` on a new line, after a comment too, or a block. All do after
// a statement, where `+` and `-` are signs and `/` begins a regex: `{a;b}[x]` and
// `if(c){}\n(x)` split, while `a\n(b)` stays a call. A `.5` goes on from nothing: on a new
// line, after a member and after a statement it is the next one's number.
const begins = (a, p, cc) =>
  cc === PERIOD ? isDigit(cur.charCodeAt(idx + 1)) && (line === idx || isMember(a) || ends(a)) :
  cc === BRACE ? line === idx && !members() && a[0] === '()' :
  cc === STAR ? (group === CLASS && p < lvl) || ends(a) :
  (cc === BRACKET ? (lineBreak() && !inner()) || isMember(a) :
  cc === PAREN || cc === BACKTICK ? (line === idx && isPostfix(a)) || (a[0] == null && p >= lvl && lineBreak() && !inner()) :
  cc !== SLASH && parse.newline === idx && cur.charCodeAt(idx + 1) === cc) || ends(a);
const opens = [];
for (const c of '{[(`/+-.*') opens[c.charCodeAt(0)] = true;
const isDigit = c => c >= ZERO && c <= NINE;

// Wrap iteration step: bail at high prec when `;\n` consumed; fire ASI before
// a token that begins a new statement; fire ASI when no operator continues
// across a newline.
parse.step = (a, p, cc, expr) => {
  if (cc === SEMI ? inner() : parse.semi === idx && p >= lvl) return false;
  if (a && !isNode(a)) return null;
  if (!isNode(a)) {
    const from = idx, starts = !inner() && (p < lvl || p === STMT - .5 || p === LABEL);
    // a member may have a keyword's name: `delete(k) {}`; parse.member is where its first word ends
    if (members() && (p <= SEQ || p > ACCESS) && cc > NINE && parse.id(cc)) {
      if (a = next(parse.id), parse.member = idx, peek() === PAREN) return a;
      seek(from);
    }
    block = cc === BRACE && (starts || p === HEAD || p === BODY);
    a = baseStep(null, p, cc, expr);
    // A `}` that closes an operand ends nothing: `x = {} y`. No operand is what stands after a word of its head: a
    // declaration after `async` and `export default`, read at ACCESS, a member after `static` and `async`, at HEAD.
    if (starts) first = a;
    else if (a && (p < ACCESS || p > HEAD)) parse.newline = line;
    return a;
  }
  // Two statements are parted by a `;`, a line break or a block's end. A member goes on from `get` over a line break.
  const semi = parse.semi === idx, nl = semi || parse.newline === idx && parse.member !== idx;
  // an operand ends with the statement it is in: the `;` is there for both
  if (semi || (opens[cc] && begins(a, p, cc))) return nl ? asi(a, p, expr) ?? (parse.semi = idx, null) : null;
  const b = baseStep(a, p, cc, expr);
  if (cc === COLON && members() && b && !b[2]) err(); // a label may have an empty statement, a key has a value
  return b ?? (nl ? asi(a, p, expr) ?? null : null);
};

const asi = parse.asi = (a, p, expr, b, items) => {
  if (p >= ONE || (lvl < STMT && inner())) return; // raised above statements, prec.asi parts what brackets hold too
  parse.semi = -1; // spent: a `;` that stands next is another one
  // Bail if the inner expr didn't actually consume anything: a lookup handler that
  // returns a token without advancing idx would have the list grow forever. Nothing
  // before a `;` is an empty statement.
  const beforeIdx = idx;
  b = expr(ONE);
  if (b ? idx === beforeIdx : cur.charCodeAt(idx) !== SEMI) return;
  items = b?.[0] === ';' ? b.slice(1) : [b || null];
  return a?.[0] === ';' ? (a.push(...items), a) : [';', a, ...items];
};
