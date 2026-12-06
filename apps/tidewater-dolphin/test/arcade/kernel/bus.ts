// The event bus (src/arcade/kernel/bus.ts) and the sound seam that listens to it.
//   npx tsx test/arcade/kernel/bus.ts
import { ok, done } from '../_t';
import { Bus, RING } from '../../../src/arcade/kernel/bus';
import { SoundSeam } from '../../../src/arcade/kernel/sound';
import type { Envelope } from '../../../src/arcade/kernel/bus';

{
  let t = 0, ms = 1000;
  const bus = new Bus({ t: () => t, ms: () => ms });
  const got: string[] = [];
  const off = bus.on('craft:board', (d, e) => got.push(`${d.craft}@${e.t}#${e.seq}`));
  bus.onAny((e) => got.push(`any:${e.type}`));
  t = 12.3456; ms = 1500.04;
  bus.emit('craft:board', { craft: 'scull', kind: 'row', name: 'Single scull' });
  ok('a listener hears the payload and the envelope; a listener for everything hears it too', got.join(' ') === 'scull@12.346#1 any:craft:board', got);
  const e = bus.recent(1)[0];
  ok('every event carries a sequence number, the game\'s clock and the page\'s clock', e.seq === 1 && e.t === 12.346 && e.ms === 1500 && e.type === 'craft:board');
  off();
  bus.emit('craft:board', { craft: 'rowboat', kind: 'row', name: 'Rowboat' });
  ok('after unsubscribing, a listener hears nothing more', got.filter((g) => g.startsWith('rowboat')).length === 0 && got.at(-1) === 'any:craft:board');
}
{
  const bus = new Bus();
  const order: number[] = [];
  const err = console.error; let complaints = 0; console.error = () => { complaints++; };
  bus.on('jump', () => order.push(1));
  bus.on('jump', () => { throw new Error('a broken listener'); });
  bus.on('jump', () => order.push(3));
  bus.emit('jump', { metres: 2.1 });
  bus.emit('jump', { metres: 2.2 });
  console.error = err;
  ok('a listener that throws does not stop the others, or the producer; it is reported once', order.join('') === '1313' && complaints === 1, { order, complaints });
}
{
  const bus = new Bus();
  for (let i = 0; i < RING + 40; i++) bus.emit('kick', { rate: 1.2, count: i });
  const r = bus.recent(1000);
  ok(`the ring keeps the last ${RING} events, oldest first`, r.length === RING && r[0].seq === 41 && r.at(-1)!.seq === RING + 40 && bus.count === RING + 40);
  ok('recent(n) is the newest n; recent(n, since) is only what came after a sequence number', bus.recent(3).map((e) => e.seq).join() === `${RING + 38},${RING + 39},${RING + 40}` && bus.recent(50, RING + 38).length === 2);
}
{
  // a listener may subscribe or unsubscribe while an event is being delivered
  const bus = new Bus();
  let late = 0;
  const off = bus.on('entry', () => { off(); bus.on('entry', () => late++); });
  bus.emit('entry', { kind: 'clean', chain: 1 });
  bus.emit('entry', { kind: 'flat', chain: 0 });
  ok('subscribing and unsubscribing during delivery is safe', late === 1);
}
{
  // the sound seam: silent by default, every event reaches an attached driver at once, never under ?noAudio
  const bus = new Bus();
  const seam = new SoundSeam(bus, { disabled: false, log: false });
  bus.emit('kick', { rate: 1.1 });
  ok('with nothing attached the seam is silent, and still hears the bus', seam.heard === 1 && !seam.attached);
  const heard: Envelope[] = [];
  let updates = 0;
  ok('a driver attaches', seam.attach({ onEvent: (e) => heard.push(e), update: () => updates++ }) === true && seam.attached);
  bus.emit('surge:tier', { tier: 2, direction: 'up' });
  seam.update(1 / 60, { x: 0, y: 1, z: 0, underwater: false, depth: 0 });
  ok('the driver hears each event as it is published, and is updated once a frame', heard.length === 1 && heard[0].type === 'surge:tier' && updates === 1);
  const muted = new SoundSeam(new Bus(), { disabled: true, log: false });
  ok('under ?noAudio nothing can be attached', muted.attach({ onEvent: () => {} }) === false && !muted.attached && muted.disabled);
}

done();
