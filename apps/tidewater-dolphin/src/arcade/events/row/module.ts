// The rowing events (03 Oars owns this directory): the crossing, the power ten and the regatta,
// for the scull and the rowboat. They are registered with the kernel as event cards
// (kernel.registry.events) for 02 The Current's director to offer and schedule.
//
// UNTIL THAT DIRECTOR EXISTS, the small runner below stands in for it, so that every event can be
// played today, by body:
//   - THE DAY GATE: aboard a rowing boat, a gate stands off the west end of the float. Rowing
//     through it begins the day's event (they take turns by the date; ?rowEvent= names one);
//   - the bar carries a button for each (and 1, 2, 3 on the keyboard); 0 ends one;
//   - ?rowBegin begins the day's event a few seconds after boarding (tests, demonstrations).
// The runner stands down when the arcade has a director (`arcade.director`): the cards stay.
//
// What a playtest reads: window.__ARCADE.state(['rowEvents']).
import { defineModule, hashString } from '../../kernel';
import type { Arcade } from '../../index';
import type { Run } from '../../craft/row/run';
import { DAY_GATE, type P2 } from './course';
import { makeRowEvents, Regatta, ROW_EVENT_KINDS, type RowBoat, type RowEnv, type RowEvent, type RowEventKind } from './events';

interface RowCraftLike { kind: string; id: string; facts(): RowBoat & { body: boolean }; run: Run; coxTarget?: P2 | null }

const LABEL: Record<RowEventKind, string> = { crossing: 'The crossing', powerten: 'The power ten', regatta: 'The regatta' };
const RESULT_S = 7;
const REARM_S = 18;

export default defineModule({
  id: 'events/row',
  order: 62,
  install(k, a) {
    const arcade = a as Arcade & { director?: unknown };
    const app = arcade.app;
    const store = arcade.progress.section('row', { best: {} as Record<string, number> });
    const craft = (): RowCraftLike | null => {
      const c = arcade.fleet.active as unknown as RowCraftLike | null;
      return app.playerMode === 'arcade' && c && c.kind === 'row' ? c : null;
    };
    const env: RowEnv = {
      boat: () => { const c = craft(); return c ? c.facts() : null; },
      terrain: (x, z) => (app.terrainData ? app.terrainData.heightAt(x, z) : -10),
      places: () => k.registry.places.list.filter((p) => !p.follow).map((p) => ({ id: p.id, name: p.name, x: p.x, z: p.z })),
      best: (key) => (typeof store.data.best[key] === 'number' ? store.data.best[key] : null),
      saveBest: (key, value, lower) => {
        const had = store.data.best[key];
        const better = typeof had !== 'number' || (lower ? value < had : value > had);
        if (better) { store.data.best[key] = value; store.save(); }
        return better;
      },
      emit: (type, data) => { if (type === 'event:end') k.bus.emit('event:end', { event: data.event, number: data.number, unit: data.unit, mark: data.mark ?? 0 }); else k.bus.emit('event:tick', { event: data.event, number: data.number, unit: data.unit }); },
      setMarker: (m) => k.markers.set(m),
      clearMarkers: (prefix) => k.markers.clearAll(prefix),
    };
    const events = makeRowEvents(env);
    for (const e of events) k.registry.events.add(e);

    // ---- the stand-in director
    let active: RowEvent | null = null;
    let resultT = 0;
    let rearm = 0;
    let aboardT = 0;
    let flagged = false;
    let gateD: number | null = null;
    let last: Record<string, unknown> | null = null;
    let shown = '';
    const want = k.flags.get('rowEvent');
    const today = (): RowEventKind => {
      if (want && (ROW_EVENT_KINDS as readonly string[]).includes(want)) return want as RowEventKind;
      return ROW_EVENT_KINDS[hashString(k.clock.dayKey()) % ROW_EVENT_KINDS.length];
    };
    const standDown = (): boolean => !!arcade.director;

    const begin = (kind: RowEventKind): void => {
      const c = craft();
      if (!c || active) return;
      const e = events.find((x) => x.id === `${kind}:${c.id}`);
      if (!e) return;
      active = e;
      resultT = 0;
      e.begin({ random: k.clock.stream(`event:${e.id}`), player: () => ({ ...arcade.sample() }), calibration: null });
      arcade.log('row-event', `${e.id} ${e.refused ? 'refused: ' + e.refused : 'begun'}`);
    };
    const finishNow = (): void => { if (active && active.active) active.end(); };
    const clear = (): void => {
      if (!active) return;
      last = { id: active.id, number: Math.round(active.number() * 100) / 100, unit: active.unit, mark: active.mark, best: active.best, refused: active.refused, seconds: Math.round(active.t * 10) / 10, ...(active instanceof Regatta ? { time: Math.round(active.time * 10) / 10, place: active.place } : {}) };
      active = null;
      k.hud.number.set('row:event', null);
      k.hud.cue.set(null);
      k.markers.clearAll('row:crossing'); k.markers.clearAll('row:powerten'); k.markers.clearAll('row:regatta');
      const c = craft();
      if (c) c.coxTarget = null;
      rearm = REARM_S;
    };

    k.registry.systems.add({
      id: 'events/row', order: 55,
      update(f) {
        const c = craft();
        if (!c) {
          if (active) { finishNow(); clear(); }
          aboardT = 0; flagged = false; gateD = null;
          k.markers.clearAll('row:gate');
          if (shown !== 'off') { shown = 'off'; for (const kind of ROW_EVENT_KINDS) k.hud.actions.set(`row:${kind}`, null); k.hud.actions.set('row:end', null); }
          return;
        }
        aboardT += f.dt;
        rearm = Math.max(0, rearm - f.dt);
        const down = standDown();

        // ---- how an event begins without a director
        if (!down && !active && !f.paused) {
          if (app.input) {
            if (app.input.hit('Digit1')) begin('crossing');
            else if (app.input.hit('Digit2')) begin('powerten');
            else if (app.input.hit('Digit3')) begin('regatta');
          }
          if (!active && k.flags.has('rowBegin') && !flagged && aboardT > 3) { flagged = true; begin(today()); }
        }
        if (active && app.input && app.input.hit('Digit0')) finishNow();

        // the day gate: rowed through, bow first, it begins the day's event
        if (!down && !active && rearm <= 0) {
          const g = DAY_GATE, b = c.facts();
          k.markers.set({ id: 'row:gate', kind: 'gate', x: g.x, y: 0, z: g.z, psi: g.psi, width: g.width });
          k.markers.set({ id: 'row:gate:label', kind: 'label', x: g.x, y: 5, z: g.z, label: `Today · ${LABEL[today()].toLowerCase()}`, clamp: false });
          const dx = b.x - g.x, dz = b.z - g.z;
          const d = dx * Math.sin(g.psi) + dz * Math.cos(g.psi), off = -dx * Math.cos(g.psi) + dz * Math.sin(g.psi);
          if (gateD !== null && gateD < 0 && d >= 0 && Math.abs(off) < g.width / 2 && b.speed > 0.4) begin(today());
          gateD = d;
        } else { k.markers.clearAll('row:gate'); gateD = null; }

        // ---- the event in hand
        if (active) {
          if (active.active && !f.paused) active.update(f.dt);
          k.hud.number.set('row:event', active.view());
          const cue = active.cue();
          k.hud.cue.set(cue ? { text: cue, glyph: 'row' } : null);
          const tgt = (active as RowEvent & { target?(): P2 | null }).target?.() ?? null;
          c.coxTarget = active.active ? tgt : null;
          if (active.finished) { resultT += f.dt; if (resultT > RESULT_S) clear(); }
        }

        // ---- the buttons on the bar
        const key = `${down}|${active ? active.id + active.phase : ''}`;
        if (key !== shown) {
          shown = key;
          let order = 30;
          for (const kind of ROW_EVENT_KINDS) k.hud.actions.set(`row:${kind}`, down || active ? null : { label: LABEL[kind].replace(/^The /, '').replace(/^./, (ch) => ch.toUpperCase()), order: order++, onPress: () => begin(kind) });
          k.hud.actions.set('row:end', active && active.active ? { label: 'End event', order: 33, onPress: finishNow } : null);
        }
      },
    });

    k.registry.state.add('rowEvents', () => {
      const e = active;
      const reg = e instanceof Regatta ? e : null;
      return {
        today: today(), gate: !standDown() && !active && rearm <= 0 ? DAY_GATE : null, director: standDown(),
        active: e ? e.id : null, phase: e ? e.phase : 'idle', number: e ? Math.round(e.number() * 100) / 100 : null, mark: e ? e.mark : null,
        t: e ? Math.round(e.t * 10) / 10 : 0, refused: e ? e.refused : null, cue: e ? e.cue() : null,
        target: e ? (e as RowEvent & { target?(): P2 | null }).target?.() ?? null : null,
        regatta: reg ? { clock: Math.round(reg.clock * 10) / 10, place: reg.place, time: Math.round(reg.time * 10) / 10, crews: reg.crews.map((g) => ({ name: g.name, lane: g.lane, time: Math.round(g.time * 10) / 10 })), course: reg.course } : null,
        last, best: store.data.best,
        cards: events.map((x) => x.id),
      };
    });
  },
});
