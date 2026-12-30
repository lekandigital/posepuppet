// BodyArcade Tidewater Dolphin — boot (Checkpoint 10). Derived from Tidewater's src/main.js:
// the same loader / UI / bench flow, with DolphinApp in place of App and DolphinAppUI in
// place of AppUI. The start overlay's click no longer requests pointer lock (no mouse look).

import '../vendor/tidewater/src/core/BenchSeed.js';
import { DolphinApp } from './DolphinApp.js';
import { UI } from '../vendor/tidewater/src/ui/UI.js';
import { DolphinAppUI } from './DolphinAppUI.js';
import { installCredits } from './credits';
import { installArcade } from './arcade';

// ?bench runs in background tabs too (automation): rAF does not fire in a hidden page
if ( /[?&]bench\b/.test( location.search ) ) {

	const raf = window.requestAnimationFrame.bind( window ), caf = window.cancelAnimationFrame.bind( window );
	window.requestAnimationFrame = ( cb ) => document.visibilityState === 'hidden' ? ( setTimeout( () => cb( performance.now() ), 16 ) as unknown as number ) : raf( cb );
	window.cancelAnimationFrame = ( id ) => ( clearTimeout( id ), caf( id ) );

}

const ui = new UI();
const app = new DolphinApp();
( window as unknown as { __ui: UI } ).__ui = ui;
installCredits( ui );

// Plays from first paint, alongside the game download and shader compilation (index.html).
const sequence = ( window as unknown as { loadingSequence: {
	report( load: number ): void;
	ready(): Promise<void>;
	full(): Promise<void>;
	stop(): void;
} } ).loadingSequence;

function showProgress( p: number, text?: string ) {

	sequence.report( p );
	if ( text ) ui.setLoading( p, text );

}

app.init( showProgress as () => void ).then( async () => {

	app.ui = new DolphinAppUI( app, ui );
	// BodyArcade arcade layer (additive; ?noArcade leaves it out entirely)
	const arcade = installArcade( app as never ) as { uiReady?: Promise<void> } | null;
	const benchmark = app.qs.has( 'bench' );
	showProgress( 0.98, 'Opening the bay…' );
	if ( ! benchmark ) await arcade?.uiReady; // the menu, where it takes time to mount
	await sequence.ready();
	// The bar runs out to the end while the first live frames are drawn, then the loader cuts straight to them.
	await Promise.all( [ sequence.full(), benchmark ? null : app.start() ] );
	// Cut in the same frame as a finished drawing of the bay, so there is never an empty one between them.
	await new Promise( requestAnimationFrame );
	ui.hideLoader();
	// The loader stays in the DOM. Release its animations when play starts.
	sequence.stop();
	// frame-time benchmark and reference shots (Tidewater's core/Bench.js): it drives the frames itself
	if ( benchmark ) {

		const { Bench } = await import( '../vendor/tidewater/src/core/Bench.js' );
		const w = window as unknown as { __bench: unknown; __job: unknown };
		const bench = new Bench( app );
		w.__bench = bench;
		if ( app.qs.has( 'auto' ) ) w.__job = bench.auto( app.qs.get( 'auto' ), { runs: Number( app.qs.get( 'runs' ) ) || 1 } );
		if ( app.qs.has( 'wdbg' ) && app.waterMaterial ) app.waterMaterial.debugMode.value = Number( app.qs.get( 'wdbg' ) );
		if ( app.qs.has( 'shots' ) ) w.__job = bench.shots( app.qs.get( 'shots' )!.split( ',' ), { tag: app.qs.get( 'tag' ) || 'shot', dt: Number( app.qs.get( 'dt' ) ) || 0, seq: Number( app.qs.get( 'seq' ) ) || 1, every: Number( app.qs.get( 'every' ) ) || 1 } );

	}
	ui.showStartOverlay( () => {

		if ( app.audio ) app.audio.resume();

	} );

} ).catch( ( e: Error ) => {

	sequence.stop();
	console.error( e );
	ui.setLoadingError( 'Something went wrong: ' + e.message );

} );
