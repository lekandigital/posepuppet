// The registries (src/arcade/kernel/registry.ts), place detection (kernel/places.ts) and flags.
//   npx tsx test/arcade/kernel/registry.ts
import { ok, done } from '../_t';
import { createKernel, type Craft, type EventCard } from '../../../src/arcade/kernel';
import { Places } from '../../../src/arcade/kernel/places';
import { Flags } from '../../../src/arcade/kernel/flags';
import keelFlags from '../../../src/arcade/kernel/keel.flags';

const throws = (fn: () => void): boolean => { try { fn(); return false; } catch { return true; } };

// ---- craft
{
  const k = createKernel();
  const mk = (id: string): Craft => ({ id } as unknown as Craft);
  k.registry.craft.add({ id: 'scull', kind: 'row', name: 'Single scull', order: 11, berth: { x: 27, z: -3.35, psi: 0 }, create: () => mk('scull') });
  k.registry.craft.add({ id: 'm33', kind: 'fly', name: 'Macchi M.33', order: 20, berth: { x: 44, z: 3.35, psi: 0, boardSide: -3.17 }, create: async () => mk('m33') });
  k.registry.craft.add({ id: 'rowboat', kind: 'row', name: 'Rowboat', order: 10, berth: { x: 41.5, z: -3.8, psi: 0 }, create: () => mk('rowboat') });
  k.registry.craft.add({ id: 'kayak', kind: 'paddle', name: 'Kayak', berth: { x: 17, z: -3.3, psi: 0 }, create: () => mk('kayak') });
  ok('craft are listed in building order: by `order`, then as registered', k.registry.craft.list().map((d) => d.id).join() === 'rowboat,scull,m33,kayak');
  ok('a craft is found by its id, with its berth', k.registry.craft.get('m33')!.berth.boardSide === -3.17 && k.registry.craft.get('nope') === undefined);
  ok('registering the same id twice is an error, not a silent replacement', throws(() => k.registry.craft.add({ id: 'scull', kind: 'row', name: 'x', berth: { x: 0, z: 0, psi: 0 }, create: () => mk('scull') })));
  const made = await Promise.all(k.registry.craft.list().map((d) => d.create({ app: null, scene: { add() {} }, mats: {}, berths: {}, baseUrl: './' })));
  ok('create() may be plain or async', made.map((c) => c.id).join() === 'rowboat,scull,m33,kayak');
}

// ---- events inside an outing
{
  const k = createKernel();
  const card = (id: string, body: string, effort: EventCard['effort'], seconds: [number, number]): EventCard => ({ id, body, name: id, effort, seconds, usesLegs: effort === 'hard', unit: 'm', begin() {}, update() {}, number: () => 0, end: () => 0 });
  k.registry.events.add(card('breach-line', 'dolphin', 'hard', [40, 75]));
  k.registry.events.add(card('pod-run', 'dolphin', 'steady', [45, 60]));
  k.registry.events.add(card('power-ten', 'scull', 'hard', [30, 45]));
  ok('events are listed, found by id, and by the body that performs them', k.registry.events.list().length === 3 && k.registry.events.get('pod-run')!.effort === 'steady' && k.registry.events.for('dolphin').map((c) => c.id).join() === 'breach-line,pod-run' && k.registry.events.for('bird').length === 0);
  ok('a duplicate id, or a time range the wrong way round, is refused', throws(() => k.registry.events.add(card('pod-run', 'dolphin', 'easy', [30, 60]))) && throws(() => k.registry.events.add(card('odd', 'dolphin', 'easy', [60, 30]))));
}

// ---- state for the harness
{
  const k = createKernel();
  k.registry.state.add('verb', () => ({ surge: 1.4, tier: 1 }));
  k.registry.state.add('director', () => ({ segment: 'warm' }));
  k.registry.state.add('broken', () => { throw new Error('boom'); });
  const all = k.registry.state.snapshot() as Record<string, { surge?: number; error?: string }>;
  ok('every block is in the snapshot under its own name', all.verb.surge === 1.4 && Object.keys(all).join() === 'verb,director,broken');
  ok('a block that throws is reported in place and does not take the others down', typeof all.broken.error === 'string' && all.broken.error.includes('boom'));
  ok('a reader can ask for only the blocks it needs', Object.keys(k.registry.state.snapshot(['director'])).join() === 'director');
  ok('two owners cannot claim the same name', throws(() => k.registry.state.add('verb', () => 1)));
}

// ---- per-frame systems
{
  const k = createKernel();
  const ran: string[] = [];
  k.registry.systems.add({ id: 'late', order: 200, update: () => ran.push('late') });
  k.registry.systems.add({ id: 'default', update: () => ran.push('default') });
  k.registry.systems.add({ id: 'early', order: 10, update: () => ran.push('early'), drive: () => ran.push('early:drive') });
  const f = { dt: 1 / 60, t: 1, player: { kind: 'swim', x: 0, y: 0, z: 0, speed: 0 }, mode: 'dolphin', paused: false, places: { arrived: [], left: [], entered: [], exited: [] } };
  for (const s of k.registry.systems.list()) s.drive?.(1 / 60, false);
  for (const s of k.registry.systems.list()) s.update?.(f);
  ok('systems run in order (lower first; 100 by default), drive before update', ran.join() === 'early:drive,early,default,late');
  ok('a system id is registered once', throws(() => k.registry.systems.add({ id: 'early' })));
}

// ---- places: registered by their owner, arrival detected by the kernel
{
  const places = new Places();
  places.add({ id: 'pier', name: 'The pier', text: 'Where the boats tie up.', x: 0, y: 0, z: 0, radius: 10 });
  places.add({ id: 'wreck', name: 'The wreck', text: '', x: 100, y: -12, z: 0, radius: 15 });
  let whale: { x: number; y: number; z: number } | null = { x: 300, y: -5, z: 0 };
  places.add({ id: 'whale', name: 'The humpback', text: '', x: 0, y: 0, z: 0, radius: 16, follow: () => whale });
  const seen: string[] = [];
  const at = (x: number, y = 0): void => { const e = places.update({ x, y, z: 0 }); for (const p of e.arrived) seen.push('+' + p.id); for (const p of e.left) seen.push('-' + p.id); };
  at(0); at(5); at(9.9); at(14); at(16.5); at(18); at(9);
  ok('arriving is an event once; leaving needs a margin, so the edge does not flicker', seen.join() === '+pier,-pier,+pier', seen);
  at(100, 0);
  ok('a deep place is reached from the water above it (height counts half)', seen.includes('+wreck') && places.isInside('wreck') && !places.isInside('pier'));
  whale = { x: 500, y: -5, z: 0 }; at(495, -5);
  ok('a place that moves is where it is now', seen.includes('+whale') && places.isInside('whale'));
  whale = null; at(495, -5); at(495, -5);
  ok('and when it is not about, it cannot be arrived at (and is left)', seen.at(-1) === '-whale' && !places.isInside('whale'));
  places.add({ id: 'pier', name: 'The old pier', text: '', x: 0, y: 0, z: 0, radius: 12 });
  ok('registering a place again replaces it', places.list.length === 3 && places.byId('pier')!.name === 'The old pier');
  places.resync({ x: 0, y: 0, z: 0 });
  const e = places.update({ x: 1, y: 0, z: 0 });
  ok('after a teleport, resync says where the player is without firing an arrival', e.arrived.length === 0 && places.isInside('pier'));
}

// ---- flags
{
  const f = new Flags(new URLSearchParams('open&date=2026-12-25&mood=calm&crafts=scull,rowboat&seed=7'), keelFlags);
  ok('a switch is present or absent; a value has text', f.has('open') && !f.has('noAudio') && f.get('mood') === 'calm' && f.get('length') === null);
  const warn = console.warn; const said: string[] = []; console.warn = (m: string) => { said.push(m); };
  ok('a number flag has a default', f.number('seed', 0) === 7 && f.number('nothing', 3) === 3);
  f.number('seed', 0);
  console.warn = warn;
  ok('a flag that is read but never defined still works, and is reported once', said.filter((m) => m.includes('"seed"')).length === 1 && said.filter((m) => m.includes('"nothing"')).length === 1);
  ok('the flags in force are listed for a run\'s record', JSON.stringify(f.active()) === JSON.stringify({ crafts: 'scull,rowboat', date: '2026-12-25', open: '', mood: 'calm' }) || Object.keys(f.active()).sort().join() === 'crafts,date,mood,open', f.active());
  const names = f.list().map((d) => d.name);
  ok('every flag the contract names is defined, each with an owner and a line of description', ['noArcade', 'noCamera', 'noSave', 'noAudio', 'kick', 'turn', 'bodyVideo', 'crafts', 'hud', 'open', 'date', 'persona', 'assist', 'framing', 'mood', 'length'].every((n) => names.includes(n)) && f.list().every((d) => d.owner && d.describe.length > 20));
  ok('flag names are unique', new Set(names).size === names.length);
}

done();
