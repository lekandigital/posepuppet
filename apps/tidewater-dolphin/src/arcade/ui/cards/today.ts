// The Today screen (07 Glass): what a player sees on opening. The bay goes on behind it.
//
// It leads with the week's tide, part full, then says a few words about the day and the next thing
// in the log, offers a length and a mood, and has ONE Start. It is not a set-up screen: nothing
// here has to be answered, the camera is asked for only by the button that says so, and the
// keyboard path is one press away. When a body is already in view, Start is confirmed by raising
// both arms.

import type { CardData } from '../../kernel/hud';
import { h, icon } from '../dom';
import { esc, dayWords } from '../logic/format';
import type { TodayModel } from '../logic/models';
import { dotSvg, dotForBody } from '../logic/dots';
import { tideBar, actionsRow, segmented, type ActionSpec } from '../parts';
import type { CardView, CardEnv } from '../cards';

export interface TodayCardData {
  model: TodayModel;
  /** a body is already playing (injected, or the camera is on and has found the player) */
  bodyLive: boolean;
  /** the camera may be offered (false in automated runs) */
  camera: boolean;
  /** who the player is now, for the "be something else" line */
  who: { id: string; name: string; kind: string };
  /** more than one body can be chosen */
  canChoose: boolean;
  setLength(id: string): void;
  setMood(id: string): void;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function todayCard(card: CardData, env: CardEnv): CardView {
  const d = card.data as TodayCardData;
  const m = d.model;
  const el = h('div', 'ba-today-in');
  const title = m.welcomeBack ? 'Good to see you' : m.first ? 'The bay is yours' : m.hasCurrent ? 'Today\'s current' : 'The bay';
  const sub = [m.conditions, m.coming].filter(Boolean).join(' · ');
  el.innerHTML = `
    <header>
      <span class="ba-kicker">${esc(dayWords(m.date))}</span>
      <h2 class="ba-title">${esc(title)}</h2>
      ${sub ? `<p class="sub">${esc(sub)}</p>` : ''}
    </header>
    <div class="tide"></div>
    ${m.next || m.logLine ? `<p class="next">${dotSvg('place')}<span>${m.logLine ? `<b>${esc(m.logLine)}.</b> ` : ''}${esc(m.next)}</span></p>` : ''}
    <div class="choose"></div>
    <div class="who"></div>`;
  el.querySelector('.tide')!.appendChild(tideBar(m.tide, { big: true, days: true, words: true }));

  const choose = el.querySelector('.choose') as HTMLElement;
  if (m.hasCurrent) {
    let length = m.length, mood = m.mood;
    const len = h('div', 'pick', {}, h('span', 'ba-kicker', { text: 'How long' }),
      segmented(m.lengths.map((l) => ({ value: l.id, label: cap(l.id), sub: `${l.minutes} min` })), () => length, (v) => { length = v; d.setLength(v); }, { label: 'How long' }));
    const md = h('div', 'pick', {}, h('span', 'ba-kicker', { text: 'How lively' }),
      segmented(m.moods.map((x) => ({ value: x, label: cap(x) })), () => mood, (v) => { mood = v; d.setMood(v); }, { label: 'How lively' }));
    choose.append(len, md);
    if (m.offer && m.offer !== m.mood) choose.appendChild(h('p', 'offer', { text: `The last few went well. ${cap(m.offer)} is there if you want it.` }));
  }

  if (d.canChoose) {
    const who = el.querySelector('.who') as HTMLElement;
    const b = h('button', 'ba-btn quiet who-btn', { type: 'button', html: `${dotSvg(dotForBody(d.who.id, d.who.kind))}<span>You are the ${esc(d.who.name.toLowerCase())}. Be something else</span>` });
    b.addEventListener('click', (e) => { e.stopPropagation(); env.act('bodies', {}); });
    who.appendChild(b);
  }

  // ONE Start. With no body in view it is the camera's button, and the keyboard path sits beside it.
  const specs: ActionSpec[] = d.bodyLive || !d.camera
    ? [{ id: 'start', label: m.hasCurrent ? 'Start' : 'Swim', primary: true, icon: 'play' }]
    : [{ id: 'keyboard', label: 'Play with the keyboard', quiet: true }, { id: 'camera', label: 'Play with your body', primary: true, icon: 'camera' }];
  const acts = actionsRow(specs, (id) => env.act(id, {}), { big: true, readS: 1.6, hint: 'or raise both arms to start' });
  el.appendChild(acts.el);
  if (!d.bodyLive && d.camera) el.appendChild(h('p', 'privacy', { html: `${icon('camera')}<span>The camera's picture is read in this browser and never leaves it. Nothing is recorded or sent.</span>` }));

  return {
    el, layout: 'today', label: 'Today',
    frame: (dt, arms) => acts.frame(dt, d.bodyLive ? arms : null),
    primary: () => acts.primary,
  };
}
