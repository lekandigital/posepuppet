// Which parts of the game a build must hold for Astra's interface, by profile (07 Glass,
// ui/astra-ui/checks/providers.mjs): the combined game requires all of them and fails on one that is gone; one lane's
// own branch names an absent one as a skip; a waiver is only the visit's own address.
import { ok, done } from '../_t';
// @ts-expect-error a plain module of the browser checks, with no types of its own
import { judge, waivedBy, PROVIDERS, PROFILES } from '../../../src/arcade/ui/astra-ui/checks/providers.mjs';

type P = { id: string; name: string; present: boolean; without: string };
const all = (): P[] => Object.keys(PROVIDERS).map((id) => ({ id, name: id, present: true, without: 'x' }));
const without = (...ids: string[]): P[] => all().map((p) => (ids.includes(p.id) ? { ...p, present: false } : p));

ok('nine providers, and the combined game requires every one', Object.keys(PROVIDERS).length === 9 && PROFILES.integration.required.length === 9 && PROFILES.standalone.required.length === 0);
ok('all present passes both profiles', judge(all(), 'integration').ok && judge(all(), 'standalone').ok);
for (const id of Object.keys(PROVIDERS)) {
  const j = judge(without(id), 'integration');
  ok(`integration fails without ${id}, and names it`, j.ok === false && j.missing.length === 1 && j.missing[0] === id);
}
{
  const j = judge(without('01-verb', '18-flight'), 'standalone');
  ok('standalone passes without another lane\'s part, naming each as a skip with what the interface does without it', j.ok && j.missing.length === 0 && j.skipped.length === 2 && j.skipped.every((x: { why: string }) => /not in this build \(standalone\): x/.test(x.why)), j.skipped);
}
ok('no report at all fails both profiles', !judge([], 'integration').ok && !judge([], 'standalone').ok && !judge(null, 'integration').ok);
ok('a provider the check does not know fails (a renamed one cannot pass by being unknown)', !judge([...all(), { id: '07-new', name: 'n', present: true, without: '' }], 'standalone').ok);
ok('a provider the adapter stops reporting fails', !judge(all().slice(0, 8), 'standalone').ok && !judge(all().slice(1), 'integration').ok);
{
  let threw = false; try { judge(all(), 'anything'); } catch { threw = true; }
  ok('a profile that does not exist is refused, never read as lenient', threw);
}
// ---- the waiver is the visit's own address, and only what that address really switches off
ok('?noAudio waives 06 for that visit', '06-sound' in waivedBy('noAudio&noCamera&today=1'));
ok('?noSave alone waives nothing: 06 still makes its section', Object.keys(waivedBy('noSave&noCamera')).length === 0);
ok('?noAudio&soundProbe waives nothing: 06\'s engine runs under the probe', Object.keys(waivedBy('noAudio&soundProbe')).length === 0);
ok('an ordinary visit waives nothing', Object.keys(waivedBy('today=1')).length === 0 && Object.keys(waivedBy('')).length === 0);
{
  const j = judge(without('06-sound'), 'integration', waivedBy('noAudio'));
  ok('06 absent under ?noAudio is a skip in the combined check, said with its reason, never a pass', j.ok && j.skipped.length === 1 && j.skipped[0].id === '06-sound' && /noAudio/.test(j.skipped[0].why) && !j.present.includes('06-sound'));
  ok('the same absence in a visit with the sound on fails', !judge(without('06-sound'), 'integration', waivedBy('today=1')).ok);
  ok('a waiver covers only what it names: 01 gone under ?noAudio still fails', !judge(without('06-sound', '01-verb'), 'integration', waivedBy('noAudio')).ok);
}
done();
