#!/usr/bin/env node
// Fits the scoped stylesheets to the game's page. No dependencies.
//
//   node fit-css.mjs
//
// scope-css.mjs writes styles/<name>.css: the approved design's rules, verbatim, inside `@scope (.apv)`. Two things
// about the game's page stop those from meaning what they meant in the design's own page, and this pass sees to
// both. It reads styles/<name>.css and writes styles/<name>.fit.css, which is what the game loads.
//
//   1. `rem`. In the design the root element is the page, so `html.large { font-size: 20px }` enlarges every
//      `rem`. In the game the root element is the game's. Every `<n>rem` in a declaration becomes
//      `calc(<n> * var(--rem))`; game.css sets `--rem` to 16px, and to 20px on `.apv.large`. The computed sizes are
//      the design's at both sizes.
//
//   2. Specificity. A rule inside `@scope` has the specificity of its selector alone, so the game's generic rules
//      for its layer (`.ba-layer button { font: inherit; color: inherit }`, `.ba-layer :focus-visible`, `.ba-layer
//      kbd`) would outrank the design's `.link`, `.hit:focus-visible`, `kbd`. Every selector is therefore anchored
//      to the scope root: `X` becomes `:scope X`, which adds one class-level step to each and so leaves the order
//      among the design's own rules as it was. The design kept `glass-buttons`, `large` and `data-theme` on its
//      root element; the game keeps them on `.apv`, so a selector that begins with one of those is attached
//      (`.large .leap` becomes `:scope.large .leap`), not put under it. `body.pointing` is the element
//      `.apv-body` inside the root, so `.pointing ...` needs nothing special.
//
// Declarations are otherwise untouched; `@keyframes` are copied as they are.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FILES = ['rail.css', 'style.css', 'menus.css', 'action.css', 'glass-buttons.css', 'hubs.css', 'liquid.css'];
const ROOT_MARK = /^(?:\.glass-buttons|\.large|\[data-theme)/;
const here = dirname(fileURLToPath(import.meta.url));
const styles = resolve(here, '../styles');

/** index just past the comment or string starting at i, else i + 1 */
function skip(s, i) {
  if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); return e < 0 ? s.length : e + 2; }
  const c = s[i];
  if (c === '"' || c === "'") { let j = i + 1; for (; j < s.length && s[j] !== c; j++) if (s[j] === '\\') j++; return j + 1; }
  return i + 1;
}
/** s[i] is '{': the index of its matching '}' */
function closing(s, i) {
  let depth = 0;
  for (let j = i; j < s.length; ) {
    if (s[j] === '{') { depth++; j++; } else if (s[j] === '}') { depth--; if (!depth) return j; j++; } else j = skip(s, j);
  }
  throw new Error('unbalanced braces');
}
function splitTop(s) {
  const parts = []; let from = 0, depth = 0;
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    if (c === '(' || c === '[') { depth++; i++; } else if (c === ')' || c === ']') { depth--; i++; }
    else if (c === ',' && !depth) { parts.push(s.slice(from, i)); from = ++i; } else i = skip(s, i);
  }
  parts.push(s.slice(from));
  return parts;
}
const count = { selectors: 0, attached: 0, rem: 0 };
function anchor(selector) {
  const lead = /^\s*/.exec(selector)[0], rest = selector.slice(lead.length);
  count.selectors++;
  if (rest.startsWith(':scope')) return selector;
  if (ROOT_MARK.test(rest)) { count.attached++; return `${lead}:scope${rest}`; }
  return `${lead}:scope ${rest}`;
}
const rems = (body) => body.replace(/(?<![\w.#-])(\d*\.?\d+)rem\b/g, (_, n) => { count.rem++; return `calc(${n} * var(--rem))`; });

function rules(s) {
  let out = '';
  for (let i = 0; i < s.length; ) {
    // whitespace and comments between rules
    const m = /^\s+/.exec(s.slice(i));
    if (m) { out += m[0]; i += m[0].length; continue; }
    if (s.startsWith('/*', i)) { const e = skip(s, i); out += s.slice(i, e); i = e; continue; }
    let j = i;
    while (j < s.length && s[j] !== '{' && s[j] !== ';') j = skip(s, j);
    if (j >= s.length) { out += s.slice(i); break; }
    if (s[j] === ';') { out += s.slice(i, j + 1); i = j + 1; continue; }
    const prelude = s.slice(i, j), end = closing(s, j), inner = s.slice(j + 1, end);
    const at = /^@([-\w]+)/.exec(prelude.trim());
    if (at && /keyframes$/.test(at[1])) out += prelude + '{' + inner + '}';
    else if (at) out += prelude + '{' + rules(inner) + '}';
    else out += splitTop(prelude).map(anchor).join(',') + '{' + rems(inner) + '}';
    i = end + 1;
  }
  return out;
}

for (const name of FILES) {
  const src = readFileSync(join(styles, name), 'utf8');
  const before = { ...count };
  const out = rules(src).replace('Regenerate with approved/tools/scope-css.mjs.', 'Then fitted to the game page by approved/tools/fit-css.mjs (rem, and every selector anchored to :scope). Regenerate with scope-css.mjs, then fit-css.mjs.');
  const to = name.replace(/\.css$/, '.fit.css');
  writeFileSync(join(styles, to), out);
  console.log(`styles/${name} -> styles/${to}: ${count.selectors - before.selectors} selectors anchored (${count.attached - before.attached} attached to the root), ${count.rem - before.rem} rem lengths`);
  if (/\d(?:rem)\b/.test(out.replace(/\/\*[\s\S]*?\*\//g, ''))) console.log('  WARNING a rem length is left');
}
