// The loading sequence at several load speeds, without running the game.
// With the dev server up: TIDEWATER_URL=http://127.0.0.1:5200 node test/loading.mjs
import assert from 'node:assert/strict';
import { launch } from '../../../tools/playtest/lib/browser.mjs';

const base = process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5199';
// slot: none, because the preview page loads no game and uses no GPU work of its own
const { browser } = await launch( { label: 'Loading sequence', slot: 'none' } );

// Record what is on screen every frame, read back from the two canvases.
const sampler = () => {

	const read = document.createElement( 'canvas' ).getContext( '2d', { willReadFrequently: true } );
	read.canvas.width = 2048;
	read.canvas.height = 1;
	const pixels = ( canvas, width ) => {

		read.clearRect( 0, 0, 2048, 1 );
		read.drawImage( canvas, 0, 0, width, 1 );
		return read.getImageData( 0, 0, width, 1 ).data;

	};
	const log = window.__log = [];
	const sample = () => {

		const loader = document.getElementById( 'loader' );
		if ( loader?.matches( '.tw-hidden' ) ) {

			const { opacity, visibility } = getComputedStyle( loader );
			window.__gone ??= { t: performance.now(), opacity: Number( opacity ), visibility };

		} else if ( loader?.dataset.part ) {

			const [ r, g, b, a ] = pixels( loader.querySelector( '.field' ), 1 );
			const color = a ? [ r, g, b ] : getComputedStyle( loader ).backgroundColor.match( /\d+/g ).map( Number );
			const ink = pixels( loader.querySelector( '.loader-level' ), 2048 );
			let bar = 0;
			for ( let i = 3; i < ink.length; i += 4 ) bar += ink[ i ] / 255 / 2048;
			log.push( { t: performance.now(), part: loader.dataset.part, color, bar, solid: [ loader, ...loader.querySelectorAll( ':scope > :not(.field)' ) ].every( el => getComputedStyle( el ).opacity === '1' ) } );

		}
		requestAnimationFrame( sample );

	};
	requestAnimationFrame( sample );

};

// Each run is a visitor of its own. `saved` is what an earlier visit left behind.
async function run( query, saved ) {

	const context = await browser.newContext( { viewport: { width: 640, height: 360 } } );
	await context.addInitScript( sampler );
	const page = await context.newPage();
	if ( saved ) await page.addInitScript( items => Object.entries( items ).forEach( item => localStorage.setItem( ...item ) ), saved );
	const errors = [];
	page.on( 'pageerror', error => errors.push( error.message ) );
	await page.goto( `${ base }/test/loading-preview.html?${ saved ? '' : 'noSave&' }${ query }`, { waitUntil: 'commit' } );
	await page.waitForFunction( () => document.querySelector( '#loader' )?.style.display === 'none', null, { timeout: 180000 } );
	const { log, gone, loaded } = await page.evaluate( () => ( { log: window.__log, gone: window.__gone, loaded: Number( document.getElementById( 'loader' ).dataset.loaded ) } ) );
	await context.close();
	assert.deepEqual( errors, [], query );
	return { log, gone, loaded };

}

const names = { '240,56,33': 'red', '241,125,0': 'orange', '240,213,0': 'yellow', '0,194,51': 'green', '0,174,240': 'blue' };
const clashes = [ 'red green', 'red blue', 'orange blue', 'yellow blue' ].flatMap( p => [ p, p.split( ' ' ).reverse().join( ' ' ) ] );
const distance = ( a, b ) => Math.hypot( ...a.map( ( c, i ) => c - b[ i ] ) );
try {

	const results = await Promise.all( [
		[ 3 ], [ 15 ], [ 30 ], [ 45 ],
		[ 15, '', { 'lumaswake.nextLoader': 'green' } ], // every other visit starts on green
		[ 28, '&late' ], [ 28, '&late', { 'lumaswake.nextLoader': 'orange', 'lumaswake.loadTime': '28000' } ], // a second visit knows how long the first took
	].map( async ( [ seconds, how = '', saved ] ) => {

		const { log, gone, loaded } = await run( `load=${ seconds }${ how }`, saved );
		const parts = log.map( f => f.part ).filter( ( p, i, all ) => p !== all[ i - 1 ] );
		assert.deepEqual( parts.slice( 0, 3 ), [ 'drift', 'test', 'close' ], `${ seconds } s: ${ parts }` );
		assert.equal( parts.at( - 1 ), 'close', `${ seconds } s: ends on a gradual change` );
		// No fade at either end: the colour, label and bar are solid from the first frame until they are gone.
		assert.ok( log.every( frame => frame.solid ), `${ seconds } s: something faded` );
		assert.deepEqual( [ gone.opacity, gone.visibility ], [ 0, 'hidden' ], `${ seconds } s: the loader lingered` );

		// Every colour once in each test, with hard cuts. Everywhere else, no visible jump.
		const orders = [];
		log.forEach( ( frame, i ) => {

			const before = log[ i - 1 ];
			assert.ok( distance( frame.color, [ 0, 184, 148 ] ) > 30, `${ seconds } s: mint on screen during ${ frame.part }` );
			if ( frame.part === 'test' ) {

				if ( before?.part !== 'test' ) orders.push( [] );
				const key = frame.color.map( Math.round ).join();
				if ( orders.at( - 1 ).at( - 1 ) !== key ) orders.at( - 1 ).push( key );

			} else if ( before && before.part !== 'test' ) {

				const dt = frame.t - before.t;
				assert.ok( distance( frame.color, before.color ) <= 6 + Math.max( dt, 50 ) * 0.3, `${ seconds } s: jump of ${ distance( frame.color, before.color ).toFixed( 0 ) } in ${ dt.toFixed( 0 ) } ms during ${ frame.part }` );

			}

		} );
		// The bar: always forward, never skipping, easing between speeds, and full at the cut.
		let top = 0, kick = 0, still = 0, pace = null;
		for ( let i = 0, j = 0; j < log.length; j ++ ) {

			if ( j ) assert.ok( log[ j ].bar >= log[ j - 1 ].bar - 1e-4, `${ seconds } s: the bar went back` );
			if ( log[ j ].t - log[ i ].t < 200 ) continue;
			const v = ( log[ j ].bar - log[ i ].bar ) / ( log[ j ].t - log[ i ].t ) * 1000; // bars per second
			top = Math.max( top, v );
			if ( v <= 0 && log[ i ].bar < 0.999 ) still += log[ j ].t - log[ i ].t;
			if ( pace !== null && log[ j ].bar < 0.98 ) kick = Math.max( kick, Math.abs( v - pace ) );
			pace = v;
			i = j;

		}
		assert.ok( top < 1.2, `${ seconds } s: the bar skipped ahead at ${ top.toFixed( 2 ) } a second` );
		assert.ok( kick < 0.35, `${ seconds } s: the bar lurched by ${ kick.toFixed( 2 ) }` );
		assert.equal( still, 0, `${ seconds } s: the bar stood still` );
		assert.ok( log.at( - 1 ).bar > 0.97, `${ seconds } s: cut away at ${ log.at( - 1 ).bar.toFixed( 2 ) } of the bar` );

		for ( const order of orders ) {

			// It opens on the colour the drift arrived at, which may be the first of the five or a beat before them.
			const hues = order.map( key => names[ key ] );
			assert.equal( new Set( hues.slice( - 5 ) ).size, 5, `${ seconds } s: test showed ${ hues }` );
			assert.ok( hues.length <= 6 );
			hues.forEach( ( hue, i ) => assert.ok( hue !== hues[ i - 2 ], `${ seconds } s: flicks back in ${ hues }` ) );
			hues.forEach( ( hue, i ) => assert.ok( ! i || ! clashes.includes( `${ hues[ i - 1 ] } ${ hue }` ), `${ seconds } s: clash in ${ hues }` ) );

		}

		const reveal = gone.t;
		const first = p => log.find( f => f.part === p ).t;
		// Colours the slow parts rested on, in order.
		const rests = ( ...wanted ) => log.filter( ( f, i ) => wanted.includes( f.part ) && names[ f.color.map( Math.round ).join() ] && log[ i + 10 ] && distance( f.color, log[ i + 10 ].color ) < 0.5 )
			.map( f => names[ f.color.map( Math.round ).join() ] ).filter( ( h, i, all ) => h !== all[ i - 1 ] ).join( ' ' );
		return { 'load (s)': seconds + how + ( saved?.[ 'lumaswake.loadTime' ] ? ' again' : '' ), 'gradual (s)': + ( ( first( 'test' ) - log[ 0 ].t ) / 1000 ).toFixed( 1 ), 'tests': orders.length, 'bar top speed': + top.toFixed( 2 ), 'bar kick': + kick.toFixed( 2 ), 'gradual again (s)': + ( ( reveal - log.findLast( f => f.part === 'test' ).t ) / 1000 ).toFixed( 1 ), 'opens at (s)': + ( ( reveal - log[ 0 ].t ) / 1000 ).toFixed( 1 ), 'wait after load (s)': + ( ( reveal - loaded ) / 1000 ).toFixed( 1 ), '1': rests( 'drift' ), '2': orders.map( o => o.map( key => names[ key ] ).join( ' ' ) ).join( ' / ' ), '3': rests( 'close' ) };

	} ) );
	const late = results.filter( r => String( r[ 'load (s)' ] ).includes( 'late' ) ).map( r => r[ 'wait after load (s)' ] );
	assert.ok( late[ 1 ] < 2, `a repeat visit still waited ${ late[ 1 ] } s` );
	for ( const r of results ) console.log( Object.entries( r ).map( ( [ k, v ] ) => `${ k }: ${ v }` ).join( ' · ' ) );

	// Reduced motion: one still colour, and no waiting.
	const calm = await browser.newPage();
	await calm.emulateMedia( { reducedMotion: 'reduce' } );
	await calm.goto( `${ base }/test/loading-preview.html?noSave&load=2`, { waitUntil: 'commit' } );
	await calm.waitForFunction( () => document.querySelector( '#loader' )?.style.display === 'none', null, { timeout: 20000 } );
	assert.equal( await calm.evaluate( () => getComputedStyle( document.querySelector( '.field' ) ).display ), 'none' );
	assert.ok( await calm.evaluate( () => performance.now() - Number( document.getElementById( 'loader' ).dataset.loaded ) ) < 2500 );
	console.log( 'PASS  Three parts at every load speed; reduced motion opens straight away' );

} finally {

	await browser.close();

}
