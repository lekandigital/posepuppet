// Raise both arms to say yes: it cannot fire by accident (07 Glass).
import { ok, done } from '../_t';
import { HoldToConfirm } from '../../../src/arcade/ui/logic/hold';

const dt = 1 / 30;
const run = (h: HoldToConfirm, seconds: number, arms: number | null, conf = 1): number => { let fired = 0; for (let t = 0; t < seconds; t += dt) if (h.update(dt, arms, conf)) fired++; return fired; };
{
  const h = new HoldToConfirm();
  ok('arriving with arms already up answers nothing', run(h, 3, 1) === 0);
  run(h, 0.3, 0);
  ok('arms down, then up and held: yes, once', run(h, 1.2, 1) === 1);
  ok('still up afterwards: not again', run(h, 3, 1) === 0);
  run(h, 0.3, 0);
  ok('down and up again: yes again', run(h, 1.2, 1) === 1);
}
{
  const h = new HoldToConfirm();
  run(h, 0.2, 0);
  ok('a card just opened cannot be answered before it can be read', run(h, 0.6, 1) === 0);
}
{
  const h = new HoldToConfirm();
  run(h, 1.5, 0);
  run(h, 0.5, 1);
  ok('part of a hold shows as progress', h.progress > 0.4 && h.progress < 1, h.progress);
  run(h, 0.4, 0);
  ok('lowering the arms empties it (cancelled)', h.progress === 0);
  ok('a hold that was cancelled did not fire', run(h, 0.5, 1) === 0);
}
{
  const h = new HoldToConfirm();
  run(h, 1.5, 0);
  ok('a body the tracker is unsure of says nothing', run(h, 3, 1, 0.3) === 0);
  ok('no body at all says nothing', run(h, 3, null) === 0);
}
done();
