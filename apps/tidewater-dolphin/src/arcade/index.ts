// BodyArcade arcade layer for Tidewater — the entry point. Everything under src/arcade/ is
// additive: with ?noArcade the page is the Checkpoint 10 app exactly (nothing here is constructed).
//
// DolphinApp calls arcade.update(dt) once per frame; main.ts calls installArcade() after the UI exists.

import { BodyLayer } from './body/BodyLayer';
import { BodyUI } from './ui/bodyUI';

export interface ArcadeHost {
	qs: URLSearchParams;
	dolphin: { controls: { setBodyGate?: (fn: (() => boolean) | null) => void; setKickModel?: (m: 'legacy' | 'effort') => void } } | null;
	playerMode: string;
}

export class Arcade {
	readonly body: BodyLayer;
	readonly bodyUI: BodyUI;

	constructor(readonly app: ArcadeHost) {
		const qs = app.qs;
		this.body = new BodyLayer({ baseUrl: import.meta.env.BASE_URL, qs });
		// the dolphin's kick: detector v2 unless ?kick=legacy
		this.body.setProfile('dolphin', this.body.legacyKick ? {} : { swim: { v2: { source: 'either' } } });
		// development and automated runs never offer the camera unless asked (?camera)
		this.bodyUI = new BodyUI(this.body, { allowCamera: !qs.has('noCamera') });
		this.bodyUI.setHelp('Your body, as a dolphin', [
			{ move: 'Kick', does: 'Dip your knees or ripple your body. Faster or deeper swims faster.' },
			{ move: 'Lean sideways', does: 'Turn.' },
			{ move: 'Lean forward / back', does: 'Dive / climb.' },
			{ move: 'Crouch / stand tall', does: 'Sink / rise without turning the nose.' },
			{ move: 'Both hands forward', does: 'A burst of speed.' },
			{ move: 'Dive, then climb fast', does: 'Breach.' },
		]);
		// nothing reaches the dolphin before the standing start has taken "upright"
		if (app.dolphin && app.dolphin.controls.setBodyGate) app.dolphin.controls.setBodyGate(() => !this.body.gateClosed());
		if (app.dolphin && app.dolphin.controls.setKickModel) app.dolphin.controls.setKickModel(this.body.legacyKick ? 'legacy' : 'effort');
		// a recorded clip as the camera (end-to-end tests): ?bodyVideo=<same-origin url>
		const clip = qs.get('bodyVideo');
		if (clip) void this.body.startVideo(clip);
	}

	update(dt: number): void {
		this.body.update(dt);
	}

	/** eval / harness surface */
	state(): unknown {
		return { body: this.body.state() };
	}
}

export function installArcade(app: ArcadeHost): Arcade | null {
	if (app.qs.has('noArcade')) return null;
	const arcade = new Arcade(app);
	(app as unknown as { arcade: Arcade }).arcade = arcade;
	(window as unknown as { __ARCADE: Arcade }).__ARCADE = arcade;
	return arcade;
}
