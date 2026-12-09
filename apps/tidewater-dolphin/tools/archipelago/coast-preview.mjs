#!/usr/bin/env node
// Coast field preview: builds the runtime coast field from the baked package exactly as the game
// does and writes a map of it (land shaded by distance inland, 100 m contour bands, cliff weight
// along the shore) with a metric grid. Used to author the ridge skeleton against real coordinates.
//
//   node tools/archipelago/coast-preview.mjs [--out dir] [--window x0,z0,x1,z1] [--ppm 0.5]
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCoastField, measureCoastField } from '../../src/archipelago/CoastField.js';
import { writePNG, drawText, drawLine } from './png.mjs';

const here = dirname( fileURLToPath( import.meta.url ) );
const arg = ( name, def ) => {

	const i = process.argv.indexOf( '--' + name );
	return i > 0 ? process.argv[ i + 1 ] : def;

};

const pkg = JSON.parse( readFileSync( join( here, '../../public/world/moanara/coast.json' ), 'utf8' ) );
const out = resolve( arg( 'out', join( here, '../../eval/archipelago' ) ) );
mkdirSync( out, { recursive: true } );

const f = buildCoastField( pkg, pkg.domain );
const m = measureCoastField( f );
console.log( JSON.stringify( { ms: f.ms, edges: f.edges, bounds: f.bounds, measured: m, texel: f.texel } ) );

const win = arg( 'window', '-1700,-2900,1500,950' ).split( ',' ).map( Number );
const ppm = Number( arg( 'ppm', 0.5 ) );
const [ X0, Z0, X1, Z1 ] = win;
const W = Math.round( ( X1 - X0 ) * ppm ), H = Math.round( ( Z1 - Z0 ) * ppm );
const rgb = new Uint8Array( W * H * 3 );
const sample = ( g, x, z ) => {

	const i = Math.floor( ( x - f.origin ) / f.texel ), j = Math.floor( ( z - f.origin ) / f.texel );
	if ( i < 0 || j < 0 || i >= f.res || j >= f.res ) return null;
	return g[ j * f.res + i ];

};

for ( let y = 0; y < H; y ++ ) for ( let x = 0; x < W; x ++ ) {

	const wx = X0 + ( x + 0.5 ) / ppm, wz = Z0 + ( y + 0.5 ) / ppm;
	const d = sample( f.d, wx, wz ), id = sample( f.id, wx, wz ), cw = sample( f.cliff, wx, wz );
	let c;
	if ( d === null ) c = [ 0, 0, 0 ];
	else if ( d > 0 ) {

		// water: darker with distance; inland water tinted
		const t = Math.min( 1, d / 600 );
		c = id ? [ 60, 150, 190 ] : [ 30 - 18 * t, 70 - 30 * t, 110 - 40 * t ];
		if ( d < 4 ) c = [ 70 + 185 * cw, 200 - 150 * cw, 90 - 60 * cw ]; // shoreline, coloured by cliff weight

	} else {

		const e = - d;
		const band = Math.floor( e / 100 );
		const v = 0.45 + 0.09 * Math.min( band, 6 );
		c = id === 1 ? [ 70 * v + 40, 150 * v + 30, 80 * v + 20 ] : [ 150 * v + 20, 140 * v + 30, 70 * v + 20 ];
		if ( e % 100 < 2 / ppm ) c = [ c[ 0 ] * 0.6, c[ 1 ] * 0.6, c[ 2 ] * 0.6 ]; // 100 m inland contours
		if ( e < 5 ) c = [ 70 + 185 * cw, 200 - 150 * cw, 90 - 60 * cw ];

	}

	const o = ( y * W + x ) * 3;
	rgb[ o ] = c[ 0 ]; rgb[ o + 1 ] = c[ 1 ]; rgb[ o + 2 ] = c[ 2 ];

}

const step = Number( arg( 'grid', 100 ) );
for ( let v = Math.ceil( X0 / step ) * step; v <= X1; v += step ) {

	const major = v % ( step * 5 ) === 0;
	drawLine( rgb, W, H, ( v - X0 ) * ppm, 0, ( v - X0 ) * ppm, H, [ 255, 255, 255 ], major ? 0.55 : 0.16 );
	if ( major ) drawText( rgb, W, H, ( v - X0 ) * ppm + 3, 3, 'x' + v );

}

for ( let v = Math.ceil( Z0 / step ) * step; v <= Z1; v += step ) {

	const major = v % ( step * 5 ) === 0;
	drawLine( rgb, W, H, 0, ( v - Z0 ) * ppm, W, ( v - Z0 ) * ppm, [ 255, 255, 255 ], major ? 0.55 : 0.16 );
	if ( major ) drawText( rgb, W, H, 3, ( v - Z0 ) * ppm + 3, 'z' + v );

}

const name = join( out, `coast-field${ arg( 'tag', '' ) }.png` );
writePNG( name, W, H, rgb );
console.log( 'wrote', name, W, H );
