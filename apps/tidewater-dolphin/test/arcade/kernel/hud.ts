// The interface slots (src/arcade/kernel/hud.ts) and the marker kit (kernel/markers.ts): what is
// set is data, a renderer can be attached or replaced at any time, and the harness can read it.
//   npx tsx test/arcade/kernel/hud.ts
import { ok, done } from '../_t';
import { Hud } from '../../../src/arcade/kernel/hud';
import { Markers, gatePosts, poolDemand, ribbonPoints, MARKER_POOL } from '../../../src/arcade/kernel/markers';

{
  const hud = new Hud();
  hud.cue.set({ text: 'Push the water behind you' });
  const drawn: (string | null)[] = [];
  hud.cue.attach({ update: (c) => drawn.push(c ? c.text : null) });
  ok('a renderer attached later is given what the slot already holds', drawn.join() === 'Push the water behind you');
  hud.cue.set(null);
  let disposed = 0;
  hud.cue.attach({ update: (c) => drawn.push('first:' + (c ? c.text : 'none')), dispose: () => disposed++ });
  const second: string[] = [];
  hud.cue.attach({ update: (c) => second.push(c ? c.text : 'none') });
  hud.cue.set({ text: 'Down we go' });
  ok('replacing a renderer disposes the old one, and only the new one draws', disposed === 1 && second.join() === 'none,Down we go' && drawn.at(-1) === 'first:none');
}
{
  const hud = new Hud();
  const drawn: string[] = [];
  hud.number.attach({ update: (key, n) => drawn.push(`${key}=${n ? n.value : 'off'}`) });
  hud.number.set('breach', { style: 'big', label: 'Breach · sprint', value: '7.4', unit: 'm/s', meter: 0.8 });
  hud.number.set('passage', { style: 'timer', label: 'The colonnade run', value: '0:31.2' });
  hud.number.set('breach', null);
  ok('several numbers can be up at once, each under its owner\'s key', drawn.join() === 'breach=7.4,passage=0:31.2,breach=off' && hud.number.get('passage')!.value === '0:31.2' && hud.number.get('breach') === null && hud.number.entries().length === 1);
}
{
  const hud = new Hud();
  let pressed = 0;
  hud.actions.set('finish', { label: 'Finish', order: 90, onPress: () => pressed++ });
  hud.actions.set('breach', { label: 'Breach', order: 20, visible: false, pressed: false, onPress: () => {} });
  hud.actions.get('finish')!.onPress();
  const snap = hud.snapshot() as { actions: Record<string, { label: string; visible: boolean; pressed: boolean | null }> };
  ok('a bar action is a label and something to do; the snapshot carries the data, not the function', pressed === 1 && snap.actions.finish.label === 'Finish' && snap.actions.finish.pressed === null && snap.actions.breach.visible === false && JSON.stringify(snap).includes('Finish') && !JSON.stringify(snap).includes('onPress'));
}
{
  const hud = new Hud();
  const log: string[] = [];
  hud.card.attach({ show: (c) => log.push('show:' + c.kind), close: () => log.push('close') });
  ok('no card is open to begin with', hud.card.open === 'none' && !hud.card.pauses);
  let action = '', taps: Record<string, number | undefined> = {}, dismissed = 0;
  hud.card.show({ kind: 'ending', pauses: true, plain: { title: '6 active minutes' }, actions: [{ id: 'keep', label: 'Keep going' }, { id: 'done', label: 'Done for now', primary: true }], onAction: (id, got) => { action = id; taps = got; }, onDismiss: () => dismissed++ });
  ok('an open card says which it is and whether the game holds still behind it', hud.card.open === 'ending' && hud.card.pauses);
  hud.card.act('done', { felt: 4, effort: 3 });
  ok('a button closes the card and tells its owner which, with what the card collected', action === 'done' && taps.felt === 4 && taps.effort === 3 && hud.card.open === 'none' && dismissed === 0);
  hud.card.show({ kind: 'guide', onDismiss: () => dismissed++ });
  hud.card.close(true);
  hud.card.close(true);
  ok('a card dismissed without a button tells its owner once', dismissed === 1 && log.join() === 'show:ending,close,show:guide,close');
  ok('the guide does not hold the game still', (() => { hud.card.show({ kind: 'guide' }); const p = hud.card.pauses; hud.card.close(); return !p; })());
}
{
  const hud = new Hud();
  const shown: string[] = [];
  hud.place.show({ name: 'The wreck', text: 'A fishing boat on her side.', first: true, found: 3, total: 8 });
  hud.place.attach({ show: (p) => shown.push(p.name) });
  hud.place.show({ name: 'The pier', text: '', first: false, found: 3, total: 8 });
  hud.toast.show({ text: 'Down. A clean alighting' });
  hud.help.set('Your body, rowing', [{ move: 'Row', does: 'Reach and pull.' }]);
  hud.prompt.set({ key: '↵', text: 'Board the single scull · Enter, or raise both arms' });
  hud.gauges.set([['speed', '3.1 m/s'], ['rate', '26 /min']]);
  hud.bar.set({ label: 'Single scull', activeSec: 75, activeNow: true });
  hud.ring.set({ beat: 12, quality: 0.8, tier: 2, coil: 0 });
  const s = hud.snapshot() as Record<string, never>;
  ok('an arrival is shown once to whoever is drawing at the time, and the last one is remembered', shown.join() === 'The pier' && hud.place.last!.value.name === 'The pier');
  ok('the snapshot shows the harness what the player was told, as plain data', JSON.parse(JSON.stringify(s)).prompt.text.startsWith('Board the single scull') && (s as { gauges: string[][] }).gauges[1][1] === '26 /min' && (s as { bar: { label: string } }).bar.label === 'Single scull' && (s as { ring: { tier: number } }).ring.tier === 2 && (s as { toast: { text: string } }).toast.text.startsWith('Down') && (s as { help: { title: string; lines: number } }).help.lines === 1);
  ok('with no projector set, a world point is simply not on screen', hud.project(1, 2, 3) === null);
}

// ---- markers
{
  const m = new Markers();
  const frames: number[] = [];
  const off = m.attach({ sync: (list) => frames.push(list.length) });
  m.set({ id: 'verb:line:1', kind: 'buoy', x: 10, y: 0, z: 40 });
  m.set({ id: 'verb:line:2', kind: 'buoy', x: 20, y: 0, z: 40 });
  m.set({ id: 'current:gate', kind: 'gate', x: 0, y: 0, z: 60, psi: 0, width: 8 });
  m.set({ id: 'passage:ghost', kind: 'ghost', x: 5, y: -1, z: 5, label: 'your best' });
  m.sync();
  m.set({ id: 'verb:line:1', kind: 'buoy', x: 11, y: 0, z: 40 });
  m.clearAll('verb:');
  m.sync();
  ok('markers are set, moved and cleared by id; an owner clears all of its own by prefix', frames.join() === '4,2' && m.get('verb:line:1') === undefined && m.get('current:gate')!.width === 8);
  off(); m.sync();
  ok('a renderer can be detached', frames.length === 2);
  const [a, b] = gatePosts({ id: 'g', kind: 'gate', x: 0, y: 0, z: 60, psi: 0, width: 8 });
  ok('a gate across a northward heading has its posts east and west of its middle', Math.abs(a.x + 4) < 1e-9 && Math.abs(b.x - 4) < 1e-9 && a.z === 60 && b.z === 60);
  const [c, d] = gatePosts({ id: 'g', kind: 'gate', x: 0, y: 0, z: 0, psi: Math.PI / 2, width: 10 });
  ok('and across an eastward heading, north and south', Math.abs(c.x) < 1e-9 && Math.abs(Math.abs(c.z) - 5) < 1e-9 && Math.abs(c.z + d.z) < 1e-9);
  const pts = ribbonPoints({ id: 'r', kind: 'ribbon', x: 0, y: 0, z: 0, points: [{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 20, z: 20 }], spacing: 4 });
  ok('a ribbon\'s floats are spaced evenly along its line, round the corner', pts.length === 11 && pts[5].x === 20 && pts[5].z === 0 && Math.abs(pts[6].z - 4) < 1e-9, pts.length);
  const need = poolDemand([{ id: 'a', kind: 'buoy', x: 0, y: 0, z: 0 }, { id: 'b', kind: 'gate', x: 0, y: 0, z: 0 }, { id: 'c', kind: 'pylon', x: 0, y: 0, z: 0 }, { id: 'd', kind: 'ribbon', x: 0, y: 0, z: 0, points: [{ x: 0, z: 0 }, { x: 40, z: 0 }], spacing: 4 }, { id: 'e', kind: 'label', x: 0, y: 0, z: 0 }]);
  ok('what a set of markers needs from the pool can be counted (a gate is two pylons; labels need none)', need.buoy === 1 && need.pylon === 3 && need.float === 11 && MARKER_POOL.pylon >= 8);
}

done();
