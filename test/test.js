// Parse tests
import './parse.js'
import './expr.js'


import './justin.js'
import './jessie.js'
import './js.js'
import './syntax.js'
import './jz.js'

// Compile tests
import './compile.js'
import './stringify.js'
import './security.js'

// Feature tests
import './feature/control.js'
import './feature/regex.js'
import './feature/template.js'
import './feature/unit.js'
import './feature/async-class.js'
import './feature/bigint.js'


// Unicode tests
import './unicode.js'

// Integration tests
import './subscript.js'

// Node.js only tests (bundler uses fs, perf needs stable timing)
if (typeof process !== 'undefined') {
  await import('./meta.js')
  await import('./bundle.js')
  await import('./perf.js')
  await import('./depth.js')
}

// Error formatting demo
// import './errors-demo.js'
