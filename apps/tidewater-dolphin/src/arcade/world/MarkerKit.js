// The world kinds of marker (kernel/markers.ts): buoy, pylon, gate, ribbon — one plain default look,
// made with Tidewater's own builder and the village's hard material, so no
// new pipeline is compiled and they weather, wet and light like everything else in the bay.
//
// A fixed pool is built behind the loading screen and only moved and shown in play: nothing is
// created, uploaded or compiled while the game runs. 08 The Bay may replace this renderer.

import { Builder, HARD, C, meshesFrom, rand } from './kit.js';
import { MARKER_POOL, gatePosts, ribbonPoints } from '../kernel/markers';

function pooled( scene, mats, n, name, scale, build ) {

	const out = [];
	for ( let i = 0; i < n; i ++ ) {

		const B = new Builder();
		build( B, i );
		const g = meshesFrom( B, mats, { name: `arcade_marker_${ name }` } );
		g.scale.setScalar( scale );
		g.visible = false;
		scene.add( g );
		out.push( g );

	}

	return out;

}

export class MarkerKit {

	constructor( { scene, mats } ) {

		const R = rand( 0xB0A7 );
		this.warned = false;
		this.pool = {
			// a buoy with a topmark: a fat float, a short mast, an orange ball two metres up. (Tidewater
			// shades everything within about 0.9 m of the waterline as wet and dark, so a marker has to
			// carry its colour higher than that.)
			buoy: pooled( scene, mats, MARKER_POOL.buoy, 'buoy', 1, ( B ) => {

				const d = HARD( R.next(), 0.2, 0, 0.45 );
				B.lathe( 'hard', 0, - 0.3, 0, [ [ 0, 0 ], [ 0.42, 0.05 ], [ 0.5, 0.4 ], [ 0.42, 0.9 ], [ 0.16, 1.25 ], [ 0, 1.3 ] ], { segs: 12, tint: C.orange, data: d } );
				B.cyl( 'hard', 0, 0.9, 0, 0.045, 0.055, 0.95, { segs: 8, tint: C.white, data: d } );
				B.lathe( 'hard', 0, 1.7, 0, [ [ 0, 0 ], [ 0.2, 0.06 ], [ 0.3, 0.3 ], [ 0.2, 0.54 ], [ 0, 0.6 ] ], { segs: 12, tint: C.orange, data: d } );

			} ),
			// a pole on a float collar, banded red and white, a ball at its head: four metres clear of the water
			pylon: pooled( scene, mats, MARKER_POOL.pylon, 'pylon', 1, ( B ) => {

				const d = HARD( R.next(), 0.2, 0, 0.45 );
				B.cyl( 'hard', 0, - 0.9, 0, 0.07, 0.09, 4.9, { segs: 8, tint: C.white, data: d } );
				for ( const y of [ 0.9, 2.1, 3.3 ] ) B.cyl( 'hard', 0, y, 0, 0.1, 0.1, 0.55, { segs: 8, tint: C.red, data: d } );
				B.lathe( 'hard', 0, - 0.16, 0, [ [ 0, 0 ], [ 0.3, 0.03 ], [ 0.36, 0.16 ], [ 0.3, 0.29 ], [ 0, 0.32 ] ], { segs: 10, tint: C.orange, data: d } );
				B.lathe( 'hard', 0, 3.95, 0, [ [ 0, 0 ], [ 0.16, 0.05 ], [ 0.23, 0.22 ], [ 0.16, 0.39 ], [ 0, 0.44 ] ], { segs: 10, tint: C.orange, data: d } );

			} ),
			// for ribbons: a slender wand on a small float, a white ball at its head 1.3 m up (a dan buoy)
			float: pooled( scene, mats, MARKER_POOL.float, 'float', 1, ( B ) => {

				const d = HARD( R.next(), 0.2, 0, 0.45 );
				B.cyl( 'hard', 0, - 0.5, 0, 0.022, 0.03, 1.72, { segs: 6, tint: C.white, data: d } );
				B.lathe( 'hard', 0, - 0.1, 0, [ [ 0, 0 ], [ 0.12, 0.03 ], [ 0.16, 0.11 ], [ 0.12, 0.19 ], [ 0, 0.22 ] ], { segs: 8, tint: C.orange, data: d } );
				B.lathe( 'hard', 0, 1.14, 0, [ [ 0, 0 ], [ 0.1, 0.03 ], [ 0.14, 0.14 ], [ 0.1, 0.25 ], [ 0, 0.28 ] ], { segs: 8, tint: C.white, data: d } );

			} ),
		};

	}

	// once a frame: show exactly these markers, at the water's height
	sync( list, waterH = 0 ) {

		const used = { buoy: 0, pylon: 0, float: 0 };
		let short = false;
		// `scale`: how many times its plain size the piece is drawn (a marker's own `scale`; ribbons are always 1)
		const place = ( kind, x, z, psi = 0, scale = 1 ) => {

			const g = this.pool[ kind ][ used[ kind ] ];
			if ( ! g ) { short = true; return; }
			used[ kind ] ++;
			if ( g.position.x !== x || g.position.z !== z || g.position.y !== waterH || g.rotation.y !== psi || g.scale.x !== scale || ! g.visible ) {

				g.position.set( x, waterH, z );
				g.rotation.y = psi;
				g.scale.setScalar( scale );
				g.visible = true;
				g.updateMatrixWorld( true );

			}

		};

		for ( const m of list ) {

			if ( m.kind === 'buoy' ) place( 'buoy', m.x, m.z, m.psi ?? 0, m.scale ?? 1 );
			else if ( m.kind === 'pylon' ) place( 'pylon', m.x, m.z, m.psi ?? 0, m.scale ?? 1 );
			else if ( m.kind === 'gate' ) for ( const p of gatePosts( m ) ) place( 'pylon', p.x, p.z, m.psi ?? 0, m.scale ?? 1 );
			else if ( m.kind === 'ribbon' ) for ( const p of ribbonPoints( m ) ) place( 'float', p.x, p.z );

		}

		for ( const kind of Object.keys( this.pool ) ) for ( let i = used[ kind ]; i < this.pool[ kind ].length; i ++ ) if ( this.pool[ kind ][ i ].visible ) this.pool[ kind ][ i ].visible = false;
		if ( short && ! this.warned ) { this.warned = true; console.warn( '[arcade markers] more markers were asked for than the pool holds (24 buoys, 24 pylons, 64 floats): the extra ones are not drawn' ); }

	}

}
