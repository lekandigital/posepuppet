// The approved design's two drawn marks (tidewater-design 087e3e8): the dolphin of src/Graph.tsx and the dotted
// lighthouse of src/Today.tsx, with their own geometry.

const NS = 'http://www.w3.org/2000/svg';
const svg = (attrs: Record<string, string>, inner: string): SVGSVGElement => {
  const s = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  s.innerHTML = inner;
  return s;
};

/** Graph.tsx `DolphinMark` */
export const dolphinMark = (): SVGSVGElement => svg({ class: 'dolphin-mark', viewBox: '0 0 52 44', width: '45', height: '40', 'aria-hidden': 'true' },
  '<path fill="currentColor" d="M5 34Q6 18 18 11Q20 8 15 4Q21 2 26 8Q38 4 45 13L44 15L51 17Q51 20 44 20Q34 19 29 19Q27 24 20 26L23 20Q14 24 8 34Q15 34 17 41L6 37L1 43Q0 36 5 34Z"/><circle cx="39" cy="13" r="1.45" fill="white"/>');

/** Today.tsx `Beacon`: the lighthouse in dots */
export function beacon(): SVGSVGElement {
  const rows = [0, 2, 3, 1, 1, 2, 2, 3, 4];
  let dots = '';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    if (Math.abs(x - 4) > rows[y]) continue;
    dots += `<circle cx="${31 + 6.8 * (x - 4)}" cy="${8 + 7.6 * y}" r="2.55" opacity="${y === 2 || y === 3 ? 1 : 0.82}"/>`;
  }
  return svg({ width: '62', height: '76', viewBox: '0 0 62 76', fill: 'currentColor', 'aria-hidden': 'true' }, dots);
}
