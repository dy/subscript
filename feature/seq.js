/**
 * Sequence operators (C-family) - parse half
 *
 * , ; — returns last evaluated value
 */
import { nary, prec } from '../parse.js';

const STATEMENT = 5, SEQ = 10;

// Sequences
nary(',', SEQ);                    // list separator: trailing comma drops the slot

// Statement separator: every slot kept. It binds a touch looser than `import` and `export`,
// so a slot is one statement, any of them, and the list is read in a loop.
const stmtPrec = prec[';'];
nary(';', STATEMENT - .25, false, true);
prec[';'] = stmtPrec ?? STATEMENT; // asi.js reads the registry: a statement's level
