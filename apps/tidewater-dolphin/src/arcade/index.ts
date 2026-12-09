// BodyArcade arcade layer for Tidewater — the entry point. Everything under src/arcade/ is
// additive: with ?noArcade the page is the Checkpoint 10 app exactly (nothing here is constructed).
//
// DolphinApp calls arcade.drive(), arcade.queueQueries() and arcade.update(dt) once per frame;
// main.ts calls installArcade() after the UI exists.
//
// This file is HOST WIRING: it owns the things every part shares (the kernel, the body layer, the
// session and progress, the fleet) and runs the frame. It holds no feature. A feature lives in its
// owner's directory and reaches the frame through a module (src/arcade/modules.ts):
//
//   craft        kernel.registry.craft     (craft/row, craft/seaplane)
//   places       kernel.registry.places    (play/places.module.ts); arrival is detected below
//   per frame    kernel.registry.systems   (passages, Breach, …)
//   interface    kernel.hud slots          (ui/ draws them)
//   events       kernel.bus                (sound, interface, progress and the harness listen)
//   harness      kernel.registry.state     (window.__ARCADE.state())
//
// Frozen after game-keel-v1 (docs/arcade/CONTRACT.md): ask through COORDINATION/REQUESTS.md.

import type { BodySignal } from '@bodyarcade/body-input';
import { BodyLayer } from './body/BodyLayer';
import { Progress } from './core/Progress';
import { Session, type ActivitySample } from './core/Session';
import { Fleet } from './world/Fleet.js';
import { installModules, pageKernel, registerModules } from './modules';
import type { Craft, FrameInfo, Kernel, Place, PromptData } from './kernel';
import type { Passages } from './play/Passages';
import type { Breach } from './play/Breach';

const ENVELOPE = 'bodyarcade.body-input.v1';

const DOLPHIN_HELP = {
	title: 'Your body, as a dolphin',
	lines: [
		{ move: 'Kick', does: 'Dip your knees or ripple your body. Faster or deeper swims faster.' },
		{ move: 'Lean sideways', does: 'Turn.' },
		{ move: 'Lean forward / back', does: 'Dive / climb.' },
		{ move: 'Crouch / stand tall', does: 'Sink / rise without turning the nose.' },
		{ move: 'Both hands forward', does: 'A burst of speed.' },
		{ move: 'Dive, then climb fast', does: 'Breach.' },
	],
};

interface V3 { x: number; y: number; z: number }
interface DolphinEval { phase: 'swim' | 'air'; x: number; y: number; z: number; yaw: number; speed: number; kickCount: number; waterlineM: number; depthHere: number }

/** the host app (DolphinApp), as far as the arcade layer uses it */
export interface ArcadeHost {
	qs: URLSearchParams;
	playerMode: string;
	camera: { position: V3; matrixWorldInverse: { elements: ArrayLike<number> }; projectionMatrix: { elements: ArrayLike<number> } };
	dolphin: {
		state(): DolphinEval;
		controls: {
			setBodyGate?: (fn: (() => boolean) | null) => void;
			setKickModel?: (m: 'legacy' | 'effort') => void;
			setScreenTurn?: (on: boolean) => void;
			hudState(): { kickRate: number };
		};
	} | null;
	player: { position: V3; velocity: { length(): number }; mode: string };
	boatCtl: { position: V3; speed: number };
	additions?: { manifest(): unknown };
	whale?: { group?: { position: V3 } } | null;
	input?: { hit(code: string): boolean; down(code: string): boolean };
	terrainData?: { heightAt(x: number, z: number): number };
	arcadeWorld?: { crafts: unknown[]; berths: Record<string, unknown> } | null;
	cameraWaterHeight?: number;
	audio?: { muted?: boolean } | null;
	/** DolphinAppUI; its .ui is Tidewater's own UI */
	ui?: { ui?: { toast?(text: string, ms?: number): void } } | null;
}

interface VendorUI {
	setMode(label: string): void;
	setPrompt(key: string | null, text?: string): void;
	setBoatGauges(o: { visible: boolean; throttle?: number; rpm?: number; speedKnots?: number; heading?: number }): void;
	setDepth(o: { visible: boolean; meters?: number }): void;
}

/** a page of the field guide, contributed by its owner (arcade.guide.set(id, fn)) */
export interface GuideSection { title: string; rows: [string, string][] }

interface FleetLike {
	active: (Craft & { speed: number }) | null;
	nearest: Craft | null;
	prompt: PromptData | null;
	crafts: Craft[];
	events: Record<string, unknown>[];
	world: { berths: Record<string, unknown> };
	ctx: { source: string };
	drive(dt: number, paused: boolean): void;
	queueQueries(): void;
	sample(): ActivitySample | null;
}

export class Arcade {
	readonly kernel: Kernel;
	readonly body: BodyLayer;
	readonly progress: Progress;
	session: Session;
	readonly fleet: FleetLike;
	/** sign that turns "angle toward increasing sim yaw" into a lean: -1 once steering is in screen terms */
	steerSign = 1;
	/** pages of the field guide, by owner */
	readonly guide = new Map<string, () => GuideSection | null>();
	/** true while the default prompt renderer is in use: Tidewater's own prompt pill shows hud.prompt */
	promptInVendorPill = true;

	// ---- set by the modules that own them (absent if that module is not in the build)
	passages?: Passages;
	breach?: Breach;
	finish: () => void = () => {};
	openGuide: () => void = () => {};
	toggleBreach: () => void = () => {};

	private lastSignalAt = -Infinity;
	private lastSignalTs = -1;
	private profileFor = 'dolphin';
	private lastKind = '';
	private lastMode = '';
	private activeNowT = 0;
	private lastActiveSec = 0;
	private events: { t: number; type: string; detail: string }[] = [];
	private fleetPrompt: PromptData | null = null;
	private lastBodyPhase = 'off';
	private everLost = false;

	constructor(readonly app: ArcadeHost) {
		const qs = app.qs;
		const k = this.kernel = pageKernel();
		registerModules(k); // (already done while the world was built; harmless to ask again)

		this.body = new BodyLayer({ baseUrl: import.meta.env.BASE_URL, qs });
		// the dolphin's kick: detector v2 unless ?kick=legacy
		this.body.setProfile('dolphin', this.body.legacyKick ? {} : { swim: { v2: { source: 'either' } } });
		k.hud.help.set(DOLPHIN_HELP.title, DOLPHIN_HELP.lines);
		// nothing reaches the dolphin before the standing start has taken "upright"
		if (app.dolphin && app.dolphin.controls.setBodyGate) app.dolphin.controls.setBodyGate(() => !this.body.gateClosed());
		if (app.dolphin && app.dolphin.controls.setKickModel) app.dolphin.controls.setKickModel(this.body.legacyKick ? 'legacy' : 'effort');
		// steering in screen terms (?turn=legacy keeps the Checkpoint 10 sense, where D and a right lean turn left on screen)
		this.steerSign = k.flags.get('turn') === 'legacy' ? 1 : -1;
		if (app.dolphin && app.dolphin.controls.setScreenTurn) app.dolphin.controls.setScreenTurn(this.steerSign < 0);
		// the standing start, as events
		this.body.onState((s) => {
			if (s.phase === this.lastBodyPhase) return;
			if (s.phase === 'ready') { if (this.everLost) k.bus.emit('body:found', {}); k.bus.emit('body:calibrated', { calibrations: s.calibrations }); }
			else if (s.phase === 'lost') { this.everLost = true; k.bus.emit('body:lost', {}); }
			this.lastBodyPhase = s.phase;
		});

		// ---- what the world remembers (browser storage only; ?noSave keeps a run from writing)
		let store: Storage | null = null;
		try { store = k.flags.has('noSave') ? null : window.localStorage; } catch { store = null; }
		this.progress = new Progress(store, () => k.clock.now());
		this.session = new Session(this.progress, k.clock.now());

		// ---- the craft at the float (built during loading by world/preload.js from the registry)
		this.fleet = new Fleet(app as never, (app.arcadeWorld ?? { crafts: [], berths: {} }) as never, k) as unknown as FleetLike;
		k.hud.project = (x, y, z) => this.project(x, y, z);

		// every calibrated body signal that reaches this page (the body layer's own, or an external producer's)
		window.addEventListener('message', (ev: MessageEvent) => {
			const d = ev.data as { t?: string; signal?: BodySignal };
			if (!d || d.t !== ENVELOPE || !d.signal || d.signal.ts === this.lastSignalTs) return;
			this.lastSignalTs = d.signal.ts;
			this.lastSignalAt = performance.now();
			this.session.onSignal(d.signal);
		});

		this.addState();
		// ---- every owner's part: interface renderers, places, passages, Breach, the ending …
		installModules(k, this);

		// a recorded clip as the camera (end-to-end tests): ?bodyVideo=<same-origin url>
		const clip = k.flags.get('bodyVideo');
		if (clip) void this.body.startVideo(clip);
	}

	// ------------------------------------------------------------------ who the player is right now

	/** who and where the player is (the dolphin, the walker, Tidewater's boat, or the craft in hand) */
	sample(): ActivitySample {
		const a = this.app;
		const cs = this.fleet.sample();
		if (a.playerMode === 'arcade' && cs) return cs;
		if (a.playerMode === 'dolphin' && a.dolphin) {
			const d = a.dolphin.state();
			return { kind: 'swim', x: d.x, y: d.y, z: d.z, speed: d.speed };
		}
		if (a.player.mode === 'boat' || a.player.mode === 'deck') {
			const p = a.boatCtl.position;
			return { kind: 'boat', x: p.x, y: p.y, z: p.z, speed: Math.abs(a.boatCtl.speed) };
		}
		const p = a.player.position;
		return { kind: 'walk', x: p.x, y: p.y, z: p.z, speed: a.player.velocity.length() };
	}

	/** the player, in words: 'Dolphin', 'Single scull', 'On foot' */
	label(kind: string): string {
		if (this.app.playerMode === 'arcade' && this.fleet.active) return this.fleet.active.name;
		return kind === 'swim' ? 'Dolphin' : kind === 'boat' ? 'Boat' : kind === 'walk' ? 'On foot' : kind;
	}

	/** ms since a calibrated body signal last arrived */
	signalAgeMs(): number {
		return performance.now() - this.lastSignalAt;
	}

	/** a card is open (the fleet offers nothing while one is) */
	modalOpen(): boolean {
		return this.kernel.hud.card.open !== 'none';
	}

	/** a fresh session (the ending starts one behind its card) */
	startSession(): void {
		this.session = new Session(this.progress, this.kernel.clock.now());
		this.lastActiveSec = 0;
	}

	// ------------------------------------------------------------------ before rendering

	/** the craft (physics, floating, the active craft's camera), then every system's drive() */
	drive(dt: number, paused: boolean): void {
		this.fleet.drive(dt, paused);
		// the body profile and the help follow who the player is
		const who = this.app.playerMode === 'arcade' && this.fleet.active ? this.fleet.active.id : 'dolphin';
		if (who !== this.profileFor) {
			this.profileFor = who;
			const c = this.fleet.active;
			if (who === 'dolphin' || !c) {
				this.body.setProfile('dolphin', this.body.legacyKick ? {} : { swim: { v2: { source: 'either' } } });
				this.body.setModel('lite');
				this.kernel.hud.help.set(DOLPHIN_HELP.title, DOLPHIN_HELP.lines);
			} else {
				// rowing reads the hands' reach toward the camera: that needs the full pose model (the lite
				// model's wrist depth collapses), and the default core configuration
				this.body.setProfile(who, c.bodyConfig ? c.bodyConfig() : {});
				this.body.setModel(c.kind === 'row' ? 'full' : 'lite');
				const h = c.help();
				this.kernel.hud.help.set(h.title, h.lines);
				if (this.body.state().phase === 'ready') this.kernel.hud.help.show(9000);
			}
		}
		for (const s of this.kernel.registry.systems.list()) s.drive?.(dt, paused);
	}

	queueQueries(): void {
		this.fleet.queueQueries();
		for (const s of this.kernel.registry.systems.list()) s.queueQueries?.();
	}

	/** what Tidewater's own prompt pill should show for the arcade layer (null: nothing, or another renderer draws prompts) */
	vendorPrompt(): PromptData | null {
		return this.promptInVendorPill ? this.kernel.hud.prompt.get() : null;
	}

	/** Tidewater's own mode chip, prompt pill and boat gauges, filled by the active craft */
	fillVendorUI(ui: VendorUI): void {
		const c = this.fleet.active;
		if (!c) return;
		ui.setMode(`${c.name} · ${c.status()}`);
		const pr = this.vendorPrompt();
		if (pr) ui.setPrompt(pr.key, pr.text);
		else if (this.body.state().phase === 'ready' && this.signalAgeMs() < 400) ui.setPrompt('●', 'Body input live');
		else ui.setPrompt(null);
		const g = c.gauges ? c.gauges() : null;
		ui.setBoatGauges(g ? { visible: true, ...g } : { visible: false });
		ui.setDepth({ visible: false });
	}

	// ------------------------------------------------------------------ per frame, after rendering

	update(dt: number): void {
		const k = this.kernel, a = this.app, hud = k.hud;
		k.time.t += dt;
		this.body.update(dt);
		const s = this.sample();
		const paused = hud.card.pauses;
		if (!paused) this.session.update(dt, s);
		for (const e of this.fleet.events.splice(0)) this.onCraftEvent(e);
		if (this.session.activeSec > this.lastActiveSec + 1e-6) this.activeNowT = 0.6;
		this.lastActiveSec = this.session.activeSec;
		this.activeNowT -= dt;
		if (a.playerMode !== this.lastMode) {
			if (this.lastMode) k.bus.emit('mode:change', { mode: a.playerMode, prev: this.lastMode });
			this.lastMode = a.playerMode;
		}

		// ---- places: arrival is detected here, for everyone (a change of travel kind re-reads where
		// we are without firing arrivals)
		const places = k.registry.places;
		if (s.kind !== this.lastKind) {
			places.resync(s);
			this.lastKind = s.kind;
		}
		const ev = places.update(s);
		for (const p of ev.arrived) this.arrive(p);

		// ---- every owner's per-frame logic
		const f: FrameInfo = { dt, t: k.time.t, player: s, mode: a.playerMode, paused, places: ev };
		for (const sys of k.registry.systems.list()) sys.update?.(f);

		// ---- the craft in hand: its read-outs, the way home when it is a long way out, its prompt
		const c = a.playerMode === 'arcade' ? this.fleet.active : null;
		hud.gauges.set(c && c.readout && !this.modalOpen() ? (c.readout() as [string, string][]) : null);
		const home = c && c.homeMark ? c.homeMark() : null;
		if (home) k.markers.set({ id: 'fleet:home', kind: 'label', x: home.x, y: home.y, z: home.z, label: home.label, clamp: true });
		else k.markers.clear('fleet:home');
		const fp = this.fleet.prompt;
		if ((fp ? `${fp.key}|${fp.text}` : '') !== (this.fleetPrompt ? `${this.fleetPrompt.key}|${this.fleetPrompt.text}` : '')) {
			// (another owner's prompt is left alone when the fleet has nothing to say)
			if (fp) { this.fleetPrompt = { key: fp.key, text: fp.text }; hud.prompt.set(this.fleetPrompt); }
			else { if (hud.prompt.get() === this.fleetPrompt) hud.prompt.set(null); this.fleetPrompt = null; }
		}

		hud.bar.set({ label: this.label(s.kind), activeSec: this.session.activeSec, activeNow: this.activeNowT > 0 });
		k.markers.sync();
		const cam = a.camera.position, wh = a.cameraWaterHeight ?? 0;
		k.sound.update(dt, { x: cam.x, y: cam.y, z: cam.z, underwater: cam.y < wh, depth: Math.max(0, wh - cam.y) });
	}

	/** what the craft said this frame (the fleet's own list, and each craft's ctx.events), as bus events */
	private onCraftEvent(e: Record<string, unknown>): void {
		const bus = this.kernel.bus;
		const craft = String(e.craft ?? (this.fleet.active ? this.fleet.active.id : ''));
		switch (e.type) {
			case 'board': this.log('board', craft); bus.emit('craft:board', { craft, kind: String(e.kind ?? ''), name: String(e.name ?? craft) }); break;
			case 'leave': this.log('leave', craft); bus.emit('craft:leave', { craft, kind: String(e.kind ?? ''), forced: !!e.forced }); break;
			case 'refuse': bus.emit('craft:refuse', { craft, why: String(e.why ?? '') }); break;
			case 'stroke': bus.emit('stroke', { craft, force: Number(e.force) || 0 }); break;
			case 'catch': bus.emit('row:catch', { craft }); break;
			case 'flap': this.session.work('flap'); bus.emit('flap', { quality: Number(e.quality ?? 1) }); break;
			case 'flight': {
				const what = String(e.what);
				this.log('flight', what + (e.kmh ? ' ' + e.kmh : ''));
				if (e.say) this.kernel.hud.toast.show({ text: String(e.say), ms: 2600 });
				if (what === 'starter') bus.emit('craft:engine', { craft, state: 'starting' });
				else if (what === 'engine-on') bus.emit('craft:engine', { craft, state: 'on' });
				else if (what === 'engine-off') bus.emit('craft:engine', { craft, state: 'off' });
				else if (what === 'airborne') bus.emit('craft:takeoff', { craft });
				else if (what === 'alighted' || what === 'alighted-hard') bus.emit('craft:alight', { craft, hard: what === 'alighted-hard', kmh: Number(e.kmh) || 0 });
				else if (what === 'mishap') bus.emit('craft:mishap', { craft, say: String(e.say ?? '') });
				else if (what === 'towed' || what === 'reset') bus.emit('craft:reset', { craft, why: what });
				break;
			}
			default: break;
		}
	}

	private arrive(p: Place): void {
		const k = this.kernel;
		const first = this.session.place(p.id);
		this.progress.save();
		const places = k.registry.places;
		const found = Object.keys(this.progress.data.places).filter((id) => places.byId(id)).length;
		k.hud.place.show({ name: p.name, text: p.text, first, found, total: places.list.length });
		this.log('place', `${p.id}${first ? ' first' : ''}`);
		k.bus.emit('place:arrive', { place: p.id, name: p.name, first });
		if (first) k.bus.emit('place:first', { place: p.id, name: p.name, found, total: places.list.length });
	}

	// ------------------------------------------------------------------ helpers

	/** world point → CSS pixels (null when behind the camera) */
	project(x: number, y: number, z: number): { x: number; y: number; dist: number } | null {
		const v = this.app.camera.matrixWorldInverse.elements, p = this.app.camera.projectionMatrix.elements;
		const vx = v[0] * x + v[4] * y + v[8] * z + v[12];
		const vy = v[1] * x + v[5] * y + v[9] * z + v[13];
		const vz = v[2] * x + v[6] * y + v[10] * z + v[14];
		const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12];
		const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13];
		const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
		if (cw <= 0.05) return null;
		return { x: (cx / cw * 0.5 + 0.5) * window.innerWidth, y: (1 - (cy / cw * 0.5 + 0.5)) * window.innerHeight, dist: Math.hypot(vx, vy, vz) };
	}

	/** one line in the arcade's own short log (window.__ARCADE.state().events); the bus is the fuller record */
	log(type: string, detail: string): void {
		this.events.push({ t: Math.round(this.kernel.time.t * 10) / 10, type, detail });
		if (this.events.length > 200) this.events.shift();
	}

	// ------------------------------------------------------------------ what the harness reads

	/** the blocks of state this file owns; every other owner adds its own (kernel.registry.state.add) */
	private addState(): void {
		const k = this.kernel, st = k.registry.state, fleet = this.fleet;
		st.add('body', () => this.body.state());
		st.add('session', () => { const s = this.session; return { playSec: s.playSec, activeSec: s.activeSec, kicks: s.kicks, strokes: s.strokes, steps: s.steps, breaches: s.breaches, bestBreachM: s.bestBreachM, places: s.places, distanceM: s.distanceM }; });
		st.add('week', () => this.progress.thisWeek());
		st.add('tideWeeks', () => this.progress.tideWeeks());
		st.add('events', () => this.events.slice(-40));
		st.add('card', () => k.hud.card.open);
		st.add('craft', () => (fleet.active ? { id: fleet.active.id, ...fleet.active.pose(), speed: fleet.active.speed, status: fleet.active.status(), source: fleet.ctx.source, readout: fleet.active.readout ? fleet.active.readout() : [], ...(fleet.active.telemetry ? fleet.active.telemetry() : {}) } : null));
		st.add('near', () => (fleet.nearest ? fleet.nearest.id : null));
		st.add('prompt', () => fleet.prompt);
		st.add('mode', () => this.app.playerMode);
		st.add('berths', () => fleet.world.berths);
		st.add('fleet', () => fleet.crafts.map((c) => c.id));
		// ---- new at Keel: the last events on the bus, the clock, the flags in force, what the interface was told
		st.add('bus', () => k.bus.recent(24));
		st.add('clock', () => ({ date: k.clock.dayKey(), week: k.clock.weekKey(), seed: k.clock.seed(), set: k.clock.overridden, t: Math.round(k.time.t * 100) / 100 }));
		st.add('flags', () => k.flags.active());
		st.add('hud', () => k.hud.snapshot());
		st.add('markers', () => k.markers.list().map((m) => ({ id: m.id, kind: m.kind, x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10, z: Math.round(m.z * 10) / 10, label: m.label ?? null })));
	}

	/** Eval / harness surface: every state block, or only the named ones (a playtest policy lists
	 *  what it needs, so the 30 samples a second stay small). */
	state(only?: string[]): Record<string, unknown> {
		return this.kernel.registry.state.snapshot(only);
	}
}

export function installArcade(app: ArcadeHost): Arcade | null {
	if (app.qs.has('noArcade')) return null;
	const arcade = new Arcade(app);
	(app as unknown as { arcade: Arcade }).arcade = arcade;
	(window as unknown as { __ARCADE: Arcade }).__ARCADE = arcade;
	return arcade;
}
