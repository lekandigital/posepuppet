// Timed passages between places (02 The Current owns this file and play/Passages.ts). The clock
// starts when the player leaves one end and stops when they arrive at the other; nothing is asked
// of them. What the version 2 progress document adds:
//
//   marks    low water for clearing it, high water at the player's own par, spring tide for
//            clearly beating it (par is their own recent times: progress/marks.ts)
//   ghost    the best run swims it again beside the player, as a translucent dolphin (for a boat
//            or an aircraft, until their owners supply a model: a point of light)
//   rivals   an authored ghost holds each passage, with a buoy at its far end that says who. The
//            one offered is the gentlest not yet beaten; beating them puts the player on the buoy
//            and brings the next (progress/rivals.ts; the runs are data, progress/rivals.data.ts)
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { Passages, TIDEWATER_PASSAGES } from './Passages';
import { isFreeBody } from '../director/events';
import { getBook } from '../core/book';
import { MARK_NAMES } from '../progress/marks';
import { buoyLine, holder, newlyBeaten, nextRival, routeKey } from '../progress/rivals';
import { RIVALS } from '../progress/rivals.data';
import { sampleGhost } from '../progress/ghost';
import { stage } from '../director/stage';

const fmtRun = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const FLASH_S = 6;

export default defineModule({
  id: 'play/passages',
  order: 60,
  install(k, a) {
    const arcade = a as Arcade;
    const places = k.registry.places;
    const book = getBook();
    const passages = new Passages(TIDEWATER_PASSAGES, places, (key) => arcade.progress.data.records.passages[key]);
    arcade.passages = passages;
    if (book) book.passageDefs = TIDEWATER_PASSAGES.map((d) => ({ id: d.id, name: d.name, chapter: d.chapter }));
    let flashUntil = -1;
    let buoyFor = '';

    /** the buoy at a passage's far end, and who holds it */
    const showBuoy = (id: string, kind: string, name: string): void => {
      const def = TIDEWATER_PASSAGES.find((d) => d.id === id);
      const to = def ? places.byId(def.to) : null;
      const pos = to ? places.pos(to) : null;
      const on = `passage:${id}`;
      const h = holder(RIVALS, kind, on, arcade.progress.data.rivals.beaten[routeKey(kind, on)] ?? []);
      if (!pos || (!h.rival && !h.you)) { k.markers.clear('passage:buoy'); k.markers.clear('passage:buoy:l'); buoyFor = ''; return; }
      k.markers.set({ id: 'passage:buoy', kind: 'buoy', x: pos.x, y: 0, z: pos.z });
      k.markers.set({ id: 'passage:buoy:l', kind: 'label', x: pos.x, y: 3, z: pos.z, label: buoyLine(h, name) });
      buoyFor = id;
    };

    k.registry.systems.add({
      id: 'play/passages', order: 40,
      update(f) {
        const s = f.player;
        // A body that asks nothing (a craft of chapter 0: the flying animals) is never timed: no
        // passage starts under it, and one in hand when it is boarded is put down without a word.
        if (f.mode === 'arcade' && arcade.fleet.active && isFreeBody(k.registry.craft.get(arcade.fleet.active.id))) {
          if (passages.run) { passages.cancel(); stage.own = null; stage.rival = null; }
          if (k.hud.number.get('passage')) k.hud.number.set('passage', null);
          flashUntil = -1;
          return;
        }
        const pe = passages.update(f.dt, s, s.kind, f.places);
        if (pe.started) {
          const def = pe.started.def;
          k.bus.emit('passage:start', { id: def.id, name: def.name, kind: s.kind, best: pe.started.best });
          // the player's own best run, and the rival who holds the passage, set off with them
          const on = `passage:${def.id}`;
          const own = arcade.progress.passageGhost(passages.key(def, s.kind));
          stage.own = own ? { run: own, t: 0, label: 'your best' } : null;
          const rival = nextRival(RIVALS, s.kind, on, arcade.progress.data.rivals.beaten[routeKey(s.kind, on)] ?? []);
          stage.rival = rival ? { run: rival.run, t: 0, label: rival.name } : null;
          showBuoy(def.id, s.kind, def.name);
        }
        if (pe.abandoned) { k.bus.emit('passage:abandon', { id: pe.abandoned.def.id, kind: pe.abandoned.kind }); stage.own = null; stage.rival = null; }
        if (pe.finished) {
          const { run, seconds } = pe.finished;
          const prev = run.best;
          const key = passages.key(run.def, s.kind);
          const on = `passage:${run.def.id}`;
          // judged against the player's own par (their recent times here), before this one is added to them
          const out = arcade.progress.result(`passage:${key}`, seconds, { better: 'lower', unit: 's' });
          const best = arcade.session.passage(key, seconds, run.path, run.def.name, out.mark);
          if (book) book.mark(`passage:${key}`, run.def.name, out.mark, out.newMark);
          // every rival this run was quicker than is beaten (one good run can pass two)
          const route = routeKey(s.kind, on);
          const beaten = arcade.progress.data.rivals.beaten[route] ?? (arcade.progress.data.rivals.beaten[route] = []);
          const passed = newlyBeaten(RIVALS, s.kind, on, beaten, seconds);
          for (const r of passed) { beaten.push(r.id); k.bus.emit('rival:beaten', { rival: r.id, on }); arcade.log('rival', `${r.id} on ${run.def.id}`); }
          if (passed.length) {
            const h = holder(RIVALS, s.kind, on, beaten);
            k.hud.toast.show({ text: h.you ? `You hold ${run.def.name.toLowerCase()} now.` : `You passed ${passed[passed.length - 1].name}. ${h.rival ? `${h.rival.name} holds it still.` : ''}`, ms: 5200 });
          }
          arcade.progress.save();
          stage.own = null; stage.rival = null;
          showBuoy(run.def.id, s.kind, run.def.name);
          k.bus.emit('passage:end', { id: run.def.id, name: run.def.name, kind: s.kind, seconds, best, prev });
          arcade.log('passage', `${run.def.id} ${seconds}s${best ? ' best' : ''} mark ${out.mark}`);
          // the result stays up for a few seconds
          k.hud.number.set('passage', {
            style: 'timer', label: `${run.def.name} · ${MARK_NAMES[out.mark]}`, value: fmtRun(seconds), tone: best || out.mark >= 2 ? 'ahead' : '',
            foot: best ? (prev === null ? 'First time. That is the one to beat.' : `Your best, by ${(prev - seconds).toFixed(1)} s`) : `Your best is ${fmtRun(prev ?? seconds)}`,
          });
          flashUntil = f.t + FLASH_S;
        } else if (passages.run) {
          const r = passages.run;
          flashUntil = -1;
          if (stage.own) stage.own.t = r.t;
          if (stage.rival) stage.rival.t = r.t;
          const ahead = stage.rival ? stage.rival.label : '';
          // One number at a time: while an event of the outing has its own up (or its result), the
          // passage goes on being timed and says nothing (looked at 2026-12-09: two clocks at once).
          const busy = k.hud.number.entries().some(([key, n]) => key !== 'passage' && n.style === 'big');
          if (busy) { if (k.hud.number.get('passage')) k.hud.number.set('passage', null); }
          else k.hud.number.set('passage', { style: 'timer', label: r.def.name, value: fmtRun(r.t), foot: ahead ? `${ahead} holds it` : r.best === null ? 'no time yet' : `best ${fmtRun(r.best)}` });
        } else if (pe.abandoned || (flashUntil >= 0 && f.t > flashUntil)) {
          flashUntil = -1;
          k.hud.number.set('passage', null);
        } else if (flashUntil < 0 && k.hud.number.get('passage')) k.hud.number.set('passage', null);
        // A ghost that has no model to be drawn with (a run by boat or by air) is a point of light,
        // as it was. A swimmer's ghost is drawn as a dolphin by the director (director/module.ts).
        const dot = stage.own && stage.own.run.kind !== 'swim' ? sampleGhost(stage.own.run, stage.own.t) : null;
        if (dot) k.markers.set({ id: 'passage:ghost', kind: 'ghost', x: dot.x, y: dot.y, z: dot.z, label: 'your best' });
        else k.markers.clear('passage:ghost');
        // the buoy is taken in once the player has left the passage's waters
        if (buoyFor && !passages.run && flashUntil < 0) { const m = k.markers.get('passage:buoy'); if (m && Math.hypot(m.x - s.x, m.z - s.z) > 140) { k.markers.clear('passage:buoy'); k.markers.clear('passage:buoy:l'); buoyFor = ''; } }
      },
    });

    k.registry.state.add('passage', () => (passages.run ? { id: passages.run.def.id, t: passages.run.t, best: passages.run.best, ghost: !!stage.own, rival: stage.rival ? stage.rival.label : null } : null));

    // a page of the field guide: this kind of travel's best times, with the mark held on each
    arcade.guide.set('passages', () => {
      const kind = arcade.sample().kind;
      const defs = TIDEWATER_PASSAGES.filter((d) => places.byId(d.from) && places.byId(d.to));
      return {
        title: `Passages · ${arcade.label(kind)}`,
        rows: defs.map((d): [string, string] => {
          const r = arcade.progress.data.records.passages[`${kind}:${d.id}`];
          const m = arcade.progress.data.marks[`passage:${kind}:${d.id}`];
          return [d.name, r ? `${fmtRun(r.bestS)}${m && m.mark ? ` · ${MARK_NAMES[m.mark]}` : ''}` : '—'];
        }),
      };
    });
  },
});
