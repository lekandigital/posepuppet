// The float — a low timber pontoon off the west side of the pier, where the small craft and the
// racing seaplanes lie. It is reached by a stair through the gap that already exists in the pier's
// west rail (bay 20), so the pier itself is untouched. Everything is static geometry written with
// Tidewater's builder and props into its own group, with walkable colliders for Tidewater's walker.
//
// Layout (world metres; +z is out to sea, the pier runs along x = 55):
//
//      sea                                 ^ +z
//    ← [S.6B]    ← [M.C.72]   ← [M.33]     |      alongside, bows west
//   ===================================┐   |
//   perch          float               │stair → pier walkway (x 53.7..56.3)
//   ===================================┘
//      [single scull]      [rowboat]              alongside, bows west
//      beach

import { WORLD } from '../../../vendor/tidewater/src/world/WorldLayout.js';
import { cleat, tireFender, ropeCoil, lifeRing, buoy } from '../../../vendor/tidewater/src/world/Props.js';
import { Builder, WOOD, HARD, C, lin, Vector3, meshesFrom, rand } from './kit.js';

const P = WORLD.pier;
const ZB0 = P.zStart + 0.35, ZBN = ( P.zEnd - P.headDepth ) + 0.25;
const NB = Math.round( ( ZBN - ZB0 ) / 3.0 );
const bentZ = ( i ) => ZB0 + i * ( ZBN - ZB0 ) / NB;

export const FLOAT = {
	z: ( bentZ( 20 ) + bentZ( 21 ) ) / 2, // centre of the rail gap
	xEast: P.x - P.width / 2 - 0.25,
	xWest: 14,
	halfW: 1.25,
	deck: 0.62,
};

// Where each craft lies when nobody is using it is ITS OWNER'S to say: a berth is part of the
// craft's registration (kernel/craft.ts: CraftDef.berth; see craft/row/module.ts and
// craft/seaplane/module.ts), written in terms of FLOAT. The float grows its fittings from the
// registered berths: two cleats for each, and an outer mooring buoy for each aircraft.
//
// The float's length is taken, bows west, by (x from, to): S.6B 16.5 to 25.5, scull 22.9 to 31.1
// (shore side), M.C.72 28 to 37, rowboat 39.7 to 43.3 (shore side), M.33 39.5 to 48.5. The west end
// (x 14 to 16) is free: PERCH is kept there for a bird. A new craft needs a stretch of its own;
// ask in COORDINATION/REQUESTS.md if the float has to grow.
export const PERCH = { x: FLOAT.xWest - 0.1, z: FLOAT.z, psi: 0, tie: 'none' };

// which fittings a berth gets: said by the berth, else by which side of the float it is on
const tieOf = ( b ) => b.tie ?? ( b.z > FLOAT.z ? 'aircraft' : 'boat' );

// a spot on the float to stand when stepping off a craft
export const ASHORE = { x: 36, z: FLOAT.z, yaw: Math.PI / 2 };

// `berths`: every registered craft's berth (whether or not ?crafts= leaves the craft itself out).
// They are fitted east to west on each side, which is the order the float was first built in, so
// the weathering of every plank is unchanged.
export function buildFloat( { terrain, colliders, mats, berths = [] } ) {

	const eastFirst = ( a, b ) => b.x - a.x;
	const aircraft = berths.filter( ( b ) => tieOf( b ) === 'aircraft' ).sort( eastFirst );
	const boats = berths.filter( ( b ) => tieOf( b ) === 'boat' ).sort( eastFirst );

	const B = new Builder();
	const R = rand( 0x5EA9 );
	const { z: Z, xEast: X1, xWest: X0, halfW: HW, deck: DK } = FLOAT;
	const _c = new Vector3(), _h = new Vector3();
	const box = ( cx, cy, cz, hx, hy, hz, opts ) => colliders.addBox( _c.set( cx, cy, cz ), _h.set( hx, hy, hz ), 0, opts );
	const tone = () => { const k = R.range( 0.82, 1.08 ), w = R.range( - 0.02, 0.05 ); return [ k * ( 1 + w ), k, k * ( 1 - w ) ]; };
	const wood = ( w0 = 0.6, w1 = 0.95 ) => WOOD( R.next(), R.range( w0, w1 ), 0, 0 );

	// ---- deck: planks across the float (a patchwork like the pier's), stringers, fascia
	const pitch = 0.168;
	for ( let x = X0 + pitch / 2; x < X1; x += pitch ) {

		const w = pitch - R.range( 0.006, 0.02 );
		B.box( 'wood', x, DK - 0.022, Z + R.range( - 0.015, 0.015 ), w, 0.044, HW * 2 + R.range( - 0.03, 0.05 ), { grain: 2, ry: R.range( - 0.006, 0.006 ), tint: tone(), data: wood() } );

	}

	for ( const dz of [ - HW + 0.12, 0, HW - 0.12 ] ) B.beam( 'wood', [ X0, DK - 0.14, Z + dz ], [ X1, DK - 0.14, Z + dz ], 0.12, 0.2, { tint: tone(), data: wood( 0.8, 1 ) } );
	for ( const s of [ - 1, 1 ] ) B.beam( 'wood', [ X0 - 0.03, DK - 0.13, Z + s * ( HW + 0.03 ) ], [ X1, DK - 0.13, Z + s * ( HW + 0.03 ) ], 0.05, 0.26, { tint: tone(), data: wood( 0.7, 0.95 ) } );
	B.beam( 'wood', [ X0 - 0.03, DK - 0.13, Z - HW ], [ X0 - 0.03, DK - 0.13, Z + HW ], 0.05, 0.26, { tint: tone(), data: wood( 0.7, 0.95 ) } );
	// flotation: sealed drums under the stringers, half in the water
	for ( let x = X0 + 1.1; x < X1 - 0.6; x += 2.15 ) for ( const s of [ - 1, 1 ] ) {

		B.cyl( 'hard', x - 0.45, DK - 0.56, Z + s * 0.62, 0.29, 0.29, 0.9, { segs: 10, rz: - Math.PI / 2, capBot: true, tint: R.chance( 0.2 ) ? lin( 0x24507a ) : C.black, data: HARD( R.next(), 0.15, 0, 0.55 ) } );

	}

	box( ( X0 + X1 ) / 2, DK - 0.04, Z, ( X1 - X0 ) / 2, 0.04, HW, { walkable: true, solid: true, tag: 'arcadeFloat' } );

	// ---- guide piles (the float rides up and down them): pairs through hoops at four stations
	const piles = [];
	for ( const x of [ X0 + 0.5, X0 + 12.5, X0 + 25, X1 - 4.2 ] ) for ( const s of [ - 1, 1 ] ) {

		if ( s === - 1 && x < X1 - 6 ) continue; // the shore side is kept clear for the small boats (one pile by the stair)
		const px = x, pz = Z + s * ( HW + 0.24 );
		const g = terrain.heightAt( px, pz );
		const top = 2.5 + R.range( - 0.15, 0.25 ), r = 0.15 * R.range( 0.9, 1.12 );
		B.cyl( 'wood', px, g - 1.4, pz, r * 0.9, r * 1.05, top - g + 1.4, { segs: 10, rx: R.range( - 0.012, 0.012 ), rz: R.range( - 0.012, 0.012 ), tint: tone(), data: wood( 0.85, 1 ) } );
		B.torus( 'hard', px, DK - 0.05, pz, r + 0.06, 0.022, { rx: Math.PI / 2, radial: 5, tubular: 14, tint: C.galv, data: HARD( R.next(), 0.5, 0.8, 0.5 ) } );
		colliders.addCylinder( px, pz, r + 0.02, g - 1.4, top, { tag: 'pile' } );
		piles.push( { x: px, z: pz, top } );

	}

	// ---- the stair down from the pier walkway (through the rail gap), treads on two stringers
	const stairW = 1.15;
	const rise = P.deckHeight - DK, steps = 7, run = 0.43;
	const sx0 = X1 + 0.25; // pier walkway edge
	for ( let i = 0; i < steps; i ++ ) {

		const y = P.deckHeight - ( i + 1 ) * rise / ( steps + 1 );
		const x = sx0 - 0.1 - ( i + 0.5 ) * run;
		B.box( 'wood', x, y - 0.02, Z, run - 0.05, 0.04, stairW, { grain: 2, tint: tone(), data: wood() } );
		box( x, y - 0.12, Z, run / 2, 0.12, stairW / 2, { walkable: true, solid: true, tag: 'arcadeStair' } );

	}

	const sxEnd = sx0 - 0.1 - steps * run;
	for ( const s of [ - 1, 1 ] ) {

		B.beam( 'wood', [ sx0, P.deckHeight - 0.16, Z + s * ( stairW / 2 + 0.03 ) ], [ sxEnd - 0.1, DK + 0.02, Z + s * ( stairW / 2 + 0.03 ) ], 0.05, 0.24, { tint: tone(), data: wood( 0.7, 0.95 ) } );
		// handrail on posts
		const top0 = [ sx0 - 0.1, P.deckHeight + 0.92, Z + s * ( stairW / 2 + 0.03 ) ], top1 = [ sxEnd, DK + 0.95, Z + s * ( stairW / 2 + 0.03 ) ];
		B.beam( 'wood', top0, top1, 0.06, 0.045, { tint: tone(), data: wood() } );
		for ( const k of [ 0.04, 0.5, 0.97 ] ) {

			const x = top0[ 0 ] + ( top1[ 0 ] - top0[ 0 ] ) * k, yt = top0[ 1 ] + ( top1[ 1 ] - top0[ 1 ] ) * k;
			B.box( 'wood', x, yt - 0.5, top0[ 2 ], 0.07, 1.0, 0.07, { grain: 1, tint: tone(), data: wood() } );

		}

	}

	// ---- fittings: cleats where the craft tie up, fenders on the shore side, rope, a ring
	const cleats = [];
	for ( const b of aircraft ) {

		for ( const dx of [ - 2.5, 2.5 ] ) cleat( B, b.x + dx, DK, Z + HW - 0.16, 0, R.next() );
		cleats.push( { x: b.x, y: DK + 0.06, z: Z + HW - 0.16 } );

	}

	for ( const b of boats ) {

		for ( const dx of [ - 1.2, 1.2 ] ) cleat( B, b.x + dx, DK, Z - HW + 0.16, 0, R.next() );
		cleats.push( { x: b.x, y: DK + 0.06, z: Z - HW + 0.16 } );

	}

	for ( let x = X0 + 3; x < X1 - 5; x += 5.3 ) tireFender( B, x, DK - 0.02, Z - HW - 0.06, 0, 0.5, R.next() );
	ropeCoil( B, X0 + 2.2, DK, Z + 0.5, 0.08, 0.3, 5, R.next() );
	ropeCoil( B, 36.6, DK, Z - 0.6, 0.07, 0.26, 4, R.next(), C.ropeBlue );
	// a post with a life ring at the foot of the stair
	B.box( 'wood', sxEnd - 0.7, DK + 0.6, Z + HW - 0.12, 0.09, 1.2, 0.09, { grain: 1, tint: tone(), data: wood() } );
	lifeRing( B, sxEnd - 0.7, DK + 0.95, Z + HW - 0.2, Math.PI, R.next() );
	// outer bow moorings: ahead and on the seaward side, clear of the alongside aircraft's wings
	const buoys = [];
	for ( const b of aircraft ) {

		const bx = b.x + Math.sin( b.psi ) * 5.5 + Math.cos( b.psi ) * 7;
		const bz = b.z + Math.cos( b.psi ) * 5.5 - Math.sin( b.psi ) * 7;
		buoy( B, bx, - 0.07, bz, C.orange, C.white, 1, R.next(), { rz: R.range( - 0.08, 0.08 ) } );
		buoys.push( { x: bx, z: bz } );

	}

	const group = meshesFrom( B, mats, { name: 'arcade_float' } );
	return { group, piles, cleats, buoys, stairFoot: { x: sxEnd - 0.4, z: Z } };

}
