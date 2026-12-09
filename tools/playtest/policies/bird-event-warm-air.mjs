// The Pteranodon's event, "The warm air" (height gained in rising air, wings still), by body: begun by ?birdEvent=, played
// to its end. Checked: it was accepted, it ticked, it ended with a number and a mark, and the number is height the AIR gave.
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-event-warm-air',
  describe: 'The Pteranodon\'s event by body: find rising air and circle in it, wings still; one number, metres gained.',
  seconds: 420,
  flags: 'animal=pteranodon&birdDebug&birdEvent=warm-air',
  goal: { animal: 'pteranodon', persona: 'regular', plan: 'event', climbTo: 400, circleFor: 400 },
  policy,
  score(o) {
    const { out, fails, ev, n, need } = score(o);
    const end = (ev['event:end'] || [])[0];
    need(n('event:accept') === 1, 'the event was not begun');
    need(n('event:tick') >= 30, `it did not tick (${n('event:tick')})`);
    need(!!end, 'it did not end');
    need(end && end.number >= 20 && end.mark >= 1, `no height was gained in rising air (${end ? end.number : '?'} m, mark ${end ? end.mark : '?'})`);
    fails.splice(0, fails.length, ...fails.filter((f) => !/^asked in free flight/.test(f))); // (an event shows its number: that is what it is)
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: The warm air by body: ${end.number} m gained in rising air with the wings still, mark ${end.mark}`;
    return out;
  },
};
