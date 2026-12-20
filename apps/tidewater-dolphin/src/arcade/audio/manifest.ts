// The manifest: one record for every sound file the arcade layer ships
// (public/audio/arcade/manifest.json, written by the scripts in ./make and never by hand).
//
// It is the single source for three things: what the engine loads and how loud each file measures,
// what the listening page lists, and what CREDITS.md says. The test in
// test/arcade/audio/manifest.ts reads the same file and fails on a missing kind, a false
// "authentic", or a sourced sound with no licence.

/** What a sound of an engine, a propeller or an animal IS (the contract, section 12.4):
 *  authentic      a recording of that engine type or that species
 *  related        a recording of a named relative
 *  approximation  generated or synthesised, informed by the research */
export type SoundKind = 'authentic' | 'related' | 'approximation';

/** What a sound is of. Engine, propeller and animal sounds must carry a kind; the others may. */
export type SoundClass =
  | 'engine' | 'propeller' | 'animal'
  | 'move' | 'music' | 'water' | 'wind' | 'oars' | 'world' | 'progress' | 'voice' | 'airframe';

export type BusName = 'music' | 'effects' | 'world' | 'voice';

export interface SoundEntry {
  /** path under public/audio/arcade/ */
  file: string;
  /** files of one group are fetched and decoded together, the first time the group is wanted */
  group: string;
  class: SoundClass;
  /** required for engine, propeller and animal */
  kind?: SoundKind;
  /** for a related sound: the relative that was recorded, by name */
  relative?: string;
  /** for a recording that stands in for something else (a rod swung through the air for a wing):
   *  what was really recorded. Such a sound is an approximation, and must say this. */
  recorded?: string;
  /** anything the game presents with less certainty than its kind says (the pteranodon's voice) */
  speculative?: boolean;
  bus: BusName;
  /** seconds: the region that repeats (inside the file, clear of the codec's edges) */
  loop?: { start: number; end: number };
  /** a sprite: [start, duration] in seconds for each slice */
  slices?: [number, number][];
  /** measured, of the file as shipped, for a sound played once: for each slice (or the whole file), seconds from its
   *  start to the end of any silent head, to the first sample within 20 dB of its own peak, and to the first within
   *  12 dB. A sound started on time whose body arrives 240 ms into its file is 240 ms late (make/manifest.py). */
  rise?: [number, number, number][];
  /** measured, of the file as shipped: integrated loudness (LUFS), true peak (dBTP), seconds, bytes */
  lufs: number;
  peak: number;
  duration: number;
  bytes: number;
  /** when it plays: the bus event or the telemetry it follows, in words */
  when: string;
  /** one sentence: what it is meant to do */
  says: string;
  /** where it came from: 'synthesised' | 'generated' | 'recording' */
  origin: 'synthesised' | 'generated' | 'recording';
  /** for a recording or a generated sound: its source, author, licence and address */
  source?: string;
  author?: string;
  licence?: string;
  url?: string;
  /** how the file was made (the command in ./make), so it can be made again */
  made: string;
  /** numbers the engine needs: the speed a loop was made at, a music layer's bars and tempo, … */
  meta?: Record<string, number | string | number[] | null>;
}

export interface SoundManifest {
  version: 1;
  sampleRate: 48000;
  /** the figures the engine layers were made from, as read from 04's ENGINES at `figuresFrom` */
  figures?: Record<string, { cylinders: number; engineRpm: number; propRpm: number; blades: number; propRadius?: number }> | null;
  figuresFrom?: string;
  /** sounds that were made and held back, with the reason (they have no file here; the code that would play them is silent) */
  held?: Record<string, string>;
  sounds: Record<string, SoundEntry>;
}

export const KIND_REQUIRED: readonly SoundClass[] = ['engine', 'propeller', 'animal'];

/** every way a manifest can break the labelling rules (empty when it does not) */
export function labelFaults(m: SoundManifest): string[] {
  const out: string[] = [];
  for (const [id, s] of Object.entries(m.sounds)) {
    const need = KIND_REQUIRED.includes(s.class);
    if (need && !s.kind) out.push(`${id}: an ${s.class} sound with no kind`);
    if (s.kind && !['authentic', 'related', 'approximation'].includes(s.kind)) out.push(`${id}: kind "${s.kind}" is not one of the three`);
    if (s.origin !== 'recording' && s.kind && s.kind !== 'approximation') out.push(`${id}: ${s.origin} but marked ${s.kind} (anything generated or synthesised is an approximation)`);
    if (s.origin === 'recording' && s.kind === 'approximation' && !s.recorded) out.push(`${id}: a recording used as an approximation must say what was really recorded`);
    if (s.kind === 'authentic' && s.recorded) out.push(`${id}: marked authentic, but it says it is a recording of something else`);
    if (s.kind === 'related' && !s.relative) out.push(`${id}: related, but the relative is not named`);
    if (s.origin !== 'synthesised' && (!s.source || !s.licence)) out.push(`${id}: ${s.origin} with no source or no licence`);
    if (s.origin === 'recording' && !s.url) out.push(`${id}: a recording with no address`);
    if (!s.when || !s.says || !s.made) out.push(`${id}: missing when / says / made`);
    if (!(s.duration > 0) || !(s.bytes > 0) || !Number.isFinite(s.lufs) || !Number.isFinite(s.peak)) out.push(`${id}: not measured (duration, bytes, loudness, peak)`);
    if (s.class === 'voice' && s.origin !== 'generated' && s.origin !== 'recording') out.push(`${id}: a voice that is neither generated nor recorded`);
    if (s.loop && !(s.loop.start >= 0 && s.loop.end > s.loop.start && s.loop.end <= s.duration + 1e-3)) out.push(`${id}: its loop is not inside the file`);
  }
  return out;
}

/** the short line the game's credits show for a sound's kind */
export function kindLine(s: SoundEntry): string {
  if (!s.kind) return '';
  const spec = s.speculative ? ' Speculative: nobody knows what this sounded like.' : '';
  if (s.kind === 'authentic') return `Authentic: a recording of ${s.source ?? 'the real thing'}.${spec}`;
  if (s.kind === 'related') return `Related: a recording of ${s.relative ?? 'a relative'}, not of the thing itself.${spec}`;
  if (s.origin === 'recording') return `Approximation: a recording of something else (${s.recorded ?? 'not said'}), standing in.${spec}`;
  return `Approximation: ${s.origin === 'generated' ? 'generated' : 'synthesised'} from what is known of it, not a recording.${spec}`;
}
