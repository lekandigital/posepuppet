// 06 Sound, for the browser checks beside this file: how they reach 07's DEFAULT interface, which since 2026-12-23 is
// Astra's own package in a frame over the bay (`.ba-astra iframe`; ui/astra-ui on game/07-glass). 07 owns that
// interface; nothing here changes it. These are the same handles 07's own check uses (astra-ui/checks/game.mjs):
// the frame, its buttons by their accessible names, and the page's own word for which interface is up.
//
// With `?ui=port` the build shows the approved design as it was first brought in by hand (`.ba-shell .apv`), which is
// what these checks drove until 2026-12-23. `interfaceOf` says which of the two a page has, so a check can say so.

/** Astra's frame */
export const F = (page) => page.frameLocator('.ba-astra iframe');

/** 'astra' (the default), 'port' (the hand port, ?ui=port or no WebGL 2), 'legacy', or null before the interface is up */
export const interfaceOf = (page) => page.evaluate(() => (window.__GLASS ? window.__GLASS.mode ?? (window.__GLASS.approved ? 'port' : null) : null));

/** wait until the interface is up: Astra's surface shown, or the hand port's shell open */
export async function interfaceUp(page, timeout = 90000) {
  await page.waitForFunction(() => {
    const G = window.__GLASS;
    if (!G) return false;
    if (G.mode === 'astra') return !!G.astra && G.astra.isShown;
    return !!(G.approved && G.approved.isOpen);
  }, null, { timeout, polling: 250 });
  return interfaceOf(page);
}

/** which of Astra's pages is up: 'Today', 'Play', 'Paused', 'Settings', … (null where Astra is not the interface) */
export const astraPage = (page) => page.evaluate(() => { const u = window.__ARCADE.state(['ui']).ui; return u && u.astra ? u.astra.page : null; });
export const waitAstraPage = (page, name, timeout = 30000) => page.waitForFunction((n) => { const u = window.__ARCADE.state(['ui']).ui; return !!(u && u.astra && u.astra.page === n); }, name, { timeout, polling: 200 });

/** what Astra's own model holds: the plan on Today (duration 0 Dip, 1 Swim, 2 Voyage), narration, sound */
export const astraPrefs = (page) => page.evaluate(() => { const a = window.__GLASS.astra; return a && a.api ? a.api.read().preferences : null; });

/** choose a length on Today as a player does: the radio in the frame. `label`: 'Dip' | 'Swim' | 'Voyage' */
export async function chooseLength(page, label) {
  const want = { Dip: 0, Swim: 1, Voyage: 2 }[label];
  await F(page).getByRole('radio', { name: new RegExp('^' + label) }).first().click();
  await page.waitForFunction((n) => { const a = window.__GLASS.astra; return !!(a && a.api && a.api.read().preferences.duration === n); }, want, { timeout: 15000, polling: 150 });
}

/** the one launch button on Today ("Swim as Dolphin", "Dip as Dolphin", …): its name as shown, then pressed */
export async function launchOuting(page) {
  const b = F(page).getByRole('button', { name: /^(Dip|Swim|Voyage) as / }).first();
  const name = (await b.innerText()).replace(/\s+/g, ' ').trim();
  await b.click();
  await waitAstraPage(page, 'Play', 30000);
  return name;
}

/** Settings, then its Sound tab, from Today or from Paused: real presses on Astra's own buttons */
export async function openSound(page) {
  await F(page).getByRole('button', { name: 'Settings', exact: true }).first().click();
  await waitAstraPage(page, 'Settings', 20000);
  await F(page).getByRole('button', { name: 'Sound', exact: true }).first().click();
  await F(page).getByRole('button', { name: 'Narration', exact: true }).waitFor({ timeout: 20000 });
}

/** what the Sound page shows: every row's name, in order (07's own reading of it), and any radio groups */
export const soundRows = async (page) => ({
  rows: (await F(page).locator('section.settings .options').locator('h3, strong').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean),
  radioGroups: await F(page).locator('section.settings [role="radiogroup"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
  sliders: await F(page).locator('section.settings .options [role="slider"], section.settings .options input[type="range"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.getAttribute('name') ?? '')),
});

/** the Narration switch itself (a button with aria-pressed) */
export const narrationSwitch = (page) => F(page).getByRole('button', { name: 'Narration', exact: true });

/** which world the page built, read from the page (09's way: tools/playtest/lib/world.mjs): the app's own word and the
 *  engine's own domain size (8192 m: the Moanara Isles, the default; 2048 m: the original island, ?world=legacy) */
export const worldOf = (page) => page.evaluate(async () => {
  const out = { app: null, terrainSize: null, address: new URLSearchParams(location.search).get('world') ?? 'none named' };
  try { const w = window.__app && window.__app.world; out.app = typeof w === 'string' ? w : null; } catch { /* no app */ }
  try { const m = await import('/vendor/tidewater/src/world/WorldLayout.js'); out.terrainSize = m && m.WORLD ? m.WORLD.terrainSize ?? null : null; } catch { /* a built game serves no single modules */ }
  out.id = out.terrainSize !== null ? (out.terrainSize > 4000 ? 'archipelago' : 'legacy') : out.app;
  return out;
});
