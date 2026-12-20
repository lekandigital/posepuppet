// The flying animals' events (05 Bird): the cards for 02's director, and a development runner.
//
// The cards are registered for the director (kernel.registry.events): it offers one at a gate, and
// begins, updates and ends it. Until that is merged, and for tests, `?birdEvent=<id>` begins a card
// when its animal is in hand, in the air and where the event is done (the flower round: among flowers)
// and runs it here: its own clock (the card's shortest time), a tick a second, the number slot, the end
// and the mark.
//
// The animals' BODIES are `chapter: 0`; an event names no chapter, so by 02's rule it belongs to
// chapter three (FREE_BODY_PAGES_CHAPTER on game/02-current). Nothing here locks anything.
import { defineModule } from '../../kernel';
import type { Arcade } from '../../index';
import '../../craft/bird/shared/events';
import { animal } from '../../craft/bird/shared/roster';
import { FlyingAnimal } from '../../craft/bird/shared/FlyingAnimal';
import { flowerRound, warmAir, type BirdCard } from './cards';

const climb = warmAir(() => animal('pteranodon'));
const round = flowerRound(() => animal('butterfly'));
const cards: BirdCard[] = [climb, round];

export default defineModule({
  id: 'events/bird',
  order: 47,
  register(k) {
    for (const c of cards) k.registry.events.add(c);
  },
  install(k, a) {
    const arcade = a as Arcade;
    const fleet = arcade.fleet as unknown as { active: unknown };
    // ---- the butterfly's card counts landings, whoever is running it
    let running: BirdCard | null = null;
    k.bus.on('bird:land', (d) => { if (d.on === 'flower' && d.species === 'butterfly') { const c = animal('butterfly'); if (c) round.landed(c.s.x, c.s.z, d.plant ?? 'flower'); } });
    k.bus.on('event:accept', (d) => { const c = cards.find((x) => x.id === d.event); if (c) running = c; });
    k.bus.on('event:end', (d) => { if (running && running.id === d.event) running = null; });

    // ---- ?birdEvent=<id>: the development runner
    const want = k.flags.get('birdEvent');
    const dev = want ? cards.find((c) => c.id === want) ?? null : null;
    if (want && !dev) console.warn(`[bird] ?birdEvent=${want}: no such event (${cards.map((c) => c.id).join(', ')})`);
    let t = -1, tick = 0, over = -1, lastMark = -1;
    k.registry.state.add('birdEvent', () => (dev ? { id: dev.id, running: t >= 0 && over < 0, t: Math.round(Math.max(t, 0) * 10) / 10, of: dev.seconds[0], number: dev.number(), unit: dev.unit, mark: lastMark, cue: dev.cue() } : null));
    if (!dev) return;
    k.registry.systems.add({
      id: 'bird-event',
      order: 48,
      update(f) {
        const c = fleet.active;
        const mine = c instanceof FlyingAnimal && c.id === dev.body;
        if (t < 0) {
          // begun once the animal is in hand and has left whatever it was on (an event is flown, not sat through)
          if (mine && over < 0 && (c as FlyingAnimal).mode === 'air' && (!dev.ready || dev.ready())) {
            t = 0; tick = 0;
            dev.begin({ random: k.clock.stream('event:' + dev.id), player: () => ({ kind: 'bird', speed: 0, x: 0, y: 0, z: 0 }) as never, calibration: null });
            k.bus.emit('event:accept', { event: dev.id });
          }
          return;
        }
        if (over >= 0) {
          over += f.dt;
          if (over > 5) { k.hud.number.set('event', null); over = 1e9; }
          return;
        }
        if (f.paused) return;
        t += f.dt; tick += f.dt;
        dev.update(f.dt);
        const n = dev.number(), left = Math.max(0, dev.seconds[0] - t);
        k.hud.number.set('event', { style: 'big', label: dev.name, value: dev.format(n).replace(/ .*/, ''), unit: dev.unit, meter: Math.min(1, n / dev.marks[2]), cue: dev.cue(), foot: `${Math.ceil(left)} s left · leave it any time` });
        if (tick >= 1) { tick -= 1; k.bus.emit('event:tick', { event: dev.id, number: n, unit: dev.unit }); }
        if (left <= 0 || !mine) {
          const mark = dev.end(); lastMark = mark; over = 0;
          k.bus.emit('event:end', { event: dev.id, number: n, unit: dev.unit, mark });
          k.hud.number.set('event', { style: 'big', label: dev.name, value: dev.format(n).replace(/ .*/, ''), unit: dev.unit, foot: ['Done', 'Low water', 'High water', 'Spring tide'][mark], footStrong: true as never });
        }
      },
    });
  },
});
