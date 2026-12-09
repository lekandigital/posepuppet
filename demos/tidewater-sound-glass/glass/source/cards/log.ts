// The log and field guide (07 Glass): chapters, entries found and unfound as shapes, places,
// marks, rivals, bay records, and a small chart of the bay with its depth.
//
// With 02 in the build the chapters are its LogView; at the Keel tag the log is the eight places
// (logic/models.ts makes one model of either). An unfound entry is a picture in dots, faint, with
// what kind of thing it is: there is always something ahead, and nothing here is a demand. A
// chapter that has not opened says what it brings, never what it costs.

import type { CardData } from '../../kernel/hud';
import { h } from '../dom';
import { esc } from '../logic/format';
import { logModel, type GuideDataLike, type LogModel, type LogViewLike } from '../logic/models';
import { dotSvg, dotForEntry } from '../logic/dots';
import { actionsRow } from '../parts';
import type { CardView, CardEnv } from '../cards';

export interface BayChart {
  /** depth in metres at each cell, row by row from the north-west: positive is water, 0 or less is land */
  cols: number; rows: number; depth: number[];
  /** places to mark: 0..1 across and down, found or not */
  places: { u: number; v: number; found: boolean; name: string }[];
  /** where the player is, 0..1 across and down */
  you?: { u: number; v: number } | null;
}

export interface LogCardData {
  view?: LogViewLike | null;
  guide?: GuideDataLike | null;
  pages?: { title: string; rows: [string, string][] }[];
  chart?: BayChart | null;
}

/** the bay in dots: the deeper the water, the larger the dot; land is left empty with a shore line of small dots */
export function chartSvg(c: BayChart): string {
  let d = '';
  const max = Math.max(1, ...c.depth);
  for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.cols; x++) {
    const v = c.depth[y * c.cols + x];
    if (v <= 0) {
      // a shore dot where land touches water
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < c.cols && yy < c.rows && c.depth[yy * c.cols + xx] > 0; });
      if (n) d += `<circle class="shore" cx="${x + 0.5}" cy="${y + 0.5}" r="0.14"/>`;
      continue;
    }
    const r = 0.12 + 0.34 * Math.sqrt(Math.min(1, v / max));
    d += `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="${r.toFixed(2)}"/>`;
  }
  const marks = c.places.map((p) => `<g class="pl${p.found ? ' on' : ''}" transform="translate(${(p.u * c.cols).toFixed(2)} ${(p.v * c.rows).toFixed(2)})"><circle r="0.95"/>${p.found ? `<title>${esc(p.name)}</title>` : ''}</g>`).join('');
  const you = c.you ? `<g class="you" transform="translate(${(c.you.u * c.cols).toFixed(2)} ${(c.you.v * c.rows).toFixed(2)})"><circle r="1.5"/><circle class="c" r="0.6"/></g>` : '';
  return `<svg class="ba-chart" viewBox="0 0 ${c.cols} ${c.rows}" role="img" aria-label="A chart of the bay: larger dots are deeper water">${d}${marks}${you}</svg>`;
}

function entriesHtml(m: LogModel): string {
  return m.chapters.map((c) => {
    if (!c.open) {
      return `<section class="chapter closed"><h3><span class="n num">${c.n}</span>${esc(c.name)}</h3><p class="brings">${c.brings ? `Brings ${esc(c.brings)}.` : 'Still ahead.'}</p></section>`;
    }
    const cells = c.entries.map((e) => {
      const pic = dotSvg(dotForEntry(e.kind, e.id));
      return e.name
        ? `<div class="entry found" title="${esc(e.text ?? '')}">${pic}<b>${esc(e.name)}</b>${e.text ? `<span>${esc(e.text)}</span>` : ''}</div>`
        : `<div class="entry">${pic}<b>${esc(e.shape)}</b></div>`;
    }).join('');
    return `<section class="chapter"><h3>${m.chapters.length > 1 ? `<span class="n num">${c.n}</span>` : ''}${esc(c.name)}<em class="num">${c.found} of ${c.total}</em></h3><div class="entries">${cells}</div></section>`;
  }).join('');
}

export function logCard(card: CardData, env: CardEnv): CardView {
  const d = (card.data ?? {}) as LogCardData;
  const m = logModel({ view: d.view, guide: d.guide ?? (card.kind === 'guide' ? (card.data as GuideDataLike) : null), pages: d.pages });
  const el = h('div', 'ba-log');
  const pages = m.pages.map((p) => `
    <section class="page"><h3>${esc(p.title)}</h3><ul>${p.rows.map(([a, b]) => `<li><span>${esc(a)}</span><b class="num">${esc(b)}</b></li>`).join('')}</ul></section>`).join('');
  el.innerHTML = `
    <header class="top">
      <span class="ba-kicker">The log</span>
      <h2 class="ba-title"><b class="num">${m.found}</b> of ${m.total} found</h2>
      <p class="sub">${esc(m.nextLine || 'The bay notices where you go.')}</p>
    </header>
    <div class="body">
      ${d.chart ? `<section class="chartbox"><h3>The bay</h3>${chartSvg(d.chart)}<p class="key"><i class="s"></i>shallow<i class="d"></i>deep<i class="p"></i>found</p></section>` : ''}
      ${entriesHtml(m)}
      ${pages}
    </div>`;
  const acts = actionsRow([{ id: 'close', label: 'Back to the bay', primary: true }], () => env.dismiss(), { hint: 'or raise both arms to close' });
  el.appendChild(acts.el);
  return { el, layout: 'card', wide: true, label: 'The log', frame: (dt, arms) => acts.frame(dt, arms), primary: () => acts.primary };
}
