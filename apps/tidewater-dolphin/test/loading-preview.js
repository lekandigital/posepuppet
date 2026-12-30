// The page around the loader in loading-preview.html. It drives the real sequence and its
// progress bar the way src/main.ts does. ?load=<seconds>, ?block to freeze the page now and then as
// a heavy build stage would, and ?late for a load whose shaders finish in a rush at the end.
import { UI } from '../vendor/tidewater/src/ui/UI.js';

const query = new URLSearchParams( location.search );
const seconds = Number( query.get( 'load' ) ) || 15;
const sequence = window.loadingSequence;
const loader = document.getElementById( 'loader' );
const ui = Object.create( UI.prototype ); // the loader's methods without the game's HUD
const sleep = ms => new Promise( resolve => setTimeout( resolve, ms ) );

document.getElementById( 'fps' ).remove();
document.getElementById( 'app' ).style.cssText = 'position:fixed;inset:0;background:url(/ui/keyart.jpg) center/cover';
const panel = document.createElement( 'div' );
panel.style.cssText = 'position:fixed;z-index:10001;top:16px;right:16px;padding:10px 14px;border-radius:10px;'
	+ 'background:rgb(2 20 33/82%);color:#fff;font:500 12px/1.7 system-ui;font-variant-numeric:tabular-nums';
panel.innerHTML = '<div>Pretend load: ' + [ 3, 15, 30, 60 ].map( s =>
	`<a href="?load=${ s }" style="color:${ s === seconds ? '#f0d500' : '#fff' };margin-left:8px">${ s } s</a>` ).join( '' )
	+ '</div><div id="now"></div>';
document.body.append( panel );

const began = performance.now();
const names = { drift: '1 · gradual', test: '2 · TV test', close: '3 · gradual' };
let load = 0;
const clock = setInterval( () => {

	panel.querySelector( '#now' ).textContent =
		`${ ( ( performance.now() - began ) / 1000 ).toFixed( 0 ) } s · load ${ Math.round( load * 100 ) }% · ${ names[ loader.dataset.part ] ?? 'no motion' } · ${ loader.dataset.colours ?? '' }`;

}, 100 );

// Real loads move in bursts, so this one does too.
while ( load < 0.98 ) {

	const t = Math.min( 1, ( performance.now() - began ) / 1000 / seconds );
	load = 0.98 * ( t + Math.sin( t * Math.PI * 6 ) / ( Math.PI * 8 ) );
	if ( query.has( 'late' ) ) load = 0.98 * t ** 4;
	if ( t === 1 ) load = 0.98;
	sequence.report( load );
	if ( query.has( 'block' ) ) for ( const end = performance.now() + 900; performance.now() < end; );
	await sleep( 100 );

}

loader.dataset.loaded = String( performance.now() );
await sequence.ready();
await sequence.full();
ui.hideLoader();
sequence.stop();
clearInterval( clock );
panel.querySelector( '#now' ).textContent = `Game open after ${ ( ( performance.now() - began ) / 1000 ).toFixed( 1 ) } s`;
