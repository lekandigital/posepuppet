// The verb's events, registered with the kernel (prompt 01 The Verb): breach-line, deep-hold,
// porpoise-sprint. 02 The Current's director schedules them. Until the two branches are merged this
// module can also RUN one by itself, on request only (?event=<id>, or arcade.verbEvents.start(id)),
// doing what the director will do: begin, update, read the number into the `number` slot (key
// 'event'), publish event:tick and event:end, show the result. It never starts anything unasked.
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import type { VerbApi } from '../../verb/module';
import type { Breach } from '../../play/Breach';
import { makeCards, type VerbEventCard } from './cards';

interface Running { card: VerbEventCard; t: number; seconds: number; shown: number; tickT: number }

export default defineModule({
  id: 'events/verb',
  order: 85,
  install(k, a) {
    const arcade = a as Arcade;
    const verb = (arcade as unknown as { verb?: VerbApi }).verb;
    const app = arcade.app as unknown as { playerMode: string; dolphin: { state(): { x: number; z: number; speed: number } } | null };
    if (!verb || !arcade.breach || !app.dolphin) return;
    const cards = makeCards({
      verb, breach: arcade.breach as Breach,
      dolphin: () => (app.playerMode === 'dolphin' && app.dolphin ? app.dolphin.state() : null),
    });
    for (const c of cards) if (!k.registry.events.get(c.id)) k.registry.events.add(c);

    // ---- the solo runner (stands in for the director; on request only)
    let run: Running | null = null;
    let result: { id: string; name: string; number: number; unit: string; mark: number; until: number; text: string } | null = null;
    let pending = k.flags.get('event') || '';
    let t = 0;
    const stop = (abandon: boolean): void => {
      if (!run) return;
      if (abandon) { run.card.abandon(); k.bus.emit('event:decline', { event: run.card.id }); k.hud.number.set('event', null); }
      run = null;
    };
    const start = (id: string, seconds?: number): boolean => {
      const card = cards.find((c) => c.id === id);
      if (!card || app.playerMode !== 'dolphin') return false;
      stop(true);
      const secs = seconds ?? card.seconds[1];
      card.begin({
        random: k.clock.stream(`event:${id}`),
        player: () => { const s = arcade.sample(); return { x: s.x, y: s.y, z: s.z, kind: s.kind, speed: s.speed }; },
        calibration: verb.calibration(),
        ...({ seconds: secs } as object),
      });
      run = { card, t: 0, seconds: secs, shown: NaN, tickT: 0 };
      result = null;
      k.bus.emit('event:accept', { event: id });
      return true;
    };

    k.registry.systems.add({
      id: 'events/verb', order: 55,
      update(f) {
        t = f.t;
        if (pending && arcade.body.state().phase === 'ready' && !verb.trialActive() && app.playerMode === 'dolphin') { const id = pending; pending = ''; start(id); }
        if (run && app.playerMode !== 'dolphin') stop(true);
        if (run && !f.paused) {
          const c = run.card;
          run.t += f.dt;
          run.tickT += f.dt;
          c.update(f.dt);
          const n = c.number();
          if (n !== run.shown && run.tickT >= 0.25) { run.shown = n; run.tickT = 0; k.bus.emit('event:tick', { event: c.id, number: n, unit: c.unit }); }
          const left = Math.max(0, run.seconds - run.t);
          k.hud.number.set('event', { style: 'big', label: c.name, value: c.format(n), unit: c.unit, meter: Math.min(1, run.t / run.seconds), cue: c.cue(), foot: `${Math.ceil(left)} s`, phase: 'event' });
          if (left <= 0 || (c.done && c.done())) {
            const mark = c.end();
            const num = c.number();
            k.bus.emit('event:end', { event: c.id, number: num, unit: c.unit, mark });
            result = { id: c.id, name: c.name, number: num, unit: c.unit, mark, until: f.t + 6, text: c.format(num) };
            run = null;
          }
        } else if (result) {
          if (f.t > result.until) { result = null; k.hud.number.set('event', null); }
          else k.hud.number.set('event', { style: 'big', label: result.name, value: result.text, unit: result.unit, meter: 0, cue: ['Done.', 'Low water.', 'The lighthouse mark.', 'The harbour mark.'][result.mark] ?? 'Done.', foot: '', phase: 'result' });
        }
      },
    });

    k.registry.state.add('verbEvent', () => (run
      ? { id: run.card.id, running: true, t: Math.round(run.t * 10) / 10, left: Math.round((run.seconds - run.t) * 10) / 10, number: run.card.number(), unit: run.card.unit, cue: run.card.cue() }
      : result ? { id: result.id, running: false, number: result.number, unit: result.unit, mark: result.mark, age: Math.round((t - (result.until - 6)) * 10) / 10 } : null));
    (arcade as unknown as { verbEvents: unknown }).verbEvents = { start, stop: () => stop(true), cards: () => cards.map((c) => c.id), running: () => (run ? run.card.id : null) };
  },
});
