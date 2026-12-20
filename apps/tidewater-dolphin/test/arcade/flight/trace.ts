// The per-frame trace (src/arcade/flight/trace.ts), without a screen.
//   npx tsx test/arcade/flight/trace.ts
// It only records, so what is checked is that it records what it says: her outline on the picture from the camera
// as it was finally placed, and one row a frame with the columns its header names.
import { ok, done } from '../_t';
import { FlightTrace, outlineOnScreen, TRACE_COLUMNS, OUTLINE, type Outline } from '../../../src/arcade/flight/trace';
import { FlightCamera, type CamInput } from '../../../src/arcade/flight/camera';
import { v3, quat, qFromHPB, DEG } from '../../../src/arcade/flight/vec';

const r2 = (x: number): number => Math.round(x * 100) / 100;
const input = (): CamInput => ({
  dt: 1 / 60, view: 'chase', pos: v3(0, 300, 0), vel: v3(0, 0, 80), q: quat(), bank: 0, span: 9.74, aim: v3(0, 0, 1), eye: v3(0, 301, 0.5), lookUp: 0,
  freeLook: false, lookBack: false, zoom: false, lookDx: 0, lookDy: 0, engine: 0, buffet: 0, jolt: 0, shake: 0, cockpitRoll: 1, waterH: 0, ground: () => -50,
});
const O: Outline = { x0: 0, x1: 0, y0: 0, y1: 0, outF: 0, outW: 0, outT: 0 };

{
  const cam = new FlightCamera(), I = input();
  let o = cam.out; for (let i = 0; i < 120; i++) { I.pos.z += I.vel.z * I.dt; o = cam.update(I); }
  outlineOnScreen(o, 16 / 9, I.pos, I.q, I.span, O);
  ok('settled behind her at height: the whole outline is on the picture, below the centre, about a third of its width',
    O.outF + O.outW + O.outT === 0 && O.y1 < 0.1 && O.y0 > -0.9 && O.x1 - O.x0 > 0.5 && O.x1 - O.x0 < 0.9, { x: [r2(O.x0), r2(O.x1)], y: [r2(O.y0), r2(O.y1)] });
  // the same aircraft with the camera turned away from her: every point is off the picture and is counted by its part
  const away = { ...o, fwd: v3(-o.fwd.x, -o.fwd.y, -o.fwd.z), right: v3(-o.right.x, -o.right.y, -o.right.z) };
  outlineOnScreen(away, 16 / 9, I.pos, I.q, I.span, O);
  ok('seen from a camera facing away, every point of her is counted as off the picture, by part', O.outF === 3 && O.outW === 2 && O.outT === 3 && OUTLINE.length === 8, { ...O });
  // the view swung to one side of her: a wing tip leaves the picture first
  const side = { ...o, fwd: v3(Math.sin(30 * DEG), 0, Math.cos(30 * DEG)), right: v3(Math.cos(30 * DEG), 0, -Math.sin(30 * DEG)) };
  outlineOnScreen(side, 16 / 9, I.pos, qFromHPB(quat(), 0, 0, 0), I.span, O);
  ok('with the view swung 30 degrees off her, part of her leaves the side of the picture and the rest does not', O.outF + O.outW + O.outT > 0 && O.outF + O.outW + O.outT < 8 && O.x0 < -1, { ...O, x0: r2(O.x0) });
}
{
  const T = new FlightTrace();
  T.push(1 / 60, [1]);
  ok('off, it keeps nothing', T.rows.length === 0 && T.marks.length === 0);
  T.start(); T.mark('a');
  const row = new Array(TRACE_COLUMNS.length - 2).fill(0).map((_, i) => i + 0.123456789);
  T.push(1 / 60, row); T.push(1 / 120, row); T.mark('b');
  const d = T.dump();
  ok('on, one row a frame with the header\'s columns; the frame number and the game time lead each row; marks carry both',
    d.rows.length === 2 && d.rows[0].length === TRACE_COLUMNS.length && d.rows[1][0] === 1 && Math.abs(d.rows[1][1] - 0.025) < 1e-5 && d.marks[0].i === 0 && d.marks[1].i === 2 && d.columns[0] === 'i' && d.columns[1] === 't',
    { columns: d.columns.length, t: d.rows.map((x) => x[1]) });
  T.max = 2; T.push(1 / 60, row);
  ok('it stops keeping rows at its limit and goes on counting frames', T.rows.length === 2);
  T.push(1 / 60, [Number.NaN, Infinity]);
  T.stop(); T.push(1 / 60, row);
  ok('a number that is not one is kept as zero, never as text', T.dump().rows.every((x) => x.every((y) => Number.isFinite(y))));
}
done();
