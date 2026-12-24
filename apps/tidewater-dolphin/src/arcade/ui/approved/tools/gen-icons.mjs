#!/usr/bin/env node
// Writes ../icons.ts from the lucide-react that tidewater-design installs. No dependencies, and nothing
// in the design repository is imported or run: its icon files are read as text.
//
//   node gen-icons.mjs [path to tidewater-design]      (default: /Users/lekan/Dev/tidewater-design)
//
// The names below are every lucide icon imported by tidewater-design 087e3e8 `src/*.tsx` (Action, Controls,
// Library, Screens, Settings, Today), excluding `src/buttons/`.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAMES = [
  'Anchor', 'ArrowDown', 'ArrowUp', 'BookOpen', 'CalendarDays', 'Check', 'CheckCircle2', 'ChevronDown',
  'ChevronLeft', 'ChevronRight', 'CircleHelp', 'MapPin', 'Moon', 'Pause', 'Plane', 'Sailboat', 'ScanLine',
  'Search', 'Settings2', 'SlidersHorizontal', 'Sun', 'Waves', 'Waypoints', 'X',
];

const here = dirname(fileURLToPath(import.meta.url));
const design = resolve(process.argv[2] ?? '/Users/lekan/Dev/tidewater-design');
const lucide = join(design, 'node_modules/lucide-react');
const version = JSON.parse(readFileSync(join(lucide, 'package.json'), 'utf8')).version;
const licence = readFileSync(join(lucide, 'LICENSE'), 'utf8').trimEnd();
if (licence.includes('*/')) throw new Error('the licence text would close its comment');
const index = readFileSync(join(lucide, 'dist/esm/lucide-react.mjs'), 'utf8').split('\n');

/** the icon module that the package's index exports under `name` */
function moduleOf(name) {
  const lines = index.filter((l) => new RegExp(`\\bdefault as ${name}[,} ]`).test(l));
  if (lines.length !== 1) throw new Error(`${name}: ${lines.length} export lines`);
  const from = /from '\.\/(icons\/[a-z0-9-]+\.mjs)'/.exec(lines[0]);
  if (!from) throw new Error(`${name}: no module in ${lines[0]}`);
  return from[1];
}

/**
 * Reads the literal that follows `at` in `src`: objects (bare or quoted keys), arrays, double-quoted strings
 * and numbers, which is all an icon's `__iconData` holds. Objects come back as arrays of [key, value] pairs,
 * in their written order. Anything else is an error.
 */
function literal(src, at, file) {
  let i = at;
  const fail = (what) => {
    throw new Error(`${file}: ${what} at ${i}: ${JSON.stringify(src.slice(i, i + 40))}`);
  };
  const space = () => {
    while (/\s/.test(src[i] ?? '')) i++;
  };
  const string = () => {
    const end = src.indexOf('"', i + 1);
    const s = src.slice(i + 1, end);
    if (end < 0 || /[\\\n]/.test(s)) fail('unexpected string');
    i = end + 1;
    return s;
  };
  const list = (close, item) => {
    const out = [];
    i++;
    for (space(); src[i] !== close; space()) {
      out.push(item());
      space();
      if (src[i] === ',') i++;
      else if (src[i] !== close) fail('expected a comma');
    }
    i++;
    return out;
  };
  const value = () => {
    space();
    if (src[i] === '"') return string();
    if (src[i] === '[') return list(']', value);
    if (src[i] === '{') {
      return list('}', () => {
        let k;
        if (src[i] === '"') k = string();
        else {
          k = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 80))?.[0];
          if (k === undefined) fail('expected a key');
          i += k.length;
        }
        space();
        if (src[i] !== ':') fail('expected a colon');
        i++;
        return [k, value()];
      });
    }
    const number = /^-?\d+(\.\d+)?/.exec(src.slice(i, i + 40))?.[0];
    if (number === undefined) fail('unexpected value');
    i += number.length;
    return Number(number);
  };
  return value();
}

/** the `__iconData` of an icon module: its name, aliases and child elements (React keys dropped) */
function read(file) {
  const src = readFileSync(join(lucide, 'dist/esm', file), 'utf8');
  const marker = 'const __iconData = ';
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`${file}: no __iconData`);
  const data = new Map(literal(src, at + marker.length, file));
  const unknown = [...data.keys()].filter((k) => !['name', 'size', 'node', 'aliases'].includes(k));
  if (unknown.length || data.get('size') !== 24 || typeof data.get('name') !== 'string') {
    throw new Error(`${file}: unexpected __iconData (${[...data.keys()]})`);
  }
  const node = data.get('node').map((child) => {
    const [tag, attrs, kids] = child;
    if (typeof tag !== 'string' || !Array.isArray(attrs) || kids !== undefined) {
      throw new Error(`${file}: unexpected child ${JSON.stringify(child)}`);
    }
    for (const [k, v] of attrs) if (typeof v !== 'string') throw new Error(`${file}: ${tag} ${k} is not a string`);
    return [tag, attrs.filter(([k]) => k !== 'key')];
  });
  return { name: data.get('name'), aliases: data.get('aliases') ?? [], node };
}

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const key = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k));

const entries = NAMES.map((name) => {
  const file = moduleOf(name);
  const d = read(file);
  const cls = ['lucide', `lucide-${d.name}`, ...d.aliases.map((a) => `lucide-${a}`)].join(' ');
  const kids = d.node
    .map(([tag, attrs]) => `    [${q(tag)}, { ${attrs.map(([k, v]) => `${key(k)}: ${q(v)}`).join(', ')} }],`)
    .join('\n');
  return `  // ${file}\n  ${name}: [${q(cls)}, [\n${kids}\n  ]],`;
});

const out = `// The lucide icons the approved design (07 Glass) uses, as plain SVG elements.
//
// GENERATED by tools/gen-icons.mjs from lucide-react ${version} (the version tidewater-design 087e3e8 pins):
// the geometry is each icon's \`__iconData.node\` from \`dist/esm/icons/*.mjs\`, unchanged. Do not edit by hand.
// These are every lucide icon imported by tidewater-design \`src/*.tsx\`, excluding \`src/buttons/\`.
//
// The element is what lucide-react ${version} renders (Icon.mjs, buildLucideIconNode.mjs, defaultAttributes.mjs):
// the default attributes in its order, then \`class="lucide lucide-<name> lucide-<alias>... [className]"\`
// and, unless a label is given, \`aria-hidden="true"\`. An icon imported under an alias keeps its real name
// first: \`Waves\` is \`lucide-waves-horizontal lucide-waves\`, \`CheckCircle2\` is \`lucide-circle-check
// lucide-check-circle-2\`, \`CircleHelp\` is \`lucide-circle-question-mark lucide-help-circle lucide-circle-help\`.
//
// lucide-react ${version}, https://lucide.dev. Its LICENSE file, in full:
/*
${licence}
*/

export type IconName =
${NAMES.map((n) => `  | '${n}'`).join('\n')};

type Child = readonly [tag: string, attrs: Readonly<Record<string, string>>];

const NS = 'http://www.w3.org/2000/svg';

// name: [lucide's classes, child elements]
const ICONS: Readonly<Record<IconName, readonly [classes: string, children: readonly Child[]]>> = {
${entries.join('\n')}
};

/**
 * a lucide icon as an inline SVG element, with lucide's own defaults: 24 by 24, stroke-width 2, no fill,
 * \`aria-hidden="true"\`. \`size\` sets width and height, \`fill\` replaces \`fill="none"\`, \`className\` is added
 * after lucide's classes. \`label\` is lucide's \`aria-label\` prop: it names the icon and drops \`aria-hidden\`.
 */
export function icon(
  name: IconName,
  o: { size?: number; strokeWidth?: number; className?: string; fill?: string; label?: string } = {},
): SVGSVGElement {
  const [classes, children] = ICONS[name];
  const size = String(o.size ?? 24);
  // (lucide's mergeClasses: its own classes, then the caller's, each token once)
  const tokens = new Set(classes.split(' '));
  for (const token of (o.className ?? '').split(/\\s+/)) if (token) tokens.add(token);
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('xmlns', NS);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', o.fill ?? 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', String(o.strokeWidth ?? 2));
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('class', [...tokens].join(' '));
  if (o.label == null) svg.setAttribute('aria-hidden', 'true');
  else svg.setAttribute('aria-label', o.label);
  for (const [tag, attrs] of children) {
    const child = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) child.setAttribute(k, v);
    svg.append(child);
  }
  return svg;
}
`;

const target = join(here, '..', 'icons.ts');
writeFileSync(target, out);
console.log(`lucide-react ${version}: ${NAMES.length} icons -> ${target}`);
for (const name of NAMES) console.log(`  ${name.padEnd(18)} ${moduleOf(name)}`);
