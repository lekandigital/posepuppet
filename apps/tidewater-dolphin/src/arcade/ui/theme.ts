// Light and dark (07 Glass).
//
// Both are designed; neither is the other inverted. Which one is showing is decided, in this order:
//
//   1. ?theme=light | dark            for this visit (looking, screenshots)
//   2. the player's choice            the gear sheet: Light, Dark, or With the bay (the default)
//   3. with the bay                   dark when the system asks for dark, OR when it is night in the
//                                     bay (Lekan's note: "dark mode changes glass to dark, night mode
//                                     only", and his later rule: light and dark for everything)
//
// The choice is written as `data-ba-theme` on <html>, so the arcade layer, the flight sheet (18)
// and the tracker's small display, which hang off <body>, all follow one switch. With ?noArcade
// nothing is written.

export type Theme = 'light' | 'dark';
export type ThemeChoice = 'auto' | 'light' | 'dark';

/** the bay's readable day: outside these hours the sea is dark and light glass would glare */
export const NIGHT_BEFORE_H = 6.4;
export const NIGHT_AFTER_H = 18.2;

/** pure: which theme, from everything that has a say */
export function resolveTheme(o: { flag: string | null; choice: ThemeChoice; systemDark: boolean; hour: number | null }): Theme {
  if (o.flag === 'light' || o.flag === 'dark') return o.flag;
  if (o.choice === 'light' || o.choice === 'dark') return o.choice;
  if (o.systemDark) return 'dark';
  if (o.hour !== null && (o.hour < NIGHT_BEFORE_H || o.hour > NIGHT_AFTER_H)) return 'dark';
  return 'light';
}

export class ThemeHost {
  current: Theme = 'dark';
  private media: MediaQueryList | null = null;
  private subs = new Set<(t: Theme) => void>();

  constructor(private opts: { flag: string | null; choice: () => ThemeChoice; hour: () => number | null }) {
    if (typeof matchMedia === 'function') {
      this.media = matchMedia('(prefers-color-scheme: dark)');
      const on = (): void => this.refresh();
      if (this.media.addEventListener) this.media.addEventListener('change', on);
      else (this.media as unknown as { addListener(f: () => void): void }).addListener(on); // Safari before 14
    }
    this.refresh(true);
  }

  onChange(cb: (t: Theme) => void): void { this.subs.add(cb); }

  /** call when the choice changes, and now and then for the bay's hour */
  refresh(force = false): void {
    const t = resolveTheme({ flag: this.opts.flag, choice: this.opts.choice(), systemDark: !!this.media && this.media.matches, hour: this.opts.hour() });
    if (t === this.current && !force) return;
    this.current = t;
    document.documentElement.setAttribute('data-ba-theme', t);
    for (const s of this.subs) s(t);
  }
}

/** Can this browser bend the light behind a panel (an SVG filter as a backdrop filter)? Only
 *  Chromium can. WebKit and Firefox draw the designed plain glass instead: it is not a degraded
 *  copy, it is the system's base, and the bend is one extra layer where it is available.
 *  (The same test as the glass on the live site, packages/glass.) */
export function canRefract(ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''): boolean {
  const isWebkit = /Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  const isFirefox = /Firefox/.test(ua);
  return !!ua && !isWebkit && !isFirefox && /Chrome|Chromium|Edg\//.test(ua);
}
