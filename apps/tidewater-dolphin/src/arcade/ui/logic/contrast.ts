// Colour arithmetic for the interface's own checks (07 Glass). Pure: tested in Node.
//
// Glass is translucent, so what a player reads is ink over a panel over whatever the bay is doing
// behind it. The tests composite each ink over each glass over the brightest and the darkest water
// the game shows, and require the contrast the prompt asks for ("strong contrast over bright water
// and dark depth"). WCAG 2 relative luminance and contrast ratio.

export interface RGBA { r: number; g: number; b: number; a: number }

/** '#rgb', '#rrggbb', '#rrggbbaa', 'rgb(…)', 'rgba(…)' */
export function parseColor(s: string): RGBA | null {
  const t = s.trim().toLowerCase();
  let m = /^#([0-9a-f]{3})$/.exec(t);
  if (m) { const h = m[1]; return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: 1 }; }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(t);
  if (m) { const h = m[1]; return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1 }; }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(t);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a };
  }
  return null;
}

/** `top` drawn over an opaque `under` */
export function over(top: RGBA, under: RGBA): RGBA {
  const a = top.a;
  return { r: top.r * a + under.r * (1 - a), g: top.g * a + under.g * (1 - a), b: top.b * a + under.b * (1 - a), a: 1 };
}

const lin = (c: number): number => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };

export function luminance(c: RGBA): number {
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/** WCAG contrast ratio of two OPAQUE colours, 1..21 */
export function contrast(a: RGBA, b: RGBA): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** the contrast a player sees: ink over glass over the scene */
export function inkOnGlass(ink: RGBA, glass: RGBA, scene: RGBA): number {
  const plate = over(glass, scene);
  return contrast(over(ink, plate), plate);
}

/** Every `--name: value;` of one block of a stylesheet, by selector text (the first block whose
 *  selector contains `selector`). Enough of a parser for tokens.css, which is flat. */
export function cssVars(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    if (!m[1].split(',').some((s) => s.trim() === selector)) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i < 0) continue;
      const k = d.slice(0, i).trim();
      if (k.startsWith('--')) out[k] = d.slice(i + 1).trim();
    }
  }
  return out;
}

/** The brightest and darkest things the bay puts behind the interface. Sampled from captured
 *  frames of the game (docs/arcade/07-glass.md says which): sunlit foam and spray; the lit sea
 *  surface at noon; open water in shade; the deep at twelve metres; night. */
export const SCENES: Record<string, string> = {
  foam: '#f4fbff',
  noonSea: '#3f9fd0',
  shallows: '#58c7c8',
  shade: '#14507a',
  deep: '#06243c',
  night: '#01060c',
};
