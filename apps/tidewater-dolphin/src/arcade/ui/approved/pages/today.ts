// Today, This week and the results of an outing (07 Glass): tidewater-design 087e3e8 `src/Today.tsx`, in the game.
//
// The structure, the class names and the order are that file's, so its stylesheets lay these out unchanged. What it
// showed from samples comes from the game here:
//   conditions        the bay's own hour, and 02's words for the day where 02 is in the build
//   How long, lively  the game's `settings.length` and `settings.mood` (the values 02's director reads)
//   the character     who the next outing will be: chosen here, become only when the outing is launched
//   discovery, Places the log and the places as the game holds them
//   This week         the week's active minutes, days and marks (core/Progress; 02's tide where it is in the build)
//   results           the ending the game itself computed (core/module.ts; 02's four beats where they are present)

import type { ApprovedApp } from '../app';
import type { TideModel, EndingDataLike } from '../../logic/models';
import { action, navButton, link, gear, dropdown, row, el, hr, ico } from '../kit';
import { liquid } from '../controls/liquid';
import { beacon, dolphinMark } from '../marks';
import { typeOf, activity, isCraft, clock, cap, VIEW } from '../model';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const list = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

/** Today.tsx `Week` */
export function weekPanel(app: ApprovedApp, tide: TideModel): HTMLElement {
  const minutes = tide.minutes;
  const next = tide.marks.find((m) => !m.reached) ?? null;
  const left = next ? Math.max(1, Math.ceil(next.minutes - minutes)) : 0;
  const running = tide.resting ? 'The tide is resting' : tide.kept ? `${tide.weeks} ${tide.weeks === 1 ? 'week' : 'weeks'} running` : 'A new week';
  const bar = el('div', 'milestones', { role: 'img', 'aria-label': `${minutes} of 150 minutes${next ? `, next milestone at ${next.minutes}` : ', every milestone reached'}` },
    el('i'), el('b'), el('b'), el('b'));
  // (menus.css draws the bar linear to 150 minutes, with its marks at 5, 75 and 150)
  (bar.firstElementChild as HTMLElement).style.width = `${Math.min(100, (minutes / 150) * 100).toFixed(2)}%`;
  const on = tide.days.map((d, i) => (d.on ? DAY_NAMES[i] : '')).filter(Boolean);
  const days = el('div', 'days', { role: 'img', 'aria-label': on.length ? `Active on ${list(on)}` : 'No active days yet this week' },
    ...tide.days.map((d) => el('span', d.on ? 'achieved' : '', { text: d.letter })));
  const sentence = el('p');
  if (next) {
    const what = next.id === 'kept' ? 'keeps the tide in.' : next.id === 'lighthouse' ? 'lights the lighthouse.' : 'reaches the harbour.';
    sentence.append('Another ', el('strong', '', { text: `${left} ${left === 1 ? 'minute' : 'minutes'}` }), ` ${what}`);
  } else sentence.append(el('strong', '', { text: 'The harbour.' }), ' Every mark of the week is reached.');
  return el('section', 'week', { 'data-surface': 'week' },
    row('', el('h2', '', { text: 'This week' }), link([el('span', '', { text: 'View log' }), ' ', ico('ChevronRight')], () => app.go('The log'))),
    row('beacon', beacon(), el('div', '', {}, el('h2', 'number', { text: String(minutes) }), el('strong', '', { text: minutes === 1 ? 'active minute' : 'active minutes' }), el('small', '', { text: running }))),
    bar,
    row('ticks', el('small', '', { text: '5 min' }), el('small', '', { text: '75' }), el('small', '', { text: '150' })),
    days,
    sentence,
    hr(),
    el('dl', 'facts', {},
      el('dt', '', { text: '5 min' }), el('dd', '', { text: 'The tide is in' }),
      el('dt', '', { text: '75 min' }), el('dd', '', { text: 'The lighthouse' }),
      el('dt', '', { text: '150 min' }), el('dd', '', { text: 'The harbour' })),
  );
}

/** Today.tsx `Today` */
export function todayPage(app: ApprovedApp): HTMLElement {
  const p = app.p, t = p.today(), plan = app.plan, active = app.active, from = app.from;
  const bodies = p.bodies();
  const who = app.body(plan.body);
  const input = p.input();
  const sky = p.conditions();
  const li = Math.max(0, t.lengths.findIndex((l) => l.id === plan.length));
  const mi = Math.max(0, t.moods.indexOf(plan.mood));
  const minutes = t.lengths[li]?.minutes ?? 10;
  const unchanged = !!active && active.body === plan.body && active.length === plan.length && active.mood === plan.mood;
  const browseAll = (): void => app.go('Bodies & craft', { tab: isCraft(who) ? 1 : 0 });
  const label = `${typeOf(who)} as ${who.name} for ${minutes} minutes`;

  const section = el('section', 'daily', { 'data-surface': 'today' });
  section.append(row('headline',
    el('h1', '', { text: 'Today' }),
    from ? action('Back', { navigation: 'back', onClick: () => app.back() }) : el('small', '', { text: VIEW[input] }),
    gear(() => app.go('Settings')),
  ));
  if (active) {
    section.append(el('p', 'paused-plan', {}, el('strong', '', { text: `${app.body(active.body).name} paused` }), ' ', el('span', '', { text: `· ${clock(app.elapsed)} of ${active.minutes} min` })));
  }
  section.append(row('weather', ico(sky.night ? 'Moon' : 'Sun'), el('div', '', {}, el('h2', '', { text: sky.title }), el('span', '', { text: sky.line }))));

  // How long: the three lengths with their minutes. Choosing one changes the plan and nothing else.
  section.append(app.keep('length', () => liquid({
    name: 'How long',
    options: t.lengths.map((l) => cap(l.id)),
    detail: t.lengths.map((l) => `${l.minutes} min`),
    value: li,
    onChange: (i: number) => { const l = app.p.today().lengths[i]; if (l) { app.p.setLength(l.id); app.refresh(); } },
  }), { value: li }).el);

  const pick = dropdown({
    title: 'Choose your character', value: who.name, options: bodies.map((b) => b.name), browseAll,
    choose: (name) => { const b = app.p.bodies().find((x) => x.name === name); if (b) { app.planBody(b.id); app.refresh(); } },
  });
  const go = unchanged
    ? action('Resume', { primary: true, onClick: () => app.resume() })
    : active
      ? action(`Finish ${activity(app.body(active.body))} to switch`, { primary: true, className: 'wide-action', onClick: () => app.launch() })
      : action(typeOf(who), { primary: true, onClick: () => app.launch(), attrs: { 'aria-label': label } });
  section.append(row('launch', link(['Browse all ', ico('ChevronRight')], browseAll, { className: 'browse' }), pick.el, go));

  section.append(hr(), row('', el('h3', '', { text: 'How lively' }), el('small', '', { text: 'Today’s current' })));
  section.append(app.keep('mood', () => liquid({
    name: 'How lively',
    options: t.moods.map(cap),
    value: mi,
    onChange: (i: number) => { const m = app.p.today().moods[i]; if (m) { app.p.setMood(m); app.refresh(); } },
  }), { value: mi }).el);

  // discovery: where the log stands, and the next thing in it
  const log = p.log();
  section.append(hr(), row('notice', ico('BookOpen'),
    el('div', '', {}, el('h3', '', { text: t.logLine || 'The log' }), el('small', '', { text: t.next || (log ? log.nextLine : '') })),
    action('Open', { pale: true, navigation: 'link', onClick: () => app.go('The log', { lists: [{ detail: true, direct: true, full: true }] }) }),
  ));

  const places = p.places();
  const links = el('nav', 'links');
  links.append(navButton([ico('MapPin'), `Places ${places.filter((x) => x.found).length}/${places.length}`], {
    className: 'link', onClick: () => app.go('The log', { tab: 1, lists: [{}, { detail: true, direct: true, index: app.lastPlace }] }),
  }));
  if (p.actions().some(([id]) => id === 'breach')) links.append(navButton([ico('Waves'), 'Breach'], { className: 'link', onClick: () => app.go('Breach') }));
  section.append(hr(), links);

  const footer = el('footer');
  footer.append(link(['How you play', from ? el('span', '', { text: ` · ${VIEW[input]}` }) : null, ' ', ico('ChevronRight')], () => app.go('Input', { help: plan.body }), { attrs: { 'data-return': 'Input' } }));
  if (p.ui.get('introduced') !== true && !active) footer.append(link(['Help ', ico('ChevronRight')], () => app.go('Help')));
  footer.append(link(['Controls ', ico('ChevronRight')], () => app.go('Controls')));
  section.append(footer);

  return el('main', 'spread', {}, section, weekPanel(app, t.tide));
}

/** Today.tsx `Question`: asked, never required. Unanswered until the player opens one. */
function question(app: ApprovedApp, key: 'feeling' | 'effort', label: string, options: string[]): HTMLElement {
  const value = app.reflection[key];
  const expanded = app.asked[key];
  const toggle = link([expanded ? 'Skip' : 'Answer', ico('ChevronRight')], () => {
    if (expanded) app.reflection[key] = -1;
    app.asked[key] = !expanded;
    app.refresh();
  }, { attrs: { 'aria-expanded': String(expanded), 'data-return': `${label} ${expanded ? 'Skip' : 'Answer'}` } });
  const q = el('div', 'question', {}, row('', el('h3', '', { text: label }), toggle));
  if (expanded) q.append(app.keep(`q:${key}`, () => liquid({ name: label, options, value, onChange: (i: number) => { app.reflection[key] = i; } }), { value }).el);
  return q;
}

/** Today.tsx `Summary`: the result of the outing just finished, from the ending the game computed */
export function summaryPage(app: ApprovedApp): HTMLElement {
  const p = app.p;
  const done = app.completed;
  const data = app.card && app.card.kind === 'ending' ? (app.card.data as EndingDataLike | undefined) ?? null : null;
  const m = data ? p.ending(data) : null;
  const who = app.body(done ? done.body : p.who().id);
  const kind = activity(who);
  const playSec = data?.beats?.did?.playSec ?? data?.summary?.playSec ?? done?.elapsedSec ?? 0;
  const planned = done ? done.minutes : 0;
  const early = data?.beats?.did?.finished === undefined ? (done ? done.elapsedSec < planned * 60 : true) : !data.beats.did.finished;
  const leaps = data?.summary?.breaches ?? 0;

  const section = el('section', 'daily summary', { 'data-surface': 'summary' });
  section.append(row('', el('h1', '', { text: `Today’s ${kind}` }), gear(() => app.go('Settings'))));
  section.append(row('headline result',
    el('div', '', {},
      el('h2', '', { text: m ? `${m.did.value} ${m.did.unit}` : who.name }),
      el('small', '', { text: `${m ? `of ${clock(playSec)} on the water · ` : ''}${early ? 'Finished early' : 'Time’s up'}` })),
    action('Done', { primary: true, purpose: 'complete', onClick: () => app.home() }),
  ));

  const stats: [string, string][] = m ? m.did.stats.map((s) => [s.value, s.label] as [string, string]) : [];
  if (leaps > 0 && !stats.some(([, k]) => /leap/.test(k))) stats.splice(Math.min(stats.length, 3), 0, [String(leaps), leaps === 1 ? 'leap' : 'leaps']);
  if (!stats.length && done) stats.push([clock(done.elapsedSec), 'elapsed'], [`${planned} min`, 'planned']);
  if (stats.length) section.append(el('div', 'stats', {}, ...stats.map(([v, k]) => el('div', '', {}, el('h3', '', { text: v }), el('small', '', { text: k })))));

  if (m && m.moment) {
    const art = el('div', 'jump-art');
    if (m.moment.image) art.append(el('img', 'apv-shot', { src: m.moment.image, alt: '' }));
    else art.append(dolphinMark(), ico('Waves'));
    section.append(hr(), row('best', art, el('div', '', {}, el('h2', '', { text: `${m.moment.value} ${m.moment.unit}` }), el('p', '', { text: /[.!?]$/.test(m.moment.what) ? m.moment.what : `${m.moment.what}.` }))));
  }

  // what the outing put in the log (marks and records said strongly, as the design does), and the way to read it
  const lines = m ? m.log.lines.slice(0, 4) : [];
  const told = el('div');
  if (lines.length) {
    lines.forEach((l, i) => { if (i) told.append(el('br')); told.append(l.kind === 'found' ? l.text : el('strong', '', { text: l.text })); });
  } else told.append(el('h3', '', { text: (m && m.log.nextLine) || 'Nothing new in the log this time' }), el('small', '', { text: 'From the log' }));
  section.append(hr(), row('notice', ico('Waypoints'), told, action('Read', { pale: true, onClick: () => app.go('The log', { lists: [{ detail: lines.length > 0, direct: true, full: true }] }) })));

  section.append(hr(), el('small', '', { text: 'Optional' }),
    question(app, 'feeling', 'How did that feel?', ['Bad', 'Meh', 'Fine', 'Good', 'Great']),
    question(app, 'effort', 'How hard was it?', ['Easy', 'Light', 'Some', 'Hard', 'Max']));

  // something to wear: 02's own offer, where there is one
  const look = data ? p.look(data) : null;
  if (look && look.options.length) {
    const open = app.viewState.outfit ?? false;
    const chosen = app.lookChoice;
    section.append(hr(), row('notice', ico('Anchor'),
      el('div', '', {}, el('h3', '', { text: look.title }), el('small', '', { text: chosen >= 0 ? look.options[chosen].name : 'Yours to choose' })),
      link([open ? 'Close' : 'Change', ico('ChevronRight')], () => { app.viewState.outfit = !open; app.refresh(); }, { attrs: { 'data-return': look.title } }),
    ));
    if (open) section.append(app.keep('look', () => liquid({
      name: look.title, options: look.options.map((o) => o.name), value: chosen,
      onChange: (i: number) => { const o = look.options[i]; if (o && look.choose(o.id)) { app.lookChoice = i; app.refresh(); } },
    }), { value: chosen }).el);
  }

  const last = (m && (m.next || m.log.nextLine)) || '';
  if (last) section.append(el('footer', '', {}, el('span', '', { text: last })));

  return el('main', 'spread', {}, section, weekPanel(app, m ? m.tide : p.tide()));
}
