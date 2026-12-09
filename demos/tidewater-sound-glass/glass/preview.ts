import './source/tokens.css';
import './source/glass.css';
import './preview.css';
import { h } from './source/dom';
import { todayCard } from './source/cards/today';
import { logCard } from './source/cards/log';
import { endingCard } from './source/cards/ending';
import { todayModel } from './source/logic/models';
import type { CardEnv, CardView } from './source/cards';

const date = new Date(2026, 11, 9, 10);
const dayKey = '2026-12-09';
const week = { activeSec: 4320, days: ['2026-12-07', '2026-12-08', dayKey], kept: true };
const views = ['Today', 'Log', 'Ending'] as const;
type View = typeof views[number];

export function mountGlass(host: HTMLElement): void {
  host.classList.add('studio-glass');
  const gallery = h('div', 'studio-glass-gallery ba-layer');
  const tabs = h('div', 'studio-glass-tabs ba-pill', { role: 'tablist', 'aria-label': 'Interface screens' });
  const panel = h('article', 'studio-glass-card ba-panel', { id: 'studio-glass-panel', role: 'tabpanel', tabindex: '0' });
  const message = h('p', 'studio-glass-message ba-pill', { role: 'status', hidden: true });
  let current: View = 'Today';
  let length = 'swim';
  let mood = 'steady';
  let activeCard: CardView | null = null;

  const say = (text: string): void => {
    message.textContent = text;
    message.hidden = false;
  };
  const env: CardEnv = {
    act(id, answers) {
      if (id === 'start') say(`Sample outing selected: ${length}, ${mood}.`);
      if (id === 'done') say(answers.felt || answers.effort ? 'Sample feedback recorded for this preview.' : 'Sample ending complete.');
    },
    dismiss() { select('Today'); },
  };

  const screens: Record<View, () => CardView> = {
    Today: () => todayCard({
      kind: 'today',
      data: {
        model: todayModel({
          now: date, dayKey, length, mood,
          data: {
            date: dayKey,
            conditions: { words: 'Clear water, a gentle swell' },
            log: { chapterName: 'The bay', found: 3, total: 8, nextLine: 'The lighthouse mark is close.' },
            tide: { weeks: 2, week },
          },
        }),
        bodyLive: false,
        camera: false,
        who: { id: 'dolphin', name: 'Dolphin', kind: 'swim' },
        canChoose: false,
        setLength(value: string) { length = value; },
        setMood(value: string) { mood = value; },
      },
    }, env),
    Log: () => logCard({
      kind: 'log',
      data: {
        view: {
          found: 3, total: 8, chapter: 1, nextLine: 'Follow the coastline past the kelp.',
          chapters: [{
            n: 1, name: 'The bay', open: true, found: 3, total: 8,
            entries: [
              { id: 'kelp', kind: 'place', name: 'Kelp Meadow', shape: 'A place', text: 'Kelp fronds below the surface.', found: dayKey },
              { id: 'wreck', kind: 'place', name: 'The Wreck', shape: 'A place', text: 'A quiet spot below the waves.', found: dayKey },
              { id: 'lighthouse', kind: 'place', name: 'The Lighthouse', shape: 'A place', text: 'The light above the bay.', found: dayKey },
              { id: 'next', kind: 'place', name: null, shape: 'Undiscovered', text: null, found: null },
            ],
          }],
        },
        pages: [{ title: 'Personal bests', rows: [['Highest breach', '3.2 m'], ['Longest swim', '620 m']] }],
      },
    }, env),
    Ending: () => endingCard({
      kind: 'ending',
      data: {
        now: date,
        summary: { activeSec: 324, playSec: 490, distanceM: { swim: 620 }, kicks: 93, bestBreachM: 3.2 },
        beats: { tide: { view: { weeks: 2, week } }, log: { found: [{ id: 'wreck', name: 'The Wreck', kind: 'place' }], nextLine: 'The lighthouse mark is close.' } },
      },
    }, env),
  };

  const buttons = views.map((screen) => h('button', 'ba-btn', {
    type: 'button', role: 'tab', id: `studio-glass-${screen.toLowerCase()}`, 'aria-controls': panel.id, text: screen,
  }));

  function select(screen: View): void {
    current = screen;
    activeCard?.dispose?.();
    activeCard = screens[screen]();
    panel.replaceChildren(activeCard.el);
    panel.setAttribute('aria-labelledby', `studio-glass-${screen.toLowerCase()}`);
    for (const [i, button] of buttons.entries()) {
      const selected = views[i] === screen;
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
    }
    message.hidden = true;
  }

  for (const [i, button] of buttons.entries()) {
    button.addEventListener('click', () => select(views[i]));
  }
  tabs.addEventListener('keydown', (event) => {
    const currentIndex = views.indexOf(current);
    const next = event.key === 'ArrowLeft' ? (currentIndex + views.length - 1) % views.length
      : event.key === 'ArrowRight' ? (currentIndex + 1) % views.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? views.length - 1 : -1;
    if (next < 0) return;
    event.preventDefault();
    select(views[next]);
    buttons[next].focus();
  });
  panel.addEventListener('keydown', (event) => {
    if (activeCard?.key?.(event)) event.preventDefault();
  });
  tabs.append(...buttons);
  gallery.append(tabs, panel, message);
  host.appendChild(gallery);
  select('Today');
}
