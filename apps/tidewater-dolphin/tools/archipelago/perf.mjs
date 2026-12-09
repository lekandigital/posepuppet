#!/usr/bin/env node
// Performance of the Moanara world against Tidewater's own island, like for like: the same
// browser, window size and camera poses, measured with the engine's frame-time bench
// (vendor core/Bench.js: ?bench, frames driven back to back, per-frame GPU time from timestamp
// queries, the simulation stepped at 1/60 s). One page load per world, through the review window.
//
//   node tools/archipelago/perf.mjs [--out dir] [--runs 2] [--worlds legacy,archipelago]
//
// Writes perf.json and perf.md: load time and its stages, memory, instance counts, and per view
// the wall, GPU and CPU milliseconds per frame (the fastest of the runs: clock and thermal drift
// only ever add time).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, navigate, waitFor, sleep, baseUrl } from '../../eval/lib/rpc.mjs';
import { VIEWS as ARCH_VIEWS } from './shots-views.mjs';

const HERE = dirname( fileURLToPath( import.meta.url ) );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

const out = resolve( arg( 'out', join( HERE, '../../eval/archipelago' ) ) );
const runs = Number( arg( 'runs', 2 ) );
const worlds = arg( 'worlds', 'legacy,archipelago' ).split( ',' );
mkdirSync( out, { recursive: true } );

// the home-cove poses of Tidewater's own bench: identical cameras in both worlds
const HOME = [ 'beach', 'pier', 'sunGlitter', 'village', 'underwater', 'aerial', 'palms' ];
// poses that only make sense on the archipelago (the far side, the heights the seaplanes fly at)
const FAR = [ 'aerialNui', 'aerialSound', 'seaSound', 'groundSoundBeach', 'underSound', 'flightRim', 'flightChannel' ];

const result = { at: new Date().toISOString(), url: baseUrl(), runs, worlds: {} };
for ( const world of worlds ) {

	const t0 = Date.now();
	await navigate( `${ baseUrl() }/?bench&noAudio&world=${ world }` );
	await waitFor( '!!( window.__bench && window.__app && window.__app.dolphin )', { label: `${ world } ready`, timeoutMs: 900000 } );
	const loadMs = Date.now() - t0;
	await sleep( 1500 );
	const views = world === 'archipelago' ? [ ...HOME, ...FAR ] : HOME;
	await evaluate( `(async () => { const m = await import( '/vendor/tidewater/src/core/DebugViews.js' ); Object.assign( m.VIEWS, ${ JSON.stringify( Object.fromEntries( FAR.map( ( n ) => [ n, ARCH_VIEWS[ n ] ] ) ) ) } ); return true; })()` );
	const info = await evaluate( `(async () => {
		// (the adapter the engine already holds: asking the browser for another one can fail on a GPU with no display)
		const a = window.__app, T = a.terrainData, ad = a.gpu && a.gpu.adapter;
		const veg = a.vegetation ? a.vegetation.stats() : null;
		const vt = {}; if ( veg ) for ( const [ k, v ] of Object.entries( veg.types ) ) vt[ k ] = v.total ?? null;
		return {
			world: a.world, size: T.size, res: T.res, texel: T.texel,
			terrainMs: T.timings, vegetationMs: a.vegetation ? a.vegetation.timings : null, vegetation: vt,
			rocks: a.rocks.stats().rocks, colliders: a.colliders.boxes.length + a.colliders.cylinders.length,
			swimField: { cells: a.dolphin.sampler.stats.cells, ms: Math.round( a.dolphin.sampler.buildMs ) },
			shoreFieldRes: a.shoreField.res, jsHeapMB: Math.round( performance.memory.usedJSHeapSize / 1e6 ),
			canvas: [ a.engine.canvas.width, a.engine.canvas.height ],
			adapter: ad && ad.info ? ( ad.info.description || ad.info.vendor + ' ' + ad.info.architecture ) : null,
		};
	})()` );
	let best = null;
	for ( let r = 0; r < runs; r ++ ) {

		const res = await evaluate( `window.__bench.run( { views: ${ JSON.stringify( views ) }, top: 6 } )` );
		if ( ! best ) best = res;
		else for ( const v of views ) if ( res[ v ] && res[ v ].gpu < best[ v ].gpu ) best[ v ] = res[ v ];

	}

	result.worlds[ world ] = { loadMs, ...info, views: Object.fromEntries( views.map( ( v ) => [ v, best[ v ] ] ) ) };
	console.log( world, 'load', loadMs, 'ms', JSON.stringify( Object.fromEntries( views.map( ( v ) => [ v, [ best[ v ].wall, best[ v ].gpu, best[ v ].cpu ] ] ) ) ) );

}

writeFileSync( join( out, 'perf.json' ), JSON.stringify( result, null, 1 ) );

// ---- the table
const L = result.worlds.legacy, A = result.worlds.archipelago;
const md = [ '# Moanara against the original island: performance', '', `Measured ${ result.at } through the review window (${ ( A || L ).canvas.join( ' x ' ) }, ${ ( A || L ).adapter }). Frame times are milliseconds per frame from the engine's bench (frames driven back to back, GPU time from timestamp queries), the fastest of ${ runs } runs per view.`, '' ];
if ( L && A ) {

	md.push( '## The same home-cove cameras in both worlds', '', '| View | Original wall | Moanara wall | Original GPU | Moanara GPU | Original CPU | Moanara CPU |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: |' );
	for ( const v of HOME ) md.push( `| ${ v } | ${ L.views[ v ].wall } | ${ A.views[ v ].wall } | ${ L.views[ v ].gpu } | ${ A.views[ v ].gpu } | ${ L.views[ v ].cpu } | ${ A.views[ v ].cpu } |` );
	const sum = ( W, k ) => HOME.reduce( ( s, v ) => s + W.views[ v ][ k ], 0 ) / HOME.length;
	md.push( `| **mean** | ${ sum( L, 'wall' ).toFixed( 2 ) } | ${ sum( A, 'wall' ).toFixed( 2 ) } | ${ sum( L, 'gpu' ).toFixed( 2 ) } | ${ sum( A, 'gpu' ).toFixed( 2 ) } | ${ sum( L, 'cpu' ).toFixed( 2 ) } | ${ sum( A, 'cpu' ).toFixed( 2 ) } |`, '' );
	md.push( '## Loading, memory and counts', '', '| | Original | Moanara |', '| --- | ---: | ---: |',
		`| page load to ready (s) | ${ ( L.loadMs / 1000 ).toFixed( 1 ) } | ${ ( A.loadMs / 1000 ).toFixed( 1 ) } |`,
		`| terrain generation (s) | ${ ( L.terrainMs.total / 1000 ).toFixed( 1 ) } | ${ ( A.terrainMs.total / 1000 ).toFixed( 1 ) } |`,
		`| vegetation scatter + grass mask (s) | ${ ( ( L.vegetationMs.scatter + L.vegetationMs.mask ) / 1000 ).toFixed( 1 ) } | ${ ( ( A.vegetationMs.scatter + A.vegetationMs.mask ) / 1000 ).toFixed( 1 ) } |`,
		`| dolphin swim field (s) | ${ ( L.swimField.ms / 1000 ).toFixed( 1 ) } | ${ ( A.swimField.ms / 1000 ).toFixed( 1 ) } |`,
		`| JS heap after load (MB) | ${ L.jsHeapMB } | ${ A.jsHeapMB } |`,
		`| terrain samples | ${ L.res } x ${ L.res } at ${ L.texel } m | ${ A.res } x ${ A.res } at ${ A.texel } m |`,
		`| trees and shrubs | ${ L.vegetation.canopy } | ${ A.vegetation.canopy } |`, `| palms | ${ L.vegetation.palms } | ${ A.vegetation.palms } |`, `| understory plants | ${ L.vegetation.understory } | ${ A.vegetation.understory } |`,
		`| rocks | ${ L.rocks } | ${ A.rocks } |`, `| colliders | ${ L.colliders } | ${ A.colliders } |`, '' );

}

if ( A ) {

	md.push( '## Moanara only: the far side and flight heights', '', '| View | wall | GPU | CPU |', '| --- | ---: | ---: | ---: |' );
	for ( const v of FAR ) md.push( `| ${ v } | ${ A.views[ v ].wall } | ${ A.views[ v ].gpu } | ${ A.views[ v ].cpu } |` );
	md.push( '' );

}

writeFileSync( join( out, 'perf.md' ), md.join( '\n' ) );
console.log( 'wrote', join( out, 'perf.md' ) );
process.exit( 0 );
