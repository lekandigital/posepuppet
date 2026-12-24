#!/usr/bin/env node
// Scopes the approved design's stylesheets to the game's `.apv` root. No dependencies.
//
//   node scope-css.mjs [path to tidewater-design]      (default: /Users/lekan/Dev/tidewater-design)
//
// Reads src/{style,menus,action,glass-buttons}.css from tidewater-design (pinned at 087e3e8; nothing there
// is written or run) and writes ../styles/<name>.css. The transformation, and nothing else:
//   1. a header comment;
//   2. every rule wrapped in `@scope (.apv) { ... }`, with the text inside left as it was (not re-indented).
//      `@import` and top-level `@font-face` go above the wrapper; `@keyframes`, `@media`, `@supports` and
//      `@container` stay where they are. Any other at-rule, or a nested style rule, stops the script;
//   3. in selectors only, a compound selector that is `:root`, `html` or `body` (whatever is attached to
//      it) becomes `:scope` with the same attachments, also inside `:is()`, `:not()`, `:where()`, `:has()`;
//   4. `url("/glyphs/<file>")` becomes `url("../assets/glyphs/<file>")`, and exactly those files are copied
//      from public/glyphs/ to ../assets/glyphs/.
// It then checks its own output with separately written code (braces, the sequence of declarations, every
// prelude, the copied assets) and prints a summary. Running it twice writes the same bytes.
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMIT = '087e3e8';
const SCOPE = '.apv';
const FILES = ['rail.css', 'style.css', 'menus.css', 'action.css', 'glass-buttons.css', 'hubs.css', 'liquid.css'];
const GLYPHS = '/glyphs/';
const ASSETS = '../assets/glyphs/';

const here = dirname(fileURLToPath(import.meta.url));
const design = resolve(process.argv[2] ?? '/Users/lekan/Dev/tidewater-design');
const approved = resolve(here, '..');

// ---------------------------------------------------------------------------------------------- scanning

/** the index just past the comment, string or escape that starts at `i`, or `i + 1` */
function skip(s, i) {
  if (s.startsWith('/*', i)) {
    const end = s.indexOf('*/', i + 2);
    if (end < 0) throw new Error('unclosed comment');
    return end + 2;
  }
  const c = s[i];
  if (c === '"' || c === "'") {
    let j = i + 1;
    for (; j < s.length && s[j] !== c; j++) {
      if (s[j] === '\n') throw new Error('unclosed string');
      if (s[j] === '\\') j++;
    }
    if (j >= s.length) throw new Error('unclosed string');
    return j + 1;
  }
  return c === '\\' ? i + 2 : i + 1;
}

const CLOSER = { '(': ')', '[': ']', '{': '}' };

/** `s[i]` opens a group; the index just past its closer */
function closeOf(s, i) {
  const close = CLOSER[s[i]];
  let j = i + 1;
  while (j < s.length) {
    const c = s[j];
    if (c === close) return j + 1;
    if (c in CLOSER) j = closeOf(s, j);
    else if (c === ')' || c === ']' || c === '}') throw new Error(`unbalanced ${c}`);
    else j = skip(s, j);
  }
  throw new Error(`unclosed ${s[i]}`);
}

/** the index of the `{`, `;` or `}` that ends the prelude starting at `i` */
function preludeEnd(s, i) {
  while (i < s.length) {
    const c = s[i];
    if (c === '{' || c === ';' || c === '}') return i;
    i = c === '(' || c === '[' ? closeOf(s, i) : skip(s, i);
  }
  return i;
}

/** the pieces of `s` between its top-level commas */
function splitList(s) {
  const parts = [];
  let from = 0;
  for (let i = 0; i < s.length; ) {
    if (s[i] === ',') {
      parts.push(s.slice(from, i));
      from = ++i;
    } else i = s[i] in CLOSER ? closeOf(s, i) : skip(s, i);
  }
  parts.push(s.slice(from));
  return parts;
}

const IDENT = /^(?:[-\w]|[^\x00-\x7f]|\\.)+/;
const tidy = (s) => s.replace(/\s+/g, ' ').trim();

// --------------------------------------------------------------------------------------------- selectors

// pseudo-classes and pseudo-elements whose argument is itself a selector list
const TAKES_SELECTORS = new Set(['is', 'not', 'where', 'has', 'matches', '-webkit-any', '-moz-any', 'host', 'host-context', 'slotted']);

/**
 * `text` is a selector list. A type selector `html` or `body`, and the pseudo-class `:root`, become
 * `:scope`; whatever is attached to them stays. Class names, ids, attribute selectors, strings and comments
 * are copied without being looked into, so `.popover-body` or `[data-x="body"]` cannot be touched.
 */
function rewriteSelectors(text, count) {
  let out = '';
  let fresh = true; // at the start of a compound selector, where a type selector may stand
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    const rest = text.slice(i);
    if (rest.startsWith('/*')) {
      const end = skip(text, i);
      out += text.slice(i, end);
      i = end;
    } else if (/\s/.test(c) || c === '>' || c === '+' || c === '~' || c === ',') {
      out += c;
      i++;
      fresh = true;
    } else if (c === '|') {
      throw new Error(`namespaced or column selectors are not handled: ${tidy(text)}`);
    } else if (c === '[') {
      const end = closeOf(text, i);
      out += text.slice(i, end);
      i = end;
      fresh = false;
    } else if (c === ':') {
      const colons = rest.startsWith('::') ? '::' : ':';
      const name = IDENT.exec(rest.slice(colons.length))?.[0];
      if (!name) throw new Error(`unexpected pseudo in: ${tidy(text)}`);
      i += colons.length + name.length;
      const lower = name.toLowerCase();
      if (text[i] === '(') {
        const end = closeOf(text, i);
        let arg = text.slice(i + 1, end - 1);
        if (TAKES_SELECTORS.has(lower)) arg = rewriteSelectors(arg, count);
        else if (lower === 'nth-child' || lower === 'nth-last-child') {
          const of = /\sof\s/i.exec(arg);
          if (of) {
            const at = of.index + of[0].length;
            arg = arg.slice(0, at) + rewriteSelectors(arg.slice(at), count);
          }
        }
        out += `${colons}${name}(${arg})`;
        i = end;
      } else if (colons === ':' && lower === 'root') {
        out += ':scope';
        count.tokens++;
      } else out += colons + name;
      fresh = false;
    } else if (c === '.' || c === '#') {
      const name = IDENT.exec(rest.slice(1))?.[0] ?? '';
      out += c + name;
      i += 1 + name.length;
      fresh = false;
    } else {
      const word = IDENT.exec(rest)?.[0];
      if (word && fresh && (word.toLowerCase() === 'html' || word.toLowerCase() === 'body')) {
        out += ':scope';
        count.tokens++;
      } else out += word ?? c;
      i += word ? word.length : 1;
      fresh = false;
    }
  }
  return out;
}

// -------------------------------------------------------------------------------------------------- urls

/** `text` is the inside of a declaration block (or of @keyframes): rewrites url("/glyphs/...") only */
function rewriteUrls(text, st) {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    const isUrl = /^url\(/i.test(text.slice(i, i + 4)) && !/[-\w]/.test(text[i - 1] ?? ' ');
    if (isUrl) {
      const m = /^url\(\s*(?:"([^"\\\n]*)"|'([^'\\\n]*)'|([^"'()\s]*))\s*\)/i.exec(text.slice(i));
      if (!m) throw new Error(`unexpected url() near: ${tidy(text.slice(i, i + 60))}`);
      const url = m[1] ?? m[2] ?? m[3];
      if (url.startsWith(GLYPHS)) {
        const file = url.slice(GLYPHS.length);
        if (!/^[\w@.-]+$/.test(file)) throw new Error(`unexpected glyph name: ${file}`);
        const at = m[0].indexOf(url);
        out += m[0].slice(0, at) + ASSETS + file + m[0].slice(at + url.length);
        st.urls.push({ from: url, to: ASSETS + file, file });
      } else {
        out += m[0];
        st.otherUrls.push(url);
      }
      i += m[0].length;
    } else if (c === '"' || c === "'" || text.startsWith('/*', i)) {
      const end = skip(text, i);
      const piece = text.slice(i, end);
      if (c !== '/' && piece.slice(1).startsWith(GLYPHS)) throw new Error(`a glyph path outside url(): ${piece}`);
      out += piece;
      i = end;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------- rules

const GROUPS = new Set(['media', 'supports', 'container']);
const KEYFRAMES = new Set(['keyframes', '-webkit-keyframes']);

/** copies the rule list that starts at `i` (ends at its `}` when nested, at the end of `s` otherwise) */
function ruleList(s, i, nested, st) {
  let out = '';
  for (;;) {
    const from = i;
    while (i < s.length && (/\s/.test(s[i]) || s.startsWith('/*', i))) i = skip(s, i);
    out += s.slice(from, i);
    if (i >= s.length) {
      if (nested) throw new Error('unclosed block');
      return [out, i];
    }
    if (s[i] === '}') {
      if (!nested) throw new Error('stray }');
      return [out, i];
    }
    const end = preludeEnd(s, i);
    const prelude = s.slice(i, end);
    const line = s.slice(0, i).split('\n').length;
    const at = /^@([-\w]+)/.exec(prelude)?.[1].toLowerCase();
    if (s[end] !== '{') {
      if (s[end] !== ';' || at !== 'import' || nested) throw new Error(`line ${line}: unexpected statement: ${tidy(prelude)}`);
      st.hoisted.push(prelude + ';');
      st.at.import = (st.at.import ?? 0) + 1;
      i = end + 1;
      continue;
    }
    const close = closeOf(s, end);
    const inner = s.slice(end + 1, close - 1);
    if (at) {
      st.at[at] = (st.at[at] ?? 0) + 1;
      if (GROUPS.has(at)) {
        const [text, stop] = ruleList(s, end + 1, true, st);
        if (stop !== close - 1) throw new Error(`line ${line}: @${at} did not close where expected`);
        out += prelude + '{' + text + '}';
      } else if (KEYFRAMES.has(at)) {
        st.keyframes.push(tidy(prelude.replace(/^@[-\w]+/, '')));
        out += prelude + '{' + rewriteUrls(inner, st) + '}';
      } else if (at === 'font-face' && !nested) {
        st.hoisted.push(prelude + '{' + rewriteUrls(inner, st) + '}');
      } else throw new Error(`line ${line}: @${at} is not handled here`);
    } else {
      for (let j = 0; j < inner.length; j = skip(inner, j)) {
        if (inner[j] === '{') throw new Error(`line ${line}: a nested rule in: ${tidy(prelude)}`);
      }
      const count = { tokens: 0 };
      const scoped = rewriteSelectors(prelude, count);
      if (count.tokens) {
        const before = splitList(prelude).map(tidy);
        const after = splitList(scoped).map(tidy);
        before.forEach((b, k) => {
          if (b !== after[k]) st.selectors.push({ line, from: b, to: after[k] });
        });
        if (after.some((a) => a.split(':scope').length > 2)) st.warnings.push(`line ${line}: more than one :scope in ${after.join(', ')}`);
        st.rewrittenRules++;
      }
      st.rules++;
      out += scoped + '{' + rewriteUrls(inner, st) + '}';
    }
    i = close;
  }
}

function scope(src, name) {
  const st = { rules: 0, rewrittenRules: 0, at: {}, selectors: [], urls: [], otherUrls: [], hoisted: [], keyframes: [], warnings: [] };
  const [body] = ruleList(src, 0, false, st);
  const header = `/* Ported verbatim from tidewater-design ${COMMIT} src/${name}. Wrapped in @scope; :root/html/body subjects rewritten to :scope; asset URLs made relative. Regenerate with approved/tools/scope-css.mjs. */\n`;
  const above = st.hoisted.map((h) => h + '\n').join('');
  const out = `${header}${above}@scope (${SCOPE}) {\n${body}${body.endsWith('\n') ? '' : '\n'}}\n`;
  return { out, st };
}

// ------------------------------------------------------------------------------------------------ checks
// Written apart from the code above, on purpose: comments are blanked first, then everything is read off
// the braces.

function withoutComments(css) {
  let out = '';
  for (let i = 0; i < css.length; ) {
    const end = skip(css, i);
    out += css.startsWith('/*', i) ? ' ' : css.slice(i, end);
    i = end;
  }
  return out;
}

/** { preludes: the text before every `{`, declarations: every `property: value` of every innermost block } */
function outline(css) {
  const text = withoutComments(css);
  const preludes = [];
  const declarations = [];
  let depth = 0;
  let mark = 0; // just past the last `{`, `}` or top-level `;`
  let last = '';
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === '{') {
      preludes.push(tidy(text.slice(mark, i)));
      depth++;
      last = c;
      mark = ++i;
    } else if (c === '}') {
      if (--depth < 0) throw new Error('a } without its {');
      if (last === '{') {
        let from = mark;
        let round = 0;
        for (let j = mark; j <= i; ) {
          const d = text[j];
          if (d === '(') round++;
          if (d === ')') round--;
          if ((d === ';' && !round) || j === i) {
            const one = tidy(text.slice(from, j));
            if (one && !one.includes(':')) throw new Error(`not a declaration: ${one}`);
            if (one) declarations.push(one);
            from = j + 1;
          }
          j = j === i ? j + 1 : skip(text, j);
        }
      } else if (tidy(text.slice(mark, i))) throw new Error(`text after a nested block: ${tidy(text.slice(mark, i))}`);
      last = c;
      mark = ++i;
    } else if (c === ';' && !depth) {
      mark = ++i;
    } else i = skip(text, i);
  }
  if (depth) throw new Error(`${depth} unclosed {`);
  let round = 0;
  let square = 0;
  for (let i = 0; i < text.length; i = skip(text, i)) {
    round += (text[i] === '(') - (text[i] === ')');
    square += (text[i] === '[') - (text[i] === ']');
    if (round < 0 || square < 0) throw new Error('a closing bracket without its opener');
  }
  if (round || square) throw new Error('unclosed brackets');
  return { preludes, declarations };
}

// a second, cruder reading of rule 3, for comparison with what rewriteSelectors did
const SUBJECT = /(?<![-\w.#:[="'\\])(?:html|body)(?![-\w])|(?<!:):root(?![-\w(])/gi;

function check(name, src, out, st) {
  const a = outline(src);
  const b = outline(out);
  const problems = [];
  const wrapper = b.preludes.indexOf(`@scope (${SCOPE})`);
  if (wrapper !== st.hoisted.filter((h) => h.endsWith('}')).length) problems.push('the @scope wrapper is not where it should be');
  const inside = b.preludes.filter((_, k) => k !== wrapper);
  const back = b.declarations.map((d) => d.replaceAll(ASSETS, GLYPHS));
  // every prelude with its subjects blanked: the source's as the cruder reading finds them (never in an
  // at-rule's prelude), the output's wherever it now says :scope. The two lists must be the same.
  const before = a.preludes.map((p) => (p.startsWith('@') ? p : p.replace(SUBJECT, '\u0000')));
  const after = inside.map((q) => q.replaceAll(':scope', '\u0000'));
  if (st.hoisted.length) {
    // what was lifted above the wrapper changed place: compare the same things in any order
    for (const list of [a.declarations, back, before, after]) list.sort();
  }
  if (after.length !== before.length) problems.push(`preludes: ${before.length} before, ${after.length} after`);
  before.forEach((p, k) => {
    if (p !== after[k]) problems.push(`prelude changed unexpectedly: "${p}" -> "${after[k]}"`.replaceAll('\u0000', '<subject>'));
  });
  const changed = inside.filter((q) => q.includes(':scope')).length;
  if (changed !== st.rewrittenRules) problems.push(`${changed} preludes use :scope, ${st.rewrittenRules} rules were reported as rewritten`);
  if (src.includes(':scope')) problems.push('the source already uses :scope');
  if (a.declarations.length !== back.length) problems.push(`declarations: ${a.declarations.length} before, ${back.length} after`);
  a.declarations.forEach((d, k) => {
    if (d !== back[k]) problems.push(`declaration ${k + 1} differs: "${d}" -> "${back[k]}"`);
  });
  const urlsAfter = b.declarations.filter((d) => d.includes(ASSETS)).length;
  const urlsBefore = a.declarations.filter((d) => d.includes(GLYPHS)).length;
  if (urlsAfter !== urlsBefore || b.declarations.some((d) => d.replaceAll(ASSETS, '').includes(GLYPHS))) problems.push('a /glyphs/ url was left behind');
  if (scope(src, name).out !== out) problems.push('a second run gave different text');
  return { problems, declarations: a.declarations.length, preludes: a.preludes.length };
}

// --------------------------------------------------------------------------------------------------- run

mkdirSync(join(approved, 'styles'), { recursive: true });
mkdirSync(join(approved, 'assets/glyphs'), { recursive: true });

const glyphs = new Set();
let failed = false;
const total = { rules: 0, selectors: 0, urls: 0 };
for (const name of FILES) {
  const src = readFileSync(join(design, 'src', name), 'utf8');
  const { out, st } = scope(src, name);
  writeFileSync(join(approved, 'styles', name), out);
  const result = check(name, src, out, st);
  for (const u of st.urls) glyphs.add(u.file);
  total.rules += st.rules;
  total.selectors += st.selectors.length;
  total.urls += st.urls.length;

  const ats = Object.entries(st.at).map(([k, n]) => `${n} @${k}`).join(', ') || 'no at-rules';
  console.log(`\nsrc/${name} -> styles/${name}  (${Buffer.byteLength(src)} -> ${Buffer.byteLength(out)} bytes)`);
  console.log(`  ${st.rules} style rules, ${ats}; ${result.declarations} declarations and ${result.preludes} preludes compared`);
  console.log(`  above the wrapper: ${st.hoisted.length ? st.hoisted.map(tidy).join(' | ') : 'nothing (no @import, no @font-face)'}`);
  if (st.keyframes.length) console.log(`  @keyframes kept inside (their names stay global): ${st.keyframes.join(', ')}`);
  console.log(`  selectors rewritten: ${st.selectors.length}`);
  for (const s of st.selectors) console.log(`    line ${String(s.line).padStart(3)}: ${s.from}  ->  ${s.to}`);
  console.log(`  urls rewritten: ${st.urls.length}`);
  for (const u of st.urls) console.log(`    ${u.from}  ->  ${u.to}`);
  if (st.otherUrls.length) console.log(`  urls left alone: ${st.otherUrls.join(', ')}`);
  for (const w of st.warnings) console.log(`  WARNING ${w}`);
  for (const p of result.problems) console.log(`  FAILED ${p}`);
  if (result.problems.length) failed = true;
  else console.log('  checks passed: braces balanced, declarations identical and in order, only the listed preludes changed');
}

console.log(`\nassets -> assets/glyphs/`);
for (const file of [...glyphs].sort()) {
  const from = join(design, 'public/glyphs', file);
  const to = join(approved, 'assets/glyphs', file);
  copyFileSync(from, to);
  const same = readFileSync(from).equals(readFileSync(to));
  console.log(`  ${file.padEnd(18)} ${String(statSync(to).size).padStart(6)} bytes${same ? '' : '  FAILED: not identical'}`);
  if (!same) failed = true;
}

console.log(`\ntotal: ${total.rules} style rules, ${total.selectors} selectors rewritten, ${total.urls} urls rewritten, ${glyphs.size} assets copied`);
if (failed) {
  console.error('FAILED: see above');
  process.exit(1);
}
