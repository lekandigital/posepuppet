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
// Glass, and how it is stacked (Lekan, 2026-12-20; the rules are read off the source):
//   - Every pane of glass carries something of its own. Take away what is set into it and it still
//     holds a heading, a list, a control: if it would be only a border round other panes, it is not
//     drawn. Nothing is added to a pane to earn it a place.
//   - The frame (clear, thick lip) carries its header directly and holds the panes; its gutters are
//     the source's (15 at the sides and between panes).
//   - A pane (milky) carries its rows directly. The milkiest are the ones that are read; the column
//     beside them is clearer; the pane under that is the clearest.
//   - One feature may be set into a pane as a tile, about 21 inside the pane's edge, and a picture
//     into the tile as a square about 11 inside that: corners tighten with depth (32, 22, 21, 14).
//   - A control has glass of its own when it is the chosen one, the one action, a value in a pill,
//     or a single round utility on clear glass. Every other control sits on the pane.
//   - Empty glass is left empty.
// Each page takes the composition it needs: the whole of the source's arrangement (Today), the
// navigation with the main frame, the main frame alone (the end of a session), or one standalone
// pane (a notice, another owner's card). Only elements that say data-glass are glass.

import type { CardData } from '../../kernel/hud';
import type { CardEnv, CardView } from '../cards';
import type { MenuApi, MenuPage } from '../sheet';
import type { TodayCardData } from '../cards/today';
import type { LogCardData } from '../cards/log';
import { chartSvg } from '../cards/log';
import type { CreditsData } from '../cards/plain';
import type { Control, GearSection } from '../logic/gear';
import { endingModel, logModel, type EndingDataLike, type TideModel as TideCardModel } from '../logic/models';
import { HoldToConfirm } from '../logic/hold';
import { dotSvg, dotForBody, dotForEntry } from '../logic/dots';
import { figureSvg } from '../logic/figure';
import { esc, dayWords } from '../logic/format';
import { h } from '../dom';
import { tideBar } from '../parts';
import { SOURCE } from '../astra/tables';
import { hubsGroup, hubsButton, type HubsGroup } from './hubs';
import { depth, DEPTH, WELL, type Depth } from './depth';

/** The source's own left-hand selection (its blue lens over the chosen destination) and its large blue action at the
 *  navigation's foot. Kept whole (the elements below, `.rf-chosen` and `.rf-act` in reference.css, `ppHome()` and
 *  `ppPost()` in ui/astra/wgsl.ts, their geometry in SOURCE.home and SOURCE.post) and switched off: since Lekan's brief
 *  of 2026-12-20 the chosen destination is under one Hubs lens and the one action is the composer's small button.
 *  Set to true to see the Twitter-style pair again; there is no switch for it in the game. */
const TWITTER_NAV = false;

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

/** which panes a page is made of */
interface Comp { nav: boolean; account: boolean; lead: boolean; side: boolean; foot: boolean; solo: boolean }
const comp = (o: Partial<Comp>): Comp => ({ nav: true, account: false, lead: false, side: false, foot: false, solo: false, ...o });

interface SideSpec {
  title: string;
  /** the one feature set into the pane: a picture in its square, a few words beside it; or something of its own drawn on the tile */
  tile?: { pic?: string; big?: string; title: string; text: string; custom?: HTMLElement; height?: number } | null;
  /** drawn directly on the pane, under the tile */
  block?: HTMLElement | null;
  items: { b: string; t: string; run?: () => void }[];
}
interface PageSpec {
  comp: Comp;
  nav: number | null;
  title: string; sub?: string;
  lead?: { h: string; p?: string; extra?: HTMLElement } | null;
  tools?: HTMLElement[];
  /** the upper pane's dropdown (the source's #audience): a real selector */
  pill?: { title: string; text: string; icon?: string; value: string; groups: { label: string; options: { value: string; label: string }[] }[]; choose(v: string): void } | null;
  /** the upper pane's small action (the source's #post, ready) */
  go?: { text: string; full?: string; run(): void } | null;
  /** the upper pane's text field (the source's #composer): typing narrows the rows of the large pane */
  filter?: { placeholder: string } | null;
  rows: HTMLElement[];
  side?: SideSpec | null;
  foot?: (string | HTMLElement)[];
  primary: { label: string; short?: string; icon: string; run(): void };
  /** a key the page takes (the ending's 1 to 5) */
  key?(e: KeyboardEvent): boolean;
  /** the way back is shown in the header although the composer has an action of its own (Today, where to swim and to leave are two things) */
  backToo?: boolean;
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
// ---- the approved buttons, and no others (Lekan, 2026-12-20: "Do not design any new buttons")
// Every control of this view is one of the source page's own, or the Hubs lens. Only wording, function and, where
// the bay needs it, colour differ; shape, size, padding, type, bevels, light, shadow and optics are the original's.
//   post()        the composer's small #post button, 87 x 42 (composer.js `send`, composer.css `.composer-caption`):
//                 pale, as it is before it is ready, for an action beside others; in its ready state (blue) for the
//                 page's one action
//   the pill      the composer's #audience dropdown, 135 x 42, its picture, caption and caret: a choice among many
//   hubsGroup     the Hubs lens over quiet labels: a choice of a few
//   hubsButton    the same capsule alone: an action whose words are not this view's to shorten and do not fit #post
//                 (another owner's label, an event's name)
//   the gear and the round "more" lens, the three dots, the 28 px round close, a menu's option rows, the
//   navigation's rows and the account frame: the source's, where the source has them
//   button.primary  the source's form button (ui.css), for a standalone pane whose word does not fit #post
// Not used: the source's blue lens on the left and its large blue action (TWITTER_NAV keeps them, switched off).
let ruler: CanvasRenderingContext2D | null | undefined;
/** does a word fit the source's #post (87 wide; its caption is 14 px at weight 600) with a little room at each end? */
function fits(word: string): boolean {
  if (ruler === undefined) { try { ruler = document.createElement('canvas').getContext('2d'); } catch { ruler = null; } }
  if (!ruler) return word.length <= 8;
  const k = document.documentElement.getAttribute('data-ba-size') === 'large' ? 1.2 : 1;
  ruler.font = `600 ${14 * k}px ${getComputedStyle(document.querySelector('.rf-art') ?? document.body).fontFamily || 'system-ui'}`;
  return ruler.measureText(word).width <= 71;
}
/** the source's #post: `ready` is its blue state, kept for a page's one action */
function post(word: string, run: () => void, o: { ready?: boolean; full?: string; attrs?: Record<string, string> } = {}): HTMLButtonElement {
  const b = h('button', `rf-post${o.ready ? ' ready' : ''}`, { type: 'button', ...(o.full && o.full !== word ? { 'aria-label': o.full } : {}), ...(o.attrs ?? {}), html: `<span class="vis" data-glass="primary"><span class="cap${o.ready ? ' ready' : ''}">${esc(word)}</span></span>` });
  b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
  return b;
}
/** one action beside a row: #post with its word (or a shorter one of this view's own) when it fits, else the Hubs capsule */
function opt(label: string, run: () => void, o: { pressed?: boolean; short?: string; attrs?: Record<string, string> } = {}): HTMLButtonElement {
  const attrs = { ...(o.pressed !== undefined ? { 'aria-pressed': String(o.pressed) } : {}), ...(o.attrs ?? {}) };
  const word = o.short && fits(o.short) ? o.short : fits(label) ? label : null;
  return word ? post(word, run, { full: label, attrs }) : hubsButton(label, run, attrs);
}
/** this view's own short words for the settings' actions (their full words are the other styles' and stay as the button's name) */
const SHORT: Record<string, string> = { trial: 'Again', restand: 'Again', flightSheet: 'Open', export: 'Save', import: 'Load', credits: 'Read' };
/** a concise verb for a card's action when its own words do not fit #post: only for actions whose id says what they do */
const VERB: Record<string, string> = { ok: 'Go on', continue: 'Go on', keep: 'Go on', next: 'Go on', start: 'Start', go: 'Go', done: 'Done', close: 'Close', back: 'Back', again: 'Again', yes: 'Yes', no: 'No', cancel: 'Cancel', save: 'Save', open: 'Open' };
const opts = (kids: HTMLElement[], cls = ''): HTMLElement => { const el = h('div', `rf-opts${cls ? ' ' + cls : ''}`, { role: 'group' }); for (const k of kids) el.appendChild(k); return el; };

/** one control of the settings, set directly on the pane: the source's buttons, a plain range */
function control(c: Control, redraw: () => void): HTMLElement | null {
  if (c.kind === 'choice') return hubsGroup({ id: c.id, label: c.label, options: c.options, get: () => c.get(), set: (v) => { c.set(v); redraw(); } }).el;
  if (c.kind === 'switch') return hubsGroup({ id: c.id, label: c.label, options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }], get: () => (c.get() ? 'on' : 'off'), set: (v) => { c.set(v === 'on'); redraw(); } }).el;
  if (c.kind === 'range') {
    const fmt = c.format ?? ((v: number) => String(Math.round(v * 100)));
    const out = h('output', '', { text: fmt(c.get()) });
    const input = h('input', '', { type: 'range', min: c.min, max: c.max, step: c.step, value: c.get(), 'aria-label': c.label, 'data-ctl': c.id });
    input.addEventListener('input', () => { c.set(Number(input.value)); out.textContent = fmt(c.get()); });
    input.addEventListener('keydown', (e) => e.stopPropagation());
    return h('div', 'rf-range', {}, input, out);
  }
  if (c.kind === 'button') return opts([opt(c.text, () => c.press(), { short: SHORT[c.id], attrs: { 'data-ctl': c.id } })]);
  return null;
}
function gearRows(sections: GearSection[], redraw: () => void, stack = false): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const s of sections) {
    const sec = head(s.title);
    sec.id = `rf-sec-${s.id}`;
    out.push(sec);
    for (const c of s.controls) {
      const el = control(c, redraw);
      // a long explanation, or many choices: the words take the row's width and the choices sit under them
      const wide = stack || (c.note ?? '').length > 120 || (c.kind === 'choice' && c.options.reduce((n, o) => n + o.label.length + 4, 0) > 38);
      if (wide && el) { el.classList.add('under'); const r = row(`<h3>${esc(c.label)}</h3>${c.note ? `<p class="dim">${esc(c.note)}</p>` : ''}`); r.querySelector('.txt')!.appendChild(el); out.push(r); }
      else out.push(row(`<h3>${esc(c.label)}</h3>${c.note ? `<p class="dim">${esc(c.note)}</p>` : ''}`, { right: el }));
    }
  }
  return out;
}

// ------------------------------------------------------------------ the shell

const P = SOURCE.panels.map((p) => p.rect);   // the source's four panes: upper, large, side, the clear one under it
const F = SOURCE.frame.rect;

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
  private ringSvg!: SVGElement;
  private pillDepth!: Depth;
  private menuEl: HTMLElement | null = null;
  private filterText = '';
  private gNav: HTMLElement; private gAccount: HTMLElement; private gMain: HTMLElement; private gSide: HTMLElement; private gFoot: HTMLElement;
  private solo: HTMLElement; private soloBody: HTMLElement;
  private chosen: HTMLElement;
  private act: HTMLButtonElement;
  private actLabel: HTMLElement; private actIcon: HTMLElement; private ring: SVGRectElement;
  private hint: HTMLElement;
  private whoBtn: HTMLButtonElement;
  private title: HTMLElement;
  private back: HTMLButtonElement; private gear: HTMLButtonElement; private gearLens: HTMLElement;
  private frame: HTMLElement; private leadPane: HTMLElement; private feedPane: HTMLElement; private sidePane: HTMLElement;
  private lead: HTMLElement; private tools: HTMLElement; private pill: HTMLButtonElement; private go: HTMLButtonElement;
  private feed: HTMLElement;
  private sideTitle: HTMLElement; private tile: HTMLElement; private tileText: HTMLElement; private tileCustom: HTMLElement; private square: HTMLElement;
  private sideBody: HTMLElement; private moreLens: HTMLElement; private more: HTMLButtonElement; private foot: HTMLElement;
  private sideAt = 0;
  private scale = 1;
  private compact = false;
  private wantCraft = false;
  private ro: ResizeObserver | null = null;

  constructor(private api: ReferenceApi) {
    const el = this.el = h('div', 'rf');
    const art = this.art = h('div', 'rf-art');
    el.appendChild(art);
    const group = (cls: string): HTMLElement => { const g = h('div', `rf-group ${cls}`); art.appendChild(g); return g; };

    // ---- the navigation frame: the destinations and, at its foot, the one action
    const gNav = this.gNav = group('rf-g-nav');
    pane(gNav, 'nav', SOURCE.nav.rect, 'clear');
    const nav = h('nav', '', { 'aria-label': 'Tidewater' });
    this.chosen = h('span', 'rf-chosen', { 'data-glass': 'chosen', 'aria-hidden': 'true', hidden: true });
    gNav.append(this.chosen, nav);
    const mark = hit(nav, 'Tidewater: today', 53, 43, 70, 65);
    mark.appendChild(place(h('span', 'rf-ico', { html: GLYPHS.wave }), 9, 8, 50, 50));
    mark.addEventListener('click', () => this.goTo('today'));
    // The destinations: the source's quiet rows of a picture and a word, and nothing laid over the chosen one.
    // (Lekan, 2026-12-20: the two designs he likes least are both in this panel of the source, the wide blue lens on
    // the chosen row and the large blue action at its foot. Neither is drawn, in blue or as anything of the same
    // outline: a Hubs lens across the row was that outline again and is gone. The chosen row is said by the line under
    // its word and by aria-current. The source's own two stay in the code, switched off: TWITTER_NAV.)
    const list = h('div', 'rf-navlist', { role: 'group', 'aria-label': 'Destinations' });
    NAV.forEach((d, i) => {
      const b = h('button', 'rf-nav rf-on-clear', { type: 'button', 'aria-label': d.label, html: `<span class="lab">${esc(d.label)}</span>` });
      if (typeof d.glyph === 'string') b.appendChild(place(h('span', 'rf-ico', { html: GLYPHS[d.glyph] }), 21, 10, 28, 28));
      else glyph(b, [d.glyph[0], d.glyph[1], 47, 47], d.glyph[0] - SOURCE.navItems.x, 1);
      b.addEventListener('click', (e) => { e.stopPropagation(); this.goTo(d.id); });
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault(); e.stopPropagation();
        this.navBtns[(i + (e.key === 'ArrowDown' ? 1 : NAV.length - 1)) % NAV.length].focus();
      });
      this.navBtns.push(b);
      list.appendChild(b);
    });
    nav.appendChild(list);

    // ---- who you are (the source's account frame)
    const gAccount = this.gAccount = group('rf-g-account');
    pane(gAccount, 'account', SOURCE.account.rect, 'clear');
    const A = SOURCE.profile;
    gAccount.appendChild(place(h('span', 'rf-abs', { 'data-glass': 'profile', 'aria-hidden': 'true' }), A.centre[0] - A.radius[0], A.centre[1] - A.radius[1], A.radius[0] * 2, A.radius[1] * 2));
    this.whoBtn = h('button', 'rf-hit rf-who rf-on-clear', { type: 'button' });
    this.whoBtn.addEventListener('click', () => this.goTo('animals'));
    gAccount.appendChild(this.whoBtn);
    const more = hit(gAccount, 'Your body and the camera', 287, 908, 60, 58, [292, 920, 49, 34]);
    more.addEventListener('click', () => {
      const s = api.camera.state();
      if (api.camera.allowed && s.source === 'none') { this.env?.dismiss(); api.camera.want(); } else this.goTo('controls');
    });

    // ---- the main frame: its header is its own (where you are, the way back, settings); panes are set into it
    const gMain = this.gMain = group('rf-g-main');
    this.frame = pane(gMain, 'frame', F, 'clear');
    this.leadPane = pane(gMain, 'panel0', P[0]);
    this.feedPane = pane(gMain, 'panel1', P[1]);
    this.title = h('h1', 'rf-title rf-on-clear');
    // (the way back: the source's #post beside the gear. Pale where the composer has the page's action, ready where it is that action.)
    this.back = post('Back', () => this.fire(() => this.env?.dismiss()), { full: 'Back to the bay', attrs: { 'aria-keyshortcuts': 'Escape' } });
    this.back.classList.add('rf-back', 'rf-on-clear');
    // (the gear: its lens and its glyph are one piece inside the button, so a press moves glass and picture together)
    this.gear = hit(gMain, 'Settings', 1412, 41, 46, 45);
    this.gear.classList.add('rf-gear');
    this.gearLens = h('span', 'vis', { 'data-glass': 'gear', 'aria-hidden': 'true' });
    glyph(this.gearLens, [1415, 44, 40, 40], 2.3, 1.6);
    this.gear.appendChild(this.gearLens);
    gMain.append(this.title, this.back);
    this.gear.addEventListener('click', () => this.goTo(this.page === 'settings' ? (this.last === 'settings' ? 'today' : this.last) : 'settings'));
    this.lead = h('div', 'rf-lead');
    this.tools = h('div', 'rf-tools', { role: 'group' });
    // (the source's #audience and #post: 135 x 42 and 87 x 42, 14 apart. The selector is a real one, laid over the pill.)
    // Its glass, picture, caption and caret are one piece inside the button, so a press moves them together and the
    // place that is pressed keeps still. It opens the source's own menu (controls.js `open`, ui.css `.popover`).
    this.pill = h('button', 'rf-hit rf-pill', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', html: `<span class="vis" data-glass="pill"><span class="ico"></span><span class="cap"></span><span class="chev">${GLYPHS.chev}</span></span>` });
    this.pill.addEventListener('click', (e) => { e.stopPropagation(); if (this.menuEl) this.closeMenu(true); else this.openMenu(); });
    this.pillDepth = depth(this.pill, this.pill.querySelector('.vis') as HTMLElement, DEPTH, () => !!this.menuEl);
    // (a press anywhere else puts the menu away, as the source's does)
    el.addEventListener('pointerdown', (e) => { if (this.menuEl && e.target instanceof Node && !this.menuEl.contains(e.target) && !this.pill.contains(e.target)) this.closeMenu(false); }, true);
    this.go = post('', () => this.fire(this.spec?.go?.run), { ready: true });
    this.go.classList.add('rf-go');
    this.feed = h('section', 'rf-feed', { tabindex: '0', 'aria-label': 'This page' });
    gMain.append(this.lead, this.tools, this.pill, this.go, this.feed);

    // ---- the side pane: a heading, at most one feature set into it as a tile (a picture set into that), and its own rows
    const gSide = this.gSide = h('aside', 'rf-group rf-g-side', { 'aria-label': 'Beside it' });
    gMain.appendChild(gSide);
    this.sidePane = pane(gSide, 'panel2', P[2]);
    this.sideTitle = h('div', 'rf-side-title');
    this.tile = h('div', 'rf-tile', { 'data-glass': 'tile', 'aria-hidden': 'true' });
    this.square = h('div', 'rf-square', { 'data-glass': 'square', 'aria-hidden': 'true' });
    this.tileText = h('div', 'rf-tile-text');
    this.tileCustom = h('div', 'rf-tile-custom');
    this.sideBody = h('div', 'rf-side');
    this.moreLens = h('span', 'rf-abs', { 'data-glass': 'lens', 'aria-hidden': 'true' });
    gSide.append(this.sideTitle, this.tile, this.square, this.tileText, this.tileCustom, this.sideBody, this.moreLens);
    this.more = hit(gSide, 'More', 1402, 775, 38, 37, [1405, 781, 32, 25]);
    this.more.classList.add('rf-more');
    this.more.addEventListener('click', () => { this.sideAt += this.perSide; this.drawSide(); });

    // ---- the clear pane under it
    const gFoot = this.gFoot = group('rf-g-foot');
    gMain.appendChild(gFoot);
    pane(gFoot, 'panel3', P[3]);
    this.foot = h('div', 'rf-foot rf-on-clear');
    gFoot.appendChild(this.foot);

    // ---- one standalone pane, for a card that is a single thing to read and answer
    this.solo = h('div', 'rf-solo', { 'data-glass': 'panel0' });
    this.soloBody = h('div', 'rf-solo-in');
    this.solo.appendChild(this.soloBody);
    art.appendChild(this.solo);

    // ---- the one action (the source's Compose): on the navigation frame, in a frame's foot, or a standalone pane's own button
    this.act = h('button', 'rf-act', { type: 'button' });
    this.actIcon = h('span', 'rf-ico');
    this.actLabel = h('span', 'lab');
    this.act.insertAdjacentHTML('beforeend', '<svg class="ba-hold" preserveAspectRatio="none" aria-hidden="true"><rect x="1.5" y="1.5" rx="36" pathLength="100" stroke-dasharray="0 100"/></svg>');
    this.ringSvg = this.act.querySelector('.ba-hold') as SVGElement;
    this.ring = this.ringSvg.querySelector('rect') as SVGRectElement;
    this.act.addEventListener('click', (e) => { e.stopPropagation(); this.fire(this.spec?.primary.run); });
    this.hint = h('div', 'rf-hint rf-on-clear', { text: 'or raise both arms' });
    art.append(this.act, this.hint);

    // (a press on the open water around the panes goes nowhere: nothing of the game is under the pointer while this is open)
    for (const t of ['pointerdown', 'mousedown', 'mousemove', 'wheel', 'touchstart', 'touchmove', 'contextmenu'] as const) el.addEventListener(t, (e) => e.stopPropagation());
    // (a window that crosses the width at which the side column is put away is drawn again: what the column carried moves into the large pane)
    if (typeof ResizeObserver === 'function') { this.ro = new ResizeObserver(() => { if (!this.spec || !this.env) return; const was = this.compact; this.layout(this.spec); if (was !== this.compact) this.refresh(false); }); this.ro.observe(el); }
  }

  /** CSS pixels for one unit of the artboard: the glass is drawn at this scale while the shell is open */
  unit(): number { return this.scale; }
  get isOpen(): boolean { return !!this.env; }
  get current(): RefPage { return this.page; }
  /** which panes the open page is made of (for a check to read) */
  get composition(): Comp | null { return this.spec ? { ...this.spec.comp, side: this.spec.comp.side && !this.compact, foot: this.spec.comp.foot && !this.compact } : null; }
  private get perSide(): number { return this.spec && this.spec.side && (this.spec.side.tile || this.spec.side.block) ? 3 : 5; }

  /** place every pane for this page's composition, and fit what it uses of the artboard into the window */
  private layout(s: PageSpec): void {
    const c = s.comp;
    const W = this.el.clientWidth || window.innerWidth, H = this.el.clientHeight || window.innerHeight;
    // what of the artboard this composition uses; a window too narrow for it loses the side column, not its legibility
    const left = c.solo || c.nav ? 0 : F[0] - 28;
    const fullRight = c.solo || c.nav ? ART.w : F[2] + 28;
    this.compact = !c.solo && W / H < 0.833 * (fullRight - left) / ART.h;
    this.el.classList.toggle('compact', this.compact);
    const side = c.side && !this.compact, foot = c.foot && side;
    const frameRight = this.compact ? P[1][2] + 15 : F[2];
    const right = c.solo ? ART.w : frameRight + (c.nav && !this.compact ? ART.w - F[2] : 28);
    const sc = this.scale = Math.min(W / (right - left), H / ART.h);
    this.art.style.transform = `translate(${((W - (right - left) * sc) / 2 - left * sc).toFixed(2)}px, ${((H - ART.h * sc) / 2).toFixed(2)}px) scale(${sc.toFixed(5)})`;
    this.art.style.setProperty('--rf-k', this.api.large() ? '1.2' : '1');

    this.gNav.hidden = c.solo || !c.nav;
    this.gAccount.hidden = c.solo || !c.account;
    this.gMain.hidden = c.solo;
    this.solo.hidden = !c.solo;
    this.gSide.hidden = !side;
    this.gFoot.hidden = !foot;

    // ---- the one action: the composer's small button (Today, the end of a session), a standalone pane's own button,
    // the way back elsewhere. (With TWITTER_NAV the source's large blue lens at the navigation's foot is used instead.)
    const lens = SOURCE.post;
    this.hint.hidden = true;
    if (c.solo) {
      this.act.hidden = false;
      this.act.removeAttribute('style');
      if (this.act.parentElement !== this.solo) this.solo.appendChild(this.act);
    } else if (TWITTER_NAV && c.nav) {
      this.act.hidden = false;
      this.act.setAttribute('data-glass', 'action');
      if (this.act.parentElement !== this.art) this.art.append(this.act);
      place(this.act, lens.centre[0] - lens.radius[0], lens.centre[1] - lens.radius[1], lens.radius[0] * 2, lens.radius[1] * 2);
    } else this.act.hidden = true;
    const primary = c.solo || (TWITTER_NAV && c.nav) ? this.act : s.go ? this.go : this.back;
    for (const e of [this.act, this.go, this.back]) { if (e === primary) e.setAttribute('data-primary', ''); else e.removeAttribute('data-primary'); }
    // the way back in the header: there unless the composer's own action is already it; in its ready state when it is the page's one action
    this.back.hidden = c.solo || (TWITTER_NAV && c.nav) || (!!s.go && !s.backToo);
    this.back.classList.toggle('ready', primary === this.back);
    (this.back.querySelector('.cap') as HTMLElement).classList.toggle('ready', primary === this.back);
    if (this.ringSvg.parentElement !== primary) primary.appendChild(this.ringSvg);
    if (c.solo) return;

    // ---- the frame and its header
    this.frame.style.width = `${frameRight - F[0]}px`;
    this.gear.style.left = `${frameRight - 73.21}px`;
    this.back.style.left = `${frameRight - 73.21 - 14 - 87}px`;

    // ---- the panes set into it: each present only when this page gives it something of its own
    const x1 = side ? P[1][2] : this.compact ? P[1][2] : P[2][2];
    const bottom = P[1][3];
    const top = c.lead ? P[1][1] : P[0][1];
    this.leadPane.hidden = this.lead.hidden = this.tools.hidden = !c.lead;
    if (c.lead) {
      place(this.leadPane, P[0][0], P[0][1], x1 - P[0][0], P[0][3] - P[0][1]);
      place(this.lead, P[0][0] + 13.1, P[0][1] + 9, x1 - P[0][0] - 26.2, (s.tools && s.tools.length) || s.pill || s.go ? 84 : 142);
      // the pair sits at the pane's right as in the source, at the source's own sizes (135 x 42 and 87 x 42, 14 apart):
      // a word is chosen to fit the button, never the button widened for a word (a long name is cut with an ellipsis
      // in the pill and read whole in its menu)
      const goW = s.go ? 87 : 0;
      const pillW = s.pill ? 135 : 0;
      const goX = x1 - 22.93 - goW, pillX = (s.go ? goX - 14 : x1 - 22.93) - pillW;
      Object.assign(this.go.style, { left: `${goX}px`, width: `${goW}px` });
      Object.assign(this.pill.style, { left: `${pillX}px`, width: `${pillW}px` });
      this.tools.style.left = `${P[0][0] + 13.1}px`;
      this.tools.style.width = `${(s.pill ? pillX : s.go ? goX : x1 - 10) - 14 - (P[0][0] + 13.1)}px`;
    }
    this.pill.hidden = !c.lead || !s.pill; this.go.hidden = !c.lead || !s.go;
    place(this.feedPane, P[1][0], top, x1 - P[1][0], bottom - top);
    place(this.feed, P[1][0] - 0.8, top, x1 - P[1][0] + 1.6, bottom - top);
    if (side) {
      const sb = foot ? P[2][3] : P[3][3];
      place(this.sidePane, P[2][0], P[2][1], P[2][2] - P[2][0], sb - P[2][1]);
      const sd = s.side!;
      this.sideTitle.hidden = !sd.title;
      const t = sd.tile ?? null;
      const ty = sd.title ? SOURCE.tile.rect[1] : P[2][1] + 21.5, th = t ? (t.height ?? SOURCE.tile.rect[3] - SOURCE.tile.rect[1]) : 0;
      this.tile.hidden = !t; this.tileText.hidden = !t || !!t.custom; this.tileCustom.hidden = !t || !t.custom; this.square.hidden = !t || !!t.custom || !t.pic;
      if (t) {
        place(this.tile, SOURCE.tile.rect[0], ty, SOURCE.tile.rect[2] - SOURCE.tile.rect[0], th);
        place(this.square, SOURCE.square.rect[0], ty + 12.95, SOURCE.square.rect[2] - SOURCE.square.rect[0], SOURCE.square.rect[3] - SOURCE.square.rect[1]);
        place(this.tileText, t.pic ? 1260 : SOURCE.tile.rect[0] + 22, ty + 12, t.pic ? 172 : 268, th - 24);
        place(this.tileCustom, SOURCE.tile.rect[0] + 10, ty + 10, SOURCE.tile.rect[2] - SOURCE.tile.rect[0] - 20, th - 20);
      }
      const by = t ? ty + th + 13 : sd.title ? P[2][1] + 62 : P[2][1] + 14;
      const many = sd.items.length > this.perSide;
      place(this.sideBody, P[2][0] + 8.5, by, P[2][2] - P[2][0] - 17, sb - by - (many ? 62 : 12));
      this.moreLens.hidden = this.more.hidden = !many;
      if (many) { place(this.moreLens, 1402.99, sb - 57.42, SOURCE.down.radius[0] * 2, SOURCE.down.radius[1] * 2); this.more.style.top = `${sb - 58.14}px`; }
    }
  }

  /** the view of a card (cards.ts mounts it; the same element every time, so nothing blinks between pages) */
  view(card: CardData, env: CardEnv): CardView {
    this.card = card; this.env = env;
    this.shown++;
    const was = this.page;
    this.page = this.pageOf(card);
    if (was !== this.page) this.filterText = '';
    if (this.page !== 'settings' && this.page !== 'ending' && this.page !== 'notice' && this.page !== 'credits' && this.page !== 'plain') this.last = this.page;
    this.hold.reset();
    this.sideAt = 0;
    this.render();
    return {
      el: this.el, layout: 'shell', label: this.spec ? this.spec.title : 'Tidewater',
      frame: (dt, arms) => this.tick(dt, arms),
      key: (e) => {
        if (this.menuEl) {
          // the open menu's keys: Esc puts it away and gives the focus back to its button; the arrows walk its choices
          if (e.key === 'Escape') { this.closeMenu(true); return true; }
          if (e.target instanceof Node && this.menuEl.contains(e.target) && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End')) {
            const all = Array.from(this.menuEl.querySelectorAll('button')) as HTMLElement[], i = all.indexOf(document.activeElement as HTMLElement);
            const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
            all[to]?.focus({ preventScroll: true }); all[to]?.scrollIntoView({ block: 'nearest' });
            return true;
          }
          if (e.target instanceof Node && this.menuEl.contains(e.target)) return false;
        }
        if (e.key === 'Escape' && this.filterText && this.spec?.filter) { this.filterText = ''; const i = this.lead.querySelector('input'); if (i) (i as HTMLInputElement).value = ''; this.applyFilter(); return true; }
        if ((e.target as HTMLElement | null)?.tagName === 'INPUT' || (e.target as HTMLElement | null)?.tagName === 'SELECT') return false;
        return this.spec?.key ? this.spec.key(e) : false;
      },
      primary: () => (this.el.querySelector('[data-primary]') as HTMLButtonElement | null) ?? this.back,
      dispose: () => { this.closeMenu(false); this.env = null; },
    };
  }

  private pageOf(card: CardData): RefPage {
    if (card.kind === 'today') return 'today';
    if (card.kind === 'log' || card.kind === 'guide') return 'log';
    if (card.kind === 'ending') return 'ending';
    if (card.kind === 'notice') return 'notice';
    if (card.kind === 'credits') return 'credits';
    if (card.kind === 'menu') {
      const p = ((card.data ?? {}) as { page?: MenuPage }).page ?? 'menu';
      if (p === 'bodies') return this.wantCraft ? 'craft' : 'animals';
      if (p === 'help') return 'help';
      if (p === 'keys') return 'controls';
      if (p === 'gear') return 'settings';
      return 'today';
    }
    return 'plain';
  }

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
    if (i >= 0 && !this.gNav.hidden) this.navBtns[i].focus({ preventScroll: true });
    else if (p === 'settings') this.gear.focus({ preventScroll: true });
  }

  /** draw the page again in place (a setting changed something it shows) */
  refresh(keepFocus = true): void {
    if (!this.env || !this.card) return;
    const a = document.activeElement as HTMLElement | null;
    const ctl = keepFocus && a ? (a.closest('[data-ctl]') as HTMLElement | null) : null;
    const key = ctl ? ctl.dataset.ctl : null, v = a ? a.dataset.v : undefined;
    const top = this.feed.scrollTop, sideTop = this.sideBody.scrollTop;
    this.render();
    this.feed.scrollTop = top; this.sideBody.scrollTop = sideTop;
    if (key) {
      const again = this.art.querySelector(`[data-ctl="${key}"]`) as HTMLElement | null;
      const target = again ? ((v !== undefined ? again.querySelector(`[data-v="${v}"]`) : null) ?? (again.matches('button, input') ? again : again.querySelector('button, input'))) as HTMLElement | null : null;
      target?.focus({ preventScroll: true });
    }
  }
  /** put the focus on a control of the page (after a change of style, on the choice that changed it) */
  focusControl(id: string): boolean {
    const el = this.art.querySelector(`[data-ctl="${id}"]`) as HTMLElement | null;
    const t = el ? ((el.querySelector('[aria-pressed="true"]') ?? (el.matches('button, input') ? el : el.querySelector('button, input'))) as HTMLElement | null) : null;
    if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); }
    return !!t;
  }

  /** the pill's menu: the source's popover, under the pill. Its choices are real buttons; one is marked as the present one. */
  private openMenu(): void {
    const p = this.spec?.pill;
    if (!p || this.menuEl) return;
    const pop = h('section', 'rf-pop', { role: 'dialog', id: 'rf-pop', 'aria-labelledby': 'rf-pop-title' });
    const head = h('header');
    const shut = h('button', 'rf-pop-x', { type: 'button', 'aria-label': 'Close', text: '\u00d7' });
    shut.addEventListener('click', (e) => { e.stopPropagation(); this.closeMenu(true); });
    head.append(h('h2', '', { id: 'rf-pop-title', text: p.title }), shut);
    const body = h('div', 'rf-pop-body');
    for (const g of p.groups) {
      if (!g.options.length) continue;
      body.appendChild(h('h3', '', { text: g.label }));
      for (const o of g.options) {
        const b = h('button', 'rf-opt', { type: 'button', 'data-v': o.value, 'aria-pressed': String(o.value === p.value), text: o.label });
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          this.closeMenu(true);
          if (o.value === p.value) return;
          p.choose(o.value);
          // (the page is drawn again for what you now are, and a page newly drawn puts the focus on its one action: the
          // choice was made from the pill, so the focus goes back to the pill, as it does when its menu is put away)
          window.setTimeout(() => { const a = document.activeElement; if (this.env && !this.pill.hidden && (!a || a === document.body || a === this.go || !this.el.contains(a))) this.pill.focus({ preventScroll: true }); }, 90);
        });
        body.appendChild(b);
      }
    }
    pop.append(head, body);
    const px = parseFloat(this.pill.style.left) || 835, pw = parseFloat(this.pill.style.width) || 135;
    const top = 194 + 42 + 9;
    Object.assign(pop.style, { left: `${Math.max(P[0][0] + 8, px + pw - 290)}px`, top: `${top}px`, maxHeight: `${ART.h - top - 40}px` });
    this.gMain.appendChild(pop);
    this.menuEl = pop;
    this.pill.setAttribute('aria-expanded', 'true'); this.pill.setAttribute('aria-controls', 'rf-pop');
    const first = (body.querySelector('[aria-pressed="true"]') ?? body.querySelector('button')) as HTMLElement | null;
    first?.focus({ preventScroll: true }); first?.scrollIntoView({ block: 'nearest' });
    this.pillDepth.sync();
  }
  private closeMenu(restore: boolean): void {
    const pop = this.menuEl;
    if (!pop) return;
    this.menuEl = null;
    pop.remove();
    this.pill.setAttribute('aria-expanded', 'false'); this.pill.removeAttribute('aria-controls');
    if (restore && this.pill.isConnected && !this.pill.hidden) this.pill.focus({ preventScroll: true });
    this.pillDepth.sync();
  }
  get menuOpen(): boolean { return !!this.menuEl; }

  private render(): void {
    const s = this.spec = this.build();
    const c = s.comp;
    if (this.menuEl && !s.pill) this.closeMenu(false);
    // the one action of a standalone pane: the source's #post in its ready state when its word fits, else the source's
    // form button (button.primary). (With TWITTER_NAV: the source's large blue action, its picture and its word.)
    this.act.setAttribute('aria-label', s.primary.label);
    if (TWITTER_NAV && c.nav) {
      this.act.className = 'rf-act rf-on-clear twitter';
      this.actIcon.innerHTML = GLYPHS[s.primary.icon] ?? GLYPHS.play;
      this.actLabel.textContent = s.primary.label;
      this.act.replaceChildren(this.actIcon, this.actLabel, this.ringSvg);
    } else if (!c.solo) {
      if (this.act.matches('.solo')) { const plain = h('button', 'rf-act', { type: 'button', hidden: true }); this.act.replaceWith(plain); this.act = plain; }
      this.act.className = 'rf-act';
    } else {
      // The source's small #post in its ready state: with the action's own word when it fits, or with a concise verb for an
      // action whose meaning its id gives (the full words stay its name). Words that cannot be shortened without hiding
      // what the action is take the Hubs capsule, whole. (Never the source's long blue form button: it is the large
      // blue action of the left panel again.)
      const word = fits(s.primary.label) ? s.primary.label : s.primary.short && fits(s.primary.short) ? s.primary.short : null;
      const old = this.act;
      const b = word
        ? post(word, () => this.fire(this.spec?.primary.run), { ready: true, full: s.primary.label })
        : hubsButton(s.primary.label, () => this.fire(this.spec?.primary.run));
      b.classList.add('rf-act', 'solo');
      b.appendChild(this.ringSvg);
      this.act = b;
      if (old.isConnected) old.replaceWith(b); else old.remove();
    }
    this.hint.hidden = !this.api.menu.bodyLive();
    if (c.solo) {
      this.soloBody.replaceChildren(h('h2', '', { text: s.title }), ...(s.lead && s.lead.p ? [h('p', 'sub', { text: s.lead.p })] : []), ...s.rows);
      this.layout(s);
      return;
    }
    // navigation: the chosen destination is marked on its own row (none while Settings or a card of its own is open)
    NAV.forEach((_, i) => { if (s.nav === i) this.navBtns[i].setAttribute('aria-current', 'page'); else this.navBtns[i].removeAttribute('aria-current'); });
    if (TWITTER_NAV && s.nav !== null) {
      const Hm = SOURCE.home, y = SOURCE.navItems.y + s.nav * SOURCE.navItems.pitch + SOURCE.navItems.h / 2;
      place(this.chosen, Hm.centre[0] - Hm.radius[0], y - Hm.radius[1], Hm.radius[0] * 2, Hm.radius[1] * 2);
      this.chosen.hidden = false;
    } else this.chosen.hidden = true;
    this.gear.setAttribute('aria-pressed', String(this.page === 'settings'));
    // who you are
    if (c.account) {
      const who = this.api.menu.who(), cam = this.api.camera.state();
      const body = cam.source === 'none' ? 'Keys and pointer' : cam.phase === 'ready' ? 'Your body is playing' : 'Finding you…';
      this.whoBtn.setAttribute('aria-label', `You are the ${who.name}. Be something else`);
      this.whoBtn.innerHTML = `<span class="pic">${dotSvg(dotForBody(who.id, who.kind))}</span><span class="n">${esc(who.name)}</span><span class="s">${esc(body)}</span>`;
    }
    // header
    const sub = [s.sub, this.api.menu.bodyLive() && s.go ? 'or raise both arms' : ''].filter(Boolean).join(' · ');
    this.title.innerHTML = `<span>${esc(s.title)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}`;
    // upper pane
    if (c.lead && s.lead) {
      // the source's #composer: its airy text area. Here it says where things stand, or takes what is typed to narrow the list.
      const box = h('div', 'rf-composer');
      if (s.filter) {
        const input = h('input', '', { type: 'search', placeholder: s.filter.placeholder, 'aria-label': s.filter.placeholder, autocomplete: 'off', spellcheck: 'false', value: this.filterText });
        const clear = h('button', 'rf-clear', { type: 'button', 'aria-label': 'Clear', text: '\u00d7' });
        input.addEventListener('input', () => { this.filterText = input.value; this.applyFilter(); });
        clear.addEventListener('click', (e) => { e.stopPropagation(); this.filterText = input.value = ''; this.applyFilter(); input.focus(); });
        box.classList.add('typing');
        box.dataset.glass = 'well';
        depth(box, box, WELL);
        box.append(input, clear);
        if (s.lead.h) box.appendChild(h('p', 'status', { text: s.lead.p ? `${s.lead.h}. ${s.lead.p}` : s.lead.h }));
      } else box.append(h('h2', '', { text: s.lead.h }), ...(s.lead.p ? [h('p', '', { text: s.lead.p })] : []), ...(s.lead.extra ? [s.lead.extra] : []));
      this.lead.replaceChildren(box);
      this.tools.replaceChildren(...(s.tools ?? []));
      if (s.pill) {
        (this.pill.querySelector('.cap') as HTMLElement).textContent = s.pill.text;
        (this.pill.querySelector('.ico') as HTMLElement).innerHTML = GLYPHS[s.pill.icon ?? ''] ?? '';
        this.pill.classList.toggle('bare', !GLYPHS[s.pill.icon ?? '']);
        this.pill.setAttribute('aria-label', `${s.pill.title}: ${s.pill.text}`);
      }
      if (s.go) { (this.go.querySelector('.cap') as HTMLElement).textContent = s.go.text; this.go.setAttribute('aria-label', s.go.full ?? s.go.text); }
    }
    // large pane (in a window too narrow for the side column, what that column and the pane under it carry is here instead: nothing is lost)
    this.layout(s);
    this.feed.replaceChildren(...s.rows, ...(this.compact ? this.folded(s) : []));
    this.feed.setAttribute('aria-label', s.title);
    this.feed.scrollTop = 0;
    if (s.filter) this.applyFilter();
    // side
    if (c.side && s.side) {
      const sd = s.side;
      this.sideTitle.textContent = sd.title;
      if (sd.tile) {
        this.square.innerHTML = sd.tile.pic ?? '';
        this.tileText.innerHTML = `${sd.tile.big ? `<i>${esc(sd.tile.big)}</i>` : ''}<b>${esc(sd.tile.title)}</b><span>${esc(sd.tile.text)}</span>`;
        this.tileCustom.replaceChildren(...(sd.tile.custom ? [sd.tile.custom] : []));
      }
    }
    if (c.foot && !this.compact) this.foot.replaceChildren(...(s.foot ?? []).map((f) => (typeof f === 'string' ? h('span', '', { text: f }) : f)));
    if (c.side && s.side && !this.compact) this.drawSide();
  }

  /** typing in the upper pane's field narrows the rows of the large pane to those that hold the words */
  private applyFilter(): void {
    const q = this.filterText.trim().toLowerCase();
    let shown = 0;
    for (const r of Array.from(this.feed.children) as HTMLElement[]) {
      if (r.classList.contains('rf-none')) { r.remove(); continue; }
      const isHead = r.classList.contains('rf-head');
      const hit = !q || (!isHead && (r.textContent ?? '').toLowerCase().includes(q));
      r.hidden = !hit || (isHead && !!q);
      if (hit && !isHead) shown++;
    }
    if (q && !shown) this.feed.appendChild(h('div', 'rf-row rf-none', { html: `<p class="dim">Nothing here holds "${esc(this.filterText.trim())}". Esc clears it.</p>` }));
    this.lead.querySelector('.rf-clear')?.toggleAttribute('hidden', !this.filterText);
  }

  /** the side pane's and the clear pane's content as rows of the large pane */
  private folded(s: PageSpec): HTMLElement[] {
    const out: HTMLElement[] = [];
    const sd = s.comp.side ? s.side : null;
    if (sd) {
      if (sd.title) out.push(head(sd.title));
      if (sd.tile && sd.tile.custom) { const r = row(''); r.querySelector('.txt')!.appendChild(sd.tile.custom); out.push(r); }
      else if (sd.tile) out.push(row(`<h3>${sd.tile.big ? `${esc(sd.tile.big)} ` : ''}${esc(sd.tile.title)}</h3><p class="dim">${esc(sd.tile.text)}</p>`, { av: sd.tile.pic ?? '' }));
      if (sd.block && sd.block.classList.contains('rf-side-rows')) out.push(...(Array.from(sd.block.children) as HTMLElement[]));
      else if (sd.block) { const r = h('div', 'rf-row'); r.appendChild(sd.block); out.push(r); }
      for (const it of sd.items) out.push(row(`<h3>${esc(it.b)}</h3><p>${esc(it.t)}</p>`, { right: it.run ? opts([opt('Open', it.run)]) : null }));
    }
    if (s.comp.foot && s.foot) { const r = h('div', 'rf-row'); for (const f of s.foot) r.appendChild(typeof f === 'string' ? h('p', '', { text: f }) : f); out.push(r); }
    return out;
  }

  private drawSide(): void {
    const s = this.spec;
    if (!s || !s.side) return;
    const items = s.side.items, per = this.perSide;
    if (this.sideAt >= items.length) this.sideAt = 0;
    const show = items.slice(this.sideAt, this.sideAt + per);
    this.sideBody.replaceChildren(...(s.side.block ? [s.side.block] : []), ...show.map((it) => {
      const el = h('div', 'it', { html: `<b>${esc(it.b)}</b><span>${esc(it.t)}</span>` });
      if (it.run) { const b = hit(el, it.b, 0, 0, 45, 38, [1406, 340, 34, 18]); b.style.left = 'auto'; const g = b.querySelector('.rf-g') as HTMLElement; g.style.left = '5px'; g.style.top = '10px'; b.addEventListener('click', it.run); }
      return el;
    }));
  }

  /** the page's one action, from whichever input: a press and a held pose together, or a double press, are one */
  private firedAt = -1e9;
  private firedIn = -1;
  private shown = 0;
  private fire(run: (() => void) | undefined): void {
    const now = performance.now();
    // (the same card, within six tenths of a second: the same press. A card shown since then is another matter.)
    if (!run || (this.firedIn === this.shown && now - this.firedAt < 600)) return;
    this.firedAt = now; this.firedIn = this.shown;
    run();
  }

  /** once a frame while open: both arms raised and held presses the one action */
  private tick(dt: number, arms: { raised: number; confidence: number } | null): void {
    const live = this.api.menu.bodyLive();
    const fired = this.hold.update(dt, live && arms ? arms.raised : null, arms ? arms.confidence : 0);
    const p = this.hold.progress;
    this.ring.setAttribute('stroke-dasharray', `${(p * 100).toFixed(1)} 100`);
    this.ringSvg.classList.toggle('is-on', p > 0.02);
    if (fired) this.fire(this.spec?.primary.run);
  }

  // ------------------------------------------------------------------ the pages: what each is made of, and what each pane carries

  private build(): PageSpec {
    const api = this.api, m = api.menu, env = this.env!, card = this.card!;
    const who = m.who();
    const verb = who.kind === 'fly' || who.kind === 'bird' ? 'Fly' : who.kind === 'row' ? 'Row' : 'Swim';
    const resume = { label: 'Back to the bay', icon: 'play', run: () => env.dismiss() };
    const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
    /** "This week": a heading, the week's figure as the feature with the next mark's picture set into it, the bar and the marks on the pane */
    const week = (t: TideCardModel, extra: { b: string; t: string }[] = []): SideSpec => {
      const next = t.marks.find((k) => !k.reached) ?? t.marks[t.marks.length - 1];
      return {
        title: 'This week',
        tile: { pic: next.id === 'lighthouse' ? dotSvg('lighthouse') : next.id === 'harbour' ? dotSvg('harbour') : dotSvg(dotForEntry('mark')), big: String(t.minutes), title: 'active minutes', text: t.weeks > 1 ? `${t.weeks} weeks kept` : t.kept ? 'The tide is in' : 'this week' },
        block: tideBar(t, { big: false, days: true, words: true }),
        items: [...extra, ...t.marks.map((k) => ({ b: `${k.minutes} minutes: ${k.label}`, t: k.reached ? 'Reached this week.' : 'Still ahead. Nothing is lost by leaving it.' }))],
      };
    };

    switch (this.page) {
      // ---- Today: the whole of the source's arrangement. Navigation, who you are, today's current in the upper pane,
      // what there is to do in the large one, this week beside it, the camera under that.
      case 'today': {
        const d = card.kind === 'today' && card.data ? (card.data as TodayCardData) : api.today();
        const t = d.model;
        const start = (): void => { if (card.kind === 'today') env.act('start', {}); else env.dismiss(); };
        const camera = (): void => { if (card.kind === 'today') env.act('camera', {}); else { env.dismiss(); api.camera.want(); } };
        const rows: HTMLElement[] = [];
        rows.push(row(`<h3>You are the ${esc(d.who.name.toLowerCase())}</h3><p class="dim">${d.canChoose ? 'Be any animal or take any craft, whenever you like. Nothing has to be earned first.' : 'The dolphin is here in every build.'}</p>`, {
          av: dotSvg(dotForBody(d.who.id, d.who.kind)), right: d.canChoose ? opts([opt('Be something else', () => this.goTo(d.who.kind === 'fly' || d.who.kind === 'row' ? 'craft' : 'animals'), { short: 'Change', attrs: { 'data-act': 'bodies' } })]) : null,
        }));
        if (t.logLine || t.next) rows.push(row(`<h3>The log</h3><p>${esc(t.logLine || t.next)}</p>${t.logLine && t.next ? `<p class="dim">${esc(t.next)}</p>` : ''}`, { av: dotSvg(dotForEntry('place')), right: opts([opt('Open the log', () => this.goTo('log'), { short: 'Open' })]) }));
        const acts = m.actions().filter(([, a]) => a.visible !== false);
        if (acts.length) rows.push(row('<h3>In the bay now</h3><p class="dim">What the bay offers this minute.</p>', { right: opts(acts.map(([id, a]) => opt(id === 'finish' ? 'Finish, and see what you did' : a.pressed ? `${a.label} \u2713` : a.label, () => { env.dismiss(); a.onPress(); }, { ...(id === 'finish' ? { short: 'Finish' } : {}), ...(a.pressed !== undefined ? { pressed: a.pressed } : {}), attrs: { 'data-act': id } }))) }));
        if (t.coming) rows.push(row(`<p class="dim">${esc(t.coming)}</p>`));
        const moods = t.moods;
        if (t.hasCurrent && moods.length > 1) rows.unshift(row(`<h3>How lively</h3>${t.offer ? `<p class="dim">A ${esc(t.offer)} current is on offer today, only if you want it.</p>` : ''}`, {
          right: hubsGroup({ id: 'mood', label: 'How lively', options: moods.map((x) => ({ value: x, label: cap(x) })), get: () => t.mood, set: (v) => { d.setMood(v); m.openToday(); } }).el,
        }));
        const bodies = m.bodies();
        const craft = (b: { kind: string }): boolean => b.kind === 'fly' || b.kind === 'row';
        // (opened from the bay with Esc it is a pause: the action says Resume)
        const word = card.kind === 'today' ? verb : 'Resume';
        return {
          comp: comp({ account: true, lead: true, side: true, foot: d.camera }),
          nav: 0, title: 'Today', sub: /^\d{4}-\d\d-\d\d$/.test(t.date) ? dayWords(t.date) : t.date,
          // (a lens's labels are one size of type, as Hubs' are: how long each is, is said in the line above for the one chosen, and to a screen reader for each)
          lead: { h: t.hasCurrent ? 'Today\'s current' : t.welcomeBack ? 'Welcome back to the bay' : 'The bay', p: t.hasCurrent && t.conditions ? `${t.conditions} \u00b7 ${(t.lengths.find((l) => l.id === t.length) ?? t.lengths[0]).minutes} minutes` : t.tide.words },
          tools: t.hasCurrent ? [hubsGroup({ id: 'length', label: 'How long', options: t.lengths.map((l) => ({ value: l.id, label: cap(l.id), sub: `${l.minutes} minutes` })), get: () => t.length, set: (v) => { d.setLength(v); m.openToday(); } }).el] : [],
          pill: { title: 'What to be', text: d.who.name, icon: craft(d.who) ? 'plane' : 'animal', value: d.who.id, groups: [{ label: 'Animals', options: bodies.filter((b) => !craft(b)).map((b) => ({ value: b.id, label: b.name })) }, { label: 'Aircraft and boats', options: bodies.filter(craft).map((b) => ({ value: b.id, label: b.name })) }], choose: (id) => { m.chooseBody(id); m.openToday(); } },
          go: { text: word, run: start }, backToo: card.kind === 'today', rows, side: week(t.tide),
          foot: d.bodyLive ? ['Your body is playing. The camera picture stays on this computer: nothing of it is sent or kept.']
            : [h('span', '', { text: 'Play with your body: the game follows your shoulders, your kick and your arms. The picture stays on this computer.' }), opts([opt('Turn the camera on', camera, { short: 'Turn on' })], 'left')],
          primary: { label: word, icon: 'play', run: start },
        };
      }
      // ---- What to be: the navigation and the frame; the list in one pane, who you are now as the feature beside it
      case 'animals': case 'craft': {
        const all = m.bodies();
        const isCraft = (b: { kind: string }): boolean => b.kind === 'fly' || b.kind === 'row';
        const list = all.filter((b) => (this.page === 'craft' ? isCraft(b) : !isCraft(b)));
        const now = all.find((b) => b.current) ?? null;
        // (each row says what it is; the one you are says so in words and needs no button, the others take the source's #post)
        const rows: HTMLElement[] = list.map((b) => {
          const r = row(`<h3>${esc(b.name)}${b.current ? '<span class="meta">you, now</span>' : ''}</h3><p>${esc(b.line)}</p>`, {
            av: dotSvg(dotForBody(b.id, b.kind)),
            right: b.current ? null : opts([opt(`Be the ${b.name.toLowerCase()}`, () => { m.chooseBody(b.id); m.go('bodies'); }, { short: 'Be it', attrs: { 'data-be': b.id } })]),
          });
          r.dataset.body = b.id; r.dataset.current = String(!!b.current);
          return r;
        });
        if (!list.length) rows.push(row(this.page === 'craft' ? '<h3>No aircraft or boats in this build</h3><p class="dim">The seaplanes and the rowing boat arrive with their own parts of the game. The dolphin is always here.</p>' : '<h3>No other animals in this build</h3>'));
        rows.push(row('<p class="dim">Choose anything here at any time. Nothing has to be earned, and no exercise is asked for first.</p>'));
        return {
          comp: comp({ lead: true, side: true }),
          nav: this.page === 'craft' ? 2 : 1, title: this.page === 'craft' ? 'Aircraft and boats' : 'Animals', sub: 'What to be',
          lead: { h: '' }, filter: { placeholder: this.page === 'craft' ? 'Find an aircraft or a boat' : 'Find an animal' },
          // (the composer's pair, as on Today: what you are, in the dropdown, and the page's one action beside it)
          pill: { title: 'What to be', text: who.name, icon: isCraft(who) ? 'plane' : 'animal', value: who.id, groups: [{ label: 'Animals', options: all.filter((b) => !isCraft(b)).map((b) => ({ value: b.id, label: b.name })) }, { label: 'Aircraft and boats', options: all.filter(isCraft).map((b) => ({ value: b.id, label: b.name })) }], choose: (id) => { m.chooseBody(id); m.go('bodies'); } },
          go: { text: 'Back', run: () => env.dismiss() },
          rows,
          side: { title: 'You are now', tile: { pic: dotSvg(dotForBody(who.id, who.kind)), title: who.name, text: now ? now.line : m.activeLine() }, items: m.help().body.map((f) => ({ b: f.move, t: f.does })) },
          primary: resume,
        };
      }
      // ---- Controls: how you play in the large pane, every key beside it
      case 'controls': {
        const g = m.gear().filter((s) => s.id === 'play' || s.id === 'wings' || s.id === 'aircraft');
        const help = m.help();
        const keys = h('dl', 'rf-keys', { html: help.keys.map((k) => `<dt>${esc(k.keys)}</dt><dd>${esc(k.does)}</dd>`).join('') || '<dd>Everything is done with the body in this build.</dd>' });
        return {
          comp: comp({ side: true }),
          nav: 3, title: 'Controls', sub: `for the ${who.name.toLowerCase()}`,
          rows: gearRows(g, () => this.refresh()),
          // (beside the settings: every key for this body, then what the body itself does, which is how most of it is steered)
          side: { title: 'Keys and moves', block: h('div', 'rf-side-pad', {}, keys), items: help.body.map((f) => ({ b: f.move, t: f.does })) },
          primary: resume,
        };
      }
      // ---- Help: the moves as pictures; "before you move" beside them as the feature, a figure set into it
      case 'help': {
        const help = m.help();
        const figs = h('div', 'rf-figs');
        for (const f of help.body) figs.appendChild(h('div', 'rf-row', { html: `<span class="fig">${figureSvg(f.figure)}</span><h3>${esc(f.move)}</h3><p>${esc(f.does)}</p>` }));
        const rows: HTMLElement[] = [head(help.title || `The ${who.name.toLowerCase()}`, 'what your body does'), figs];
        if (help.note) rows.push(row(`<p>${esc(help.note)}</p>`));
        return {
          comp: comp({ side: true }),
          nav: 5, title: 'Help', sub: `the ${who.name.toLowerCase()}`,
          rows,
          side: {
            title: 'Before you move', tile: { pic: figureSvg('arms-out'), title: 'Make a little room', text: 'Two steps of clear floor all round you.' },
            items: [{ b: 'Stand back', t: 'Until the camera can see your knees. Seated works too.' }, { b: 'Go as gently as you like', t: 'Stop if anything hurts. The first minute is easy on purpose.' }, { b: 'Keys', t: 'Every key, and how you steer, is under Controls.', run: () => this.goTo('controls') }],
          },
          primary: resume,
        };
      }
      // ---- Settings: how it looks and sounds in the large pane; today's current and your own progress file beside it
      case 'settings': {
        const all = m.gear();
        const main = ['look', 'sound'].map((id) => all.find((s) => s.id === id)).filter((s): s is GearSection => !!s);
        const beside = ['current', 'progress'].map((id) => all.find((s) => s.id === id)).filter((s): s is GearSection => !!s);
        const block = h('div', 'rf-side-rows');
        for (const r of gearRows(beside, () => this.refresh(), true)) block.appendChild(r);
        return {
          comp: comp({ side: beside.length > 0 }),
          nav: null, title: 'Settings', sub: 'kept on this computer',
          rows: gearRows(main, () => this.refresh()),
          side: beside.length ? { title: '', block, items: [] } : null,
          primary: resume,
        };
      }
      // ---- The log: what is found so far in the upper pane, the entries in the large one, the bay itself as the feature beside them
      case 'log': {
        const d = card.data && card.kind === 'log' ? (card.data as LogCardData) : api.log();
        const L = logModel({ view: d.view ?? null, guide: d.guide ?? null, pages: d.pages });
        const rows: HTMLElement[] = [];
        for (const c of L.chapters) {
          rows.push(head(c.name, `${c.found} of ${c.total}`));
          for (const e of c.entries) rows.push(row(`<h3>${esc(e.name ?? e.shape)}${e.when ? `<span class="meta">${esc(/^\d{4}-\d\d-\d\d$/.test(e.when) ? dayWords(e.when) : e.when)}</span>` : ''}</h3><p${e.text ? '' : ' class="dim"'}>${esc(e.text ?? 'Not found yet.')}</p>`, { av: dotSvg(dotForEntry(e.kind, e.id)) }));
        }
        if (!rows.length) rows.push(row('<p class="dim">Nothing is written here yet. The bay fills it in as you find things.</p>'));
        const items = L.pages.flatMap((p) => p.rows.map(([a, b]) => ({ b: a, t: `${p.title}: ${b}` })));
        const chart = d.chart ? h('div', 'rf-chart', { html: chartSvg(d.chart) }) : null;
        return {
          comp: comp({ lead: true, side: !!chart || items.length > 0 }),
          nav: 4, title: 'The log', sub: '',
          lead: { h: `${L.found} of ${L.total} places found`, p: L.nextLine }, filter: { placeholder: 'Find in the log' },
          // (the composer's pair: its dropdown goes to a chapter, and the page's one action is beside it)
          pill: L.chapters.length > 1 ? { title: 'Go to a chapter', text: 'Chapters', value: '', groups: [{ label: 'The log', options: L.chapters.map((c) => ({ value: c.name, label: c.name })) }], choose: (name) => { Array.from(this.feed.querySelectorAll('.rf-head')).find((x) => x.textContent?.startsWith(name))?.scrollIntoView({ block: 'start' }); } } : null,
          go: { text: 'Back', run: () => env.dismiss() },
          rows,
          side: { title: chart ? 'The bay' : 'Marks and records', tile: chart ? { title: '', text: '', custom: chart, height: 268 } : null, items },
          primary: resume,
        };
      }
      // ---- The end of a session: one frame, no navigation. What you did in the upper pane, the moment and the two
      // questions in the large one, this week beside it, and the one action in the frame's own foot.
      case 'ending': {
        const d = (card.data ?? {}) as EndingDataLike;
        const E = endingModel(d);
        const got: Record<string, number | undefined> = {};
        const actions = card.actions && card.actions.length ? card.actions : [{ id: 'done', label: 'Done for now', primary: true }];
        const main = actions.find((a) => a.primary) ?? actions[actions.length - 1];
        const rows: HTMLElement[] = [];
        if (E.moment) {
          // the best moment is the feature of this pane: a tile set into it, its picture set into the tile
          const t = h('div', 'rf-mtile', { 'data-glass': 'tile' });
          if (E.moment.image) t.appendChild(h('div', 'pic', { 'data-glass': 'square' }, h('img', '', { alt: '', src: E.moment.image })));
          t.appendChild(h('div', 'cap', { html: `<i>${esc(E.moment.value)} <small>${esc(E.moment.unit)}</small></i><span>${esc(E.moment.what)}</span>` }));
          const r = h('div', 'rf-row'); r.appendChild(t); rows.push(r);
        }
        if (E.log.lines.length || E.log.nextLine) rows.push(row(`${E.log.lines.map((l) => `<p><b>${esc(l.text)}</b></p>`).join('')}${E.log.nextLine ? `<p class="dim">${esc(E.log.nextLine)}</p>` : ''}`, { av: dotSvg(dotForEntry('place')) }));
        const asks: Record<string, HubsGroup> = {};
        const ask = (key: string, q: string, words: string[]): HTMLElement => {
          const g = asks[key] = hubsGroup({ id: `ask-${key}`, label: q, options: words.map((w, i) => ({ value: String(i + 1), label: w })), get: () => (got[key] ? String(got[key]) : ''), set: (v) => { got[key] = Number(v); } });
          return row(`<h3>${esc(q)}</h3><p class="dim">Only if you care to say.</p>`, { right: g.el });
        };
        rows.push(ask('felt', 'How did that feel?', ['Bad', 'Meh', 'Fine', 'Good', 'Great']));
        rows.push(ask('effort', 'How hard was it?', ['Easy', 'Light', 'Some', 'Hard', 'Max']));
        const ch = E.sealegs && E.sealegs.choice;
        // (a choice of a few: the Hubs lens, with nothing chosen until you choose)
        if (ch && d.chooseLook) {
          let look = '';
          const g = hubsGroup({ id: `look-${ch.level}`, label: ch.title, options: ch.options.map((o) => ({ value: o.id, label: o.name })), get: () => look, set: (v) => { if (d.chooseLook!(ch.level, v)) look = v; } });
          g.el.classList.add('under');
          const r = row(`<h3>${esc(ch.title)}</h3>`); r.querySelector('.txt')!.appendChild(g.el); rows.push(r);
        }
        const others = actions.filter((a) => a !== main);
        if (others.length) rows.push(row('<h3>Or</h3>', { right: opts(others.map((a) => opt(a.label, () => env.act(a.id, got)))) }));
        if (E.next) rows.push(row(`<p class="dim">${esc(E.next)}</p>`));
        const stats = h('div', 'rf-stats', { html: E.did.stats.map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('') });
        return {
          comp: comp({ nav: false, lead: true, side: true }),
          nav: null, title: E.welcomeBack ? 'Welcome back' : 'Today\'s swim', sub: '',
          // (its one action is the composer's #post: this view's own word when the action is the plain one, the owner's when it fits)
          lead: { h: `${E.did.value} ${E.did.unit}`, p: E.did.sub }, tools: E.did.stats.length ? [stats] : [], go: { text: fits(main.label) ? main.label : VERB[main.id] ?? 'Go on', full: main.label, run: () => env.act(main.id, got) },
          rows, side: week(E.tide, E.crossed.map((c) => ({ b: c, t: 'Reached with this swim.' }))),
          primary: { label: main.label, icon: 'check', run: () => env.act(main.id, got) },
          key: (e) => {
            if (e.key < '1' || e.key > '5') return false;
            const k = got.felt === undefined ? 'felt' : 'effort';
            got[k] = Number(e.key);
            asks[k].sync();
            return true;
          },
        };
      }
      // ---- Credits: a long list, the width of the frame
      case 'credits': {
        const groups = (card.data ? (card.data as CreditsData).groups : null) ?? api.credits();
        const rows: HTMLElement[] = [];
        for (const g of groups) { rows.push(head(g.title)); for (const r of g.rows) rows.push(row(`<h3>${esc(r.what)}${r.kind ? `<span class="meta">${esc(r.kind)}</span>` : ''}</h3><p>${esc(r.who)}</p>`)); }
        return { comp: comp({}), nav: null, title: 'Credits', sub: 'who made what', rows, primary: resume };
      }
      // ---- A notice: one thing to read and answer, in one standalone pane
      case 'notice': {
        const rows = [
          row('<h3>Two steps of clear floor</h3><p>All round you, and nothing to trip on.</p>', { av: figureSvg('arms-out') }),
          row('<h3>Stand back</h3><p>Until the camera can see your knees. Seated works too.</p>', { av: figureSvg('step-back') }),
          row('<h3>Go as gently as you like</h3><p>Stop if anything hurts. The first minute is easy on purpose.</p>', { av: figureSvg('rest') }),
        ];
        const a = (card.actions ?? []).find((x) => x.primary) ?? { id: 'ok', label: 'Ready' };
        return { comp: comp({ nav: false, solo: true }), nav: null, title: 'Make a little room', lead: { h: '', p: 'Before you move. Read once, before the camera is first turned on.' }, rows, primary: { label: a.label, short: VERB[a.id], icon: 'check', run: () => env.act(a.id, {}) } };
      }
      // ---- Another owner's card: the same standalone pane
      default: {
        const p = card.plain ?? { title: 'Tidewater' };
        const rows: HTMLElement[] = [];
        for (const line of p.lines ?? []) rows.push(row(`<p>${esc(line)}</p>`));
        if (p.rows && p.rows.length) rows.push(row(`<dl class="rf-keys">${p.rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`));
        const actions = card.actions ?? [];
        const main = actions.find((a) => a.primary) ?? actions[0] ?? null;
        const others = actions.filter((a) => a !== main);
        if (others.length) rows.push(row('', { right: opts(others.map((a) => opt(a.label, () => env.act(a.id, {})))) }));
        return { comp: comp({ nav: false, solo: true }), nav: null, title: p.title, lead: { h: '', p: [p.kicker, p.sub].filter(Boolean).join(' · ') }, rows, primary: main ? { label: main.label, short: VERB[main.id], icon: 'check', run: () => env.act(main.id, {}) } : { ...resume, short: 'Back' } };
      }
    }
  }
}
