#!/usr/bin/env node
// From a combined checkout, with 09's lab, 02 and 07. Each case runs in a clean page.
// node apps/tidewater-dolphin/src/arcade/audio/make/harness/narration-startup.mjs --url=http://127.0.0.1:5206 --out=<new folder>
//      [--flags=world=legacy]  added to every address (the original island; without it the build's default world)
//      [--cases=default,normal,fresh,boarding,manifest,decode,failures,cancel]
// The first cases use the actual Today controls. The fault cases explicitly inject bus events.
//
// 2026-12-25: re-pointed at the DEFAULT interface. Since 2026-12-23 that is Astra's own package in its frame
// (`.ba-astra iframe`), not the hand port's `.ba-shell .apv` this file used to wait for (07's answer in REQUESTS.md,
// 2026-12-23 21:25). The page says which interface it has and the check drives that one: Astra's frame by its own
// buttons, or the hand port (`--flags=ui=port`) as before. Two things are new:
//   default   the TRUE default address (no flag but --flags), a first-ever saving profile, nothing chosen: Today
//             offers the short introductory Dip, the one launch button is the first press of the visit, the outing
//             that starts is that Dip, and nothing is said (the intentional Dip silence)
//   normal    a saving profile of its own: Voyage, then Swim, chosen on Today as a player does; the opening is read once
// Each of those two has a browser profile of its own, so neither is a returning player of the other.
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const arg = (name) => { const a = process.argv.find((s) => s.startsWith('--' + name + '=')); return a ? a.slice(name.length + 3) : undefined; };
const out = arg('out'), url = arg('url'), extra = arg('flags') ?? '';
if (!out || !url) throw new Error('Give --url and --out');
mkdirSync(out);
const { launch } = await import(resolve('tools/playtest/lib/browser.mjs'));
const A = await import(resolve(dirname(fileURLToPath(import.meta.url)), 'astra.mjs'));
const { browser, context } = await launch({ label: '06 David cold start, delays, cancellation and failures', slot: 'play' });
const checks = [];
const check = (label, pass, detail) => {
  checks.push({ label, pass: !!pass, detail });
  console.log(pass ? 'ok' : 'FAIL', label);
};
const start = 'voice.voxcpm2.start';
const cases = arg('cases')?.split(',') ?? ['default', 'normal', 'fresh', 'boarding', 'manifest', 'decode', 'failures', 'cancel'];
const blobs = {
  start: '71a29ca88cf821651c377a8dedbadcb2f7d61d55', offer: 'c95b688285e563079db3c91c89f98c8614215ba3',
  peak: '9200eea05427bf9fd6d918eac9dcbe160786b60b', swell: '239ccf59114f200a5cd2c1f72edf00050e9c1f22',
  flat: '6ae6a57dcbbe1267fb40dbe67c71c2a4b8786b69', glide: '2c96a5c307efb39621e5ba3158c244706ec7f40c',
};
/** the address of a case: the true default for `default` and `normal` (saving on), the isolated routes for the rest */
const addressOf = (scenario) => {
  const q = scenario === 'default' ? '' : scenario === 'normal' ? 'noCamera&today=1' : scenario === 'fresh' ? 'noSave&noCamera&length=swim&today=1' : 'noSave&noCamera&today=1';
  const all = [q, extra].filter(Boolean).join('&');
  return url + '/' + (all ? '?' + all : '');
};
/** a browser profile of its own (no saved game, no camera), for a case that saves */
const ownProfile = async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await c.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
  return c;
};
const report = { url, flags: extra, addresses: {}, interface: {}, world: {}, checks };
try {
  for (const scenario of cases) {
    const saving = scenario === 'default' || scenario === 'normal';
    const ctx = saving ? await ownProfile() : context;
    const page = await ctx.newPage();
    const warnings = [], errors = [], requests = [], voices = {};
    let release;
    const gate = new Promise((yes) => { release = yes; });
    const state = () => page.evaluate(() => {
      const app = window.__ARCADE, d = app.audio.driver, a = app.state(['audio']).audio;
      return { voice: a.voice, on: a.narration.on, phase: a.phase, faults: a.faults, own: a.own,
        attached: app.kernel.sound.attached, host: !!d && d.core.ctx === window.__app.audio.ctx,
        running: d?.core.ctx.state, master: d?.core.master.gain.value, sources: d?.core.census.sources,
        played: d?.heard.filter((h) => h.id.startsWith('voice.')), events: app.kernel.bus.recent(256).filter((e) => e.type === 'outing:start') };
    });
    const emit = (type, data = {}) => page.evaluate(([t, v]) => window.__ARCADE.kernel.bus.emit(t, v), [type, data]);
    const wait = (f, timeout = 12000) => page.waitForFunction(f, null, { timeout });
    // A wait on the AUDIO clock, which is the clock every gain and every line runs on. On a loaded machine a context
    // that has just been made runs behind the wall clock for its first seconds (seen on the box, 2026-12-25: a 1.8 s
    // line still sounding 2.9 s after it began, a master gain not yet moved 0.4 s after a mute). What is asked is what
    // the sound has done after so much of ITS time; how long that took on the wall is kept beside it.
    const audioWait = async (sec, maxMs = 15000) => {
      const t0 = await page.evaluate(() => window.__ARCADE.audio.driver.core.ctx.currentTime), w0 = Date.now();
      await page.waitForFunction(([a, s]) => window.__ARCADE.audio.driver.core.ctx.currentTime - a >= s, [t0, sec], { timeout: maxMs, polling: 50 }).catch(() => {});
      return { audioS: sec, wallMs: Date.now() - w0 };
    };
    let ui = null;
    /** the plan Today shows, in the interface's own words */
    const planLength = async () => (ui === 'astra' ? ['dip', 'swim', 'voyage'][(await A.astraPrefs(page)).duration] : page.evaluate(() => window.__GLASS.approved.plan.length));
    const launchSwim = async () => {
      // The director makes the first implicit outing a Dip. Choose the duration explicitly
      // to recompose it via the interface, just as a player does. The fresh noSave case takes one click.
      if (ui === 'astra') {
        if (scenario === 'normal') await A.chooseLength(page, 'Voyage');
        if ((await planLength()) !== 'swim') await A.chooseLength(page, 'Swim');
        return A.launchOuting(page);
      }
      const shell = page.locator('.ba-shell .apv');
      if (scenario === 'normal') {
        await shell.locator('[role=radio]', { hasText: /^Voyage/ }).first().click();
        await wait(() => window.__GLASS.approved.plan.length === 'voyage');
      }
      if (await page.evaluate(() => window.__GLASS.approved.plan.length !== 'swim')) {
        await shell.locator('[role=radio]', { hasText: /^Swim/ }).first().click();
      }
      await wait(() => window.__GLASS.approved.plan.length === 'swim');
      await shell.locator('[data-primary]').first().click();
      return 'the primary button';
    };
    /** is a menu holding the bay (Paused under Astra, the shell open in the hand port) */
    const menuOpen = (yes) => (ui === 'astra'
      ? page.waitForFunction((y) => { const u = window.__ARCADE.state(['ui']).ui; return (u.astra.page !== 'Play') === y; }, yes, { timeout: 12000 })
      : page.waitForFunction((y) => window.__GLASS.approved.isOpen === y, yes, { timeout: 12000 }));
    try {
      page.on('pageerror', (e) => errors.push(String(e)));
      page.on('console', (m) => { if (/arcade audio/.test(m.text())) warnings.push(m.text()); });
      page.on('request', (r) => { if (/\/voice\/|\/archive\/narrators/.test(r.url())) requests.push(new URL(r.url()).pathname); });
      page.on('response', async (r) => {
        if (!r.url().includes('/voice/')) return;
        try {
          const data = await r.body();
          voices[new URL(r.url()).pathname] = createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
        } catch (err) { errors.push(String(err)); }
      });
      await page.addInitScript(() => {
        const startNode = AudioBufferSourceNode.prototype.start;
        const drivers = new Set();
        window.spoken = [];
        AudioBufferSourceNode.prototype.start = function (...args) {
          const d = window.__ARCADE?.audio?.driver;
          if (d) {
            drivers.add(d);
            const id = Object.keys(d.bank.manifest.sounds).find((id) => id.startsWith('voice.') && d.bank.get(id) === this.buffer);
            if (id) {
              const row = { id, when: args[0], drivers: drivers.size, file: d.bank.entry(id).file, host: this.context === window.__app.audio.ctx };
              window.spoken.push(row);
              this.addEventListener('ended', () => { row.end = this.context.currentTime; }, { once: true });
            }
          }
          return startNode.apply(this, args);
        };
      });
      if (scenario === 'manifest' || scenario === 'cancel') {
        await page.route('**/audio/arcade/manifest.json', async (route) => { await gate; await route.continue(); });
      }
      if (scenario === 'decode') {
        // Suspend the completion of only the selected opening's native decode.
        await page.addInitScript(() => {
          const decode = BaseAudioContext.prototype.decodeAudioData;
          const gate = new Promise((resolve) => { window.releaseStart = resolve; });
          BaseAudioContext.prototype.decodeAudioData = function (data, success, failure) {
            if (data.byteLength !== 14957) return decode.call(this, data, success, failure);
            window.heldStart = true;
            return decode.call(this, data).then(async (buffer) => { await gate; success?.(buffer); return buffer; }, failure);
          };
        });
      }
      if (scenario === 'failures') {
        await page.route('**/voxcpm2/start.ogg', (r) => r.fulfill({ status: 404, body: '' }));
        await page.route('**/voxcpm2/offer.ogg', (r) => r.fulfill({ status: 200, contentType: 'audio/ogg', body: 'not an audio recording' }));
      }
      report.addresses[scenario] = addressOf(scenario);
      await page.goto(addressOf(scenario), { waitUntil: 'domcontentloaded' });
      await wait(() => window.__ARCADE?.audio && document.querySelector('.tw-start.is-on'), 15 * 60 * 1000);
      const before = await state();
      check(scenario + ' discovered, default on, waiting for click', before.attached && before.on && before.phase === 'waiting', before);
      ui = await A.interfaceUp(page, 120000);
      report.interface[scenario] = ui;
      report.world[scenario] = await A.worldOf(page).catch(() => null);
      if (ui === 'astra') await A.waitAstraPage(page, 'Today', 60000);
      if (scenario === 'default' || scenario === 'normal') await page.screenshot({ path: join(out, scenario + '-today.jpg') });
      // The interface hides the vendor overlay. A real press anywhere wakes the host.
      // For a fresh player the launch button itself can be that first press.
      if (!['default', 'normal', 'fresh'].includes(scenario)) await page.mouse.click(10, 10);
      if (scenario === 'default') {
        // The true default address, a first-ever profile, nothing chosen: what Today offers is what starts.
        const offered = await planLength();
        const untouched = await page.evaluate(() => ({ context: window.__app.audio && window.__app.audio.ctx ? window.__app.audio.ctx.state : null, driver: !!window.__ARCADE.audio.driver }));
        const pressed = ui === 'astra' ? await A.launchOuting(page) : await page.locator('.ba-shell .apv [data-primary]').first().click().then(() => 'the primary button');
        await wait(() => window.__ARCADE.kernel.bus.recent(256).some((e) => e.type === 'outing:start'), 30000);
        await wait(() => window.__ARCADE.audio.driver && window.__ARCADE.audio.driver.parts.voice.state().files === 6, 60000);
        await page.waitForTimeout(6000);
        const dip = await state();
        const shots = await page.evaluate(() => window.spoken);
        check('default address, first-ever profile: nothing pressed, no audio context and no driver yet', untouched.context === null && untouched.driver === false, untouched);
        check('default address: Today offers the introductory Dip and the one launch button starts exactly that', offered === 'dip' && dip.events.length === 1 && dip.events[0].data.length === 'dip', { offered, pressed, started: dip.events.map((e) => e.data) });
        check('default address: the launch press woke the sound on the game\'s own context, one driver, all six lines decoded, and NOTHING IS SAID on the Dip', dip.host && !dip.own && dip.running === 'running' && dip.voice.files === 6 && dip.voice.said === 0 && !dip.voice.missed && dip.voice.on && shots.length === 0, { dip, shots });
      } else if (scenario === 'cancel') {
        await emit('outing:start', { length: 'swim' });
        await emit('outing:end');
        release();
        await wait(() => window.__ARCADE.audio.driver?.parts.voice.state().files === 6);
        await page.waitForTimeout(900);
        const stopped = await state();
        check('injected end before driver cancels the opening', stopped.voice.said === 0 && !stopped.voice.missed, stopped);
      } else if (scenario === 'failures') {
        await wait(() => window.__ARCADE.audio.driver?.bank.unavailable('voice.voxcpm2.start') && window.__ARCADE.audio.driver.bank.unavailable('voice.voxcpm2.offer') && window.__ARCADE.audio.driver.parts.voice.state().files === 4);
        await emit('outing:start', { length: 'swim' });
        await emit('event:offer', { event: 'narrows' });
        await emit('outing:peak');
        const w1 = await audioWait(0.45);
        const failed = await state();
        check('injected 404 and failed decode miss exactly two cues, peak works immediately', failed.voice.missed === 2 && failed.voice.said === 1 && failed.voice.last === 'voice.voxcpm2.peak' && ['start', 'offer'].every((cue) => warnings.some((s) => s.includes('voice.voxcpm2.' + cue) && s.includes('could not be loaded'))), { failed, warnings });
        await page.evaluate(() => window.__app.audio.setMuted(true));
        const w2 = await audioWait(0.4);
        const muted = await state();
        await page.evaluate(() => window.__app.audio.setMuted(false));
        const w3 = await audioWait(0.5);
        const restored = await state();
        check('master mute during speech, restored without duplicate', muted.voice.speaking && muted.master < 0.01 && restored.master > 0.1 && restored.voice.said === 1, { waits: [w1, w2, w3], muted, restored });
      } else {
        if (scenario === 'decode') await wait(() => window.heldStart && window.__ARCADE.audio.driver?.parts.voice.state().files === 5);
        const pressed = await launchSwim();
        if (scenario === 'manifest' || scenario === 'decode') {
          await page.waitForTimeout(700);
          const delayed = await state();
          check(scenario + ' delayed while actual outing begins', delayed.events.length === 1 && (scenario === 'manifest' ? delayed.phase === 'loading' : delayed.voice.said === 0 && delayed.voice.files === 5), delayed);
          release();
          if (scenario === 'decode') await page.evaluate(() => window.releaseStart());
        }
        await wait(() => window.__ARCADE.audio.driver?.parts.voice.said === 1);
        if (scenario === 'boarding') {
          await page.waitForTimeout(260);
          const boarded = await page.evaluate(() => {
            const a = window.__ARCADE, d = a.audio.driver;
            const wasSpeaking = d.parts.voice.state().speaking;
            const when = d.core.ctx.currentTime;
            return { wasSpeaking, when, ok: a.fleet.board('pteranodon') };
          });
          await wait(() => !!window.spoken[0]?.end);
          const end = await page.evaluate(() => window.spoken[0].end);
          await page.waitForTimeout(700);
          const flying = await state();
          check('boarding during speech stops the active opening, leaves the preference enabled',
            boarded.ok && boarded.wasSpeaking && end - boarded.when < 0.5 && flying.voice.on &&
            !flying.voice.speaking && flying.voice.said === 1 && !flying.voice.missed,
            { boarded, end, flying });
          await page.evaluate(() => window.__ARCADE.fleet.leave(true));
          await page.waitForTimeout(500);
        } else if (scenario === 'decode') {
          await page.waitForTimeout(350);
          // Simulate the sheet contract mid-utterance. The sheet itself is tested by narration-sheet.mjs.
          await page.evaluate(() => {
            const a = window.__ARCADE;
            for (const value of [false, true]) {
              a.progress.data.sections.sound.voiceOn = value;
              a.kernel.bus.emit('settings:change', { area: 'sound', key: 'voiceOn', value });
            }
          });
          await page.waitForTimeout(240);
          const off = await state();
          check('rapid injected off/on ends original source promptly', off.voice.on && !off.voice.speaking && off.voice.said === 1, off);
          const since = off.played[0].t;
          await page.waitForFunction((then) => window.__ARCADE.audio.driver.t - then > 25.25, since, { timeout: 65000 });
          await emit('event:offer', { event: 'narrows' });
          const next = await state();
          check('subsequent injected offer, after real cooldown', next.voice.said === 2 && next.voice.last === 'voice.voxcpm2.offer', next);
        } else {
          // the opening is 1.8 s long ON THE AUDIO CLOCK. A context made by this very press starts its clock late on a
          // loaded machine, so the wait is for the line's own end (ten seconds at most), then the old 2.6 s is made up
          const began = Date.now();
          await wait(() => !!window.spoken[0]?.end, 10000).catch(() => {});
          await page.waitForTimeout(Math.max(300, 2600 - (Date.now() - began)));
        }
        const snapshot = await state();
        const shots = await page.evaluate(() => window.spoken);
        // (the line's length as it was played: its end less its start on the audio clock; the clip is 1.82 s)
        const span = shots[0] && shots[0].end ? shots[0].end - Math.max(shots[0].when, 0) : null;
        check(scenario + ' one opening on the normal host, all six decoded', snapshot.host && !snapshot.own && snapshot.running === 'running' && snapshot.voice.files === 6 && !snapshot.voice.missed && shots.filter((r) => r.id === start).length === 1 && shots[0].end && shots[0].drivers === 1 && snapshot.played[0]?.by === 'outing:start' && (['boarding', 'decode'].includes(scenario) || (span > 1.5 && span < 2.2)), { pressed, span, snapshot, shots });
        if (scenario === 'fresh') {
          await page.evaluate(() => { window.firstDriver = window.__ARCADE.audio.driver; });
          for (const id of ['pteranodon', 'rowboat', 'm33', 'dolphin']) {
            await page.evaluate((next) => {
              const f = window.__ARCADE.fleet;
              if (f.active) f.leave(true);
              if (next !== 'dolphin') f.board(next);
            }, id);
            await page.waitForTimeout(1800);
            const body = await page.evaluate(() => {
              const a = window.__ARCADE;
              return { id: a.fleet.active?.id ?? 'dolphin', sameDriver: window.firstDriver === a.audio.driver,
                craft: a.kernel.bus.recent(150).filter((e) => e.type.startsWith('craft:')).slice(-2) };
            });
            const sound = await state();
            check('controlled fleet switch to ' + id, body.id === id && body.sameDriver && sound.host && sound.running === 'running' && !sound.faults && sound.voice.said === 1 && sound.sources > 0, { body, sound });
          }
        }
        if (scenario === 'normal') {
          await page.keyboard.press('Escape');
          await menuOpen(true);
          await page.waitForTimeout(800);
          const hold = await page.evaluate(() => window.__ARCADE.audio.driver.core.bus.world.gain.value);
          await page.screenshot({ path: join(out, 'normal-paused.jpg') });
          await page.keyboard.press('Escape');
          await menuOpen(false);
          await page.waitForTimeout(1800);
          const resumed = await page.evaluate(() => window.__ARCADE.audio.driver.core.bus.world.gain.value);
          check('ordinary Escape pause and resume preserve the driver without a new opening', hold < 0.05 && resumed > 0.5 && (await state()).voice.said === 1, { hold, resumed });
        }
      }
      const final = await state();
      const exact = Object.entries(blobs).every(([cue, hash]) =>
        (scenario === 'failures' && ['start', 'offer'].includes(cue)) || voices['/audio/arcade/voice/voxcpm2/' + cue + '.ogg'] === hash);
      check(scenario + ' exact network set, no driver faults', exact && requests.length === 6 && new Set(requests).size === 6 && requests.every((p) => /^\/audio\/arcade\/voice\/voxcpm2\/(start|offer|swell|peak|flat|glide)\.ogg$/.test(p)) && !errors.length && final.faults === 0, { requests, voices, errors });
    } catch (err) {
      check(scenario, false, { error: String(err), errors, warnings, requests, state: await state().catch(() => null) });
      await page.screenshot({ path: join(out, scenario + '-error.jpg'), timeout: 5000 }).catch(() => {});
    } finally {
      release();
      await page.close();
      if (saving) await ctx.close().catch(() => {});
      writeFileSync(join(out, 'result.json'), JSON.stringify(checks, null, 2));
      writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
    }
  }
} finally { await browser.close(); }
if (checks.some((c) => !c.pass)) process.exitCode = 1;
