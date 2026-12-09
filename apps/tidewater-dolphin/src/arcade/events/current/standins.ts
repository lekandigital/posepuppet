// STAND-INS for the events other owners will register: the breach line, the deep hold and the
// porpoise sprint (01 The Verb), and the crossing under oars (03 Oars). They satisfy the same card
// so that whole outings can be played and tested before those prompts land. They are deliberately
// plain: they measure what today's game can already do (a leap, a depth, a time, a stroke count)
// and add no physics. Do not polish them.
//
// A stand-in is registered only when no card of that id is in the registry (director/module.ts
// does this on the first frame, after every module has installed), so the owner's card always wins
// and nothing is ever registered twice.

import { lineLength, pointAlong, projectNear } from '../../director/bay';
import type { OutingContext, OutingEvent } from '../../director/events';
import type { EventContext } from '../../kernel';

const asOuting = (c: EventContext): OutingContext => c as OutingContext;

/** Leaps along a line of buoys. The number is the metres of air in the run. `air()` is the total
 *  height of leaps measured since the game started (the director sums the bus's jump / air:apex). */
export function breachLineStandIn(air: () => number): OutingEvent {
  let c: OutingContext | null = null;
  let a0 = 0;
  const clear = (): void => { c?.kernel.markers.clearAll('cur:line:'); };
  return {
    id: 'breach-line', body: 'dolphin', name: 'Breach line', effort: 'hard', seconds: [45, 75], usesLegs: true, unit: 'm',
    needs: { depth: 8, room: 110 }, better: 'higher', demo: 'leap', standIn: true, ghost: false,
    course: () => ({ room: 120, depth: 8 }),
    // (about one leap of the game's present height every fifteen seconds)
    par0: (seconds) => Math.round(seconds * 1.5) / 10,
    begin(ctx) {
      c = asOuting(ctx);
      a0 = air();
      const len = lineLength(c.course);
      for (let i = 0; i < 5; i++) { const at = pointAlong(c.course, 16 + (i * (len - 24)) / 4); c.kernel.markers.set({ id: `cur:line:${i}`, kind: 'buoy', x: at.x + Math.cos(at.psi) * 5, y: 0, z: at.z - Math.sin(at.psi) * 5 }); }
    },
    update() {},
    number: () => Math.round((air() - a0) * 10) / 10,
    cue: () => 'Go deep, then race for the light. Every leap counts.',
    end() { const m = c ? c.markFor(Math.round((air() - a0) * 10) / 10) : 1; clear(); return m; },
    abandon() { clear(); },
  };
}

/** Stay down over a deep place. The number is the seconds held below five metres. */
export function deepHoldStandIn(): OutingEvent {
  let c: OutingContext | null = null;
  let held = 0;
  return {
    id: 'deep-hold', body: 'dolphin', name: 'Deep hold', effort: 'steady', seconds: [30, 50], usesLegs: true, unit: 's',
    needs: { depth: 10 }, better: 'higher', demo: 'dive', standIn: true, ghost: false,
    course: () => ({ depth: 10 }),
    par0: (seconds) => Math.round(seconds * 0.45),
    begin(ctx) { c = asOuting(ctx); held = 0; },
    update(dt) {
      if (!c) return;
      const p = c.now();
      if (p.depth >= 5 && Math.hypot(p.x - c.site.x, p.z - c.site.z) < 45) held += dt;
    },
    number: () => Math.floor(held),
    cue: () => (c && c.now().depth < 5 ? 'Down into the blue, and stay with it.' : 'Hold there. The light is waiting above.'),
    end: () => (c ? c.markFor(Math.floor(held)) : 1),
  };
}

/** A short straight course against the clock. The number is the time. */
export function porpoiseSprintStandIn(): OutingEvent {
  let c: OutingContext | null = null;
  let t = 0, finished = false, len = 0, along = 0;
  const clear = (): void => { c?.kernel.markers.clearAll('cur:sprint:'); };
  return {
    // (the times are those of 01's own card, which takes this one's place: planned for a minute, as it first was, a swimmer
    // finished it in 26 s and a peak ended at half its length)
    id: 'porpoise-sprint', body: 'dolphin', name: 'Porpoise sprint', effort: 'hard', seconds: [25, 40], usesLegs: true, unit: 's',
    needs: { depth: 4, room: 150 }, better: 'lower', demo: 'pace', standIn: true,
    course: () => ({ room: 150, depth: 4 }),
    format: (n) => n.toFixed(1),
    begin(ctx) {
      c = asOuting(ctx);
      t = 0; finished = false; len = lineLength(c.course); along = 0;
      const end = pointAlong(c.course, len);
      c.kernel.markers.set({ id: 'cur:sprint:end', kind: 'gate', x: end.x, y: 0, z: end.z, psi: end.psi, width: 10 });
    },
    update(dt) {
      if (!c || finished) return;
      t += dt;
      along = Math.max(along, projectNear(c.course, c.now(), along, 20, 10).s);
      if (along >= len - 2) finished = true;
    },
    number: () => Math.round(t * 10) / 10,
    done: () => finished,
    cue: () => 'Flat out to the far gate.',
    end() { const m = finished && c ? c.markFor(Math.round(t * 10) / 10) : 0; clear(); return m; },
    abandon() { clear(); },
  };
}

/** Long steady strokes to a far mark. The number is the metres made with each stroke. `strokes()`
 *  is the count of strokes since the game started (the director counts the bus's stroke events). */
export function crossingStandIn(body: string, strokes: () => number): OutingEvent {
  let c: OutingContext | null = null;
  let n0 = 0, s0 = 0, made = 0, len = 0, finished = false;
  const clear = (): void => { c?.kernel.markers.clearAll('cur:crossing:'); };
  return {
    id: 'crossing', body, name: 'The crossing', effort: 'steady', seconds: [50, 110], usesLegs: true, unit: 'm a stroke',
    needs: { depth: 2.6, room: 160, chapter: 2 }, better: 'higher', demo: 'none', standIn: true, peak: false, ghost: false,
    course: () => ({ room: 170, depth: 2.6, at: 'home' }),
    par0: () => 4,
    format: (n) => n.toFixed(1),
    begin(ctx) {
      c = asOuting(ctx);
      n0 = strokes(); len = lineLength(c.course); made = 0; finished = false;
      s0 = projectNear(c.course, c.now(), 0, 0, 40).s;
      const end = pointAlong(c.course, len);
      c.kernel.markers.set({ id: 'cur:crossing:end', kind: 'buoy', x: end.x, y: 0, z: end.z });
      c.kernel.markers.set({ id: 'cur:crossing:lbl', kind: 'label', x: end.x, y: 2.6, z: end.z, label: 'the far mark', clamp: true });
    },
    update() {
      if (!c || finished) return;
      made = Math.max(made, projectNear(c.course, c.now(), s0 + made, 20, 10).s - s0);
      if (made >= len - s0 - 8) finished = true;
    },
    number: () => { const n = strokes() - n0; return n > 0 ? Math.round((made / n) * 10) / 10 : 0; },
    done: () => finished,
    cue: () => 'Long and unhurried. Let her run between strokes.',
    end() { const n = strokes() - n0; const m = c && n > 2 ? c.markFor(Math.round((made / n) * 10) / 10) : 0; clear(); return m; },
    abandon() { clear(); },
  };
}
