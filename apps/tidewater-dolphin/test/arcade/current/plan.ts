// The plan Start would begin (core/book.ts planNow): ONE rule for the length and the mood, read by
// Today and by the director, so that what is shown and what is composed cannot differ. The first
// current and a welcome back are a Dip only when nothing was chosen; a choice wins.
//   npx tsx test/arcade/current/plan.ts
import { ok, done } from '../_t';
import { compose } from '../../../src/arcade/director/compose';
import { EVENTS, day, end, mem, open, swim, type Page } from './_page';

/** the outing the director would compose from the page's plan, as director/module.ts does */
const composed = (p: Page) => { const pn = p.book.planNow(); return compose({ date: p.k.clock.dayKey(), nth: 0, length: pn.length, mood: pn.mood, events: EVENTS, welcomeBack: pn.welcomeBack, first: pn.first, explicit: pn.explicit, newPlayer: p.book.newPlayer() }); };
const D1 = day(2027, 3, 1);

// ------------------------------------------------------------------ a fresh saving profile
{
  const s = mem();
  const p = open(s, D1);
  const pn = p.book.planNow(), t = p.book.today(), c = composed(p);
  ok('a fresh saving profile, nothing chosen: Start begins the introductory Dip, and Today says so (four minutes, steady)', pn.length === 'dip' && pn.mood === 'steady' && pn.why === 'first' && pn.first && !pn.explicit.length && pn.minutes === 4 && t.suggested.length === 'dip' && t.plan.why === 'first' && t.first, { pn, suggested: t.suggested });
  ok('the director composes exactly that: a Dip, the first current, the breach as its skill, nothing all-out', c.length === pn.length && c.mood === pn.mood && c.first && c.skill?.id === 'breach' && c.segments.every((x) => x.effort !== 'hard') && c.totalSec <= 330, { length: c.length, total: c.totalSec, skill: c.skill?.id });
  ok('looking is not choosing, and writes nothing: after Today is read ten times the save has not been touched and the plan is the same', (() => { const sets = s.sets; for (let i = 0; i < 10; i++) { p.book.today(); p.book.planNow(); } return s.sets === sets && p.book.planNow().why === 'first'; })());

  // explicit choices win, each of the three
  for (const [length, minutes] of [['dip', 4], ['swim', 10], ['voyage', 18]] as const) {
    const q = open(mem(), D1);
    q.book.choose({ length });
    const n = q.book.planNow(), cc = composed(q);
    ok(`chosen ${minutes} minutes (${length}) before the first current: Start begins a ${length}, Today says ${minutes} min, and the director composes a ${length}`, n.length === length && n.why === 'chosen' && n.explicit.length && n.minutes === minutes && q.book.today().suggested.length === length && cc.length === length && q.arcade.progress.data.settings.length === length, { n, composedLength: cc.length, total: cc.totalSec });
    ok(`  it is still the first current: the breach is its skill and nothing in it is all-out${length === 'dip' ? '' : `; it is a whole ${length}, not a Dip`}`, cc.first && cc.skill?.id === 'breach' && cc.segments.every((x) => x.effort !== 'hard') && (length === 'dip' ? cc.totalSec <= 330 : length === 'swim' ? cc.totalSec >= 480 && cc.totalSec <= 720 : cc.totalSec >= 850), { total: cc.totalSec, notes: cc.notes });
  }
  // the interface's own signal (07: ui/sources.ts changed('current', 'length', id)) is a choice too
  const q = open(mem(), D1);
  q.arcade.progress.data.settings.length = 'swim';
  q.k.bus.emit('settings:change' as never, { area: 'current', key: 'length', value: 'swim' } as never);
  ok('the interface saying "the player set How long to Swim" (settings:change) is a choice', q.book.planNow().length === 'swim' && q.book.planNow().explicit.length && q.book.planNow().why === 'chosen');
  q.k.bus.emit('settings:change' as never, { area: 'sound', key: 'length', value: 'voyage' } as never);
  q.k.bus.emit('settings:change' as never, { area: 'current', key: 'length', value: 'forever' } as never);
  ok('another owner\'s setting of the same name, or a length that is not one, changes nothing', q.book.planNow().length === 'swim');
  let told = 0;
  q.book.onPlan = () => { told++; };
  q.book.choose({ mood: 'lively' });
  ok('a mood is chosen the same way, and whoever composes is told the plan changed', q.book.planNow().mood === 'lively' && q.book.planNow().explicit.mood && told === 1);

  // the URL
  const u = open(mem(), D1, 'length=voyage&mood=calm');
  ok('?length and ?mood are choices', u.book.planNow().length === 'voyage' && u.book.planNow().mood === 'calm' && u.book.planNow().explicit.length && u.book.planNow().explicit.mood);
  // a run that saves nothing is never "first" (whole outings have to be testable), unless ?first asks
  const n = open(null, D1, 'noSave');
  ok('a run that saves nothing is not a first current: a Swim, steady, as usual', n.book.planNow().length === 'swim' && n.book.planNow().why === 'usual' && !n.book.planNow().first);
  ok('unless ?first asks', open(null, D1, 'noSave&first').book.planNow().why === 'first');
}

// ------------------------------------------------------------------ after the first current, and coming back
{
  const s = mem();
  let p = open(s, D1);
  swim(p, 200); end(p, 'dip', 4, 2);
  ok('once the first current has ended, the plan is the usual one: a Swim', !p.book.first && p.book.planNow().length === 'swim' && p.book.planNow().why === 'usual' && !p.book.planNow().first);
  p = open(s, day(2027, 3, 2));
  ok('the next day, untouched: a Swim, steady, not a first and not a welcome back', p.book.planNow().length === 'swim' && p.book.planNow().mood === 'steady' && p.book.planNow().why === 'usual' && !p.book.planNow().welcomeBack);
  p.book.choose({ length: 'voyage', mood: 'lively' });
  swim(p, 400); end(p, 'voyage', 4, 3);

  // five days away, untouched
  p = open(s, day(2027, 3, 7));
  const pn = p.book.planNow(), c = composed(p);
  ok('five days away, nothing chosen today: an easy Dip, calm, although the saved setting is a lively Voyage', p.book.daysAway === 5 && pn.welcomeBack && pn.why === 'welcome' && pn.length === 'dip' && pn.mood === 'calm' && !pn.explicit.length && p.arcade.progress.data.settings.length === 'voyage', { pn, saved: p.arcade.progress.data.settings });
  ok('the director composes that: a welcome back, a Dip, eased, calm', c.welcomeBack && c.length === 'dip' && c.mood === 'calm' && c.eased >= 1, { length: c.length, mood: c.mood, eased: c.eased });
  ok('the saved setting is not rewritten by being overridden for a day', p.arcade.progress.data.settings.length === 'voyage' && p.arcade.progress.data.settings.mood === 'lively');
  const gift = p.arcade.progress.data.sealegs.bonusSec;
  // the page is loaded again before anything is swum: still the welcome back (it was lost on a reload until 2026-12-24)
  p = open(s, day(2027, 3, 7, 12, 30));
  ok('the page loaded again before swimming: it is still the welcome back, and the gift toward sea legs is not given twice', p.book.planNow().welcomeBack && p.book.planNow().length === 'dip' && p.arcade.progress.data.sealegs.bonusSec === gift && gift === 180);
  // chosen today: wins
  p.book.choose({ length: 'swim' });
  const cw = composed(p);
  ok('chosen today, on the day back: ten minutes wins; it is still a welcome back (eased), and calm because no mood was chosen today', p.book.planNow().length === 'swim' && p.book.planNow().welcomeBack && p.book.planNow().why === 'chosen' && p.book.planNow().mood === 'calm' && cw.length === 'swim' && cw.welcomeBack && cw.eased >= 1 && cw.totalSec > 420, { pn: p.book.planNow(), total: cw.totalSec });
  swim(p, 300); end(p, 'swim', 4, 2);
  ok('after the first outing of the day back it is an ordinary day again: no welcome back; what was chosen today still stands (a Swim), now with the saved mood', !p.book.welcomeBack && !p.book.planNow().welcomeBack && p.book.planNow().length === 'swim' && p.book.planNow().mood === 'lively', p.book.planNow());
  // a choice lasts the day it was made on
  p = open(s, day(2027, 3, 14));
  ok('a week on (another welcome back): yesterday\'s choice is not today\'s; the Dip again', p.book.planNow().why === 'welcome' && p.book.planNow().length === 'dip');
  // the date moves on while the page is open
  const live = open(s, day(2027, 3, 14));
  live.book.choose({ length: 'voyage' });
  live.at.now = day(2027, 3, 15);
  ok('a choice made on one day does not carry past midnight in an open page', live.book.planNow().explicit.length === false, live.book.planNow());
}

// ------------------------------------------------------------------ a plan made while an outing is in hand is for the next one
{
  const p = open(mem(), D1, 'noSave');
  const first = p.book.planNow();
  // (the director reports the outing in hand; here, as it would: a Swim begun 200 s ago)
  p.book.runningNow = () => ({ length: 'swim', mood: 'steady', totalSec: 620, elapsedSec: 200, remainingSec: 420, state: 'running' });
  p.book.choose({ length: 'voyage', mood: 'calm' });
  const t = p.book.today();
  ok('while a Swim is running the player plans a calm Voyage: Today says the Swim is what is in hand (its own time and what is left of it) and the Voyage is what Start would begin next', first.length === 'swim' && !!t.running && t.running.length === 'swim' && t.running.remainingSec === 420 && t.plan.length === 'voyage' && t.plan.mood === 'calm' && t.suggested.length === 'voyage', { running: t.running, plan: t.plan });
}
done();
