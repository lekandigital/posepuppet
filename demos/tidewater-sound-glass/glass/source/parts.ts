// Pieces several surfaces share (07 Glass): the week's tide as a bar, a row of actions with the
// raise-both-arms hold, a choice of a few, a switch, a slider.

import { h, button, icon, setText, toggle } from './dom';
import { esc } from './logic/format';
import { dotSvg, dotField } from './logic/dots';
import { figureSvg } from './logic/figure';
import { HoldToConfirm } from './logic/hold';
import type { TideModel } from './logic/models';

// ------------------------------------------------------------------ the week's tide

/** The tide as a bar that is part full: the water's edge, the mark that keeps the week, the
 *  lighthouse and the harbour. `big` is the Today screen's and the ending's; small is the menu's. */
export function tideBar(t: TideModel, opts: { big?: boolean; days?: boolean; words?: boolean } = {}): HTMLElement {
  const el = h('div', `ba-tide${opts.big ? ' big' : ''}`);
  const pct = (v: number): string => `${(v * 100).toFixed(2)}%`;
  const marks = t.marks.map((m) => `
    <span class="m m-${m.id}${m.reached ? ' on' : ''}" style="left:${pct(m.at)}">
      ${m.id === 'kept' ? '<i class="tick"></i>' : dotSvg(m.id === 'lighthouse' ? 'lighthouse' : 'harbour')}
      <em>${m.id === 'kept' ? `${m.minutes} min` : `${m.minutes}`}</em>
    </span>`).join('');
  el.innerHTML = `
    <div class="head"><span class="mins num"><b>${t.minutes}</b> active minute${t.minutes === 1 ? '' : 's'} this week</span>${t.weeks > 0 ? `<span class="run">${t.resting ? 'the tide is resting' : `${t.weeks} week${t.weeks === 1 ? '' : 's'} kept`}</span>` : ''}</div>
    <div class="bar" role="img" aria-label="${esc(`${t.minutes} active minutes this week. ${t.words}`)}">
      <div class="water" style="width:${pct(Math.max(t.fill, 0.012))}">${dotField(60, 5, 11)}</div>
      ${marks}
    </div>
    ${opts.days === false ? '' : `<div class="days">${t.days.map((d) => `<span class="${d.on ? 'on' : ''}${d.today ? ' today' : ''}">${d.letter}</span>`).join('')}</div>`}
    ${opts.words === false ? '' : `<div class="words">${esc(t.words)}</div>`}`;
  return el;
}

// ------------------------------------------------------------------ actions, and raising both arms

export interface ActionSpec { id: string; label: string; primary?: boolean; icon?: string; quiet?: boolean }

export interface ActionsRow {
  el: HTMLElement;
  /** once a frame while the card is open: arms as the body signal has them (null: no body) */
  frame(dt: number, arms: { raised: number; confidence: number } | null): void;
  /** the primary action's button, if there is one */
  primary: HTMLButtonElement | null;
}

/** A row of buttons. The first `primary` one is the one obvious action: a body confirms it by
 *  raising both arms and holding them (the ring round the button closes as they do). */
export function actionsRow(actions: ActionSpec[], onAct: (id: string) => void, opts: { readS?: number; holdS?: number; big?: boolean; hint?: string } = {}): ActionsRow {
  const el = h('div', 'ba-actions');
  const hold = new HoldToConfirm({ readS: opts.readS, holdS: opts.holdS });
  let primary: HTMLButtonElement | null = null;
  let ring: SVGRectElement | null = null, ringBox: SVGSVGElement | null = null;
  const hint = h('div', 'ba-hint-arms', { html: `${figureSvg('arms-up')}<span>${esc(opts.hint ?? 'or raise both arms')}</span>` });
  const btns = h('div', 'btns');
  for (const a of actions) {
    const b = button(`ba-btn${a.primary ? ' primary' : ''}${a.quiet ? ' quiet' : ''}${opts.big && a.primary ? ' big' : ''} act-${a.id}`, '', () => onAct(a.id));
    b.innerHTML = `${a.icon ? icon(a.icon) : ''}<span>${esc(a.label)}</span>`;
    if (a.primary && !primary) {
      primary = b;
      b.insertAdjacentHTML('beforeend', '<svg class="ba-hold" preserveAspectRatio="none" aria-hidden="true"><rect x="1.5" y="1.5" pathLength="100" stroke-dasharray="0 100"/></svg>');
      ringBox = b.querySelector('.ba-hold') as SVGSVGElement;
      ring = ringBox.querySelector('rect') as SVGRectElement;
    }
    btns.appendChild(b);
  }
  el.append(hint, btns);
  let sized = false;
  const size = (): void => {
    if (!ringBox || !ring) return;
    const r = ringBox.getBoundingClientRect();
    if (r.width < 2) return;
    ring.setAttribute('width', String(Math.max(0, r.width - 3)));
    ring.setAttribute('height', String(Math.max(0, r.height - 3)));
    ring.setAttribute('rx', String(Math.max(0, (r.height - 3) / 2)));
    sized = true;
  };
  return {
    el, primary,
    frame(dt, arms) {
      if (!primary) return;
      const fired = hold.update(dt, arms ? arms.raised : null, arms ? arms.confidence : 0);
      toggle(hint, 'is-on', !!arms && hold.armed);
      if (ringBox && ring) {
        const p = hold.progress;
        toggle(ringBox, 'is-on', p > 0.02);
        if (p > 0.02) { if (!sized) size(); ring.setAttribute('stroke-dasharray', `${(p * 100).toFixed(1)} 100`); }
      }
      if (fired) onAct(actions.find((a) => a.primary)!.id);
    },
  };
}

// ------------------------------------------------------------------ controls

export function segmented<T extends string>(options: { value: T; label: string; sub?: string }[], get: () => T, set: (v: T) => void, opts: { wide?: boolean; label?: string } = {}): HTMLElement {
  const el = h('div', `ba-seg${opts.wide ? ' wide' : ''}`, { role: 'group', 'aria-label': opts.label ?? null });
  const draw = (): void => { for (const b of Array.from(el.querySelectorAll('button'))) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === get())); };
  for (const o of options) {
    const b = button('', '', () => { set(o.value); draw(); }, { 'data-v': o.value });
    b.innerHTML = `<span>${esc(o.label)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}`;
    el.appendChild(b);
  }
  draw();
  return el;
}

export function switchControl(label: string, get: () => boolean, set: (v: boolean) => void): HTMLButtonElement {
  const b = h('button', 'ba-switch', { type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': String(get()) });
  b.addEventListener('click', (e) => { e.stopPropagation(); const v = !get(); set(v); b.setAttribute('aria-checked', String(get())); });
  return b;
}

export function rangeControl(label: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void, fmt: (v: number) => string = (v) => String(Math.round(v * 100))): { input: HTMLInputElement; out: HTMLOutputElement } {
  const input = h('input', 'ba-range', { type: 'range', min, max, step, 'aria-label': label });
  input.value = String(get());
  const out = h('output', 'num', { text: fmt(get()) });
  input.addEventListener('input', () => { set(Number(input.value)); setText(out, fmt(Number(input.value))); });
  // the game reads the arrow keys: a slider that has the focus keeps them to itself
  input.addEventListener('keydown', (e) => e.stopPropagation());
  return { input, out };
}

/** a row of a sheet: label, a note under it, and its control(s) */
export function row(label: string, note: string, ...controls: (Node | null)[]): HTMLElement {
  const l = h('div', 'l', {}, label);
  if (note) l.appendChild(h('small', '', { text: note }));
  const el = h('div', 'ba-row', {}, l);
  for (const c of controls) if (c) el.appendChild(c);
  return el;
}
