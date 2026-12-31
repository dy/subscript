/**
 * String literals with ES escape sequences.
 * Configurable via parse.string: { '"': true, "'": true }
 */
import { parse, lookup, err, skip, idx, cur } from '../parse.js';

const BSLASH = 92, DQUOTE = 34, SQUOTE = 39, U = 117, X = 120, LBRACE = 123, RBRACE = 125, LF = 10, CR = 13, LS = 0x2028, PS = 0x2029;
const esc = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0' };

// Hex digit code → value (−1 if not hex)
const hex = c =>
  c >= 48 && c <= 57 ? c - 48 :
  c >= 65 && c <= 70 ? c - 55 :
  c >= 97 && c <= 102 ? c - 87 : -1;

// Read a numeric escape without changing parser state.
const escapePoint = start => {
  if (cur.charCodeAt(start) !== BSLASH) return;
  const n = cur.charCodeAt(start + 1);
  if (n === X || (n === U && cur.charCodeAt(start + 2) !== LBRACE)) {
    const w = n === X ? 2 : 4;
    let cp = 0, h;
    for (let k = 0; k < w; k++) {
      if ((h = hex(cur.charCodeAt(start + 2 + k))) < 0) return;
      cp = cp * 16 + h;
    }
    return [cp, 2 + w];
  }
  if (n === U) {
    let cp = 0, k = start + 3, h;
    while ((h = hex(cur.charCodeAt(k))) >= 0) cp = cp * 16 + h, k++;
    if (k > start + 3 && cp <= 0x10ffff && cur.charCodeAt(k) === RBRACE)
      return [cp, k - start + 1];
  }
};

// Decode one escape (or an adjacent surrogate pair). Shared with templates.
// Pair before constructing text so Unicode encoders see one scalar value.
const decodeEscape = () => {
  const n = cur.charCodeAt(idx + 1);
  if (n === LF || n === LS || n === PS) return ['', 2];
  if (n === CR) return ['', cur.charCodeAt(idx + 2) === LF ? 3 : 2];
  const p = escapePoint(idx);
  if (p) {
    let [cp, w] = p;
    if (cp >= 0xD800 && cp <= 0xDBFF) {
      const q = escapePoint(idx + w);
      if (q && q[0] >= 0xDC00 && q[0] <= 0xDFFF) {
        cp = 0x10000 + (cp - 0xD800) * 1024 + q[0] - 0xDC00;
        w += q[1];
      }
    }
    return [String.fromCodePoint(cp), w];
  }
  // \0 to \377: up to three octal digits, a byte
  let k = 1, byte = 0, d;
  while (k < 4 && (d = cur.charCodeAt(idx + k) - 48) >= 0 && d < 8 && byte * 8 + d < 256) byte = byte * 8 + d, k++;
  return k > 1 ? [String.fromCharCode(byte), k] : [esc[cur[idx + 1]] || cur[idx + 1], 2];
};

// Copy literal spans once. Joining decoded escapes once also stays linear on
// engines with flat strings, where character-by-character concatenation copies
// every prefix. Leave the closing quote or template interpolation to the caller.
const scanString = (q, template = false) => {
  let start = idx, parts, c;
  while ((c = cur.charCodeAt(idx)) - q) {
    if (template ? c === 36 && cur.charCodeAt(idx + 1) === LBRACE : c === LF || c === CR) break; // a string ends on its line
    if (c !== BSLASH && c !== CR) { skip(); continue; }
    if (!parts) parts = [];
    parts.push(cur.slice(start, idx));
    // A line break of a template is \n, however the source spells it
    const [text, width] = c === CR ? ['\n', cur.charCodeAt(idx + 1) === LF ? 2 : 1] : decodeEscape();
    parts.push(text);
    skip(width);
    start = idx;
  }
  const tail = cur.slice(start, idx);
  return parts ? (parts.push(tail), parts.join('')) : tail;
};

const parseString = q => (a, _, s = '', qc = String.fromCharCode(q)) => {
  if (a || !parse.string?.[qc]) return;
  skip();

  s += scanString(q);
  cur[idx] === qc ? skip() : err('Bad string');
  return [, s];
};

lookup[DQUOTE] = parseString(DQUOTE);
lookup[SQUOTE] = parseString(SQUOTE);
parse.string = { '"': true };

export { esc, decodeEscape, scanString };
