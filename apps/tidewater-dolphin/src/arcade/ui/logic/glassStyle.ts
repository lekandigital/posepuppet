// Which glass style shows (07 Glass). Pure: tested in Node.

export type GlassStyle = 'original' | 'astra' | 'enhanced';
export const GLASS_STYLES: GlassStyle[] = ['original', 'astra', 'enhanced'];
export const isGlassStyle = (s: unknown): s is GlassStyle => s === 'original' || s === 'astra' || s === 'enhanced';

/** which style, from everything that has a say: an override for this visit, then ?glass= for this
 *  visit, then the player's saved choice, then Original Tidewater. A save from before the choice
 *  existed has no field: it shows Original, and nothing is written to it until the player chooses. */
export function resolveGlass(o: { override: GlassStyle | null; flag: GlassStyle | null; choice: GlassStyle | null }): GlassStyle {
  return o.override ?? o.flag ?? o.choice ?? 'original';
}
