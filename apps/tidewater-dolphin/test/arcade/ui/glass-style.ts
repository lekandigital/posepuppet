// The glass style: which one shows, and that a choice touches nothing else (07 Glass).
import { ok, done } from '../_t';
import { resolveGlass, isGlassStyle, GLASS_STYLES } from '../../../src/arcade/ui/logic/glassStyle';
import { defaultUiPrefs, gearSections, gearWords, type GearSources, type UiPrefs } from '../../../src/arcade/ui/logic/gear';
import { forbiddenIn } from '../../../src/arcade/ui/logic/format';
import { resolveTheme } from '../../../src/arcade/ui/theme';

ok('four styles, in this order', GLASS_STYLES.join() === 'original,astra,enhanced,reference');
ok('nothing chosen, nothing asked: Original Tidewater', resolveGlass({ override: null, flag: null, choice: null }) === 'original');
ok('the saved choice shows', resolveGlass({ override: null, flag: null, choice: 'enhanced' }) === 'enhanced');
ok('?glass= outranks the saved choice for the visit', resolveGlass({ override: null, flag: 'astra', choice: 'original' }) === 'astra');
ok('an override outranks both', resolveGlass({ override: 'original', flag: 'astra', choice: 'enhanced' }) === 'original');
ok('only the four names are styles', isGlassStyle('astra') && isGlassStyle('reference') && !isGlassStyle('liquid') && !isGlassStyle(undefined) && !isGlassStyle(''));
ok('Astra Reference can be the visit\'s style without being anyone\'s saved choice', resolveGlass({ override: null, flag: 'reference', choice: null }) === 'reference' && resolveGlass({ override: null, flag: null, choice: 'reference' }) === 'reference');

// ---- a save from before the choice existed
const fresh = defaultUiPrefs();
ok('new preferences carry no style field (current players keep what they have until they choose)', !('glass' in fresh));
const old = JSON.parse('{"theme":"dark","size":"large","liquid":true,"seenNotice":true,"toldFraming":true}') as UiPrefs;
ok('an old save with no style field resolves to Original', resolveGlass({ override: null, flag: null, choice: isGlassStyle(old.glass) ? old.glass : null }) === 'original');
ok('a damaged style field is not a style', !isGlassStyle((JSON.parse('{"glass":"shiny"}') as { glass: unknown }).glass));

// ---- Settings, Appearance, Glass Style
const changes: string[] = [];
const prefs: UiPrefs = { ...defaultUiPrefs(), theme: 'dark', size: 'large' };
const stub = (shown: 'original' | 'astra' | 'enhanced' | 'reference', can = true): GearSources => ({
  prefs, prefsChanged: (k) => { changes.push(k); }, canRefract: true,
  glassStyle: () => shown, glassAvailable: (s) => s === 'original' || can,
  assist: () => 'full', setAssist: () => {}, verb: () => null, bodyOn: () => false, restand: () => {},
  hasCurrent: () => false, settings: () => ({}), section: () => null, sectionOrMake: (_n, d) => ({ ...d }), changed: () => {},
  flight: () => null, setFlight: () => {}, hasSound: () => false, soundDriver: () => false, muted: () => false, setMuted: () => {},
  progressFile: () => null, exportProgress: () => {}, importProgress: () => {}, openCredits: () => {},
});
const sections = gearSections(stub('original'));
const appearance = sections.find((s) => s.title === 'Appearance');
ok('the gear sheet has an Appearance section', !!appearance);
type AnyControl = { kind?: string; label?: string; options?: { value: string; label: string }[]; get?: () => unknown; set?: (v: string) => void };
const controls = (appearance?.controls ?? []) as unknown as AnyControl[];
const glass = controls.find((c) => c.label === 'Glass Style');
ok('Appearance has Glass Style', !!glass);
ok('with the four styles by name', !!glass && (glass.options ?? []).map((o) => o.label).join('|') === 'Original|Astra|Enhanced|Astra Reference', glass && glass.options);
ok('and it shows the style in use', !!glass && !!glass.get && glass.get() === 'original');
if (glass && glass.set) glass.set('astra');
ok('choosing one writes the choice to the interface\'s own preferences', prefs.glass === 'astra' && changes.includes('glass'), { glass: prefs.glass, changes });
ok('and leaves light or dark and the reading size as they were', prefs.theme === 'dark' && prefs.size === 'large');
const theme = controls.find((c) => /light or dark/i.test(c.label ?? ''));
if (theme && theme.set) theme.set('light');
ok('light or dark is its own choice: changing it leaves the style', prefs.glass === 'astra');
ok('the theme resolver never reads the style', resolveTheme({ flag: null, choice: 'dark', systemDark: false, hour: 12 }) === 'dark' && resolveTheme({ flag: null, choice: 'light', systemDark: true, hour: 2 }) === 'light');
const words = gearWords(gearSections(stub('enhanced')));
const bad = words.map((w) => forbiddenIn(w)).filter(Boolean);
ok('no word on the gear sheet is one the game does not say', bad.length === 0, bad);

done();
