// The bay's moods and the week's lights, as numbers (Tidewater 08). Pure: no page, no engine.
import { ok, done } from '../_t';
import { moodFor, moodByName, moodOfSky, seaFor, tune, weekLights, lampShare, flashAt, DEFAULTS, CALM_SWELL, LONG_SWELL, MOOD_HOURS, type Day } from '../../../src/arcade/world/bay/moods';
import { Clock, hashString, mulberry32 } from '../../../src/arcade/kernel/clock';
import { Progress, WEEK_MARKS_MIN } from '../../../src/arcade/core/Progress';

// ---- the five skies of 02's calendar each have a mood, and the four the brief names are distinct looks
const skies = ['clear', 'gold', 'haze', 'overcast', 'moonlit'];
ok('each of 02\'s skies has a mood of its own', new Set(skies.map(moodOfSky)).size === 5, skies.map((s) => `${s}:${moodOfSky(s)}`));
{
  const noon = moodByName('noon')!, eve = moodByName('evening')!, grey = moodByName('overcast')!, moon = moodByName('moonlit')!;
  ok('clear noon, golden evening, overcast swell and moonlit night are four different settings of the world', noon.hour > 11 && noon.hour < 14 && eve.hour > 16 && eve.hour <= 17.5 && grey.clouds > 0.85 && grey.swellScale > 0.7 && moon.hour > 20 && moon.glow === 1 && noon.clouds < 0.45 && eve.haze > noon.haze, { noon: noon.hour, evening: eve.hour, overcastClouds: grey.clouds, overcastSwell: grey.swellScale, moonHour: moon.hour });
  ok('only the moonlit night has living light, a brighter moon and a raised exposure; the day moods leave the moon alone', moon.glow > 0 && moon.moon > 1 && moon.exposure > 1 && [noon, eve, grey, moodByName('haze')!].every((m) => m.glow === 0 && m.moon === 1 && m.exposure < 0.8));
  ok('under an overcast sky the light under water is diffuse: shafts and caustics well under half the noon\'s', grey.shafts < noon.shafts * 0.5 && grey.caustics < noon.caustics * 0.5, { shafts: [noon.shafts, grey.shafts], caustics: [noon.caustics, grey.caustics] });
  ok('an unknown name is no mood', moodByName('storm') === null && moodByName('') === null);
}
// ---- the sea follows 02's scale
ok(`at or under ${CALM_SWELL} the sea is Tidewater\'s Calm; above it Breezy; from ${LONG_SWELL} the long swell is raised and the local wind left`, seaFor(0.15).sea === 'Calm' && seaFor(0.3).sea === 'Calm' && seaFor(0.31).sea === 'Breezy' && seaFor(0.5).swellScale === DEFAULTS.swellBreezy && seaFor(0.75).sea === 'Breezy' && seaFor(0.75).swellScale >= 0.7 && seaFor(1).swellScale > seaFor(0.75).swellScale && seaFor(1).swellScale <= 0.86, { calm: seaFor(0.2), breezy: seaFor(0.5), long: seaFor(0.9) });
// ---- a day from the calendar: the day's own hour is kept, the sky chooses the look, the moon overrides
{
  const d: Day = { hour: 16.4, sky: 'gold', swell: 0.42 };
  const m = moodFor(d);
  ok('a calendar day keeps its own hour and swell and takes its sky\'s look', m.hour === 16.4 && m.name === 'evening' && m.swell === 0.42 && m.sea === 'Breezy');
  ok('a moonlit day is the moonlit mood whatever its sky says', moodFor({ hour: 21.6, sky: 'clear', swell: 0.2, moonlit: true }).name === 'moonlit');
  ok('the same day gives the same mood, figure for figure', JSON.stringify(moodFor(d)) === JSON.stringify(moodFor({ ...d })));
  ok('the words say what the sea is doing', /long swell/.test(moodFor({ hour: 12, sky: 'overcast', swell: 0.9 }).words) && /calm/.test(moodFor({ hour: 12, sky: 'clear', swell: 0.2 }).words));
}
// ---- the day is drawn from the kernel clock's own stream: the same date, the same stream, whoever asks (02's calendar draws from it)
{
  const a = new Clock(() => new Date(2027, 0, 14, 9, 0, 0)), b = new Clock(() => new Date(2027, 0, 14, 22, 30, 0)), c = new Clock(() => new Date(2027, 0, 15, 9, 0, 0));
  const first = (k: Clock): number[] => { const r = k.stream('weather'); return [r(), r(), r()]; };
  ok('the weather stream is the same all day and different the next day (it is the kernel\'s; nothing of 08\'s draws another)', JSON.stringify(first(a)) === JSON.stringify(first(b)) && JSON.stringify(first(a)) !== JSON.stringify(first(c)) && first(a)[0] === mulberry32(hashString('tidewater:2027-01-14:weather'))());
}
// ---- figures replaced for one visit
{
  const m = moodByName('moonlit')!;
  const t = tune(m, 'exposure:1.9,moon:5,clouds:x,nonsense:3,name:7');
  ok('?bayTune replaces the figures it names and nothing else', t.exposure === 1.9 && t.moon === 5 && t.clouds === m.clouds && t.name === 'moonlit' && !('nonsense' in t) && tune(m, null) === m);
}
// ---- the week's lights
ok('the lamp is lit from 75 active minutes in the week and the lanterns from 150 (the progress record\'s own marks)', WEEK_MARKS_MIN[0] === 75 && WEEK_MARKS_MIN[1] === 150 && !weekLights(74.9 * 60).lamp && weekLights(75 * 60).lamp && !weekLights(149 * 60).lanterns && weekLights(150 * 60).lanterns && weekLights(150 * 60).lamp);
{
  // the real progress record over a real week boundary, with the kernel's clock moved by hand
  let now = new Date(2027, 0, 13, 10, 0, 0); // a Wednesday
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
  const P = new Progress(store, () => now);
  P.addActive(76 * 60);
  P.save();
  const l1 = weekLights(P.thisWeek().activeSec, WEEK_MARKS_MIN);
  now = new Date(2027, 0, 16, 18, 0, 0); // Saturday of the same week
  // (a new visit: the record is read back from what was saved)
  const P2 = new Progress(store, () => now);
  const l2 = weekLights(P2.thisWeek().activeSec, WEEK_MARKS_MIN);
  P2.addActive(75 * 60);
  const l2b = weekLights(P2.thisWeek().activeSec, WEEK_MARKS_MIN);
  P2.save();
  now = new Date(2027, 0, 18, 9, 0, 0); // Monday: a new week
  const P3 = new Progress(store, () => now);
  const l3 = weekLights(P3.thisWeek().activeSec, WEEK_MARKS_MIN);
  ok('by the progress record itself: 76 minutes on Wednesday light the lamp; saved and read back on Saturday it is still lit; 75 more light the harbour; on Monday the new week starts dark', l1.lamp && !l1.lanterns && l2.lamp && !l2.lanterns && l2b.lanterns && !l3.lamp && !l3.lanterns, { wed: l1, sat: l2, satLater: l2b, mon: l3 });
}
ok('a lit lamp shows by day at a third of its night strength and rises through dusk', Math.abs(lampShare(0) - 0.3) < 1e-9 && lampShare(1) === 1 && lampShare(0.5) > lampShare(0.2));
{
  // one turn of the lantern throws two flashes at any bearing, and between them a low steady glow
  const at = (b: number): number[] => Array.from({ length: 400 }, (_, i) => flashAt(0.777 + i * 0.05, b));
  const peaks = (v: number[]): number => v.filter((x, i) => i > 0 && i < v.length - 1 && x > 0.9 && x >= v[i - 1]! && x > v[i + 1]!).length;
  ok('the lamp flashes twice in each ten-second turn (four in twenty seconds), seen from any side, and never goes out between', [0, 1, 2.5, -2].every((b) => peaks(at(b)) === 4 && Math.min(...at(b)) >= 0.21), { peaks: [0, 1, 2.5, -2].map((b) => peaks(at(b))) });
}
ok('when it is asked for by name each mood has its own hour', Object.values(MOOD_HOURS).length === 5 && new Set(Object.values(MOOD_HOURS)).size === 5);
done();
