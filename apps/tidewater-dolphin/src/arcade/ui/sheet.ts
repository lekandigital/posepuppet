// The one menu (07 Glass): a sheet down the right-hand side, with pages.
//
//   menu     who you are, the week's tide, and everything that can be done from outside play
//   bodies   what to be: the dolphin and the flying animals always; boats and aircraft when the log
//            has opened them (or all at once under open bay). Choosing one boards it. No locks, no
//            prices, no ladder: a body that is not open is simply not listed.
//   help     how your body plays the body you are in, as small figures; keys on a page of their own
//   gear     every setting of the game, in one sheet (logic/gear.ts)
//
// It replaces the row of buttons on the old bar (the `actions` slot: their owners still set them;
// they are listed here), Tidewater's rail of tools and each body's own panel.

import type { BarAction, CardData } from '../kernel/hud';
import { h, button, icon, toggle, setText } from './dom';
import { esc } from './logic/format';
import { dotSvg, dotForBody } from './logic/dots';
import { figureSvg } from './logic/figure';
import { HoldToConfirm } from './logic/hold';
import type { HelpPages } from './logic/help';
import type { BodyChoice, TideModel } from './logic/models';
import type { Control, GearSection } from './logic/gear';
import { tideBar, segmented, switchControl, rangeControl, row } from './parts';
import type { CardView, CardEnv, CardMaker } from './cards';

export type MenuPage = 'menu' | 'bodies' | 'help' | 'keys' | 'gear';

export interface MenuApi {
  who(): { id: string; name: string; kind: string };
  activeLine(): string;
  tide(): TideModel;
  /** the buttons other owners put on the bar (Places, Breach, Finish …), in order */
  actions(): [string, BarAction][];
  bodies(): BodyChoice[];
  chooseBody(id: string): void;
  help(): HelpPages;
  /** a body is playing: prompts and help are shown as poses, and both arms can choose */
  bodyLive(): boolean;
  gear(): GearSection[];
  hasCurrent(): boolean;
  hasSound(): boolean;
  muted(): boolean;
  setMuted(m: boolean): void;
  openToday(): void;
  openLog(): void;
  /** go to another page of the sheet */
  go(page: MenuPage): void;
}

const ACTION_ICON: Record<string, string> = { places: 'log', finish: 'finish', breach: 'wave' };

function tile(ic: string, label: string, detail: string, onPress: () => void, cls = ''): HTMLButtonElement {
  const b = button(`ba-tile ${cls}`, '', onPress);
  b.innerHTML = `<span class="i">${ic}</span><span class="t"><b>${esc(label)}</b>${detail ? `<small>${esc(detail)}</small>` : ''}</span>`;
  return b;
}

function head(kicker: string, title: string, sub: string, env: CardEnv, back: (() => void) | null): HTMLElement {
  const el = h('header', 'sheet-head');
  if (back) { const b = button('ba-round sm back', '', back, { 'aria-label': 'Back to the menu' }); b.innerHTML = icon('back'); el.appendChild(b); }
  el.appendChild(h('div', 'tt', { html: `<span class="ba-kicker">${esc(kicker)}</span><h2 class="ba-title">${esc(title)}</h2>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}` }));
  const x = button('ba-round sm close', '', () => env.dismiss(), { 'aria-label': 'Close the menu', title: 'Close (Esc)' });
  x.innerHTML = icon('close');
  el.appendChild(x);
  return el;
}

// ------------------------------------------------------------------ the menu itself

function menuPage(api: MenuApi, env: CardEnv): CardView {
  const who = api.who();
  const el = h('div', 'ba-menu');
  el.appendChild(head('Tidewater', who.name, api.activeLine(), env, null));
  el.appendChild(tideBar(api.tide(), { days: false, words: true }));
  const grid = h('div', 'tiles');
  if (api.hasCurrent()) grid.appendChild(tile(icon('play'), 'Today', 'The day, the tide, a length and a mood', () => api.openToday(), 'wide'));
  grid.appendChild(tile(dotSvg(dotForBody(who.id, who.kind)), 'What to be', `You are the ${who.name.toLowerCase()}`, () => api.go('bodies')));
  grid.appendChild(tile(icon('log'), 'The log', 'Places, marks, what is still ahead', () => api.openLog()));
  grid.appendChild(tile(icon('arms'), 'How to play', `Your body, as the ${who.name.toLowerCase()}`, () => api.go('help')));
  grid.appendChild(tile(icon('gear'), 'Settings', 'Everything, in one sheet', () => api.go('gear')));
  if (api.hasSound()) {
    const snd = tile(icon(api.muted() ? 'mute' : 'sound'), 'Sound', api.muted() ? 'Off' : 'On', () => { api.setMuted(!api.muted()); (snd.querySelector('.i') as HTMLElement).innerHTML = icon(api.muted() ? 'mute' : 'sound'); setText(snd.querySelector('small'), api.muted() ? 'Off' : 'On'); });
    grid.appendChild(snd);
  }
  el.appendChild(grid);
  // what other owners put on the bar: listed as they are, the game's own words
  const acts = api.actions().filter(([key, a]) => a.visible !== false && key !== 'places');
  if (acts.length) {
    el.appendChild(h('hr', 'ba-rule'));
    const list = h('div', 'acts');
    for (const [key, a] of acts) {
      const b = button(`ba-btn act-${key.replace(/[^a-z0-9]+/gi, '-')}${key === 'finish' ? ' finish' : ''}`, '', () => { env.dismiss(); a.onPress(); });
      b.innerHTML = `${icon(ACTION_ICON[key] ?? 'next')}<span>${esc(key === 'finish' ? 'Finish, and see what you did' : a.label)}</span>`;
      if (a.pressed !== undefined) b.setAttribute('aria-pressed', String(a.pressed));
      list.appendChild(b);
    }
    el.appendChild(list);
  }
  return { el, layout: 'sheet', label: 'Menu' };
}

// ------------------------------------------------------------------ what to be

function bodiesPage(api: MenuApi, env: CardEnv): CardView {
  const el = h('div', 'ba-bodies');
  el.appendChild(head('What to be', 'Choose a body', 'Any of these, any time. Nothing has to be earned first.', env, () => api.go('menu')));
  const list = api.bodies();
  const grid = h('div', 'bodies');
  const tiles: HTMLButtonElement[] = [];
  list.forEach((b) => {
    const t = button(`ba-body${b.current ? ' is-current' : ''}`, '', () => { env.dismiss(); api.chooseBody(b.id); }, { 'aria-pressed': String(b.current) });
    t.innerHTML = `<span class="pic">${dotSvg(dotForBody(b.id, b.kind))}</span><b>${esc(b.name)}</b><small>${esc(b.line)}</small>${b.current ? '<em>You are here</em>' : ''}<i class="hold"></i>`;
    tiles.push(t);
    grid.appendChild(t);
  });
  el.appendChild(grid);
  const hint = h('p', 'ba-hint-arms', { html: `${figureSvg('arms-up')}<span>Raise both arms when the one you want is lit</span>` });
  el.appendChild(hint);
  // by body: the light moves from one body to the next; both arms, held, takes the one that is lit
  const hold = new HoldToConfirm({ readS: 1.4, holdS: 0.9 });
  let at = Math.max(0, list.findIndex((b) => !b.current)), since = 0;
  const light = (): void => tiles.forEach((t, i) => toggle(t, 'is-lit', i === at));
  return {
    el, layout: 'sheet', label: 'Choose a body',
    frame(dt, arms) {
      const live = api.bodyLive() && !!arms && tiles.length > 1;
      toggle(hint, 'is-on', live);
      toggle(grid, 'is-scanning', live);
      if (!live) return;
      const fired = hold.update(dt, arms!.raised, arms!.confidence);
      const p = hold.progress;
      tiles[at].style.setProperty('--p', p.toFixed(3));
      // the light waits while the arms are going up
      if (p < 0.02) { since += dt; if (since > 2.4) { since = 0; tiles[at].style.setProperty('--p', '0'); at = (at + 1) % tiles.length; if (list[at].current) at = (at + 1) % tiles.length; } }
      light();
      if (fired) { env.dismiss(); api.chooseBody(list[at].id); }
    },
  };
}

// ------------------------------------------------------------------ help, as pictures; keys on a page of their own

function helpPage(api: MenuApi, env: CardEnv, keys: boolean): CardView {
  const p = api.help();
  const el = h('div', 'ba-help');
  el.appendChild(head('How to play', p.title, '', env, () => api.go('menu')));
  if (p.keys.length && p.body.length) {
    el.appendChild(segmented([{ value: 'help', label: 'By body' }, { value: 'keys', label: 'Keys' }], () => (keys ? 'keys' : 'help'), (v) => api.go(v as MenuPage), { wide: true, label: 'By body or by keys' }));
  }
  if (keys || !p.body.length) {
    const list = h('ul', 'keys');
    for (const k of p.keys) list.appendChild(h('li', '', { html: `${k.keys ? `<span class="caps">${k.keys.split(/\s*(?:\/|\bor\b)\s*|\s+/).filter(Boolean).map((c) => `<kbd>${esc(c)}</kbd>`).join('')}</span>` : ''}<span>${esc(k.does)}</span>` }));
    if (!p.keys.length) list.appendChild(h('li', '', { text: 'This body has no keys of its own listed.' }));
    el.appendChild(list);
  } else {
    const grid = h('div', 'figs');
    for (const f of p.body) grid.appendChild(h('div', 'fig', { html: `${figureSvg(f.figure, f.move)}<div><b>${esc(f.move)}</b><span>${esc(f.does)}</span></div>` }));
    el.appendChild(grid);
  }
  if (p.note) el.appendChild(h('p', 'note', { text: p.note }));
  return { el, layout: 'sheet', label: 'How to play' };
}

// ------------------------------------------------------------------ the gear sheet

function control(c: Control): HTMLElement {
  switch (c.kind) {
    case 'choice': {
      const r = row(c.label, c.note ?? '');
      r.classList.add('stack');
      r.appendChild(segmented(c.options, () => c.get(), (v) => c.set(v), { wide: true, label: c.label }));
      return r;
    }
    case 'switch': return row(c.label, c.note ?? '', switchControl(c.label, () => c.get(), (v) => c.set(v)));
    case 'range': { const rc = rangeControl(c.label, c.min, c.max, c.step, () => c.get(), (v) => c.set(v), c.format); return row(c.label, c.note ?? '', rc.input, rc.out); }
    case 'button': return row(c.label, c.note ?? '', button('ba-btn', c.text, () => c.press()));
    default: return row(c.label, c.note ?? '');
  }
}

function gearPage(api: MenuApi, env: CardEnv): CardView {
  const el = h('div', 'ba-gear');
  el.appendChild(head('Settings', 'The gear sheet', '', env, () => api.go('menu')));
  for (const sec of api.gear()) {
    const s = h('section', `gear-sec sec-${sec.id}`, {}, h('h3', 'ba-kicker', { text: sec.title }));
    for (const c of sec.controls) { const r = control(c); r.dataset.id = c.id; s.appendChild(r); }
    el.appendChild(s);
  }
  return { el, layout: 'sheet', label: 'Settings' };
}

export function menuCard(api: MenuApi): CardMaker {
  return (card: CardData, env: CardEnv): CardView => {
    const page = ((card.data as { page?: MenuPage } | undefined)?.page ?? 'menu') as MenuPage;
    switch (page) {
      case 'bodies': return bodiesPage(api, env);
      case 'help': return helpPage(api, env, false);
      case 'keys': return helpPage(api, env, true);
      case 'gear': return gearPage(api, env);
      default: return menuPage(api, env);
    }
  };
}
