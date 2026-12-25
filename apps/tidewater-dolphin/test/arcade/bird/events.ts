// The animals' two events as cards (events/bird/cards.ts): what each counts, and that neither is anything but optional
// and easy (F038). No page and no kernel: the cards alone, told what a runner tells them (02's director, or 05's own
// runner behind ?birdEvent=). What a runner does with them in a page is tools/playtest/policies/bird-stage.mjs
// (plans `events` and `round`).
//   npx tsx test/arcade/bird/events.ts
import { ok, done } from '../_t';
import { flowerRound, warmAir } from '../../../src/arcade/events/bird/cards';

// ---- Flower to flower: different flowers settled on, each once
{
  const card = flowerRound(() => null);
  ok('the flower round is the butterfly\'s own, easy, asks nothing of the legs, and counts flowers (more is better)', card.id === 'flower-round' && card.body === 'butterfly' && card.effort === 'easy' && card.usesLegs === false && card.unit === 'flowers' && card.better === 'higher' && card.peak === false, { seconds: card.seconds });
  card.landed(10, 20, 'heliconia');
  ok('a landing before the round has begun is not counted', card.number() === 0, card.number());
  card.begin({} as never);
  card.landed(10.02, 20.01, 'heliconia'); card.landed(10.03, 20.02, 'heliconia');
  ok('a flower settled on twice is counted once', card.number() === 1, card.number());
  card.landed(11.5, 20, 'heliconia'); card.landed(30, 40, 'bird of paradise'); card.landed(10.02, 20.01, 'heliconia');
  ok('three different flowers, the first of them three times in all: the number is three', card.number() === 3, card.number());
  ok('it says its number in words a player reads', card.format(1) === '1 flower' && card.format(3) === '3 flowers', [card.format(1), card.format(3)]);
  const mark = card.end();
  ok('three flowers is its first mark (two, four and six are the three)', mark === 1 && card.marks.join() === '2,4,6', { mark, marks: card.marks });
  card.landed(50, 60, 'heliconia');
  ok('a landing after the round has ended is not counted: its figure stays what it ended with (until 2026-12-25 it went on growing)', card.number() === 3, card.number());
  card.begin({} as never);
  ok('begun again it starts from nothing', card.number() === 0, card.number());
  card.landed(1, 1, 'heliconia'); card.landed(2, 2, 'heliconia'); card.landed(3, 3, 'heliconia'); card.landed(4, 4, 'heliconia'); card.landed(5, 5, 'heliconia'); card.landed(6, 6, 'heliconia');
  ok('six different flowers is its highest mark', card.number() === 6 && card.end() === 3, card.number());
}

// ---- The warm air: height gained in rising air with the wings still
{
  const a = { s: { y: 100, beatsLeft: 0 }, mode: 'air', airNow: { ridge: 0, thermal: 1.2 } };
  const card = warmAir(() => a as never);
  ok('the warm air is the Pteranodon\'s own, easy, asks nothing of the legs, and counts metres (more is better)', card.id === 'warm-air' && card.body === 'pteranodon' && card.effort === 'easy' && card.usesLegs === false && card.unit === 'm' && card.better === 'higher' && card.peak === false, { seconds: card.seconds });
  card.begin({} as never);
  for (let i = 0; i < 100; i++) { a.s.y += 0.1; card.update(0.1); }
  ok('ten metres risen in rising air with the wings still are ten metres', card.number() === 10, card.number());
  a.s.beatsLeft = 3;
  for (let i = 0; i < 100; i++) { a.s.y += 0.1; card.update(0.1); }
  ok('height made by beating is not counted (only what the air gave)', card.number() === 10, card.number());
  a.s.beatsLeft = 0; a.airNow.thermal = 0;
  for (let i = 0; i < 100; i++) { a.s.y += 0.1; card.update(0.1); }
  ok('nor is height gained outside rising air', card.number() === 10, card.number());
  a.airNow.thermal = 1.2;
  for (let i = 0; i < 100; i++) { a.s.y -= 0.1; card.update(0.1); }
  ok('sinking takes nothing back', card.number() === 10, card.number());
  for (let i = 0; i < 400; i++) { a.s.y += 0.1; card.update(0.1); }
  ok('fifty metres is its second mark (twenty, forty-five and eighty are the three)', card.number() === 50 && card.end() === 2 && card.marks.join() === '20,45,80', { number: card.number(), marks: card.marks });
  ok('it says its number in words a player reads, and what to do', card.format(50) === '50 m' && /wings still/.test(card.cue()), [card.format(50), card.cue()]);
}

done();
