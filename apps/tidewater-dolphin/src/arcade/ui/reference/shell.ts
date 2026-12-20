// Astra Reference (07 Glass): the whole interface, laid out as the source page is.
//
// The source (lekandigital/zestier-breeze 3b61c4a, the GPT-6.3 Astra Twitter-style page) is one
// 1535 x 1024 artboard fitted in the window: a navigation frame down the left with the chosen
// destination under a blue lens and one blue action at its foot, a small account frame under it,
// and a main frame holding an upper pane, a large pane of rows, a side pane with one inset tile
// and a clear pane under it, with a round lens for settings in the frame's upper right. This file
// builds exactly that, at the source's coordinates, the way the source builds it (controls.js:
// absolutely placed clear buttons, icons shown through windows onto one drawing), and puts
// Tidewater's own destinations, words and actions in it.
//
// It is one view for every card the game shows (Today, the menu's pages, the log, the ending, a
// notice): the card slot stays the single owner of what is open, so the other three styles show
// the same thing in their own way and a switch of style keeps the page.
//
// Glass: only the elements that carry data-glass are glass, and they are the source's own panes.
// Rows, choices, buttons and pictures sit directly on a pane's surface.

import type { CardData } from '../../kernel/hud';
import type { CardEnv, CardView } from '../cards';
import type { MenuApi, MenuPage } from '../sheet';
import type { TodayCardData } from '../cards/today';
import type { LogCardData } from '../cards/log';
import { chartSvg } from '../cards/log';
import type { CreditsData } from '../cards/plain';
import type { Control, GearSection } from '../logic/gear';
import { endingModel, logModel, type EndingDataLike } from '../logic/models';
import { HoldToConfirm } from '../logic/hold';
import { dotSvg, dotForBody, dotForEntry } from '../logic/dots';
import { figureSvg } from '../logic/figure';
import { esc, dayWords } from '../logic/format';
import { h, icon } from '../dom';
import { tideBar } from '../parts';
import { SOURCE } from '../astra/tables';

export type RefPage = 'today' | 'animals' | 'craft' | 'controls' | 'log' | 'help' | 'settings' | 'ending' | 'notice' | 'credits' | 'plain';

export interface ReferenceApi {
  menu: MenuApi;
  today(): TodayCardData;
  log(): LogCardData;
  credits(): CreditsData['groups'];
  camera: { allowed: boolean; state(): { source: string; phase: string }; want(): void };
  /** the larger reading size is chosen */
  large(): boolean;
}

/** the artboard, and the artboard without its right column (a window too narrow to keep it readable) */
export const ART = { w: 1535, h: 1024, compactW: 1131, compactBelow: 1.25 };

const NAV: { id: RefPage; label: string; glyph: [number, number] | string }[] = [
  { id: 'today', label: 'Today', glyph: [65, 123] },            // the source's Home
  { id: 'animals', label: 'Animals', glyph: 'animal' },
  { id: 'craft', label: 'Aircraft and boats', glyph: 'plane' },
  { id: 'controls', label: 'Controls', glyph: 'sliders' },
  { id: 'log', label: 'The log', glyph: [65, 459] },            // the source's Lists
  { id: 'help', label: 'Help', glyph: 'help' },
];
// (drawn for this game in the weight of the source's white glyphs)
const GLYPHS: Record<string, string> = {
  animal: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2.3 14.9c1.9-5.7 6.7-9 12.4-8.6.8-1.5 2.1-2.5 3.8-2.8-.6 1.3-.7 2.5-.2 3.6 1.9 1.2 3.1 3 3.4 5.2-1.6-1.1-3.3-1.5-5-1.2-1.2 2.8-3.5 4.7-6.6 5.4.7-1.1.9-2.2.7-3.3-2.7.4-5 1.6-6.9 3.6-.8-.4-1.4-1.1-1.6-1.9z"/></svg>',
  plane: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.4 2.6c.8.8.5 2.3-.6 3.4l-3.2 3.2 1.9 9.4-1.7 1.7-3.9-7.4-3.2 3.2.3 3.3-1.4 1.4-1.9-3.8-3.8-1.9 1.4-1.4 3.3.3 3.2-3.2-7.4-3.9 1.7-1.7 9.4 1.9 3.2-3.2c1.1-1.1 2.6-1.4 3.4-.6z"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M4 6.5h8M17 6.5h3M4 12h3M12 12h8M4 17.5h9M18 17.5h2"/><circle cx="14.5" cy="6.5" r="2.3" fill="currentColor"/><circle cx="9.5" cy="12" r="2.3" fill="currentColor"/><circle cx="15.5" cy="17.5" r="2.3" fill="currentColor"/></svg>',
  help: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.3 9.4a2.8 2.8 0 1 1 4.3 2.4c-.9.6-1.6 1.2-1.6 2.3"/><circle cx="12" cy="17.2" r="0.6" fill="currentColor"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.3v15.4a.9.9 0 0 0 1.4.7l12-7.7a.9.9 0 0 0 0-1.4l-12-7.7A.9.9 0 0 0 7 4.3z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5 10-11"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6l-6 6 6 6M4 12h16"/></svg>',
  chev: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg>',
  wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M2 9c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2.4 5-1M2 16c2.5-3 5-3 7.5 0s5 3 7.5 0 3.5-2.4 5-1"/></svg>',
};

const place = (el: HTMLElement, x: number, y: number, w: number, hh: number): HTMLElement => { Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${hh}px` }); return el; };
/** a window onto the source's one drawing of its icons (controls.js `glyph`) */
function glyph(parent: HTMLElement, g: [number, number, number, number], x = g[0], y = g[1]): HTMLElement {
  const el = h('span', 'rf-g', { 'aria-hidden': 'true' });
  place(el, x, y, g[2], g[3]);
  el.style.backgroundPosition = `${-g[0]}px ${-g[1]}px`;
  parent.appendChild(el);
  return el;
}
/** the source's clear button (controls.js `button`) */
function hit(parent: HTMLElement, label: string, x: number, y: number, w: number, hh: number, sprite?: [number, number, number, number]): HTMLButtonElement {
  const b = h('button', 'rf-hit', { type: 'button', 'aria-label': label });
  place(b, x, y, w, hh);
  if (sprite) glyph(b, sprite, sprite[0] - x, sprite[1] - y);
  parent.appendChild(b);
  return b;
}
const pane = (parent: HTMLElement, kind: string, rect: number[], cls = ''): HTMLElement => {
  const el = h('div', `rf-pane ${cls}`.trim(), { 'data-glass': kind, 'aria-hidden': 'true' });
  place(el, rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]);
  parent.appendChild(el);
  return el;
};

interface PageSpec {
  nav: number | null;
  title: string; sub?: string;
  lead: { h: string; p?: string };
  tools?: HTMLElement[];
  pill?: { text: string; run(): void } | null;
  go?: { text: string; run(): void } | null;
  rows: HTMLElement[];
  tile: { pic: string; title: string; text: string };
  side: { title: string; items: { b: string; t: string; run?: () => void }[] };
  foot: (string | HTMLElement)[];
  primary: { label: string; icon: string; run(): void };
  /** a key the page takes (the ending's 1 to 5) */
  key?(e: KeyboardEvent): boolean;
}

// ------------------------------------------------------------------ small builders for a pane's surface

function row(html: string, o: { av?: string; right?: HTMLElement | null; cls?: string } = {}): HTMLElement {
  const el = h('div', `rf-row${o.av !== undefined ? ' has-av' : ''}${o.right ? ' split' : ''}${o.cls ? ' ' + o.cls : ''}`);
  if (o.av !== undefined) el.appendChild(h('span', 'av', { 'data-glass': 'avatar', 'aria-hidden': 'true', html: o.av }));
  el.appendChild(h('div', 'txt', { html }));
  if (o.right) el.appendChild(o.right);
  return el;
}
const head = (text: string, small = ''): HTMLElement => h('div', 'rf-head', { html: `<span>${esc(text)}</span>${small ? `<small>${esc(small)}</small>` : ''}` });
function opt(label: string, run: () => void, o: { pressed?: boolean; sub?: string; primary?: boolean; attrs?: Record<string, string> } = {}): HTMLButtonElement {
  const b = h('button', `rf-opt${o.primary ? ' primary' : ''}`, { type: 'button', ...(o.pressed !== undefined ? { 'aria-pressed': String(o.pressed) } : {}), ...(o.attrs ?? {}), html: `${esc(label)}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}` });
  b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
  return b;
}
const opts = (kids: HTMLElement[], cls = ''): HTMLElement => { const el = h('div', `rf-opts${cls ? ' ' + cls : ''}`, { role: 'group' }); for (const k of kids) el.appendChild(k); return el; };
function tool(label: string, run: () => void, o: { pressed?: boolean; sub?: string } = {}): HTMLButtonElement {
  const b = h('button', 'rf-hit', { type: 'button', ...(o.pressed !== undefined ? { 'aria-pressed': String(o.pressed) } : {}), html: `<span>${esc(label)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}` });
  b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
  return b;
}

/** one control of the settings, set directly on the pane: the source's buttons, a plain range */
function control(c: Control, redraw: () => void): HTMLElement | null {
  if (c.kind === 'choice') {
    const el = opts([]);
    el.dataset.ctl = c.id;
    el.setAttribute('aria-label', c.label);
    const draw = (): void => { for (const b of Array.from(el.querySelectorAll('button'))) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === c.get())); };
    for (const o of c.options) el.appendChild(opt(o.label, () => { c.set(o.value); draw(); redraw(); }, { pressed: o.value === c.get(), sub: o.sub, attrs: { 'data-v': o.value } }));
    return el;
  }
  if (c.kind === 'switch') {
    const b = opt(c.get() ? 'On' : 'Off', () => { c.set(!c.get()); b.textContent = c.get() ? 'On' : 'Off'; b.setAttribute('aria-checked', String(c.get())); redraw(); }, { attrs: { role: 'switch', 'aria-checked': String(c.get()), 'aria-label': c.label, 'data-ctl': c.id } });
    return opts([b]);
  }
  if (c.kind === 'range') {
    const fmt = c.format ?? ((v: number) => String(Math.round(v * 100)));
    const out = h('output', '', { text: fmt(c.get()) });
    const input = h('input', '', { type: 'range', min: c.min, max: c.max, step: c.step, value: c.get(), 'aria-label': c.label, 'data-ctl': c.id });
    input.addEventListener('input', () => { c.set(Number(input.value)); out.textContent = fmt(c.get()); });
    input.addEventListener('keydown', (e) => e.stopPropagation());
    return h('div', 'rf-range', {}, input, out);
  }
  if (c.kind === 'button') return opts([opt(c.text, () => c.press(), { attrs: { 'data-ctl': c.id } })]);
  return null;
}
function gearRows(sections: GearSection[], redraw: () => void): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const s of sections) {
    const sec = head(s.title);
    sec.id = `rf-sec-${s.id}`;
    out.push(sec);
    for (const c of s.controls) {
      const el = control(c, redraw);
      // a long explanation, or many choices: the words take the row's width and the choices sit under them
      const wide = (c.note ?? '').length > 120 || (c.kind === 'choice' && c.options.reduce((n, o) => n + o.label.length + 4, 0) > 38);
      if (wide && el) { el.classList.add('left'); const r = row(`<h3>${esc(c.label)}</h3>${c.note ? `<p class="dim">${esc(c.note)}</p>` : ''}`); r.querySelector('.txt')!.appendChild(el); out.push(r); }
      else out.push(row(`<h3>${esc(c.label)}</h3>${c.note ? `<p class="dim">${esc(c.note)}</p>` : ''}`, { right: el }));
    }
  }
  return out;
}

// ------------------------------------------------------------------ the shell

export class ReferenceShell {
  readonly el: HTMLElement;
  private art: HTMLElement;
  private page: RefPage = 'today';
  private last: RefPage = 'today';
  private env: CardEnv | null = null;
  private card: CardData | null = null;
  private spec: PageSpec | null = null;
  private hold = new HoldToConfirm({ readS: 1.4, holdS: 0.8 });
  private navBtns: HTMLButtonElement[] = [];
  private chosen: HTMLElement;
  private act: HTMLButtonElement;
  private actLabel: HTMLElement; private actIcon: HTMLElement; private ring: SVGRectElement;
  private hint: HTMLElement;
  private whoBtn: HTMLButtonElement;
  private title: HTMLElement;
  private back: HTMLButtonElement; private gear: HTMLButtonElement; private gearLens: HTMLElement;
  private frame: HTMLElement;
  private lead: HTMLElement; private tools: HTMLElement; private pill: HTMLButtonElement; private go: HTMLButtonElement;
  private feed: HTMLElement;
  private sideTitle: HTMLElement; private tileText: HTMLElement; private square: HTMLElement; private side: HTMLElement; private more: HTMLButtonElement; private foot: HTMLElement;
  private sideAt = 0;
  private scale = 1;
  private compact = false;
  private ro: ResizeObserver | null = null;

  constructor(private api: ReferenceApi) {
    const el = this.el = h('div', 'rf');
    const art = this.art = h('div', 'rf-art');
    el.appendChild(art);

    // ---- the source's panes, where the source has them: frames first, then what is set in the main frame
    pane(art, 'nav', SOURCE.nav.rect, 'clear');
    pane(art, 'account', SOURCE.account.rect, 'clear');
    this.frame = pane(art, 'frame', SOURCE.frame.rect, 'clear');
    pane(art, 'panel0', SOURCE.panels[0].rect);
    pane(art, 'panel1', SOURCE.panels[1].rect);
    pane(art, 'panel2', SOURCE.panels[2].rect, 'rf-right');
    pane(art, 'panel3', SOURCE.panels[3].rect, 'rf-right');

    // ---- the navigation
    const nav = h('nav', '', { 'aria-label': 'Tidewater' });
    art.appendChild(nav);
    const mark = hit(nav, 'Tidewater: today', 53, 43, 70, 65);
    mark.appendChild(place(h('span', 'rf-ico', { html: GLYPHS.wave }), 9, 8, 50, 50));
    mark.addEventListener('click', () => this.goTo('today'));
    this.chosen = h('span', 'rf-chosen', { 'data-glass': 'chosen', 'aria-hidden': 'true' });
    art.insertBefore(this.chosen, nav);
    const N = SOURCE.navItems;
    NAV.forEach((d, i) => {
      const y = N.y + i * N.pitch;
      const b = hit(nav, d.label, N.x, y, N.w, N.h);
      b.classList.add('rf-nav', 'rf-on-clear');
      if (typeof d.glyph === 'string') b.appendChild(place(h('span', 'rf-ico', { html: GLYPHS[d.glyph] }), 21, 10, 28, 28));
      else glyph(b, [d.glyph[0], d.glyph[1], 47, 47], d.glyph[0] - N.x, 1);
      b.appendChild(h('span', 'lab', { text: d.label }));
      b.addEventListener('click', () => this.goTo(d.id));
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault(); e.stopPropagation();
        this.navBtns[(i + (e.key === 'ArrowDown' ? 1 : NAV.length - 1)) % NAV.length].focus();
      });
      this.navBtns.push(b);
    });
    // the one action (the source's Compose)
    const P = SOURCE.post;
    this.act = h('button', 'rf-act rf-on-clear', { type: 'button', 'data-glass': 'action' });
    place(this.act, P.centre[0] - P.radius[0], P.centre[1] - P.radius[1], P.radius[0] * 2, P.radius[1] * 2);
    this.actIcon = h('span', 'rf-ico');
    this.actLabel = h('span', 'lab');
    this.act.append(this.actIcon, this.actLabel);
    this.act.insertAdjacentHTML('beforeend', '<svg class="ba-hold" preserveAspectRatio="none" aria-hidden="true"><rect x="1.5" y="1.5" rx="36" pathLength="100" stroke-dasharray="0 100"/></svg>');
    this.ring = this.act.querySelector('.ba-hold rect') as SVGRectElement;
    this.act.addEventListener('click', (e) => { e.stopPropagation(); this.spec?.primary.run(); });
    nav.appendChild(this.act);
    this.hint = h('div', 'rf-hint rf-on-clear', { text: 'or raise both arms' });
    nav.appendChild(this.hint);
    // who you are (the source's account)
    const A = SOURCE.profile;
    art.appendChild(place(h('span', 'rf-abs', { 'data-glass': 'profile', 'aria-hidden': 'true' }), A.centre[0] - A.radius[0], A.centre[1] - A.radius[1], A.radius[0] * 2, A.radius[1] * 2));
    this.whoBtn = h('button', 'rf-hit rf-who rf-on-clear', { type: 'button' });
    this.whoBtn.addEventListener('click', () => this.goTo('animals'));
    nav.appendChild(this.whoBtn);
    const more = hit(nav, 'Your body and the camera', 287, 908, 60, 58, [292, 920, 49, 34]);
    more.addEventListener('click', () => {
      const s = api.camera.state();
      if (api.camera.allowed && s.source === 'none') { this.env?.dismiss(); api.camera.want(); } else this.goTo('controls');
    });

    // ---- the main frame's header: where you are, the way back, settings
    this.title = h('h1', 'rf-title rf-on-clear');
    art.appendChild(this.title);
    this.back = h('button', 'rf-hit rf-back rf-on-clear', { type: 'button', html: `<span class="rf-ico">${GLYPHS.back}</span><span>Back to the bay</span><kbd>Esc</kbd>` });
    this.back.addEventListener('click', () => this.env?.dismiss());
    art.appendChild(this.back);
    const G = SOURCE.gear;
    this.gearLens = place(h('span', 'rf-abs', { 'data-glass': 'gear', 'aria-hidden': 'true' }), G.centre[0] - G.radius[0], G.centre[1] - G.radius[1], G.radius[0] * 2, G.radius[1] * 2);
    art.appendChild(this.gearLens);
    this.gear = hit(art, 'Settings', 1412, 41, 46, 45, [1415, 44, 40, 40]);
    this.gear.addEventListener('click', () => this.goTo(this.page === 'settings' ? (this.last === 'settings' ? 'today' : this.last) : 'settings'));

    // ---- the upper pane
    this.lead = h('div', 'rf-lead');
    this.tools = h('div', 'rf-tools', { role: 'group' });
    this.pill = h('button', 'rf-hit rf-pill', { type: 'button', 'data-glass': 'pill', html: `<span class="cap"></span><span class="chev">${GLYPHS.chev}</span>` });
    this.go = h('button', 'rf-hit rf-go', { type: 'button', 'data-glass': 'primary', html: '<span class="cap"></span>' });
    this.pill.addEventListener('click', () => this.spec?.pill?.run());
    this.go.addEventListener('click', () => this.spec?.go?.run());
    art.append(this.lead, this.tools, this.pill, this.go);

    // ---- the large pane
    this.feed = h('section', 'rf-feed', { tabindex: '0', 'aria-label': 'This page' });
    art.appendChild(this.feed);

    // ---- the side pane (one inset tile, as the source has) and the clear pane under it
    const right = h('aside', 'rf-right', { 'aria-label': 'Beside it' });
    art.appendChild(right);
    this.sideTitle = h('div', 'rf-side-title');
    right.appendChild(this.sideTitle);
    right.appendChild(place(h('div', 'rf-tile', { 'data-glass': 'tile', 'aria-hidden': 'true' }), SOURCE.tile.rect[0], SOURCE.tile.rect[1], SOURCE.tile.rect[2] - SOURCE.tile.rect[0], SOURCE.tile.rect[3] - SOURCE.tile.rect[1]));
    this.square = place(h('div', 'rf-square', { 'data-glass': 'square', 'aria-hidden': 'true' }), SOURCE.square.rect[0], SOURCE.square.rect[1], SOURCE.square.rect[2] - SOURCE.square.rect[0], SOURCE.square.rect[3] - SOURCE.square.rect[1]);
    right.appendChild(this.square);
    this.tileText = h('div', 'rf-tile-text');
    right.appendChild(this.tileText);
    this.side = h('div', 'rf-side');
    right.appendChild(this.side);
    const D = SOURCE.down;
    right.appendChild(place(h('span', 'rf-abs', { 'data-glass': 'lens', 'aria-hidden': 'true' }), D.centre[0] - D.radius[0], D.centre[1] - D.radius[1], D.radius[0] * 2, D.radius[1] * 2));
    this.more = hit(right, 'More', 1402, 775, 38, 37, [1405, 781, 32, 25]);
    this.more.classList.add('rf-more');
    this.more.addEventListener('click', () => { this.sideAt += 4; this.drawSide(); });
    // (the pane under the side pane is the clearest of the four: its words are the white of words on clear glass)
    this.foot = h('div', 'rf-foot rf-on-clear');
    right.appendChild(this.foot);

    // (a press on the open water around the panes goes nowhere: nothing of the game is under the pointer while this is open)
    el.addEventListener('pointerdown', (e) => { if (e.target === el || e.target === art) e.stopPropagation(); });
    for (const t of ['mousedown', 'mousemove', 'wheel', 'touchstart', 'touchmove', 'contextmenu'] as const) el.addEventListener(t, (e) => e.stopPropagation());
    if (typeof ResizeObserver === 'function') { this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(el); }
  }

  /** CSS pixels for one unit of the artboard: the glass is drawn at this scale while the shell is open */
  unit(): number { return this.scale; }
  get isOpen(): boolean { return !!this.env; }
  get current(): RefPage { return this.page; }

  private fit(): void {
    const W = this.el.clientWidth || window.innerWidth, H = this.el.clientHeight || window.innerHeight;
    this.compact = W / H < ART.compactBelow;
    this.el.classList.toggle('compact', this.compact);
    const aw = this.compact ? ART.compactW : ART.w;
    const s = this.scale = Math.min(W / aw, H / ART.h);
    this.art.style.transform = `translate(${((W - aw * s) / 2).toFixed(2)}px, ${((H - ART.h * s) / 2).toFixed(2)}px) scale(${s.toFixed(5)})`;
    // without the right column the main frame ends just past the large pane, and its header follows
    const F = SOURCE.frame.rect, right = this.compact ? SOURCE.panels[1].rect[2] + 15 : F[2];
    this.frame.style.width = `${right - F[0]}px`;
    const dx = right - F[2];
    this.gear.style.left = `${1412 + dx}px`;
    this.gearLens.style.left = `${SOURCE.gear.centre[0] - SOURCE.gear.radius[0] + dx}px`;
    this.back.style.right = `${ART.w - (1396 + dx)}px`;
    this.art.style.setProperty('--rf-k', this.api.large() ? '1.2' : '1');
  }

  /** the view of a card (cards.ts mounts it; the same element every time, so nothing blinks between pages) */
  view(card: CardData, env: CardEnv): CardView {
    this.card = card; this.env = env;
    this.page = this.pageOf(card);
    if (this.page !== 'settings' && this.page !== 'ending' && this.page !== 'notice' && this.page !== 'credits' && this.page !== 'plain') this.last = this.page;
    this.hold.reset();
    this.sideAt = 0;
    this.render();
    return {
      el: this.el, layout: 'shell', label: this.spec ? this.spec.title : 'Tidewater',
      frame: (dt, arms) => this.tick(dt, arms),
      key: (e) => (this.spec?.key ? this.spec.key(e) : false),
      primary: () => this.act,
      dispose: () => { this.env = null; },
    };
  }

  private pageOf(card: CardData): RefPage {
    if (card.kind === 'today') return 'today';
    if (card.kind === 'log' || card.kind === 'guide') return 'log';
    if (card.kind === 'ending') return 'ending';
    if (card.kind === 'notice') return 'notice';
    if (card.kind === 'credits') return 'credits';
    if (card.kind === 'menu') {
      const p = ((card.data ?? {}) as { page?: MenuPage; group?: string }).page ?? 'menu';
      if (p === 'bodies') return ((card.data ?? {}) as { group?: string }).group === 'craft' || this.wantCraft ? 'craft' : 'animals';
      if (p === 'help') return 'help';
      if (p === 'keys') return 'controls';
      if (p === 'gear') return 'settings';
      return 'today';
    }
    return 'plain';
  }
  private wantCraft = false;

  /** go to a destination: through the card slot, so every style shows the same page */
  goTo(p: RefPage): void {
    const m = this.api.menu;
    this.wantCraft = p === 'craft';
    if (p === 'today') m.openToday();
    else if (p === 'log') m.openLog();
    else if (p === 'animals' || p === 'craft') m.go('bodies');
    else if (p === 'controls') m.go('keys');
    else if (p === 'help') m.go('help');
    else if (p === 'settings') m.go('gear');
    const i = NAV.findIndex((n) => n.id === p);
    if (i >= 0) this.navBtns[i].focus({ preventScroll: true });
    else if (p === 'settings') this.gear.focus({ preventScroll: true });
  }

  /** draw the page again in place (a setting changed something it shows) */
  refresh(keepFocus = true): void {
    if (!this.env || !this.card) return;
    const a = document.activeElement as HTMLElement | null;
    const ctl = keepFocus && a ? (a.closest('[data-ctl]') as HTMLElement | null) : null;
    const key = ctl ? ctl.dataset.ctl : null, v = a ? a.dataset.v : undefined;
    const top = this.feed.scrollTop;
    this.render();
    this.feed.scrollTop = top;
    if (key) {
      const again = this.feed.querySelector(`[data-ctl="${key}"]`) as HTMLElement | null;
      const target = again ? ((v !== undefined ? again.querySelector(`[data-v="${v}"]`) : null) ?? (again.matches('button, input') ? again : again.querySelector('button, input'))) as HTMLElement | null : null;
      target?.focus({ preventScroll: true });
    }
  }
  /** put the focus on a control of the page (after a change of style, on the choice that changed it) */
  focusControl(id: string): boolean {
    const el = this.feed.querySelector(`[data-ctl="${id}"]`) as HTMLElement | null;
    const t = el ? ((el.querySelector('[aria-pressed="true"]') ?? (el.matches('button, input') ? el : el.querySelector('button, input'))) as HTMLElement | null) : null;
    if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); }
    return !!t;
  }

  private render(): void {
    this.fit();
    const s = this.spec = this.build();
    // navigation: the chosen destination under the blue lens
    NAV.forEach((_, i) => { if (s.nav === i) this.navBtns[i].setAttribute('aria-current', 'page'); else this.navBtns[i].removeAttribute('aria-current'); });
    if (s.nav !== null) {
      const H = SOURCE.home, y = SOURCE.navItems.y + s.nav * SOURCE.navItems.pitch + SOURCE.navItems.h / 2;
      place(this.chosen, H.centre[0] - H.radius[0], y - H.radius[1], H.radius[0] * 2, H.radius[1] * 2);
      this.chosen.hidden = false;
    } else this.chosen.hidden = true;
    this.gear.setAttribute('aria-pressed', String(this.page === 'settings'));
    // the one action
    this.actIcon.innerHTML = GLYPHS[s.primary.icon] ?? GLYPHS.play;
    this.actLabel.textContent = s.primary.label;
    this.act.setAttribute('aria-label', s.primary.label);
    // who you are
    const who = this.api.menu.who(), cam = this.api.camera.state();
    const body = cam.source === 'none' ? 'Keys and pointer' : cam.phase === 'ready' ? 'Your body is playing' : 'Finding you…';
    this.whoBtn.setAttribute('aria-label', `You are the ${who.name}. Be something else`);
    this.whoBtn.innerHTML = `<span class="pic">${dotSvg(dotForBody(who.id, who.kind))}</span><span class="n">${esc(who.name)}</span><span class="s">${esc(body)}</span>`;
    this.hint.hidden = !this.api.menu.bodyLive();
    // header
    this.title.innerHTML = `<span>${esc(s.title)}</span>${s.sub ? `<small>${esc(s.sub)}</small>` : ''}`;
    // upper pane
    this.lead.innerHTML = `<h2>${esc(s.lead.h)}</h2>${s.lead.p ? `<p>${esc(s.lead.p)}</p>` : ''}`;
    this.tools.replaceChildren(...(s.tools ?? []));
    this.tools.classList.toggle('wide', !s.pill && !s.go);
    this.pill.hidden = !s.pill; this.go.hidden = !s.go;
    if (s.pill) { (this.pill.querySelector('.cap') as HTMLElement).textContent = s.pill.text; this.pill.setAttribute('aria-label', s.pill.text); }
    this.pill.classList.toggle('wide', !!s.pill && !s.go);
    if (s.go) { (this.go.querySelector('.cap') as HTMLElement).textContent = s.go.text; this.go.setAttribute('aria-label', s.go.text); }
    // large pane
    this.feed.replaceChildren(...s.rows);
    this.feed.setAttribute('aria-label', s.title);
    this.feed.scrollTop = 0;
    // side
    this.sideTitle.textContent = s.side.title;
    this.square.innerHTML = s.tile.pic;
    this.tileText.innerHTML = `<b>${esc(s.tile.title)}</b><span>${esc(s.tile.text)}</span>`;
    this.drawSide();
    this.foot.replaceChildren(...s.foot.map((f) => (typeof f === 'string' ? h('span', '', { text: f }) : f)));
  }

  private drawSide(): void {
    const s = this.spec;
    if (!s) return;
    const items = s.side.items;
    if (this.sideAt >= items.length) this.sideAt = 0;
    const show = items.slice(this.sideAt, this.sideAt + 4);
    this.side.replaceChildren(...show.map((it) => {
      const el = h('div', 'it', { html: `<b>${esc(it.b)}</b><span>${esc(it.t)}</span>` });
      if (it.run) { const b = hit(el, it.b, 0, 0, 45, 38, [1406, 340, 34, 18]); b.style.left = 'auto'; const g = b.querySelector('.rf-g') as HTMLElement; g.style.left = '5px'; g.style.top = '10px'; b.addEventListener('click', it.run); }
      return el;
    }));
    const many = items.length > 4;
    this.more.hidden = !many;
    (this.more.previousElementSibling as HTMLElement).hidden = !many;
  }

  /** once a frame while open: both arms raised and held presses the one action */
  private tick(dt: number, arms: { raised: number; confidence: number } | null): void {
    const live = this.api.menu.bodyLive();
    const fired = this.hold.update(dt, live && arms ? arms.raised : null, arms ? arms.confidence : 0);
    const p = this.hold.progress;
    this.ring.setAttribute('stroke-dasharray', `${(p * 100).toFixed(1)} 100`);
    (this.ring.parentNode as SVGElement).classList.toggle('is-on', p > 0.02);
    if (fired) this.spec?.primary.run();
  }

  // ------------------------------------------------------------------ the pages

  private build(): PageSpec {
    const api = this.api, m = api.menu, env = this.env!, card = this.card!;
    const who = m.who();
    const verb = who.kind === 'fly' || who.kind === 'bird' ? 'Fly' : who.kind === 'row' ? 'Row' : 'Swim';
    const resume = { label: `Back to the bay`, icon: 'play', run: () => env.dismiss() };
    const whoTile = { pic: dotSvg(dotForBody(who.id, who.kind)), title: `You are the ${who.name.toLowerCase()}`, text: m.activeLine() };
    const tideSide = (): { b: string; t: string }[] => { const t = m.tide(); return [{ b: `${t.minutes} active minutes this week`, t: t.words }, ...t.marks.map((k) => ({ b: `${k.minutes} minutes: ${k.label}`, t: k.reached ? 'Reached this week.' : 'Still ahead this week. Nothing is lost by leaving it.' }))]; };
    const privacy = api.camera.allowed ? 'The camera picture stays on this computer. Nothing of it is sent or kept.' : 'No camera is used here. Keys and the pointer do everything.';
    const footLinks = (): HTMLElement => opts([opt('Help', () => this.goTo('help')), opt('Controls', () => this.goTo('controls')), opt('Settings', () => this.goTo('settings'))], 'left');

    switch (this.page) {
      case 'today': {
        const d = card.kind === 'today' && card.data ? (card.data as TodayCardData) : api.today();
        const t = d.model;
        const start = (): void => { if (card.kind === 'today') env.act(d.bodyLive || !d.camera ? 'start' : 'start', {}); else env.dismiss(); };
        const rows: HTMLElement[] = [];
        const tide = row('');
        tide.querySelector('.txt')!.appendChild(tideBar(t.tide, { big: true, days: true, words: false }));
        rows.push(tide);
        if (t.hasCurrent) {
          rows.push(row(`<h3>Today's current</h3><p class="dim">${esc(t.conditions || 'How long, and how lively. Change it any time.')}</p>`, {
            right: opts([...t.lengths.map((l) => opt(l.id.charAt(0).toUpperCase() + l.id.slice(1), () => { d.setLength(l.id); m.openToday(); }, { pressed: l.id === t.length, sub: `${l.minutes} min` }))]),
          }));
          if (t.moods.length > 1) rows.push(row(`<h3>How lively</h3>${t.offer ? `<p class="dim">A ${esc(t.offer)} current is on offer today, only if you want it.</p>` : ''}`, { right: opts(t.moods.map((mood) => opt(mood.charAt(0).toUpperCase() + mood.slice(1), () => { d.setMood(mood); m.openToday(); }, { pressed: mood === t.mood }))) }));
        }
        rows.push(row(`<h3>You are the ${esc(d.who.name.toLowerCase())}</h3><p class="dim">${d.canChoose ? 'Be any animal or take any craft, whenever you like. Nothing has to be earned first.' : 'The dolphin is here in every build.'}</p>`, {
          av: dotSvg(dotForBody(d.who.id, d.who.kind)), right: d.canChoose ? opts([opt('Animals', () => this.goTo('animals')), opt('Aircraft and boats', () => this.goTo('craft'))]) : null,
        }));
        if (t.logLine || t.next) rows.push(row(`<h3>The log</h3><p>${esc(t.logLine || t.next)}</p>${t.logLine && t.next ? `<p class="dim">${esc(t.next)}</p>` : ''}`, { av: dotSvg(dotForEntry('place')), right: opts([opt('Open the log', () => this.goTo('log'))]) }));
        const acts = m.actions();
        if (acts.length) rows.push(row('<h3>In the bay now</h3><p class="dim">What the bay offers this minute.</p>', { right: opts(acts.filter(([, a]) => a.visible !== false).map(([id, a]) => opt(id === 'finish' ? 'Finish, and see what you did' : a.label, () => { env.dismiss(); a.onPress(); }, { ...(a.pressed !== undefined ? { pressed: a.pressed } : {}), attrs: { 'data-act': id } }))) }));
        if (d.camera && !d.bodyLive) rows.push(row('<h3>Play with your body</h3><p class="dim">Turn the camera on and the game follows your shoulders, your kick and your arms. Seated works too.</p>', { av: icon('camera'), right: opts([opt('Turn the camera on', () => { if (card.kind === 'today') env.act('camera', {}); else { env.dismiss(); api.camera.want(); } })]) }));
        if (t.coming) rows.push(row(`<p class="dim">${esc(t.coming)}</p>`));
        return {
          nav: 0, title: 'Today', sub: /^\d{4}-\d\d-\d\d$/.test(t.date) ? dayWords(t.date) : t.date,
          lead: { h: t.hasCurrent ? 'Today\'s current' : t.welcomeBack ? 'Welcome back to the bay' : 'The bay', p: t.tide.words },
          tools: [tool('Help', () => this.goTo('help')), tool('The log', () => this.goTo('log')), tool('Controls', () => this.goTo('controls'))],
          pill: d.canChoose ? { text: `${d.who.name}`, run: () => this.goTo('animals') } : null,
          go: null, rows, tile: whoTile, side: { title: 'This week', items: tideSide() }, foot: [privacy],
          primary: { label: verb, icon: 'play', run: start },
        };
      }
      case 'animals': case 'craft': {
        const all = m.bodies();
        const isCraft = (b: { kind: string }): boolean => b.kind === 'fly' || b.kind === 'row';
        const list = all.filter((b) => (this.page === 'craft' ? isCraft(b) : !isCraft(b)));
        const rows: HTMLElement[] = list.map((b) => row(`<h3>${esc(b.name)}${b.current ? '<span class="meta">you, now</span>' : ''}</h3><p>${esc(b.line)}</p>`, {
          av: dotSvg(dotForBody(b.id, b.kind)),
          right: opts([opt(b.current ? 'You are this' : `Be the ${b.name.toLowerCase()}`, () => { if (!b.current) { m.chooseBody(b.id); m.go('bodies'); } }, { pressed: b.current, attrs: { 'data-body': b.id } })]),
        }));
        if (!list.length) rows.push(row(this.page === 'craft' ? '<h3>No aircraft or boats in this build</h3><p class="dim">The seaplanes and the rowing boat arrive with their own parts of the game. The dolphin is always here.</p>' : '<h3>No other animals in this build</h3>'));
        return {
          nav: this.page === 'craft' ? 2 : 1, title: this.page === 'craft' ? 'Aircraft and boats' : 'Animals', sub: 'What to be',
          lead: { h: `You are the ${who.name.toLowerCase()}`, p: 'Choose anything here at any time. Nothing has to be earned, and no exercise is asked for first.' },
          tools: [tool('Animals', () => this.goTo('animals'), { pressed: this.page === 'animals' }), tool('Aircraft and boats', () => this.goTo('craft'), { pressed: this.page === 'craft' })],
          pill: null, go: null, rows, tile: whoTile,
          side: { title: 'How it moves', items: m.help().body.slice(0, 8).map((f) => ({ b: f.move, t: f.does })) },
          foot: [footLinks()], primary: resume,
        };
      }
      case 'controls': {
        const g = m.gear().filter((s) => s.id === 'play' || s.id === 'wings' || s.id === 'aircraft');
        const help = m.help();
        const rows = gearRows(g, () => this.refresh());
        rows.push(head('Keys, mouse and pad', `for the ${who.name.toLowerCase()}`));
        const keys = h('div', 'rf-row');
        keys.appendChild(h('dl', 'rf-keys', { html: help.keys.map((k) => `<dt>${esc(k.keys)}</dt><dd>${esc(k.does)}</dd>`).join('') || '<dd>Everything is done with the body in this build.</dd>' }));
        rows.push(keys);
        return {
          nav: 3, title: 'Controls', sub: `for the ${who.name.toLowerCase()}`,
          lead: { h: 'How you play', p: 'Your shoulders steer in every body. A keyboard always works beside it.' },
          tools: g.map((s) => tool(s.title, () => this.feed.querySelector(`#rf-sec-${s.id}`)?.scrollIntoView({ block: 'start' }))).concat([tool('Keys', () => keys.scrollIntoView({ block: 'start' }))]),
          pill: null, go: null, rows, tile: whoTile,
          side: { title: 'With your body', items: help.body.map((f) => ({ b: f.move, t: f.does })) },
          foot: [privacy], primary: resume,
        };
      }
      case 'help': {
        const help = m.help();
        const figs = h('div', 'rf-figs');
        for (const f of help.body) { const r = h('div', 'rf-row', { html: `<span class="fig">${figureSvg(f.figure)}</span><h3>${esc(f.move)}</h3><p>${esc(f.does)}</p>` }); figs.appendChild(r); }
        const rows: HTMLElement[] = [head(help.title || `The ${who.name.toLowerCase()}`, 'what your body does'), figs];
        if (help.note) rows.push(row(`<p>${esc(help.note)}</p>`));
        rows.push(row('<h3>Before you move</h3><p class="dim">Two steps of clear floor all round you. Stand back until the camera can see your knees; seated works too. Go as gently as you like, and stop if anything hurts.</p>', { av: figureSvg('arms-out') }));
        return {
          nav: 5, title: 'Help', sub: `the ${who.name.toLowerCase()}`,
          lead: { h: 'What to do, in pictures', p: 'Every move is shown as a body. Keys are under Controls.' },
          tools: [tool('Keys and controls', () => this.goTo('controls')), tool('Credits', () => m.gear().find((s) => s.id === 'progress')?.controls.find((c) => c.id === 'credits' && c.kind === 'button') ? (m.gear().find((s) => s.id === 'progress')!.controls.find((c) => c.id === 'credits') as { press(): void }).press() : undefined)],
          pill: null, go: null, rows, tile: whoTile,
          side: { title: 'Keys', items: help.keys.slice(0, 12).map((k) => ({ b: k.keys, t: k.does })) },
          foot: [privacy], primary: resume,
        };
      }
      case 'settings': {
        const order = ['look', 'sound', 'current', 'progress'];
        const g = m.gear().filter((s) => s.id !== 'play' && s.id !== 'wings' && s.id !== 'aircraft').sort((a, b) => (order.indexOf(a.id) + 99) % 99 - (order.indexOf(b.id) + 99) % 99);
        return {
          nav: null, title: 'Settings', sub: 'kept on this computer',
          lead: { h: 'Settings', p: 'How it looks and sounds, today\'s current, and your own progress file.' },
          tools: g.map((s) => tool(s.title, () => this.feed.querySelector(`#rf-sec-${s.id}`)?.scrollIntoView({ block: 'start' }))),
          pill: null, go: null, rows: gearRows(g, () => this.refresh()), tile: whoTile,
          side: { title: 'Also here', items: [{ b: 'Controls', t: 'Steering, help with the dolphin, aircraft and wings, and every key.', run: () => this.goTo('controls') }, { b: 'Help', t: 'What your body does, in pictures.', run: () => this.goTo('help') }, { b: 'The log', t: 'What you have found around the bay.', run: () => this.goTo('log') }] },
          foot: ['Glass Style changes only how the interface is drawn. The game, your progress and light or dark stay as they are.'], primary: resume,
        };
      }
      case 'log': {
        const d = card.data && (card.kind === 'log') ? (card.data as LogCardData) : api.log();
        const L = logModel({ view: d.view ?? null, guide: d.guide ?? null, pages: d.pages });
        const rows: HTMLElement[] = [];
        if (d.chart) { const r = row(`<h3>The bay</h3><p class="dim">${L.found} of ${L.total} places found. ${esc(L.nextLine)}</p>`); r.querySelector('.txt')!.appendChild(h('div', 'rf-chart', { html: chartSvg(d.chart) })); rows.push(r); }
        else rows.push(row(`<h3>${L.found} of ${L.total} places found</h3><p class="dim">${esc(L.nextLine)}</p>`));
        for (const c of L.chapters) {
          rows.push(head(c.name, `${c.found} of ${c.total}`));
          for (const e of c.entries) rows.push(row(`<h3>${esc(e.name ?? e.shape)}${e.when ? `<span class="meta">${esc(/^\d{4}-\d\d-\d\d$/.test(e.when) ? dayWords(e.when) : e.when)}</span>` : ''}</h3><p${e.text ? '' : ' class="dim"'}>${esc(e.text ?? 'Not found yet.')}</p>`, { av: dotSvg(dotForEntry(e.kind, e.id)) }));
        }
        for (const p of L.pages) {
          rows.push(head(p.title));
          rows.push(row(`<dl class="rf-keys">${p.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`));
        }
        return {
          nav: 4, title: 'The log', sub: `${L.found} of ${L.total} places`,
          lead: { h: 'What you have found', p: L.nextLine },
          tools: L.chapters.slice(0, 4).map((c) => tool(c.name, () => Array.from(this.feed.querySelectorAll('.rf-head')).find((x) => x.textContent?.startsWith(c.name))?.scrollIntoView({ block: 'start' }))),
          pill: null, go: null, rows, tile: { pic: dotSvg(dotForEntry('place')), title: `${L.found} of ${L.total}`, text: 'places found around the bay' },
          side: { title: 'This week', items: tideSide() }, foot: [footLinks()], primary: resume,
        };
      }
      case 'ending': {
        const d = (card.data ?? {}) as EndingDataLike;
        const E = endingModel(d);
        const got: Record<string, number | undefined> = {};
        const actions = card.actions && card.actions.length ? card.actions : [{ id: 'done', label: 'Done for now', primary: true }];
        const main = actions.find((a) => a.primary) ?? actions[actions.length - 1];
        const rows: HTMLElement[] = [];
        if (E.did.stats.length) rows.push(row(`<div class="rf-stats" style="margin-top:0">${E.did.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>`));
        if (E.moment) rows.push(row(`<h3>${esc(E.moment.value)} ${esc(E.moment.unit)}<span class="meta">${esc(E.moment.what)}</span></h3>${E.moment.image ? `<img class="rf-moment" alt="" src="${esc(E.moment.image)}">` : ''}`));
        const tide = row('');
        tide.querySelector('.txt')!.appendChild(tideBar(E.tide, { big: true, days: true, words: true }));
        rows.push(tide);
        if (E.log.lines.length || E.log.nextLine) rows.push(row(`${E.log.lines.map((l) => `<p><b>${esc(l.text)}</b></p>`).join('')}${E.log.nextLine ? `<p class="dim">${esc(E.log.nextLine)}</p>` : ''}`, { av: dotSvg(dotForEntry('place')) }));
        const ask = (key: string, q: string, words: string[]): HTMLElement => {
          const el = opts([]);
          words.forEach((w, i) => el.appendChild(opt(w, () => { got[key] = i + 1; for (const b of Array.from(el.querySelectorAll('button'))) b.setAttribute('aria-pressed', String(b.textContent === w)); }, { pressed: false })));
          return row(`<h3>${esc(q)}</h3><p class="dim">Only if you care to say.</p>`, { right: el });
        };
        rows.push(ask('felt', 'How did that feel?', ['Bad', 'Meh', 'Fine', 'Good', 'Great']));
        rows.push(ask('effort', 'How hard was it?', ['Easy', 'Light', 'Some', 'Hard', 'Max']));
        const ch = E.sealegs && E.sealegs.choice;
        if (ch && d.chooseLook) rows.push(row(`<h3>${esc(ch.title)}</h3>`, { right: opts(ch.options.map((o) => opt(o.name, () => { d.chooseLook!(ch.level, o.id); }, { pressed: false }))) }));
        const others = actions.filter((a) => a !== main);
        if (others.length) rows.push(row('<h3>Or</h3>', { right: opts(others.map((a) => opt(a.label, () => env.act(a.id, got)))) }));
        if (E.next) rows.push(row(`<p class="dim">${esc(E.next)}</p>`));
        return {
          nav: null, title: E.welcomeBack ? 'Welcome back' : 'Today\'s swim', sub: '',
          lead: { h: `${E.did.value} ${E.did.unit}`, p: E.did.sub }, tools: [], pill: null, go: null, rows,
          tile: whoTile, side: { title: 'The tide', items: [{ b: `${E.tide.minutes} active minutes this week`, t: E.tide.words }, ...E.crossed.map((c) => ({ b: c, t: 'Reached with this swim.' }))] },
          foot: [E.next || privacy], primary: { label: main.label, icon: 'check', run: () => env.act(main.id, got) },
          key: (e) => { if (e.key >= '1' && e.key <= '5') { const k = got.felt === undefined ? 'felt' : 'effort'; got[k] = Number(e.key); const groups = this.feed.querySelectorAll('.rf-row .rf-opts'); const g = groups[k === 'felt' ? groups.length - (others.length ? 3 : 2) - (ch && d.chooseLook ? 1 : 0) : groups.length - (others.length ? 2 : 1) - (ch && d.chooseLook ? 1 : 0)]; if (g) Array.from(g.querySelectorAll('button')).forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === Number(e.key)))); return true; } return false; },
        };
      }
      case 'notice': {
        const rows = [
          row('<h3>Two steps of clear floor</h3><p>All round you, and nothing to trip on.</p>', { av: figureSvg('arms-out') }),
          row('<h3>Stand back</h3><p>Until the camera can see your knees. Seated works too.</p>', { av: figureSvg('step-back') }),
          row('<h3>Go as gently as you like</h3><p>Stop if anything hurts. The first minute is easy on purpose.</p>', { av: figureSvg('rest') }),
        ];
        const a = (card.actions ?? []).find((x) => x.primary) ?? { id: 'ok', label: 'Ready' };
        return { nav: null, title: 'Before you move', lead: { h: 'Make a little room', p: 'Read once, before the camera is first turned on.' }, tools: [], pill: null, go: null, rows, tile: whoTile, side: { title: 'The camera', items: [{ b: 'It stays here', t: privacy }] }, foot: [privacy], primary: { label: a.label, icon: 'check', run: () => env.act(a.id, {}) } };
      }
      case 'credits': {
        const groups = (card.data ? (card.data as CreditsData).groups : null) ?? api.credits();
        const rows: HTMLElement[] = [];
        for (const g of groups) { rows.push(head(g.title)); for (const r of g.rows) rows.push(row(`<h3>${esc(r.what)}${r.kind ? `<span class="meta">${esc(r.kind)}</span>` : ''}</h3><p>${esc(r.who)}</p>`)); }
        return { nav: null, title: 'Credits', lead: { h: 'Who made what', p: 'Every model, sound and material in the bay, and where it came from.' }, tools: [tool('Settings', () => this.goTo('settings'))], pill: null, go: null, rows, tile: whoTile, side: { title: 'This week', items: tideSide() }, foot: [footLinks()], primary: resume };
      }
      default: {
        const p = card.plain ?? { title: 'Tidewater' };
        const rows: HTMLElement[] = [];
        for (const line of p.lines ?? []) rows.push(row(`<p>${esc(line)}</p>`));
        if (p.rows && p.rows.length) rows.push(row(`<dl class="rf-keys">${p.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`));
        const actions = card.actions ?? [];
        const main = actions.find((a) => a.primary) ?? actions[0] ?? null;
        const others = actions.filter((a) => a !== main);
        if (others.length) rows.push(row('<h3>Or</h3>', { right: opts(others.map((a) => opt(a.label, () => env.act(a.id, {})))) }));
        return { nav: null, title: p.title, sub: p.kicker ?? '', lead: { h: p.title, p: p.sub ?? '' }, tools: [], pill: null, go: null, rows, tile: whoTile, side: { title: 'This week', items: tideSide() }, foot: [privacy], primary: main ? { label: main.label, icon: 'check', run: () => env.act(main.id, {}) } : resume };
      }
    }
  }
}
