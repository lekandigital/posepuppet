// Dot pictures (07 Glass). Pure: an SVG string from a small bitmap, tested in Node.
//
// The look Lekan noted for BodyArcade (a cover in white, yellow and lime with a strip of dot
// glyphs down one side) is where these come from: small pictures made of dots, for the things the
// log holds, the bodies a player can be, and the two marks the week's tide lights. They are drawn
// from rows of text ('#' is a dot, '+' a small dot, '.' nothing), so a picture can be read and
// mended here without a drawing program. Unfound entries of the log are these same pictures,
// faint: "shapes", as the design asks.

export type DotId =
  | 'dolphin' | 'pteranodon' | 'butterfly' | 'murre' | 'scull' | 'rowboat' | 'seaplane' | 'body'
  | 'lighthouse' | 'harbour' | 'tide'
  | 'place' | 'creature' | 'skill' | 'passage' | 'event' | 'day' | 'rival' | 'whale' | 'moon' | 'swell' | 'mark';

const PIX: Record<DotId, string[]> = {
  dolphin: [
    '..........##.......',
    '.........####......',
    '....############...',
    '..################.',
    '.#################+',
    '###.############...',
    '##...#########.....',
    '#.......###........',
    '.........##........',
  ],
  pteranodon: [
    '#.................#',
    '##...............##',
    '.###...........###.',
    '..####..#+...####..',
    '...#####+#######...',
    '.....##########....',
    '.......#####.......',
    '........###+.......',
    '.........#..+......',
  ],
  butterfly: [
    '.###.......###.',
    '#####..+..#####',
    '######.#.######',
    '.#####.#.#####.',
    '..#####.#####..',
    '.#####.#.#####.',
    '.####..#..####.',
    '..##...+...##..',
  ],
  murre: [
    '.....##......',
    '....####+....',
    '....###......',
    '...#####.....',
    '..#######....',
    '.#########...',
    '.##########..',
    '..########.#.',
    '...######...#',
    '....+..+.....',
  ],
  scull: [
    '..........#..........',
    '.........###.........',
    '+........#.#........+',
    '.+......#####......+.',
    '..+...#########...+..',
    '#####################',
    '.###################.',
  ],
  rowboat: [
    '......#.......',
    '.....###......',
    '+....#.#....+.',
    '.+..#####..+..',
    '##############',
    '##############',
    '.############.',
    '..##########..',
  ],
  seaplane: [
    '.......+.........',
    '..#####+#####....',
    '......###......#.',
    '.#############.#.',
    '###############..',
    '......###........',
    '.....#...#.......',
    '..#######.#######',
    '...#####...#####.',
  ],
  body: [
    '...##...',
    '..####..',
    '...##...',
    '.######.',
    '#.####.#',
    '#.####.#',
    '..#..#..',
    '..#..#..',
    '.##..##.',
  ],
  lighthouse: [
    '+..#..+',
    '.+###+.',
    '..###..',
    '..#.#..',
    '..###..',
    '.#####.',
    '.##.##.',
    '.#####.',
    '#######',
  ],
  harbour: [
    '..+...+...+..',
    '.+#+.+#+.+#+.',
    '..#...#...#..',
    '..#...#...#..',
    '#############',
    '.#.#.#.#.#.#.',
  ],
  tide: [
    '..##......##...',
    '.####....####..',
    '######..######.',
    '###############',
    '###############',
  ],
  place: [
    '..###..',
    '.#####.',
    '.##.##.',
    '.#####.',
    '..###..',
    '...#...',
    '...#...',
  ],
  creature: [
    '.....##...#',
    '..######.##',
    '.##########',
    '#+########.',
    '.#########.',
    '..######.##',
    '.....##...#',
  ],
  skill: [
    '....#....',
    '...###...',
    '..#####..',
    '....#....',
    '.#..#..#.',
    '###.#.###',
    '.#..#..#.',
  ],
  passage: [
    '#.......#',
    '#.+.+.+.#',
    '#.......#',
    '#.+.+.+.#',
    '#.......#',
    '#.+.+.+.#',
  ],
  event: [
    '#########',
    '#.......#',
    '#.#####.#',
    '#.#...#.#',
    '#.#.#.#.#',
    '#.#...#.#',
    '#.#####.#',
    '#.......#',
    '#########',
  ],
  day: [
    '#...#...#',
    '.#.....#.',
    '...###...',
    '..#####..',
    '#.#####.#',
    '..#####..',
    '...###...',
    '.#.....#.',
    '#...#...#',
  ],
  rival: [
    '..###..',
    '.#####.',
    '.#.#.#.',
    '.#####.',
    '.#####.',
    '.#####.',
    '.#.#.#.',
  ],
  whale: [
    '..........+......',
    '.........+.+.....',
    '....#########....',
    '..#############.#',
    '.################',
    '###############.#',
    '.############....',
    '....######.......',
  ],
  moon: [
    '..####...',
    '.###.....',
    '###......',
    '###......',
    '###......',
    '.###.....',
    '..####...',
  ],
  swell: [
    '...##.......##....',
    '..####.....####...',
    '.######...######..',
    '########.########.',
    '##################',
  ],
  mark: [
    '#.#.#.#.#',
    '.........',
    '#########',
    '#########',
    '.........',
    '#.#.#.#.#',
  ],
};

export const DOT_IDS = Object.keys(PIX) as DotId[];

/** the bitmap's size in dots */
export function dotSize(id: DotId): { w: number; h: number } {
  const p = PIX[id];
  return { w: Math.max(...p.map((r) => r.length)), h: p.length };
}

/** every row of a picture is the same length, and it holds only '#', '+' and '.' */
export function dotValid(id: DotId): boolean {
  const p = PIX[id];
  return p.length > 0 && p.every((r) => r.length === p[0].length && /^[#+.]+$/.test(r));
}

/** The picture as an SVG string. One unit a dot; dots are drawn a little smaller than their cell. */
export function dotSvg(id: DotId, title = ''): string {
  const p = PIX[id] ?? PIX.place;
  const { w, h } = dotSize(id);
  let d = '';
  for (let y = 0; y < p.length; y++) for (let x = 0; x < p[y].length; x++) {
    const c = p[y][x];
    if (c === '#') d += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.4"/>`;
    else if (c === '+') d += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.22"/>`;
  }
  return `<svg class="ba-dots" data-dots="${id}" viewBox="0 0 ${w} ${h}" ${title ? `role="img" aria-label="${title.replace(/"/g, '&quot;')}"` : 'aria-hidden="true"'}>${d}</svg>`;
}

/** which picture stands for a craft, by id and then by kind */
export function dotForBody(id: string, kind: string): DotId {
  if ((PIX as Record<string, string[]>)[id]) return id as DotId;
  if (id === 'm33' || id === 's6b' || id === 'mc72' || kind === 'fly') return 'seaplane';
  if (kind === 'row') return 'rowboat';
  if (kind === 'bird') return 'murre';
  if (kind === 'swim') return 'dolphin';
  return 'body';
}

/** which picture stands for an entry of the log, by its kind (and a few by id) */
export function dotForEntry(kind: string, id = ''): DotId {
  if (id.startsWith('body:')) return dotForBody(id.slice(5), '');
  if (id === 'day:whale') return 'whale';
  if (id === 'day:moonlit') return 'moon';
  if (id === 'day:long-swell') return 'swell';
  switch (kind) {
    case 'place': return 'place';
    case 'creature': return 'creature';
    case 'skill': return 'skill';
    case 'passage': return 'passage';
    case 'event': return 'event';
    case 'day': return 'day';
    case 'rival': return 'rival';
    case 'body': return 'body';
    default: return 'mark';
  }
}

/** A strip of dots that thins out toward one end: the cover's own ornament, used as texture on
 *  the tide bar and down the side of the ending. Seeded, so it is the same on every draw. */
export function dotField(cols: number, rows: number, seed = 7): string {
  let s = seed >>> 0;
  const rnd = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let d = '';
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const density = 1 - y / rows;
    if (rnd() < density * density * 0.95 + 0.03) d += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="${rnd() < 0.25 ? 0.24 : 0.4}"/>`;
  }
  return `<svg class="ba-dots ba-dotfield" viewBox="0 0 ${cols} ${rows}" preserveAspectRatio="none" aria-hidden="true">${d}</svg>`;
}
