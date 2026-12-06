// Timed passages with ghosts (src/arcade/play/Passages.ts, 02 The Current), on the kernel's place
// detection (src/arcade/kernel/places.ts).
//   npx tsx test/arcade/current/passages.ts
import { ok, done } from '../_t';
import { Places, type Place } from '../../../src/arcade/kernel/places';
import { Passages } from '../../../src/arcade/play/Passages';

{
  const list: Place[] = [
    { id: 'pier', name: 'The pier', text: '', x: 0, y: 0, z: 0, radius: 10 },
    { id: 'wreck', name: 'The wreck', text: '', x: 100, y: -10, z: 0, radius: 10 },
    { id: 'temple', name: 'The temple', text: '', x: 100, y: -15, z: 100, radius: 10 },
  ];
  const places = new Places(list);
  const rec: Record<string, { bestS: number; ghost?: number[] }> = {};
  const passages = new Passages([{ id: 'pier-wreck', from: 'pier', to: 'wreck', name: 'Out' }, { id: 'wreck-temple', from: 'wreck', to: 'temple', name: 'Run' }], places, (k) => rec[k]);
  const log: string[] = [];
  let pos = { x: 0, y: 0, z: 0 };
  const step = (dt: number): void => {
    const ev = places.update(pos);
    for (const a of ev.arrived) log.push('arrive ' + a.id);
    const pe = passages.update(dt, pos, 'swim', ev);
    if (pe.started) log.push('start ' + pe.started.def.id);
    if (pe.finished) { log.push(`finish ${pe.finished.run.def.id} ${pe.finished.seconds}`); const k = passages.key(pe.finished.run.def, 'swim'); if (!rec[k] || pe.finished.seconds < rec[k].bestS) rec[k] = { bestS: pe.finished.seconds, ghost: pe.finished.run.path }; }
  };
  step(0.1);
  for (let i = 0; i < 400; i++) { pos = { x: Math.min(100, pos.x + 0.5), y: Math.max(-10, pos.y - 0.05), z: 0 }; step(0.1); }
  ok('arriving is an event, once', log.filter((l) => l === 'arrive pier').length === 1 && log.filter((l) => l === 'arrive wreck').length === 1, log);
  ok('the passage starts on leaving and stops on arriving', log.includes('start pier-wreck') && log.some((l) => l.startsWith('finish pier-wreck')), log);
  const t1 = rec['swim:pier-wreck'].bestS;
  ok('the timed stretch is the travel between the two radii', t1 > 12 && t1 < 18, t1);
  // back to the pier, then the same passage again: a ghost exists and runs ahead of a slower swimmer
  pos = { x: 0, y: 0, z: 0 }; places.resync(pos); passages.cancel(); step(0.1);
  const ev0 = places.update({ x: 0, y: 0, z: 0 }); void ev0;
  // re-arm: leave and re-enter the pier
  pos = { x: 40, y: 0, z: 0 }; step(0.1); pos = { x: 0, y: 0, z: 0 }; step(0.1);
  let ghostAhead = false;
  for (let i = 0; i < 300; i++) { pos = { x: Math.min(100, pos.x + 0.25), y: Math.max(-10, pos.y - 0.025), z: 0 }; step(0.1); const g = passages.ghostAt(); if (g && g.x > pos.x + 3) ghostAhead = true; }
  ok('the ghost of the best run plays back, ahead of a slower swimmer', ghostAhead);
  ok('a slower run does not replace the best', rec['swim:pier-wreck'].bestS === t1);
  ok('records are kept per kind of travel', passages.key({ id: 'pier-wreck', from: 'pier', to: 'wreck', name: '' }, 'fly') === 'fly:pier-wreck');
}

done();
