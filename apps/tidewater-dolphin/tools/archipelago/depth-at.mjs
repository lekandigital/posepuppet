#!/usr/bin/env node
// What lies at a list of points in both worlds: ground height (negative = depth of water), signed
// distance to the shore on Moanara (positive in water) and which island's footprint. For laying or
// re-checking courses, marks, pylons and sites against the new geography without starting the game.
//
//   node tools/archipelago/depth-at.mjs 26,24 -12,27 950,620          points as x,z
//   node tools/archipelago/depth-at.mjs --file points.json            [{ "name": "...", "x": 0, "z": 0 }, ...]
//   node tools/archipelago/depth-at.mjs --line 5,60,5,560,25           every 25 m along a line x0,z0,x1,z1
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORLD } from '../../vendor/tidewater/src/world/WorldLayout.js';
import { TerrainData } from '../../vendor/tidewater/src/world/TerrainData.js';
import { applyMoanaraLayout } from '../../src/archipelago/layout.js';
import { ArchipelagoTerrainData } from '../../src/archipelago/ArchipelagoTerrainData.js';

const here = dirname( fileURLToPath( import.meta.url ) );
const argv = process.argv.slice( 2 );
let pts = [];
for ( let i = 0; i < argv.length; i ++ ) {

	if ( argv[ i ] === '--file' ) pts.push( ...JSON.parse( readFileSync( argv[ ++ i ], 'utf8' ) ) );
	else if ( argv[ i ] === '--line' ) {

		const [ x0, z0, x1, z1, step = 25 ] = argv[ ++ i ].split( ',' ).map( Number );
		const len = Math.hypot( x1 - x0, z1 - z0 );
		for ( let s = 0; s <= len + 1e-6; s += step ) pts.push( { name: `line +${ Math.round( s ) } m`, x: x0 + ( x1 - x0 ) * s / len, z: z0 + ( z1 - z0 ) * s / len } );

	} else {

		const [ x, z ] = argv[ i ].split( ',' ).map( Number );
		pts.push( { name: argv[ i ], x, z } );

	}

}

const legacy = new TerrainData();
const pkg = JSON.parse( readFileSync( join( here, '../../public/world/moanara/coast.json' ), 'utf8' ) );
applyMoanaraLayout( WORLD, pkg );
const T = new ArchipelagoTerrainData( pkg );
const names = [ 'sea', pkg.islands[ 0 ].name, pkg.islands[ 1 ].name ];
const out = pts.map( ( p ) => {

	const c = T.coastDistance( p.x, p.z );
	const inLegacy = Math.abs( p.x ) < 1024 && Math.abs( p.z ) < 1024;
	return { name: p.name, x: + p.x.toFixed( 1 ), z: + p.z.toFixed( 1 ), original_m: inLegacy ? + legacy.heightAt( p.x, p.z ).toFixed( 1 ) : null, moanara_m: + T.heightAt( p.x, p.z ).toFixed( 1 ), shore_m: + c.d.toFixed( 0 ), on: names[ c.island ] };

} );
if ( argv.includes( '--json' ) ) console.log( JSON.stringify( out, null, 1 ) );
else for ( const r of out ) console.log( `${ String( r.name ).padEnd( 26 ) } (${ r.x }, ${ r.z })`.padEnd( 48 ), `original ${ r.original_m === null ? 'outside' : r.original_m }`.padEnd( 18 ), `moanara ${ r.moanara_m }`.padEnd( 16 ), `shore ${ r.shore_m } m`.padEnd( 14 ), r.on );
