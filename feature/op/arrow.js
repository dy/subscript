/**
 * Arrow function operator - parse half
 *
 * (a, b) => expr → arrow function
 */
import { token, expr, parse } from '../../parse.js';

const ASSIGN = 20, TOKEN = 200;

// A `{…}` is the whole body: nothing reads on from it
token('=>', ASSIGN, (a, b) => a && (b = expr((parse.space() === 123 ? TOKEN : ASSIGN) - .5)) && ['=>', a, b]);
