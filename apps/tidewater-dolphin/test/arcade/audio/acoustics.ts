// The laws the sound engine applies: distance, the air's low-pass, pan, the pitch of things passing,
// water; and the tempo rule. Numbers a person can check against a physics book.
import { ok, done } from '../_t';
import { airCutoffHz, bladePassHz, dB, distanceGain, dopplerPass, dopplerRate, equalPower, firingHz, panOf, toDb, underwaterCutoffHz, SOUND_AIR } from '../../../src/arcade/audio/acoustics';
import { safetyAt, SAFETY_CEILING, SAFETY_KNEE } from '../../../src/arcade/audio/graph/core';
import { BPM_RANGE, busLevels, DEFAULT_SETTINGS, MIX, readSettings, tempoFor, WINGS_UNDER_GRASS_DB } from '../../../src/arcade/audio/mix';

const near = (a: number, b: number, tol: number): boolean => Math.abs(a - b) <= tol;

// ---- distance and air
ok('a point source is 6 dB quieter for each doubling of distance', near(toDb(distanceGain(40, 20)), -6.02, 0.05) && near(toDb(distanceGain(160, 20)), -18.06, 0.1));
ok('nothing is louder than at its reference distance', distanceGain(2, 14) === 1);
ok('the air takes the top end with distance: about 13.7 kHz at 10 m, 4.3 kHz at 100 m, 1.4 kHz at a kilometre', near(airCutoffHz(10), 13693, 150) && near(airCutoffHz(100), 4330, 60) && near(airCutoffHz(1000), 1369, 30), { at10: Math.round(airCutoffHz(10)), at100: Math.round(airCutoffHz(100)), at1000: Math.round(airCutoffHz(1000)) });

// ---- the pitch of things passing (the Web Audio API no longer does this)
const zero = { x: 0, y: 0, z: 0 };
const kmh = (v: number): number => v / 3.6;
const toward = dopplerRate({ x: -500, y: 0, z: 0 }, { x: kmh(550), y: 0, z: 0 }, zero, zero);
const away = dopplerRate({ x: 500, y: 0, z: 0 }, { x: kmh(550), y: 0, z: 0 }, zero, zero);
ok('an aircraft at 550 km/h coming straight at a still listener is heard 80% sharp (c / (c - v))', near(toward, SOUND_AIR / (SOUND_AIR - kmh(550)), 1e-6), { rate: +toward.toFixed(4) });
ok('and 31% flat going away (c / (c + v))', near(away, SOUND_AIR / (SOUND_AIR + kmh(550)), 1e-6), { rate: +away.toFixed(4) });
ok('abeam, at the moment of passing, there is no shift', near(dopplerRate({ x: 0, y: 0, z: 100 }, { x: kmh(550), y: 0, z: 0 }, zero, zero), 1, 1e-9));
ok('a listener flying with the source hears no shift (the chase camera)', near(dopplerRate({ x: 0, y: 0, z: -14 }, { x: 0, y: 0, z: -150 }, zero, { x: 0, y: 0, z: -150 }), 1, 1e-9));
ok('a listener closing on a still source hears it sharp ((c + v) / c)', near(dopplerRate({ x: 0, y: 0, z: -300 }, zero, zero, { x: 0, y: 0, z: -34.3 }), 1.1, 1e-6));
ok('dopplerPass agrees with dopplerRate', near(dopplerPass(kmh(550), 1), toward, 1e-9) && near(dopplerPass(kmh(550), -1), away, 1e-9));
ok('the shift is bounded to an octave, and never divides by zero at the speed of sound', dopplerRate({ x: -10, y: 0, z: 0 }, { x: 400, y: 0, z: 0 }, zero, zero) <= 2);

// ---- where a source sits
ok('a source to the right of a listener facing north is on the right, one ahead is in the middle', panOf({ x: 30, y: 0, z: 0 }, zero, 0, -1) > 0.95 && Math.abs(panOf({ x: 0, y: 0, z: -30 }, zero, 0, -1)) < 1e-9);
ok('turn the listener round and it is on the left', panOf({ x: 30, y: 0, z: 0 }, zero, 0, 1) < -0.95);
ok('something a hand\'s width away is in both ears', Math.abs(panOf({ x: 0.1, y: 0, z: 0 }, zero, 0, -1)) < 0.1);

// ---- under water
ok('under water the top closes from 1,100 Hz at the surface to 500 Hz a few metres down', near(underwaterCutoffHz(0), 1100, 1) && near(underwaterCutoffHz(6), 500, 1) && underwaterCutoffHz(2) < underwaterCutoffHz(1));

// ---- engines: where the mechanics put the lines
ok('a V-12 at 2,200 rpm fires 220 times a second; at 3,200, 320; at 3,300, 330', firingHz(2200, 12) === 220 && firingHz(3200, 12) === 320 && firingHz(3300, 12) === 330);
ok('two blades at 2,200 rpm pass 73.3 times a second; at 1,770, 59; at 1,950, 65', near(bladePassHz(2200, 2), 73.33, 0.01) && bladePassHz(1770, 2) === 59 && bladePassHz(1950, 2) === 65);
ok('an equal-power crossfade keeps the power', [0, 0.25, 0.5, 0.75, 1].every((x) => near(equalPower(x)[0] ** 2 + equalPower(x)[1] ** 2, 1, 1e-12)));
ok('dB and toDb are each other\'s inverse', near(toDb(dB(-17.5)), -17.5, 1e-9));

// ---- the tempo follows the player's own cadence, inside 120 to 140
for (const c of [0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.5, 1.7, 2.0]) {
  const t = tempoFor(c);
  ok(`a cadence of ${c} a second gets ${t.bpm.toFixed(1)} beats a minute, ${t.words} (invites ${t.invites.toFixed(2)} a second)`, t.bpm >= BPM_RANGE[0] - 1e-9 && t.bpm <= BPM_RANGE[1] + 1e-9 && near(t.invites * t.ratio * 60, t.bpm, 1e-9));
}
ok('72 kicks a minute gets two beats to a kick at 140 (inviting 70), not a cross-rhythm', tempoFor(1.2).ratio === 2 && near(tempoFor(1.2).bpm, 140, 1e-9));
ok('65 kicks a minute gets exactly 130, two beats to a kick', tempoFor(65 / 60).exact && near(tempoFor(65 / 60).bpm, 130, 1e-9));
ok('the tempo never asks the player to change pace by more than a fifth', [0.7, 0.85, 1, 1.2, 1.45, 1.8, 2].every((c) => Math.abs(tempoFor(c).invites / c - 1) < 0.2), [0.7, 0.85, 1, 1.2, 1.45, 1.8, 2].map((c) => +(tempoFor(c).invites / c).toFixed(3)));

// ---- settings
const d = DEFAULT_SETTINGS;
ok('narration is on by default, independent of the disabled pteranodon\'s speculative voice', d.voiceOn === true && d.pteranodonVoice === false && busLevels(d).voice === 1);
ok('07\'s single "effects" row moves the world too until a world row exists', readSettings({ effects: 0.4 }).world === 0.4 && readSettings({ effects: 0.4, world: 0.9 }).world === 0.9);
ok('settings read from an old or damaged save fall back to the defaults', JSON.stringify(readSettings({ music: 'loud', quieter: 1 })) === JSON.stringify(d));
ok('a butterfly\'s wings are set at least 8 dB under the grass it flies through', MIX.flutter_ <= MIX.meadow - WINGS_UNDER_GRASS_DB, { flutter: MIX.flutter_, grass: MIX.meadow });
ok('a move\'s confirmation is never set under the music it sits on', MIX.kick > MIX.bed && MIX.tierUp > MIX.surge);
// ---- the safety at the end of the graph
ok('the safety is a straight line up to half of full scale: in ordinary play it changes nothing', [-0.5, -0.2, 0, 0.1, 0.5].every((x) => safetyAt(x) === x));
ok('above that it bends, never passes its ceiling, and never folds back (a peak of four times full scale comes out at 0.97)', safetyAt(0.8) < 0.8 && safetyAt(0.8) > 0.7 && Math.abs(safetyAt(4) - SAFETY_CEILING) < 1e-3 && [0.5, 0.6, 0.8, 1, 1.5, 2, 3, 4].every((x, i, a) => i === 0 || safetyAt(x) > safetyAt(a[i - 1])) && safetyAt(-2) === -safetyAt(2), { at0p8: +safetyAt(0.8).toFixed(3), at1: +safetyAt(1).toFixed(3), at2: +safetyAt(2).toFixed(3), knee: SAFETY_KNEE });
done();
