// Timed passages between places, with the ghost of the best run (02 The Current owns this file and
// play/Passages.ts). The clock starts when the player leaves one end and stops when they arrive at
// the other; nothing is asked of them.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { Passages, TIDEWATER_PASSAGES } from './Passages';

const fmtRun = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const FLASH_S = 6;

export default defineModule({
  id: 'play/passages',
  order: 60,
  install(k, a) {
    const arcade = a as Arcade;
    const places = k.registry.places;
    const passages = new Passages(TIDEWATER_PASSAGES, places, (key) => arcade.progress.data.records.passages[key]);
    arcade.passages = passages;
    let flashUntil = -1;

    k.registry.systems.add({
      id: 'play/passages', order: 40,
      update(f) {
        const s = f.player;
        const pe = passages.update(f.dt, s, s.kind, f.places);
        if (pe.started) k.bus.emit('passage:start', { id: pe.started.def.id, name: pe.started.def.name, kind: s.kind, best: pe.started.best });
        if (pe.abandoned) k.bus.emit('passage:abandon', { id: pe.abandoned.def.id, kind: pe.abandoned.kind });
        if (pe.finished) {
          const { run, seconds } = pe.finished;
          const prev = run.best;
          const best = arcade.session.passage(passages.key(run.def, s.kind), seconds, run.path, run.def.name);
          arcade.progress.save();
          k.bus.emit('passage:end', { id: run.def.id, name: run.def.name, kind: s.kind, seconds, best, prev });
          arcade.log('passage', `${run.def.id} ${seconds}s${best ? ' best' : ''}`);
          // the result stays up for a few seconds
          k.hud.number.set('passage', {
            style: 'timer', label: run.def.name, value: fmtRun(seconds), tone: best ? 'ahead' : '',
            foot: best ? (prev === null ? 'First time. That is the one to beat.' : `Your best, by ${(prev - seconds).toFixed(1)} s`) : `Your best is ${fmtRun(prev ?? seconds)}`,
          });
          flashUntil = f.t + FLASH_S;
        } else if (passages.run) {
          const r = passages.run;
          flashUntil = -1;
          k.hud.number.set('passage', { style: 'timer', label: r.def.name, value: fmtRun(r.t), foot: r.best === null ? 'no time yet' : `best ${fmtRun(r.best)}` });
        } else if (pe.abandoned || (flashUntil >= 0 && f.t > flashUntil)) {
          flashUntil = -1;
          k.hud.number.set('passage', null);
        } else if (flashUntil < 0 && k.hud.number.get('passage')) k.hud.number.set('passage', null);
        // the ghost of the best run
        const g = passages.ghostAt();
        if (g) k.markers.set({ id: 'passage:ghost', kind: 'ghost', x: g.x, y: g.y, z: g.z, label: 'your best' });
        else k.markers.clear('passage:ghost');
      },
    });

    k.registry.state.add('passage', () => (passages.run ? { id: passages.run.def.id, t: passages.run.t, best: passages.run.best } : null));

    // a page of the field guide: this kind of travel's best times
    arcade.guide.set('passages', () => {
      const kind = arcade.sample().kind;
      const defs = TIDEWATER_PASSAGES.filter((d) => places.byId(d.from) && places.byId(d.to));
      return {
        title: `Passages · ${arcade.label(kind)}`,
        rows: defs.map((d): [string, string] => { const r = arcade.progress.data.records.passages[`${kind}:${d.id}`]; return [d.name, r ? fmtRun(r.bestS) : '—']; }),
      };
    });
  },
});
