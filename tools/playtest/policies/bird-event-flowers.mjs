// The butterfly's event, "Flower to flower" (flowers settled on, each once), by body: begun by ?birdEvent=, played to its end.
import base, { policy, score } from './bird-fly.mjs';
export default {
  ...base,
  name: 'bird-event-flowers',
  describe: 'The butterfly\'s event by body: settle on flower after flower; one number, flowers visited.',
  seconds: 360,
  flags: 'animal=butterfly&birdDebug&birdEvent=flower-round',
  goal: { animal: 'butterfly', persona: 'regular', plan: 'event' },
  policy,
  score(o) {
    const { out, fails, ev, n, need } = score(o);
    const end = (ev['event:end'] || [])[0];
    need(n('event:accept') === 1, 'the event was not begun');
    need(!!end, 'it did not end');
    need(end && end.number >= 2 && end.mark >= 1, `fewer than two flowers were visited (${end ? end.number : '?'})`);
    fails.splice(0, fails.length, ...fails.filter((f) => !/^asked in free flight/.test(f)));
    out.verdict = fails.length ? `FAIL: ${fails.join('; ')}` : `PASS: Flower to flower by body: ${end.number} flowers, mark ${end.mark}`;
    return out;
  },
};
