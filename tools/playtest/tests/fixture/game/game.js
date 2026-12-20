// The lab's fixture game (09 Playtest Lab, 2026-12-20): NOT Tidewater. A dot in a pool that answers a
// synthetic body the way the arcade layer does (a bus, a prompt, state), so that the whole harness
// (browser, player, judge, facts, result classes, capture, reports) can be tested end to end, in a
// second or two of loading, on any machine, with faults planted on purpose:
//
//   ?fault=no-cue      a squat is never answered with dive:start     ?fault=late-cue   it comes 400 ms late
//   ?fault=no-dive     the dot does not go down when the body squats ?fault=no-air     a stand launches no leap
//   ?fault=stuck       kicks are counted and the dot goes nowhere    ?fault=no-hud     nothing is ever shown to do
//   ?outing=ok | short-rest     a short scripted outing: two events; `short-rest` gives the second a 2 s rest where 6 are needed
//
// It reads what the body did from the harness's own record of it (the last step of window.__PLAYER's
// log): a fixture's shortcut, so that it needs no pose detector. A real game is never given that.
(() => {
  const q = new URLSearchParams(location.search);
  const fault = new Set((q.get('fault') || '').split(',').filter(Boolean));
  const outingMode = q.get('outing');
  const MARKER = 'fixture-build-0';
  const st = { x: 0, y: -0.5, z: 0, yaw: 0, pitch: 0, speed: 0, kicks: 0, breaches: 0, phase: 'swim', time: 0, airUntil: 0, top: 0 };
  // ---- the bus and the interface slots, shaped as the arcade kernel's
  const listeners = new Set(), kept = []; let seq = 0;
  const bus = {
    onAny(f) { listeners.add(f); return () => listeners.delete(f); },
    recent(n) { return kept.slice(-n); },
    emit(type, data) { const e = { type, seq: ++seq, t: st.time, ms: performance.now(), data: data ?? null }; kept.push(e); if (kept.length > 256) kept.shift(); for (const f of listeners) f(e); },
  };
  const slot = () => ({ v: null, get() { return this.v; } });
  const hud = { cue: slot(), prompt: slot(), number: { entries: () => [] }, card: { current: null } };
  if (!fault.has('no-hud')) hud.prompt.v = { text: 'Kick to swim. Squat, then stand, to leap.' };
  const outing = { plan: null, actual: [], last: null };
  const EVENTS = [{ id: 'fx-a', body: 'dolphin', name: 'Fixture event A', effort: 'easy', usesLegs: false, seconds: 6, unit: 'm' }, { id: 'fx-b', body: 'dolphin', name: 'Fixture event B', effort: 'steady', usesLegs: false, seconds: 6, unit: 'm' }];
  const registry = { events: { list: () => EVENTS }, craft: { list: () => [] }, places: { list: () => [] } };
  window.__ARCADE = {
    kernel: { bus, hud, registry },
    steerSign: 1,
    state(keys) { const all = { body: { source: 'pose', calibrated: true }, session: { distanceM: {} }, mode: 'swim', outing: { plan: outing.plan, actual: outing.actual, last: outing.last }, ending: null, flags: { fault: [...fault] }, clock: { date: '2026-12-20', seed: 20261220 } }; return Object.fromEntries(keys.map((k) => [k, all[k] ?? null])); },
  };
  // ---- the outing, scripted in real time
  const later = (ms, f) => setTimeout(f, ms);
  function runOuting() {
    const rest2 = outingMode === 'short-rest' ? 2 : 7;
    const line = [{ kind: 'rest', seconds: 3 }, { kind: 'event', event: 'fx-a', seconds: 6 }, { kind: 'rest', seconds: rest2 }, { kind: 'event', event: 'fx-b', seconds: 6, peak: true }, { kind: 'rest', seconds: 6 }];
    outing.plan = { date: '2026-12-20', length: 'short', mood: 'calm', totalSec: line.reduce((s, x) => s + x.seconds, 0), timeline: line, events: ['fx-a', 'fx-b'] };
    bus.emit('outing:start', { date: outing.plan.date, length: 'short', mood: 'calm' });
    let at = 0, restBefore = 0;
    for (const seg of line) {
      const begin = at;
      if (seg.kind === 'rest') { later(begin * 1000, () => { bus.emit('outing:segment', { name: 'rest' }); outing.actual.push({ kind: 'rest', at: begin, seconds: seg.seconds }); }); restBefore = seg.seconds; }
      else {
        const rb = restBefore;
        later(begin * 1000, () => { bus.emit('event:offer', { event: seg.event }); bus.emit('event:accept', { event: seg.event }); bus.emit('outing:segment', { name: 'event' }); if (seg.peak) bus.emit('outing:peak', { event: seg.event }); hud.cue.v = { text: `${seg.event}: swim the line` }; });
        later((begin + seg.seconds) * 1000, () => { bus.emit('event:end', { event: seg.event, number: 42, mark: 1 }); hud.cue.v = null; outing.actual.push({ kind: 'event', event: seg.event, at: begin, seconds: seg.seconds, outcome: 'done', peak: !!seg.peak, restBefore: rb, restNeeded: seg.peak ? 6 : 2, number: 42, mark: 1 }); });
      }
      at += seg.seconds;
    }
    later(at * 1000, () => { outing.last = { plan: outing.plan, actual: outing.actual.slice(), finished: true }; bus.emit('outing:end', { finished: true }); });
  }
  // ---- the body, each frame
  let prev = null, kickPhase = 0, cueAt = 0, burstAt = 0, last = performance.now(), started = false, held = 0;
  const g = document.getElementById('pool').getContext('2d');
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); last = now; st.time += dt;
    const P = window.__PLAYER; let b = null;
    if (P) { const n = P.progress().steps; if (n > 0) { const e = P.part('log', n - 1, 1)[0]; if (e && e.b) b = { cr: e.b.cr, up: e.b.up, kick: e.b.kick, lx: e.body.lx, ly: e.body.ly }; } }
    if (b && !started) { started = true; if (outingMode) later(2000, runOuting); }
    if (b && prev) {
      // a squat begins: the cue
      if (prev.cr <= 0.02 && b.cr > 0.02 && !fault.has('no-cue')) cueAt = now + (fault.has('late-cue') ? 400 : 50);
      held = b.cr >= 0.25 ? held + dt : 0;
      // a stand from a held squat: the burst, and from depth the leap
      if (prev.cr >= 0.25 && b.cr < prev.cr - 0.015 && prev.held >= 0.3 && !burstAt && st.phase === 'swim') burstAt = now + 50;
    }
    if (cueAt && now >= cueAt) { cueAt = 0; bus.emit('dive:start', { depth: -st.y }); }
    if (burstAt && now >= burstAt) { burstAt = 0; bus.emit('burst', {}); if (!fault.has('no-air') && -st.y > 1) st.rising = true; }
    if (b) {
      if (b.kick > 0) { kickPhase += b.kick * dt; while (kickPhase >= 1) { kickPhase -= 1; st.kicks++; bus.emit('kick', { count: st.kicks }); } }
      const want = b.kick > 0 && !fault.has('stuck') ? 3 : 0;
      st.speed += Math.max(-4 * dt, Math.min(4 * dt, want - st.speed));
      st.yaw += (b.lx / 12) * 0.8 * dt;
      st.x += Math.sin(st.yaw) * st.speed * dt; st.z += Math.cos(st.yaw) * st.speed * dt;
      if (st.phase === 'swim') {
        if (st.rising) { st.y += 6 * dt; st.pitch = -0.6; if (st.y >= 0) { st.rising = false; st.phase = 'air'; st.airUntil = now + 900; st.top = 0; bus.emit('air:start', {}); } }
        else if (b.cr >= 0.2 && !fault.has('no-dive')) { st.y = Math.max(-4, st.y - 1.8 * dt); st.pitch = 0.4; }
        else { st.y += Math.max(-2 * dt, Math.min(2 * dt, -0.5 - st.y)); st.pitch *= 0.9; }
      } else {
        const u = 1 - (st.airUntil - now) / 900; st.y = 2.2 * 4 * u * (1 - u); st.top = Math.max(st.top, st.y);
        if (now >= st.airUntil) { st.phase = 'swim'; st.y = -0.3; st.breaches++; bus.emit('air:apex', { metres: +st.top.toFixed(2) }); bus.emit('air:end', {}); }
      }
      prev = { ...b, held };
    }
    // ---- the picture: the pool, the waterline, the dot, and what the game says
    g.fillStyle = '#0b2a3a'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#123f57'; g.fillRect(0, 360, 1280, 360);
    g.strokeStyle = '#9fd8ef'; g.beginPath(); g.moveTo(0, 360); g.lineTo(1280, 360); g.stroke();
    const px = 640 + ((st.x % 60) + 60) % 60 * 8 - 240, py = 360 - st.y * 40;
    g.fillStyle = st.phase === 'air' ? '#ffd27a' : '#e8f6ff'; g.beginPath(); g.arc(px, py, 14, 0, 7); g.fill();
    g.fillStyle = '#e8f6ff'; g.font = '20px sans-serif';
    g.fillText(`fixture · ${MARKER} · kicks ${st.kicks} · leaps ${st.breaches} · ${st.speed.toFixed(1)} m/s · ${(-st.y).toFixed(1)} m deep · z ${st.z.toFixed(0)} m${fault.size ? ' · FAULT ' + [...fault].join(',') : ''}`, 20, 700);
    if (hud.prompt.v) g.fillText(hud.prompt.v.text, 20, 80);
    if (hud.cue.v) g.fillText(hud.cue.v.text, 20, 110);
  }
  requestAnimationFrame(frame);
  window.__FIXTURE = {
    ready: true, marker: MARKER,
    state() { return { x: st.x, y: st.y, z: st.z, yaw: st.yaw, pitch: st.pitch, roll: 0, speed: st.speed, kickCount: st.kicks, breachCount: st.breaches, phase: st.phase, tracking: 'tracking', source: 'pose', swimLevel: 0, fps: 60, time: st.time, depthHere: 20, shoreDist: 100, waterlineM: 0, splashes: 0, animation: null, marker: MARKER }; },
  };
})();
