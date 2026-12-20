// The ending (07 Glass): four beats, the same every time, then two taps and one line.
//
//   1  what you did        active minutes, large; then distance, counts, places
//   2  the best moment     the postcard: a still with its number (02 takes it), or the number alone
//   3  the tide            the week's bar with the lighthouse and harbour marks, and the run of weeks
//   4  the log             what was found or earned, and the next thing, faintly
//
// The data is another owner's (Keel's session summary, 02's `beats`): logic/models.ts makes one
// model of either. Closed by the card's primary action: a pointer, Enter, or both arms raised.

import type { CardData } from '../../kernel/hud';
import { h, button } from '../dom';
import { esc, dayWords } from '../logic/format';
import { endingModel, type EndingDataLike } from '../logic/models';
import { dotSvg } from '../logic/dots';
import { tideBar, actionsRow, type ActionSpec } from '../parts';
import type { CardView, CardEnv } from '../cards';

const FELT = ['Bad', 'Meh', 'Fine', 'Good', 'Great'];
const EFFORT = ['Easy', 'Light', 'Some', 'Hard', 'Max'];
const LINE_ICON: Record<string, string> = { found: 'place', mark: 'mark', record: 'skill', chapter: 'day' };

export function endingCard(card: CardData, env: CardEnv): CardView {
  const d = (card.data ?? {}) as EndingDataLike;
  const m = endingModel(d);
  const got: Record<string, number | undefined> = {};
  const el = h('div', 'ba-ending');
  const now = d.now ?? new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const kicker = card.plain?.kicker ?? 'Out on the bay';

  const stats = m.did.stats.map((s) => `<div class="stat"><b class="num">${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('');
  const moment = m.moment
    ? `<figure class="beat moment${m.moment.image ? ' has-image' : ''}">
        ${m.moment.image ? `<img alt="" src="${esc(m.moment.image)}">` : `<div class="noimg">${dotSvg('dolphin')}</div>`}
        <figcaption><b class="num">${esc(m.moment.value)}<small>${esc(m.moment.unit)}</small></b><span>${esc(m.moment.what)}</span></figcaption>
      </figure>` : '';
  const lines = m.log.lines.map((l) => `<li class="k-${l.kind}">${dotSvg((LINE_ICON[l.kind] ?? 'mark') as never)}<span>${esc(l.text)}</span></li>`).join('');

  el.innerHTML = `
    <header class="top"><span class="ba-kicker">${esc(kicker)} · ${esc(dayWords(key))}</span></header>
    <div class="scroll">
    <div class="cols">
      <section class="col a">
        <div class="beat did">
          <h2 class="ba-title">${m.did.value ? `<b class="num">${esc(m.did.value)}</b> ` : ''}<span>${esc(m.did.unit)}</span></h2>
          <p class="sub">${esc(m.did.sub)}</p>
          ${stats ? `<div class="stats">${stats}</div>` : ''}
        </div>
        ${moment}
      </section>
      <section class="col b">
        <div class="beat tide"></div>
        <div class="beat log">
          ${lines ? `<ul class="lines">${lines}</ul>` : ''}
          ${m.log.nextLine ? `<p class="next">${esc(m.log.nextLine)}</p>` : ''}
        </div>
        <div class="looks"></div>
      </section>
    </div>
    <div class="ask">
      <div class="q" data-q="felt"><span>How did that feel?</span><div class="ba-seg wide" role="group" aria-label="How did that feel?">${FELT.map((t, i) => `<button type="button" data-v="${i + 1}" aria-pressed="false">${t}</button>`).join('')}</div></div>
      <div class="q" data-q="effort"><span>How hard was it?</span><div class="ba-seg wide" role="group" aria-label="How hard was it?">${EFFORT.map((t, i) => `<button type="button" data-v="${i + 1}" aria-pressed="false">${t}</button>`).join('')}</div></div>
    </div>
    ${m.next ? `<p class="coming">${esc(m.next)}</p>` : ''}
    </div>`;

  el.querySelector('.beat.tide')!.appendChild(tideBar(m.tide, { big: true }));

  // a look to choose at a new sea-legs level (02 supplies the choice; 12 Crew draws what it is)
  const choice = m.sealegs && m.sealegs.choice;
  if (choice && d.chooseLook) {
    const box = el.querySelector('.looks') as HTMLElement;
    box.appendChild(h('div', 'ba-kicker', { text: `Sea legs ${choice.level} · ${choice.title}` }));
    const seg = h('div', 'ba-seg wide');
    for (const o of choice.options) {
      seg.appendChild(button('', o.name, () => {
        if (d.chooseLook!(choice.level, o.id)) for (const b of Array.from(seg.querySelectorAll('button'))) b.setAttribute('aria-pressed', String(b.textContent === o.name));
      }, { 'aria-pressed': 'false' }));
    }
    box.appendChild(seg);
  }

  // the two taps
  const pick = (q: string, v: number): void => {
    got[q] = v;
    const grp = el.querySelector(`.q[data-q="${q}"]`)!;
    for (const b of Array.from(grp.querySelectorAll('button'))) b.setAttribute('aria-pressed', String(Number((b as HTMLElement).dataset.v) === v));
  };
  for (const grp of Array.from(el.querySelectorAll('.ask .q'))) {
    grp.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b) pick((grp as HTMLElement).dataset.q!, Number(b.dataset.v));
    });
  }

  const specs: ActionSpec[] = (card.actions && card.actions.length ? card.actions : [{ id: 'done', label: 'Done for now', primary: true }])
    .map((a) => ({ id: a.id, label: a.label, primary: a.primary }));
  if (!specs.some((s) => s.primary)) specs[specs.length - 1].primary = true;
  // (the ending waits three and a half seconds before both arms can close it: 02's own figure)
  const acts = actionsRow(specs, (id) => env.act(id, got), { readS: 3.5, holdS: 0.8, hint: 'or raise both arms to close' });
  el.appendChild(acts.el);

  return {
    el, layout: 'card', wide: true, label: 'The ending',
    frame: (dt, arms) => acts.frame(dt, arms),
    // 1 to 5 answers the first question that has no answer yet (the two taps without a mouse)
    key(e) {
      if (e.key >= '1' && e.key <= '5') { pick(got.felt === undefined ? 'felt' : 'effort', Number(e.key)); return true; }
      return false;
    },
    primary: () => acts.primary,
  };
}
