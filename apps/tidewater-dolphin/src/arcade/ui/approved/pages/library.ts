// Bodies & craft, and The log (07 Glass): tidewater-design 087e3e8 `src/Library.tsx`, in the game.
//
// One list and one detail, as there. Looking at a row previews it; only Choose changes who the next outing is with,
// and nothing here changes who the player is in the bay now. Find opens when it is asked for. Each list keeps its
// own filter, row, and scroll (in the route's view state), so coming back from a detail or from another page puts
// them back.
//
// The characters are the game's (the dolphin and every craft at the float that is open to the player); the log's
// entries and the places are the game's log (02's chapters where 02 is in the build; the eight places otherwise).

import type { ApprovedApp } from '../app';
import { action, navButton, link, row, el, hr, ico } from '../kit';
import type { IconName } from '../icons';
import { hubs } from '../controls/hubs';
import { dolphinMark } from '../marks';
import { typeOf, isCraft, type ListState, type Body } from '../model';

interface Entry { key: string; name: string; text: string; more: string; rows?: [string, string][]; found: boolean; body?: Body }

/** Library.tsx `Library` */
export function libraryPage(app: ApprovedApp): HTMLElement {
  const p = app.p, vs = app.viewState;
  const log = app.page === 'The log';
  const tab = Math.min(1, Math.max(0, vs.tab ?? 0));
  const places = log && tab === 1;
  const groups = log ? ['Stories', 'Places'] : ['Animals', 'Aircraft and boats'];
  const plan = app.plan;

  let list: Entry[];
  if (!log) list = p.bodies().filter((b) => isCraft(b) === (tab === 1)).map((b) => ({ key: b.id, name: b.name, text: b.line, more: '', found: true, body: b }));
  else if (places) list = p.places().map((x, i) => ({ key: `place:${i}`, name: x.found ? x.name : 'A place not yet found', text: x.found ? x.text : 'Somewhere around the bay. It is written here when you find it.', more: '', found: x.found }));
  else list = p.stories().map((x, i) => ({ key: `story:${i}`, name: x.name, text: x.text, more: x.more, rows: x.rows, found: x.found }));

  const lists: ListState[] = vs.lists ?? (vs.lists = [{}, {}]);
  while (lists.length < 2) lists.push({});
  const state = lists[tab] ?? {};
  const change = (patch: Partial<ListState>): void => { lists[tab] = { ...state, ...patch }; vs.lists = lists; app.refresh(); };
  const search = state.search ?? false, query = state.query ?? '', full = state.full ?? false;
  const q = query.trim().toLowerCase();
  const matches = list.filter((e) => e.name.toLowerCase().includes(q));
  const initial = places ? list[app.lastPlace] : log ? list.find((e) => e.found) ?? list[0] : list.find((e) => e.key === plan.body);
  const index = state.index ?? Math.max(0, initial ? matches.indexOf(initial) : 0);
  const item = matches[index] ?? matches[0];
  const compact = window.innerWidth <= 939;
  const detailOnly = !!(compact && state.detail && item);
  const scroller = app.el;

  const dismiss = (): void => { app.afterDraw = () => app.el.querySelector<HTMLElement>('.finder .link')?.focus({ preventScroll: true }); change({ search: false }); };
  const toList = (): void => {
    if (!detailOnly || state.direct) { app.back(); return; }
    const top = state.scroll ?? 0;
    app.afterDraw = () => {
      scroller.scrollTop = top;
      const r = app.el.querySelector<HTMLElement>('.item[aria-pressed=true]');
      r?.focus({ preventScroll: true }); r?.scrollIntoView({ block: 'nearest' });
    };
    change({ detail: false, full: false, search: false });
  };
  const select = (i: number): void => {
    if (places) app.lastPlace = Math.max(0, list.indexOf(matches[i]));
    if (compact && !detailOnly) app.afterDraw = () => { scroller.scrollTop = 0; app.el.querySelector<HTMLElement>('.detail h2')?.focus({ preventScroll: true }); };
    change({ index: i, detail: compact, direct: !!state.direct && detailOnly, search: false, full: false, scroll: detailOnly ? state.scroll : scroller.scrollTop });
  };
  // (Library.tsx's own Esc: Find is put away first; on a narrow page a detail goes back to its list)
  app.onEscape = () => {
    if (search && !detailOnly) { dismiss(); return true; }
    if (detailOnly) { toList(); return true; }
    return false;
  };
  const icon = (e: Entry): Node => {
    if (places) return ico('MapPin');
    if (log) return ico('BookOpen');
    if (e.body && e.body.id === 'dolphin') return dolphinMark();
    const t: IconName = e.body && typeOf(e.body) === 'Fly' ? 'Plane' : e.body && typeOf(e.body) === 'Row' ? 'Anchor' : 'Waves';
    return ico(t);
  };
  const found = list.filter((e) => e.found).length;
  const count = places ? `${found} of ${list.length} explored` : `${found} of ${list.length} found`;

  const main = el('main', 'spread library');

  if (!detailOnly) {
    const cat = el('section', 'catalogue', { 'data-surface': 'library' });
    cat.append(row('headline', el('h1', '', { text: log ? 'The log' : 'Bodies & craft' }), action('Back', { navigation: 'back', onClick: () => app.back() })));
    cat.append(app.keep('tabs', () => hubs({ options: groups, selected: tab, onChange: (i: number) => { app.viewState.tab = i; app.refresh(); } }), { selected: tab }).el);
    if (log) {
      const tide = p.tide();
      // (the record keeps which days were active and the week's total, not minutes for each day: a bar says "active")
      const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
      const on = tide.days.map((d, i) => (d.on ? names[i] : '')).filter(Boolean);
      const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      chart.setAttribute('class', 'log-chart'); chart.setAttribute('viewBox', '0 0 224 74'); chart.setAttribute('role', 'img');
      chart.setAttribute('aria-label', on.length ? `Active this week on ${on.join(', ')}.` : 'No active days yet this week.');
      chart.innerHTML = tide.days.map((d, i) => `<g><rect x="${i * 32 + 7}" y="${d.on ? 14 : 50}" width="18" height="${d.on ? 39 : 3}" rx="5" fill="${d.on ? '#00aace' : '#7293ae'}"/><text font-size="14" x="${i * 32 + 16}" y="71" text-anchor="middle" fill="currentColor">${d.letter}</text></g>`).join('');
      cat.append(row('weekly-activity', el('div', '', {}, el('h3', '', { text: 'This week' }), el('small', '', { text: `${tide.minutes} active ${tide.minutes === 1 ? 'minute' : 'minutes'}` })), chart));
    }
    const openBay = p.gear().some((s) => s.controls.some((c) => c.id === 'openBay' && c.kind === 'switch' && c.get()));
    const findButton = link([ico('Search'), ' Find'], () => (search ? dismiss() : change({ search: true })), { attrs: { 'aria-expanded': String(search), 'data-return': 'Find' } });
    cat.append(row('finder', el('span', 'muted', { text: log ? count : tab === 0 ? 'Choose a body' : openBay ? 'All craft at the float' : 'Choose a craft' }), findButton));
    if (search) {
      // (the field is kept across the redraw that each letter causes, so the caret stays where it is)
      const field = app.keep(`find:${tab}`, () => {
        const input = el('input', '', { type: 'search', 'aria-label': `Find in ${groups[tab]}`, maxlength: 64 });
        input.value = query;
        input.addEventListener('input', () => {
          const ls = app.viewState.lists ?? (app.viewState.lists = [{}, {}]);
          ls[tab] = { ...(ls[tab] ?? {}), query: input.value, index: 0, full: false, detail: false };
          app.refresh();
        });
        queueMicrotask(() => input.focus({ preventScroll: true }));
        return { el: input, update: () => {}, destroy: () => {} };
      }, {});
      const form = el('form', 'find', { role: 'search' }, field.el, navButton([ico('X')], { attrs: { 'aria-label': 'Dismiss search', type: 'submit' } }));
      // (this element outlives a redraw, so it asks the page as it stands now: Esc and Enter both put Find away)
      form.addEventListener('submit', (e) => { e.preventDefault(); app.onEscape?.(); });
      cat.append(form);
    } else if (query) {
      cat.append(row('filter', el('span', '', { text: `Showing “${query}”` }), link(['Clear'], () => {
        app.afterDraw = () => app.el.querySelector<HTMLElement>('.finder .link')?.focus({ preventScroll: true });
        change({ query: '', index: undefined, full: false, detail: false });
      })));
    }
    const items = el('div', 'items');
    matches.forEach((e, i) => {
      const b = el('button', 'item', { type: 'button', 'aria-pressed': String(item === e) }, icon(e), el('span', '', { text: e.name }),
        !log && e.key === plan.body ? ico('Check', { label: 'Chosen' }) : null, ico('ChevronRight'));
      b.addEventListener('click', (ev) => { ev.stopPropagation(); select(i); });
      items.append(b);
    });
    if (!matches.length) items.append(el('p', '', { role: 'status', text: list.length ? 'No matches. Try a shorter name.' : log ? 'Nothing is written here yet.' : 'Nothing here in this build.' }));
    cat.append(items);
    main.append(cat);
  }

  if (item && (!compact || detailOnly)) {
    const detail = el('section', 'detail', { 'data-surface': 'detail' });
    if (detailOnly) detail.append(row('detail-head', el('h1', '', { text: groups[tab] }), action('Back', { navigation: 'back', onClick: toList })));
    detail.append(row('notice', icon(item), el('h2', '', { tabindex: -1, text: item.name })));
    if (log) {
      if (detailOnly && places) detail.append(el('small', '', { text: count }));
      detail.append(el('p', '', { text: item.text }));
      const hasMore = !places && (!!item.more || !!(item.rows && item.rows.length));
      if (full && hasMore) {
        if (item.more) detail.append(el('p', '', { text: item.more }));
        if (item.rows && item.rows.length) detail.append(el('dl', 'facts', {}, ...item.rows.flatMap(([a, b]) => [el('dt', '', { text: a }), el('dd', '', { text: b })])));
      }
      if (places ? matches.length > 1 : hasMore) {
        detail.append(row('end', places
          ? link(['Next place ', ico('ChevronRight')], () => select((index + 1) % matches.length), { attrs: { 'data-return': 'Next place' } })
          : action(full ? 'Close' : 'Read', { pale: true, onClick: () => change({ full: !full }), attrs: { 'data-return': 'Read' } })));
      }
    } else if (item.body) {
      const b = item.body, selected = plan.body === b.id, fly = typeOf(b) === 'Fly';
      detail.append(
        el('small', '', { text: `${typeOf(b)} · ${selected ? 'Chosen for next outing' : `Next outing with ${app.body(plan.body).name}`}` }),
        el('p', '', { text: item.text }),
        hr(),
        row('',
          link([fly ? 'Flight setup' : 'How you play', ico('ChevronRight')], () => app.go(fly ? 'Flight' : 'Input', { help: b.id })),
          action('Choose', { onClick: () => { app.planBody(b.id); app.back(); }, attrs: { 'aria-label': `Choose ${b.name}` } }),
        ),
      );
    }
    main.append(detail);
  }
  return main;
}
