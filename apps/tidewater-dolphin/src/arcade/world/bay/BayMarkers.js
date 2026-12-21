// BayMarkers — the look of the kernel's world markers (08 The Bay): buoys, the pylons of a gate, the
// wands of a ribbon. One family, restrained, that reads above the water and from under it.
//
// The kernel's marker kit (world/MarkerKit.js) keeps a pool of pieces, built behind the loading
// screen, and places and shows them each frame; any owner asks for a marker through the kernel and
// never touches the pool. That stays exactly so. What is done here is to give each pooled piece
// another body: the same sizes above the water (a gate's posts still stand four metres, a buoy's
// head is still two metres up, a wand's is 1.3 m), so nothing anyone laid has moved, in the family's
// own terms:
//
//   pale spars              bone white, no red and white banding: they are not harbour furniture
//   one band of sea colour  the same teal on every piece, above the wet line (Tidewater darkens
//                           everything within 0.9 m of the water)
//   a bead of light         small, the same colour on every piece, at the head: it is what reads at
//                           dusk and against a bright sea
//   a tail under water      a slender line down from each piece with a second bead on it, so that a
//                           swimmer coming up under a gate sees two points of light and the line
//                           between them, not the underside of a float
//
// The beads are one unlit material (the bay's fifth and last), made here once. Their colour is in
// `PALETTE`, with the colour 02's current may take for its own light so that the two agree.

import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Mesh, Color } from '../../../../vendor/tidewater/src/engine/index.js';
import { basicMaterial } from '../../../../vendor/tidewater/src/engine/render/Material.js';
import { G } from '../../../../vendor/tidewater/src/core/Globals.js';
import { Builder, HARD, C, lin, meshesFrom, rand } from '../kit.js';

const TAU = Math.PI * 2;

/** the family's colours (linear RGB) */
export const PALETTE = {
	/** the spars */
	spar: [ 0.88, 0.86, 0.8 ],
	/** the one band */
	band: [ 0.035, 0.26, 0.25 ],
	/** the bead of light, and its strength by day and by night (a colour is multiplied by it) */
	// (at night the exposure and the bloom are up for the moon: seen on 2026-12-21, a bead at 0.9 was a street lamp)
	bead: [ 0.5, 1.0, 0.86 ], beadDay: 1.5, beadNight: 0.13,
	/** what the current's own light may take, so that the way and its marks are one family (02's to use or not) */
	current: [ 0.42, 0.96, 0.9 ],
};

/** several small spheres as one geometry: [ x, y, z, r ] each */
function beads( list, rings = 6, segs = 10 ) {

	const p = [], n = [], uv = [], idx = [];
	let base = 0;
	for ( const [ cx, cy, cz, r ] of list ) {

		for ( let j = 0; j <= rings; j ++ ) {

			const v = j / rings, th = v * Math.PI;
			for ( let i = 0; i <= segs; i ++ ) {

				const u = i / segs, ph = u * TAU;
				const x = Math.sin( th ) * Math.cos( ph ), y = Math.cos( th ), z = Math.sin( th ) * Math.sin( ph );
				p.push( cx + x * r, cy + y * r, cz + z * r ); n.push( x, y, z ); uv.push( u, v );

			}

		}

		for ( let j = 0; j < rings; j ++ ) for ( let i = 0; i < segs; i ++ ) {

			const a = base + j * ( segs + 1 ) + i, b = a + segs + 1;
			idx.push( a, a + 1, b, b, a + 1, b + 1 );

		}

		base += ( rings + 1 ) * ( segs + 1 );

	}

	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) );
	g.setAttribute( 'normal', new Float32BufferAttribute( n, 3 ) );
	g.setAttribute( 'uv', new Float32BufferAttribute( uv, 2 ) );
	g.setIndex( new Uint16BufferAttribute( idx, 1 ) );
	g.computeBoundingSphere();
	return g;

}

export class BayMarkers {

	/** `world`: what a module's preload is given. The kernel's pool is found in the scene by the names its kit gives it. */
	constructor( world ) {

		const scene = world.scene, mats = world.mats;
		const R = rand( 0x3A2CE2 );
		this.glow = basicMaterial( { name: 'bay-glow-marker', color: new Color( 0, 0, 0 ), emissive: new Color( 0, 0, 0 ) } );
		this.glow.localLightsCheap = true;
		const spar = lin( 0xe4dfd0 ), band = lin( 0x1f7d78 );
		const geo = {
			buoy: beads( [ [ 0, 2.0, 0, 0.13 ], [ 0, - 1.7, 0, 0.1 ] ] ),
			pylon: beads( [ [ 0, 4.08, 0, 0.15 ], [ 0, - 1.3, 0, 0.1 ], [ 0, - 2.7, 0, 0.1 ] ] ),
			float: beads( [ [ 0, 1.28, 0, 0.08 ], [ 0, - 0.72, 0, 0.055 ] ] ),
		};
		const body = {
			// a low pale float, a short mast with the band, the bead at two metres; a tail to 2.1 m down
			buoy: ( B ) => {

				const d = HARD( R.next(), 0.1, 0, 0.5 );
				B.lathe( 'hard', 0, - 0.28, 0, [ [ 0, 0 ], [ 0.34, 0.05 ], [ 0.44, 0.3 ], [ 0.36, 0.62 ], [ 0.1, 0.78 ], [ 0, 0.8 ] ], { segs: 12, tint: spar, data: d } );
				B.cyl( 'hard', 0, 0.5, 0, 0.03, 0.04, 1.38, { segs: 6, tint: spar, data: d } );
				B.cyl( 'hard', 0, 1.36, 0, 0.055, 0.055, 0.34, { segs: 8, tint: band, data: d } );
				B.cyl( 'hard', 0, - 2.1, 0, 0.014, 0.014, 1.85, { segs: 4, tint: spar, data: d } );

			},
			// a slender pale pole on a small collar, the band twice, the bead at its head; a tail to three metres down
			pylon: ( B ) => {

				const d = HARD( R.next(), 0.1, 0, 0.5 );
				B.cyl( 'hard', 0, - 0.5, 0, 0.045, 0.06, 4.5, { segs: 8, tint: spar, data: d } );
				for ( const y of [ 1.5, 3.1 ] ) B.cyl( 'hard', 0, y, 0, 0.068, 0.068, 0.36, { segs: 8, tint: band, data: d } );
				B.lathe( 'hard', 0, - 0.14, 0, [ [ 0, 0 ], [ 0.22, 0.03 ], [ 0.27, 0.14 ], [ 0.22, 0.25 ], [ 0, 0.28 ] ], { segs: 10, tint: spar, data: d } );
				B.cyl( 'hard', 0, - 3.0, 0, 0.014, 0.014, 2.55, { segs: 4, tint: spar, data: d } );

			},
			// a wand on a small float, the band under the bead; a short tail
			float: ( B ) => {

				const d = HARD( R.next(), 0.1, 0, 0.5 );
				B.cyl( 'hard', 0, - 0.4, 0, 0.016, 0.022, 1.62, { segs: 6, tint: spar, data: d } );
				B.lathe( 'hard', 0, - 0.08, 0, [ [ 0, 0 ], [ 0.09, 0.02 ], [ 0.12, 0.09 ], [ 0.09, 0.16 ], [ 0, 0.18 ] ], { segs: 8, tint: spar, data: d } );
				B.cyl( 'hard', 0, 0.98, 0, 0.03, 0.03, 0.16, { segs: 6, tint: band, data: d } );
				B.cyl( 'hard', 0, - 0.82, 0, 0.01, 0.01, 0.5, { segs: 4, tint: spar, data: d } );

			},
		};
		this.restyled = { buoy: 0, pylon: 0, float: 0 };
		for ( const g of scene.children.slice() ) {

			const m = /^arcade_marker_(buoy|pylon|float)$/.exec( g.name || '' );
			if ( ! m ) continue;
			const kind = m[ 1 ];
			// the pooled piece's own meshes are taken out of the group (they stay what they were, undrawn) and the family's put in
			for ( const old of g.children.slice() ) g.remove( old );
			const B = new Builder();
			body[ kind ]( B );
			const made = meshesFrom( B, mats, { name: `arcade_marker_${ kind }`, castShadow: false } );
			for ( const mesh of made.children.slice() ) { made.remove( mesh ); g.add( mesh ); }
			const bead = new Mesh( geo[ kind ], this.glow );
			bead.name = 'bay_marker_bead';
			bead.castShadow = false;
			bead.receiveShadow = false;
			g.add( bead );
			g.updateMatrixWorld( true );
			this.restyled[ kind ] ++;

		}

		this.update();

	}

	/** the beads' light follows the hour: a little more by day (the sea is bright), less at night (the exposure is up) */
	update() {

		const n = G.night.value;
		const k = PALETTE.beadDay + ( PALETTE.beadNight - PALETTE.beadDay ) * n;
		this.glow.emissive.setRGB( PALETTE.bead[ 0 ] * k, PALETTE.bead[ 1 ] * k, PALETTE.bead[ 2 ] * k );

	}

}

void C;
