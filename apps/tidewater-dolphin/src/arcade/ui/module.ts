// The arcade layer's interface (07 Glass owns this directory), wired into the game.
//
// One owner for each slot of the kernel's interface seam (kernel/hud.ts), and nothing drawn twice:
//
//   bar, actions, ring, number, cue, place, prompt, gauges, toast, markers   ui/hud.ts   (the play display)
//   card                                                                      ui/cards.ts (ending, Today, log, the menu sheet, anything plain)
//   help                                                                      ui/bodyUI.ts (a few figures for a few seconds) and the menu's "How to play"
//
// `arcade.promptInVendorPill` is set false: Tidewater's own prompt pill no longer carries the
// arcade layer's prompts (01's and 02's cue mirrors stop by themselves when it is false), and the
// pill is hidden while the player is a dolphin or aboard a craft (vendor.css).
//
// One action per input: Esc opens the menu (or closes whatever card is open); Enter presses the
// one obvious action of an open card; both arms raised and held does the same for a body. Nothing
// else is bound here: every other key is the game's.
//
// Everything shown comes from another owner through ui/sources.ts; the interface's own
// preferences (theme, size, glass style, what has been said once) are kept in its own section of
// the progress document, `progress.section('ui')`.

import './tokens.css';
import './glass.css';
import './play.css';
import './cards.css';
import './vendor.css';
import './styles/astra.css';
import './reference/reference.css';

import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { h } from './dom';
import { mmss } from './logic/format';
import { BodyUI } from './bodyUI';
import { GlassHud } from './hud';
import { CardHost } from './cards';
import { menuCard, type MenuApi, type MenuPage } from './sheet';
import { Sources } from './sources';
import { ThemeHost, canRefract, type ThemeChoice } from './theme';
import { GlassStyleHost, isGlassStyle, type GlassStyle } from './styles/style';
import { bodyChoices, tideModel, todayModel } from './logic/models';
import { helpPages } from './logic/help';
import { defaultUiPrefs, gearSections, type GearSources, type UiPrefs } from './logic/gear';
import { bayChart } from './chart';
import { creditGroups } from './credits';
import { ReferenceShell } from './reference/shell';
import type { TodayCardData } from './cards/today';
import type { LogCardData } from './cards/log';
import type { GuideDataLike } from './logic/models';

declare module '../kernel/events' {
  interface ArcadeEvents {
    /** the glass style changed (ui/styles/): 'original' | 'astra' | 'enhanced' | 'reference' */
    'ui:glass': { style: string };
  }
}

type Rec = Record<string, unknown>;

export default defineModule({
  id: 'ui',
  order: 10, // first, so that every later module's slots are drawn from their first frame
  install(k, a) {
    const arcade = a as Arcade;
    const src = new Sources(k, arcade);
    const app = arcade.app as unknown as { ui?: { ui?: { startEl?: HTMLElement; _start?: boolean } } | null; audio?: { resume?: () => void } | null; terrainData?: { heightAt(x: number, z: number): number } };
    const allowCamera = !k.flags.has('noCamera');

    const root = h('div', 'ba-layer');
    document.body.appendChild(root);
    const html = document.documentElement;
    if (k.flags.has('twUI')) html.setAttribute('data-ba-tw', '1');
    if (k.flags.has('uiOff')) html.setAttribute('data-ba-off', '1');
    html.setAttribute('data-ba-cursor', 'ring');

    // ---- the interface's own preferences. A save from before a preference existed simply lacks it:
    // nothing is written for it until the player chooses (the glass style above all).
    const sec = arcade.progress.section('ui', defaultUiPrefs() as unknown as Rec);
    const prefs = sec.data as unknown as UiPrefs;

    // ---- light and dark
    const theme = new ThemeHost({ flag: k.flags.get('theme'), choice: () => (prefs.theme ?? 'auto') as ThemeChoice, hour: () => src.hour() });
    theme.onChange((t) => k.bus.emit('ui:theme', { theme: t }));
    const applySize = (): void => { if (prefs.size === 'large') html.setAttribute('data-ba-size', 'large'); else html.removeAttribute('data-ba-size'); };
    applySize();

    // ---- the play display, the cards, the body's own interface
    const cards = new CardHost(root, k.hud, () => src.arms());
    const bodyLive = (): boolean => { const s = arcade.body.state(); return s.source !== 'none' && s.phase === 'ready'; };
    // (the corner's button: the one menu. In Astra Reference it is the settings entry, in the upper right as in the open interface)
    const hud = new GlassHud(root, k.hud, k.markers, { openMenu: () => openMenu(glass.current === 'reference' ? 'gear' : 'menu'), bodyLive });
    const corner = hud.el.querySelector('.ba-corner') as HTMLElement;
    const bodyUI = new BodyUI(root, corner, arcade.body, { allowCamera }, {
      wantCamera: () => wantCamera(),
      openHelp: () => openMenu('help'),
      toldFraming: () => !!prefs.toldFraming,
      setToldFraming: () => { prefs.toldFraming = true; sec.save(); },
    });
    k.hud.help.attach({ set: (title, lines) => bodyUI.setHelp(title, lines), show: (ms) => { if (!cards.open) bodyUI.showHelp(ms); } });
    cards.onChange = (open) => { hud.setQuiet(open !== 'none'); bodyUI.setQuiet(open !== 'none'); if (open !== 'none') bodyUI.hideHelp(); };
    arcade.promptInVendorPill = false;

    // ---- the glass style: Original Tidewater (CSS), Astra and Enhanced (drawn on the engine's own device)
    const flagStyle = k.flags.get('glass');
    const glass = new GlassStyleHost({
      root,
      flag: isGlassStyle(flagStyle) ? flagStyle : null,
      choice: () => (isGlassStyle(prefs.glass) ? prefs.glass : null),
      engine: () => arcade.app as never,
      debug: k.flags.has('glassDebug'),
    });
    /** Astra Reference holds the bay still behind it: its one view covers the window, and nothing of the game is to be done by accident under it */
    const holds = (): boolean => glass.current === 'reference';
    let wasReference = glass.current === 'reference';
    glass.setLiquid(prefs.liquid !== false);
    let toldStyle: GlassStyle | null = null;
    glass.onChange((s) => {
      // (09, REQUESTS.md 2026-12-20 07:45: one event for one change; the same style arriving as drawn by the card is not a change)
      if (s !== toldStyle) { toldStyle = s; k.bus.emit('ui:glass', { style: s }); }
      const isRef = s === 'reference';
      if (isRef === wasReference) return;
      wasReference = isRef;
      // the same card, drawn the other way; and the focus back on the choice that did it
      if (k.hud.card.open === 'none') return;
      window.setTimeout(() => {
        const c = k.hud.card.current;
        if (!c) return;
        c.pauses = c.kind === 'ending' ? c.pauses : isRef;
        cards.redraw();
        window.setTimeout(() => {
          if (isRef) shell.focusControl('glass');
          else (root.querySelector(`.ba-seg button[data-v="${s}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
        }, 80);
      }, 0);
    });

    // ------------------------------------------------------------------ the camera, asked for by a press

    const startCamera = (): void => { void arcade.body.startCamera(); };
    const showNotice = (then: () => void): void => {
      k.hud.card.show({ kind: 'notice', plain: { title: 'Before you move' }, actions: [{ id: 'ok', label: 'Ready', primary: true }], onAction: () => { prefs.seenNotice = true; sec.save(); then(); }, onDismiss: () => {} });
    };
    function wantCamera(): void {
      if (!allowCamera) return;
      if (!prefs.seenNotice || k.flags.get('notice') === '1') showNotice(startCamera);
      else startCamera();
    }

    // ------------------------------------------------------------------ Today

    const who = (): { id: string; name: string; kind: string } => {
      const c = arcade.app.playerMode === 'arcade' ? src.fleet().active : null;
      return c ? { id: c.id, name: c.name, kind: c.kind } : { id: 'dolphin', name: 'Dolphin', kind: 'swim' };
    };
    const tide = () => { const t = src.today(); const w = src.week(); return tideModel({ view: t?.tide ?? null, weekActiveSec: w.activeSec, weekDays: w.days, tideWeeks: src.tideWeeks(), words: t?.tideWords, now: k.clock.now() }); };
    const choices = () => bodyChoices({
      craft: src.craftDefs(),
      present: (id) => src.fleet().crafts.some((c) => c.id === id),
      open: (c) => src.craftOpen(c),
      activeId: arcade.app.playerMode === 'arcade' && src.fleet().active ? src.fleet().active!.id : null,
    });

    /** Start: the length and mood chosen are in the settings; ask 02's director to begin (it is a no-op
     *  when the current is already under way, and absent when 02 is not in the build) */
    const beginCurrent = (): void => {
      const d = src.director();
      if (!d) return;
      const st = src.settings();
      const plan = d.plan;
      // (stand-in until 02 offers a way to compose again for the same day: REQUESTS.md, 2026-12-20)
      if (plan && d.outing && d.outing.phase === 'offered' && d.again && ((typeof st.length === 'string' && st.length !== plan.length) || (typeof st.mood === 'string' && st.mood !== plan.mood))) d.again();
      d.begin?.();
    };

    const todayData = (): TodayCardData => {
      const w = src.week();
      const g = src.guide();
      const st = src.settings();
      const model = todayModel({
        data: src.today(), weekActiveSec: w.activeSec, weekDays: w.days, tideWeeks: src.tideWeeks(), now: k.clock.now(), dayKey: k.clock.dayKey(),
        length: k.flags.get('length') ?? (typeof st.length === 'string' ? st.length : null), mood: k.flags.get('mood') ?? (typeof st.mood === 'string' ? st.mood : null),
        found: g.found, total: g.total,
      });
      const data: TodayCardData = {
        model, bodyLive: bodyLive(), camera: allowCamera, who: who(), canChoose: choices().length > 1,
        setLength: (id) => { st.length = id; src.changed('current', 'length', id); },
        setMood: (id) => { st.mood = id; src.changed('current', 'mood', id); },
      };
      return data;
    };
    function openToday(): void {
      const data = todayData(), model = data.model;
      k.hud.card.show({
        kind: 'today', data, pauses: holds(), plain: { kicker: 'Today', title: model.hasCurrent ? 'Today\'s current' : 'The bay', lines: [model.tide.words, model.next].filter(Boolean) },
        actions: [{ id: 'start', label: 'Start', primary: true }],
        onAction(id) {
          if (id === 'bodies') { openMenu('bodies'); return; }
          if (id === 'camera') { wantCamera(); beginCurrent(); return; }
          beginCurrent();
        },
      });
    }

    // ------------------------------------------------------------------ the log

    const logData = (guide?: GuideDataLike | null): LogCardData => ({
      view: src.logView(), guide: guide ?? src.guide(), pages: src.guidePages(),
      chart: bayChart(app.terrainData ?? null, k.registry.places.list.filter((p) => !p.follow).map((p) => ({ x: p.x, z: p.z, name: p.name, found: !!(arcade.progress.data.places as Rec)[p.id] })), arcade.sample()),
    });
    function openLog(): void {
      const d = logData();
      k.hud.card.show({ kind: 'log', data: d, pauses: holds(), plain: { kicker: 'The log', title: 'The log' } });
    }
    // Keel's field guide (the G key, the bar's Places button) opens the same log, with whatever 02 adds
    cards.register('guide', (card, env) => cards.make('log', { ...card, kind: 'log', data: logData((card.data ?? null) as GuideDataLike | null) }, env));

    // ------------------------------------------------------------------ the one menu

    let page: MenuPage = 'menu';
    function openMenu(p: MenuPage): void {
      page = p;
      k.hud.card.show({ kind: 'menu', data: { page: p }, pauses: holds(), plain: { title: 'Menu' } });
    }
    const chooseBody = (id: string): void => {
      const fleet = src.fleet();
      const active = arcade.app.playerMode === 'arcade' ? fleet.active : null;
      if (id === 'dolphin') { if (active) fleet.leave(true); return; }
      if (active && active.id === id) return;
      if (active) fleet.leave(true);
      fleet.board(id);
    };
    const gearSources: GearSources = {
      prefs,
      prefsChanged(key) {
        sec.save();
        if (key === 'theme') theme.refresh();
        if (key === 'size') applySize();
        if (key === 'glass') glass.playerChose();
        // (it used to call refresh(), which returns early when the style has not changed: the renderer never heard)
        if (key === 'liquid') { glass.setLiquid(prefs.liquid !== false); glass.refresh(); }
        k.bus.emit('settings:change', { area: 'ui', key, value: (prefs as unknown as Rec)[key] });
      },
      canRefract: canRefract(),
      glassStyle: () => glass.current,
      glassAvailable: (s) => glass.available(s),
      assist: () => src.assist(),
      setAssist: (v) => src.setAssist(v),
      verb: () => src.verb(),
      bodyOn: () => arcade.body.state().source !== 'none',
      restand: () => { k.hud.card.close(true); arcade.body.recalibrate(); },
      hasCurrent: () => !!src.today(),
      settings: () => src.settings(),
      section: (name) => src.section(name),
      sectionOrMake: (name, defaults) => src.sectionOrMake(name, defaults),
      changed: (area, key, value) => src.changed(area, key, value),
      flight: () => { const f = src.flight(); return f ? { settings: f.settings, sheet: f.sheet ? () => { k.hud.card.close(true); f.sheet!(); } : undefined } : null; },
      setFlight: (key, value) => src.setFlight(key, value),
      hasSound: () => src.hasSound(),
      soundDriver: () => k.sound.attached,
      muted: () => src.muted(),
      setMuted: (m) => src.setMuted(m),
      progressFile: () => src.progressFile(),
      exportProgress() {
        const f = src.progressFile();
        if (!f) return;
        const url = URL.createObjectURL(new Blob([f.text()], { type: 'application/json' }));
        const link = h('a', '', { href: url, download: f.name() });
        document.body.appendChild(link); link.click(); link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        k.hud.toast.show({ text: 'Saved. Keep the file somewhere safe.', ms: 3200 });
      },
      importProgress() {
        const f = src.progressFile();
        if (!f) return;
        const input = h('input', '', { type: 'file', accept: '.json,application/json' });
        input.addEventListener('change', () => {
          const file = input.files && input.files[0];
          if (!file) return;
          void file.text().then((text) => {
            const r = f.load(text);
            if (r.ok) { k.hud.toast.show({ text: 'Loaded. The bay is starting again with it.', ms: 2400 }); window.setTimeout(() => location.reload(), 1600); }
            else k.hud.toast.show({ text: `That file could not be read${r.why ? `: ${r.why}` : '.'}`, ms: 5200 });
          });
        });
        input.click();
      },
      openCredits: () => k.hud.card.show({ kind: 'credits', data: { groups: creditGroups(arcade) }, pauses: holds(), plain: { title: 'Credits' } }),
    };
    const api: MenuApi = {
      who,
      activeLine: () => `${mmss(arcade.session.activeSec)} active this time`,
      tide,
      actions: () => [...hud.actions.entries()].sort((x, y) => (x[1].order ?? 100) - (y[1].order ?? 100)),
      bodies: choices,
      chooseBody,
      help: () => helpPages(k.hud.help.title, k.hud.help.lines, who().name),
      bodyLive,
      gear: () => gearSections(gearSources),
      hasCurrent: () => !!src.today(),
      hasSound: () => src.hasSound(),
      muted: () => src.muted(),
      setMuted: (m) => src.setMuted(m),
      openToday,
      openLog,
      go: (p) => openMenu(p),
    };
    cards.register('menu', menuCard(api));

    // ------------------------------------------------------------------ Astra Reference: one view for every card
    const shell = new ReferenceShell({
      menu: api, today: todayData, log: () => logData(), credits: () => creditGroups(arcade),
      camera: { allowed: allowCamera, state: () => { const s = arcade.body.state(); return { source: s.source, phase: s.phase }; }, want: wantCamera },
      large: () => prefs.size === 'large',
    });
    cards.styleMaker = () => (glass.current === 'reference' ? (card, env) => shell.view(card, env) : null);
    // Nothing of the game is done by a body behind it (the dolphin's own gate, set by the kernel for the standing start,
    // is asked first; other bodies' owners are asked for the same through COORDINATION/REQUESTS.md)
    const ctl = (app as unknown as { dolphin?: { controls?: { setBodyGate?: (open: () => boolean) => void } } }).dolphin?.controls;
    if (ctl && ctl.setBodyGate) ctl.setBodyGate(() => !arcade.body.gateClosed() && !(holds() && k.hud.card.open !== 'none'));
    hud.onActions = () => { if (k.hud.card.open === 'menu' && page === 'menu') openMenu('menu'); };

    // ------------------------------------------------------------------ one action per input

    // Esc: the menu (a card that is open takes Esc itself, to close: ui/cards.ts). Not while the pointer
    // is locked to the game (the browser takes that Esc to give the pointer back) or a text field has it.
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || cards.open || document.pointerLockElement) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.querySelector('.fly-sheet.open')) return; // 18's own sheet closes on Esc itself
      openMenu('menu');
    });

    // Tidewater's own start overlay is not shown (vendor.css); it is still waiting for a first press
    // to wake the sound. The first real press or key anywhere gives it that press.
    const wake = (): void => {
      const v = app.ui && app.ui.ui;
      if (v && v._start && v.startEl) v.startEl.click();
      else app.audio?.resume?.();
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
    };
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);

    // 01 says how the camera frames the player (declared on its branch: absent until it is merged)
    (k.bus as unknown as { on(type: string, cb: (d: { framing?: string }) => void): void }).on('body:framing', (d) => { if (d && d.framing) bodyUI.framing(d.framing); });

    // ------------------------------------------------------------------ once a frame

    const wantToday = k.flags.get('today') === '1' || (k.flags.get('today') !== '0' && allowCamera);
    let frames = 0, themeT = 0, lastMode = '';
    k.registry.systems.add({
      id: 'ui', order: 96,
      update(f) {
        frames++;
        cards.frame(f.dt);
        const comp = glass.compositor;
        if (comp && !comp.unitOverride) comp.unitOverride = () => (holds() && shell.isOpen ? shell.unit() : null);
        glass.frame(f.dt);
        themeT += f.dt;
        if (themeT > 1.5) { themeT = 0; theme.refresh(); }
        if (f.mode !== lastMode) { lastMode = f.mode; html.setAttribute('data-ba-mode', f.mode); }
        // the Today screen, once, when the bay is up (never over another owner's card)
        if (frames === 2 && wantToday && k.hud.card.open === 'none') openToday();
      },
    });

    k.registry.state.add('ui', () => ({ theme: theme.current, glass: glass.current, glassDrawn: glass.drawn, card: k.hud.card.open, page: k.hud.card.open === 'menu' ? page : null, shell: holds() && shell.isOpen ? shell.current : null, size: prefs.size ?? 'standard', regions: glass.regionCount }));
    (window as unknown as { __GLASS: unknown }).__GLASS = {
      prefs, theme, glass, cards, hud, shell,
      menu: (p: MenuPage = 'menu') => openMenu(p),
      today: () => openToday(),
      log: () => openLog(),
      /** the glass style for this visit, without touching the player's own choice */
      style: (s: GlassStyle | null) => glass.override(s),
    };
  },
});
