// The clock (src/arcade/kernel/clock.ts): the local date, the week, the day's seed, seeded streams.
//   npx tsx test/arcade/kernel/clock.ts
import { ok, done } from '../_t';
import { Clock, dayKey, weekKey, parseDay, hashString, mulberry32 } from '../../../src/arcade/kernel/clock';
import { createKernel } from '../../../src/arcade/kernel';

ok('day and week keys are local, ISO weeks start on Monday, and the year boundary is right', dayKey(new Date(2026, 11, 6, 23, 59)) === '2026-12-06' && weekKey(new Date(2026, 10, 15)) === '2026-W46' && weekKey(new Date(2026, 10, 16)) === '2026-W47' && weekKey(new Date(2027, 0, 1)) === '2026-W53');
ok('a day is parsed to its local noon; nonsense is refused', parseDay('2026-12-25')!.getHours() === 12 && dayKey(parseDay('2026-12-25')!) === '2026-12-25' && parseDay('2026-02-30') === null && parseDay('tomorrow') === null);
{
  let real = new Date(2026, 11, 6, 8, 0, 0);
  const c = new Clock(() => real);
  ok('unset, the clock is the real one', c.now().getTime() === real.getTime() && !c.overridden && c.dayKey() === '2026-12-06');
  ok('set to a day, it is that day', c.set('2026-12-25') && c.overridden && c.dayKey() === '2026-12-25' && c.weekKey() === '2026-W52');
  real = new Date(2026, 11, 6, 8, 30, 0);
  ok('and time runs on from there', c.now().getHours() === 12 && c.now().getMinutes() === 30);
  ok('a string that is not a date leaves it alone', c.set('soon') === false && c.dayKey() === '2026-12-25');
  c.advance(7);
  ok('advancing by days moves the date', c.dayKey() === '2027-01-01' && c.weekKey() === '2026-W53');
  c.set(null);
  ok('and it can be given back to the real clock', !c.overridden && c.dayKey() === '2026-12-06');
}
{
  const a = new Clock(() => new Date(2026, 11, 6, 7)), b = new Clock(() => new Date(2026, 11, 6, 22)), next = new Clock(() => new Date(2026, 11, 7, 7));
  ok('the day\'s seed is the same all day, for everyone, and different tomorrow', a.seed() === b.seed() && a.seed() !== next.seed() && Number.isInteger(a.seed()) && a.seed() >= 0);
  const take = (c: Clock, purpose: string, n = 5): string => { const r = c.stream(purpose); return Array.from({ length: n }, () => r().toFixed(6)).join(); };
  ok('a stream gives the same numbers every time it is asked for on the same day', take(a, 'route') === take(b, 'route') && take(a, 'route') === take(a, 'route'));
  ok('each purpose has its own stream, and tomorrow\'s are different', take(a, 'route') !== take(a, 'weather') && take(a, 'route') !== take(next, 'route'));
  const r = a.stream('events');
  const xs = Array.from({ length: 4000 }, () => r());
  const mean = xs.reduce((s, x) => s + x, 0) / xs.length;
  ok('the numbers are in [0, 1) and spread evenly', xs.every((x) => x >= 0 && x < 1) && Math.abs(mean - 0.5) < 0.03, +mean.toFixed(3));
  ok('the hash and the generator are stable across runs (seeds are part of saved days)', hashString('tidewater:2026-12-06') === 1506565753 && mulberry32(42)().toFixed(6) === '0.601104', [hashString('tidewater:2026-12-06'), mulberry32(42)().toFixed(6)]);
}
{
  const k = createKernel({ qs: new URLSearchParams('date=2026-12-25&noSave'), now: () => new Date(2026, 11, 6, 9) });
  ok('?date= sets the kernel\'s clock', k.clock.dayKey() === '2026-12-25' && k.clock.overridden);
  const warn = console.warn; let said = 0; console.warn = () => { said++; };
  const bad = createKernel({ qs: new URLSearchParams('date=christmas'), now: () => new Date(2026, 11, 6, 9) });
  console.warn = warn;
  ok('a ?date= that is not a date is reported and today is used', bad.clock.dayKey() === '2026-12-06' && said === 1);
}

done();
