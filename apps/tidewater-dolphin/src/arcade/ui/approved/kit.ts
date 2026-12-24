// The approved design's buttons (07 Glass): a framework-free port of tidewater-design 087e3e8 `src/Action.tsx`,
// in the mode that design ships by default (its `GlassButtons` context is "accents" and no picks are applied).
//
// Three families, exactly as there:
//   - a painted, opaque face (the Astra composer's pill, drawn once into the button's own canvas by ./optics):
//       "pearl"  the Audience face  (pale buttons and the character dropdown)
//       "sky"    the light Post blue (the action of a page)
//       tinted Post faces for final decisions: complete (green), finish (coral), replace (orange)
//   - "glass": a live lens drawn by the game's compositor from the element's place (astra/regions.ts reads
//       [data-tone="glass"]): the source's More-topics down caret on a panel or a dialog, its gear over open
//       water; text buttons stretch the middle of that lens
// Class names, attributes and structure are the prototype's, so its stylesheets (./styles) apply unchanged.

import { icon, type IconName } from './icons';
import { inlay, type Pigment } from './optics';

export type Kid = Node | string | null | undefined | false;
type Attrs = Record<string, string | number | boolean | null | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', attrs: Attrs = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') e.textContent = String(v);
    else e.setAttribute(k, v === true ? 'true' : String(v));
  }
  for (const c of kids) if (c) e.append(c);
  return e;
}
/** the prototype's Row */
export const row = (cls = '', ...kids: Kid[]): HTMLDivElement => el('div', `row ${cls}`.trim(), {}, ...kids);
export const hr = (): HTMLHRElement => document.createElement('hr');
export const ico = (name: IconName, o?: { size?: number; strokeWidth?: number; className?: string; fill?: string; label?: string }): SVGSVGElement => icon(name, o);

export interface ActionOptions {
  navigation?: 'back' | 'link';
  purpose?: Pigment;
  pale?: boolean;
  round?: boolean;
  gear?: boolean;
  audience?: boolean;
  primary?: boolean;
  className?: string;
  onClick?: (e: MouseEvent) => void;
  attrs?: Attrs;
}

// (one observer for every painted face: a face is repainted when its button's width changes)
const faces = new WeakMap<Element, () => void>();
const watch = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => { for (const e of entries) faces.get(e.target)?.(); }) : null;
if (typeof window !== 'undefined') window.addEventListener('resize', () => { for (const b of Array.from(document.querySelectorAll('.apv .hit'))) faces.get(b)?.(); });

/** Action.tsx `Action` */
export function action(kids: Kid | Kid[], o: ActionOptions = {}): HTMLButtonElement {
  const children = Array.isArray(kids) ? kids : [kids];
  const tone = o.navigation || o.round || o.gear ? 'glass' : o.pale || o.audience ? 'pearl' : (o.purpose ?? 'sky');
  const kind: 0 | 1 | 2 = o.gear ? 2 : o.audience || tone === 'pearl' ? 1 : 0;
  const b = el('button', ['hit', o.gear ? 'gear' : o.audience ? 'audience' : 'post', o.round ? 'round' : '', o.className ?? ''].filter(Boolean).join(' '), {
    type: 'button', 'data-primary': o.primary ? 'true' : null, 'data-tone': tone, 'data-accent': tone !== 'glass' && o.purpose ? 'true' : null, ...(o.attrs ?? {}),
  });
  if (tone === 'glass') {
    const label = el('span', 'lens-label');
    if (o.navigation === 'back') label.append(ico('ChevronLeft', { size: 18, strokeWidth: 2.35 }));
    if (o.gear) label.append(el('span', 'glyph gear-icon', { 'aria-hidden': 'true' }));
    else for (const c of children) if (c) label.append(c);
    b.append(label);
  } else {
    const face = el('canvas', '', { 'aria-hidden': 'true' });
    b.append(face);
    if (o.audience) {
      b.append(el('span', 'glyph audience-icon caret', { 'aria-hidden': 'true' }), ico('Waves', { className: 'waves', size: 18, strokeWidth: 2.4 }));
    }
    // (the Audience face names a character, and the game's names run longer than the design's samples: a name that
    // does not fit is cut with an ellipsis inside the same face, never laid over the caret)
    b.append(o.audience ? el('span', 'composer-caption', {}, el('span', 'apv-name', {}, ...children)) : el('span', 'composer-caption', {}, ...children));
    const pigment = o.purpose;
    const paint = (): void => { const w = b.getBoundingClientRect().width; if (w > 0) inlay(face, kind, w, pigment); };
    faces.set(b, paint);
    watch?.observe(b);
    queueMicrotask(paint);
  }
  if (o.onClick) b.addEventListener('click', (e) => { e.stopPropagation(); o.onClick!(e); });
  return b;
}
/** set the caption of a painted button, or the label of a glass one, without rebuilding it */
export function setCaption(b: HTMLElement, text: string): void {
  const c = b.querySelector('.apv-name') ?? b.querySelector('.composer-caption') ?? b.querySelector('.lens-label');
  if (c && c.textContent !== text) { if (c.classList.contains('composer-caption') || c.classList.contains('apv-name')) c.textContent = text; else { const last = c.lastChild; if (last && last.nodeType === Node.TEXT_NODE) last.textContent = text; else c.append(text); } }
}

/** Action.tsx `NavButton`: a text link that shares the lens without the fixed pill size */
export function navButton(kids: Kid[], o: { className?: string; onClick?: (e: MouseEvent) => void; attrs?: Attrs } = {}): HTMLButtonElement {
  const b = el('button', `hit ${o.className ?? ''}`.trim(), { type: 'button', 'data-tone': 'glass', ...(o.attrs ?? {}) }, el('span', 'lens-label', {}, ...kids));
  if (o.onClick) b.addEventListener('click', (e) => { e.stopPropagation(); o.onClick!(e); });
  return b;
}
/** a plain text link (the prototype's `button.link`) */
export function link(kids: Kid[], onClick: (e: MouseEvent) => void, o: { className?: string; attrs?: Attrs } = {}): HTMLButtonElement {
  const b = el('button', `link ${o.className ?? ''}`.trim(), { type: 'button', ...(o.attrs ?? {}) }, ...kids);
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); });
  return b;
}
export const gear = (open: () => void): HTMLButtonElement => action(null, { round: true, gear: true, onClick: open, attrs: { 'aria-label': 'Settings' } });
export const close = (label: string, onClick: () => void): HTMLButtonElement =>
  action(ico('X', { size: 22, strokeWidth: 3 }), { round: true, primary: true, onClick, attrs: { 'aria-label': label, title: label } });

export interface DropdownOptions {
  title: string;
  value: string;
  options: string[];
  choose(name: string): void;
  browseAll?: () => void;
}
export interface Dropdown { el: HTMLButtonElement; set(value: string, options?: string[]): void; isOpen(): boolean; close(): void }
let dropdownId = 0;
const openDropdowns = new Set<Dropdown>();
/** is one of the kit's menus open (Esc belongs to it first) */
export const openMenu = (): Dropdown | null => openDropdowns.values().next().value ?? null;

/** Action.tsx `Dropdown`: the pearl Audience button and its native dialog, placed under (or over) the button */
export function dropdown(o: DropdownOptions): Dropdown {
  let value = o.value, options = o.options;
  const id = `apv-menu-${++dropdownId}`;
  let dialog: HTMLDialogElement | null = null;
  let stop: (() => void) | null = null;
  const anchor = action(value, { audience: true, attrs: { 'data-return': o.title, 'aria-haspopup': 'dialog', 'aria-label': `${o.title}, ${value}`, 'aria-expanded': 'false' } });
  const api: Dropdown = {
    el: anchor,
    set(v, opts) { value = v; if (opts) options = opts; setCaption(anchor, v); anchor.setAttribute('aria-label', `${o.title}, ${v}`); },
    isOpen: () => !!dialog,
    close: () => shut(),
  };
  function shut(): void {
    if (!dialog) return;
    const d = dialog; dialog = null;
    stop?.(); stop = null;
    try { d.close(); } catch { /* it was not open */ }
    d.remove();
    openDropdowns.delete(api);
    anchor.setAttribute('aria-expanded', 'false'); anchor.removeAttribute('aria-controls');
    anchor.focus({ preventScroll: true });
  }
  function open(): void {
    if (dialog) return;
    const host = anchor.closest('.apv-body') ?? anchor.closest('.apv') ?? document.body;
    const d = dialog = el('dialog', 'popover', { id, 'aria-label': o.title });
    const x = navButton([el('canvas', '', { 'data-popup-lens': '', 'aria-hidden': 'true' }), ico('X', { size: 22, strokeWidth: 3 })], { className: 'round', onClick: shut, attrs: { 'aria-label': 'Close' } });
    const body = el('div', 'popover-body');
    if (o.browseAll) {
      const all = el('button', 'audience-option browse-all', { type: 'button' }, 'Browse all ', ico('ChevronRight', { size: 16 }));
      all.addEventListener('click', (e) => { e.stopPropagation(); shut(); o.browseAll!(); });
      body.append(all);
    }
    for (const option of options) {
      const b = el('button', 'audience-option', { type: 'button', 'aria-pressed': String(option === value) }, option);
      b.addEventListener('click', (e) => { e.stopPropagation(); shut(); o.choose(option); });
      body.append(b);
    }
    d.append(el('header', '', {}, el('h2', '', { text: o.title }), x), body);
    d.addEventListener('cancel', (e) => { e.preventDefault(); shut(); });
    d.addEventListener('pointerdown', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.x || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) shut();
    });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const items = Array.from(d.querySelectorAll<HTMLElement>('.audience-option'));
      const current = items.indexOf(document.activeElement as HTMLElement);
      items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (current + items.length + (e.key === 'ArrowUp' ? -1 : 1)) % items.length]?.focus();
    });
    host.append(d);
    d.showModal();
    const position = (): void => {
      const r = anchor.getBoundingClientRect(), w = d.offsetWidth, hh = d.offsetHeight;
      const y = r.bottom + 8 + hh > innerHeight - 8 && r.top > innerHeight - r.bottom ? r.top - hh - 8 : r.bottom + 8;
      d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
      d.style.top = `${Math.max(8, Math.min(innerHeight - hh - 8, y))}px`;
    };
    position();
    (d.querySelector<HTMLElement>('.audience-option[aria-pressed=true]') ?? d.querySelector<HTMLElement>('.audience-option'))?.focus({ preventScroll: true });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(position) : null;
    ro?.observe(d);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    stop = () => { ro?.disconnect(); window.removeEventListener('resize', position); window.removeEventListener('scroll', position, true); };
    openDropdowns.add(api);
    anchor.setAttribute('aria-expanded', 'true'); anchor.setAttribute('aria-controls', id);
  }
  anchor.addEventListener('click', (e) => { e.stopPropagation(); open(); });
  return api;
}
