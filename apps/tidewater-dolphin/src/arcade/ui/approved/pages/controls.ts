// Controls with the last leap beside it, and the two calibration pages (07 Glass): tidewater-design 087e3e8
// `src/Controls.tsx` and `src/Graph.tsx`, in the game.
//
// Layout is the design's: Controls on the right, the shorter leap panel lower and inward on the left, the water and
// the character open between them (style.css `.controls-layout`, `.leap`).
//
// The leap is the game's own. `Providers.leap()` gives the dolphin's measured height above the mean waterline
// through the last leap (ui/approved/leap.ts records it from the swim simulation's state as it runs), fourteen
// values 150 ms apart ending at the top of the leap, the same grid as the teaching guide. Where the game has no such
// trace (nothing leapt yet, another character, a build without the dolphin) the panel shows the guide alone and
// says so. The three meters are measurements of that same leap against the guide's own figures; the design's 79, 55
// and 86 per cent were pictures and are nowhere in this file.
//
// "Help for" only changes whose controls are being read. It never changes the character in the bay or the camera.

import type { ApprovedApp } from '../app';
import { action, navButton, link, close, dropdown, row, el, hr, ico } from '../kit';
import { liquid, liquidSwitch } from '../controls/liquid';
import { hubs } from '../controls/hubs';
import { dolphinMark } from '../marks';
import { typeOf, TARGET, METER_TARGET, VIEW, type Attempt } from '../model';

const ADVICE = ['Keeps you level and softens entry', 'Softens your landing', 'You control every angle'];
const NS = 'http://www.w3.org/2000/svg';
let graphId = 0;

/** Graph.tsx `path`: Catmull-Rom through evenly spaced observations. (It begins at the first observation: the
 *  guide's is the waterline; a measured leap begins where the dolphin was.) */
function path(series: number[], scale: number): string {
  let d = `M0 ${-scale * series[0] || 0}`;
  const dx = 306 / (series.length - 1);
  for (let i = 0; i < series.length - 1; i++) {
    const a = series[i - 1] ?? series[i], b = series[i], c = series[i + 1], e = series[i + 2] ?? c;
    d += ` C${(i + 1 / 3) * dx} ${-scale * (b + (c - a) / 6)} ${(i + 2 / 3) * dx} ${-scale * (c - (e - b) / 6)} ${(i + 1) * dx} ${-scale * c}`;
  }
  return d;
}

/** Graph.tsx `Graph` */
function graph(attempt: Attempt, guide: boolean, input: number, verb: boolean, toMoves: () => void): HTMLElement {
  const id = `apv-leap-${++graphId}`;
  const data = attempt.samples;
  const valid = !!data && data.length === TARGET.length && data.every(Number.isFinite);
  const series = valid ? (data as number[]) : [];
  const showGuide = guide || !valid;
  const scale = valid ? Math.min(58, 83 / Math.max(0.01, ...series), 67 / -Math.min(-0.01, ...series)) : 58;
  const low = valid ? Math.min(...series) : 0;
  const shallow = low > -0.85, keys = input === 2, seated = input === 1;
  const peak = valid ? Math.max(...series) : 0;
  const summary = valid
    ? `Solid cyan shows your dive to ${(-low).toFixed(2)} metres.${peak > 0 ? ` Peak ${peak.toFixed(2)} metres above water. ` : ' You stayed below the waterline. '}`
    : '';
  // (the design's words are 01's verb's; without it the dolphin dives and climbs by its nose: W and S, or a lean)
  const cue = verb ? (keys ? 'Hold C' : seated ? 'Hold low' : 'Hold squat') : keys ? 'Hold W' : 'Lean forward';
  const rise = verb ? (keys ? 'Release C' : 'Rise fast') : keys ? 'Climb with S' : 'Climb fast';

  const section = el('section', 'leap', { 'data-surface': 'leap' });
  const head = row('graph-head', dolphinMark(), el('div', '', {}, el('h2', '', { text: valid ? 'Last leap' : 'Leap guide' }), el('small', '', { text: keys ? 'Keyboard only' : `Camera · ${VIEW[input]}` })));
  if (attempt.tier) head.append(el('span', 'tier', {}, el('small', '', { text: 'Earned' }), el('strong', '', { text: attempt.tier })));
  section.append(head);

  let svg = `<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#00defc" stop-opacity=".21"/><stop offset="1" stop-color="#00cbeb" stop-opacity="0"/></linearGradient></defs><g transform="translate(0 92)">`;
  svg += '<path d="M-18 0H324" stroke="#5691b4" stroke-width=".9"/><path d="M-18 1H324" stroke="#ffffffd9"/>';
  if (showGuide) {
    svg += `<g class="glint"><path d="${path(TARGET, scale)}" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-dasharray="6 8"/>`
      + `<circle cx="${(306 * 5) / 13}" cy="${1.12 * scale}" fill="white" r="4"/><circle cx="306" cy="${-1.39 * scale}" fill="white" r="4"/></g>`;
  }
  if (valid) {
    const d = path(series, scale);
    svg += `<path d="${d}L306 80H0Z" fill="url(#${id})"/><path d="${d}" stroke="#20eeff" stroke-width="4.2" class="glint" fill="none" stroke-linecap="round"/>`
      + `<circle cx="${(306 * series.indexOf(low)) / 13}" cy="${-scale * low}" fill="white" r="4.4" stroke="#009bbd" stroke-width="2"/>`;
  }
  svg += '</g>';
  const plotSvg = document.createElementNS(NS, 'svg');
  plotSvg.setAttribute('viewBox', '0 0 306 193'); plotSvg.setAttribute('aria-hidden', 'true');
  plotSvg.innerHTML = svg;
  const plot = el('div', 'plot', {}, plotSvg);
  if (showGuide) {
    const r = el('b', 'rise', { text: rise });
    if (peak > 0.7) { r.style.top = '1%'; r.style.right = '34%'; }
    plot.append(r, el('b', 'hold', { text: cue }));
  }
  if (valid) plot.append(el('b', 'depth', { text: shallow ? (!verb ? 'Shallow dive' : keys ? 'Short hold' : seated ? 'Shallow dip' : 'Shallow squat') : 'Deep dive' }));
  const caption = el('figcaption');
  if (valid) caption.append(el('span', '', {}, el('i'), 'Your leap'));
  if (showGuide) caption.append(el('span', '', {}, el('i', 'dash'), 'Guide'));
  section.append(el('figure', '', { role: 'img', 'aria-label': `${summary}${showGuide ? 'Dashed white guide dips 1.12 metres then rises 1.39 metres. ' : ''}Height over 1.95 seconds.` }, plot, caption));

  const coach = el('p', '', { 'aria-live': 'polite' });
  if (valid) {
    if (shallow) coach.append(el('strong', '', { text: !verb ? 'Dive deeper' : keys ? 'Hold C longer' : seated ? 'Dip lower' : 'Squat deeper' }), ' before you rise.');
    else coach.append(el('strong', '', { text: 'Good depth.' }), ' Keep that rhythm.');
  } else coach.append(el('strong', '', { text: attempt.first ? 'First dive?' : 'No path recorded.' }), ` ${cue}, then ${rise.toLowerCase()}.`);
  section.append(hr(), coach, link(['↑ Back to moves'], toMoves, { className: 'graph-jump' }));
  return section;
}

/** Controls.tsx `Controls` */
export function controlsPage(app: ApprovedApp): HTMLElement {
  const p = app.p, active = app.active, plan = app.plan, vs = app.viewState;
  const bodies = p.bodies();
  const who = app.body(app.topic || active?.body || plan.body);
  const topic = who.id;
  const dolphin = topic === 'dolphin', fly = typeOf(who) === 'Fly', rowing = typeOf(who) === 'Row';
  const input = p.input();
  const keys = input === 2, seated = input === 1;
  const verb = p.verb();
  const moves: [string, string, string][] = dolphin
    ? verb
      ? [['Swim', 'Kick in rhythm', 'Tap Space'], ['Dive', keys ? 'Wind the coil' : seated ? 'Dip and hold' : 'Squat and hold', 'Hold C'], ['Burst', keys ? 'Spring up' : seated ? 'Sit up fast' : 'Stand up fast', 'Release C']]
      // Tidewater's own dolphin (01's verb is not in this build): the same three, by the keys and leans it really has
      : [['Swim', 'Kick in rhythm', 'Hold Space'], ['Dive', keys ? 'Nose down' : 'Lean forward', 'W'], ['Burst', keys ? 'Climb fast' : 'Lean back, fast', 'S']]
    : fly
      ? [['Aim', 'Click the view', 'Pointer'], ['Turn', keys ? 'Point to steer' : 'Lean sideways', ''], ['Release', 'Let go of aim', 'Esc']]
      : rowing
        ? [['Row', 'Pull in rhythm', ''], ['Turn', 'Lean sideways', ''], ['Glide', 'Rest your arms', '']]
        : [['Swim', 'Kick in rhythm', ''], ['Turn', 'Lean sideways', ''], ['Glide', 'Stay level', '']];
  // the last leap belongs to a dolphin outing under way; anything else reads the guide
  const first: Attempt = { samples: null, meters: [], tier: '', first: true };
  const attempt = active && active.body === 'dolphin' ? app.attempt : first;
  const tab = vs.tab ?? 0;
  const setTab = (i: number): void => { vs.tab = i; app.refresh(); };
  const jump = (to: 'controls' | 'leap'): void => {
    if (to === 'controls') vs.tab = 0;
    app.afterDraw = () => requestAnimationFrame(() => {
      const heading = app.el.querySelector<HTMLElement>(to === 'controls' ? '.controls h1' : '.leap h2');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      heading.closest('section')?.scrollIntoView({ block: 'start' });
    });
    app.refresh();
  };
  const tiny = window.matchMedia('(max-height:530px) and (max-width:939px)').matches;
  const generic = !dolphin;
  const guideOn = p.ui.get('guide') !== false;
  const current = active?.body ?? plan.body;

  const section = el('section', 'controls', { 'data-surface': 'controls' });
  const pick = dropdown({
    title: 'Help for', value: who.name, options: bodies.map((b) => b.name),
    choose: (name) => { const b = app.p.bodies().find((x) => x.name === name); if (b) { app.topic = b.id; app.viewState.tab = 0; app.refresh(); } },
  });
  section.append(row('control-title', el('h1', '', { text: 'Controls' }), pick.el, close(app.exitLabel, () => app.back())));
  if (topic !== current) section.append(el('p', 'context', { text: `Help only · ${active ? `${app.body(active.body).name} paused` : `Next outing with ${app.body(plan.body).name}`}` }));
  section.append(link([generic ? 'Technique' : attempt.samples ? 'Last leap' : 'Leap guide', ico('ArrowDown')], () => jump('leap'), { className: 'graph-jump' }));
  if (tiny) section.append(app.keep('tabs', () => hubs({ options: ['Moves', 'Setup'], selected: tab, onChange: setTab }), { selected: tab }).el);

  if (!tiny || tab === 1) {
    const assist = dolphin ? p.assist() : null;
    if (dolphin && assist) {
      const a = assist.get();
      section.append(row('assist', el('h3', '', { text: 'Assist' }), el('span', '', { text: ADVICE[a] ?? '' }),
        navButton(['Setup ', ico('ChevronRight')], { className: 'link', onClick: () => app.go('Input', { help: topic }), attrs: { 'aria-label': 'Set up movement and leap guide' } })));
      section.append(app.keep('assist', () => liquid({ name: 'Assist', options: assist.options, value: a, onChange: (i: number) => { app.p.assist()?.set(i); app.refresh(); } }), { value: a }).el);
    } else if (dolphin) {
      section.append(row('assist', el('h3', '', { text: 'Setup' }), el('span', '', { text: 'Movement and the leap guide' }),
        navButton(['Setup ', ico('ChevronRight')], { className: 'link', onClick: () => app.go('Input', { help: topic }), attrs: { 'aria-label': 'Set up movement and leap guide' } })));
    } else section.append(el('p', 'context', { text: fly ? 'Point to steer or lean with your shoulders.' : rowing ? 'Row with both arms. Lean into a turn.' : 'Settle into a steady kick, then glide.' }));
    section.append(hr());
    const guide = row('guide');
    if (dolphin) {
      if (attempt.samples) guide.append(el('div', '', {}, el('h3', '', { text: 'Leap guide' }), el('span', '', { text: 'Show target arc' })),
        app.keep('sw:guide', () => liquidSwitch({ name: 'Leap guide', value: guideOn, onChange: (v: boolean) => { app.p.ui.set('guide', v); app.refresh(); } }), { value: guideOn }).el);
      else guide.append(el('div', '', {}, el('h3', '', { text: keys ? 'Keyboard' : 'Camera' }), el('span', '', { text: keys ? 'Keys only' : VIEW[input] })));
    } else {
      const aim = fly ? p.mouseAim() : null;
      guide.append(el('h3', '', { text: fly ? 'Mouse aim' : 'Movement' }));
      if (fly && aim) guide.append(app.keep('sw:aim', () => liquidSwitch({ name: 'Mouse aim', value: aim.get(), onChange: (v: boolean) => { app.p.mouseAim()?.set(v); app.refresh(); } }), { value: aim.get() }).el);
      else guide.append(action(fly ? 'Flight setup' : VIEW[input], { pale: true, className: fly ? 'wide-action' : '', onClick: () => app.go(fly ? 'Flight' : 'Input', { help: topic }) }));
    }
    section.append(guide, hr());
  }

  if (!tiny || !tab) {
    const list = el('div', 'movements');
    moves.forEach(([name, instruction, key], i) => {
      const value = dolphin ? attempt.meters[i] : null;
      const move = el('div', 'move', {}, el('div', 'move-label', {}, el('h3', '', { text: name }), el('span', '', { text: instruction }), el('kbd', '', { text: key })));
      if (value !== null && value !== undefined && Number.isFinite(value)) {
        const v = Math.min(1, Math.max(0, value)), pct = Math.round(100 * v), target = Math.round(METER_TARGET * 100);
        const fill = el('i', v < METER_TARGET ? 'below' : '');
        fill.style.width = `${v * 100}%`;
        move.append(el('div', 'meter', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct, 'aria-label': `${name} · target ${target}%`, title: `${name} ${pct}% · target ${target}%` }, fill, el('b')));
      }
      list.append(move);
    });
    section.append(list);
    if (dolphin && !keys) section.append(hr(), el('dl', 'submoves', {}, el('dt', '', { text: 'Turn' }), el('dd', '', { text: 'Lean sideways' }), el('dt', '', { text: 'Clean entry' }), el('dd', '', { text: `${seated ? 'Sit upright' : 'Stand tall'} and still` })));
    if (dolphin && keys) section.append(el('p', '', { text: verb ? 'Steady kicks build from Ripple to Swell to Surge.' : 'Dive, then climb fast, to leave the water.' }));
  }
  if (!keys || fly) {
    const foot = row('foot');
    if (keys) foot.append(action('How you play', { pale: true, onClick: () => app.go('Input', { help: topic }) }), action('Flight setup', { onClick: () => app.go('Flight') }));
    else foot.append(
      fly ? action('Flight setup', { pale: true, onClick: () => app.go('Flight') }) : action('Stand tall', { pale: true, onClick: () => app.go('Stand tall'), attrs: { 'aria-label': 'Stand tall · take upright again' } }),
      action('Sea trial', { onClick: () => app.go('Sea trial'), attrs: { 'aria-label': 'Sea trial · measure your own movements' } }),
    );
    section.append(hr(), foot);
  }

  const main = el('main', 'controls-layout', {}, section);
  if (generic) {
    main.append(el('section', 'leap other', { 'data-surface': 'technique' },
      row('', ico(fly ? 'Plane' : rowing ? 'Sailboat' : 'Waves'), el('h2', '', { text: fly ? 'Bank and turn' : rowing ? 'Row in rhythm' : 'Find your rhythm' })),
      el('p', '', { text: fly ? 'Look toward your next turn. Click the picture to aim, then press Esc to release the pointer.' : rowing ? 'Reach forward, pull and let the boat glide between strokes.' : 'Start with small, even kicks. Lean your shoulders toward the next headland.' }),
      hr(),
      row('', el('strong', '', { text: who.name }), el('span', '', { text: VIEW[input] })),
      link([ico('ArrowUp'), ' Back to moves'], () => jump('controls'), { className: 'graph-jump' }),
    ));
  } else main.append(graph(attempt, guideOn, input, verb, () => jump('controls')));
  return main;
}

/** Controls.tsx `Calibration`: Stand tall is the body layer's own standing start, with its own progress; Sea trial
 *  is 01's, and runs in the bay. Nothing is counted down here that the game is not measuring. */
export function calibrationPage(app: ApprovedApp): HTMLElement {
  const p = app.p, trial = app.page === 'Sea trial';
  const seated = p.input() === 1;
  const section = el('section', '', { 'data-surface': 'calibration', role: 'dialog', 'aria-label': app.page });
  const back = (): HTMLButtonElement => action('Back', { navigation: 'back', onClick: () => app.back() });
  const cam = p.camera;

  if (trial) {
    const t = p.seaTrial();
    section.append(
      row('', el('h1', '', { text: 'Sea trial' }), ico('ScanLine')),
      el('p', 'muted', { text: t ? (cam.on() ? `Camera · ${VIEW[p.input()]}` : 'The camera is off') : 'Not in this build' }),
      el('h2', '', { 'aria-live': 'polite', text: t ? (t.active ? 'The trial is running' : seated ? 'Sit upright' : 'Stand tall and still') : 'The sea trial comes with the dolphin’s full verb' }),
      el('p', '', { text: t
        ? `Follow four cues for forty seconds in the bay: face it, kick, ${seated ? 'dip' : 'squat'} and reach. Everything after is judged against your own movement.`
        : 'It measures your own kick, squat and reach, and is not part of this build. Stand tall works now.' }),
    );
    const end = row('end', back());
    if (t && cam.on()) end.append(action('Start', { primary: true, onClick: () => { const now = app.p.seaTrial(); app.resume(); now?.start(); } }));
    else if (t) end.append(action('How you play', { primary: true, className: 'wide-action', onClick: () => app.go('Input') }));
    section.append(end);
    return el('main', 'center', {}, section);
  }

  const s = p.standTall();
  const began = app.calibration;
  const running = !!s && began !== null && s.calibrations === began.calibrations;
  const done = !!s && began !== null && s.calibrations > began.calibrations;
  section.append(
    row('', el('h1', '', { text: 'Stand tall' }), ico(done ? 'CheckCircle2' : 'ScanLine')),
    el('p', 'muted', { text: s ? `Camera · ${VIEW[p.input()]}` : 'The camera is off' }),
    el('h2', '', { 'aria-live': 'polite', text: done ? 'All set' : seated ? 'Sit upright' : 'Stand tall and still' }),
    el('p', '', { text: done ? 'Upright is taken from how you are now.' : running ? 'Hold steady while the camera takes it.' : s ? 'Reset the center if you seem to lean when you’re still.' : 'Stand tall needs the camera. Turn it on in How you play.' }),
  );
  if (running && s) {
    const bar = el('progress', '', { max: 1 });
    bar.value = s.progress;
    section.append(row('', bar, s.phase === 'finding' ? 'Step into view' : 'Hold'));
  }
  const end = row('end');
  if (!done) end.append(back());
  if (done) end.append(action('Again', { pale: true, onClick: () => { const now = app.p.standTall(); if (now) { app.calibration = { calibrations: now.calibrations }; now.start(); app.refresh(); } } }), action('Done', { primary: true, purpose: 'complete', onClick: () => { app.calibration = null; app.back(); } }));
  else if (!running && s) end.append(action('Ready', { primary: true, onClick: () => { const now = app.p.standTall(); if (now) { app.calibration = { calibrations: now.calibrations }; now.start(); app.refresh(); } } }));
  else if (!s) end.append(action('How you play', { primary: true, className: 'wide-action', onClick: () => app.go('Input') }));
  section.append(end);
  return el('main', 'center', {}, section);
}
