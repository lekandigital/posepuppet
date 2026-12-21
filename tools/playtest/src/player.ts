// In-page closed-loop player. A policy (plain function, sent as source) looks at the game's own
// state — delayed by a human reaction time — and says what the body should do next; the streaming
// performer moves a rate-limited synthetic body toward that; the real Predictive Pose Continuity
// and body-input core turn the landmarks into BodySignals; the signals are published on the same
// two transports a camera-driven runtime uses. The game is never touched: no control keys, no test hooks.
//
// 09 Playtest Lab added:
//   - a PERSONA between the policy and the body (lib/personas.mjs): any policy as any persona;
//   - a KEYBOARD player (the persona with no body): the policy's commands become held keys through
//     the game adapter's keymap, or the policy gives `keys` (the set held this step) and `mouse`;
//   - a record of EVERY event on the game's bus for the whole run (the bus keeps only its last 256),
//     stamped on the run's clock, for response times and outing timelines;
//   - what the body really did each step (the performer's truth, and how far it moved);
//   - results handed back in pieces, so a long run's record never has to cross in one call.
//
// Loaded after src/inject.ts (which times frames and samples state for the report).

// @ts-expect-error plain JS module shared with Node
import { createPerformer } from '../lib/performer.mjs';
// @ts-expect-error plain JS module shared with Node
import { createPersonaFilter } from '../lib/personas.mjs';
import { createChain } from './offline';

const ENVELOPE = 'bodyarcade.body-input.v1';
const W = window as unknown as Record<string, any>;

interface Cmd { pose?: Record<string, number>; kick?: any; dip?: any; row?: any; march?: any; flap?: any; wing?: any; sway?: any; dropout?: boolean; note?: string; done?: boolean; tag?: string;
  /** press one key (a menu choice a player would make with a hand: KeyB, KeyG, ...). Never a control key. */
  key?: string;
  /** the keys held this step (a keyboard player's controls): pressed when they appear, released when they go */
  keys?: string[];
  /** mouse movement this step, in counts (a keyboard-and-mouse player) */
  mouse?: { dx: number; dy: number };
  hesitating?: boolean; fault?: string }

const EVENT_CAP = 60000, PER_TYPE_CAP = 9000;

const st = {
  running: false, t0: 0, due: 0, stepMs: 1000 / 30, reactionMs: 220,
  /** where a held key is dispatched: 'window' (as always) or 'focus' (as a person's key arrives) */
  keysTo: 'window' as 'window' | 'focus',
  policy: null as null | ((s: any, t: number, mem: any, goal: any) => Cmd),
  sampler: null as null | (() => any),
  goal: null as any, mem: {} as any,
  perf: null as any, chain: null as any, bc: null as BroadcastChannel | null,
  seen: [] as { t: number; s: any }[],
  log: [] as any[], notes: [] as { t: number; note: string }[], errors: [] as string[],
  done: false, lastTag: '',
  /** hand landmark frames to the game's own body layer (window.__ARCADE.body.inject) instead of running the chain here */
  inject: false,
  persona: null as any, filter: null as any,
  keymap: null as null | ((cmd: Cmd, s: any) => { keys?: string[]; mouse?: { dx: number; dy: number }; unmapped?: string[] }),
  held: new Set<string>(), keyPresses: 0, unmapped: {} as Record<string, number>,
  events: [] as any[], perType: {} as Record<string, number>, dropped: {} as Record<string, number>, busOff: null as null | (() => void),
  travel: 0, calibrating: false, step: 0,
  /** what the interface told the player, each time it changed: { t, slot, text } */
  told: [] as { t: number; slot: string; text: string }[], lastTold: {} as Record<string, string>,
  /** what the game said about each outing when it ended (02 The Current's state().outing, if there is one) */
  outings: [] as any[],
};

const KEY_NAMES: Record<string, string> = { Space: ' ', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Control', AltLeft: 'Alt', Enter: 'Enter', Escape: 'Escape', Backspace: 'Backspace', Tab: 'Tab', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
function keyEvent(type: 'keydown' | 'keyup', code: string): void {
  const key = KEY_NAMES[code] ?? (code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code);
  const init = { code, key, bubbles: true, cancelable: true, shiftKey: st.held.has('ShiftLeft') || st.held.has('ShiftRight') };
  // ONCE, on the window, where every listener of the game is. (Until 2026-12-20 it was sent to the window and to the
  // document as well; the second bubbled up to the window, so every listener heard each key twice. A held key did not
  // mind; a key that toggles, like a view change, toggled twice. The policy's single `key:` below is Keel's and is left
  // as Keel wrote it: owners' policies were written against it.)
  // AS A PERSON'S KEY ARRIVES (`keysTo: 'focus'` on a policy, 2026-12-21): a real key press goes to the element that
  // has the focus (the body when nothing has) and travels down from the window and back up to it, so an interface that
  // takes a key on its way (07's cards stop it at the window's capture, or as it leaves the card) keeps it from the game.
  // A key dispatched ON the window is already at its target: nothing can stop it reaching the game's own listener there,
  // so "does the open menu keep keys from the game" cannot be asked that way (the lab asked it so until this date, and
  // read its own short cut as the game's fault). The default stays the window: owners' policies were written against it.
  if (st.keysTo === 'focus') {
    const a = document.activeElement;
    const target: EventTarget = a && a !== document.documentElement && (a as Element).isConnected ? a : document.body ?? window;
    target.dispatchEvent(new KeyboardEvent(type, { ...init, composed: true }));
    return;
  }
  window.dispatchEvent(new KeyboardEvent(type, init));
}
function holdKeys(want: string[]): void {
  const w = new Set(want);
  for (const k of [...st.held]) if (!w.has(k)) { st.held.delete(k); keyEvent('keyup', k); }
  for (const k of w) if (!st.held.has(k)) { st.held.add(k); st.keyPresses++; keyEvent('keydown', k); }
}
function moveMouse(m: { dx: number; dy: number }): void {
  // the game's own stand-in for a locked pointer when it has one (18 Flight: ?flyHarness), else a real mousemove
  if (W.__FLIGHT && typeof W.__FLIGHT.mouse === 'function') { W.__FLIGHT.mouse(m.dx, m.dy); return; }
  const ev = new MouseEvent('mousemove', { bubbles: true, movementX: m.dx, movementY: m.dy } as MouseEventInit);
  (document.pointerLockElement ?? document).dispatchEvent(ev);
}

/** a small, plain copy of an event's payload (the record is kept for the whole run) */
function trim(d: unknown): unknown {
  if (d === null || typeof d !== 'object') return d;
  try {
    const s = JSON.stringify(d);
    if (s.length <= 700) return JSON.parse(s);
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) if (v === null || typeof v !== 'object') o[k] = v;
    return o;
  } catch { return null; }
}
function record(e: any, early = false): void {
  const n = (st.perType[e.type] = (st.perType[e.type] ?? 0) + 1);
  if (st.events.length >= EVENT_CAP || n > PER_TYPE_CAP) { st.dropped[e.type] = (st.dropped[e.type] ?? 0) + 1; return; }
  const ev: any = { type: e.type, seq: e.seq, g: e.t, t: Math.round((e.ms - st.t0) * 10) / 10, d: trim(e.data) };
  if (early) ev.early = true;
  st.events.push(ev);
}
/**
 * What is on screen for the player to do or follow, as letters: c a cue, p a prompt, n a number, k a card.
 * Read from the interface slots themselves (kernel.hud), a few times a second. Text is noted when it changes.
 */
function hudDigest(t: number): string | undefined {
  const h = W.__ARCADE && W.__ARCADE.kernel && W.__ARCADE.kernel.hud;
  if (!h) return undefined;
  let u = '';
  const say = (slot: string, text: string) => { if (st.lastTold[slot] !== text) { st.lastTold[slot] = text; if (st.told.length < 4000) st.told.push({ t: Math.round(t), slot, text: text.slice(0, 160) }); } };
  try { const c = h.cue.get(); const x = c && c.text ? String(c.text) : ''; if (x) u += 'c'; say('cue', x); } catch { /* no such slot */ }
  try { const p = h.prompt.get(); const x = p && p.text ? String(p.text) : ''; if (x) u += 'p'; say('prompt', x); } catch { /* no such slot */ }
  try { const n = h.number.entries(); if (n.length) u += 'n'; say('number', n.map((e: any) => `${e[0]}: ${e[1] && e[1].label ? e[1].label : ''}`).join(' | ')); } catch { /* no such slot */ }
  try { const k = h.card.current; if (k) u += 'k'; say('card', k ? String(k.kind) : ''); } catch { /* no such slot */ }
  return u;
}
/** when an outing ends: keep what the game says it was (its plan and what was played) */
function keepOuting(): void {
  setTimeout(() => {
    try {
      const A = W.__ARCADE; if (!A || !A.state) return;
      const o = A.state(['outing', 'ending']);
      const last = o.outing && o.outing.last ? o.outing.last : null;
      const src = last || (o.outing ? { plan: o.outing.plan, actual: o.outing.actual } : null);
      if (!src || st.outings.length >= 40) return;
      const plan = src.plan || (o.outing && o.outing.plan) || null;
      st.outings.push(JSON.parse(JSON.stringify({ t: Math.round(performance.now() - st.t0), plan: plan ? { date: plan.date, length: plan.length, mood: plan.mood, totalSec: plan.totalSec, timeline: plan.timeline ?? null, events: plan.events ?? null } : null,
        actual: src.actual ?? null, finished: src.finished ?? true, ending: o.ending ? { title: o.ending.title ?? null, kicker: o.ending.kicker ?? null } : null })));
    } catch (e) { if (st.errors.length < 10) st.errors.push(`outing: ${String(e)}`); }
  }, 400);
}

/** listen to the game's bus as soon as there is one (window.__ARCADE.kernel.bus); what it already holds is taken first */
function attachBus(): void {
  if (st.busOff) return;
  const bus = W.__ARCADE && W.__ARCADE.kernel && W.__ARCADE.kernel.bus;
  if (!bus || typeof bus.onAny !== 'function') return;
  try { for (const e of bus.recent ? bus.recent(256) : []) record(e, true); } catch { /* an older bus */ }
  st.busOff = bus.onAny((e: any) => { if (!st.running) return; record(e); if (e.type === 'outing:end') keepOuting(); });
}

function tick(): void {
  if (!st.running) return;
  const now = performance.now() - st.t0;
  let guard = 0;
  while (now >= st.due && guard++ < 4) {
    const t = st.due;
    st.due += st.stepMs;
    st.step++;
    // when this step really ran (a busy page runs a step later than it was due; the bus stamps real time, so a
    // move must be stamped with it too, or every answer looks later than it was by however late the step ran)
    const ran = Math.round(now + (performance.now() - st.t0 - now));
    attachBus();
    let s: any = null;
    try { s = st.sampler ? st.sampler() : null; } catch (e) { if (st.errors.length < 10) st.errors.push(`sampler: ${String(e)}`); }
    st.seen.push({ t, s });
    while (st.seen.length > 2 && st.seen[1].t <= t - st.reactionMs) st.seen.shift();
    const delayed = st.seen[0].t <= t - st.reactionMs ? st.seen[0].s : st.seen[0].s; // oldest available
    let cmd: Cmd = {};
    try { cmd = (st.policy && delayed ? st.policy(delayed, t / 1000, st.mem, st.goal) : {}) || {}; } catch (e) { if (st.errors.length < 10) st.errors.push(`policy: ${String(e)}`); }
    if (cmd.note && (!st.notes.length || st.notes[st.notes.length - 1].note !== cmd.note)) st.notes.push({ t, note: cmd.note });
    if (cmd.key) {
      const init = { code: cmd.key, key: cmd.key.replace(/^Key/, '').toLowerCase(), bubbles: true };
      window.dispatchEvent(new KeyboardEvent('keydown', init));
      document.dispatchEvent(new KeyboardEvent('keydown', init));
      setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', init)); document.dispatchEvent(new KeyboardEvent('keyup', init)); }, 60);
    }
    if (cmd.done) st.done = true;
    const want = cmd; // what the policy asked for, before any persona
    const told = st.step % 6 === 1 ? hudDigest(t) : undefined;

    // ---- a keyboard player: no body. The command becomes held keys (and mouse counts).
    if (st.persona && st.persona.keys) {
      let keys = cmd.keys ?? [], mouse = cmd.mouse;
      if (st.keymap && !cmd.keys) {
        try { const k = st.keymap(cmd, s) || {}; keys = k.keys ?? []; mouse = mouse ?? k.mouse; for (const u of k.unmapped ?? []) st.unmapped[u] = (st.unmapped[u] ?? 0) + 1; }
        catch (e) { if (st.errors.length < 10) st.errors.push(`keymap: ${String(e)}`); }
      }
      holdKeys(cmd.done ? [] : keys);
      if (mouse && (mouse.dx || mouse.dy)) moveMouse(mouse);
      st.log.push({ t: Math.round(t), rt: ran, tag: cmd.tag ?? '', keys: [...st.held].join(' '),
        want: { lx: +(want.pose?.leanX ?? 0).toFixed(1), ly: +(want.pose?.leanY ?? 0).toFixed(1), kick: want.kick?.hz ?? 0, row: want.row?.spm ?? 0, march: want.march?.hz ?? 0, fwd: want.pose?.handsFwd ?? 0, out: want.pose?.armsOut ?? 0, cr: want.pose?.crouch ?? 0 },
        body: { lx: 0, ly: 0 }, sig: { lx: 0, ly: 0, conf: 0, swim: null, stroke: null, gait: null, ev: [] }, ...(told !== undefined ? { u: told } : {}) });
      continue;
    }
    if (cmd.keys) holdKeys(cmd.keys); else if (st.held.size) holdKeys([]);
    if (cmd.mouse && (cmd.mouse.dx || cmd.mouse.dy)) moveMouse(cmd.mouse);

    // ---- the persona: what the body will really be asked to do
    if (st.filter) {
      const body = s && s.body;
      const ready = st.inject ? !!(body && body.calibrated) : !(body && body.source !== 'none' && body.calibrated === false);
      if (st.step % 10 === 1) { try { const v = W.__ARCADE && W.__ARCADE.state ? W.__ARCADE.state(['verb']).verb : null; st.calibrating = !!(v && v.trial); } catch { st.calibrating = false; } }
      try { cmd = st.filter.apply(cmd, t / 1000, { ready, calibrating: st.calibrating }); } catch (e) { if (st.errors.length < 10) st.errors.push(`persona: ${String(e)}`); }
    }
    const { frame, truth } = st.perf.step(st.stepMs / 1000, cmd);
    st.travel += truth.travel ?? 0;
    frame.tsMs = Math.round(t);
    let sig: any;
    const layer = st.inject ? (W.__ARCADE && W.__ARCADE.body) : null;
    if (layer) {
      // the game's body layer runs continuity + body-input itself, and its own standing start decides
      // when signals reach the game: this is the path a camera takes, minus the detector
      sig = layer.inject(frame);
    } else {
      sig = st.chain.push(frame);
      try {
        st.bc?.postMessage(sig);
        window.postMessage({ t: ENVELOPE, signal: sig }, '*');
      } catch (e) { if (st.errors.length < 10) st.errors.push(String(e)); }
    }
    const entry: any = {
      t: Math.round(t), rt: ran, tag: want.tag ?? '',
      want: { lx: +(want.pose?.leanX ?? 0).toFixed(1), ly: +(want.pose?.leanY ?? 0).toFixed(1), kick: want.kick?.hz ?? 0, row: want.row?.spm ?? 0, march: want.march?.hz ?? 0, fwd: want.pose?.handsFwd ?? 0, out: want.pose?.armsOut ?? 0, cr: want.pose?.crouch ?? 0 },
      body: { lx: +truth.pose.leanX.toFixed(1), ly: +truth.pose.leanY.toFixed(1) },
      // what the body did (after the persona and its own limits): crouch, arms up, arms out, the rhythm in hand and its
      // rate, metres the main joints moved this step
      b: { cr: +truth.pose.crouch.toFixed(2), up: +truth.pose.armsUp.toFixed(2), out: +truth.pose.armsOut.toFixed(2), kick: cmd.kick ? +(cmd.kick.hz ?? 0).toFixed(2) : 0, ka: cmd.kick ? +(cmd.kick.amp ?? 0.25).toFixed(3) : 0, dip: truth.dip || 0, row: cmd.row ? +(cmd.row.spm ?? 0).toFixed(1) : 0, flap: (cmd.flap && cmd.flap.hz) || (cmd.wing && cmd.wing.hz) || 0, tr: +(truth.travel ?? 0).toFixed(4) },
      sig: { lx: sig.axes.leanX, ly: sig.axes.leanY, conf: sig.confidence, swim: sig.swim ? [sig.swim.count, sig.swim.rate] : null, stroke: sig.stroke ? [sig.stroke.count, sig.stroke.rate] : null, gait: sig.gait ? [sig.gait.count, sig.gait.cadence] : null, legs: sig.legs ? [sig.legs.squatDepth, sig.legs.burst, sig.legs.hops] : undefined, flap: sig.flap ? [sig.flap.count, sig.flap.rate] : undefined, ev: sig.events },
    };
    if (cmd.hesitating) entry.h = 1;
    if (cmd.fault) entry.f = cmd.fault;
    if (cmd.dropout) entry.drop = 1;
    if (st.held.size) entry.keys = [...st.held].join(' ');
    if (told !== undefined) entry.u = told;
    st.log.push(entry);
  }
  if (now >= st.due + 500) st.due = now; // the page stalled: do not replay a burst of stale frames
}

const PARTS: Record<string, () => any[]> = { log: () => st.log, events: () => st.events, notes: () => st.notes, told: () => st.told, outings: () => st.outings };

W.__PLAYER = {
  start(o: { policySrc: string; samplerSrc: string; goal?: any; reactionMs?: number; ppc?: boolean; performer?: any; inject?: boolean; persona?: any; keymapSrc?: string; keysTo?: 'window' | 'focus' }): number {
    st.policy = new Function(`return (${o.policySrc})`)();
    st.sampler = new Function(`return (${o.samplerSrc})`)();
    st.goal = o.goal ?? null;
    st.persona = o.persona ?? null;
    st.filter = st.persona && !st.persona.keys ? createPersonaFilter(st.persona) : null;
    st.keymap = o.keymapSrc ? new Function(`return (${o.keymapSrc})`)() : null;
    // a policy that wants to decide as its persona reads this (the lab's own tw-* policies do)
    st.mem = st.persona ? { lab: { persona: { id: st.persona.id, variant: st.persona.variant ?? null, style: st.persona.style, keys: !!st.persona.keys } } } : {};
    st.reactionMs = o.reactionMs ?? (st.persona ? st.persona.reactionMs : 220) ?? 220;
    st.inject = !!o.inject;
    st.keysTo = o.keysTo === 'focus' ? 'focus' : 'window';
    // a persona's body replaces the policy's own performer (a policy that names no persona plays as it always did)
    st.perf = createPerformer((st.persona && st.persona.performer) || o.performer || {});
    st.chain = createChain({ mirror: false, ppc: o.ppc ?? true });
    if (!st.bc) st.bc = new BroadcastChannel(ENVELOPE);
    st.seen = []; st.log = []; st.notes = []; st.errors = []; st.done = false;
    st.events = []; st.perType = {}; st.dropped = {}; st.travel = 0; st.step = 0; st.keyPresses = 0; st.unmapped = {}; st.told = []; st.lastTold = {}; st.outings = [];
    st.t0 = performance.now();
    st.due = 0;
    st.running = true;
    attachBus();
    return st.t0;
  },
  stop(): void { st.running = false; holdKeys([]); },
  progress(): { t: number; done: boolean; notes: number; steps: number } {
    return { t: st.running ? performance.now() - st.t0 : -1, done: st.done, notes: st.notes.length, steps: st.log.length };
  },
  dump(): unknown { return { t0: st.t0, log: st.log, notes: st.notes, errors: st.errors, mem: st.mem, events: st.events, lab: W.__PLAYER.meta().lab }; },
  /** everything but the long lists (read those with part()) */
  meta(): any {
    return { t0: st.t0, errors: st.errors, mem: st.mem, counts: { log: st.log.length, events: st.events.length, notes: st.notes.length, told: st.told.length, outings: st.outings.length },
      lab: { persona: st.persona ? { id: st.persona.id, variant: st.persona.variant ?? null, spec: st.persona.spec ?? st.persona.id } : null, filter: st.filter ? { ...st.filter.state, held: undefined, fault: undefined } : null,
        travelM: Math.round(st.travel * 1000) / 1000, keyPresses: st.keyPresses, unmapped: st.unmapped, bus: { heard: !!st.busOff, byType: st.perType, dropped: st.dropped }, reactionMs: st.reactionMs } };
  },
  /** a piece of one of the long lists: 'log' (every step), 'events' (the game's bus), 'notes' */
  part(name: string, from = 0, n = 4000): any[] { const a = PARTS[name] ? PARTS[name]() : []; return a.slice(from, from + n); },
};
setInterval(tick, 4);

export {};
