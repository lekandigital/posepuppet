// BodyArcade arcade layer for Tidewater — the entry point. Everything under src/arcade/ is
// additive: with ?noArcade the page is the Checkpoint 10 app exactly (nothing here is constructed).
//
// DolphinApp calls arcade.update(dt) once per frame; main.ts calls installArcade() after the UI exists.

import { WORLD } from '../../vendor/tidewater/src/world/WorldLayout.js';
import type { BodySignal } from '@bodyarcade/body-input';
import { BodyLayer } from './body/BodyLayer';
import { BodyUI } from './ui/bodyUI';
import { ArcadeHud } from './ui/hud';
import { Progress } from './core/Progress';
import { Session, type ActivitySample } from './core/Session';
import { Places, tidewaterPlaces, type Place } from './play/Places';
import { Passages, TIDEWATER_PASSAGES } from './play/Passages';
import { Breach } from './play/Breach';
import { Fleet } from './world/Fleet.js';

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
interface DolphinEval { phase: 'swim' | 'air'; x: number; y: number; z: number; speed: number; kickCount: number; waterlineM: number; depthHere: number }

export interface ArcadeHost {
	qs: URLSearchParams;
	playerMode: string;
	camera: { matrixWorldInverse: { elements: ArrayLike<number> }; projectionMatrix: { elements: ArrayLike<number> } };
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
	input?: { hit(code: string): boolean };
	terrainData?: { heightAt(x: number, z: number): number };
	arcadeWorld?: { crafts: unknown[] } | null;
}

interface VendorUI {
	setMode(label: string): void;
	setPrompt(key: string | null, text?: string): void;
	setBoatGauges(o: { visible: boolean; throttle?: number; rpm?: number; speedKnots?: number; heading?: number }): void;
	setDepth(o: { visible: boolean; meters?: number }): void;
	toast?(text: string, ms?: number): void;
}

export class Arcade {
	readonly body: BodyLayer;
	readonly bodyUI: BodyUI;
	readonly hud: ArcadeHud;
	readonly progress: Progress;
	session: Session;
	readonly places: Places;
	readonly passages: Passages;
	readonly breach: Breach;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	readonly fleet: any;
	private lastSignalAt = -Infinity;
	private profileFor = 'dolphin';

	private lastSignalTs = -1;
	private airborne = false;
	private airPeak = 0;
	private lastKind = '';
	private activeNowT = 0;
	private lastActiveSec = 0;
	private events: { t: number; type: string; detail: string }[] = [];
	private t = 0;
	/** sign that turns "angle toward increasing sim yaw" into a lean: -1 once steering is in screen terms */
	steerSign = 1;
	private deepMark: { x: number; y: number; z: number } | null = null;
	private deepT = 0;

	constructor(readonly app: ArcadeHost) {
		const qs = app.qs;
		this.body = new BodyLayer({ baseUrl: import.meta.env.BASE_URL, qs });
		// the dolphin's kick: detector v2 unless ?kick=legacy
		this.body.setProfile('dolphin', this.body.legacyKick ? {} : { swim: { v2: { source: 'either' } } });
		// development and automated runs never offer the camera when told not to (?noCamera)
		this.bodyUI = new BodyUI(this.body, { allowCamera: !qs.has('noCamera') });
		this.bodyUI.setHelp(DOLPHIN_HELP.title, DOLPHIN_HELP.lines);
		// nothing reaches the dolphin before the standing start has taken "upright"
		if (app.dolphin && app.dolphin.controls.setBodyGate) app.dolphin.controls.setBodyGate(() => !this.body.gateClosed());
		if (app.dolphin && app.dolphin.controls.setKickModel) app.dolphin.controls.setKickModel(this.body.legacyKick ? 'legacy' : 'effort');
		// steering in screen terms (?turn=legacy keeps the Checkpoint 10 sense, where D and a right lean turn left on screen)
		this.steerSign = qs.get('turn') === 'legacy' ? 1 : -1;
		if (app.dolphin && app.dolphin.controls.setScreenTurn) app.dolphin.controls.setScreenTurn(this.steerSign < 0);

		// ---- what the world remembers (browser storage only; ?noSave keeps a run from writing)
		let store: Storage | null = null;
		try { store = qs.has('noSave') ? null : window.localStorage; } catch { store = null; }
		this.progress = new Progress(store);
		this.session = new Session(this.progress);
		this.places = new Places(tidewaterPlaces({
			additions: app.additions, whale: app.whale,
			world: { boatDock: WORLD.boatDock.position, pier: WORLD.pier, start: WORLD.start.position },
		}));
		this.passages = new Passages(TIDEWATER_PASSAGES, this.places, (key) => this.progress.data.records.passages[key]);
		this.breach = new Breach(this.progress.data.records.breachGameM, (h) => {
			const best = h > this.progress.data.records.breachGameM;
			if (best) { this.progress.data.records.breachGameM = h; this.progress.save(); }
			return best;
		});
		this.hud = new ArcadeHud(this.bodyUI.root, {
			onFinish: () => this.finish(),
			onDone: (felt, effort) => { if (felt !== undefined && effort !== undefined) { this.progress.feeling(felt, effort); this.progress.save(); } },
			onKeepGoing: () => {},
			onBreach: () => this.toggleBreach(),
			onGuide: () => this.openGuide(),
		});

		// ---- the craft at the float (built during loading by world/preload.js)
		this.fleet = new Fleet(app as never, (app.arcadeWorld ?? { crafts: [], berths: {} }) as never);

		// every calibrated body signal that reaches this page (the body layer's own, or an external producer's)
		window.addEventListener('message', (ev: MessageEvent) => {
			const d = ev.data as { t?: string; signal?: BodySignal };
			if (!d || d.t !== ENVELOPE || !d.signal || d.signal.ts === this.lastSignalTs) return;
			this.lastSignalTs = d.signal.ts;
			this.lastSignalAt = performance.now();
			this.session.onSignal(d.signal);
		});
		// a recorded clip as the camera (end-to-end tests): ?bodyVideo=<same-origin url>
		const clip = qs.get('bodyVideo');
		if (clip) void this.body.startVideo(clip);
	}

	// ------------------------------------------------------------------ who the player is right now

	private sample(): ActivitySample {
		const a = this.app;
		const cs = this.fleet.sample() as ActivitySample | null;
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

	private label(kind: string): string {
		if (this.app.playerMode === 'arcade' && this.fleet.active) return this.fleet.active.name as string;
		return kind === 'swim' ? 'Dolphin' : kind === 'boat' ? 'Boat' : kind === 'walk' ? 'On foot' : kind;
	}

	/** ms since a calibrated body signal last arrived */
	signalAgeMs(): number {
		return performance.now() - this.lastSignalAt;
	}

	modalOpen(): boolean {
		return this.hud.cardOpen !== 'none';
	}

	/** before rendering: the craft (physics, floating, the active craft's camera) */
	drive(dt: number, paused: boolean): void {
		this.fleet.drive(dt, paused);
		// the body profile and the help follow who the player is
		const who = this.app.playerMode === 'arcade' && this.fleet.active ? (this.fleet.active.id as string) : 'dolphin';
		if (who !== this.profileFor) {
			this.profileFor = who;
			const c = this.fleet.active;
			if (who === 'dolphin') {
				this.body.setProfile('dolphin', this.body.legacyKick ? {} : { swim: { v2: { source: 'either' } } });
				this.body.setModel('lite');
				this.bodyUI.setHelp(DOLPHIN_HELP.title, DOLPHIN_HELP.lines);
			} else {
				// rowing reads the hands' reach toward the camera: that needs the full pose model (the lite
				// model's wrist depth collapses), and the default core configuration
				this.body.setProfile(who, c.bodyConfig ? c.bodyConfig() : {});
				this.body.setModel(c.kind === 'row' ? 'full' : 'lite');
				const h = c.help();
				this.bodyUI.setHelp(h.title, h.lines);
				if (this.body.state().phase === 'ready') this.bodyUI.showHelp(9000);
			}
		}
	}

	queueQueries(): void {
		this.fleet.queueQueries();
	}

	/** Tidewater's own mode chip, prompt pill and boat gauges, filled by the active craft */
	fillVendorUI(ui: VendorUI): void {
		this.vendorUI = ui;
		const c = this.fleet.active;
		if (!c) return;
		ui.setMode(`${c.name} · ${c.status()}`);
		const pr = this.fleet.prompt;
		if (pr) ui.setPrompt(pr.key, pr.text);
		else if (this.body.state().phase === 'ready' && this.signalAgeMs() < 400) ui.setPrompt('●', 'Body input live');
		else ui.setPrompt(null);
		const g = c.gauges ? c.gauges() : null;
		ui.setBoatGauges(g ? { visible: true, ...g } : { visible: false });
		ui.setDepth({ visible: false });
	}

	// ------------------------------------------------------------------ per frame

	update(dt: number): void {
		this.t += dt;
		this.body.update(dt);
		const a = this.app;
		const s = this.sample();
		const paused = this.hud.cardOpen === 'ending';
		if (!paused) this.session.update(dt, s);
		for (const e of this.fleet.events.splice(0)) {
			if (e.type === 'board' || e.type === 'leave') this.log(e.type, e.craft);
			this.onCraftEvent(e);
		}
		if (this.session.activeSec > this.lastActiveSec + 1e-6) this.activeNowT = 0.6;
		this.lastActiveSec = this.session.activeSec;
		this.activeNowT -= dt;

		if (a.input) {
			if (a.input.hit('KeyB')) this.toggleBreach();
			if (a.input.hit('KeyG')) { if (this.hud.cardOpen === 'guide') this.hud.closeCard(true); else this.openGuide(); }
		}

		// ---- places and passages (a change of travel kind re-reads where we are without firing arrivals)
		if (s.kind !== this.lastKind) {
			this.places.resync(s);
			this.lastKind = s.kind;
		}
		const ev = this.places.update(s);
		for (const p of ev.arrived) this.arrive(p);
		const pe = this.passages.update(dt, s, s.kind, ev);
		if (pe.finished) {
			const prev = pe.finished.run.best;
			const best = this.session.passage(this.passages.key(pe.finished.run.def, s.kind), pe.finished.seconds, pe.finished.run.path, pe.finished.run.def.name);
			this.progress.save();
			this.hud.setRun(null, { def: pe.finished.run.def, seconds: pe.finished.seconds, best, prev });
			this.log('passage', `${pe.finished.run.def.id} ${pe.finished.seconds}s${best ? ' best' : ''}`);
		} else if (this.passages.run) this.hud.setRun(this.passages.run);
		else if (pe.abandoned) this.hud.setRun(null);
		this.hud.setGhost(this.passages.ghostAt(), (x, y, z) => this.project(x, y, z));

		// ---- the dolphin's breaches: every jump is measured, in the game or out of it
		let breachState = null;
		if (a.playerMode === 'dolphin' && a.dolphin) {
			const d = a.dolphin.state();
			if (d.phase === 'air') {
				if (!this.airborne) { this.airborne = true; this.airPeak = 0; }
				this.airPeak = Math.max(this.airPeak, d.y - d.waterlineM);
			} else if (this.airborne) {
				this.airborne = false;
				const h = Math.round(this.airPeak * 10) / 10;
				if (h > 0.2) { this.session.breach(h); this.log('breach', `${h} m`); }
			}
			if (this.breach.active) {
				breachState = this.breach.update(dt, {
					phase: d.phase, y: d.y, waterline: d.waterlineM, speed: d.speed, depth: d.waterlineM - d.y,
					kickRate: a.dolphin.controls.hudState().kickRate, kicks: d.kickCount, floor: d.depthHere,
				});
				// too shallow to jump: mark the nearest water deep enough (looked for once a second)
				if (breachState.shallow) {
					this.deepT -= dt;
					if (this.deepT <= 0) { this.deepT = 1; this.deepMark = this.nearestDeep(d.x, d.z); }
				} else this.deepMark = null;
			}
		} else if (this.breach.active) this.breach.stop();
		this.hud.setBreach(breachState);
		this.hud.setReadout(a.playerMode === 'arcade' && this.fleet.active && this.fleet.active.readout && !this.modalOpen() ? (this.fleet.active.readout() as [string, string][]) : null);
		// one mark on screen at a time: the way home for a craft a long way out, else Breach's deep water
		const home = this.fleet.active && this.fleet.active.homeMark ? (this.fleet.active.homeMark() as { x: number; y: number; z: number; label: string } | null) : null;
		if (home) this.hud.setMark(home, home.label, (x, y, z) => this.project(x, y, z));
		else this.hud.setMark(breachState && breachState.shallow ? this.deepMark : null, 'deep water', (x, y, z) => this.project(x, y, z));

		this.hud.setBar({
			label: this.label(s.kind), activeSec: this.session.activeSec, activeNow: this.activeNowT > 0,
			places: Object.keys(this.progress.data.places).filter((id) => this.places.byId(id)).length, placesTotal: this.places.list.length,
			breachOn: this.breach.active, breachAvailable: s.kind === 'swim',
		});
	}

	/** craft events (a stroke, a wing beat, a splash): hooks for sound and the session */
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	private craftListeners: ((e: any) => void)[] = [];
	private vendorUI: VendorUI | null = null;
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	onCraft(cb: (e: any) => void): void { this.craftListeners.push(cb); }
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	private onCraftEvent(e: any): void {
		if (e.type === 'flap') this.session.work('flap');
		if (e.type === 'flight') { this.log('flight', e.what + (e.kmh ? ' ' + e.kmh : '')); if (e.say) this.vendorUI?.toast?.(e.say, 2600); }
		for (const cb of this.craftListeners) cb(e);
	}

	private arrive(p: Place): void {
		const first = this.session.place(p.id);
		this.progress.save();
		const found = Object.keys(this.progress.data.places).filter((id) => this.places.byId(id)).length;
		this.hud.showPlace(p, first, found, this.places.list.length);
		this.log('place', `${p.id}${first ? ' first' : ''}`);
	}

	// ------------------------------------------------------------------ actions

	toggleBreach(): void {
		if (this.breach.active) this.breach.stop();
		else if (this.app.playerMode === 'dolphin') { this.breach.start(); this.log('breach-game', 'start'); }
	}

	openGuide(): void {
		const kind = this.sample().kind;
		this.hud.showGuide(this.places.list, this.progress, TIDEWATER_PASSAGES.filter((d) => this.places.byId(d.from) && this.places.byId(d.to)), this.label(kind), kind);
	}

	/** The ending: close the session into the record and show what it was. A new session starts behind the card. */
	finish(): void {
		const s = this.session.finish();
		const names: Record<string, string> = {};
		for (const p of this.places.list) names[p.id] = p.name;
		this.hud.showEnding(s, this.progress, names);
		this.log('finish', `${Math.round(s.activeSec)} active s`);
		this.session = new Session(this.progress);
		this.lastActiveSec = 0;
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

	/** nearest point (rings out to 140 m) where the sea floor is at least 8 m down */
	private nearestDeep(x: number, z: number): { x: number; y: number; z: number } | null {
		const t = this.app.terrainData;
		if (!t) return null;
		for (let r = 15; r <= 140; r += 12.5) {
			let best: { x: number; y: number; z: number } | null = null, bh = -8;
			for (let k = 0; k < 16; k++) {
				const a = (k / 16) * Math.PI * 2;
				const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
				const h = t.heightAt(px, pz);
				if (h < bh) { bh = h; best = { x: px, y: -1, z: pz }; }
			}
			if (best) return best;
		}
		return null;
	}

	private log(type: string, detail: string): void {
		this.events.push({ t: Math.round(this.t * 10) / 10, type, detail });
		if (this.events.length > 200) this.events.shift();
	}

	/** eval / harness surface */
	state(): unknown {
		const s = this.session;
		return {
			body: this.body.state(),
			session: { playSec: s.playSec, activeSec: s.activeSec, kicks: s.kicks, strokes: s.strokes, steps: s.steps, breaches: s.breaches, bestBreachM: s.bestBreachM, places: s.places, distanceM: s.distanceM },
			week: this.progress.thisWeek(), tideWeeks: this.progress.tideWeeks(),
			breach: this.breach.state(), passage: this.passages.run ? { id: this.passages.run.def.id, t: this.passages.run.t, best: this.passages.run.best } : null,
			events: this.events.slice(-40), card: this.hud.cardOpen, mark: this.deepMark,
			craft: this.fleet.active ? { id: this.fleet.active.id, ...this.fleet.active.pose(), speed: this.fleet.active.speed, status: this.fleet.active.status(), source: this.fleet.ctx.source, readout: this.fleet.active.readout ? this.fleet.active.readout() : [], ...(this.fleet.active.telemetry ? this.fleet.active.telemetry() : {}) } : null,
			near: this.fleet.nearest ? this.fleet.nearest.id : null, prompt: this.fleet.prompt, mode: this.app.playerMode,
			berths: this.fleet.world.berths, fleet: (this.fleet.crafts as { id: string }[]).map((c) => c.id),
		};
	}
}

export function installArcade(app: ArcadeHost): Arcade | null {
	if (app.qs.has('noArcade')) return null;
	const arcade = new Arcade(app);
	(app as unknown as { arcade: Arcade }).arcade = arcade;
	(window as unknown as { __ARCADE: Arcade }).__ARCADE = arcade;
	return arcade;
}
