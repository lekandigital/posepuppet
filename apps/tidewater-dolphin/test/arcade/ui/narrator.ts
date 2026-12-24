// David has one switch. Old narrator IDs and levels are retained without a selector.
import { ok, done } from '../_t';
import { gearSections, SOUND_DEFAULTS, type GearSources, type Control } from '../../../src/arcade/ui/logic/gear';

type Rec = Record<string, unknown>;
function sources(o: { sound?: Rec | null; driver?: boolean } = {}): { s: GearSources; sound: Rec | null; changed: [string, string, unknown][]; saves: () => number } {
  const sections: Record<string, Rec> = {};
  if (o.sound) sections.sound = o.sound;
  const changed: [string, string, unknown][] = [];
  const s: GearSources = {
    prefs: { theme: 'auto', size: 'standard', liquid: true, seenNotice: false, toldFraming: false },
    prefsChanged: () => {}, canRefract: true, glassStyle: () => 'original', glassAvailable: () => true,
    assist: () => null, setAssist: () => {}, verb: () => null, bodyOn: () => false, restand: () => {},
    hasCurrent: () => false, settings: () => ({}),
    section: (name) => sections[name] ?? null,
    sectionOrMake: (name, d) => { if (!sections[name]) sections[name] = { ...d }; else for (const [k, v] of Object.entries(d)) if (!(k in sections[name])) sections[name][k] = v; return sections[name]; },
    changed: (area, key, value) => { changed.push([area, key, value]); },
    flight: () => null, setFlight: () => {},
    hasSound: () => o.sound !== null, soundDriver: () => o.driver ?? true, muted: () => false, setMuted: () => {},
    progressFile: () => null, exportProgress: () => {}, importProgress: () => {}, openCredits: () => {},
  };
  return { s, sound: o.sound ?? null, changed, saves: () => changed.length };
}
const soundOf = (s: GearSources): Control[] => gearSections(s).find((x) => x.id === 'sound')?.controls ?? [];
const ids = (c: Control[]): string[] => c.map((x) => x.id);
for (const saved of [{}, { voiceOn: true, narrator: 'george' }, { voiceOn: false, narrator: 'naturalist' },
  { narrator: 'david', voice: 0 }, { voiceOn: 'false', narrator: ['unknown'] }]) {
  const sound: Rec = { ...SOUND_DEFAULTS, ...saved };
  const before = JSON.stringify(sound), t = sources({ sound });
  const enabled = sound.voiceOn !== false;
  const control = () => soundOf(t.s).find((x) => x.id === 'voiceOn');
  const alone = () => ids(soundOf(t.s)).filter((id) => ['voiceOn', 'voice', 'narrator'].includes(id)).join() === 'voiceOn';
  const row = control();
  ok('one Narration switch with the correct saved state', alone() && row?.kind === 'switch' && row.get() === enabled);
  for (let i = 0; i < 5; i++) control();
  ok('reopening preserves the entire section', JSON.stringify(sound) === before && t.saves() === 0);
  if (row?.kind === 'switch') {
    row.set(!enabled);
    ok('single save and change hook, still no level or choice', sound.voiceOn === !enabled && alone() && t.saves() === 1 && t.changed[0].join() === 'sound,voiceOn,' + !enabled);
    row.set(enabled);
    ok('switching back touches only voiceOn', t.saves() === 2 && JSON.stringify(sound) === JSON.stringify({ ...JSON.parse(before), voiceOn: enabled }));
  }
}
ok('no sound page without sound', gearSections(sources({ sound: null }).s).every((x) => x.id !== 'sound'));
done();
