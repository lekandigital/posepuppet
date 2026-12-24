// approved-narrator.mjs — the Narrator row against 06's real sound module (07 Glass). For a TRIAL tree that has both
// 06 Sound and this interface in it; in a build without 06 it says so and stops.
//
//   node apps/tidewater-dolphin/src/arcade/ui/checks/approved-narrator.mjs --out=<new folder> --url=http://127.0.0.1:<port>
//
// A clean, saving profile. The only visible narration setting is an on/off switch.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? ''), out = arg('out', '');
if (!out || !url) { console.error('approved-narrator.mjs: --out=<new folder> and --url= are required'); process.exit(2); }
if (existsSync(out)) { console.error(`approved-narrator.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });
const results = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); };
const errors = [];
const S = '.ba-shell .apv';

const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: 'ui check: the narrator row with 06 (trial)' });
let code = 0;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${url}/?noCamera&today=1&glass=reference`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && window.__GLASS.approved.isOpen', null, { timeout: 60000 });
  const audio = () => page.evaluate(() => { const a = window.__ARCADE.state().audio; return a ? { phase: a.phase ?? null, narrators: a.narrators ?? null, narration: a.narration ?? null } : null; });
  const stored = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const j = JSON.parse(localStorage.getItem(k)); if (j && j.sections) return j.sections.sound ?? null; } catch { /* not the document */ } } return undefined; });
  const row = () => page.evaluate(() => {
    const groups = Array.from(document.querySelectorAll('.ba-shell .apv [role="radiogroup"]'));
    const g = groups.find((x) => x.getAttribute('aria-label') === 'Narrator');
    const order = Array.from(document.querySelectorAll('.ba-shell .apv .options strong')).map((e) => e.textContent.trim());
    return g ? { names: Array.from(g.querySelectorAll('[role="radio"]')).map((b) => b.textContent.trim()), checked: (g.querySelector('[role="radio"][aria-checked="true"]') || {}).textContent || null, order } : { names: null, checked: null, order };
  });
  let a = await audio();
  if (!a) { ok('06 Sound is in this build', false, 'no audio state block: this check is for a trial tree with 06 in it'); throw new Error('no 06'); }
  await page.waitForFunction(() => { const s = window.__ARCADE.state().audio; return s && Array.isArray(s.narrators) && s.narrators.length > 0; }, null, { timeout: 60000 }).catch(() => {});
  a = await audio();
  ok('one David, enabled for a new player', a.narrators?.join() === 'voxcpm2' &&
    a.narration?.names.voxcpm2 === 'David' && a.narration.on, a.narration);
  const before = await stored();
  await page.evaluate(() => window.__GLASS.approved.go('Settings', { tab: 2 }));
  await page.waitForTimeout(900);
  const button = page.locator(S).getByRole('button', { name: 'Narration', exact: true });
  const visible = async (on) => {
    const r = await row();
    const current = await audio();
    const pressed = await button.getAttribute('aria-pressed', { timeout: 6000 });
    ok('just the switch, narration ' + (on ? 'on' : 'off'), r.names === null &&
      r.order.filter((label) => /narrat/i.test(label)).join() === 'Narration' &&
      pressed === String(on) && current.narration.on === on && current.narration.chosen === 'voxcpm2',
      { r, pressed, current });
  };
  await visible(true);
  ok('opening Sound preserves the saved section', JSON.stringify(before) === JSON.stringify(await stored()));
  await page.screenshot({ path: join(out, '01-narration-on.jpg'), type: 'jpeg', quality: 88 });
  await button.click();
  await page.waitForTimeout(1100);
  await visible(false);
  let doc = await stored();
  ok('off is saved without a speaker or level', doc?.voiceOn === false && !('narrator' in doc) && !('voice' in doc), doc);
  await button.press('Space');
  await page.waitForTimeout(1100);
  await visible(true);
  doc = await stored();
  ok('on is saved without a speaker or level', doc?.voiceOn === true && !('narrator' in doc) && !('voice' in doc), doc);
  ok('no other sound setting moved', !!doc && doc.master === 1 && doc.music === 0.8 && doc.effects === 1 && doc.quieter === false && doc.pteranodonVoice === false, doc);
  ok('no errors on the page', errors.length === 0, errors.slice(0, 5));
} catch (e) {
  ok('the check ran to its end', false, String(e).slice(0, 300));
} finally {
  const failed = results.filter((x) => !x.ok).length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, passed: results.length - failed, failed, results, errors }, null, 1));
  console.log(failed ? `\n${failed} failed, ${results.length - failed} passed` : `\nall passed (${results.length})`);
  code = failed ? 1 : 0;
  await browser.close();
}
process.exit(code);
