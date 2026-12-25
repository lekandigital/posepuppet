// The Breach game (01 The Verb owns this file and play/Breach.ts). Breach (the bar button, or B) is
// ten seconds to find a rhythm, then dive and burst, scored in metres of air. The game adds no
// physics. With the verb on (verb/module.ts) it is played by squat and stand, a clean entry keeps
// the round open for a chain, and the verb measures and publishes every leap; the same game is the
// engine of the breach-line event (events/verb/). With ?verb=off it is the game at game-keel-v1,
// and every jump is measured here.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { Breach, type BreachVerbInput } from './Breach';
import type { VerbApi } from '../verb/module';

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
        let vinLast: BreachVerbInput | undefined;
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
            // the verb, when it is on: the round is played by squat and stand, and it scores the leaps
            const verb = (arcade as unknown as { verb?: VerbApi }).verb;
            let vin: BreachVerbInput | undefined;
            if (verb) {
              const c = verb.core, l = c.lastLeap;
              vin = { tier: c.surge.tier, coil: c.coil, diving: c.diving, leaps: c.leaps, last: l && l.clean !== null ? { metres: l.metres, clean: l.clean, burst: l.power > 0 } : null, chainLeft: c.chainLeft(), fold: verb.framing() !== 'full' };
            }
            vinLast = vin;
            // (the verb's opt-in hold: a round's clock does not run under a menu)
            st = breach.update(verb && verb.held() ? 0 : f.dt, {
              phase: d.phase, y: d.y, waterline: verb ? 0 : d.waterlineM, speed: d.speed, depth: d.waterlineM - d.y,
              kickRate: app.dolphin.controls.hudState().kickRate, kicks: verb ? verb.core.kicks : d.kickCount, floor: d.depthHere, verb: vin,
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
        if (!st || st.phase === 'idle' || breach.external) { if (k.hud.number.get('breach')) k.hud.number.set('breach', null); }
        else {
          const foot = st.best > 0 ? `best {} · round ${st.rounds + (st.phase === 'result' ? 0 : 1)}` : '';
          const n = st.phase === 'rhythm' ? { label: 'Breach · find your rhythm', value: String(Math.ceil(st.left)), unit: 's', meter: Math.min(1, st.kickRate / 2.4) }
            : st.phase === 'sprint' && vinLast ? { label: st.chain > 0 ? `Breach · a chain of ${st.chain}` : 'Breach · dive and burst', value: st.chain > 0 ? st.air.toFixed(1) : String(Math.ceil(st.left)), unit: st.chain > 0 ? 'm' : 's', meter: vinLast.coil }
            : st.phase === 'sprint' ? { label: 'Breach · sprint', value: st.speed.toFixed(1), unit: 'm/s', meter: Math.min(1, st.speed / 9) }
            : st.phase === 'air' ? { label: st.chain > 0 ? `Breach · leap ${st.chain + 1}` : 'Breach · in the air', value: (st.air + st.height).toFixed(1), unit: 'm', meter: 1 }
            : { label: st.isBest ? 'Breach · your highest yet' : st.chain > 1 ? `Breach · a chain of ${st.chain}` : 'Breach', value: st.result > 0 ? st.result.toFixed(1) : '—', unit: st.result > 0 ? 'm of air' : '', meter: 0 };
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
