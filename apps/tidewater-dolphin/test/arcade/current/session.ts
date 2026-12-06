// The session's honest "active" time (src/arcade/core/Session.ts) — 02 The Current's area.
//   npx tsx test/arcade/current/session.ts
import { ok, done } from '../_t';
import { Progress, dayKey, type StorageLike } from '../../../src/arcade/core/Progress';
import { Session } from '../../../src/arcade/core/Session';

const mem = (): StorageLike & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) }; };
const sig = (ts: number, swim = 0, stroke = 0, gait = 0) => ({ ts, swim: { count: swim }, stroke: { count: stroke }, gait: { count: gait } }) as never;
{
  const p = new Progress(mem(), () => new Date(2026, 10, 15, 10));
  const s = new Session(p);
  // 10 s of keyboard swimming: play time, distance, no active time
  for (let i = 0; i < 600; i++) s.update(1 / 60, { kind: 'swim', x: i * 0.05, y: -2, z: 0, speed: 3 });
  ok('keyboard play is play time and distance, never active time', Math.abs(s.playSec - 10) < 0.01 && s.activeSec === 0 && Math.abs(s.distanceM.swim - 29.95) < 0.1, { play: s.playSec, active: s.activeSec, dist: s.distanceM.swim });
  // 10 s of kicking at 1.5 a second
  let kicks = 0;
  s.onSignal(sig(0, 0));
  for (let i = 0; i < 600; i++) {
    if (i % 40 === 0) s.onSignal(sig(1000 + i * 16, ++kicks));
    s.update(1 / 60, { kind: 'swim', x: 30 + i * 0.05, y: -2, z: 0, speed: 3 });
  }
  ok('kicking counts as active for as long as it lasts', s.kicks === 15 && s.activeSec > 9.5 && s.activeSec < 11.3, { kicks: s.kicks, active: s.activeSec });
  for (let i = 0; i < 300; i++) s.update(1 / 60, { kind: 'swim', x: 60, y: -2, z: 0, speed: 0 });
  ok('active time stops about a second after the last kick', s.activeSec < 11.3, s.activeSec);
  s.onSignal(sig(99999, 500)); // producer restart: counter jumps
  ok('a counter jump (producer restart) is not movement', s.kicks === 15);
  s.update(1 / 60, { kind: 'swim', x: 900, y: -2, z: 0, speed: 0 });
  ok('a teleport is not distance', s.distanceM.swim < 61);
  s.breach(1.4); s.breach(2.6); s.breach(0.8);
  const first = s.place('wreck'), again = s.place('wreck');
  const sum = s.finish();
  ok('breaches keep the best height', sum.breaches === 3 && sum.bestBreachM === 2.6);
  ok('a place is new once', first && !again && sum.newPlaces.length === 1 && sum.places.length === 1);
  ok('finishing feeds the week and the totals', p.thisWeek().activeSec > 9.5 && p.data.totals.kicks === 15 && p.data.totals.sessions === 1 && p.thisWeek().days[0] === dayKey(new Date(2026, 10, 15)), p.thisWeek());
  const s2 = new Session(p); s2.breach(3.1);
  ok('a higher breach in a later session is reported as a record', s2.finish().records.some((r) => r.includes('3.1')));
}

done();
