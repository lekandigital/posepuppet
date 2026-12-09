// Cards drawn from plain data (07 Glass): any card another owner shows that has no drawing of its
// own here (the contract: "a card of a kind the renderer does not know is drawn from its `plain`
// part"), and the interface's own two small ones: the notice read once before moving, and credits.

import type { CardData } from '../../kernel/hud';
import { h } from '../dom';
import { esc } from '../logic/format';
import { figureSvg } from '../logic/figure';
import { actionsRow, type ActionSpec } from '../parts';
import type { CardView, CardEnv } from '../cards';

export function plainCard(card: CardData, env: CardEnv): CardView {
  const p = card.plain ?? { title: card.kind };
  const el = h('div', 'ba-plain');
  el.innerHTML = `
    <header class="top">
      ${p.kicker ? `<span class="ba-kicker">${esc(p.kicker)}</span>` : ''}
      <h2 class="ba-title">${esc(p.title)}</h2>
      ${p.sub ? `<p class="sub">${esc(p.sub)}</p>` : ''}
    </header>
    ${p.rows && p.rows.length ? `<div class="stats">${p.rows.map(([v, l]) => `<div class="stat"><b class="num">${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
    ${p.lines && p.lines.length ? `<ul class="lines">${p.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}`;
  const specs: ActionSpec[] = (card.actions && card.actions.length ? card.actions : [{ id: 'close', label: 'Close', primary: true }]).map((a) => ({ id: a.id, label: a.label, primary: a.primary }));
  if (!specs.some((s) => s.primary)) specs[specs.length - 1].primary = true;
  const acts = actionsRow(specs, (id) => env.act(id, {}));
  el.appendChild(acts.el);
  return { el, layout: 'card', label: p.title, frame: (dt, arms) => acts.frame(dt, arms), primary: () => acts.primary };
}

/** Read once, before the camera is first asked for. Five seconds to read; three things; no promise
 *  about what moving will do for anyone. */
export function noticeCard(_card: CardData, env: CardEnv): CardView {
  const el = h('div', 'ba-notice');
  el.innerHTML = `
    <header class="top"><span class="ba-kicker">Before you move</span><h2 class="ba-title">Make a little room</h2></header>
    <ul class="three">
      <li>${figureSvg('arms-out')}<span><b>Two steps of clear floor</b> all round you, and nothing to trip on.</span></li>
      <li>${figureSvg('step-back')}<span><b>Stand back</b> until the camera can see your knees. Seated works too.</span></li>
      <li>${figureSvg('rest')}<span><b>Go as gently as you like</b>, and stop if anything hurts. The first minute is easy on purpose.</span></li>
    </ul>`;
  const acts = actionsRow([{ id: 'ok', label: 'Ready', primary: true }], (id) => env.act(id, {}), { big: true });
  el.appendChild(acts.el);
  return { el, layout: 'card', label: 'Before you move', frame: (dt) => acts.frame(dt, null), primary: () => acts.primary };
}

export interface CreditsData {
  /** groups of credit lines; a sound's line carries its kind (authentic, related, approximation) */
  groups: { title: string; rows: { what: string; who: string; kind?: string }[] }[];
}

export function creditsCard(card: CardData, env: CardEnv): CardView {
  const d = (card.data ?? { groups: [] }) as CreditsData;
  const el = h('div', 'ba-credits');
  el.innerHTML = `
    <header class="top"><span class="ba-kicker">Credits</span><h2 class="ba-title">Who made what</h2>
      <p class="sub">Where a sound is listed, it says what it is: a recording of the thing itself, of a named relative, or an approximation.</p></header>
    <div class="body">${d.groups.map((g) => `
      <section class="page"><h3>${esc(g.title)}</h3><ul>${g.rows.map((r) => `<li><span>${esc(r.what)}${r.kind ? ` <i class="kind k-${esc(r.kind)}">${esc(r.kind)}</i>` : ''}</span><b>${esc(r.who)}</b></li>`).join('')}</ul></section>`).join('')}
    </div>`;
  const acts = actionsRow([{ id: 'close', label: 'Close', primary: true }], () => env.dismiss());
  el.appendChild(acts.el);
  return { el, layout: 'card', wide: true, label: 'Credits', frame: (dt, arms) => acts.frame(dt, arms), primary: () => acts.primary };
}
