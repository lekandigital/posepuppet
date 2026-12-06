// The dolphin's leaps and the Breach side game (01 The Verb owns this file and play/Breach.ts).
// Every jump is measured, in the game or out of it; Breach (the bar button, or B) is ten seconds to
// find a rhythm, a sprint, one jump, scored in metres of air. The game adds no physics.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { Breach } from './Breach';

export default defineModule({
  id: 'play/breach',
  order: 70,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app;
    const rec = arcade.progress.data.records;
    const breach = new Breach(rec.breachGameM, (h) => {
      const best = h > rec.breachGameM;
      if (best) { rec.breachGameM = h; arcade.progress.save(); }
      return best;
    });
    arcade.breach = breach;
    let airborne = false, airPeak = 0, deepT = 0, lastPhase = 'idle';
    let deepMark: { x: number; y: number; z: number } | null = null;
    let shown = '';

    const toggle = (): void => {
      if (breach.active) breach.stop();
      else if (app.playerMode === 'dolphin') { breach.start(); arcade.log('breach-game', 'start'); }
    };
    arcade.toggleBreach = toggle;

    /** nearest point (rings out to 140 m) where the sea floor is at least 8 m down */
    const nearestDeep = (x: number, z: number): { x: number; y: number; z: number } | null => {
      const t = app.terrainData;
      if (!t) return null;
      for (let r = 15; r <= 140; r += 12.5) {
        let best: { x: number; y: number; z: number } | null = null, bh = -8;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          const px = x + Math.sin(ang) * r, pz = z + Math.cos(ang) * r;
          const h = t.heightAt(px, pz);
          if (h < bh) { bh = h; best = { x: px, y: -1, z: pz }; }
        }
        if (best) return best;
      }
      return null;
    };

    k.registry.systems.add({
      id: 'play/breach', order: 50,
      update(f) {
        if (app.input && app.input.hit('KeyB')) toggle();
        let st = null;
        if (app.playerMode === 'dolphin' && app.dolphin) {
          const d = app.dolphin.state();
          // every jump is measured: the rise above the mean waterline while airborne.
          // (With the verb on, verb/module.ts measures and publishes every leap itself.)
          if ((arcade as unknown as { verb?: unknown }).verb) { airborne = false; }
          else if (d.phase === 'air') {
            if (!airborne) { airborne = true; airPeak = 0; }
            airPeak = Math.max(airPeak, d.y - d.waterlineM);
          } else if (airborne) {
            airborne = false;
            const h = Math.round(airPeak * 10) / 10;
            if (h > 0.2) { arcade.session.breach(h); arcade.log('breach', `${h} m`); k.bus.emit('jump', { metres: h }); }
          }
          if (breach.active) {
            st = breach.update(f.dt, {
              phase: d.phase, y: d.y, waterline: d.waterlineM, speed: d.speed, depth: d.waterlineM - d.y,
              kickRate: app.dolphin.controls.hudState().kickRate, kicks: d.kickCount, floor: d.depthHere,
            });
            // too shallow to jump: mark the nearest water deep enough (looked for once a second)
            if (st.shallow) {
              deepT -= f.dt;
              if (deepT <= 0) { deepT = 1; deepMark = nearestDeep(d.x, d.z); }
            } else deepMark = null;
            if (st.phase === 'result' && lastPhase !== 'result') k.bus.emit('breach:round', { metres: st.result, best: st.isBest, round: st.rounds });
            lastPhase = st.phase;
          }
        } else if (breach.active) breach.stop();
        if (!st || st.phase === 'idle') { deepMark = null; lastPhase = 'idle'; }

        // ---- the panel: one number, a meter, what to do now
        if (!st || st.phase === 'idle') { if (k.hud.number.get('breach')) k.hud.number.set('breach', null); }
        else {
          const foot = st.best > 0 ? `best {} · round ${st.rounds + (st.phase === 'result' ? 0 : 1)}` : '';
          const n = st.phase === 'rhythm' ? { label: 'Breach · find your rhythm', value: String(Math.ceil(st.left)), unit: 's', meter: Math.min(1, st.kickRate / 2.4) }
            : st.phase === 'sprint' ? { label: 'Breach · sprint', value: st.speed.toFixed(1), unit: 'm/s', meter: Math.min(1, st.speed / 9) }
            : st.phase === 'air' ? { label: 'Breach · in the air', value: st.height.toFixed(1), unit: 'm', meter: 1 }
            : { label: st.isBest ? 'Breach · your highest yet' : 'Breach', value: st.result > 0 ? st.result.toFixed(1) : '—', unit: st.result > 0 ? 'm of air' : '', meter: 0 };
          k.hud.number.set('breach', { style: 'big', phase: st.phase, cue: st.cue, foot, footStrong: st.best > 0 ? `${st.best.toFixed(1)} m` : '', ...n });
        }
        // the way to deep water
        if (st && st.shallow && deepMark) k.markers.set({ id: 'breach:deep', kind: 'label', x: deepMark.x, y: deepMark.y, z: deepMark.z, label: 'deep water', clamp: true });
        else k.markers.clear('breach:deep');
        // the button on the bar: offered to a dolphin only
        const key = `${f.player.kind === 'swim'}|${breach.active}`;
        if (key !== shown) { shown = key; k.hud.actions.set('breach', { label: 'Breach', order: 20, visible: f.player.kind === 'swim', pressed: breach.active, onPress: toggle }); }
      },
    });

    k.registry.state.add('breach', () => breach.state());
    k.registry.state.add('mark', () => deepMark);
  },
});
