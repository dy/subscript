/**
 * Regex literals: /pattern/flags - parse half
 *
 * AST (constructor form, JSON-serializable):
 *   /abc/gi  → ['//', 'abc', 'gi']
 *   /abc/    → ['//', 'abc']
 *
 * Disambiguates from division by context:
 *   - `/` after value = division (falls through to prev)
 *   - `/` at start or after operator = regex, after `new` too, but not after `.`
 */
import { token, skip, err, next, idx, cur, br } from '../parse.js';

const ACCESS = 170, SLASH = 47, BSLASH = 92, LBRACK = 91, RBRACK = 93;

token('/', ACCESS - .5, a => {
  // left operand = division or assignment; `//` `/*` `/?` `/+` = not a regex start
  const c = cur.charCodeAt(idx);
  if (a || c === SLASH || c === 42 || c === 43 || c === 63) return;
  // \x = 2 chars, but no line break; `/` inside a [...] class is literal (classes don't nest), else `/` ends pattern
  let cls = false;
  const pattern = next(c =>
    br(c) ? 0 :
    c === BSLASH ? br(cur.charCodeAt(idx + 1)) ? 1 : 2 :
    c === LBRACK ? (cls = true, 1) :
    c === RBRACK ? (cls = false, 1) :
    c && (cls || c !== SLASH)
  );
  cur.charCodeAt(idx) === SLASH || err('Unterminated regex');
  skip();
  const flags = next(c => c === 100 || c === 103 || c === 105 || c === 109 || c === 115 || c === 117 || c === 118 || c === 121); // dgimsuvy
  return flags ? ['//', pattern, flags] : ['//', pattern];
});
