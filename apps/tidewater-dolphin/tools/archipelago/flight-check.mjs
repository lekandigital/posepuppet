#!/usr/bin/env node
// In-world flight check for the three Schneider seaplanes, through the running game (review window
// RPC): each is boarded at its berth, taxied round to the south with the rudder keys, run at full
// power until she unsticks, and climbed. The keys are the game's own (Shift: full power, E / Q:
// throttle, A / D: stick left / right, W: stick back); nothing is teleported and no state is set.
//
//   node tools/archipelago/flight-check.mjs [--world legacy] [--planes m33,s6b,mc72] [--out dir]
//
// Reports, per aircraft: the take-off run (m, s), the unstick speed, the height gained, the lowest
// clearance over ground or sea along the whole flight, the distance to the nearest land when she
// left the water, and anything the flight model called a mishap. What it checks is the geography:
// that there is room to taxi out of the cove, to run, to climb and to turn.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, navigate, waitFor, sleep, rpc, baseUrl } from '../../eval/lib/rpc.mjs';

const HERE = dirname( fileURLToPath( import.meta.url ) );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

const world = arg( 'world', 'archipelago' );
const planes = arg( 'planes', 'm33,s6b,mc72' ).split( ',' );
const out = resolve( arg( 'out', join( HERE, '../../eval/archipelago' ) ) );
mkdirSync( out, { recursive: true } );

// the speed (km/h on the water) at which the stick is eased back to lift her off: just under each
// aircraft's unstick speed in test/arcade.ts (162, 255 and 249 km/h)
const ROTATE = { m33: 150, s6b: 240, mc72: 235 };
const down = new Set();
const key = async ( k, on ) => {

	if ( on === down.has( k ) ) return;
	await rpc( { op: on ? 'keydown' : 'keyup', key: k } );
	if ( on ) down.add( k ); else down.delete( k );

};

const release = async () => { for ( const k of [ ...down ] ) await key( k, false ); };
const read = () => evaluate( `(() => {
	const A = window.__ARCADE, c = A.fleet.active, T = window.__app.terrainData;
	if ( ! c || ! c.s ) return null;
	const s = c.s, g = Math.max( T.heightAt( s.x, s.z ), 0 );
	return { t: window.__app.engine.time ?? performance.now() / 1000, mode: s.mode, x: s.x, y: s.y, z: s.z, v: s.v, air: s.airspeed, chi: s.chi, vs: s.vs, ground: g, coast: T.coastDistance( s.x, s.z ).d, lever: c.stick.lever, events: ( s.events || [] ).map( ( e ) => e.type || e ), aground: !! c.aground, wreck: !! c.wreck };
})()` );

const results = { world, at: new Date().toISOString(), planes: {} };
await navigate( `${ baseUrl() }/?noAudio&world=${ world }` );
await waitFor( '!!( window.__ARCADE && window.__app && window.__app.ui && window.__app.dolphin )', { label: 'app ready', timeoutMs: 900000 } );
await waitFor( `(() => { const s = document.querySelector( '.tw-start' ); return !! s && ! s.hidden && s.classList.contains( 'is-on' ); })()`, { timeoutMs: 60000 } ).catch( () => {} );
await evaluate( `(() => { const s = document.querySelector( '.tw-start' ); if ( s ) s.click(); return true; })()` );
await sleep( 1500 );

for ( const id of planes ) {

	const log = [];
	const R = { id };
	await evaluate( `window.__ARCADE.fleet.board( ${ JSON.stringify( id ) } )` );
	await sleep( 3500 );
	let s = await read();
	if ( ! s ) { R.error = 'not aboard'; results.planes[ id ] = R; continue; }
	R.berth = [ + s.x.toFixed( 1 ), + s.z.toFixed( 1 ) ];

	// ---- taxi: a little throttle, then turn until she runs south (+z), out of the cove
	await key( 'KeyE', true ); await sleep( 700 ); await key( 'KeyE', false );
	let prev = s, turnKey = 'KeyA', lastErr = null, flips = 0;
	const t0 = Date.now();
	let south = false;
	while ( Date.now() - t0 < 90000 ) {

		await sleep( 400 );
		s = await read();
		if ( ! s ) break;
		const dx = s.x - prev.x, dz = s.z - prev.z, sp = Math.hypot( dx, dz );
		prev = s;
		if ( sp < 0.05 ) { await key( 'KeyE', true ); await sleep( 300 ); await key( 'KeyE', false ); continue; } // not moving yet: a little more throttle
		const err = Math.atan2( dx, dz ); // 0 = running due south; > 0 = heading east of south
		if ( Math.abs( err ) < 0.12 && s.z > 30 ) { south = true; break; }
		// the first turn tells which key swings her which way
		if ( lastErr !== null && Math.abs( err ) > Math.abs( lastErr ) + 0.02 && flips < 3 && Math.abs( err ) > 0.3 ) { await key( turnKey, false ); turnKey = turnKey === 'KeyA' ? 'KeyD' : 'KeyA'; flips ++; }
		lastErr = err;
		await key( turnKey, Math.abs( err ) > 0.1 );
		if ( s.lever > 0.3 ) { await key( 'KeyQ', true ); await sleep( 150 ); await key( 'KeyQ', false ); }

	}

	await release();
	R.taxi = { seconds: + ( ( Date.now() - t0 ) / 1000 ).toFixed( 1 ), pointedSouth: south, at: s ? [ + s.x.toFixed( 0 ), + s.z.toFixed( 0 ) ] : null };
	if ( ! s || ! south ) { R.error = 'could not taxi round to the south'; results.planes[ id ] = R; await evaluate( 'window.__ARCADE.fleet.leave( true )' ).catch( () => {} ); await sleep( 2500 ); continue; }

	// ---- the run: full power, held straight with the stick; stick back once she is flying
	const start = s;
	await key( 'ShiftLeft', true );
	const t1 = Date.now();
	let unstick = null, minClear = Infinity, top = 0, minCoastOnRun = Infinity, maxKmh = 0, pitchKey = 'KeyW', pitchChecked = false, mishap = null;
	prev = s;
	while ( Date.now() - t1 < 150000 ) {

		await sleep( 250 );
		s = await read();
		if ( ! s ) break;
		log.push( [ + ( ( Date.now() - t1 ) / 1000 ).toFixed( 1 ), + s.x.toFixed( 0 ), + s.y.toFixed( 1 ), + s.z.toFixed( 0 ), + ( s.v * 3.6 ).toFixed( 0 ), s.mode ] );
		const dx = s.x - prev.x, dz = s.z - prev.z;
		prev = s;
		const err = Math.atan2( dx, dz );
		maxKmh = Math.max( maxKmh, ( s.mode === 'air' ? s.air : s.v ) * 3.6 );
		if ( s.wreck || s.events.some( ( e ) => /crash|wreck|strike|capsiz/i.test( String( e ) ) ) ) { mishap = s.events.join( ',' ) || 'wreck'; break; }
		if ( s.mode !== 'air' ) {

			minCoastOnRun = Math.min( minCoastOnRun, s.coast );
			// hold the line south with small stick inputs (the torque swings her)
			// (running south, east is to her left: east of the line wants stick right, D)
			await key( 'KeyD', err > 0.05 );
			await key( 'KeyA', err < - 0.05 );
			await key( pitchKey, s.v * 3.6 > ( ROTATE[ id ] ?? 200 ) );

		} else {

			if ( ! unstick ) unstick = { seconds: + ( ( Date.now() - t1 ) / 1000 ).toFixed( 1 ), runM: Math.round( Math.hypot( s.x - start.x, s.z - start.z ) ), kmh: Math.round( s.air * 3.6 ), at: [ Math.round( s.x ), Math.round( s.z ) ], nearestLandM: Math.round( s.coast ) };
			await key( 'KeyA', false ); await key( 'KeyD', false );
			if ( s.y > 5 ) minClear = Math.min( minClear, s.y - s.ground ); // (once she is clear of the swell she left)
			top = Math.max( top, s.y );
			// climb: stick back; if she sinks with the stick held, it is the other key
			await key( pitchKey, s.y < 140 );
			if ( ! pitchChecked && ( Date.now() - t1 ) / 1000 > unstick.seconds + 5 ) { pitchChecked = true; if ( s.vs < - 0.5 && s.y < 20 ) { await key( pitchKey, false ); pitchKey = 'KeyS'; } }
			if ( s.y >= 140 || ( Date.now() - t1 ) / 1000 > unstick.seconds + 40 ) break;

		}

	}

	await release();
	R.takeOff = unstick;
	R.afterUnstick = unstick ? { topHeightM: Math.round( top ), lowestClearanceM: + minClear.toFixed( 1 ), topSpeedKmh: Math.round( maxKmh ), endedAt: s ? [ Math.round( s.x ), Math.round( s.y ), Math.round( s.z ) ] : null } : null;
	R.nearestShoreOnTheRunM = Math.round( minCoastOnRun );
	R.mishap = mishap;
	R.ok = !! unstick && ! mishap && top >= 100 && minClear > 3;
	R.track = log.filter( ( _, i ) => i % 8 === 0 );
	results.planes[ id ] = R;
	console.log( id, JSON.stringify( { taxi: R.taxi, takeOff: R.takeOff, after: R.afterUnstick, shoreOnRun: R.nearestShoreOnTheRunM, mishap, ok: R.ok } ) );
	// give her up: the game brings her back to her berth
	await evaluate( 'window.__ARCADE.fleet.leave( true )' ).catch( () => {} );
	await sleep( 3000 );

}

writeFileSync( join( out, `flight-check-${ world }.json` ), JSON.stringify( results, null, 1 ) );
console.log( 'wrote', join( out, `flight-check-${ world }.json` ) );
process.exit( 0 );
