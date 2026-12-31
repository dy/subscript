/** Configurable comments via parse.comment = { start: end } */
import { parse, cur, idx, seek } from '../parse.js';

const space = parse.space, starts = [], lineEnd = /[\n\r\u2028\u2029]/;

// Default C-style comments
parse.comment ??= { '//': '\n', '/*': '*/' };

// Reads parse.comment live — no derived cache to go stale when the config is
// extended after load (shebang.js) or reconfigured between parses. `starts` only
// saves reading it at every token: the chars a comment may start with, added as a
// source begins.
parse.space = cc => {
  if (!idx) for (const s in parse.comment) starts[s.charCodeAt(0)] = true;
  while ((cc = space()) && starts[cc] && comment(cc));
  return cc;
};

// go past the comment that begins here, if one does
const comment = (cc, all = parse.comment) => {
  for (const s in all) if (cc === s.charCodeAt(0) && (s.length < 2 || cur.charCodeAt(idx + 1) === s.charCodeAt(1)) && (s.length < 3 || cur.substr(idx, s.length) === s)) {
    const from = idx + s.length, rest = cur.slice(from), end = all[s], i = end === '\n' ? rest.search(lineEnd) : rest.indexOf(end);
    return seek(i < 0 ? cur.length : from + i + end.length), true;
  }
};
