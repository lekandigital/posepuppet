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
import { bodyChoices, endingModel, logModel, tideModel, todayModel, type EndingDataLike } from './logic/models';
import { helpPages } from './logic/help';
import { defaultUiPrefs, gearSections, type GearSources, type UiPrefs } from './logic/gear';
import { bayChart } from './chart';
import { creditGroups } from './credits';
import { ReferenceShell } from './reference/shell';
import { ApprovedApp } from './approved/app';
import { PlayHud } from './approved/play';
import { LeapRecorder } from './approved/leap';
import type { Providers } from './approved/model';
import { AstraHost, type Page as AstraPage } from './astra-ui/host';
import { makeGame } from './astra-ui/game';
import type { CardData } from '../kernel/hud';
import type { TodayCardData } from './cards/today';
import type { LogCardData } from './cards/log';
import type { GuideDataLike } from './logic/models';

declare module '../index' {
  interface Arcade {
    /** The menu surface has mounted, or its local fallback has taken over. */
    uiReady?: Promise<void>;
  }
}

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
    // Astra's own interface (ui/astra-ui: its package, mounted in a frame over the bay) is the interface. Two earlier
    // ones are still in the tree and reachable for a visit, nothing of them removed: `?ui=port` is the approved design
    // as it was first brought in by hand (ui/approved, 2026-12-22), and `?ui=legacy` the interface before that (the
    // sheet, the cards, Astra Reference's own shell). Where Astra's glass cannot run (no WebGL 2) the port is shown.
    const uiFlag = k.flags.get('ui');
    const legacy = uiFlag === 'legacy';
    /** 'astra' until its frame is up or has failed; 'port' and 'legacy' never change */
    let mode: 'astra' | 'port' | 'legacy' = legacy ? 'legacy' : uiFlag === 'port' || !AstraHost.supported() ? 'port' : 'astra';
    let astra: AstraHost | null = null;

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
    const hud = new GlassHud(root, k.hud, k.markers, { openMenu: () => openMenu(legacy && glass.current === 'reference' ? 'gear' : 'menu'), bodyLive });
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
    const holds = (): boolean => !legacy || glass.current === 'reference';
    let wasReference = glass.current === 'reference';
    glass.setLiquid(prefs.liquid !== false);
    let toldStyle: GlassStyle | null = null;
    glass.onChange((s) => {
      // (under Astra's interface the style is Astra's own: this host only draws a card of another owner's, plainly)
      if (mode === 'astra') return;
      // (09, REQUESTS.md 2026-12-20 07:45: one event for one change; the same style arriving as drawn by the card is not a change)
      if (s !== toldStyle) { toldStyle = s; k.bus.emit('ui:glass', { style: s }); }
      const isRef = s === 'reference';
      // (the approved interface is the same elements in every style: nothing is drawn again, the glass under it changes)
      if (!legacy) return;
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
      // (Astra's Help opens on the same words, "Before you move": that page is the notice)
      if (mode === 'astra' && astra && astra.mounted) { prefs.seenNotice = true; sec.save(); astra.go('Help', { step: 0 }); then(); return; }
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
      if (mode === 'astra' && astra && astra.mounted) { astra.go('Today'); return; }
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
      if (mode === 'astra' && astra && astra.mounted) { astra.go('The log'); return; }
      const d = logData();
      k.hud.card.show({ kind: 'log', data: d, pauses: holds(), plain: { kicker: 'The log', title: 'The log' } });
    }
    // Keel's field guide (the G key, the bar's Places button) opens the same log, with whatever 02 adds
    cards.register('guide', (card, env) => cards.make('log', { ...card, kind: 'log', data: logData((card.data ?? null) as GuideDataLike | null) }, env));

    // ------------------------------------------------------------------ the one menu

    let page: MenuPage = 'menu';
    function openMenu(p: MenuPage): void {
      if (mode === 'astra' && astra && astra.mounted) {
        const to: AstraPage = p === 'gear' ? 'Settings' : p === 'keys' ? 'Controls' : p === 'help' ? 'Help' : p === 'bodies' ? 'Bodies & craft' : astra.state().active ? 'Paused' : 'Today';
        astra.go(to);
        return;
      }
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
      openCredits: () => { if (!legacy && approved.isOpen) approved.go('Credits'); else k.hud.card.show({ kind: 'credits', data: { groups: creditGroups(arcade) }, pauses: holds(), plain: { title: 'Credits' } }); },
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
    // ------------------------------------------------------------------ the approved design: one interface, four glass styles
    const recorder = new LeapRecorder();
    const dolphinOf = (): { state(): { time: number; y: number; waterlineM: number; phase: string }; controls: { hudState(): { swimLevel: number; seated: boolean } } } | null =>
      ((app as unknown as { dolphin?: unknown }).dolphin as never) ?? null;
    const stories = (): ReturnType<Providers['stories']> => {
      const m = logModel({ view: src.logView(), guide: src.guide(), pages: src.guidePages() });
      const out: ReturnType<Providers['stories']> = [];
      for (const c of m.chapters) {
        if (!c.open) { out.push({ name: c.name, text: c.brings ? `Brings ${c.brings}.` : 'Still ahead.', more: '', found: false }); continue; }
        for (const e of c.entries) {
          if (e.kind === 'place') continue;
          out.push({ name: e.name ?? e.shape, text: e.text ?? 'Not found yet.', more: e.when ? `Found ${e.when}.` : '', found: !!e.name });
        }
      }
      for (const pg of m.pages) out.push({ name: pg.title, text: `${pg.rows.length} ${pg.rows.length === 1 ? 'entry' : 'entries'}.`, more: '', rows: pg.rows, found: true });
      return out;
    };
    const inputNow = (): 0 | 1 | 2 => {
      const b = arcade.body.state();
      if (b.source === 'none') return 2;
      const d = dolphinOf();
      const verb = src.verb();
      const seated = (verb && verb.framing ? verb.framing() === 'seated' : false) || (!!d && arcade.app.playerMode === 'dolphin' && d.controls.hudState().seated);
      return seated ? 1 : 0;
    };
    const HOURS: [number, string][] = [[5, 'Night in the bay'], [8, 'Early light'], [11.5, 'Morning in the bay'], [15, 'Midday in the bay'], [18.5, 'Gold afternoon'], [20.5, 'Evening in the bay'], [24.01, 'Night in the bay']];
    const providers: Providers = {
      bodies: () => choices().map((c) => ({ id: c.id, name: c.name, kind: c.kind, line: c.line })),
      who: () => { const w = who(); return { ...w, line: choices().find((c) => c.id === w.id)?.line ?? '' }; },
      become: (id) => chooseBody(id),
      today: () => todayData().model,
      tide,
      setLength: (id) => { const st = src.settings(); st.length = id; src.changed('current', 'length', id); },
      setMood: (id) => { const st = src.settings(); st.mood = id; src.changed('current', 'mood', id); },
      conditions: () => {
        const t = src.today();
        const hour = t?.conditions?.hour ?? src.hour();
        const night = hour !== null && hour !== undefined && (hour < 5 || hour >= 20.5);
        const title = t?.conditions?.moonlit ? 'Moonlit bay' : hour === null || hour === undefined ? 'The bay' : (HOURS.find(([until]) => hour < until) ?? HOURS[0])[1];
        // (02's own words for the day where 02 is in the build; without it nothing shapes a current, and it says so)
        const line = t?.conditions?.words || (t ? 'Today’s current is ready' : 'Open water. Go where you like.');
        return { night, title, line };
      },
      places: () => (src.guide().places ?? []).map((x) => ({ name: x.name, text: x.text, found: !!x.found })),
      stories,
      log: () => logModel({ view: src.logView(), guide: src.guide(), pages: src.guidePages() }),
      breach: () => (arcade.breach ? { active: arcade.breach.active, bestM: arcade.progress.data.records.breachGameM ?? 0, canStart: arcade.app.playerMode === 'dolphin' } : null),
      actions: () => [...hud.actions.entries()].sort((x, y) => (x[1].order ?? 100) - (y[1].order ?? 100)),
      begin: () => { recorder.reset(); beginCurrent(); },
      // (the game's own ending: `arcade.finish` is core/module.ts's at the Keel tag, and 02 wraps it so that an outing
      // under way is ended by its own finishNow(): director/module.ts on game/02-current)
      finish: () => arcade.finish(),
      timed: () => !!src.director(),
      session: () => { const ss = arcade.session; return { playSec: ss.playSec, activeSec: ss.activeSec, kicks: ss.kicks, leaps: ss.breaches, bestLeapM: ss.bestBreachM }; },
      input: inputNow,
      setInput: (i) => { if (i === 2) arcade.body.stop(); else if (arcade.body.state().source === 'none') wantCamera(); },
      camera: { allowed: allowCamera, on: () => arcade.body.state().source !== 'none', want: () => wantCamera() },
      verb: () => !!src.verb(),
      leap: () => recorder.last,
      assist: () => {
        if (src.assist() === null) return null;
        const ids = ['full', 'standard', 'expert'];
        return { options: ['Full', 'Standard', 'Expert'], get: () => Math.max(0, ids.indexOf(src.assist() ?? 'full')), set: (i) => { if (ids[i]) src.setAssist(ids[i]); } };
      },
      standTall: () => { const b = arcade.body.state(); return b.source === 'none' ? null : { start: () => arcade.body.recalibrate(), phase: b.phase, progress: b.standing, calibrations: b.calibrations }; },
      seaTrial: () => { const v = src.verb(); return v && v.recalibrate ? { start: () => v.recalibrate!(), active: !!(v.trialActive && v.trialActive()) } : null; },
      mouseAim: () => { const b = src.section('bird'); return b ? { get: () => b.mouseAim !== false, set: (v) => { b.mouseAim = v; src.changed('bird', 'mouseAim', v); } } : null; },
      gear: () => gearSections(gearSources),
      ui: {
        glass: () => glass.current,
        glassAvailable: (g) => glass.available(g),
        large: () => prefs.size === 'large',
        get: (key) => (prefs as unknown as Rec)[key],
        set: (key, value) => { (prefs as unknown as Rec)[key] = value; sec.save(); },
        dark: () => theme.current === 'dark',
      },
      help: () => helpPages(k.hud.help.title, k.hud.help.lines, who().name),
      credits: () => creditGroups(arcade),
      ending: (data) => endingModel((data ?? {}) as EndingDataLike),
      look: (data) => {
        const d = (data ?? {}) as EndingDataLike, c = d.sealegs?.choice;
        return c && d.chooseLook ? { title: c.title, options: c.options, choose: (id) => d.chooseLook!(c.level, id) } : null;
      },
      // (the keyboard's own path: input/swimControls.ts listens on the window; there is no other way in for a press on the screen)
      key: (code, down) => { window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code === 'Space' ? ' ' : code === 'KeyC' ? 'c' : code, bubbles: true })); },
    };
    const approved = new ApprovedApp(providers, { openToday: () => openToday(), openPause: () => openMenu('menu') });
    const play = new PlayHud(approved, { pause: () => openMenu('menu'), settings: () => openMenu('gear'), controls: () => openMenu('keys') });
    const usePort = (): void => { root.appendChild(play.el); html.setAttribute('data-ba-ui', 'approved'); };
    if (mode === 'port') usePort();
    // every card of the interface's own, and any plain card, is a page of the approved design; a kind another owner
    // has given a drawing of its own keeps that drawing
    const OURS = new Set(['today', 'log', 'guide', 'ending', 'notice', 'credits', 'menu']);
    cards.styleMaker = (card) => {
      if (legacy) return glass.current === 'reference' ? (c, env) => shell.view(c, env) : null;
      return OURS.has(card.kind) || !cards.registered(card.kind) ? (c, env) => approved.view(c, env) : null;
    };
    // Nothing of the game is done by a body behind it (the dolphin's own gate, set by the kernel for the standing start,
    // is asked first; other bodies' owners are asked for the same through COORDINATION/REQUESTS.md)
    const ctl = (app as unknown as { dolphin?: { controls?: { setBodyGate?: (open: () => boolean) => void } } }).dolphin?.controls;
    if (ctl && ctl.setBodyGate) ctl.setBodyGate(() => !arcade.body.gateClosed() && !(holds() && k.hud.card.open !== 'none'));
    hud.onActions = () => {
      if (!legacy) { if (approved.isOpen && approved.page === 'Paused') approved.refresh(); return; }
      if (k.hud.card.open === 'menu' && page === 'menu') openMenu('menu');
    };

    // ------------------------------------------------------------------ Astra's interface, in its frame over the bay

    // (the kind the interface's menu has always had: other owners and the playtest lab ask "is the menu open" by it)
    const ASTRA_CARD = 'menu';
    /** the glass style as the rest of the game is told it: Astra's own choice while Astra is the interface */
    const styleNow = (): GlassStyle => (mode === 'astra' ? (isGlassStyle(prefs.glass) ? prefs.glass : 'reference') : glass.current);
    if (mode === 'astra') {
      // the earlier styles draw nothing under Astra's glass (one glass, never two); a card of another owner's that
      // Astra has no page for is drawn by the earlier host in its plain CSS panel
      glass.override('original');
      const legacyCards = cards.renderer();
      /** hold the bay with a card of the interface's own, as every menu has: other modules see a card open */
      const holdBay = (on: boolean): void => {
        if (on) { if (k.hud.card.open === 'none') k.hud.card.show({ kind: ASTRA_CARD, pauses: true, plain: { title: 'Menu' } }); }
        else if (k.hud.card.open === ASTRA_CARD) k.hud.card.close(false);
      };
      const game = makeGame({
        k, arcade, src, providers,
        prefs: prefs as unknown as UiPrefs & Rec,
        save: () => sec.save(),
        cue: (kind) => astra?.cue(kind),
        applied(key) {
          if (key === 'theme') theme.refresh();
          if (key === 'size') applySize();
          if (key === 'glass') { const st = styleNow(); if (st !== toldStyle) { toldStyle = st; k.bus.emit('ui:glass', { style: st }); } }
          k.bus.emit('settings:change', { area: 'ui', key, value: (prefs as unknown as Rec)[key] });
        },
        wake: () => wake(),
        holdBay,
        endingDone(feeling, effort) {
          const c = k.hud.card.current;
          if (!c || c.kind !== 'ending') return;
          // the game's own ending card is answered as its own button would: "done", with the two answers if both were given
          const acts = c.actions ?? [];
          const id = (acts.find((x) => x.primary) ?? acts[acts.length - 1])?.id;
          if (id) k.hud.card.act(id, feeling >= 0 && effort >= 0 ? { felt: feeling, effort } : {});
          else k.hud.card.close(true);
        },
        lastLeap: () => recorder.last,
        leapsReset: () => recorder.reset(),
      });
      const host = new AstraHost(game, { exact: k.flags.has('astraExact') });
      astra = host;
      host.onPage = (pg) => { html.setAttribute('data-ba-astra-page', pg); holdBay(pg !== 'Play'); };
      /** a card another part of the game shows: Astra's own page where it has one, the earlier host's drawing where not */
      const onCard = (c: CardData): void => {
        if (c.kind === ASTRA_CARD) { legacyCards.close(); host.yield(false); return; }
        // (how it ended, where the ending says: 02's `summary.outing.by`, from its commit of 2026-12-24)
        const by = c.kind === 'ending' ? (((c.data as Rec | undefined)?.summary as Rec | undefined)?.outing as Rec | undefined)?.by : undefined;
        if (c.kind === 'ending' && host.ended(undefined, typeof by === 'string' ? by : undefined)) { legacyCards.close(); host.yield(false); return; }
        if (c.kind === 'guide' || c.kind === 'log') { legacyCards.close(); k.hud.card.show({ kind: ASTRA_CARD, pauses: true, plain: { title: 'Menu' } }); host.go('The log'); return; }
        legacyCards.show(c);
        host.yield(true);
      };
      arcade.uiReady = host.mount(root).then(() => {
        k.hud.card.attach({ show: onCard, close: () => { legacyCards.close(); host.yield(false); } });
      }, (err) => {
        // Astra's surface could not start here: the approved design as first brought in is shown, in the player's own style
        console.warn('[ui] Astra could not be mounted; showing the earlier port of the approved design', err);
        host.destroy(); astra = null; mode = 'port';
        glass.override(null); usePort();
        if (frames >= 2 && wantToday && k.hud.card.open === 'none') openToday();
      });
    }

    // ------------------------------------------------------------------ one action per input

    // Esc: the menu (a card that is open takes Esc itself, to close: ui/cards.ts). Not while the pointer
    // is locked to the game (the browser takes that Esc to give the pointer back) or a text field has it.
    window.addEventListener('keydown', (e) => {
      if (mode === 'astra' || e.key !== 'Escape' || e.defaultPrevented || cards.open || document.pointerLockElement) return;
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
    let frames = 0, themeT = 0, lastMode = '', watchT = 0;
    let watched: string | null = null;
    k.registry.systems.add({
      id: 'ui', order: 96,
      update(f) {
        frames++;
        cards.frame(f.dt);
        const comp = glass.compositor;
        // (the approved design is measured in CSS pixels: its 22 px corners and 46 px lenses are drawn as such)
        if (comp && !comp.unitOverride) comp.unitOverride = () => (!legacy ? 1 : holds() && shell.isOpen ? shell.unit() : null);
        if (!legacy) {
          if (mode === 'port') play.frame(f.dt, frames > 2 && k.hud.card.open === 'none' && !html.hasAttribute('data-ba-off'));
          // the dolphin's leap, as the swim simulation runs it: read, never written (approved/leap.ts)
          const d = arcade.app.playerMode === 'dolphin' && !f.paused ? dolphinOf() : null;
          if (d) {
            const st = d.state();
            // (how hard the rhythm is: 01's surge, 0 to 3, where the verb is in the build; the swim simulation's own level where not)
            const vc = (arcade as unknown as { verb?: { core?: { surge?: { s?: number; tier?: number } } } }).verb?.core?.surge;
            recorder.sample(st.time, st.y - st.waterlineM, st.phase === 'air', vc && typeof vc.s === 'number' ? Math.min(1, vc.s / 3) : d.controls.hudState().swimLevel, vc && typeof vc.tier === 'number' ? vc.tier : k.hud.ring.get()?.tier ?? 0);
          }
          if (mode === 'astra' && astra && astra.mounted) {
            // up once the bay is (never over the engine's own start screen); with no Today wanted, straight to the water
            if (!astra.isShown && frames >= 2 && !html.hasAttribute('data-ba-off')) { astra.show(); if (!wantToday) astra.go('Play'); }
            // the bay is held while any page but Play shows: kept true every frame, whatever else opened or closed a card
            if (astra.isShown) {
              const open = k.hud.card.open, held = astra.current !== 'Play';
              if (held && open === 'none') k.hud.card.show({ kind: ASTRA_CARD, pauses: true, plain: { title: 'Menu' } });
              else if (!held && open === ASTRA_CARD) k.hud.card.close(false);
            }
            // after the frame has been drawn and submitted (DolphinApp calls the arcade's update then): Astra reads it now
            astra.frame(performance.now());
          }
          // a switch thrown by a key (M): the open page follows
          watchT += f.dt;
          if (watchT > 0.5 && approved.isOpen && approved.page === 'Settings') {
            watchT = 0;
            const seen = String(src.muted());
            if (seen !== watched) { const first = watched === null; watched = seen; if (!first) approved.refresh(); }
          } else if (!approved.isOpen) watched = null;
        }
        glass.frame(f.dt);
        themeT += f.dt;
        if (themeT > 1.5) { themeT = 0; theme.refresh(); }
        if (f.mode !== lastMode) { lastMode = f.mode; html.setAttribute('data-ba-mode', f.mode); }
        // the Today screen, once, when the bay is up (never over another owner's card). Astra opens on its own Today.
        if (frames === 2 && mode !== 'astra' && wantToday && k.hud.card.open === 'none') openToday();
      },
    });

    k.registry.state.add('ui', () => ({
      theme: theme.current, glass: styleNow(), glassDrawn: mode === 'astra' ? 'astra-webgl' : glass.drawn, card: k.hud.card.open, page: k.hud.card.open === 'menu' ? page : null,
      // which interface is up ('astra': Astra's own package in its frame), and Astra's own state
      interface: mode, astra: astra ? astra.state() : null,
      shell: legacy && holds() && shell.isOpen ? shell.current : null, size: prefs.size ?? 'standard', regions: glass.regionCount,
      // the approved interface: which page, and its separate states (the outing under way, the next one's plan, whose controls are read)
      approved: mode !== 'port' ? null : {
        open: approved.isOpen, page: approved.isOpen ? approved.page : null, from: approved.from ?? null,
        active: approved.active ? { ...approved.active, elapsed: approved.elapsed } : null,
        plan: approved.plan, completed: approved.completed, reflection: { ...approved.reflection }, topic: approved.topic || null,
        leap: recorder.last ? { samples: recorder.last.samples, meters: recorder.last.meters, tier: recorder.last.tier } : null, leaps: recorder.leaps,
      },
    }));
    (window as unknown as { __GLASS: unknown }).__GLASS = {
      prefs, theme, glass, cards, hud, shell, approved, play, recorder, providers,
      get astra() { return astra; }, get mode() { return mode; },
      menu: (p: MenuPage = 'menu') => openMenu(p),
      today: () => openToday(),
      log: () => openLog(),
      /** the glass style for this visit, without touching the player's own choice */
      style: (s: GlassStyle | null) => glass.override(s),
    };
  },
});
