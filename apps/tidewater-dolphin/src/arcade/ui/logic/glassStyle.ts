// Which glass style shows (07 Glass). Pure: tested in Node.

/** original: Original Tidewater. astra, enhanced: Tidewater's own layout in the Astra material. reference: Astra
 *  Reference, the whole interface laid out as the Astra source page is, with nothing nested in glass. */
export type GlassStyle = 'original' | 'astra' | 'enhanced' | 'reference';
export const GLASS_STYLES: GlassStyle[] = ['original', 'astra', 'enhanced', 'reference'];
export const GLASS_NAMES: Record<GlassStyle, string> = { original: 'Original', astra: 'Astra', enhanced: 'Enhanced', reference: 'Astra Reference' };
export const isGlassStyle = (s: unknown): s is GlassStyle => s === 'original' || s === 'astra' || s === 'enhanced' || s === 'reference';

/** which style, from everything that has a say: an override for this visit, then ?glass= for this
 *  visit, then the player's saved choice, then Original Tidewater. A save from before the choice
 *  existed has no field: it shows Original, and nothing is written to it until the player chooses. */
export function resolveGlass(o: { override: GlassStyle | null; flag: GlassStyle | null; choice: GlassStyle | null }): GlassStyle {
  return o.override ?? o.flag ?? o.choice ?? 'original';
}
