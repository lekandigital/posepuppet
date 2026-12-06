// The default renderers of the interface slots (kernel/hud.ts) — plain DOM in Tidewater's own
// tokens, made from the arcade layer's interface as it was before the slots existed, so that what
// the player sees at game-keel-v1 is what they saw at 31a2e4e. 07 Glass owns this directory and
// replaces these renderers (hud.<slot>.attach(...)) without touching the slots or their callers.
//
// One renderer per slot:
//   bar + actions   the pill at the top: who you are, active time, buttons
//   place           the arrival card
//   number          'timer' → the small running time top right; 'big' → the panel bottom centre
//   gauges          the craft's read-outs, bottom left
//   card            'ending', 'guide', or any card from its `plain` part
//   cue, ring       a plain line and a plain ring (nothing sets them at the tag)
//   toast           Tidewater's own toast
//   prompt          Tidewater's own prompt pill (the arcade hands hud.prompt to it)
// and one for the screen kinds of marker (label, ghost): kernel/markers.ts.

import type { Hud, BarAction, NumberData, CardData, GaugeRow, PlaceCardData, RingData, Projector } from '../kernel/hud';
import type { Marker, Markers } from '../kernel/markers';
import type { SessionSummary } from '../core/Progress';
import { WEEK_MARKS_MIN, TIDE_KEEP_SEC } from '../core/Progress';
import { dayKey } from '../kernel/clock';

const esc = (s: string): string => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const metres = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);
const setText = (el: Element, t: string): void => { if (el.textContent !== t) el.textContent = t; };

/** what the 'ending' card is given (core/module.ts) */
export interface EndingData { summary: SessionSummary; weekActiveSec: number; weekDays: string[]; tideWeeks: number; placeNames: Record<string, string>; now: Date }
/** what the 'guide' card is given (play/places.module.ts) */
export interface GuideData {
  places: { name: string; text: string; found: { first: string; visits: number } | null }[];
  found: number;
  total: number;
  sections: { title: string; rows: [string, string][] }[];
}

export class DefaultHud {
  private bar: HTMLDivElement;
  private elLabel: HTMLSpanElement;
  private elActive: HTMLSpanElement;
  private elLive: HTMLSpanElement;
  private buttons = new Map<string, { el: HTMLButtonElement; action: BarAction }>();
  private place: HTMLDivElement;
  private placeTimer = 0;
  private numbers = new Map<string, { el: HTMLDivElement; style: string }>();
  private marks = new Map<string, HTMLDivElement>();
  private inst: HTMLDivElement;
  private instCells: { k: HTMLElement; v: HTMLElement }[] = [];
  private scrim: HTMLDivElement;
  private card: HTMLDivElement;
  private cue: HTMLDivElement;
  private ring: HTMLDivElement;
  private lastBeat = -1;

  constructor(private root: HTMLElement, private hud: Hud, markers: Markers, private toast: (text: string, ms: number) => void) {
    const el = document.createElement('div');
    el.innerHTML = `
      <div class="ba-bar ba-glass">
        <span class="seg"><span class="live"></span><span class="lbl"></span></span>
        <span class="seg"><small>active</small><span class="num act">0:00</span></span>
      </div>
      <div class="ba-place ba-glass"><div class="k"></div><div class="n"></div><div class="b"></div></div>
      <div class="ba-inst ba-glass"></div>
      <div class="ba-cue ba-glass"></div>
      <div class="ba-ring"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="bg" cx="50" cy="50" r="42" /><circle class="coil" cx="50" cy="50" r="42" stroke-dasharray="263.9" stroke-dashoffset="263.9" transform="rotate(-90 50 50)" /><circle class="beat" cx="50" cy="50" r="30" /></svg></div>
      <div class="ba-scrim"><div class="ba-card ba-glass"></div></div>`;
    while (el.firstChild) root.appendChild(el.firstChild);
    this.bar = root.querySelector('.ba-bar')!;
    this.elLabel = this.bar.querySelector('.lbl')!;
    this.elActive = this.bar.querySelector('.act')!;
    this.elLive = this.bar.querySelector('.live')!;
    this.place = root.querySelector('.ba-place')!;
    this.inst = root.querySelector('.ba-inst')!;
    this.cue = root.querySelector('.ba-cue')!;
    this.ring = root.querySelector('.ba-ring')!;
    this.scrim = root.querySelector('.ba-scrim')!;
    this.card = root.querySelector('.ba-card')!;
    this.scrim.addEventListener('click', (e) => { if (e.target === this.scrim) hud.card.close(true); });

    hud.bar.attach({ update: (b) => { if (b) { setText(this.elLabel, b.label); setText(this.elActive, mmss(b.activeSec)); this.elLive.classList.toggle('on', b.activeNow); } } });
    hud.actions.attach({ update: (key, a) => this.setAction(key, a) });
    hud.place.attach({ show: (p) => this.showPlace(p) });
    hud.number.attach({ update: (key, n) => this.setNumber(key, n) });
    hud.gauges.attach({ update: (rows) => this.setGauges(rows) });
    hud.cue.attach({ update: (c) => { this.cue.classList.toggle('is-on', !!c); if (c) setText(this.cue, c.text); } });
    hud.ring.attach({ update: (r) => this.setRing(r) });
    hud.toast.attach({ show: (t) => this.toast(t.text, t.ms ?? 2600) });
    hud.card.attach({ show: (c) => this.showCard(c), close: () => this.closeCard() });
    markers.attach({ sync: (list) => this.syncMarks(list, hud.project) });
  }

  // ------------------------------------------------------------------ the bar's buttons

  private setAction(key: string, a: BarAction | null): void {
    let b = this.buttons.get(key);
    if (!a) { if (b) { b.el.remove(); this.buttons.delete(key); } return; }
    if (!b) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = key;
      b = { el, action: a };
      el.addEventListener('click', () => this.buttons.get(key)?.action.onPress());
      this.buttons.set(key, b);
    }
    b.action = a;
    setText(b.el, a.label);
    b.el.style.display = a.visible === false ? 'none' : '';
    if (a.pressed === undefined) b.el.removeAttribute('aria-pressed');
    else b.el.setAttribute('aria-pressed', a.pressed ? 'true' : 'false');
    b.el.dataset.order = String(a.order ?? 100);
    // keep the buttons in order, after the two segments
    const sorted = [...this.buttons.values()].sort((x, y) => Number(x.el.dataset.order) - Number(y.el.dataset.order));
    let same = true;
    const now = Array.from(this.bar.querySelectorAll('button'));
    if (now.length !== sorted.length) same = false;
    else for (let i = 0; i < now.length; i++) if (now[i] !== sorted[i].el) same = false;
    if (!same) for (const s of sorted) this.bar.appendChild(s.el);
  }

  // ------------------------------------------------------------------ arriving

  private showPlace(p: PlaceCardData): void {
    this.place.querySelector('.k')!.innerHTML = p.first ? `<b>First visit</b> · ${p.found} of ${p.total} places` : 'You are at';
    this.place.querySelector('.n')!.textContent = p.name;
    this.place.querySelector('.b')!.textContent = p.first ? p.text : '';
    this.place.classList.add('is-on');
    window.clearTimeout(this.placeTimer);
    this.placeTimer = window.setTimeout(() => this.place.classList.remove('is-on'), p.first ? 6500 : 2600);
  }

  // ------------------------------------------------------------------ numbers: a running time, or the one big number

  private setNumber(key: string, n: NumberData | null): void {
    let e = this.numbers.get(key);
    if (!n) { if (e) e.el.classList.remove('is-on'); return; }
    if (!e || e.style !== n.style) {
      if (e) e.el.remove();
      const el = document.createElement('div');
      if (n.style === 'timer') { el.className = 'ba-run ba-glass'; el.innerHTML = '<div class="nm"></div><div class="t">0:00.0</div><div class="d"></div>'; }
      else { el.className = 'ba-breach ba-glass'; el.innerHTML = '<div class="k"></div><div class="big"></div><div class="meter"><i></i></div><div class="cue"></div><div class="best"></div>'; }
      el.dataset.key = key;
      this.root.insertBefore(el, this.scrim);
      e = { el, style: n.style };
      this.numbers.set(key, e);
      void el.offsetWidth; // so the fade-in runs from the hidden state
    }
    const el = e.el;
    const foot = n.foot ? esc(n.foot).replace('{}', `<b>${esc(n.footStrong ?? '')}</b>`) : '';
    if (n.style === 'timer') {
      setText(el.querySelector('.nm')!, n.label);
      setText(el.querySelector('.t')!, n.value);
      const d = el.querySelector('.d') as HTMLElement;
      if (d.innerHTML !== foot) d.innerHTML = foot;
      d.className = 'd ' + (n.tone ?? '');
    } else {
      el.dataset.phase = n.phase ?? '';
      setText(el.querySelector('.k')!, n.label);
      const big = `${esc(n.value)}${n.unit ? `<small>${esc(n.unit)}</small>` : ''}`;
      const b = el.querySelector('.big')!;
      if (b.innerHTML !== big) b.innerHTML = big;
      (el.querySelector('.meter') as HTMLElement).style.display = n.meter === undefined ? 'none' : '';
      (el.querySelector('.meter i') as HTMLElement).style.width = `${Math.round(Math.min(1, Math.max(0, n.meter ?? 0)) * 1000) / 10}%`;
      setText(el.querySelector('.cue')!, n.cue ?? '');
      const best = el.querySelector('.best')!;
      if (best.innerHTML !== foot) best.innerHTML = foot;
    }
    el.classList.add('is-on');
  }

  // ------------------------------------------------------------------ marks on the screen (kernel/markers: label, ghost)

  private syncMarks(list: Marker[], project: Projector): void {
    const seen = new Set<string>();
    for (const m of list) {
      if (m.kind !== 'label' && m.kind !== 'ghost') continue;
      seen.add(m.id);
      let el = this.marks.get(m.id);
      if (!el) {
        el = document.createElement('div');
        el.className = m.kind === 'ghost' ? 'ba-mark' : 'ba-mark ba-mark2';
        el.innerHTML = '<i></i><span></span>';
        this.root.insertBefore(el, this.scrim);
        this.marks.set(m.id, el);
      }
      const p = project(m.x, m.y, m.z);
      const span = el.querySelector('span')!;
      if (m.kind === 'ghost') {
        if (!p) { el.classList.remove('is-on'); continue; }
        setText(span, m.label ?? '');
        const s = Math.max(0.5, Math.min(1.6, 14 / Math.max(p.dist, 1)));
        el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${s.toFixed(2)})`;
        el.classList.add('is-on');
      } else {
        // a labelled point, kept at the screen's edge when it is off to one side or behind
        const W = window.innerWidth, H = window.innerHeight;
        let x: number, y: number, label = m.label ?? '';
        if (p) { x = m.clamp ? Math.min(W - 90, Math.max(30, p.x)) : p.x; y = m.clamp ? Math.min(H - 120, Math.max(90, p.y)) : p.y; }
        else if (m.clamp) { x = W / 2; y = H - 130; label = `${label} is behind you`; }
        else { el.classList.remove('is-on'); continue; }
        setText(span, label);
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        el.classList.add('is-on');
      }
    }
    for (const [id, el] of this.marks) if (!seen.has(id)) { el.remove(); this.marks.delete(id); }
  }

  // ------------------------------------------------------------------ a craft's read-outs

  private setGauges(rows: GaugeRow[] | null): void {
    if (!rows || !rows.length) { this.inst.classList.remove('is-on'); return; }
    while (this.instCells.length < rows.length) {
      const c = document.createElement('div'); c.className = 'c';
      const k = document.createElement('small'), v = document.createElement('b');
      c.append(k, v); this.inst.append(c); this.instCells.push({ k, v });
    }
    this.instCells.forEach((c, i) => {
      const r = rows[i];
      (c.k.parentElement as HTMLElement).hidden = !r;
      if (!r) return;
      setText(c.k, r[0]);
      setText(c.v, r[1]);
    });
    this.inst.classList.add('is-on');
  }

  // ------------------------------------------------------------------ the rhythm ring (plain: a beat that pulses, a coil that fills)

  private setRing(r: RingData | null): void {
    this.ring.classList.toggle('is-on', !!r);
    if (!r) return;
    this.ring.dataset.tier = String(r.tier);
    (this.ring.querySelector('.coil') as SVGCircleElement).style.strokeDashoffset = String(263.9 * (1 - Math.min(1, Math.max(0, r.coil))));
    if (r.beat !== this.lastBeat) {
      this.lastBeat = r.beat;
      const b = this.ring.querySelector('.beat') as SVGCircleElement;
      b.style.opacity = String(0.35 + 0.65 * Math.min(1, Math.max(0, r.quality)));
      b.classList.remove('pulse');
      void b.getBoundingClientRect();
      b.classList.add('pulse');
    }
  }

  // ------------------------------------------------------------------ cards

  private showCard(c: CardData): void {
    const got: Record<string, number | undefined> = {};
    if (c.kind === 'ending' && c.data) this.card.innerHTML = this.endingHtml(c.data as EndingData);
    else if (c.kind === 'guide' && c.data) this.card.innerHTML = this.guideHtml(c.data as GuideData);
    else this.card.innerHTML = this.plainHtml(c);
    // the buttons: the ones the card names, else one to close it
    const actions = c.actions && c.actions.length ? c.actions : [{ id: 'close', label: 'Close', primary: true }];
    const row = document.createElement('div');
    row.className = 'ba-actions';
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${a.primary ? 'primary ' : ''}${a.id}`;
      b.textContent = a.label;
      b.addEventListener('click', () => this.hud.card.act(a.id, got));
      row.appendChild(b);
    }
    this.card.appendChild(row);
    // the two taps of the ending, or any group of options a card carries
    for (const grp of Array.from(this.card.querySelectorAll('.opts'))) {
      grp.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        for (const x of Array.from(grp.querySelectorAll('button'))) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        got[(grp as HTMLElement).dataset.q ?? 'choice'] = Number(b.dataset.v);
      });
    }
    this.scrim.classList.add('is-on');
    this.scrim.parentElement?.classList.add('is-modal');
  }

  private closeCard(): void {
    this.scrim.classList.remove('is-on');
    this.scrim.parentElement?.classList.remove('is-modal');
  }

  private plainHtml(c: CardData): string {
    const p = c.plain ?? { title: c.kind };
    return `
      ${p.kicker ? `<div class="k">${esc(p.kicker)}</div>` : ''}
      <h2>${esc(p.title)}</h2>
      ${p.sub ? `<div class="sub">${esc(p.sub)}</div>` : ''}
      ${p.rows && p.rows.length ? `<div class="ba-stats">${p.rows.map(([v, l]) => `<div class="ba-stat"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join('')}</div>` : ''}
      ${p.lines && p.lines.length ? `<ul class="ba-records">${p.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
  }

  private endingHtml(d: EndingData): string {
    const s = d.summary, now = d.now;
    const weekSec = d.weekActiveSec;
    const tide = d.tideWeeks;
    const activeMin = s.activeSec / 60;
    const dist = Object.entries(s.distanceM).filter(([, v]) => v > 5).sort((a, b) => b[1] - a[1]);
    const stats: [string, string][] = [];
    for (const [k, v] of dist.slice(0, 2)) stats.push([metres(v), `${k === 'swim' ? 'swum' : k === 'row' ? 'rowed' : k === 'fly' ? 'flown' : k === 'ride' ? 'ridden' : k === 'walk' ? 'walked' : 'by boat'}`]);
    // a count is shown only for the kind of travel it belongs to (the stroke detector also ticks
    // now and then while someone kicks; that is not rowing)
    if (s.kicks && (s.distanceM.swim ?? 0) > 5) stats.push([String(s.kicks), 'kicks']);
    if (s.strokes && (s.distanceM.row ?? 0) > 5) stats.push([String(s.strokes), 'strokes']);
    if (s.steps && ((s.distanceM.walk ?? 0) > 5 || (s.distanceM.ride ?? 0) > 5)) stats.push([String(s.steps), 'steps']);
    if (s.flaps) stats.push([String(s.flaps), 'wing beats']);
    if (s.bestBreachM > 0) stats.push([`${s.bestBreachM.toFixed(1)} m`, 'best breach']);
    if (s.places.length) stats.push([String(s.places.length), s.newPlaces.length ? `places, ${s.newPlaces.length} new` : 'places']);
    const headline = s.activeSec >= 60
      ? `<b>${activeMin < 10 ? activeMin.toFixed(1) : Math.round(activeMin)}</b> active minutes`
      : s.activeSec >= 5 ? `<b>${Math.round(s.activeSec)}</b> active seconds` : 'A look around';
    const sub = s.activeSec >= 5
      ? `of ${mmss(s.playSec)} in the world. Active means your body was doing the work: kicking, rowing, stepping, flying.`
      : `${mmss(s.playSec)} in the world. Play with your body and the minutes you move are counted here.`;
    const records = [...s.newPlaces.map((id) => `Found ${d.placeNames[id] ?? id}`), ...s.records];
    const maxMin = WEEK_MARKS_MIN[1] * 1.12;
    const pct = (m: number): number => Math.min(100, (m / maxMin) * 100);
    const kept = weekSec >= TIDE_KEEP_SEC;
    const dayNames = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const days = dayNames.map((n, i) => {
      const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      return `<span class="${d.weekDays.includes(dayKey(day)) ? 'on' : ''}">${n}</span>`;
    }).join('');
    const tideLine = kept
      ? (tide > 1 ? `The tide is in: <b>${tide} weeks</b> running.` : 'The tide is in for this week.')
      : `Five active minutes this week keeps the tide in. <b>${mmss(Math.max(0, TIDE_KEEP_SEC - weekSec))}</b> to go.`;
    return `
      <div class="k">Session · ${esc(now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }))}</div>
      <h2>${headline}</h2>
      <div class="sub">${esc(sub)}</div>
      ${stats.length ? `<div class="ba-stats">${stats.map(([v, l]) => `<div class="ba-stat"><div class="v">${esc(v)}</div><div class="l">${esc(l)}</div></div>`).join('')}</div>` : ''}
      ${records.length ? `<ul class="ba-records">${records.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <div class="ba-tide">
        <div class="row"><span>${tideLine}</span><span class="num">${Math.floor(weekSec / 60)} min this week</span></div>
        <div class="bar"><i style="width:${pct(weekSec / 60).toFixed(1)}%"></i>
          <u style="left:${pct(TIDE_KEEP_SEC / 60).toFixed(1)}%"><span>tide</span></u>
          <u style="left:${pct(WEEK_MARKS_MIN[0]).toFixed(1)}%"><span>${WEEK_MARKS_MIN[0]} min</span></u>
          <u style="left:${pct(WEEK_MARKS_MIN[1]).toFixed(1)}%"><span>${WEEK_MARKS_MIN[1]} min</span></u></div>
        <div class="days">${days}</div>
      </div>
      <div class="ba-ask">
        <div><div class="q">How did that feel?</div><div class="opts" data-q="felt">${['Bad', 'Meh', 'Fine', 'Good', 'Great'].map((t, i) => `<button type="button" data-v="${i + 1}" aria-pressed="false">${t}</button>`).join('')}</div></div>
        <div><div class="q">How hard was it?</div><div class="opts" data-q="effort">${['Easy', 'Light', 'Some', 'Hard', 'Max'].map((t, i) => `<button type="button" data-v="${i + 1}" aria-pressed="false">${t}</button>`).join('')}</div></div>
      </div>`;
  }

  private guideHtml(d: GuideData): string {
    const cells = d.places.map((p) => (p.found
      ? `<div class="p"><div class="n">${esc(p.name)}</div><div class="b">${esc(p.text)}</div><div class="m">first ${esc(p.found.first)} · ${p.found.visits} visit${p.found.visits === 1 ? '' : 's'}</div></div>`
      : `<div class="p unknown"><div class="n">Not found yet</div><div class="b">Somewhere around the island.</div></div>`)).join('');
    const sections = d.sections.map((sec) => `
      <div class="k" style="margin-bottom:8px">${esc(sec.title)}</div>
      <ul class="ba-passages">${sec.rows.map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`).join('');
    return `
      <div class="k">Field guide</div>
      <h2><b>${d.found}</b> of ${d.total} places</h2>
      <div class="sub">The world notices where you go. Nothing here needs unlocking: go and look.</div>
      <div class="ba-guide">${cells}</div>${sections}`;
  }
}
