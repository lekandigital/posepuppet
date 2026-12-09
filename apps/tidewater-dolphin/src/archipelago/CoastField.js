// Coast field of the Moanara Isles: the baked shoreline polygons (public/world/moanara/coast.json,
// see tools/archipelago/bake.py) turned into the per-texel fields the terrain generator works
// from, on the terrain's own grid:
//
//   d      Float32  signed distance (m) to the nearest shore: > 0 water (the sea and the inland
//                   waters), < 0 land. Exact to the polygon edges, not to texel centres.
//   id     Uint8    which island's footprint the texel lies in (0 open sea, 1 Nui, 2 Iti); inland
//                   water and the satellite rocks carry their island's id
//   land   Uint8    1 dry land (inside a shoreline or a rock, outside the inland waters)
//   cliff  Float32  cliff weight of the nearest shore point (0 beach .. 1 sea cliff; -1 where the
//                   nearest shore is an inland water, 2 where it is one of the survey's rocks)
//
// The vendored TerrainData gets its coast from three analytic ellipses; this is the one thing the
// archipelago replaces with data. Everything downstream (beach and seabed profiles, cliffs, the
// massif, masks) is Tidewater's own procedure fed with this distance.
//
// Method: scanline fill of the polygons (exact point-in-polygon at texel centres), exact
// point-to-segment distances in a narrow band along every edge, then a vector distance transform
// (8SSEDT) that carries the nearest SHORE POINT outward, so distances far from the coast are still
// measured to the real boundary and stay smooth.

const REACH = 1700; // m: beyond this the seabed profile has levelled off and nothing reads d

function flatten( ring ) {

	const out = new Float64Array( ring.length * 2 );
	for ( let k = 0; k < ring.length; k ++ ) {

		out[ k * 2 ] = ring[ k ][ 0 ];
		out[ k * 2 + 1 ] = ring[ k ][ 1 ];

	}

	return out;

}

// even-odd scanline fill at texel centres
function fillRing( ring, grid, value, N, origin, texel ) {

	const n = ring.length / 2;
	let zmin = Infinity, zmax = - Infinity;
	for ( let k = 0; k < n; k ++ ) {

		const z = ring[ k * 2 + 1 ];
		if ( z < zmin ) zmin = z;
		if ( z > zmax ) zmax = z;

	}

	const j0 = Math.max( 0, Math.ceil( ( zmin - origin ) / texel - 0.5 ) );
	const j1 = Math.min( N - 1, Math.floor( ( zmax - origin ) / texel - 0.5 ) );
	const xs = [];
	for ( let j = j0; j <= j1; j ++ ) {

		const zc = origin + ( j + 0.5 ) * texel;
		xs.length = 0;
		let ax = ring[ ( n - 1 ) * 2 ], az = ring[ ( n - 1 ) * 2 + 1 ];
		for ( let k = 0; k < n; k ++ ) {

			const bx = ring[ k * 2 ], bz = ring[ k * 2 + 1 ];
			if ( ( az <= zc ) !== ( bz <= zc ) ) xs.push( ax + ( zc - az ) * ( bx - ax ) / ( bz - az ) );
			ax = bx; az = bz;

		}

		xs.sort( ( p, q ) => p - q );
		for ( let m = 0; m + 1 < xs.length; m += 2 ) {

			const ia = Math.max( 0, Math.ceil( ( xs[ m ] - origin ) / texel - 0.5 ) );
			const ib = Math.min( N - 1, Math.floor( ( xs[ m + 1 ] - origin ) / texel - 0.5 ) );
			if ( ib >= ia ) grid.fill( value, j * N + ia, j * N + ib + 1 );

		}

	}

}

export function buildCoastField( pkg, { size, res } ) {

	const t0 = performance.now();
	const origin = - size / 2, texel = size / res, N = res;
	const land = new Uint8Array( N * N );
	const id = new Uint8Array( N * N );

	// shore rings: [ flat ring, per-vertex weights or a constant ]
	const shores = [];
	let x0 = Infinity, x1 = - Infinity, z0 = Infinity, z1 = - Infinity;
	for ( const isl of pkg.islands ) {

		const ring = flatten( isl.ring );
		for ( let k = 0; k < ring.length; k += 2 ) {

			if ( ring[ k ] < x0 ) x0 = ring[ k ];
			if ( ring[ k ] > x1 ) x1 = ring[ k ];
			if ( ring[ k + 1 ] < z0 ) z0 = ring[ k + 1 ];
			if ( ring[ k + 1 ] > z1 ) z1 = ring[ k + 1 ];

		}

		fillRing( ring, id, isl.id, N, origin, texel );
		fillRing( ring, land, 1, N, origin, texel );
		shores.push( { ring, w: Float32Array.from( isl.cliff ) } );
		for ( const r of isl.islets ) {

			const f = flatten( r );
			fillRing( f, id, isl.id, N, origin, texel );
			fillRing( f, land, 1, N, origin, texel );
			shores.push( { ring: f, w: 2 } ); // (2: marks a rock of the survey for the terrain)

		}

	}

	// inland waters last: holes in the land (soft shores)
	for ( const isl of pkg.islands ) for ( const r of isl.ponds ) {

		const f = flatten( r );
		fillRing( f, land, 0, N, origin, texel );
		shores.push( { ring: f, w: - 1 } ); // (negative: marks an inland water for the terrain)

	}

	// working window: the archipelago plus REACH
	const ci = ( v ) => Math.max( 0, Math.min( N - 1, v ) );
	const i0 = ci( Math.floor( ( x0 - REACH - origin ) / texel ) ), i1 = ci( Math.ceil( ( x1 + REACH - origin ) / texel ) );
	const j0 = ci( Math.floor( ( z0 - REACH - origin ) / texel ) ), j1 = ci( Math.ceil( ( z1 + REACH - origin ) / texel ) );
	const W = i1 - i0 + 1, H = j1 - j0 + 1;
	const px = new Float32Array( W * H ), pz = new Float32Array( W * H ), pw = new Float32Array( W * H );
	const d2 = new Float32Array( W * H ).fill( Infinity );
	const wx0 = origin + ( i0 + 0.5 ) * texel, wz0 = origin + ( j0 + 0.5 ) * texel; // centre of window cell (0, 0)

	// ---- exact band along every edge
	const R = 2.5 * texel;
	let edges = 0;
	for ( const { ring, w } of shores ) {

		const n = ring.length / 2;
		const varying = typeof w !== 'number';
		for ( let k = 0; k < n; k ++ ) {

			const k1 = ( k + 1 ) % n;
			const ax = ring[ k * 2 ], az = ring[ k * 2 + 1 ], bx = ring[ k1 * 2 ], bz = ring[ k1 * 2 + 1 ];
			const wa = varying ? w[ k ] : w, wb = varying ? w[ k1 ] : w;
			const ex = bx - ax, ez = bz - az;
			const len2 = ex * ex + ez * ez;
			const a0 = Math.max( 0, Math.floor( ( Math.min( ax, bx ) - R - wx0 ) / texel ) ), a1 = Math.min( W - 1, Math.ceil( ( Math.max( ax, bx ) + R - wx0 ) / texel ) );
			const b0 = Math.max( 0, Math.floor( ( Math.min( az, bz ) - R - wz0 ) / texel ) ), b1 = Math.min( H - 1, Math.ceil( ( Math.max( az, bz ) + R - wz0 ) / texel ) );
			for ( let j = b0; j <= b1; j ++ ) {

				const z = wz0 + j * texel;
				for ( let i = a0; i <= a1; i ++ ) {

					const x = wx0 + i * texel;
					let t = len2 > 0 ? ( ( x - ax ) * ex + ( z - az ) * ez ) / len2 : 0;
					t = t < 0 ? 0 : t > 1 ? 1 : t;
					const qx = ax + ex * t, qz = az + ez * t;
					const dd = ( x - qx ) * ( x - qx ) + ( z - qz ) * ( z - qz );
					const c = j * W + i;
					if ( dd < d2[ c ] ) {

						d2[ c ] = dd; px[ c ] = qx; pz[ c ] = qz; pw[ c ] = wa + ( wb - wa ) * t;

					}

				}

			}

			edges ++;

		}

	}

	const tBand = performance.now();

	// ---- vector distance transform: carry the nearest shore point outward (two sweeps)
	const tryFrom = ( c, x, z, n ) => {

		const dn = d2[ n ];
		if ( dn === Infinity ) return;
		const qx = px[ n ], qz = pz[ n ];
		const dd = ( x - qx ) * ( x - qx ) + ( z - qz ) * ( z - qz );
		if ( dd < d2[ c ] ) {

			d2[ c ] = dd; px[ c ] = qx; pz[ c ] = qz; pw[ c ] = pw[ n ];

		}

	};

	for ( let j = 0; j < H; j ++ ) {

		const z = wz0 + j * texel;
		const row = j * W;
		for ( let i = 0; i < W; i ++ ) {

			const c = row + i, x = wx0 + i * texel;
			if ( i > 0 ) tryFrom( c, x, z, c - 1 );
			if ( j > 0 ) {

				tryFrom( c, x, z, c - W );
				if ( i > 0 ) tryFrom( c, x, z, c - W - 1 );
				if ( i < W - 1 ) tryFrom( c, x, z, c - W + 1 );

			}

		}

		for ( let i = W - 2; i >= 0; i -- ) tryFrom( row + i, wx0 + i * texel, z, row + i + 1 );

	}

	for ( let j = H - 1; j >= 0; j -- ) {

		const z = wz0 + j * texel;
		const row = j * W;
		for ( let i = W - 1; i >= 0; i -- ) {

			const c = row + i, x = wx0 + i * texel;
			if ( i < W - 1 ) tryFrom( c, x, z, c + 1 );
			if ( j < H - 1 ) {

				tryFrom( c, x, z, c + W );
				if ( i < W - 1 ) tryFrom( c, x, z, c + W + 1 );
				if ( i > 0 ) tryFrom( c, x, z, c + W - 1 );

			}

		}

		for ( let i = 1; i < W; i ++ ) tryFrom( row + i, wx0 + i * texel, z, row + i - 1 );

	}

	// ---- signed distance and cliff weight on the full grid
	const d = new Float32Array( N * N );
	const cliff = new Float32Array( N * N );
	for ( let j = 0; j < N; j ++ ) {

		const inJ = j >= j0 && j <= j1;
		for ( let i = 0; i < N; i ++ ) {

			const k = j * N + i;
			if ( inJ && i >= i0 && i <= i1 ) {

				const c = ( j - j0 ) * W + ( i - i0 );
				const v = Math.sqrt( d2[ c ] );
				d[ k ] = land[ k ] ? - v : v;
				cliff[ k ] = pw[ c ];

			} else {

				// open sea beyond the window: at least REACH from any shore
				const ex = Math.max( i0 - i, i - i1, 0 ) * texel, ez = Math.max( j0 - j, j - j1, 0 ) * texel;
				d[ k ] = REACH + Math.hypot( ex, ez );

			}

		}

	}

	const bounds = { x0, x1, z0, z1 };
	return { d, id, land, cliff, size, res, origin, texel, bounds, edges, ms: { band: tBand - t0, total: performance.now() - t0 } };

}

// Dry land and inland water measured on the field (texel centres), per island id.
export function measureCoastField( f ) {

	const cell = f.texel * f.texel;
	const out = { land: {}, inlandWater: {}, landTotal: 0 };
	for ( let k = 0; k < f.land.length; k ++ ) {

		const i = f.id[ k ];
		if ( f.land[ k ] ) {

			out.land[ i ] = ( out.land[ i ] || 0 ) + cell;
			out.landTotal += cell;

		} else if ( i ) out.inlandWater[ i ] = ( out.inlandWater[ i ] || 0 ) + cell;

	}

	return out;

}
