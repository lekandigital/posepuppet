// The pace events (02 The Current): the pod run, against the tide, the escort beside the humpback,
// the narrows, and the monthly lighthouse run. Each is a small game with one plain number, placed
// somewhere real in the bay by the director. None adds physics: they read where the player is and
// how the player is moving, and say one thing about it.
//
// Each is a function that makes a card (kernel EventCard plus the director's optional extras,
// director/events.ts). They hold no DOM, no engine and no storage: marks and par come to them
// through the context.

import { lineLength, pointAlong, project, projectNear, type Pt } from '../../director/bay';
import { crossing, type Gate, type OutingContext, type OutingEvent } from '../../director/events';
import type { EventContext } from '../../kernel';

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const asOuting = (c: EventContext): OutingContext => c as OutingContext;

// ------------------------------------------------------------------ the pod run

/** Hold a rhythm to stay with the pod. The number is the seconds spent in it. */
export function podRun(): OutingEvent {
  let c: OutingContext | null = null;
  let inPod = 0, s = 0, v = 4, len = 0, gap = 0, mine = 0;
  const release = (): void => { c?.luma?.release(); for (const p of c?.pod ?? []) p.release(); };
  return {
    id: 'pod-run', body: 'dolphin', name: 'Pod run', effort: 'steady', seconds: [40, 75], usesLegs: true, unit: 's',
    needs: { depth: 3, room: 180 }, better: 'higher', demo: 'pace', ghost: false,
    course: (seconds, pace) => ({ room: seconds * clamp(pace, 3, 5.4) + 24, depth: 3 }),
    // (a swimmer who holds the pod's rhythm is in it for most of the run)
    par0: (seconds) => Math.round(seconds * 0.85),
    begin(ctx) {
      c = asOuting(ctx);
      inPod = 0; len = lineLength(c.course);
      // the pod swims at the player's own easy pace: staying with it is steadiness, not speed
      v = clamp(c.pace, 3.0, 5.4);
      // (where the player is along it is followed from the gate on: a course that comes back beside
      // itself must not put them on its way home)
      mine = projectNear(c.course, c.now(), 0, 0, 40).s;
      s = Math.min(len, mine + 7);
    },
    update(dt) {
      if (!c) return;
      const p = c.now();
      // (looking no more than ten metres on from where they last were: near a tight turn the way out and
      // the way back are both close by, and a longer look would put them on the wrong one)
      mine = projectNear(c.course, p, mine, 30, 10).s;
      gap = s - mine;
      // the pod holds its pace, eases when the player has dropped well back, and never runs away
      const speed = gap > 26 ? v * 0.5 : gap > 15 ? v * 0.82 : gap < 1.5 ? v * 1.15 : v;
      s = Math.min(len, s + speed * dt);
      const at = pointAlong(c.course, s);
      const rx = Math.cos(at.psi), rz = -Math.sin(at.psi), fx = Math.sin(at.psi), fz = Math.cos(at.psi);
      c.luma?.station(at.x, at.z, at.psi, speed);
      c.pod[0]?.station(at.x - fx * 5 - rx * 3.6, at.z - fz * 5 - rz * 3.6, at.psi, speed, 1.6);
      c.pod[1]?.station(at.x - fx * 6.5 + rx * 3.8, at.z - fz * 6.5 + rz * 3.8, at.psi, speed, 2.1);
      // "in the pod": within reach of its middle, which lies a few metres behind its leader
      const mx = at.x - fx * 4, mz = at.z - fz * 4;
      if (Math.hypot(p.x - mx, p.z - mz) <= 12.5 && p.speed > 0.8) inPod += dt;
    },
    number: () => Math.floor(inPod),
    cue: () => (gap > 14 ? 'The pod is just ahead. Find their rhythm.' : gap < -6 ? 'You have left them behind. Let them come up.' : 'In the pod. Hold it there.'),
    end() { const m = c ? c.markFor(Math.floor(inPod)) : 1; release(); return m; },
    abandon() { release(); },
  };
}

// ------------------------------------------------------------------ against the tide

/** Sustain a rhythm across the set of the tide. The number is the distance made good. */
export function againstTheTide(): OutingEvent {
  let c: OutingContext | null = null;
  let s0 = 0, made = 0, t = 0, len = 0;
  const clear = (): void => { c?.kernel.markers.clearAll('cur:tide:'); c?.luma?.release(); };
  return {
    id: 'against-the-tide', body: 'dolphin', name: 'Against the tide', effort: 'hard', seconds: [40, 60], usesLegs: true, unit: 'm',
    needs: { depth: 3, room: 240 }, better: 'higher', demo: 'pace',
    // room for a strong swimmer to keep going for the whole of it
    course: (seconds) => ({ room: seconds * 6.4 + 30, depth: 3 }),
    // (a held hard rhythm makes about a quarter more way than the player's easy pace)
    par0: (seconds, pace) => Math.round(seconds * clamp(pace, 2.8, 5.2) * 1.25),
    begin(ctx) {
      c = asOuting(ctx);
      len = lineLength(c.course); t = 0; made = 0;
      s0 = projectNear(c.course, c.now(), 0, 0, 40).s;
      // the player's own usual, and what would clearly beat it, as buoys on the water
      if (c.marks) {
        const names = ['high water', 'spring tide'];
        c.marks.forEach((m, i) => {
          if (s0 + m > len - 4) return;
          const at = pointAlong(c!.course, s0 + m);
          c!.kernel.markers.set({ id: `cur:tide:${i}`, kind: 'buoy', x: at.x, y: 0, z: at.z });
          c!.kernel.markers.set({ id: `cur:tide:l${i}`, kind: 'label', x: at.x, y: 2.6, z: at.z, label: names[i] });
        });
      }
    },
    update(dt) {
      if (!c) return;
      t += dt;
      // (made good ALONG the course, from where they last were on it: no credit for a course that comes back beside itself)
      made = Math.max(made, projectNear(c.course, c.now(), s0 + made, 20, 10).s - s0);
      // Luma swims the player's par beside them: a partner a little better than their usual
      if (c.luma && c.par) {
        const at = pointAlong(c.course, Math.min(len, s0 + (c.par * 1.05 * t) / Math.max(c.seconds, 1)));
        c.luma.station(at.x + Math.cos(at.psi) * 4, at.z - Math.sin(at.psi) * 4, at.psi, (c.par * 1.05) / Math.max(c.seconds, 1));
      }
    },
    number: () => Math.max(0, Math.round(made)),
    cue: () => (t < 4 ? 'The tide is against you. Lean on your rhythm.' : 'Hold it. Every length counts.'),
    done: () => made >= len - s0 - 3,
    end() { const m = c ? c.markFor(Math.round(made)) : 1; clear(); return m; },
    abandon() { clear(); },
  };
}

// ------------------------------------------------------------------ the escort

/** Swim beside the humpback, matching her pace. The number is the seconds alongside. */
export function escort(): OutingEvent {
  let c: OutingContext | null = null;
  let beside = 0, d = 99;
  let whaleNow: (() => Pt | null) | null = null;
  const card: OutingEvent & { bind(fn: () => Pt | null): void } = {
    id: 'escort', body: 'dolphin', name: 'The escort', effort: 'easy', seconds: [35, 90], usesLegs: false, unit: 's',
    needs: { depth: 6 }, better: 'higher', demo: 'none', peak: false, accept: 'near', ghost: false,
    par0: (seconds) => Math.round(seconds * 0.5),
    /** the director tells the card how to find her (the card holds no engine) */
    bind(fn) { whaleNow = fn; },
    target: () => (whaleNow ? whaleNow() : null),
    begin(ctx) { c = asOuting(ctx); beside = 0; d = 99; c.luma?.release(); },
    update(dt) {
      if (!c) return;
      const w = c.whale(), p = c.now();
      if (!w) return;
      d = Math.hypot(p.x - w.x, p.z - w.z);
      // alongside: within a body length and a half of her, and not far above or below
      if (d <= 19 && Math.abs(p.y - w.y) <= 11) beside += dt;
    },
    number: () => Math.floor(beside),
    cue: () => (d > 19 ? 'She is just there. Come up beside her.' : 'Beside her. She sets the pace.'),
    end: () => (c ? c.markFor(Math.floor(beside)) : 1),
  };
  return card;
}

// ------------------------------------------------------------------ the narrows

/** Thread a line of gates by leaning. The number is the clean passes. */
export function narrows(): OutingEvent {
  let c: OutingContext | null = null;
  let gates: Gate[] = [];
  let idx = 0, clean = 0;
  let prev: Pt | null = null;
  const clear = (): void => { c?.kernel.markers.clearAll('cur:narrows:'); c?.luma?.release(); };
  const show = (): void => {
    if (!c) return;
    c.kernel.markers.clearAll('cur:narrows:');
    // the next three gates stand; the ones behind are taken in
    for (let i = idx; i < Math.min(gates.length, idx + 3); i++) c.kernel.markers.set({ id: `cur:narrows:${i}`, kind: 'gate', x: gates[i].x, y: 0, z: gates[i].z, psi: gates[i].psi, width: gates[i].width });
  };
  return {
    id: 'narrows', body: 'dolphin', name: 'The narrows', effort: 'easy', seconds: [35, 70], usesLegs: false, unit: 'passes',
    needs: { depth: 3, room: 150 }, better: 'higher', demo: 'weave', peak: false, ghost: false,
    course: (seconds, pace) => ({ room: clamp(seconds * clamp(pace, 3, 5) * 0.8, 110, 220), depth: 3 }),
    par0: () => 4,
    begin(ctx) {
      c = asOuting(ctx);
      const len = lineLength(c.course);
      const n = clamp(Math.round(len / 27), 4, 7);
      gates = []; idx = 0; clean = 0; prev = null;
      for (let i = 0; i < n; i++) {
        const at = pointAlong(c.course, 20 + (i * (len - 30)) / Math.max(1, n - 1));
        // alternately to one side and the other; pulled back onto the line where the water is thin
        let off = (i % 2 === 0 ? 1 : -1) * 6.5;
        const gx = (o: number): number => at.x + Math.cos(at.psi) * o, gz = (o: number): number => at.z - Math.sin(at.psi) * o;
        if (c.depthAt(gx(off * 1.8), gz(off * 1.8)) < 2.4) off = c.depthAt(gx(-off * 1.8), gz(-off * 1.8)) >= 2.4 ? -off : 0;
        gates.push({ x: gx(off), z: gz(off), psi: at.psi, width: 8 });
      }
      show();
    },
    update() {
      if (!c || idx >= gates.length) return;
      const p = c.now(), here = { x: p.x, z: p.z };
      if (prev) {
        const x = crossing(gates[idx], prev, here, 60);
        if (x === 'through') { clean++; idx++; show(); } else if (x === 'past') { idx++; show(); }
      }
      prev = here;
    },
    number: () => clean,
    done: () => idx >= gates.length,
    cue: () => (idx >= gates.length ? `${clean} of ${gates.length} clean` : idx === 0 ? 'Thread the gates. Lean early, and wide.' : `${clean} clean. ${gates.length - idx} to go.`),
    end() { const m = c ? c.markFor(clean) : 1; clear(); return m; },
    abandon() { clear(); },
  };
}

// ------------------------------------------------------------------ the monthly lighthouse run

/** The same route every month, with last month's run beside you: the one place the game says
 *  plainly how much cleaner you have become. The number is the time. */
export const LIGHTHOUSE_COURSE = ['pier', 'basin', 'eastdeep', 'eastmouth', 'point'];

export function lighthouseRun(): OutingEvent {
  let c: OutingContext | null = null;
  let t = 0, finished = false, len = 0;
  return {
    id: 'lighthouse-run', body: 'dolphin', name: 'The lighthouse run', effort: 'steady', seconds: [70, 170], usesLegs: true, unit: 's',
    needs: { depth: 3, chapter: 6 }, better: 'lower', demo: 'pace', peak: true, special: true, ghost: true,
    course: () => ({ via: LIGHTHOUSE_COURSE, depth: 3 }),
    format: (n) => `${Math.floor(n / 60)}:${(n % 60).toFixed(1).padStart(4, '0')}`,
    begin(ctx) { c = asOuting(ctx); t = 0; finished = false; len = lineLength(c.course); },
    update(dt) {
      if (!c || finished) return;
      t += dt;
      const p = c.now();
      const end = c.course[c.course.length - 1];
      if (project(c.course, p).s >= len - 6 || Math.hypot(p.x - end.x, p.z - end.z) < 12) finished = true;
    },
    number: () => Math.round(t * 10) / 10,
    done: () => finished,
    cue: () => 'Out to the point, the way you always go.',
    // an unfinished run is not a time
    end: () => (finished && c ? c.markFor(Math.round(t * 10) / 10) : 0),
  };
}
