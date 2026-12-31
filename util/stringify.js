/**
 * AST → JS Source String (codegen)
 *
 * Simple recursive stringifier using pattern matching on AST structure.
 */

// Operator-specific overrides
export const generators = {};

// Register custom generator
export const generator = (op, fn) => generators[op] = fn;

// Stringify AST to JS source
export const codegen = node => {
  // Handle undefined/null
  if (node === undefined) return 'undefined';
  if (node === null) return 'null';
  if (node === '') return '';

  // Identifier
  if (!Array.isArray(node)) return String(node);

  const [op, ...args] = node;

  // Literal: [, value]
  if (op === undefined) return typeof args[0] === 'string' ? JSON.stringify(args[0]) : String(args[0]);

  // Custom generator (if returns result, use it; undefined falls through)
  if (generators[op]) {
    const result = generators[op](...args);
    if (result !== undefined) return result;
  }

  // Brackets: [], {}, ()
  if (op === '[]' || op === '{}' || op === '()') {
    const prefix = args.length > 1 ? codegen(args.shift()) : '';
    // Empty brackets
    if (args[0] === undefined || args[0] === null) return prefix + op;
    // Comma sequence: [',', a, b, c] → a, b, c  (null → empty for sparse arrays)
    // A hole at the end takes a comma of its own: `[a, ,]`
    const inner = args[0]?.[0] === ','
      ? args[0].slice(1).map(a => a === null ? '' : codegen(a)).join(', ') + (args[0].at(-1) === null ? ',' : '')
      : codegen(args[0]);
    return prefix + op[0] + inner + op[1];
  }

  // A word alone: debugger, import.meta
  if (!args.length) return op;

  // Unary: [op, a]. `- -a` is no `--a`
  if (args.length === 1) {
    const a = codegen(args[0]);
    return op + (a[0] === op.at(-1) ? ' ' : '') + a;
  }

  // N-ary/sequence: comma, semicolon
  if (op === ',' || op === ';') return args.filter(Boolean).map(codegen).join(op === ';' ? '; ' : ', ');

  // Binary: [op, a, b]
  if (args.length === 2) {
    const [a, b] = args;
    // Postfix: [op, a, null]
    if (b === null) return codegen(a) + op;
    // Property access: no spaces. An integer takes a point of its own: `1..x`
    if (op === '.') return codegen(a).replace(/^\d+$/, '$&.') + '.' + b;
    return codegen(a) + ' ' + op + ' ' + codegen(b);
  }

  // Ternary: a ? b : c
  if (op === '?' && args.length === 3) {
    return codegen(args[0]) + ' ? ' + codegen(args[1]) + ' : ' + codegen(args[2]);
  }

  // Fallback n-ary
  return args.filter(Boolean).map(codegen).join(op === ';' ? '; ' : ', ');
};

// --- Statement generators (need structure) ---

// Variables: ['let', decl] or ['let', decl1, decl2, ...]
const varGen = kw => (...args) => kw + ' ' + args.map(codegen).join(', ');
generator('let', varGen('let'));
generator('const', varGen('const'));
generator('var', varGen('var'));
generator('using', varGen('using'));

// Control flow
const wrap = s => '{ ' + (s ? codegen(s) : '') + ' }';
generator('if', (cond, then, els) => 'if (' + codegen(cond) + ') ' + wrap(then) + (els ? ' else ' + wrap(els) : ''));
generator('while', (cond, body) => 'while (' + codegen(cond) + ') ' + wrap(body));
generator('with', (obj, body) => 'with (' + codegen(obj) + ') ' + wrap(body));
generator('do', (body, cond) => 'do ' + wrap(body) + ' while (' + codegen(cond) + ')');
generator('for', (head, body) => {
  if (head?.[0] === ';') {
    const [, init, cond, step] = head;
    return 'for (' + (init ? codegen(init) : '') + '; ' + (cond ? codegen(cond) : '') + '; ' + (step ? codegen(step) : '') + ') ' + wrap(body);
  }
  return 'for (' + codegen(head) + ') ' + wrap(body);
});

generator('return', a => a === undefined ? 'return' : 'return ' + codegen(a));
generator('break', label => 'break' + (label ? ' ' + label : ''));
generator('continue', label => 'continue' + (label ? ' ' + label : ''));
generator('throw', a => 'throw ' + codegen(a));

// Try/Catch - semi-faithful: ['try', body, ['catch', param, handler]?, ['finally', cleanup]?]
generator('try', (body, ...clauses) => {
  let result = 'try ' + wrap(body);
  for (const clause of clauses) if (clause) result += ' ' + codegen(clause);
  return result;
});
generator('catch', (param, body) => 'catch ' + (param == null ? '' : '(' + codegen(param) + ') ') + wrap(body));
generator('finally', body => 'finally ' + wrap(body));

// Functions
const signature = (params, body) =>
  '(' + (!params ? '' : params[0] === ',' ? params.slice(1).map(codegen).join(', ') : codegen(params)) + ') ' + wrap(body);
generator('function', (name, params, body) => 'function' + (name ? ' ' + name : '') + signature(params, body));
generator('function*', (name, params, body) => 'function*' + (name ? ' ' + name : '') + signature(params, body));

generator('=>', (params, body) => {
  if (params?.[0] === '()') params = params[1];
  const args = !params ? '()' : typeof params === 'string' ? params :
    params[0] === ',' ? '(' + params.slice(1).map(codegen).join(', ') + ')' : '(' + codegen(params) + ')';
  return args + ' => ' + codegen(body);
});

// Class
generator('class', (name, base, body) =>
  'class' + (name ? ' ' + name : '') + (base ? ' extends ' + codegen(base) : '') + ' { ' + (body ? codegen(body) : '') + ' }');

// Async/Await/Yield
generator('async', fn => 'async ' + codegen(fn));
generator('await', a => 'await ' + codegen(a));
generator('yield', a => a != null ? 'yield ' + codegen(a) : 'yield');
generator('yield*', a => 'yield* ' + codegen(a));

// Switch
// `default` is a word of `export default` too
generator('switch', (value, ...cases) => 'switch (' + codegen(value) + ') { ' + cases.map(([op, ...rest]) => {
  const body = rest.pop();
  return (op === 'case' ? 'case ' + codegen(rest[0]) : op) + ':' + (body ? ' ' + codegen(body) : '');
}).join('; ') + ' }');
generator('default', body => 'default' + (body?.[0] ? ' ' + codegen(body) : ''));

// Keywords
generator('typeof', a => '(typeof ' + codegen(a) + ')');
generator('void', a => '(void ' + codegen(a) + ')');
generator('delete', a => '(delete ' + codegen(a) + ')');
generator('new', a => 'new ' + codegen(a));
generator('instanceof', (a, b) => '(' + codegen(a) + ' instanceof ' + codegen(b) + ')');

// Optional chaining
generator('?.', (a, b) => codegen(a) + '?.' + b);
generator('?.[]', (a, b) => codegen(a) + '?.[' + codegen(b) + ']');
generator('?.()', (a, b) => codegen(a) + '?.(' + (!b ? '' : b[0] === ',' ? b.slice(1).map(codegen).join(', ') : codegen(b)) + ')');

// Members of a literal or a class: k: v, k() {}, *k() {}, async k() {}. A key is a name, a literal or `[k]`
const methodOf = (k, v) =>
  v?.[0] === 'async' ? (v = methodOf(k, v[1])) && 'async ' + v :
  (v?.[0] === 'function' || v?.[0] === 'function*') && !v[1] ? (v[0] === 'function*' ? '*' : '') + codegen(k) + signature(v[2], v[3]) : null;
// An empty statement with a label, L: ;
generator(':', (k, v) => methodOf(k, v) ?? codegen(k) + ': ' + (v === null ? ';' : codegen(v)));

// Template literals
// Strings and expressions alternate: a literal at an odd place is a value, `${1}`
const text = s => String(s).replace(/[\\`$]/g, '\\$&').replace(/\r/g, '\\r');
const body = parts => '`' + parts.map((p, i) => i % 2 ? '${' + codegen(p) + '}' : text(p[1])).join('') + '`';
generator('`', (...parts) => body(parts));
generator('``', (tag, ...parts) => codegen(tag) + body(parts));

// Regex constructor: ['//', pattern, flags?]
generator('//', (a, b) => '/' + a + '/' + (b || ''));

// Getter/Setter
generator('get', (key, params, body) => 'get ' + codegen(key) + signature(params, body));
generator('set', (key, param, body) => 'set ' + codegen(key) + signature(param, body));
generator('static', a => 'static ' + codegen(a));

// Non-JS operators (emit as helpers)
generator('..', (a, b) => 'range(' + codegen(a) + ', ' + codegen(b) + ')');
generator('..<', (a, b) => 'range(' + codegen(a) + ', ' + codegen(b) + ', true)');
generator('as', (a, b) => b ? codegen(a) + ' as ' + b : codegen(a));  // import alias or type assertion
generator('is', (a, b) => '(' + codegen(a) + ' instanceof ' + codegen(b) + ')');
generator('defer', a => '/* defer */ ' + codegen(a));

// For-in/of helper
generator('in', (a, b) => codegen(a) + ' in ' + codegen(b));
generator('of', (a, b) => codegen(a) + ' of ' + codegen(b));
generator('for await', (head, body) => 'for await (' + codegen(head) + ') ' + wrap(body));

// Module syntax
generator('export', spec => 'export ' + codegen(spec));
generator('import', spec => 'import ' + codegen(spec));
generator('from', (what, path) => codegen(what) + ' from ' + codegen(path));

export default codegen;
