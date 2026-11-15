// The body layer's interface: the camera chip, the standing-start overlay, and body help.
// Plain DOM over the canvas; pointer events only on the chip.

import type { BodyLayer, BodyLayerState } from '../body/BodyLayer';
import './arcade.css';

export interface HelpLine { move: string; does: string }

const FIG = `
<svg class="ba-stand-fig" viewBox="0 0 132 176" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
	<circle class="ring-bg" cx="66" cy="88" r="62" />
	<circle class="ring" cx="66" cy="88" r="62" stroke-dasharray="389.6" stroke-dashoffset="389.6" transform="rotate(-90 66 88)" />
	<g class="body">
		<circle cx="66" cy="44" r="10" />
		<path d="M66 54 V104 M66 62 L46 92 M66 62 L86 92 M66 104 L54 142 M66 104 L78 142" />
	</g>
</svg>`;

const TEXT: Record<string, { h: string; p: string }> = {
	starting: { h: 'Starting the camera', p: 'Everything stays on this computer. No picture ever leaves it.' },
	finding: { h: 'Step back into view', p: 'Head to knees is enough. Light in front of you helps.' },
	standing: { h: 'Stand tall', p: 'Arms relaxed, facing the screen. Hold for a moment.' },
	ready: { h: 'Got you', p: 'This is your upright. Lean from here.' },
	lost: { h: 'Come back into view', p: 'The game is gliding until it sees you again.' },
	denied: { h: 'Camera blocked', p: 'The keyboard still works. Allow the camera in the browser to play with your body.' },
	error: { h: 'The camera did not start', p: 'The keyboard still works.' },
};

export class BodyUI {
	readonly root: HTMLDivElement;
	private cam: HTMLDivElement;
	private camLabel: HTMLSpanElement;
	private stand: HTMLDivElement;
	private ring: SVGCircleElement;
	private standH: HTMLHeadingElement;
	private standP: HTMLParagraphElement;
	private help: HTMLDivElement;
	private helpList: HTMLUListElement;
	private helpTitle: HTMLHeadingElement;
	private helpTimer = 0;
	private readyAt = 0;
	private lastPhase = 'off';

	constructor(private body: BodyLayer, private opts: { allowCamera: boolean }) {
		const root = this.root = document.createElement('div');
		root.className = 'ba-layer';
		root.innerHTML = `
			<div class="ba-cam ba-glass" role="button" tabindex="0"><span class="ba-cam-dot"></span><span class="ba-cam-label"></span></div>
			<div class="ba-stand ba-glass">${FIG}<h3></h3><p></p></div>
			<div class="ba-help ba-glass"><h4></h4><ul></ul></div>`;
		document.body.appendChild(root);
		this.cam = root.querySelector('.ba-cam')!;
		this.camLabel = root.querySelector('.ba-cam-label')!;
		this.stand = root.querySelector('.ba-stand')!;
		this.ring = root.querySelector('.ring')!;
		this.standH = this.stand.querySelector('h3')!;
		this.standP = this.stand.querySelector('p')!;
		this.help = root.querySelector('.ba-help')!;
		this.helpList = this.help.querySelector('ul')!;
		this.helpTitle = this.help.querySelector('h4')!;
		const click = () => {
			const st = this.body.state();
			if (st.source === 'none' || st.phase === 'denied' || st.phase === 'error') {
				if (this.opts.allowCamera) void this.body.startCamera();
			} else if (st.phase === 'ready') this.showHelp(9000);
		};
		this.cam.addEventListener('click', click);
		this.cam.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(); } });
		this.body.onState((s) => this.render(s));
		this.render(this.body.state());
	}

	/** what the body does in the current activity (shown after calibration, and on a click of the chip) */
	setHelp(title: string, lines: HelpLine[]): void {
		this.helpTitle.textContent = title;
		this.helpList.innerHTML = lines.map((l) => `<li><b>${esc(l.move)}</b><span>${esc(l.does)}</span></li>`).join('');
	}

	showHelp(ms = 9000): void {
		if (!this.helpList.children.length) return;
		this.help.classList.add('is-on');
		window.clearTimeout(this.helpTimer);
		this.helpTimer = window.setTimeout(() => this.help.classList.remove('is-on'), ms);
	}

	private render(s: BodyLayerState): void {
		this.cam.dataset.phase = s.phase;
		this.cam.style.display = s.source === 'inject' || (!this.opts.allowCamera && s.source === 'none') ? 'none' : '';
		this.camLabel.innerHTML =
			s.source === 'none' ? 'Play with your body <small>use my camera</small>'
			: s.phase === 'ready' ? 'Body control on <small>what do I do?</small>'
			: s.phase === 'denied' ? 'Camera blocked <small>try again</small>'
			: s.phase === 'error' ? 'Camera did not start <small>try again</small>'
			: s.phase === 'lost' ? 'Looking for you'
			: 'Getting ready';
		const show = s.phase === 'starting' || s.phase === 'finding' || s.phase === 'standing' || s.phase === 'lost' || s.phase === 'denied' || s.phase === 'error'
			|| (s.phase === 'ready' && performance.now() - this.readyAt < 900);
		if (s.phase === 'ready' && this.lastPhase !== 'ready') {
			this.readyAt = performance.now();
			window.setTimeout(() => { this.render(this.body.state()); this.showHelp(10000); }, 950);
		}
		this.lastPhase = s.phase;
		const on = show || (s.phase === 'ready' && performance.now() - this.readyAt < 900);
		this.stand.classList.toggle('is-on', on && s.source !== 'none');
		this.stand.dataset.phase = s.phase;
		const t = TEXT[s.phase];
		if (t) { this.standH.textContent = t.h; this.standP.textContent = t.p; }
		const prog = s.phase === 'ready' ? 1 : s.phase === 'standing' ? s.standing : 0;
		this.ring.style.strokeDashoffset = String(389.6 * (1 - prog));
	}
}

function esc(s: string): string {
	return s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
}
