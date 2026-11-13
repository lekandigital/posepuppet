// The LIVE product: soarlabs.ai/bodyarcade Flight (quick-body-flight-demo main, deployed). Read-only:
// analytics requests are blocked so playtests never appear in Lekan's PostHog. The page's own runtime
// finds no camera (getUserMedia rejects) and the harness feeds BodySignals on the same origin.
// Default profile on the live site is head-pilot, labelled "Shoulders" (since Oct 16).
import flight from './flight.mjs';
export default {
  ...flight,
  id: 'live-flight', label: 'LIVE soarlabs.ai/bodyarcade Flight',
  defaultChoreo: 'shoulders',
  block: [/posthog/i, /\/x9\//, /i\.posthog\.com/],
  base: () => process.env.LIVE_URL ?? 'https://www.soarlabs.ai/bodyarcade',
  url(b, extra = '') { return `${b}/flight/?autostart&hud=0${extra ? '&' + extra : ''}`; },
  async begin(page, ctx) {
    const profile = ctx.opt('profile', '');
    if (profile) await page.evaluate((p) => window.__FLIGHT.setProfile(p), profile);
    this.label = `LIVE Flight · profile ${profile || 'site default'}`;
    await page.waitForTimeout(400);
  },
};
