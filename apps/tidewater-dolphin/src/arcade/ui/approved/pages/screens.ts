// Paused, and the small pages (07 Glass): tidewater-design 087e3e8 `src/Screens.tsx` (PauseMenu, Info), in the game.
//
// Paused keeps the design's order: Resume; Controls, The log, Help, Settings; then, apart, Plan next outing and
// Finish session. Finish asks once. The Help steps are the lines each character's owner wrote for the game's help
// slot, one to a step; Breach says what the game's own Breach is and holds its best.

import type { ApprovedApp } from '../app';
import { action, link, row, el, hr, ico } from '../kit';
import type { IconName } from '../icons';
import { activity, clock, VIEW } from '../model';

const TOOLS: [page: 'Controls' | 'The log' | 'Help' | 'Settings', icon: IconName][] = [
  ['Controls', 'SlidersHorizontal'], ['The log', 'BookOpen'], ['Help', 'CircleHelp'], ['Settings', 'Settings2'],
];
/** what the design's own pages already reach: these of the game's bar actions need no row of their own */
const PLACED = new Set(['places', 'breach', 'finish']);

const item = (icon: IconName, name: string, onClick: () => void, cls = ''): HTMLButtonElement => {
  const b = el('button', `item ${cls}`.trim(), { type: 'button' }, ico(icon), el('span', '', { text: name }), ico('ChevronRight'));
  b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
  return b;
};

/** Screens.tsx `PauseMenu` */
export function pausePage(app: ApprovedApp): HTMLElement {
  const p = app.p, active = app.active;
  const who = app.body(active ? active.body : p.who().id);
  const section = el('section', 'pause', { 'data-surface': 'pause' });
  section.append(row('', el('h1', '', { text: 'Paused' }), action('Resume', { primary: true, onClick: () => app.resume(), attrs: { 'aria-label': 'Resume play' } })));
  section.append(row('pause-line',
    el('small', '', { text: active ? `${who.name} · ${clock(app.elapsed)} of ${active.minutes} min` : who.name }),
    // (the design's stand-in pressed "Simulate a body hold"; here the body itself does it, and the ring shows it coming)
    p.input() !== 2 ? el('small', 'hold-button', { text: 'Or raise both arms' }) : null,
  ));
  const nav = el('nav', 'items');
  for (const [name, icon] of TOOLS) nav.append(item(icon, name, () => app.go(name)));
  // anything else another part of the game has put on the menu keeps its place here
  for (const [id, a] of p.actions()) {
    if (PLACED.has(id) || a.visible === false) continue;
    const b = item('ChevronRight', a.label, () => { app.resume(); a.onPress(); });
    b.firstElementChild?.remove();
    if (a.pressed !== undefined) b.setAttribute('aria-pressed', String(a.pressed));
    nav.append(b);
  }
  section.append(nav, hr(), item('CalendarDays', 'Plan next outing', () => app.go('Today'), 'planner'));
  section.append(link(['Finish session', ico('ChevronRight')], () => app.go('Finish'), { className: 'finish' }));
  return el('main', 'center', {}, section);
}

/** Screens.tsx `Info`: Finish, Breach, Help; and the game's own three (the note before the camera, any plain card, credits) */
export function infoPage(app: ApprovedApp): HTMLElement {
  const p = app.p, page = app.page, active = app.active, card = app.card, env = app.env;
  const section = el('section', '', { role: 'dialog', 'aria-label': page, 'data-surface': 'info' });
  const back = (): HTMLButtonElement => action('Back', { navigation: 'back', onClick: () => app.back() });
  let title: string = page;

  if (page === 'Finish' && active) {
    const who = app.body(active.body), next = app.body(app.plan.body);
    title = `Finish ${activity(who)}?`;
    section.append(
      el('p', '', {}, el('strong', '', { text: who.name }), ` · ${clock(app.elapsed)} of ${active.minutes} min`),
      el('p', '', { text: next.id !== who.id ? `${next.name} will be ready on Today after the results.` : 'See your results and choose what to try next.' }),
      row('end', back(), action('Finish', { primary: true, purpose: 'finish', onClick: () => app.finish() })),
    );
  } else if (page === 'Breach') {
    const b = p.breach();
    const playing = !!active && app.body(active.body).id === 'dolphin';
    section.append(
      el('h2', '', { text: b && b.bestM > 0 ? `Best ${b.bestM.toFixed(1)} m of air` : 'One leap, measured' }),
      el('p', '', { text: `Ten seconds to find a rhythm, then a sprint and one leap, scored in metres of air. It needs deep water: the bay marks the way. At the keyboard, ${p.verb() ? 'tap Space, then hold C and let go' : 'hold Space, dive with W, then climb fast with S'}.` }),
    );
    const end = row('end', back());
    if (b && playing) end.append(action(b.active ? 'Stop' : 'Start', { pale: true, onClick: () => { const a = p.actions().find(([id]) => id === 'breach'); app.resume(); a?.[1].onPress(); } }));
    end.append(action('Controls', { primary: true, onClick: () => app.go('Controls', { help: 'dolphin' }) }));
    section.append(end);
  } else if (page === 'Help') {
    const h = p.help();
    const keys = p.input() === 2;
    const steps: [string, string][] = (keys && h.keys.length ? h.keys.map((k) => [k.keys || 'Keys', k.does] as [string, string]) : h.body.map((l) => [l.move, l.does] as [string, string]));
    if (!steps.length) steps.push([h.title || 'How to play', h.note || 'Lean the way you want to go. A keyboard always works beside it.']);
    const n = steps.length;
    const step = Math.min(n - 1, Math.max(0, app.viewState.step ?? 0));
    section.append(
      row('', el('h3', '', { text: steps[step][0] }), el('small', '', { text: `${step + 1} of ${n}` })),
      el('p', '', { text: steps[step][1] }),
      el('small', '', { text: `${h.title ? `${h.title} · ` : ''}${VIEW[p.input()]}` }),
      row('',
        n > 1 ? action(step === n - 1 ? 'Again' : 'Next', { pale: true, onClick: () => { app.viewState.step = (step + 1) % n; app.refresh(); } }) : null,
        link(['Controls ', ico('ChevronRight')], () => app.go('Controls', { help: p.who().id })),
      ),
      hr(),
      row('', link(['How you play ', ico('ChevronRight')], () => app.go('Input')), back()),
    );
  } else if (page === 'Notice') {
    // read once, before the camera is first asked for (the words are the game's own: ui/cards/plain.ts)
    title = 'Before you move';
    const ok = (card?.actions ?? []).find((a) => a.primary) ?? { id: 'ok', label: 'Ready' };
    section.append(
      el('h2', '', { text: 'Make a little room' }),
      el('p', '', {}, el('strong', '', { text: 'Two steps of clear floor' }), ' all round you, and nothing to trip on.'),
      el('p', '', {}, el('strong', '', { text: 'Stand back' }), ' until the camera can see your knees. Seated works too.'),
      el('p', '', {}, el('strong', '', { text: 'Go as gently as you like' }), ', and stop if anything hurts. The first minute is easy on purpose.'),
      row('end', action('Back', { navigation: 'back', onClick: () => env?.dismiss() }), action(ok.label, { primary: true, onClick: () => env?.act(ok.id, {}) })),
    );
  } else if (page === 'Credits') {
    section.classList.add('settings');
    section.append(el('p', 'muted', { text: 'Where a sound is listed, it says what it is: a recording of the thing itself, of a named relative, or an approximation.' }));
    for (const g of p.credits()) {
      section.append(el('h3', '', { text: g.title }));
      for (const r of g.rows) section.append(el('p', '', {}, el('strong', '', { text: r.kind ? `${r.what} (${r.kind})` : r.what }), el('small', '', { text: r.who })));
    }
    section.append(row('end', back()));
  } else {
    // a card of another owner's, drawn from its plain part (the contract of the card slot)
    const plain = card?.plain ?? { title: card?.kind ?? page };
    title = plain.title;
    if (plain.kicker) section.append(el('small', '', { text: plain.kicker }));
    if (plain.sub) section.append(el('p', '', { text: plain.sub }));
    if (plain.rows && plain.rows.length) section.append(el('div', 'stats', {}, ...plain.rows.map(([v, k]) => el('div', '', {}, el('h3', '', { text: v }), el('small', '', { text: k })))));
    for (const l of plain.lines ?? []) section.append(el('p', '', { text: l }));
    const acts = card?.actions && card.actions.length ? card.actions : [{ id: 'close', label: 'Close', primary: true }];
    const chief = acts.find((a) => a.primary) ?? acts[acts.length - 1];
    section.append(row('end', ...acts.map((a) => action(a.label, { primary: a === chief, pale: a !== chief, className: a.label.length > 9 ? 'wide-action' : '', onClick: () => env?.act(a.id, {}) }))));
  }
  section.prepend(el('h1', '', { text: title }));
  if (page === 'Notice' || page === 'Card') section.setAttribute('aria-label', title);
  return el('main', 'center', {}, section);
}
