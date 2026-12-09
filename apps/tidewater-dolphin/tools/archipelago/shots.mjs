#!/usr/bin/env node
// In-game evidence shots of the Moanara Isles through the review window (review.mjs, same RPC the
// tests use): free camera at named poses, a few seconds for the temporal filters to settle, then the
// rendered frame is read back from the GPU (the engine's own Readback, as Bench.shots() does) and
// posted to a local collector that writes PNGs: <out>/<world><tag>/<view>.png. No page screenshot:
// a headless Chrome on a GPU without a display presents nothing to screenshot.
//
//   node review.mjs --headless --viewport=1440x810 --url=/?noAudio      (once; see review.mjs)
//   node tools/archipelago/shots.mjs [--views a,b,c] [--out dir] [--settle 2.5] [--world legacy] [--tag x]
//                                    [--pose x,y,z,yaw,pitch,time --name n]   (one ad-hoc pose)
//
// Tidewater's convention: yaw 0 looks toward -z (north), pi/2 toward -x (west), pi toward +z
// (south, the open sea off the home cove); pitch > 0 looks up. Metres, y up, sea level 0.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, sleep, navigate, waitFor, baseUrl } from '../../eval/lib/rpc.mjs';
import { startCollector } from '../../eval/lib/collector.mjs';

const HERE = dirname( fileURLToPath( import.meta.url ) );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

import { VIEWS } from './shots-views.mjs';

const out = resolve( arg( 'out', join( HERE, '../../eval/archipelago/shots' ) ) );
const tag = arg( 'tag', '' );
const settle = Number( arg( 'settle', 2.5 ) );
const world = arg( 'world', 'archipelago' );
mkdirSync( out, { recursive: true } );

let views = VIEWS;
if ( arg( 'pose', null ) ) {

	const [ x, y, z, yaw, pitch, time ] = arg( 'pose', '' ).split( ',' ).map( Number );
	views = { [ arg( 'name', 'pose' ) ]: { p: [ x, y, z ], yaw, pitch, time: time || 15 } };

} else if ( arg( 'views', null ) ) {

	views = Object.fromEntries( arg( 'views', '' ).split( ',' ).map( ( n ) => [ n, VIEWS[ n ] ] ) );

} else if ( world === 'legacy' ) views = Object.fromEntries( Object.entries( VIEWS ).filter( ( [ , v ] ) => v.legacy ) );

// make sure the page is the requested world
const cur = await evaluate( 'window.__app ? window.__app.world : null' ).catch( () => null );
if ( cur !== world || process.argv.includes( '--reload' ) ) {

	const flags = arg( 'flags', 'noAudio' );
	await navigate( `${ baseUrl() }/?world=${ world }&${ flags.split( ',' ).join( '&' ) }` );
	await waitFor( '!!( window.__app && window.__app.ui && window.__app.dolphin )', { label: 'app ready', timeoutMs: 600000 } );
	await sleep( 3000 );

}

const PORT = Number( arg( 'port', 5192 ) );
const folder = world + tag;
const collector = await startCollector( { port: PORT, outDir: out } );

const record = { world, at: new Date().toISOString(), views: {} };
for ( const [ name, v ] of Object.entries( views ) ) {

	if ( ! v ) { console.log( 'unknown view', name ); continue; }
	const info = await evaluate( `(() => {
		const app = window.__app, V = app.camera.position.constructor;
		app.settings.timeOfDay = ${ v.time };
		app.setFreeCam( true );
		let y = ${ v.p[ 1 ] };
		const ground = app.terrainData.heightAt( ${ v.p[ 0 ] }, ${ v.p[ 2 ] } );
		if ( ${ v.ground !== undefined } ) y = Math.max( ground, 0 ) + ${ v.ground ?? 0 };
		app.fly.setPose( new V( ${ v.p[ 0 ] }, y, ${ v.p[ 2 ] } ), ${ v.yaw }, ${ v.pitch } );
		app.fly.velocity.set( 0, 0, 0 );
		return { y, ground };
	})()` );
	// a dry lens: the free camera may just have left the water, which wets it on the next frame
	await sleep( 400 );
	await evaluate( `(() => { const l = window.__app.post && window.__app.post.lens; if ( l ) l.wet.value = 0; return true; })()` );
	await sleep( settle * 1000 );
	const shot = await evaluate( `(async () => {
		const [ { readTexture }, { Texture }, { GPU } ] = await Promise.all( [ import( '/vendor/tidewater/src/engine/gpu/Readback.js' ), import( '/vendor/tidewater/src/engine/gpu/Texture.js' ), import( '/vendor/tidewater/src/engine/gpu/GPU.js' ) ] );
		const app = window.__app, { width, height } = app.engine.canvas;
		let out = window.__archShotOut;
		if ( ! out || out.width !== width || out.height !== height ) out = window.__archShotOut = new Texture( { width, height, format: GPU.format, usage: [ 'render', 'copySrc', 'sample' ], label: 'archipelago shot' } );
		app.post.outputTexture = out;
		try {
			await new Promise( ( r ) => { let n = 0; const tick = () => ( ++ n >= 6 ? r() : requestAnimationFrame( tick ) ); requestAnimationFrame( tick ); } );
			const img = await readTexture( out );
			const body = new Uint8Array( 8 + img.data.byteLength );
			new Uint32Array( body.buffer, 0, 2 ).set( [ img.width, img.height ] );
			body.set( new Uint8Array( img.data ), 8 );
			// the collector expects BGRA (the Mac's canvas format); on Vulkan the canvas format is RGBA
			if ( String( GPU.format ).startsWith( 'rgba' ) ) for ( let i = 8; i < body.length; i += 4 ) { const r = body[ i ]; body[ i ] = body[ i + 2 ]; body[ i + 2 ] = r; }
			await fetch( 'http://127.0.0.1:${ PORT }/${ folder }-${ name }.bgra', { method: 'POST', body } );
			return { width: img.width, height: img.height };
		} finally { app.post.outputTexture = null; }
	})()` );
	const stats = await evaluate( `(() => { const a = window.__app; return { lodNodes: a.terrain.lod.count, fps: a.ui && a.ui.fpsValue ? a.ui.fpsValue : null }; })()` ).catch( () => ( {} ) );
	record.views[ name ] = { ...v, cameraY: info.y, groundAtCamera: info.ground, ...stats, ...shot };
	console.log( 'shot', name, JSON.stringify( info ), JSON.stringify( stats ), JSON.stringify( shot ) );

}

mkdirSync( join( out, folder ), { recursive: true } );
writeFileSync( join( out, folder, 'shots.json' ), JSON.stringify( record, null, 1 ) );
collector.close?.();
process.exit( 0 );
