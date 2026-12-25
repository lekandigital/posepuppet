// The pod's two companions, and who has them (director/pod.ts): an event of the current has first
// call; the bay (08, at the surge's second tier) is refused while an event has one and cannot let
// go of what an event took; a companion that is let go swims away and fades, it does not vanish.
// This is 08's 02-pod.patch of 2026-12-21, reconciled: the fault in that patch is the fifth check.
import { ok, done } from '../_t';
import { Pod, LEAVE_S, LEAVE_FADE_S } from '../../../src/arcade/director/pod';

const go = (): boolean => true;
const run = (p: Pod, sec: number, each?: (t: number) => void): ReturnType<Pod['update']> => {
  let last = p.update(0, 0, go);
  for (let t = 0; t < sec; t += 1 / 30) { each?.(t); last = p.update(1 / 30, 0, go); }
  return last;
};

{
  const p = new Pod(2);
  ok('there are exactly two companions, and none is out before anyone asks', p.forBay.length === 2 && p.forEvents.length === 2 && p.out() === 0 && p.free());
  ok('nothing is drawn before anyone asks', p.update(1 / 30, 0, go).every((m) => !m.visible));

  // ---- the bay calls them alongside (the surge's second tier)
  const player = { x: 0, z: 0, yaw: 0, speed: 4.5 };
  const callBay = (): boolean[] => p.forBay.map((c, i) => c.station(player.x + (i ? 3.4 : -3.4), player.z - 1, player.yaw, player.speed, 1.4));
  ok('the bay may take both while no event has them', callBay().every(Boolean) && p.out() === 2 && p.holders().every((h) => h === 'bay'));
  ok('the bay\'s calling of them does not make them busy (podFree stays true)', p.free());
  const first = p.update(1 / 30, 0, go);
  ok('each is first seen astern of its station, not on it', first.every((m, i) => m.visible && Math.hypot(m.pose.x - (i ? 3.4 : -3.4), m.pose.z + 1) > 9), first.map((m) => [m.pose.x, m.pose.z]));
  let near = -1;
  run(p, 8, (t) => { player.z += player.speed / 30; callBay(); const ps = p.forBay.map((c) => c.pose()); if (near < 0 && ps.every((q, i) => Math.hypot(q.x - (player.x + (i ? 3.4 : -3.4)), q.z - (player.z - 1)) < 5)) near = t; });
  ok('both are alongside a swimmer at an easy pace within four seconds', near >= 0 && near < 4, { near });
  {
    // a swimmer in a surge (8.5 m/s, the second tier's pace): the shared body's 7.5 m/s would never come up
    const q = new Pod(2), pl = { z: 0, v: 8.5 };
    let at = -1;
    run(q, 9, (t) => { pl.z += pl.v / 30; q.forBay.forEach((c, i) => c.station(i ? 3.4 : -3.4, pl.z - 1, 0, pl.v, 1.4)); if (at < 0 && q.forBay.every((c, i) => Math.hypot(c.pose().x - (i ? 3.4 : -3.4), c.pose().z - (pl.z - 1)) < 5)) at = t; });
    ok('and alongside a swimmer in a surge (8.5 m/s) within six', at >= 0 && at < 6, { at });
  }

  // ---- an event of the current takes them: the bay's claim ends there
  p.forEvents.forEach((c, i) => c.station(player.x + (i ? 4 : -4), player.z - 5, 0, 4.2, 1.6));
  ok('an event that stations a companion the bay had out takes it (the patch left the bay\'s claim standing)', p.holders().every((h) => h === 'event') && !p.free(), p.holders());
  ok('the bay is refused while an event has them', callBay().every((r) => r === false) && p.holders().every((h) => h === 'event'));
  p.forBay.forEach((c) => c.release());
  ok('and the bay\'s release does not let go of the event\'s pod', p.holders().every((h) => h === 'event') && p.update(1 / 30, 0, go).every((m) => m.visible && m.solid === 1));

  // ---- the event ends: they leave
  const before = p.forEvents.map((c) => c.pose());
  p.forEvents.forEach((c) => c.release());
  ok('let go, nobody has them and the bay may call again', p.free() && p.holders().every((h) => h === null));
  const just = p.update(1 / 30, 0, go);
  ok('a companion that is let go is still in the picture', just.every((m) => m.visible && m.solid === 1) && p.out() === 2);
  const mid = run(p, LEAVE_S - LEAVE_FADE_S * 0.5 - 1 / 30);
  const moved = p.forEvents.map((c, i) => Math.hypot(c.pose().x - before[i].x, c.pose().z - before[i].z));
  ok('it swims away (more than twelve metres in three and a half seconds) and goes down', moved.every((d) => d > 12) && mid.every((m) => m.pose.y < -2.5), { moved, y: mid.map((m) => m.pose.y) });
  ok('the two leave to opposite sides', Math.sign(p.forEvents[0].pose().x - before[0].x) !== Math.sign(p.forEvents[1].pose().x - before[1].x), p.forEvents.map((c) => c.pose().x));
  ok('fading as it goes', mid.every((m) => m.visible && m.solid > 0 && m.solid < 1), mid.map((m) => m.solid));
  const gone = run(p, LEAVE_FADE_S);
  ok('and is then out of the picture', gone.every((m) => !m.visible) && p.out() === 0);
}

{
  // ---- each leaves to the side it is ON, whichever companion was put there and whatever the heading.
  // (Found in the first daylight picture of them leaving, 2026-12-25: the side went by number, 08's bay stations them the
  // other way about, and the two turned across each other and across the player's bow.)
  const lateral = (q: { x: number; z: number }, mid: { x: number; z: number }, yaw: number): number => (q.x - mid.x) * Math.cos(yaw) - (q.z - mid.z) * Math.sin(yaw);
  for (const [label, yaw, swap] of [['as the bay stations them (the first on the side the number rule sent the second to)', 0, true], ['on another heading, the first on that side', 2.1, true], ['on another heading, the first on the other', -1.3, false]] as const) {
    const p = new Pod(2);
    const pl = { x: 40, z: -20 }, v = 5;
    const stationAll = (): void => { p.forBay.forEach((c, i) => { const side = (i === 0) === swap ? 3.4 : -3.4; c.station(pl.x + Math.cos(yaw) * side, pl.z - Math.sin(yaw) * side, yaw, v, 1.4); }); };
    run(p, 8, () => { pl.x += (Math.sin(yaw) * v) / 30; pl.z += (Math.cos(yaw) * v) / 30; stationAll(); });
    const at = p.forBay.map((c) => c.pose());
    const mid = { x: (at[0].x + at[1].x) / 2, z: (at[0].z + at[1].z) / 2 };
    const side0 = at.map((q) => lateral(q, mid, yaw));
    p.forBay.forEach((c) => c.release());
    let crossed = false, least = Infinity;
    run(p, LEAVE_S - 0.2, () => {
      const now = p.forBay.map((c) => c.pose());
      // the middle goes on along the heading at the pace they had; a companion that changes side of it has crossed the bow
      mid.x += (Math.sin(yaw) * v) / 30; mid.z += (Math.cos(yaw) * v) / 30;
      now.forEach((q, i) => { if (Math.sign(lateral(q, mid, yaw)) !== Math.sign(side0[i])) crossed = true; });
      least = Math.min(least, Math.hypot(now[0].x - now[1].x, now[0].z - now[1].z));
    });
    const end = p.forBay.map((c) => lateral(c.pose(), mid, yaw));
    ok(`let go ${label}: each turns away to its own side, further from the middle than it was, and neither crosses the other or the bow`,
      !crossed && end.every((l, i) => Math.sign(l) === Math.sign(side0[i]) && Math.abs(l) > Math.abs(side0[i]) + 8) && least >= Math.abs(side0[0] - side0[1]) - 0.5,
      { yaw, at: side0.map((x) => +x.toFixed(1)), after: end.map((x) => +x.toFixed(1)), leastApart: +least.toFixed(1) });
  }
  // a companion alone has no middle to turn from: it goes by its number, as before
  const one = new Pod(2);
  one.forEvents[0].station(0, 0, 0, 4); run(one, 3); const was = one.forEvents[0].pose(); one.forEvents[0].release(); run(one, 3);
  ok('a companion let go alone still turns away and goes', Math.hypot(one.forEvents[0].pose().x - was.x, one.forEvents[0].pose().z - was.z) > 10 && Math.abs(one.forEvents[0].pose().x - was.x) > 4);
}

{
  // ---- water a companion may not swim in, astern of where it is wanted (the float, the shallows by the beach).
  // (Played 2026-12-25: called alongside a player who had just left the float, the second companion was put twelve metres
  // astern in such water. A body there can only turn on the spot. It stayed 21 m astern and faded out without having moved.)
  const allowed = (x: number, z: number): boolean => z > -5;       // nothing may swim south of z = -5
  const p = new Pod(2);
  p.update(1 / 30, 0, allowed);                                    // the director has said what water there is
  const pl = { z: 0 }, v = 5;
  const call = (): void => { p.forBay.forEach((c, i) => c.station(i ? 3.4 : -3.4, pl.z - 1, 0, v, 1.4)); };
  call();
  const first = p.forBay.map((c) => c.pose());
  ok('called alongside with forbidden water astern, each is first seen in water it may swim in, astern of its station', first.every((q) => allowed(q.x, q.z) && q.z <= pl.z - 1), first.map((q) => +q.z.toFixed(1)));
  let last = p.update(0, 0, allowed);
  for (let t = 0; t < 6; t += 1 / 30) { pl.z += v / 30; call(); last = p.update(1 / 30, 0, allowed); }
  ok('and both come up alongside (within three metres of their stations in six seconds)', last.every((m, i) => Math.hypot(m.pose.x - (i ? 3.4 : -3.4), m.pose.z - (pl.z - 1)) < 3), last.map((m) => +(m.pose.z - pl.z).toFixed(1)));
  // one that is already IN forbidden water (put there before the director had said what water there is) is not held there
  const q = new Pod(2);
  q.forBay.forEach((c, i) => c.station(i ? 3.4 : -3.4, -1, 0, v, 1.4));   // no update yet: placed twelve metres astern, at z = -13
  const stuckAt = q.forBay.map((c) => c.pose().z);
  let ql = q.update(0, 0, allowed); const pz = { z: 0 };
  for (let t = 0; t < 6; t += 1 / 30) { pz.z += v / 30; q.forBay.forEach((c, i) => c.station(i ? 3.4 : -3.4, pz.z - 1, 0, v, 1.4)); ql = q.update(1 / 30, 0, allowed); }
  ok('a companion that finds itself in forbidden water swims out of it to its station (it used to turn on the spot for ever)', stuckAt.every((z) => z < -5) && ql.every((m, i) => allowed(m.pose.x, m.pose.z) && Math.hypot(m.pose.x - (i ? 3.4 : -3.4), m.pose.z - (pz.z - 1)) < 3), { placedAt: stuckAt, now: ql.map((m) => +(m.pose.z - pz.z).toFixed(1)) });
  q.forBay.forEach((c) => c.release());
  const lz = q.forBay.map((c) => c.pose());
  for (let t = 0; t < 3; t += 1 / 30) ql = q.update(1 / 30, 0, allowed);
  ok('and, let go, both swim away (neither is left where it was)', q.forBay.every((c, i) => Math.hypot(c.pose().x - lz[i].x, c.pose().z - lz[i].z) > 8));
}

{
  // ---- called back while leaving: it turns round from where it is
  const p = new Pod(2);
  p.forBay.forEach((c, i) => c.station(i ? 3 : -3, 0, 0, 4, 1.4));
  run(p, 5);
  p.forBay.forEach((c) => c.release());
  run(p, 1.5);
  const away = p.forBay.map((c) => c.pose());
  ok('the bay can call them back while they are leaving', p.forBay.every((c, i) => c.station(i ? 3 : -3, 0, 0, 4, 1.4)) && p.holders().every((h) => h === 'bay'));
  const back = p.update(1 / 30, 0, go);
  ok('and they come from where they had got to, at full strength', back.every((m, i) => m.visible && m.solid === 1 && Math.hypot(m.pose.x - away[i].x, m.pose.z - away[i].z) < 1));
}

{
  // ---- a release that is not yours does nothing; one companion may be held and the other not
  const p = new Pod(2);
  p.forEvents[0].station(0, 0, 0, 4);
  ok('with one companion in an event the pod is not free', !p.free());
  ok('the bay may still take the other, and only the other', p.forBay[0].station(1, 1, 0, 4) === false && p.forBay[1].station(1, 1, 0, 4) === true, p.holders());
  p.forEvents[1].release();
  ok('an event cannot let go of the bay\'s', p.holders()[1] === 'bay');
  ok('state() is small and says who has each', JSON.stringify(p.state()) === JSON.stringify({ out: 2, holders: ['event', 'bay'], leaving: 0 }), p.state());
}

{
  // ---- held water (a card is up): nobody moves, nobody is lost
  const p = new Pod(2);
  p.forBay.forEach((c, i) => c.station(i ? 3 : -3, 0, 0, 4));
  run(p, 3);
  const a = p.forBay.map((c) => c.pose());
  for (let i = 0; i < 90; i++) p.update(0, 0, go);
  const b = p.forBay.map((c) => c.pose());
  ok('while the bay is held they stay where they are', a.every((q, i) => q.x === b[i].x && q.z === b[i].z) && p.out() === 2);
}
done();
