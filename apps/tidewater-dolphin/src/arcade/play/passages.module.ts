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
//
// And since 2026-12-24 a record is its COURSE'S and its BODY'S own (progress/course.ts): the same
// passage in another body, in the other world, or with an end that has been moved is another
// course, with a record, a par, marks and a ghost of its own beside the old one. A ghost or a rival
// is shown only over the course it was made on, and a result is put against rivals only of that
// course. Nothing kept is renamed, moved or deleted.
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
import { courseKey, ghostFits, passageBase, recordKeyFor, type CourseNow } from '../progress/course';
import { worldOf } from '../director/bay';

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
    const world = worldOf((arcade.app as unknown as { terrainData?: { size?: number } }).terrainData?.size ?? null);
    /** who the player is: 'dolphin', or the craft in hand */
    const bodyNow = (): string => (arcade.app.playerMode === 'arcade' && arcade.fleet.active ? arcade.fleet.active.id : 'dolphin');
    const bodyName = (id: string): string => (id === 'dolphin' ? 'dolphin' : (k.registry.craft.get(id)?.name ?? id).toLowerCase());
    /** the course a passage is, for the body and world in play now (null: one of its ends is not in this world) */
    const courseOf = (def: { id: string; from: string; to: string }, kind: string, body = bodyNow()): CourseNow | null => {
      const a = places.byId(def.from), b = places.byId(def.to);
      const pa = a ? places.pos(a) : null, pb = b ? places.pos(b) : null;
      if (!a || !b || !pa || !pb) return null;
      const from = { x: pa.x, z: pa.z, radius: a.radius }, to = { x: pb.x, z: pb.z, radius: b.radius };
      return { key: courseKey({ on: `passage:${def.id}`, body, world, route: [from, to] }), body, kind, from, to, world };
    };
    // the record a run belongs to is its body's and its course's own
    passages.keyFor = (def, kind) => {
      const body = bodyNow(), base = passageBase(kind, def.id, body), c = courseOf(def, kind, body);
      return c ? recordKeyFor(arcade.progress.data.records.passages, base, c).key : base;
    };
    /** the rivals whose runs were made over this course (a rival is never sent down a changed course, nor beaten on one) */
    const rivalsHere = (c: CourseNow | null): typeof RIVALS => (c ? RIVALS.filter((r) => r.on === c.key.split('|')[0] && ghostFits(r.run, { ...c, body: r.run.body ?? c.body }).ok) : []);
    let courseNow: CourseNow | null = null;
    if (book) book.passageDefs = TIDEWATER_PASSAGES.map((d) => ({ id: d.id, name: d.name, chapter: d.chapter }));
    let flashUntil = -1;
    let buoyFor = '';

    /** the buoy at a passage's far end, and who holds it */
    const showBuoy = (id: string, kind: string, name: string): void => {
      const def = TIDEWATER_PASSAGES.find((d) => d.id === id);
      const to = def ? places.byId(def.to) : null;
      const pos = to ? places.pos(to) : null;
      const on = `passage:${id}`;
      const h = holder(rivalsHere(def ? courseOf(def, kind) : null), kind, on, arcade.progress.data.rivals.beaten[routeKey(kind, on)] ?? []);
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
          // the player's own best run, and the rival who holds the passage, set off with them: each
          // only if it was made over this course, in this body
          const on = `passage:${def.id}`;
          courseNow = courseOf(def, s.kind);
          const own = arcade.progress.passageGhost(passages.key(def, s.kind));
          const fit = courseNow ? ghostFits(own, courseNow) : { ok: false, why: 'the passage is not in this world' };
          if (own && !fit.ok) arcade.log('ghost', `${def.id}: your best is not shown (${fit.why})`);
          stage.own = own && fit.ok ? { run: own, t: 0, label: s.kind === 'swim' ? 'your best' : `your best · ${bodyName(own.body ?? bodyNow())}` } : null;
          const rival = nextRival(rivalsHere(courseNow), s.kind, on, arcade.progress.data.rivals.beaten[routeKey(s.kind, on)] ?? []);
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
          const cn = courseOf(run.def, s.kind);
          const best = arcade.session.passage(key, seconds, run.path, run.def.name, out.mark, cn ? { course: cn.key, body: cn.body } : undefined);
          if (book) book.mark(`passage:${key}`, run.def.name, out.mark, out.newMark);
          // every rival this run was quicker than is beaten (one good run can pass two)
          const route = routeKey(s.kind, on);
          const beaten = arcade.progress.data.rivals.beaten[route] ?? (arcade.progress.data.rivals.beaten[route] = []);
          const here = rivalsHere(cn);
          const passed = newlyBeaten(here, s.kind, on, beaten, seconds);
          for (const r of passed) { beaten.push(r.id); k.bus.emit('rival:beaten', { rival: r.id, on }); arcade.log('rival', `${r.id} on ${run.def.id}`); }
          if (passed.length) {
            const h = holder(here, s.kind, on, beaten);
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
        // A swimmer's ghost is drawn as a dolphin by the director (director/module.ts). A run by boat
        // or by air has no model of this module's to be drawn with (the boats are 03's, the aircraft
        // 04's, which draws its own lap ghosts as aircraft): it is a point of light that SAYS which
        // body it was ("your best · single scull"), never a dolphin.
        const dot = stage.own && stage.own.run.kind !== 'swim' ? sampleGhost(stage.own.run, stage.own.t) : null;
        if (dot) k.markers.set({ id: 'passage:ghost', kind: 'ghost', x: dot.x, y: dot.y, z: dot.z, label: stage.own!.label });
        else k.markers.clear('passage:ghost');
        // the buoy is taken in once the player has left the passage's waters
        if (buoyFor && !passages.run && flashUntil < 0) { const m = k.markers.get('passage:buoy'); if (m && Math.hypot(m.x - s.x, m.z - s.z) > 140) { k.markers.clear('passage:buoy'); k.markers.clear('passage:buoy:l'); buoyFor = ''; } }
      },
    });

    k.registry.state.add('passage', () => (passages.run ? { id: passages.run.def.id, t: passages.run.t, best: passages.run.best, ghost: !!stage.own, rival: stage.rival ? stage.rival.label : null,
      // the record this run belongs to, the course it is, and what the ghost beside it is drawn as
      record: passages.key(passages.run.def, passages.run.kind), course: courseNow ? courseNow.key : null, body: bodyNow(), ghostBody: stage.own ? stage.own.run.body ?? null : null, ghostAs: stage.own ? (stage.own.run.kind === 'swim' ? 'dolphin' : 'light') : null, ghostLabel: stage.own ? stage.own.label : null } : null));

    // a page of the field guide: this kind of travel's best times, with the mark held on each
    arcade.guide.set('passages', () => {
      const kind = arcade.sample().kind;
      const defs = TIDEWATER_PASSAGES.filter((d) => places.byId(d.from) && places.byId(d.to));
      return {
        title: `Passages · ${arcade.label(kind)}`,
        // (the record of the body and the course in play now; a craft's time from before bodies were kept is shown as an earlier one, and is compared with nothing)
        rows: defs.map((d): [string, string] => {
          const key = passages.key(d, kind);
          const r = arcade.progress.data.records.passages[key];
          const m = arcade.progress.data.marks[`passage:${key}`];
          const old = !r && kind !== 'swim' ? arcade.progress.data.records.passages[`${kind}:${d.id}`] : undefined;
          return [d.name, r ? `${fmtRun(r.bestS)}${m && m.mark ? ` · ${MARK_NAMES[m.mark]}` : ''}` : old ? `earlier ${fmtRun(old.bestS)}` : '—'];
        }),
      };
    });
  },
});
