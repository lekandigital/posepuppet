#!/usr/bin/env node
// Terrain preview and measurements for the Moanara Isles, without a browser: builds
// ArchipelagoTerrainData from the baked package exactly as the game does and writes
//
//   relief<tag>.png      painted relief (hillshade, materials from the terrain's own masks, depth tint)
//   skyline<tag>.png     what stands above the horizon from sea level at a few viewpoints
//   terrain-report<tag>.json   timings, measured dry land per island, peak heights, slope stats,
//                              the water depth under every sea stack, the home-cove fixtures
//
//   node tools/archipelago/terrain-preview.mjs [--out dir] [--tag -x] [--window x0,z0,x1,z1] [--ppm 0.4]
//                                              [--no-skyline] [--legacy]   (--legacy: Tidewater's own island)
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writePNG, drawText, drawLine } from './png.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const has = ( name ) => process.argv.includes( '--' + name );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

const out = resolve( arg( 'out', join( here, '../../eval/archipelago' ) ) );
const tag = arg( 'tag', '' );
mkdirSync( out, { recursive: true } );

const t0 = performance.now();
let T, pkg = null;
if ( has( 'legacy' ) ) {

	const { TerrainData } = await import( '../../vendor/tidewater/src/world/TerrainData.js' );
	T = new TerrainData();

} else {

	pkg = JSON.parse( readFileSync( join( here, '../../public/world/moanara/coast.json' ), 'utf8' ) );
	const { WORLD } = await import( '../../vendor/tidewater/src/world/WorldLayout.js' );
	const { applyMoanaraLayout } = await import( '../../src/archipelago/layout.js' );
	applyMoanaraLayout( WORLD, pkg );
	const { ArchipelagoTerrainData } = await import( '../../src/archipelago/ArchipelagoTerrainData.js' );
	T = new ArchipelagoTerrainData( pkg );

}

const buildMs = Math.round( performance.now() - t0 );
const { res, texel, origin } = T;
const H = T.heights;

// ---------------------------------------------------------------- measurements
const report = { world: pkg ? pkg.name : 'Tidewater (legacy)', size: T.size, res, texel, buildMs, timings: T.timings, rssMB: Math.round( process.memoryUsage().rss / 1e6 ) };
if ( T.measureLand ) {

	const m = T.measureLand();
	const target = 700 * 5351.215;
	report.land = {
		dryLand_m2: Math.round( m.total ), target_m2: Math.round( target ), vsTarget_pct: + ( ( m.total / target - 1 ) * 100 ).toFixed( 3 ),
		footballFields: + ( m.total / 5351.215 ).toFixed( 2 ),
		nui_m2: Math.round( m.byIsland[ 1 ] ), iti_m2: Math.round( m.byIsland[ 2 ] ), stacksOutsideFootprints_m2: Math.round( m.outsideFootprints ),
		nuiShare: + ( m.byIsland[ 1 ] / ( m.byIsland[ 1 ] + m.byIsland[ 2 ] ) ).toFixed( 4 ),
		maxHeight_m: + m.maxHeight.toFixed( 1 ), maxAt: m.maxAt.map( Math.round ), nuiMax_m: + m.byIslandMax[ 1 ].toFixed( 1 ), itiMax_m: + m.byIslandMax[ 2 ].toFixed( 1 ),
	};

} else {

	let land = 0, mx = - Infinity;
	for ( let k = 0; k < H.length; k ++ ) {

		if ( H[ k ] > 0 ) land ++;
		if ( H[ k ] > mx ) mx = H[ k ];

	}

	report.land = { dryLand_m2: land * texel * texel, maxHeight_m: + mx.toFixed( 1 ) };

}

// slope statistics over the land (fraction of land steeper than ...)
{

	let n = 0, s30 = 0, s45 = 0, s60 = 0, flat = 0, low = 0;
	for ( let j = 1; j < res - 1; j ++ ) for ( let i = 1; i < res - 1; i ++ ) {

		const k = j * res + i;
		if ( H[ k ] <= 0.3 ) continue;
		const gx = ( H[ k + 1 ] - H[ k - 1 ] ) / ( 2 * texel ), gz = ( H[ k + res ] - H[ k - res ] ) / ( 2 * texel );
		const s = Math.hypot( gx, gz );
		n ++;
		if ( s > 0.577 ) s30 ++;
		if ( s > 1 ) s45 ++;
		if ( s > 1.732 ) s60 ++;
		if ( s < 0.176 ) flat ++;
		if ( H[ k ] < 20 ) low ++;

	}

	report.slopes = { landTexels: n, steeper30deg: + ( s30 / n ).toFixed( 3 ), steeper45deg: + ( s45 / n ).toFixed( 3 ), steeper60deg: + ( s60 / n ).toFixed( 3 ), gentlerThan10deg: + ( flat / n ).toFixed( 3 ), below20m: + ( low / n ).toFixed( 3 ) };

}

if ( pkg ) {

	const { SEA_STACKS, PLUGS } = await import( '../../src/archipelago/MoanaraShape.js' );
	report.seaStacks = ( T.seaStacks || SEA_STACKS ).map( ( [ x, z, r, h ] ) => {

		const c = T.coastDistance( x, z );
		return { x, z, r, h, coastDistance: + c.d.toFixed( 1 ), top: + T.heightAt( x, z ).toFixed( 1 ) };

	} );
	report.seaStacksOnLand = report.seaStacks.filter( ( s ) => s.coastDistance < 6 ).length;
	report.plugs = PLUGS.map( ( [ x, z, r, h ] ) => ( { x, z, r, h, top: + T.heightAt( x, z ).toFixed( 1 ), coastDistance: + T.coastDistance( x, z ).d.toFixed( 0 ) } ) );

}

// the home cove: what Tidewater and the game anchor to (WorldLayout.js, arcade DockSite, tests)
const FIX = {
	'beach x=10 z=-42 (shoreline)': [ 10, - 42 ], 'beach x=-90 z=-42': [ - 90, - 42 ], 'beach x=90 z=-42': [ 90, - 42 ],
	'surf probe x=0 z=12': [ 0, 12 ], 'surf probe x=-100 z=12': [ - 100, 12 ], 'surf probe x=140 z=12': [ 140, 12 ],
	'pier foot (55,-64)': [ 55, - 64 ], 'pier end (55,40)': [ 55, 40 ], 'boat dock (64.5,36.5)': [ 64.5, 36.5 ],
	'village centre (40,-118)': [ 40, - 118 ], 'walker start (53.6,-77)': [ 53.6, - 77 ], 'dolphin spawn (0,66)': [ 0, 66 ],
	'float west end (14,-1.6)': [ 14, - 1.57 ], 'float east end (53.5,-1.6)': [ 53.45, - 1.57 ], 'M.33 berth (44,3.4)': [ 44, 3.38 ], 'S.6B berth (21,1.8)': [ 21, 1.78 ],
	'rowboat berth (41.5,-3.8)': [ 41.5, - 3.77 ], 'stand-off (36,-1.6)': [ 36, - 1.57 ], 'dolphin return (36,18.4)': [ 36, 18.4 ],
	'reef (WORLD.reef)': null,
	'wreck (56,114)': [ 56, 114 ], 'temple (4.5,140)': [ 4.5, 140 ], 'kelp (65,114)': [ 65, 114 ], 'tour (25,95)': [ 25, 95 ],
	'meadow (50,74)': [ 50, 74 ], 'meadow (100,121)': [ 100, 121 ], 'sunken wood (80,64)': [ 80, 64 ], 'shells (14,24)': [ 14, 24 ],
	'row mark (-12,46)': [ - 12, 46 ], 'row mark (12,34)': [ 12, 34 ],
	'lighthouse cand. (222,132)': [ 222, 132 ], 'lighthouse cand. (-208,44)': [ - 208, 44 ],
	'sea 300 m south (0,300)': [ 0, 300 ], 'sea 600 m south (0,600)': [ 0, 600 ],
};
{

	const { WORLD } = await import( '../../vendor/tidewater/src/world/WorldLayout.js' );
	FIX[ 'reef (WORLD.reef)' ] = [ WORLD.reef.center.x, WORLD.reef.center.z ];
	report.homeCove = {};
	for ( const [ name, p ] of Object.entries( FIX ) ) {

		const c = T.coastDistance( p[ 0 ], p[ 1 ] );
		report.homeCove[ name ] = { h: + T.heightAt( p[ 0 ], p[ 1 ] ).toFixed( 2 ), coast: + c.d.toFixed( 1 ) };

	}

}

writeFileSync( join( out, `terrain-report${ tag }.json` ), JSON.stringify( report, null, 1 ) );
console.log( JSON.stringify( { buildMs, timings: T.timings, rssMB: report.rssMB, land: report.land, slopes: report.slopes, stacksOnLand: report.seaStacksOnLand }, null, 1 ) );

// ---------------------------------------------------------------- painted relief
const defWin = pkg ? '-1750,-2950,1550,1000' : '-800,-1000,800,500';
const [ X0, Z0, X1, Z1 ] = arg( 'window', defWin ).split( ',' ).map( Number );
const ppm = Number( arg( 'ppm', pkg ? 0.4 : 0.8 ) );
const W = Math.round( ( X1 - X0 ) * ppm ), HH = Math.round( ( Z1 - Z0 ) * ppm );
const rgb = new Uint8Array( W * HH * 3 );
const texAt = ( g, x, z ) => {

	const i = Math.floor( ( x - origin ) / texel ), j = Math.floor( ( z - origin ) / texel );
	if ( i < 0 || j < 0 || i >= res || j >= res ) return 0;
	return g[ j * res + i ];

};

const mix = ( a, b, t ) => [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t, a[ 2 ] + ( b[ 2 ] - a[ 2 ] ) * t ];
const sm = ( a, b, x ) => {

	const t = Math.min( 1, Math.max( 0, ( x - a ) / ( b - a ) ) );
	return t * t * ( 3 - 2 * t );

};

const L = [ - 0.52, 0.62, - 0.58 ]; // light from the north-west, 38 deg up
const step = Math.max( texel, 1 / ppm );
for ( let y = 0; y < HH; y ++ ) for ( let x = 0; x < W; x ++ ) {

	const wx = X0 + ( x + 0.5 ) / ppm, wz = Z0 + ( y + 0.5 ) / ppm;
	const h = T.heightAt( wx, wz );
	const hx = ( T.heightAt( wx + step, wz ) - T.heightAt( wx - step, wz ) ) / ( 2 * step );
	const hz = ( T.heightAt( wx, wz + step ) - T.heightAt( wx, wz - step ) ) / ( 2 * step );
	const il = 1 / Math.sqrt( hx * hx + 1 + hz * hz );
	const ndl = Math.max( 0, ( - hx * L[ 0 ] + L[ 1 ] - hz * L[ 2 ] ) * il );
	let c;
	if ( h <= 0 ) {

		const dpt = - h;
		c = mix( [ 150, 222, 214 ], [ 46, 150, 176 ], sm( 0, 6, dpt ) );
		c = mix( c, [ 22, 82, 130 ], sm( 6, 30, dpt ) );
		c = mix( c, [ 10, 38, 78 ], sm( 30, 85, dpt ) );
		const grass = texAt( T.seagrass, wx, wz ) / 255, rub = texAt( T.rubble, wx, wz ) / 255;
		if ( dpt < 14 ) {

			c = mix( c, [ 40, 104, 88 ], grass * 0.6 );
			c = mix( c, [ 52, 62, 70 ], rub * 0.6 );

		}

		const shade = 0.82 + 0.18 * ndl / 0.62;
		c = [ c[ 0 ] * shade, c[ 1 ] * shade, c[ 2 ] * shade ];

	} else {

		const rock = texAt( T.rock, wx, wz ), sand = texAt( T.sand, wx, wz ) / 255, gul = texAt( T.gully, wx, wz ) / 255;
		const path = texAt( T.path, wx, wz ) / 255;
		c = mix( [ 74, 128, 58 ], [ 52, 104, 50 ], sm( 20, 160, h ) ); // lawn -> forest
		c = mix( c, [ 96, 138, 72 ], sm( 240, 420, h ) * 0.6 ); // high scrub
		c = mix( c, [ 36, 86, 44 ], gul * 0.7 ); // lush gullies
		c = mix( c, [ 226, 208, 164 ], sand );
		c = mix( c, [ 112, 104, 96 ], Math.min( 1, rock ) );
		c = mix( c, [ 150, 122, 86 ], path );
		const shade = 0.34 + 1.05 * ndl;
		c = [ c[ 0 ] * shade, c[ 1 ] * shade, c[ 2 ] * shade ];
		// 100 m contours
		const hc = T.heightAt( wx + 1 / ppm, wz ), hd = T.heightAt( wx, wz + 1 / ppm );
		if ( Math.floor( h / 100 ) !== Math.floor( hc / 100 ) || Math.floor( h / 100 ) !== Math.floor( hd / 100 ) ) c = [ c[ 0 ] * 0.62, c[ 1 ] * 0.62, c[ 2 ] * 0.62 ];

	}

	const o = ( y * W + x ) * 3;
	rgb[ o ] = Math.min( 255, c[ 0 ] ); rgb[ o + 1 ] = Math.min( 255, c[ 1 ] ); rgb[ o + 2 ] = Math.min( 255, c[ 2 ] );

}

if ( ! has( 'no-grid' ) ) {

	const g = Number( arg( 'grid', 500 ) );
	for ( let v = Math.ceil( X0 / g ) * g; v <= X1; v += g ) {

		drawLine( rgb, W, HH, ( v - X0 ) * ppm, 0, ( v - X0 ) * ppm, HH, [ 255, 255, 255 ], 0.22 );
		drawText( rgb, W, HH, ( v - X0 ) * ppm + 3, 3, 'x' + v, [ 255, 255, 255 ], 2 );

	}

	for ( let v = Math.ceil( Z0 / g ) * g; v <= Z1; v += g ) {

		drawLine( rgb, W, HH, 0, ( v - Z0 ) * ppm, W, ( v - Z0 ) * ppm, [ 255, 255, 255 ], 0.22 );
		drawText( rgb, W, HH, 3, ( v - Z0 ) * ppm + 3, 'z' + v, [ 255, 255, 255 ], 2 );

	}

}

writePNG( join( out, `relief${ tag }.png` ), W, HH, rgb );
console.log( 'wrote', join( out, `relief${ tag }.png` ), W, HH );

// ---------------------------------------------------------------- skylines from sea level
// For a viewer 2 m above the sea, the terrain's outline against the sky over a 100 deg field of
// view (what the island looks like from a boat). One panel per viewpoint.
if ( ! has( 'no-skyline' ) ) {

	const views = pkg ? [
		[ 'home cove from 450 m south', 10, 420, 0 ], [ 'Nui from 1.5 km south', 0, 2200, 0 ], [ 'south-west lobe from the west', - 2300, 350, 90 ],
		[ 'the Sound from its mouth (east)', 1700, - 1500, 262 ], [ 'the channel and Iti from the west', - 1100, - 2250, 95 ], [ 'Iti from the north', 500, - 3600, 180 ],
	] : [ [ 'bay from 450 m south', 10, 420, 0 ], [ 'island from 1.5 km south', 0, 1500, 0 ] ];
	const PW = 1100, PH = 300, FOV = 100, maxEl = 26; // degrees
	const img = new Uint8Array( PW * PH * views.length * 3 );
	views.forEach( ( [ label, vx, vz, heading ], vi ) => {

		// heading: degrees clockwise from north (0 = looking north, -z)
		const y0 = vi * PH;
		for ( let px = 0; px < PW; px ++ ) {

			const az = ( heading + ( px / PW - 0.5 ) * FOV ) * Math.PI / 180;
			const dx = Math.sin( az ), dz = - Math.cos( az );
			// march: record the elevation angle and the distance of the highest thing seen at each pixel row
			const col = new Float32Array( PH ).fill( - 1 );
			let top = - Infinity;
			for ( let s = 20; s < 7000; s += Math.max( 2, s * 0.004 ) ) {

				const h = T.heightAt( vx + dx * s, vz + dz * s );
				if ( h <= 0 ) continue;
				const el = Math.atan2( h - 2, s ) * 180 / Math.PI;
				if ( el > top ) {

					const r0 = Math.max( 0, Math.floor( PH - 1 - ( el / maxEl ) * ( PH - 30 ) - 30 ) );
					const r1 = top === - Infinity ? PH - 30 : Math.floor( PH - 1 - ( top / maxEl ) * ( PH - 30 ) - 30 );
					for ( let r = r0; r <= Math.min( PH - 1, r1 ); r ++ ) col[ r ] = s;
					top = el;

				}

			}

			for ( let r = 0; r < PH; r ++ ) {

				const o = ( ( y0 + r ) * PW + px ) * 3;
				let c;
				if ( r >= PH - 30 ) c = [ 24, 74, 110 ]; // sea
				else if ( col[ r ] < 0 ) c = mix( [ 150, 190, 226 ], [ 214, 228, 238 ], r / ( PH - 30 ) ); // sky
				else {

					const fog = Math.min( 1, col[ r ] / 5200 );
					c = mix( [ 38, 74, 46 ], [ 150, 176, 196 ], fog * 0.82 ); // nearer = darker

				}

				img[ o ] = c[ 0 ]; img[ o + 1 ] = c[ 1 ]; img[ o + 2 ] = c[ 2 ];

			}

		}

		drawText( img, PW, PH * views.length, 8, y0 + 8, String( vi + 1 ), [ 20, 30, 40 ], 3 );

	} );
	report.skylinePanels = views.map( ( [ label, x, z, heading ], i ) => ( { panel: i + 1, label, from: [ x, z ], headingDeg: heading } ) );
	writeFileSync( join( out, `terrain-report${ tag }.json` ), JSON.stringify( report, null, 1 ) );
	writePNG( join( out, `skyline${ tag }.png` ), PW, PH * views.length, img );
	console.log( 'wrote', join( out, `skyline${ tag }.png` ) );

}
