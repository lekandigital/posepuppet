// The arcade layer's heads-up interface: the top bar, the place card, the passage timer and its
// ghost marker, the breach panel, the ending card and the field guide. Plain DOM in Tidewater's
// own tokens; the game keeps running behind the modal cards.

import type { Progress, SessionSummary } from '../core/Progress';
import { WEEK_MARKS_MIN, TIDE_KEEP_SEC, dayKey } from '../core/Progress';
import type { Place } from '../play/Places';
import type { PassageDef, PassageRun } from '../play/Passages';
import type { BreachState } from '../play/Breach';

const esc = (s: string): string => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const fmtRun = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const metres = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`);

export interface HudActions {
  onFinish(): void;
  onDone(felt: number | undefined, effort: number | undefined): void;
  onKeepGoing(): void;
  onBreach(): void;
  onGuide(): void;
}

export interface Projector {
  /** world point → CSS pixels, or null when behind the camera */
  (x: number, y: number, z: number): { x: number; y: number; dist: number } | null;
}

export class ArcadeHud {
  private bar: HTMLDivElement;
  private elLabel: HTMLSpanElement;
  private elActive: HTMLSpanElement;
  private elLive: HTMLSpanElement;
  private btnPlaces: HTMLButtonElement;
  private btnBreach: HTMLButtonElement;
  private place: HTMLDivElement;
  private placeTimer = 0;
  private run: HTMLDivElement;
  private ghost: HTMLDivElement;
  private mark: HTMLDivElement;
  private breach: HTMLDivElement;
  private inst: HTMLDivElement;
  private instCells: { k: HTMLElement; v: HTMLElement }[] = [];
  private scrim: HTMLDivElement;
  private card: HTMLDivElement;
  private felt: number | undefined;
  private effort: number | undefined;
  cardOpen: 'none' | 'ending' | 'guide' = 'none';

  constructor(root: HTMLElement, private actions: HudActions) {
    const el = document.createElement('div');
    el.innerHTML = `
      <div class="ba-bar ba-glass">
        <span class="seg"><span class="live"></span><span class="lbl"></span></span>
        <span class="seg"><small>active</small><span class="num act">0:00</span></span>
        <button class="places" type="button"></button>
        <button class="breach" type="button" aria-pressed="false">Breach</button>
        <button class="finish" type="button">Finish</button>
      </div>
      <div class="ba-place ba-glass"><div class="k"></div><div class="n"></div><div class="b"></div></div>
      <div class="ba-run ba-glass"><div class="nm"></div><div class="t">0:00.0</div><div class="d"></div></div>
      <div class="ba-mark"><i></i><span>your best</span></div>
      <div class="ba-mark ba-mark2"><i></i><span></span></div>
      <div class="ba-inst ba-glass"></div>
      <div class="ba-breach ba-glass"><div class="k"></div><div class="big"></div><div class="meter"><i></i></div><div class="cue"></div><div class="best"></div></div>
      <div class="ba-scrim"><div class="ba-card ba-glass"></div></div>`;
    while (el.firstChild) root.appendChild(el.firstChild);
    this.bar = root.querySelector('.ba-bar')!;
    this.elLabel = this.bar.querySelector('.lbl')!;
    this.elActive = this.bar.querySelector('.act')!;
    this.elLive = this.bar.querySelector('.live')!;
    this.btnPlaces = this.bar.querySelector('.places')!;
    this.btnBreach = this.bar.querySelector('.breach')!;
    this.place = root.querySelector('.ba-place')!;
    this.run = root.querySelector('.ba-run')!;
    this.ghost = root.querySelector('.ba-mark')!;
    this.mark = root.querySelector('.ba-mark2')!;
    this.breach = root.querySelector('.ba-breach')!;
    this.inst = root.querySelector('.ba-inst')!;
    this.scrim = root.querySelector('.ba-scrim')!;
    this.card = root.querySelector('.ba-card')!;
    this.bar.querySelector('.finish')!.addEventListener('click', () => this.actions.onFinish());
    this.btnPlaces.addEventListener('click', () => this.actions.onGuide());
    this.btnBreach.addEventListener('click', () => this.actions.onBreach());
    this.scrim.addEventListener('click', (e) => { if (e.target === this.scrim) this.closeCard(true); });
  }

  // ------------------------------------------------------------------ the bar

  setBar(o: { label: string; activeSec: number; activeNow: boolean; places: number; placesTotal: number; breachOn: boolean; breachAvailable: boolean }): void {
    if (this.elLabel.textContent !== o.label) this.elLabel.textContent = o.label;
    const t = mmss(o.activeSec);
    if (this.elActive.textContent !== t) this.elActive.textContent = t;
    this.elLive.classList.toggle('on', o.activeNow);
    const p = `Places ${o.places}/${o.placesTotal}`;
    if (this.btnPlaces.textContent !== p) this.btnPlaces.textContent = p;
    this.btnBreach.style.display = o.breachAvailable ? '' : 'none';
    this.btnBreach.setAttribute('aria-pressed', o.breachOn ? 'true' : 'false');
  }

  // ------------------------------------------------------------------ arriving

  showPlace(p: Place, first: boolean, found: number, total: number): void {
    this.place.querySelector('.k')!.innerHTML = first ? `<b>First visit</b> · ${found} of ${total} places` : 'You are at';
    this.place.querySelector('.n')!.textContent = p.name;
    this.place.querySelector('.b')!.textContent = first ? p.blurb : '';
    this.place.classList.add('is-on');
    window.clearTimeout(this.placeTimer);
    this.placeTimer = window.setTimeout(() => this.place.classList.remove('is-on'), first ? 6500 : 2600);
  }

  // ------------------------------------------------------------------ passages

  setRun(r: PassageRun | null, flash?: { def: PassageDef; seconds: number; best: boolean; prev: number | null }): void {
    if (flash) {
      this.run.querySelector('.nm')!.textContent = flash.def.name;
      this.run.querySelector('.t')!.textContent = fmtRun(flash.seconds);
      const d = this.run.querySelector('.d') as HTMLElement;
      d.textContent = flash.best ? (flash.prev === null ? 'First time. That is the one to beat.' : `Your best, by ${(flash.prev - flash.seconds).toFixed(1)} s`) : `Your best is ${fmtRun(flash.prev ?? flash.seconds)}`;
      d.className = 'd ' + (flash.best ? 'ahead' : '');
      this.run.classList.add('is-on');
      window.setTimeout(() => { if (!this.runLive) this.run.classList.remove('is-on'); }, 6000);
      this.runLive = false;
      return;
    }
    this.runLive = !!r;
    if (!r) { this.run.classList.remove('is-on'); return; }
    this.run.querySelector('.nm')!.textContent = r.def.name;
    this.run.querySelector('.t')!.textContent = fmtRun(r.t);
    const d = this.run.querySelector('.d') as HTMLElement;
    d.textContent = r.best === null ? 'no time yet' : `best ${fmtRun(r.best)}`;
    d.className = 'd';
    this.run.classList.add('is-on');
  }
  private runLive = false;

  setGhost(at: { x: number; y: number; z: number } | null, project: Projector): void {
    const p = at ? project(at.x, at.y, at.z) : null;
    if (!p) { this.ghost.classList.remove('is-on'); return; }
    const s = Math.max(0.5, Math.min(1.6, 14 / Math.max(p.dist, 1)));
    this.ghost.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${s.toFixed(2)})`;
    this.ghost.classList.add('is-on');
  }

  /** a labelled point in the world (clamped to the screen edge when it is off to one side or behind) */
  setMark(at: { x: number; y: number; z: number } | null, label: string, project: Projector): void {
    if (!at) { this.mark.classList.remove('is-on'); return; }
    const p = project(at.x, at.y, at.z);
    const W = window.innerWidth, H = window.innerHeight;
    let x: number, y: number;
    if (p) { x = Math.min(W - 90, Math.max(30, p.x)); y = Math.min(H - 120, Math.max(90, p.y)); }
    else { x = W / 2; y = H - 130; label = `${label} is behind you`; }
    const span = this.mark.querySelector('span')!;
    if (span.textContent !== label) span.textContent = label;
    this.mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    this.mark.classList.add('is-on');
  }

  // ------------------------------------------------------------------ a craft's read-outs

  /** label / value pairs for the craft in hand (speed, height, stroke rate ...), or null for none */
  setReadout(rows: [string, string][] | null): void {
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
      if (c.k.textContent !== r[0]) c.k.textContent = r[0];
      if (c.v.textContent !== r[1]) c.v.textContent = r[1];
    });
    this.inst.classList.add('is-on');
  }

  // ------------------------------------------------------------------ breach

  setBreach(b: BreachState | null): void {
    if (!b || b.phase === 'idle') { this.breach.classList.remove('is-on'); return; }
    this.breach.classList.add('is-on');
    this.breach.dataset.phase = b.phase;
    const k = this.breach.querySelector('.k')!;
    const big = this.breach.querySelector('.big')!;
    const meter = this.breach.querySelector('.meter i') as HTMLElement;
    const best = this.breach.querySelector('.best')!;
    if (b.phase === 'rhythm') {
      k.textContent = 'Breach · find your rhythm';
      big.innerHTML = `${Math.ceil(b.left)}<small>s</small>`;
      meter.style.width = `${Math.min(100, (b.kickRate / 2.4) * 100)}%`;
    } else if (b.phase === 'sprint') {
      k.textContent = 'Breach · sprint';
      big.innerHTML = `${b.speed.toFixed(1)}<small>m/s</small>`;
      meter.style.width = `${Math.min(100, (b.speed / 9) * 100)}%`;
    } else if (b.phase === 'air') {
      k.textContent = 'Breach · in the air';
      big.innerHTML = `${b.height.toFixed(1)}<small>m</small>`;
      meter.style.width = '100%';
    } else {
      k.textContent = b.isBest ? 'Breach · your highest yet' : 'Breach';
      big.innerHTML = b.result > 0 ? `${b.result.toFixed(1)}<small>m of air</small>` : '—';
      meter.style.width = '0%';
    }
    this.breach.querySelector('.cue')!.textContent = b.cue;
    best.innerHTML = b.best > 0 ? `best <b>${b.best.toFixed(1)} m</b> · round ${b.rounds + (b.phase === 'result' ? 0 : 1)}` : '';
  }

  // ------------------------------------------------------------------ the ending

  showEnding(s: SessionSummary, progress: Progress, placeNames: Record<string, string>, now = new Date()): void {
    this.felt = undefined;
    this.effort = undefined;
    const week = progress.thisWeek();
    const weekSec = week.activeSec;
    const tide = progress.tideWeeks();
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
    const records = [...s.newPlaces.map((id) => `Found ${placeNames[id] ?? id}`), ...s.records];
    const maxMin = WEEK_MARKS_MIN[1] * 1.12;
    const pct = (m: number): number => Math.min(100, (m / maxMin) * 100);
    const kept = weekSec >= TIDE_KEEP_SEC;
    const dayNames = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const days = dayNames.map((n, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      return `<span class="${week.days.includes(dayKey(d)) ? 'on' : ''}">${n}</span>`;
    }).join('');
    const tideLine = kept
      ? (tide > 1 ? `The tide is in: <b>${tide} weeks</b> running.` : 'The tide is in for this week.')
      : `Five active minutes this week keeps the tide in. <b>${mmss(Math.max(0, TIDE_KEEP_SEC - weekSec))}</b> to go.`;
    this.card.innerHTML = `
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
      </div>
      <div class="ba-actions"><button type="button" class="keep">Keep going</button><button type="button" class="primary done">Done for now</button></div>`;
    for (const grp of Array.from(this.card.querySelectorAll('.opts'))) {
      grp.addEventListener('click', (e) => {
        const b = (e.target as HTMLElement).closest('button');
        if (!b) return;
        for (const x of Array.from(grp.querySelectorAll('button'))) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        const v = Number(b.dataset.v);
        if ((grp as HTMLElement).dataset.q === 'felt') this.felt = v; else this.effort = v;
      });
    }
    this.card.querySelector('.keep')!.addEventListener('click', () => this.closeCard(true));
    this.card.querySelector('.done')!.addEventListener('click', () => { const f = this.felt, e = this.effort; this.closeCard(false); this.actions.onDone(f, e); });
    this.cardOpen = 'ending';
    this.scrim.classList.add('is-on');
    this.scrim.parentElement?.classList.add('is-modal');
  }

  // ------------------------------------------------------------------ the field guide

  showGuide(places: Place[], progress: Progress, passages: PassageDef[], kindLabel: string, kind: string): void {
    const found = progress.data.places;
    const cells = places.map((p) => {
      const f = found[p.id];
      return f
        ? `<div class="p"><div class="n">${esc(p.name)}</div><div class="b">${esc(p.blurb)}</div><div class="m">first ${esc(f.first)} · ${f.visits} visit${f.visits === 1 ? '' : 's'}</div></div>`
        : `<div class="p unknown"><div class="n">Not found yet</div><div class="b">Somewhere around the island.</div></div>`;
    }).join('');
    const rows = passages.map((d) => {
      const r = progress.data.records.passages[`${kind}:${d.id}`];
      return `<li><span>${esc(d.name)}</span><span>${r ? fmtRun(r.bestS) : '—'}</span></li>`;
    }).join('');
    this.card.innerHTML = `
      <div class="k">Field guide</div>
      <h2><b>${Object.keys(found).filter((id) => places.some((p) => p.id === id)).length}</b> of ${places.length} places</h2>
      <div class="sub">The world notices where you go. Nothing here needs unlocking: go and look.</div>
      <div class="ba-guide">${cells}</div>
      <div class="k" style="margin-bottom:8px">Passages · ${esc(kindLabel)}</div>
      <ul class="ba-passages">${rows}</ul>
      <div class="ba-actions"><button type="button" class="primary keep">Back to the water</button></div>`;
    this.card.querySelector('.keep')!.addEventListener('click', () => this.closeCard(true));
    this.cardOpen = 'guide';
    this.scrim.classList.add('is-on');
    this.scrim.parentElement?.classList.add('is-modal');
  }

  closeCard(notify: boolean): void {
    if (this.cardOpen === 'none') return;
    const was = this.cardOpen;
    this.cardOpen = 'none';
    this.scrim.classList.remove('is-on');
    this.scrim.parentElement?.classList.remove('is-modal');
    if (notify && was === 'ending') this.actions.onKeepGoing();
  }
}
