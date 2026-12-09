// The free flier (09 Playtest Lab; package v3, 2026-12-08): a player who picks a flying animal
// and simply flies, with no goal. It exists so that a scenario can prove that nothing nags or
// locks them: Lekan asked that the flying animals be "freely selectable without mandatory fitness
// objectives or progression requirements".
//
//   node tools/playtest/play.mjs tidewater --policy=tw-freeflight --inject --persona=freeflier [--flags=journey]
//   node tools/playtest/play.mjs tidewater --policy=tw-freeflight --persona=keyboard          (the same, by keys)
//   LAB_ANIMAL=<craft id>   which body (default: the first body of chapter 0 the build registers)
//   LAB_FLY_S=<seconds>     how long to stay up (default 120)
//
// What the player does: takes the standing start (a body; a keyboard player has none), chooses the
// animal the way a menu will (the fleet's own `board(id)`: 07 Glass's chooser calls the same),
// goes up, wanders: a new heading every ten seconds or so, beating for a while and gliding for a
// while, out over the water and across the shore, then comes down and gives the body up.
//
// What is written down while it is in the air (read from the interface slots and the bus, twice
// a second): every cue, number and card the game put up; every offer it made; whether an outing
// started or an ending came because of the flight; whether the body was refused.
//
// How each animal is flown is its owner's knowledge, not the lab's: 05 Bird may put a file
// `bird-styles.mjs` beside its policies exporting, for each craft id, what the body does to beat,
// glide, climb, come down and turn, and the keys that do the same (the shape is STYLE below). With
// no such entry the free flier uses STYLE.default, which is how 02's stand-in flyer is flown.
let owners = {};
try { owners = (await import('./bird-styles.mjs')).default ?? {}; } catch { /* 05 has not landed in this tree */ }

const STYLE = {
  default: {
    beat: { pose: { armsOut: 1, armsUp: 0.5 }, flap: { hz: 0.8, amp: 0.45 } },   // the body while beating
    glide: { pose: {} },                                                          // … while gliding
    down: { pose: { crouch: 0.4 } },                                              // … while coming down
    leanDeg: 9,                                                                   // a full turn is this much lean
    keys: { beat: ['KeyW'], glide: [], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'] },
  },
};

export default {
  name: 'tw-freeflight',
  describe: 'The free flier: choose a flying animal as a menu will, go up, wander with no goal, come down. Writes down anything the game asks of them in the air, and whether the body was locked.',
  seconds: 240,
  sampleEvery: 6,
  goal: { animal: process.env.LAB_ANIMAL ?? null, flyS: Number(process.env.LAB_FLY_S ?? 120), styles: { ...STYLE, ...owners } },
  policy: function (s, t, mem, goal) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    const W = window.__ARCADE, A = s.arcade || {};
    if (!W) return { tag: 'no arcade layer', done: true };
    const keysOnly = !!(mem.lab && mem.lab.persona && mem.lab.persona.keys);
    if (mem.ff === undefined) mem.ff = { stage: 'start', asked: {}, offers: [], refused: [], started: [], steps: 0, air: 0, far: 0, land: 0, n: 0, seq: 0, chapterLine: 0 };
    const F = mem.ff;
    if (!keysOnly && s.body && s.body.source !== 'none' && !s.body.calibrated) return { tag: 'standing start' };
    if (F.stage === 'start') {
      // the bodies that ask nothing: registered with chapter 0 (or of kind 'bird')
      let list = []; try { list = W.kernel.registry.craft.list().filter((c) => c.chapter === 0 || c.kind === 'bird').map((c) => ({ id: c.id, kind: c.kind, name: c.name, chapter: c.chapter })); } catch { /* no registry */ }
      F.bodies = list.map((c) => c.id);
      const pick = goal.animal ? list.find((c) => c.id === goal.animal) : list[0];
      let log = null; try { const st = W.state(['log']).log; log = st ? { chapter: st.chapter, openBay: st.openBay } : null; } catch { /* no log in this build */ }
      F.log = log;
      if (!pick) { F.stage = 'none'; return { tag: 'no free body', done: true, note: goal.animal ? `this build has no body called "${goal.animal}" (bodies of chapter 0: ${F.bodies.join(', ') || 'none'})` : 'this build registers no body of chapter 0: there is nothing to fly freely yet' }; }
      F.id = pick.id; F.name = pick.name; F.stage = 'choose'; F.at = t;
      return { tag: 'choosing', note: `choosing ${pick.name} (${pick.id})${log ? `; the log is at chapter ${log.chapter}${log.openBay ? ', open bay' : ''}` : ''}` };
    }
    if (F.stage === 'none') return { tag: 'no free body', done: true };
    for (const e of (W.kernel.bus.recent ? W.kernel.bus.recent(40, F.seq) : [])) {
      F.seq = e.seq;
      if (e.type === 'craft:refuse') F.refused.push(`${e.data.craft}: ${e.data.why}`);
      if (F.stage === 'fly') { if (e.type === 'event:offer') F.offers.push(e.data.event); if (e.type === 'outing:start' || e.type === 'outing:end' || e.type === 'event:accept') F.started.push(e.type); }
    }
    if (F.stage === 'choose') {
      if (F.boardedAsked === undefined) { F.boardedAsked = true; try { if (W.fleet.active) W.fleet.leave(true); F.boardOk = !!W.fleet.board(F.id); } catch (e) { F.boardOk = false; F.boardErr = String(e.message || e); } F.at = t; return { tag: 'choosing' }; }
      if (A.mode === 'arcade' && A.craft && A.craft.id === F.id) { F.stage = 'fly'; F.t0 = t; F.x0 = A.craft.x; F.z0 = A.craft.z; F.head = A.craft.psi ?? 0; F.turnAt = t; F.aboard = true; return { tag: 'aboard', note: `is ${F.name} now, ${(t - F.at).toFixed(1)} s after choosing` }; }
      if (t - F.at > 6) { F.stage = 'locked'; return { tag: 'could not choose', done: true, note: `could not become ${F.name}: ${F.refused.join('; ') || F.boardErr || 'the fleet did not board it'}` }; }
      return { tag: 'choosing' };
    }
    if (F.stage === 'locked') return { tag: 'could not choose', done: true };
    const st = goal.styles[F.id] || goal.styles.default;
    const c = A.mode === 'arcade' ? A.craft : null;
    if (F.stage === 'fly') {
      if (!c) { F.stage = 'lost'; return { tag: 'no longer aboard', done: true, note: `was put out of ${F.name} after ${(t - F.t0).toFixed(0)} s in it` }; }
      const el = t - F.t0;
      F.steps++;
      if ((c.y ?? 0) > 2) F.air++;
      F.far = Math.max(F.far, Math.hypot((c.x ?? 0) - F.x0, (c.z ?? 0) - F.z0));
      // what the game is asking, read twice a second from the slots themselves
      if (F.steps % 15 === 1) {
        F.n++;
        try {
          const h = W.kernel.hud, ask = (slot, text) => { if (text) F.asked[`${slot}: ${String(text).slice(0, 70)}`] = (F.asked[`${slot}: ${String(text).slice(0, 70)}`] || 0) + 1; };
          const cue = h.cue.get(); ask('cue', cue && cue.text);
          for (const [k, v] of h.number.entries()) ask('number', `${k}${v && v.label ? ` ${v.label}` : ''}`);
          const card = h.card.current; ask('card', card && card.kind);
          const p = h.prompt.get(); if (p && /later page|chapter/i.test(p.text || '')) F.chapterLine++;
        } catch { /* a build without these slots */ }
        if (c.overLand) F.land++; // (over land: the craft's own telemetry says, when it gives it)
      }
      if (el > goal.flyS) { F.stage = 'down'; F.at = t; return { tag: 'coming down', note: `flew ${Math.round(el)} s, ${Math.round(F.far)} m from where it began${F.land ? `, ${Math.round(F.land / 2)} s over land` : ''}` }; }
      // wander: a new heading every eight to fourteen seconds (a fixed, uneven sequence: no goal, but the same every run)
      if (t >= F.turnAt) { const k = Math.floor(el / 3); F.head += ((Math.sin(k * 12.9898) * 43758.5453) % 1) * 2.2 + (F.far > 260 ? Math.PI * 0.8 : 0); F.turnAt = t + 8 + 6 * Math.abs(Math.sin(k * 3.1)); }
      let e = F.head - (c.psi ?? 0); e = Math.atan2(Math.sin(e), Math.cos(e));
      const turn = clamp(e * 1.4, -1, 1);
      const beating = (el % 24) < 14; // fourteen seconds of beating, ten of gliding
      const act = beating ? st.beat : st.glide;
      if (keysOnly) { const k = [...(beating ? st.keys.beat : st.keys.glide)]; if (turn > 0.25) k.push(...st.keys.right); if (turn < -0.25) k.push(...st.keys.left); return { tag: beating ? 'flying: beating' : 'flying: gliding', keys: k }; }
      return { tag: beating ? 'flying: beating' : 'flying: gliding', ...act, pose: { ...(act.pose || {}), leanX: (s.steer ?? 1) * -turn * st.leanDeg } };
    }
    if (F.stage === 'down') {
      if (t - F.at > 5) { F.stage = 'leave'; F.at = t; try { W.fleet.leave(true); } catch { /* nothing to leave */ } return { tag: 'giving the body up' }; }
      return keysOnly ? { tag: 'coming down', keys: st.keys.down } : { tag: 'coming down', ...st.down };
    }
    if (F.stage === 'leave') {
      if (A.mode !== 'arcade') { F.left = true; F.stage = 'done'; return { tag: 'done', done: true, note: 'a dolphin again' }; }
      if (t - F.at > 5) { F.left = false; F.stage = 'done'; return { tag: 'done', done: true, note: 'could not give the body up' }; }
      return { tag: 'giving the body up' };
    }
    return { tag: 'done', done: true };
  },
  score({ mem }) {
    const F = mem.ff || {};
    if (F.stage === 'none' || !F.id) return { 'bodies of chapter 0 in this build': (F.bodies || []).join(', ') || 'none', verdict: 'SKIP: this build has no body that asks nothing (05 Bird\'s animals, or 02\'s stand-in with ?standin=flyer)' };
    const asked = Object.keys(F.asked || {});
    const out = {
      body: `${F.name} (${F.id})`, 'the log': F.log ? `chapter ${F.log.chapter}${F.log.openBay ? ', open bay' : ', chapters in force'}` : 'this build has no log',
      'could be chosen': F.aboard ? 'yes' : `NO${(F.refused || []).length ? `: ${F.refused.join('; ')}` : ''}`,
      'seconds in it': F.steps ? Math.round(F.steps / 30) : 0, 'share of that in the air (above 2 m)': F.steps ? `${Math.round((100 * F.air) / F.steps)} %` : '—', 'farthest from where it began (m)': Math.round(F.far || 0),
      'asked of the player in the air': asked.length ? asked.join(' | ') : 'nothing', 'offered in the air (may stand; must not be taken for them)': (F.offers || []).join(', ') || 'nothing',
      'begun or ended because of the flight': (F.started || []).join(', ') || 'nothing', 'a "later page of the log" line shown': F.chapterLine || 0, 'gave the body up': F.left ? 'yes' : 'NO',
    };
    const fails = [];
    if (!F.aboard) fails.push('the body could not be chosen (locked)');
    else {
      if (!F.steps || F.air / F.steps < 0.5) fails.push(`it was in the air only ${F.steps ? Math.round((100 * F.air) / F.steps) : 0} % of the time`);
      if (asked.length) fails.push(`the game asked: ${asked.join(' | ')}`);
      if ((F.started || []).length) fails.push(`the flight began or ended something: ${F.started.join(', ')}`);
      if (F.chapterLine) fails.push('the "later page of the log" line was shown');
      if (F.stage === 'lost') fails.push('the player was put out of the body');
      if (F.stage === 'done' && !F.left) fails.push('the body could not be given up');
    }
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: ${F.name} was open, flew ${Math.round(F.steps / 30)} s with nothing asked, nothing begun and nothing locked, and was given up again`;
    return out;
  },
};
