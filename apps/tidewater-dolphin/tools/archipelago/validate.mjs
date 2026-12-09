#!/usr/bin/env node
// Headless validation of the Moanara world (no browser): builds the terrain exactly as the game
// does and checks the geography the rest of the game stands on.
//
//   npx tsx tools/archipelago/validate.mjs [--out dir] [--assert]
//
//   1. land area: dry land inside the baked shorelines, per island, against the 700-field target
//   2. shoreline: where the terrain's height crosses the sea against the baked shoreline, sampled
//      every few metres round both islands (how faithfully the runtime keeps the coastline)
//   3. one representation: the height the renderer uploads, the collision queries and the dolphin's
//      swim field all read the same array; the swim field's sign agrees with the depth everywhere
//   4. the channel between the islands: depth along the narrowest crossing, navigable width
//   5. open water off the home cove for take-off and landing, by heading
//   6. the home cove's fixtures (pier, float, berths, spawn, reef) against the original island
//
// --assert exits non-zero when a requirement is not met (npm run test:archipelago).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLD } from '../../vendor/tidewater/src/world/WorldLayout.js';
import { TerrainData } from '../../vendor/tidewater/src/world/TerrainData.js';
import { applyMoanaraLayout, LEGACY_LAYOUT } from '../../src/archipelago/layout.js';
import { ArchipelagoTerrainData } from '../../src/archipelago/ArchipelagoTerrainData.js';
import { TidewaterWorldSampler, WORLD_PARAMS } from '../../src/dolphin/tidewaterWorld.ts';

const here = dirname( fileURLToPath( import.meta.url ) );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

const out = resolve( arg( 'out', join( here, '../../eval/archipelago' ) ) );
mkdirSync( out, { recursive: true } );
const TARGET = 700 * 5351.215;
const report = { at: new Date().toISOString(), checks: [] };
const check = ( name, ok, detail ) => {

	report.checks.push( { name, ok: !! ok, detail } );
	console.log( `${ ok ? 'ok  ' : 'FAIL' } ${ name } — ${ JSON.stringify( detail ) }` );

};

// the original island first (WORLD untouched), for the home-cove comparison
const legacy = new TerrainData();
const pkg = JSON.parse( readFileSync( join( here, '../../public/world/moanara/coast.json' ), 'utf8' ) );
const bake = JSON.parse( readFileSync( join( here, '../../public/world/moanara/bake-report.json' ), 'utf8' ) );
applyMoanaraLayout( WORLD, pkg );
const T = new ArchipelagoTerrainData( pkg );
const H = T.heights, { res, texel, origin } = T;

// ---------------------------------------------------------------- 1. land area
{

	const m = T.measureLand();
	const inside = m.byIsland[ 1 ] + m.byIsland[ 2 ];
	report.land = {
		target_m2: Math.round( TARGET ), insideShorelines_m2: Math.round( inside ), vsTarget_pct: + ( ( inside / TARGET - 1 ) * 100 ).toFixed( 3 ),
		footballFields: + ( inside / 5351.215 ).toFixed( 2 ),
		[ pkg.islands[ 0 ].name ]: { m2: Math.round( m.byIsland[ 1 ] ), share: + ( m.byIsland[ 1 ] / inside ).toFixed( 4 ), highest_m: + m.byIslandMax[ 1 ].toFixed( 1 ) },
		[ pkg.islands[ 1 ].name ]: { m2: Math.round( m.byIsland[ 2 ] ), share: + ( m.byIsland[ 2 ] / inside ).toFixed( 4 ), highest_m: + m.byIslandMax[ 2 ].toFixed( 1 ) },
		rockAwashSeawardOfTheShoreline_m2: Math.round( m.outsideFootprints ),
		bakedPolygons: { dryLand_m2: bake.verified.dry_land_m2, channel_m: bake.verified.channel_gap_m, maxVertexDeviationFromSource_m: Math.max( ...Object.values( bake.verified.transform_checks ).map( ( c ) => c.max_vertex_deviation_from_source_m ) ) },
	};
	check( 'dry land inside the shorelines is 700 football fields within 0.5 %', Math.abs( inside / TARGET - 1 ) < 0.005, report.land.vsTarget_pct + ' %' );
	check( 'Moanara Nui holds 88 % of it (87 - 89 %)', m.byIsland[ 1 ] / inside > 0.87 && m.byIsland[ 1 ] / inside < 0.89, report.land[ pkg.islands[ 0 ].name ].share );
	check( 'the baked shoreline maps back onto the measured one (inverse transform, < 5 cm)', report.land.bakedPolygons.maxVertexDeviationFromSource_m < 0.05, report.land.bakedPolygons.maxVertexDeviationFromSource_m );

}

// ---------------------------------------------------------------- 2. shoreline fidelity
{

	const stats = {};
	const all = [];
	for ( const isl of pkg.islands ) {

		const ring = isl.ring, n = ring.length;
		const dev = { beach: [], cliff: [], home: [] };
		let acc = 0, next = 0, missed = 0;
		for ( let k = 0; k < n; k ++ ) {

			const a = ring[ k ], b = ring[ ( k + 1 ) % n ];
			const seg = Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ] );
			while ( seg > 0 && next <= acc + seg ) {

				const t = ( next - acc ) / seg;
				const x = a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * t, z = a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * t;
				const nx = - ( b[ 1 ] - a[ 1 ] ) / seg, nz = ( b[ 0 ] - a[ 0 ] ) / seg;
				// along the normal: the zero crossing of the terrain nearest the baked shoreline
				let best = null;
				let prev = T.heightAt( x - nx * 12, z - nz * 12 );
				for ( let s = - 11.5; s <= 12; s += 0.5 ) {

					const h = T.heightAt( x + nx * s, z + nz * s );
					if ( ( prev > 0 ) !== ( h > 0 ) ) {

						const s0 = s - 0.5 + 0.5 * ( prev / ( prev - h ) );
						if ( best === null || Math.abs( s0 ) < Math.abs( best ) ) best = s0;

					}

					prev = h;

				}

				if ( best === null ) missed ++;
				else {

					const cw = isl.cliff[ k ];
					const home = isl.id === 1 && Math.abs( x - 10 ) < 205 && z < 100 && z > - 120;
					// beach: the shore the terrain keeps smooth; rocky: crags and wave-cut platforms are
					// carved along it on purpose (as on Tidewater's own rocky coast), which moves the waterline
					( home ? dev.home : cw > 0.14 ? dev.cliff : dev.beach ).push( Math.abs( best ) );
					all.push( Math.abs( best ) );

				}

				next += 6;

			}

			acc += seg;

		}

		const q = ( arr, p ) => arr.length ? + [ ...arr ].sort( ( u, v ) => u - v )[ Math.min( arr.length - 1, Math.floor( arr.length * p ) ) ].toFixed( 2 ) : null;
		const S = ( arr ) => ( { samples: arr.length, median_m: q( arr, 0.5 ), p95_m: q( arr, 0.95 ), max_m: q( arr, 1 ) } );
		stats[ isl.name ] = { beaches: S( dev.beach ), rockyShores: S( dev.cliff ), homeCove: S( dev.home ), noCrossingWithin12m: missed };

	}

	const sorted = all.sort( ( u, v ) => u - v );
	report.shoreline = { method: 'every 6 m along the baked shoreline: distance along its normal to the nearest zero crossing of heightAt (2 m grid, bilinear)', overall: { samples: sorted.length, median_m: + sorted[ sorted.length >> 1 ].toFixed( 2 ), p95_m: + sorted[ Math.floor( sorted.length * 0.95 ) ].toFixed( 2 ) }, byIsland: stats };
	check( 'the terrain meets the sea on the baked shoreline (median deviation under 1 m, a 2 m grid)', report.shoreline.overall.median_m < 1, report.shoreline.overall );
	check( 'beaches keep the line to within a texel and a half at the 95th percentile (3 m)', Object.values( stats ).every( ( s ) => s.beaches.p95_m === null || s.beaches.p95_m < 3 ), Object.fromEntries( Object.entries( stats ).map( ( [ k, s ] ) => [ k, s.beaches ] ) ) );
	check( 'the home cove\'s shoreline is found within 3 m at the 95th percentile', stats[ pkg.islands[ 0 ].name ].homeCove.p95_m < 3, stats[ pkg.islands[ 0 ].name ].homeCove );

}

// ---------------------------------------------------------------- 3. one representation, swim field
{

	const sampler = new TidewaterWorldSampler( T, null, [] );
	let bad = 0, n = 0, deepShore = 0;
	let seed = 12345;
	const rnd = () => ( seed = ( seed * 1664525 + 1013904223 ) >>> 0 ) / 4294967296;
	const lb = T.landBounds;
	for ( let k = 0; k < 40000; k ++ ) {

		const x = lb.x0 - 300 + rnd() * ( lb.x1 - lb.x0 + 600 ), z = lb.z0 - 300 + rnd() * ( lb.z1 - lb.z0 + 600 );
		const depth = - T.heightAt( x, z ), sd = sampler.shoreDistance( x, z ), inW = sampler.inWater( x, z );
		n ++;
		// more than a cell inside the field's water, the ground must be deep enough to swim; and the reverse
		if ( sd > 3 && depth < WORLD_PARAMS.MIN_SWIM_DEPTH - 0.05 ) bad ++;
		if ( sd < - 3 && inW ) bad ++;
		if ( sd < 0 && depth > 6 ) deepShore ++;

	}

	report.swimField = { cells: sampler.stats.cells, swimmableCells: sampler.stats.swimmableCells, buildMs: Math.round( sampler.buildMs ), probes: n, disagreements: bad, deepWaterMarkedShore: deepShore, heightSource: 'TerrainData.heights (the array TerrainGPU uploads; heightAt reads it)' };
	check( 'the dolphin\'s swim field agrees with the terrain everywhere probed', bad === 0 && deepShore === 0, { probes: n, disagreements: bad, deepWaterMarkedShore: deepShore } );
	check( 'the swim field is built over the land box, not the whole domain', sampler.stats.cells < 6e6, sampler.stats.cells );
	// heightAt against the raw array at texel centres
	let diff = 0;
	for ( let k = 0; k < 5000; k ++ ) {

		const i = 1 + Math.floor( rnd() * ( res - 2 ) ), j = 1 + Math.floor( rnd() * ( res - 2 ) );
		diff = Math.max( diff, Math.abs( T.heightAt( origin + ( i + 0.5 ) * texel, origin + ( j + 0.5 ) * texel ) - H[ j * res + i ] ) );

	}

	check( 'heightAt returns the stored heights at texel centres', diff < 1e-4, diff );

}

// ---------------------------------------------------------------- 4. the channel
{

	const [ pa, pb ] = bake.verified.channel_closest_points;
	const len = Math.hypot( pb[ 0 ] - pa[ 0 ], pb[ 1 ] - pa[ 1 ] );
	let deepest = 0, wide2 = 0, wide18 = 0;
	for ( let s = 0; s <= len; s += 1 ) {

		const d = - T.heightAt( pa[ 0 ] + ( pb[ 0 ] - pa[ 0 ] ) * s / len, pa[ 1 ] + ( pb[ 1 ] - pa[ 1 ] ) * s / len );
		if ( d > deepest ) deepest = d;
		if ( d >= 2 ) wide2 ++;
		if ( d >= WORLD_PARAMS.MIN_SWIM_DEPTH ) wide18 ++;

	}

	report.channel = { betweenShores_m: + len.toFixed( 1 ), from: pa, to: pb, deepest_m: + deepest.toFixed( 1 ), widthDeeperThan2m: wide2, widthSwimmable_m: wide18, measuredIslandsGap_m: bake.verified.source_gap_m };
	check( 'the channel is navigable: at its narrowest, 150 m or more of water deeper than 2 m and over 6 m in the middle', wide2 >= 150 && deepest > 6, report.channel );
	check( 'the islands keep their north-south order', bake.verified.north_south_order_kept === true, bake.verified.centroid_bearing_deg_east_of_north );

}

// ---------------------------------------------------------------- 5. open water off the home cove
{

	// from the float's stand-off point: how far a straight run reaches before water shallower than
	// 2 m or the edge of the terrain domain, by compass heading (180 = due south, out of the cove)
	const from = [ 36, 12 ];
	const runs = {};
	for ( let hd = 120; hd <= 240; hd += 10 ) {

		const dx = Math.sin( hd * Math.PI / 180 ), dz = - Math.cos( hd * Math.PI / 180 );
		let s = 0;
		for ( ; s < 6000; s += 4 ) {

			const x = from[ 0 ] + dx * s, z = from[ 1 ] + dz * s;
			if ( Math.abs( x ) > T.size / 2 - 130 || Math.abs( z ) > T.size / 2 - 130 ) break;
			if ( T.heightAt( x, z ) > - 2 ) break;

		}

		runs[ hd ] = s;

	}

	const best = Math.max( ...Object.values( runs ) );
	const original = ( () => {

		let b = 0;
		for ( let hd = 120; hd <= 240; hd += 10 ) {

			const dx = Math.sin( hd * Math.PI / 180 ), dz = - Math.cos( hd * Math.PI / 180 );
			let s = 0;
			for ( ; s < 6000; s += 4 ) {

				const x = from[ 0 ] + dx * s, z = from[ 1 ] + dz * s;
				if ( Math.abs( x ) > 1024 - 130 || Math.abs( z ) > 1024 - 130 ) break;
				if ( legacy.heightAt( x, z ) > - 2 ) break;

			}

			b = Math.max( b, s );

		}

		return b;

	} )();
	report.openWater = { from, straightRunByHeading_m: runs, longest_m: best, originalIslandLongest_m: original, longestTakeOffRunOfTheFleet_m: 1120 };
	check( 'a straight take-off run of over 3 km of open water leaves the home cove (the M.33 needs 1120 m)', best >= 3000, { longest_m: best, original_m: original } );
	const south = runs[ 180 ], ssw = runs[ 200 ];
	check( 'the take-off line the flight policy uses (south to south-south-west) is clear for 3 km', south >= 3000 && ssw >= 3000, { south, ssw } );

}

// ---------------------------------------------------------------- 6. the home cove against the original
{

	const P = {
		'pier foot': [ 55, - 64 ], 'pier end': [ 55, 40 ], 'boat dock': [ 64.5, 36.5 ], 'village centre': [ 40, - 118 ], 'walker start': [ 53.6, - 77 ], 'dolphin spawn': [ 0, 66 ],
		'float west end': [ 14, - 1.57 ], 'float east end': [ 53.45, - 1.57 ], 'M.33 berth': [ 44, 3.38 ], 'M.C.72 berth': [ 32.5, 1.98 ], 'S.6B berth': [ 21, 1.78 ], 'rowboat berth': [ 41.5, - 3.77 ], 'scull berth': [ 27, - 3.32 ],
		'stand-off point': [ 36, - 1.57 ], 'dolphin return point': [ 36, 18.4 ], 'wreck site': [ 56, 114 ], 'temple site': [ 4.5, 140 ], 'tour mark': [ 25, 95 ], 'row mark A': [ - 12, 46 ], 'row mark B': [ 12, 34 ],
	};
	const rows = {};
	let worst = 0, worstName = '';
	for ( const [ name, p ] of Object.entries( P ) ) {

		const a = T.heightAt( p[ 0 ], p[ 1 ] ), b = legacy.heightAt( p[ 0 ], p[ 1 ] );
		rows[ name ] = { at: p, moanara_m: + a.toFixed( 2 ), original_m: + b.toFixed( 2 ) };
		// the shallow water fixtures are what must not move; the deep sites only need to stay deep,
		// and on land the village builds its own pads
		if ( b < 0 && b > - 7 && Math.abs( a - b ) > worst ) { worst = Math.abs( a - b ); worstName = name; }

	}

	rows.reef = { original: [ LEGACY_LAYOUT.reef.x, LEGACY_LAYOUT.reef.z, + legacy.heightAt( LEGACY_LAYOUT.reef.x, LEGACY_LAYOUT.reef.z ).toFixed( 2 ) ], moanara: [ WORLD.reef.center.x, WORLD.reef.center.z, + T.heightAt( WORLD.reef.center.x, WORLD.reef.center.z ).toFixed( 2 ) ] };
	report.homeCove = rows;
	check( 'the pier head, the float, the berths, the spawn and the marks lie within 0.5 m of the depths they had', worst < 0.5, { worst_m: + worst.toFixed( 2 ), at: worstName } );
	check( 'every berth floats its craft (deeper than the deepest draft, 0.64 m with margin)', [ 'M.33 berth', 'M.C.72 berth', 'S.6B berth', 'rowboat berth', 'scull berth' ].every( ( k ) => rows[ k ].moanara_m < - 0.7 ), Object.fromEntries( [ 'M.33 berth', 'M.C.72 berth', 'S.6B berth', 'rowboat berth', 'scull berth' ].map( ( k ) => [ k, rows[ k ].moanara_m ] ) ) );
	check( 'the dolphin can swim at its spawn and at the return point (1.8 m or more)', rows[ 'dolphin spawn' ].moanara_m <= - 1.8 && rows[ 'dolphin return point' ].moanara_m <= - 1.8, [ rows[ 'dolphin spawn' ].moanara_m, rows[ 'dolphin return point' ].moanara_m ] );
	check( 'the village, the pier foot and the walker\'s start are dry land', rows[ 'village centre' ].moanara_m > 1 && rows[ 'pier foot' ].moanara_m > 0.5 && rows[ 'walker start' ].moanara_m > 1, [ rows[ 'village centre' ].moanara_m, rows[ 'pier foot' ].moanara_m, rows[ 'walker start' ].moanara_m ] );
	// the surf stations (Breakers.buildStations): open water at z = 12 and a beach found north of it
	let stations = 0;
	for ( let x = - 175; x <= 195; x += 0.5 ) {

		if ( T.heightAt( x, 12 ) > - 0.3 ) continue;
		for ( let z = 12; z > - 110; z -= 0.5 ) if ( T.heightAt( x, z ) > 0 ) { stations ++; break; }

	}

	report.surfStations = { transectsWithABeach: stations, spanMetres: stations * 0.5 };
	check( 'the surf has its beach: breaker stations along more than 150 m of the home cove', stations * 0.5 > 150, report.surfStations );

}

report.passed = report.checks.filter( ( c ) => c.ok ).length;
report.total = report.checks.length;
report.terrainTimings = T.timings;
writeFileSync( join( out, 'validation.json' ), JSON.stringify( report, null, 1 ) );
console.log( `\n${ report.passed }/${ report.total } passed → ${ join( out, 'validation.json' ) }` );
if ( process.argv.includes( '--assert' ) && report.passed !== report.total ) process.exit( 1 );
process.exit( 0 );
