// The LIVE product's Rowing (soarlabs.ai/bodyarcade/flight/?row). Read-only, analytics blocked.
import row from './row.mjs';
export default {
  ...row,
  id: 'live-row', label: 'LIVE soarlabs.ai/bodyarcade Rowing',
  block: [/posthog/i, /\/x9\//, /i\.posthog\.com/],
  base: () => process.env.LIVE_URL ?? 'https://www.soarlabs.ai/bodyarcade',
  url(b, extra = '') { return `${b}/flight/?row&hud=0${extra ? '&' + extra : ''}`; },
  async begin(page) { this.label = 'LIVE Rowing · site default profile'; await page.waitForTimeout(400); },
};
