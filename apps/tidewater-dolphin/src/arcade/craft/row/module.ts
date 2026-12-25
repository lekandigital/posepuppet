// Rowing — the single scull and the rowboat (03 Oars owns this directory).
// The boats lie on the shore side of the float, bows west.
//
// The berths are sized to the real hulls: the scull is 8.05 m with riggers 0.79 m out from her
// centreline (so she lies 0.95 m off the float's edge, as the rowboat does); the rowboat is 4.06 m,
// a little longer than the stand-in was, and takes the float from x 39.5 to 43.5 on the shore side.
//
// What this module does once the arcade exists:
//   - calibration: the player's own reach and comfortable rate, learnt from their strokes and kept
//     in the progress document's `row` section (./calibration.ts; 01's calibration object will
//     supply it once it exists), given to the tracker when they board;
//   - the interface, as data in the kernel's slots (07 Glass draws them): the rhythm ring pulses on
//     every counted stroke and carries the run's tier, a cue when a power ten is there for the
//     taking, the number during a power ten taken in open rowing;
//   - `window.__ARCADE.state(['row']).row`: where a rower sits and holds in each boat, for prompt 12.
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import { FLOAT } from '../../world/DockSite.js';
import { RowingCraft } from './RowingBoat.js';
import { BOATS, anchorsOf } from './boats';
import { RowCalibrator, reachFor, DEFAULT_ROW_CALIBRATION, type RowCalibration } from './calibration';
import type { Run } from './run';

const WEST = -Math.PI / 2;

// One event of rowing's own, added to the bus's vocabulary as kernel/events.ts says to (First Light
// folds it in): the moment the working blades leave the water. With `row:catch` and the hull's speed
// in the craft telemetry (`u`, and `wet` while a blade is in), sound has the three moments of a
// stroke; `stroke` itself comes when the stroke is counted, which for a body is a little later.
declare module '../../kernel/events' {
  interface ArcadeEvents { 'row:release': { craft: string; speed: number } }
}

interface RowCraftLike {
  kind: string; id: string; strokes: number; speed: number; mode: string; run: Run;
  last: { quality: number; length: number; hinge: number; rate: number; amp: number };
  calibratedReach?: number;
  onStroke?: (last: { amp: number; rate: number }) => void;
  telemetry(): Record<string, unknown>; grips(): unknown;
  /** rowing's two points of the water query, shared by every rowing boat (./water.js) */
  water?: { reserve(q: unknown): number | undefined; slot: number | undefined };
}

export default defineModule({
  id: 'craft/row',
  order: 30,
  register(k) {
    k.registry.craft.add({
      id: 'rowboat', kind: 'row', name: 'Rowboat', chapter: 2, order: 10, loadingText: 'Bringing the boats round…',
      berth: { x: 41.5, z: FLOAT.z - FLOAT.halfW - 0.95, psi: WEST, tie: 'boat' },
      create: (world) => RowingCraft.make('rowboat', world) as never,
    });
    k.registry.craft.add({
      id: 'scull', kind: 'row', name: 'Single scull', chapter: 2, order: 11, loadingText: 'Bringing the boats round…',
      berth: { x: 27, z: FLOAT.z - FLOAT.halfW - 0.95, psi: WEST, tie: 'boat' },
      create: (world) => RowingCraft.make('scull', world) as never,
    });
  },
  install(k, a) {
    // 01 The Verb's calibration object, when that branch is in the build: rowing's part is `extra.row`
    // (01's decision of 2026-12-06, "The calibration object, and how 03 and 05 add to it")
    const arcade = a as Arcade & { verb?: { calibration?(): { extra?: { row?: Partial<RowCalibration> & { strokeLength?: number } } } | null } };
    const fromVerb = (): Partial<RowCalibration> => {
      const r = arcade.verb?.calibration?.()?.extra?.row;
      if (!r) return {};
      const reach = r.reach ?? r.strokeLength;
      return { ...(reach ? { reach, strokes: Math.max(r.strokes ?? 0, 12) } : {}), ...(r.rate ? { rate: r.rate } : {}) };
    };
    const app = arcade.app;
    const rowCraft = (): RowCraftLike[] => (arcade.fleet.crafts as unknown as RowCraftLike[]).filter((c) => c.kind === 'row');

    // ---- rowing's two water-query points, asked for here: at rowing's own place in the order of
    // installation (30: before the flight's skim at 45 and the director at 80), not on a boat's first
    // frame. With no rowing boat in the fleet (?crafts=) nothing is asked for. (./water.js, reserve)
    {
      const first = rowCraft()[0], q = (app as unknown as { query?: unknown }).query;
      if (first && first.water && q) first.water.reserve(q);
    }
    const aboard = (): RowCraftLike | null => {
      const c = arcade.fleet.active as unknown as RowCraftLike | null;
      return app.playerMode === 'arcade' && c && c.kind === 'row' ? c : null;
    };

    // ---- calibration: the player's reach and rate, learnt from play, kept with their progress
    const store = arcade.progress.section('row', { calibration: { amps: [] as number[], rates: [] as number[], strokes: 0 } });
    const cal = new RowCalibrator(store.data.calibration);
    const calibration = (): RowCalibration => ({ ...DEFAULT_ROW_CALIBRATION, ...cal.result(), ...fromVerb() });
    const forced = k.flags.number('rowReach', 0);
    const giveReach = (): void => { for (const c of rowCraft()) c.calibratedReach = forced > 0 ? forced : reachFor(calibration()); };
    let unsaved = 0;
    const save = (): void => { if (!unsaved) return; unsaved = 0; store.data.calibration = cal.store(); store.save(); giveReach(); };
    for (const c of rowCraft()) c.onStroke = (last) => { if (c.mode !== 'body') return; cal.add(last.amp, last.rate); if (++unsaved >= 12) save(); };
    giveReach();
    k.bus.on('craft:leave', (d) => { if (d.kind === 'row') save(); });

    // ---- the interface, as data
    let lit = false;
    let tenShownT = 0;
    let lastTenSeen: unknown = null;
    // the cue slot is shared (the director, the verb's teaching lines): say a line once when it
    // changes, and take down only a line that is still this module's own
    let myCue: { text: string; glyph?: string } | null = null;
    const cue = (text: string | null): void => {
      if (text === (myCue ? myCue.text : null)) return;
      if (!text) { if (k.hud.cue.get() === myCue) k.hud.cue.set(null); myCue = null; return; }
      myCue = { text, glyph: 'row' };
      k.hud.cue.set(myCue);
    };
    k.registry.systems.add({
      id: 'craft/row', order: 36,
      update(f) {
        const c = aboard();
        if (!c) {
          if (lit) { lit = false; k.hud.ring.set(null); k.hud.number.set('row:ten', null); cue(null); }
          return;
        }
        lit = true;
        const run = c.run, ten = run.ten;
        k.hud.ring.set({ beat: c.strokes, quality: c.last.quality, tier: run.tier, coil: ten ? ten.strokes.length / 10 : run.armed ? 1 : 0 });
        // an event in hand speaks for itself (events/row sets its own number and cue)
        if (k.hud.number.get('row:event')) { k.hud.number.set('row:ten', null); cue(null); lastTenSeen = run.lastTen; tenShownT = 0; return; }
        if (ten) {
          k.hud.number.set('row:ten', { style: 'big', label: 'Power ten', phase: 'sprint', value: String(ten.strokes.length), unit: 'of 10', meter: ten.strokes.length / 10, cue: 'Reach, and pull right through', foot: `${c.speed.toFixed(1)} m/s`, footStrong: '' });
          cue(`Power ten: ${ten.strokes.length} of 10`);
        } else if (run.lastTen && run.lastTen !== lastTenSeen) {
          // the result stays up for a few seconds
          tenShownT += f.dt;
          k.hud.number.set('row:ten', { style: 'big', label: 'Power ten', phase: 'result', value: run.lastTen.speed.toFixed(1), unit: 'm/s at the tenth', meter: 0, cue: `${run.lastTen.full} of ten were full length`, foot: '', footStrong: '' });
          cue(null);
          if (tenShownT > 6) { lastTenSeen = run.lastTen; tenShownT = 0; k.hud.number.set('row:ten', null); }
        } else {
          k.hud.number.set('row:ten', null);
          cue(run.armed ? 'Full run. Lift the rate for a power ten' : null);
        }
      },
    });

    // where a rower sits and holds in each boat (model frame), and, aboard, where the grips are now:
    // prompt 12 Crew seats a character from this (window.__ARCADE.state(['row']).row)
    k.registry.state.add('row', () => {
      const c = aboard();
      return {
        anchors: { scull: anchorsOf(BOATS.scull), rowboat: anchorsOf(BOATS.rowboat) },
        calibration: calibration(),
        aboard: c ? c.id : null,
        now: c ? { ...c.telemetry(), grips: c.grips() } : null,
      };
    });
  },
});
