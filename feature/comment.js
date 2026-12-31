/** Configurable comments via parse.comment = { start: end } */
import { parse, cur, idx, seek, br } from '../parse.js';

const space = parse.space, starts = [];

// Default C-style comments
parse.comment ??= { '//': '\n', '/*': '*/' };

// Reads parse.comment live — no derived cache to go stale when the config is
// extended after load (shebang.js) or reconfigured between parses. `starts` only
// saves reading it at every token: the chars a comment may start with, added as a
// source begins.
parse.space = () => {
  if (!idx) for (const s in parse.comment) starts[s.charCodeAt(0)] = true;
  for (var cc, cm, s, e, i; (cc = space()); ) {
    if (!starts[cc]) return cc;
    for (s in cm = parse.comment) {
      if (cc === s.charCodeAt(0) && (s.length < 2 || cur.charCodeAt(idx + 1) === s.charCodeAt(1)) && (s.length < 3 || cur.substr(idx, s.length) === s)) {
        e = cm[s], i = idx + s.length;
        // line comments stop before their line break (ASI reads it); others consume the end mark
        if (e === '\n') while (i < cur.length && !br(cur.charCodeAt(i))) i++;
        else i = cur.indexOf(e, i), i = i < 0 ? cur.length : i + e.length;
        seek(i);
        cc = 0; break;
      }
    }
    if (cc) return cc;
  }
  return cc;
};
