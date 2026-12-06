// The record of figures (src/arcade/craft/seaplane/figures.ts) is the physics: every number an
// airframe carries is in the record with the same value, every historical figure names where it
// was published, every estimate says why, and the model reproduces the speeds it is fitted to.
//   npx tsx test/arcade/seaplane/figures.ts
import { ok, done } from '../_t';

{
  const F = await import('../../../src/arcade/craft/seaplane/FlightPhysics');
  const R = await import('../../../src/arcade/craft/seaplane/figures');
  const get = (o: unknown, path: string): unknown => path.split('.').reduce((v, k) => (v as Record<string, unknown>)?.[k], o);
  for (const a of [F.M33, F.S6B, F.MC72]) {
    const rec = R.FIGURES[a.id];
    const byKey = Object.fromEntries(rec.map((f) => [f.key, f]));
    // every number the airframe carries is in the record
    const numeric = Object.entries(a).filter(([k, v]) => typeof v === 'number' && k !== 'year' && k !== 'thrustStatic' && k !== 'rollRef').map(([k]) => k);
    const missing = numeric.filter((k) => !byKey[k]);
    ok(`${a.name}: every number the physics uses is in the record (${numeric.length} of them, with the static-thrust factor and the speed she is checked against)`, missing.length === 0 && !!byKey.staticFactor && !!byKey['record.topKmh'], { missing });
    const wrong = rec.filter((f) => f.key !== 'staticFactor' && Math.abs((get(a, f.key) as number) - f.value) > 1e-9 * Math.max(1, Math.abs(f.value))).map((f) => `${f.key}: record ${f.value}, physics ${get(a, f.key)}`);
    ok(`${a.name}: and with the same value`, wrong.length === 0, wrong);
    const ideal = Math.cbrt(2 * 1.225 * Math.PI * a.propRadius ** 2 * a.powerW ** 2);
    ok(`${a.name}: static thrust is the recorded share of the actuator-disc ideal`, Math.abs(a.thrustStatic / (ideal * byKey.staticFactor.value) - 1) < 1e-9, { kN: +(a.thrustStatic / 1000).toFixed(1), overWeight: +(a.thrustStatic / (a.massKg * 9.81)).toFixed(2) });
    const bad = rec.filter((f) => (f.kind === 'H' && (!f.how || !f.src || !f.src.length)) || (f.kind !== 'H' && f.note.length < 20) || (f.src ?? []).some((k) => !R.SOURCES[k])).map((f) => f.key);
    ok(`${a.name}: every historical figure names its publication and its kind; every estimate and derivation gives its reasoning`, bad.length === 0, bad);
    const P = F.performance(a);
    ok(`${a.name}: the model reaches the speed it is fitted to (${a.record.topKmh} km/h, within 1.5 %)`, Math.abs(P.topKmh / a.record.topKmh - 1) < 0.015, { topKmh: +P.topKmh.toFixed(1), stallKmh: +P.stallKmh.toFixed(1) });
    const h = rec.filter((f) => f.kind === 'H').length, d = rec.filter((f) => f.kind === 'D').length, e = rec.filter((f) => f.kind === 'E').length;
    console.log(`     ${a.id}: ${h} historical, ${d} derived, ${e} estimates`);
  }
  ok('the M.33 stalls where the books say (110 km/h, within 2)', Math.abs(F.performance(F.M33).stallKmh - 110) < 2, +F.performance(F.M33).stallKmh.toFixed(1));
  ok('the S.6B stalls at the speed the S.5\'s measured lift gives at her race weight (108 mph, 174 km/h, within 2)', Math.abs(F.performance(F.S6B).stallKmh - 174) < 2, +F.performance(F.S6B).stallKmh.toFixed(1));
  const sh = Object.fromEntries(R.SHARED.map((f) => [f.key, f.value]));
  ok('the shared estimates in the record are the constants in the physics', sh.WINDMILL === F.WINDMILL && sh.IDLE === F.IDLE && Math.abs(sh.STICK_WATER - F.STICK_WATER * 180 / Math.PI) < 1e-9 && sh.ALIGHT_MAX === F.ALIGHT_MAX, sh);
  ok('each engine has its character on record for the sound', ['m33', 's6b', 'mc72'].every((id) => R.ENGINES[id].propRpm === F.AIRFRAMES[id].propRpm && R.ENGINES[id].character.length > 40));
  const md = R.figuresMarkdown();
  if (process.argv.includes('--write')) {
    const { readFileSync, writeFileSync, existsSync } = await import('node:fs');
    for (const file of ['public/models/arcade/CREDITS.md', '../../docs/arcade/04-seaplanes.md']) {
      if (!existsSync(file)) continue;
      const t = readFileSync(file, 'utf8'), a = t.indexOf('<!-- figures:begin -->'), b = t.indexOf('<!-- figures:end -->');
      if (a < 0 || b < 0) continue;
      writeFileSync(file, t.slice(0, a) + '<!-- figures:begin -->\n' + md + '\n' + t.slice(b));
      console.log('     wrote the figures into', file);
    }
  }
  ok('the record prints as tables: three aircraft, the shared estimates, the comparison with history, the sources', md.includes('### Macchi M.33') && md.includes('### Supermarine S.6B') && md.includes('### Macchi-Castoldi M.C.72') && md.includes('### Sources') && md.split('\n').length > 80, { lines: md.split('\n').length });
  // the printed copies (the credits that ship with the models, and the record) are the current record
  {
    const { readFileSync, existsSync } = await import('node:fs');
    const block = (file: string): string | null => { if (!existsSync(file)) return null; const t = readFileSync(file, 'utf8'), a = t.indexOf('<!-- figures:begin -->'), b = t.indexOf('<!-- figures:end -->'); return a < 0 || b < 0 ? null : t.slice(a + '<!-- figures:begin -->'.length, b).trim(); };
    for (const file of ['public/models/arcade/CREDITS.md', '../../docs/arcade/04-seaplanes.md']) {
      const got = block(file);
      ok(`${file} prints the record as it stands (regenerate with: npx tsx test/arcade/seaplane/figures.ts --write)`, got === null ? file.includes('docs/') : got === md.trim(), got === null ? 'not written yet' : got === md.trim() ? null : 'stale');
    }
    const notice = existsSync('public/models/arcade/NOTICE.md') ? readFileSync('public/models/arcade/NOTICE.md', 'utf8') : '';
    const credits = readFileSync('public/models/arcade/CREDITS.md', 'utf8');
    ok('the authors\' notice ships beside the models and names the authors on record', notice.includes('Emmanuel Baranger') && notice.includes('Pierre Geoffroy') && notice.includes('m33.glb') && notice.includes('s6b.glb') && notice.includes('mc72.glb'));
    ok('the credits record the owner\'s statement that he holds licences for every aircraft', /states that he holds licences for every\s+aircraft/.test(credits) && credits.includes('2026-12-06'));
  }
}

done();
