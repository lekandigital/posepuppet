// ArchipelagoTerrainData — the Moanara Isles heightmap.
//
// A derived copy of Tidewater's world/TerrainData.js (vendored, pinned 4811ba4, never edited). It
// is the same generator: the same beach / seabed profiles, sea cliffs, ridge-envelope massif carved
// by the engine's slope-aligned erosion noise, volcanic plugs, 1-texel relief (outcrops, crags,
// layered cliffs), sea stacks, wave-cut platforms, the bay's cusps / bar / berm / dunes / scarp,
// footpaths, seabed seagrass and rubble, and the rock / sand / path / gully masks, with the same
// constants wherever the place is the same. Every system that took a TerrainData takes this
// (heights, masks, heightAt, normalAt, coastDistance, pathDistance, flatten, boundsFor, rockSites,
// pads): it is the one terrain representation of the archipelago world.
//
// What differs, and why (each marked `MOANARA:` below):
//
//   1. THE COAST IS DATA. TerrainData._coast is three ellipses plus noise; here the signed coast
//      distance comes from the baked shorelines (CoastField.js), unwarped, so the outlines of the
//      two measured islands survive exactly. Inland waters are part of it (water inside an island).
//   2. THE DOMAIN. 8192 m, 4096 samples: 2 m texels. Tidewater works on three grids (8 m fields,
//      2 m profile, 1 m detail); here the profile and the detail share the 2 m grid, so the base
//      profile is as fine as Tidewater's and only the last 1 m octave of relief is not there.
//      All index arithmetic takes the texel size; the hard-coded z windows of the passes became
//      the land's bounding box.
//   3. THE SKELETON. Ridges, tablelands, plugs, valleys and sea stacks are those of
//      MoanaraShape.js. The home cove keeps Tidewater's beach zone, village valley, pier channel,
//      reef platform and footpaths at their original coordinates.
//   4. ROCK AND SAND COME FROM THE SHORE. Tidewater's coast is rocky everywhere but the bay; here
//      each stretch of shore carries a cliff weight read from the measured ground behind it, so
//      the reference islands' cliffed coasts stand as (taller) sea cliffs and their low shores are
//      beaches and coves backed by lowland.
//   5. RELIEF IS SCALED TO THE ISLANDS. Erosion gullies, sea cliffs and stacks are larger in
//      proportion to massifs that are twice as high.
import { Noise2D, smoothstep, clamp, lerp } from '../../vendor/tidewater/src/util/Noise.js';
import { WORLD } from '../../vendor/tidewater/src/world/WorldLayout.js';
import { softRamp, erosionNoise, sampleGrid, boxBlur } from '../../vendor/tidewater/src/world/terrain/TerrainNoise.js';
import { PATHS, polylineDistance } from '../../vendor/tidewater/src/world/terrain/IslandShape.js';
import { buildCoastField } from './CoastField.js';
import { ridgeEnvelope, valleyOpen, PLUGS, SEA_STACKS, NUI } from './MoanaraShape.js';

// central bay: the beach and its underwater profile stay smooth (the surf is tuned for it)
// (Tidewater's beachZoneAt, unchanged: the home cove's beach lies where the original bay's did)
const beachZoneAt = ( x, z ) => ( 1 - smoothstep( 120, 205, Math.abs( x - 10 ) ) ) * ( 1 - smoothstep( 40, 140, z + 40 ) ) * smoothstep( - 260, - 120, z );

const VILLAGE = WORLD.village.center;
const LAND_MARGIN = 64; // m around the land's bounding box covered by the land passes
const SEA_MARGIN = 460; // m: the shallow-seabed passes reach this far off the land's bounding box

export class ArchipelagoTerrainData {

	// pkg: the baked coast package (public/world/moanara/coast.json)
	constructor( pkg, seed = 7 ) {

		this.pkg = pkg;
		this.name = pkg.name;
		this.size = pkg.domain.size;
		this.res = pkg.domain.res;
		this.texel = this.size / this.res;
		this.origin = - this.size / 2;
		this.noise = new Noise2D( seed );
		this.noise2 = new Noise2D( seed * 31 + 5 );
		this.noise3 = new Noise2D( seed * 131 + 17 );
		const n = this.res * this.res;
		this.heights = new Float32Array( n );
		this.rock = new Float32Array( n ); // rockiness mask (0 sand/soil .. 1 bare rock)
		this.sand = new Uint8Array( n ); // loose sand cover (beach, dunes, seabed)
		this.path = new Uint8Array( n ); // worn footpaths
		this.gully = new Uint8Array( n ); // drainage lines carved by the erosion noise
		this.seagrass = new Uint8Array( n ); // seagrass meadows on the shallow seabed (1.5 - 12 m deep)
		this.rubble = new Uint8Array( n ); // dark coral rubble / rock heads on the seabed
		this.scarp = new Uint8Array( n ); // face of the eroded embankment behind the bay beach
		this.rockSites = []; // outcrops / stacks for the rock scatter: { x, z, r, h, kind }
		this.pads = []; // building pads flattened by the village (trampled ground in the splat map)
		this.paths = PATHS;
		this.timings = {};
		this.generate();
		this.buildMinMax();

	}

	// signed coast distance (m): > 0 water (the sea and inland waters), < 0 land.
	// MOANARA: read from the coast field kept at half resolution (bilinear); TerrainData evaluates its
	// analytic coast here. `island`: 0 open sea, 1 Nui, 2 Iti (footprint, inland water included).
	coastDistance( x, z ) {

		const c = this.coast;
		let fx = ( x - this.origin ) / c.texel - 0.5, fz = ( z - this.origin ) / c.texel - 0.5;
		fx = fx < 0 ? 0 : fx > c.res - 1.001 ? c.res - 1.001 : fx;
		fz = fz < 0 ? 0 : fz > c.res - 1.001 ? c.res - 1.001 : fz;
		const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
		const k = j * c.res + i, g = c.d;
		const d = ( g[ k ] * ( 1 - tx ) + g[ k + 1 ] * tx ) * ( 1 - tz ) + ( g[ k + c.res ] * ( 1 - tx ) + g[ k + c.res + 1 ] * tx ) * tz;
		return { d, beachZone: beachZoneAt( x, z ), island: this.islandAt( x, z ) };

	}

	// which island's footprint (x, z) lies in: 0 open sea, 1 Moanara Nui, 2 Moanara Iti
	islandAt( x, z ) {

		const i = Math.floor( ( x - this.origin ) / this.texel ), j = Math.floor( ( z - this.origin ) / this.texel );
		if ( i < 0 || j < 0 || i >= this.res || j >= this.res ) return 0;
		return this.island[ j * this.res + i ];

	}

	// ------------------------------------------------------------------ generation

	_envelope( x, z ) {

		const n = this.noise, n3 = this.noise3;
		const wx = x + n.fbm( x / 300, z / 300, 3 ) * 60 + n3.fbm( x / 130, z / 130, 2 ) * 28;
		const wz = z + n.fbm( x / 300 + 7.1, z / 300 - 3.3, 3 ) * 60 + n3.fbm( x / 130 + 5.2, z / 130 - 1.7, 2 ) * 28;
		return ridgeEnvelope( wx, wz );

	}

	generate() {

		const T = this.timings;
		let t = performance.now();
		const tick = ( name ) => {

			const now = performance.now();
			T[ name ] = Math.round( now - t );
			t = now;

		};

		const { origin, res, texel } = this;
		const n = this.noise, n2 = this.noise2, n3 = this.noise3;

		// ---- MOANARA: the coast field (distance, island id, cliff weight) from the baked shorelines
		const cf = buildCoastField( this.pkg, { size: this.size, res } );
		const D = cf.d, CW = cf.cliff, ID = cf.id;
		this.island = ID;
		this.landBounds = cf.bounds; // x0, x1, z0, z1 of the shorelines
		tick( 'coast' );

		// land window (texel indices) for the land passes, and a wider one for the shallow seabed
		const win = ( m ) => ( {
			i0: Math.max( 1, Math.floor( ( cf.bounds.x0 - m - origin ) / texel ) ), i1: Math.min( res - 2, Math.ceil( ( cf.bounds.x1 + m - origin ) / texel ) ),
			j0: Math.max( 1, Math.floor( ( cf.bounds.z0 - m - origin ) / texel ) ), j1: Math.min( res - 2, Math.ceil( ( cf.bounds.z1 + m - origin ) / texel ) ),
		} );
		this._landWin = win( LAND_MARGIN );
		this._seaWin = win( SEA_MARGIN );

		// ---- grid A: 8 m (large, smooth fields: deep-sea variation, the ridge envelope, the valleys)
		const NA = Math.round( this.size / 8 ), TA = this.size / NA;
		const Adeep = new Float32Array( NA * NA );
		const AE = new Float32Array( NA * NA ), AO = new Float32Array( NA * NA );
		for ( let j = 0; j < NA; j ++ ) {

			const z = origin + ( j + 0.5 ) * TA;
			for ( let i = 0; i < NA; i ++ ) {

				const x = origin + ( i + 0.5 ) * TA;
				const k = j * NA + i;
				Adeep[ k ] = n.fbm( x / 220, z / 220, 4 );
				// massif envelope only over the islands (MOANARA: the coast field says where they are)
				if ( sampleGrid( D, res, origin, texel, x, z ) < 90 ) {

					AE[ k ] = this._envelope( x, z );
					AO[ k ] = valleyOpen( x, z, n.noise( x / 80, z / 80 ) * 26 );

				}

			}

		}

		// envelope gradient
		const Agx = new Float32Array( NA * NA ), Agz = new Float32Array( NA * NA );
		for ( let j = 1; j < NA - 1; j ++ ) for ( let i = 1; i < NA - 1; i ++ ) {

			const k = j * NA + i;
			Agx[ k ] = ( AE[ k + 1 ] - AE[ k - 1 ] ) / ( 2 * TA );
			Agz[ k ] = ( AE[ k + NA ] - AE[ k - NA ] ) / ( 2 * TA );

		}

		// MOANARA: the cliff weight is that of the NEAREST shore point, so it jumps along the lines
		// equidistant from two stretches of shore. Away from the water's edge it is replaced by blurred
		// copies (wider the farther out), so nothing derived from it shows those lines.
		const ACw = new Float32Array( NA * NA );
		for ( let j = 0; j < NA; j ++ ) for ( let i = 0; i < NA; i ++ ) {

			const ci = Math.min( res - 1, Math.floor( ( ( i + 0.5 ) * TA ) / texel ) ), cj = Math.min( res - 1, Math.floor( ( ( j + 0.5 ) * TA ) / texel ) );
			const w = CW[ cj * res + ci ];
			ACw[ j * NA + i ] = w > 1 ? 0.7 : Math.max( 0, w );

		}

		const B1 = boxBlur( boxBlur( ACw, NA, NA, 3 ), NA, NA, 3 ); // ~ 100 m
		const B2 = boxBlur( boxBlur( B1, NA, NA, 10 ), NA, NA, 10 ); // ~ 350 m
		tick( 'gridA' );

		// ---- the profile (Tidewater's grid B, here on the terrain's own 2 m grid)
		const H = this.heights;
		const R0 = new Float32Array( res * res ); // rockiness of the profile
		const BZ = new Float32Array( res * res ); // home beach zone
		const SOFT = new Uint8Array( res * res ); // sandy-shore weight elsewhere (coves, inland waters)
		const gully = this.gully;
		const rc = WORLD.reef.center, rr = WORLD.reef.radius;
		const pierX = WORLD.pier.x;
		for ( let j = 0; j < res; j ++ ) {

			const z = origin + ( j + 0.5 ) * texel;
			for ( let i = 0; i < res; i ++ ) {

				const k = j * res + i;
				const d = D[ k ];
				const x = origin + ( i + 0.5 ) * texel;

				// open sea far from any shore: the profile has levelled off (nothing else varies out here)
				if ( d > 720 ) {

					H[ k ] = - Math.min( 45.7 + ( d - 700 ) * 0.05, 85 ) + sampleGrid( Adeep, NA, origin, TA, x, z ) * 6;
					continue;

				}

				const idv = ID[ k ];
				const inland = d >= 0 && idv !== 0; // an inland water
				const bz = beachZoneAt( x, z ); // (only the home cove of Nui lies inside it)

				// MOANARA: rockiness of the coast from the cliff weight of the nearest shore. cove: 1 on a
				// low sandy shore, 0 under a cliffed one (the measured cliff zones, sharpened).
				const cwRaw = CW[ k ]; // < 0: the nearest shore is an inland water; > 1: a rock of the survey
				const ad = d < 0 ? - d : d;
				const isRock = cwRaw > 1.5;
				let cw = cwRaw < 0 ? 0 : isRock ? 0.7 : cwRaw;
				if ( ad > 8 ) {

					cw = lerp( cw, sampleGrid( B1, NA, origin, TA, x, z ), smoothstep( 8, 48, ad ) );
					if ( ad > 60 ) cw = lerp( cw, sampleGrid( B2, NA, origin, TA, x, z ), smoothstep( 60, 220, ad ) );

				}

				const lake = cwRaw < 0 ? 1 - smoothstep( 40, 90, ad ) : 0; // beside an inland water
				const cwj = cw + n3.fbm( x / 95, z / 95, 2 ) * 0.14;
				const cove = inland ? 1 : Math.max( lake, 1 - smoothstep( 0.16, 0.48, cwj ) );
				const boost = isRock ? 0 : smoothstep( 0.5, 0.95, cwj ) * ( 1 - lake ); // the steepest measured shores: taller cliffs
				// the floor of the home cove beyond the beach zone is rocky and drops away as the original
				// bay's did (Tidewater: rm = 1 - bz * 1.4 everywhere off the two headlands)
				const homeBay = d >= 0 && ! inland ? ( 1 - smoothstep( 230, 330, Math.abs( x - 30 ) ) ) * smoothstep( - 80, - 40, z ) * ( 1 - smoothstep( 260, 380, z ) ) : 0;
				const rm = Math.max( 1 - Math.max( bz * 1.4, cove * 1.25 ), homeBay * ( 1 - bz * 1.4 ) );
				let rock = 0;
				if ( rm > 0.35 ) rock = smoothstep( 0.35, 0.75, clamp( rm * ( 0.55 + 0.45 * n2.fbm( x / 60, z / 60, 3 ) + 0.3 * boost ), 0, 1 ) );

				let h, carve = 0;

				if ( d >= 0 ) {

					if ( inland ) {

						// MOANARA: inland waters are shallow, soft-floored basins at sea level
						h = - Math.min( d * 0.045, 4.6 ) + n.fbm( x / 45, z / 45, 3 ) * 0.25 * smoothstep( 8, 40, d );
						rock = 0;

					} else {

						// MOANARA: the home cove is two thirds the width of the original bay, so its flanks are
						// nearer everything in it. Inside it the profile is entered with the distance the
						// original bay would give (the beach line, or 1.5 x the flank distance), so the
						// float, the pier head and the sites on the cove floor lie in the depths they had.
						// Still 0 at every shore; elsewhere ds = d.
						const ds = homeBay > 0 && z > - 46 ? lerp( d, Math.min( Math.max( z + 46, d ), 1.5 * d ), homeBay ) : d;
						let depth;
						if ( ds < 70 ) depth = ds * 0.05;
						else if ( ds < 260 ) depth = 3.5 + ( ds - 70 ) * 0.06;
						else if ( ds < 700 ) depth = 14.9 + ( ds - 260 ) * 0.07;
						else depth = 45.7 + ( ds - 700 ) * 0.05;
						depth = Math.min( depth, 85 );
						depth *= lerp( 1, 2.4, rock * ( 1 - smoothstep( 150, 400, ds ) ) );

						// seabed variation (ripples skipped far offshore where nobody can see them)
						const sandRipple = ds < 420 ? n.fbm( x / 45, z / 45, 3 ) * 0.6 * ( 1 - smoothstep( 380, 420, ds ) ) : 0;
						const deepVar = sampleGrid( Adeep, NA, origin, TA, x, z ) * 6 * smoothstep( 60, 400, ds );
						h = - depth + sandRipple * smoothstep( 8, 40, ds ) + deepVar;

						// rocky seabed near cliffs
						if ( rock > 0 && ds < 300 ) h += rock * n2.ridged( x / 25, z / 25, 4 ) * 5 * smoothstep( 0, 20, ds ) * ( 1 - smoothstep( 120, 300, ds ) );

						// coral reef platform
						const rd = Math.hypot( x - rc.x, z - rc.z );
						const reefMask = 1 - smoothstep( rr * 0.35, rr, rd );
						if ( reefMask > 0 ) {

							const bumps = n2.ridged( x / 11, z / 11, 4 ) * 2.8 + n.fbm( x / 5, z / 5, 2 ) * 0.5;
							h += reefMask * ( 1.2 + bumps );
							h = Math.min( h, - 1.4 );

						}

						// keep the swim/boat channel along the pier sandy
						const pierMask = ( 1 - smoothstep( 6, 16, Math.abs( x - pierX - 4 ) ) ) * smoothstep( - 60, - 20, z ) * ( 1 - smoothstep( 120, 200, z ) );
						if ( pierMask > 0 ) h = lerp( h, - depth + sandRipple * 0.3, pierMask * 0.8 );

					}

				} else {

					const e = - d;
					let beach;
					if ( e < 38 ) beach = e * 0.068;
					else if ( e < 70 ) beach = 2.584 + ( e - 38 ) * 0.03;
					else if ( e < 230 ) beach = 3.544 + ( e - 70 ) * 0.075;
					else beach = 15.544 + ( e - 230 ) * 0.04;

					const dunes = e > 25 && e < 240 ? smoothstep( 25, 60, e ) * ( 1 - smoothstep( 120, 240, e ) ) * n2.fbm( x / 30, z / 30, 3 ) * 0.9 : 0;
					h = beach + dunes;
					// MOANARA: the lowlands are wide enough here to roll a little
					if ( e > 90 ) h += n.fbm( x / 150, z / 150, 3 ) * 5 * smoothstep( 90, 260, e ) * ( 1 - bz );

					// large fields
					const E = sampleGrid( AE, NA, origin, TA, x, z );
					// the valleys: the village valley behind the home cove (Tidewater's own, reaching deeper
					// into a larger massif) and the authored ones (MoanaraShape VALLEYS)
					let open = sampleGrid( AO, NA, origin, TA, x, z );
					if ( idv === NUI && z > - 740 && z < 120 ) {

						// (Tidewater: smoothstep( 120, 230, .. ) across and ( 70, 340, e ) along. Here the walls
						// are three times as high, so they lean back over a wider foot; and the valley is
						// measured from its own beach, not from whichever shore is nearest)
						const bay = 1 - smoothstep( 95, 330, Math.abs( x - 22 - ( z + 100 ) * 0.08 + n.noise( z / 120, 3.7 ) * 30 ) );
						const along = Math.max( e, - 46 - z );
						open = Math.max( open, bay * ( 1 - smoothstep( 170, 620, along + n.noise( x / 80, z / 80 ) * 30 ) ) );

					}

					// MOANARA: inland the rock field follows the relief (bare highlands, soft valley floors)
					const hi = clamp( 0.3 + E / 150, 0, 1 ) * ( 1 - open ) * ( 1 - bz );
					const rockIn = hi > 0.35 ? smoothstep( 0.35, 0.75, clamp( hi * ( 0.5 + 0.5 * n2.fbm( x / 60, z / 60, 3 ) ), 0, 1 ) ) : 0;
					const rockCoast = rock;
					rock = lerp( rockCoast, rockIn, smoothstep( 60, 220, e ) );

					// sea cliffs on the rocky coast (MOANARA: taller where the measured shore is steepest)
					const cliffZone = rockCoast * ( 1 - smoothstep( 90, 170, e ) );
					if ( cliffZone > 0 ) {

						// (a rock of the survey is a low broken hump: on something 40 m across the cliff rule
						// alone would raise a cone)
						const cliff = isRock
							? Math.min( e * 1.15, 4 + n2.ridged( x / 31, z / 31, 4 ) * 11 ) + n2.fbm( x / 12, z / 12, 3 ) * 2.5
							: Math.min( e * ( 1.6 + 1.1 * boost ), 18 + 30 * boost + n2.ridged( x / 70, z / 70, 4 ) * ( 22 + 20 * boost ) ) + n2.fbm( x / 12, z / 12, 3 ) * 2.5;
						h = lerp( h, Math.max( h, cliff ), cliffZone );

					}

					// the massif, carved by slope-aligned erosion noise; the valleys stay open
					if ( E > 0.01 && open < 1 && ! isRock ) {

						let m = E;
						const gx = sampleGrid( Agx, NA, origin, TA, x, z ), gz = sampleGrid( Agz, NA, origin, TA, x, z );
						const slope = Math.sqrt( gx * gx + gz * gz );
						if ( slope > 0.005 ) {

							// meandering: warp the lookup a little so the gullies do not run dead straight
							const mx = x + n.noise( x / 45, z / 45 ) * 14, mz = z + n.noise( x / 45 + 9.1, z / 45 - 4.3 ) * 14;
							// MOANARA: deeper flutes on the higher walls (Tidewater: min( 30, 0.16 E ))
							carve = erosionNoise( mx, mz, gx, gz, 5, 160, Math.min( 46, 0.16 * E ) );
							m += carve;

						}

						// volcanic plugs: sheer rock towers crowning the ridges
						for ( const [ px, pz, R, HP ] of PLUGS ) {

							const dx = x - px, dz = z - pz;
							const r2 = dx * dx + dz * dz;
							if ( r2 > R * R * 1.8 ) continue;
							const a = Math.atan2( dz, dx );
							const ca = Math.cos( a ), sa = Math.sin( a );
							// lobed outline with vertical fluting (columnar jointing)
							const flute = Math.abs( n2.noise( ca * 4.5 + px * 0.1, sa * 4.5 ) ) * 0.14;
							const rrp = R * ( 1 + 0.2 * n.noise( ca * 1.3 + px, sa * 1.3 + pz ) + 0.08 * n2.noise( x / 17, z / 17 ) - flute );
							const u = Math.sqrt( r2 ) / rrp;
							// sheer walls, a talus apron at the foot and a craggy crown
							const wall = smoothstep( 1.0, 0.72, u );
							const apron = ( 1 - smoothstep( 0.9, 1.3, u ) ) * 0.12;
							const crown = 1 - 0.35 * u * u + n2.ridged( x / 19, z / 19, 3 ) * 0.35 - 0.15;
							m += HP * ( wall * crown + apron );

						}

						// where the massif meets the sea it drops as a sea cliff (steep on the rocky coast,
						// gentle behind beaches) so heights stay continuous across the shoreline.
						// MOANARA: a sandy shore softens only the first ~170 m behind it (beyond that the
						// walls may stand over the coastal flat), the steepest shores stand steeper
						// and a wall is not a plane: its pitch wanders along the coast (buttresses and
						// recesses) and the gullies of the massif run on down its face (Tidewater's sea
						// cliffs are a few tens of metres high; these stand hundreds)
						const softS = Math.max( bz, cove * ( 1 - smoothstep( 50, 170, e ) ) );
						const S = lerp( ( 2.0 + 1.0 * boost ) * ( 0.74 + 0.52 * n2.ridged( x / 120, z / 120, 3 ) ), 0.5, softS );
						m *= 1 - open;
						const face = e * S + carve * 0.6 * smoothstep( 15, 90, e ) * ( 1 - softS ) + n2.fbm( x / 9, z / 9, 2 ) * 1.5 * ( 1 - softS );
						m -= softRamp( m - face, 3 );
						h = h + softRamp( m - h, 6 );

					}

					gully[ k ] = Math.round( smoothstep( 4, 18, - carve ) * 255 );

				}

				H[ k ] = h;
				R0[ k ] = rock;
				BZ[ k ] = bz;
				SOFT[ k ] = Math.round( cove * ( 1 - 0.72 * lake ) * 255 );

			}

		}

		tick( 'profile' );

		this._detail( H, D, R0, BZ );
		tick( 'detail' );

		this.seaStacks = this._placeStacks( D );

		this._features( H, D, R0, BZ );
		tick( 'features' );

		this._scarp( H, D, R0, BZ );
		tick( 'scarp' );

		this._seabed( H, R0, ID, D );
		tick( 'seabed' );

		this._masks( H, D, R0, BZ, SOFT );
		// MOANARA: where the shore is low and sandy (0 .. 255), kept for the vegetation scatter (beach
		// palms, dune flora) as Tidewater keeps its bay zone in a formula
		this.softShore = SOFT;
		// soften the masks so material transitions never show the texel grid
		this.rock = boxBlur( this.rock, res, res, 1 );
		tick( 'masks' );

		// fade to deep ocean floor at the domain border
		const band = Math.ceil( 120 / texel ) + 1;
		for ( let j = 0; j < res; j ++ ) {

			if ( Math.min( j, res - 1 - j ) >= band ) {

				for ( let i = 0; i < band; i ++ ) this._fadeBorder( H, i, j );
				for ( let i = res - band; i < res; i ++ ) this._fadeBorder( H, i, j );

			} else {

				for ( let i = 0; i < res; i ++ ) this._fadeBorder( H, i, j );

			}

		}

		// MOANARA: keep the coast distance at half resolution for coastDistance() (16 MB instead of 64)
		const hr = res >> 1;
		const dh = new Float32Array( hr * hr );
		for ( let j = 0; j < hr; j ++ ) for ( let i = 0; i < hr; i ++ ) {

			const a = ( 2 * j ) * res + 2 * i;
			dh[ j * hr + i ] = ( D[ a ] + D[ a + 1 ] + D[ a + res ] + D[ a + res + 1 ] ) * 0.25;

		}

		this.coast = { d: dh, res: hr, texel: texel * 2 };
		tick( 'border' );
		T.total = Object.values( T ).reduce( ( a, b ) => a + b, 0 );
		T.coastField = cf.ms;

	}

	_fadeBorder( H, i, j ) {

		const res = this.res;
		const e = Math.min( i, j, res - 1 - i, res - 1 - j ) * this.texel;
		const t = smoothstep( 0, 120, e );
		const k = j * res + i;
		H[ k ] = lerp( - 90, H[ k ], t );

	}

	// relief at the texel scale on land: micro undulation and rock outcrops breaking through the slopes
	_detail( H, D, R0, BZ ) {

		const res = this.res, o = this.origin, tx = this.texel, n2 = this.noise2, n3 = this.noise3;
		const inv2t = 0.5 / tx;
		const { i0, i1, j0, j1 } = this._landWin;
		for ( let j = j0; j <= j1; j ++ ) {

			const z = o + ( j + 0.5 ) * tx;
			for ( let i = i0; i <= i1; i ++ ) {

				const k = j * res + i;
				const h = H[ k ];
				if ( h < - 6 ) continue;
				const d = D[ k ];
				const x = o + ( i + 0.5 ) * tx;
				const e = - d;
				const bz = BZ[ k ];
				// keep the bay beach, its dunes and the village smooth
				const vd = Math.hypot( x - VILLAGE.x, z - VILLAGE.z );
				const calm = Math.max( bz * ( 1 - smoothstep( 70, 130, e ) ), 1 - smoothstep( 105, 150, vd ) );
				const wild = 1 - calm;
				if ( wild <= 0.01 ) continue;
				const gx = H[ k + 1 ] - H[ k - 1 ], gz = H[ k + res ] - H[ k - res ];
				const slope = Math.sqrt( gx * gx + gz * gz ) * inv2t;

				// soft undulation on land (creep, root mounds)
				let add = 0;
				if ( e > 4 ) add += n3.fbm( x / 17, z / 17, 2 ) * 0.28 * smoothstep( 4, 30, e );

				const r0 = R0[ k ];

				// crags: broken, sharp-crested rock along the rocky waterline
				if ( r0 > 0.35 && e > - 25 && e < 40 ) {

					const crag = ( n2.ridged( x / 11 + 1.3, z / 11 - 4.4, 3 ) - 0.45 ) * 1.6 + ( n3.ridged( x / 4.3 + 8.8, z / 4.3, 2 ) - 0.45 ) * 0.5;
					add += crag * smoothstep( 0.35, 0.7, r0 ) * smoothstep( - 3, 1.5, h ) * ( 1 - smoothstep( 15, 38, e ) );

				}

				// layered cliffs: steep rocky ground steps into ledges and risers (lava flows)
				// (MOANARA: on the high walls inland as well as the sea cliffs; patchy so the bands never run for long)
				const reach = 1 - smoothstep( 60, 140, e ) * ( 1 - smoothstep( 60, 160, h ) );
				const layered = smoothstep( 0.45, 0.9, slope ) * r0 * reach * smoothstep( 1, 5, h ) *
					smoothstep( - 0.1, 0.35, n3.noise( x / 53 + 4.1, z / 53 ) );
				if ( layered > 0.02 ) {

					// big, irregular ledges (6-11 m lifts) rather than fine steps that read as noise
					const warp = n2.noise( x / 41, z / 41 ) * 5 + n3.noise( x / 17, z / 17 ) * 1.5;
					const step = 6 + 5 * ( 0.5 + 0.5 * n3.noise( x / 97, z / 97 ) );
					const t = ( h + warp ) / step;
					const f = Math.floor( t ), fr = t - f;
					const ledge = ( f + smoothstep( 0.25, 0.9, fr ) ) * step - warp;
					add += ( ledge - h ) * 0.3 * layered;

				}

				// rock outcrops: blocky bumps on steeper ground and around the rocky coast
				const want = Math.max( smoothstep( 0.35, 0.8, slope ), r0 * 0.8 );
				if ( want > 0.05 ) {

					// steep walls, a gently domed top and joints splitting the outcrop into blocks
					const rid = n2.fbm( x / 24 + 3.1, z / 24 - 7.7, 3 ) + n3.noise( x / 6.3, z / 6.3 ) * 0.08;
					const wall = smoothstep( 0.3, 0.36, rid );
					if ( wall > 0 ) {

						const dome = smoothstep( 0.36, 0.6, rid );
						const joint = 1 - smoothstep( 0.03, 0.09, Math.abs( n3.noise( x / 4.6 + 7.3, z / 4.6 - 1.9 ) ) );
						add += want * ( 1.5 + 1.5 * r0 ) * ( wall * 0.7 + dome * 0.45 ) * ( 1 - 0.3 * joint * wall );

					}

				}

				H[ k ] = h + add * wild;

			}

		}

	}

	// MOANARA: each authored sea stack is stood in the water just off its head: if the authored spot
	// is on land or too far out, the nearest spot 30 - 60 m off the shore is taken (deterministic)
	_placeStacks( D ) {

		const { res, origin, texel } = this;
		const dAt = ( x, z ) => {

			const i = Math.floor( ( x - origin ) / texel ), j = Math.floor( ( z - origin ) / texel );
			return i < 0 || j < 0 || i >= res || j >= res ? 1e4 : D[ j * res + i ];

		};

		return SEA_STACKS.map( ( [ sx, sz, r, h ] ) => {

			const ok = ( x, z ) => {

				const d = dAt( x, z );
				return d >= 30 && d <= 60;

			};

			if ( ok( sx, sz ) ) return [ sx, sz, r, h ];
			for ( let R = 6; R <= 120; R += 6 ) for ( let a = 0; a < 16; a ++ ) {

				const x = sx + Math.cos( a * Math.PI / 8 ) * R, z = sz + Math.sin( a * Math.PI / 8 ) * R;
				if ( ok( x, z ) ) return [ x, z, r, h ];

			}

			return [ sx, sz, r, h ];

		} );

	}

	// discrete features: sea stacks, wave-cut rock platforms, beach cusps / bars, dune ridges, paths
	_features( H, D, R0, BZ ) {

		const res = this.res, o = this.origin, tx = this.texel, n = this.noise, n2 = this.noise2, n3 = this.noise3;
		const ix = ( v ) => Math.max( 1, Math.min( res - 2, Math.floor( ( v - o ) / tx ) ) );

		// ---- sea stacks: steep columns with a rubble skirt
		for ( const [ sx, sz, r, hgt ] of this.seaStacks ) {

			const R = r * 2.4;
			const i0 = ix( sx - R ), i1 = ix( sx + R ) + 1;
			const j0 = ix( sz - R ), j1 = ix( sz + R ) + 1;
			for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

				const x = o + ( i + 0.5 ) * tx, z = o + ( j + 0.5 ) * tx;
				const dx = x - sx, dz = z - sz;
				const a = Math.atan2( dz, dx );
				// (MOANARA: a more lobed outline, a flatter and craggier crown: Tidewater has 0.22 / 0.25 / 2.2)
				const rr = r * ( 1 + 0.3 * n3.noise( Math.cos( a ) * 2.1 + sx, Math.sin( a ) * 2.1 + sz ) + 0.08 * n2.noise( x / 2.5, z / 2.5 ) );
				const u = Math.hypot( dx, dz ) / rr;
				const k = j * res + i;
				// column: near vertical faces, rounded shoulder, craggy top
				const col = smoothstep( 1.0, 0.82, u );
				const top = hgt * ( 1 - 0.14 * u * u ) + ( n2.ridged( x / 9, z / 9, 3 ) - 0.4 ) * 4.5;
				const skirt = ( 1 - smoothstep( 0.9, 2.4, u ) ) * ( 1.6 + n2.ridged( x / 4, z / 4, 2 ) * 1.4 );
				const base = H[ k ];
				let h = base + skirt;
				h = lerp( h, Math.max( h, top ), col );
				H[ k ] = h;
				R0[ k ] = Math.max( R0[ k ], 1 - smoothstep( 1.6, 2.4, u ) );

			}

			this.rockSites.push( { x: sx, z: sz, r, h: hgt, kind: 'stack' } );

		}

		// ---- rocky coast: wave-cut platform just below the cliffs with tide pools
		{

			const { i0, i1, j0, j1 } = this._landWin;
			for ( let j = j0; j <= j1; j ++ ) {

				const z = o + ( j + 0.5 ) * tx;
				for ( let i = i0; i <= i1; i ++ ) {

					const k = j * res + i;
					const d = D[ k ];
					if ( d < - 4 || d > 26 ) continue;
					const r0 = R0[ k ];
					if ( r0 < 0.3 ) continue;
					const x = o + ( i + 0.5 ) * tx;
					const width = 9 + 12 * ( 0.5 + 0.5 * n3.fbm( x / 45, z / 45, 2 ) );
					const inside = ( 1 - smoothstep( width * 0.7, width, d ) ) * smoothstep( 0.3, 0.6, r0 );
					if ( inside <= 0 ) continue;
					const pool = smoothstep( 0.2, 0.45, n2.noise( x / 3.1, z / 3.1 ) ) * 0.35;
					const shelf = - 0.35 + 0.35 * n.fbm( x / 7, z / 7, 2 ) + n2.ridged( x / 3, z / 3, 2 ) * 0.25 - pool;
					const h = H[ k ];
					if ( shelf > h ) {

						H[ k ] = lerp( h, shelf, inside );
						R0[ k ] = Math.max( R0[ k ], inside );

					}

				}

			}

		}

		// ---- the bay beach: cusps in the swash zone, a longshore bar, a berm crest and dune ridges
		{

			const i0 = ix( - 200 ), i1 = ix( 230 ) + 1;
			const j0 = ix( - 170 ), j1 = ix( 160 ) + 1;
			for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

				const k = j * res + i;
				const bz = BZ[ k ];
				if ( bz < 0.05 ) continue;
				const x = o + ( i + 0.5 ) * tx, z = o + ( j + 0.5 ) * tx;
				const d = D[ k ];
				const h = H[ k ];
				let add = 0;
				if ( d < 0 ) {

					const e = - d;
					// beach cusps: horns and embayments ~24 m apart in the upper swash
					const cusp = Math.sin( ( x + n.noise( x / 60, 3.3 ) * 9 ) * ( 2 * Math.PI / 24 ) );
					add += cusp * 0.09 * smoothstep( 4, 12, e ) * ( 1 - smoothstep( 20, 32, e ) );
					// berm crest at the top of the swash
					add += 0.14 * Math.exp( - Math.pow( ( e - 38 ) / 5, 2 ) );
					// dune ridges behind the beach, away from the village and the pier foot
					const vd = Math.hypot( ( x - VILLAGE.x ) * 0.8, z - VILLAGE.z );
					const away = smoothstep( 85, 125, vd ) * smoothstep( 14, 30, Math.abs( x - WORLD.pier.x ) );
					if ( away > 0 && e > 40 && e < 130 ) {

						const rid = 1 - Math.abs( n2.noise( x / 34, e / 15 + 11.3 ) );
						const hummock = n3.fbm( x / 9, z / 9, 2 );
						add += away * smoothstep( 44, 60, e ) * ( 1 - smoothstep( 95, 128, e ) ) * ( rid * rid * 1.3 + hummock * 0.35 );

					}

				} else {

					// longshore bar and trough (roughly zero mean over the profile)
					const bar = Math.exp( - Math.pow( ( d - 44 ) / 10, 2 ) ) * 0.28 - Math.exp( - Math.pow( ( d - 26 ) / 9, 2 ) ) * 0.31;
					add += bar * ( 0.7 + 0.3 * n.noise( x / 50, 7.7 ) ) * smoothstep( 5, 15, d );

				}

				H[ k ] = h + add * bz;

			}

		}

		// ---- footpaths: worn, slightly sunken
		for ( const p of PATHS ) {

			let x0 = Infinity, x1 = - Infinity, z0 = Infinity, z1 = - Infinity;
			for ( const [ px, pz ] of p.pts ) {

				x0 = Math.min( x0, px ); x1 = Math.max( x1, px ); z0 = Math.min( z0, pz ); z1 = Math.max( z1, pz );

			}

			// MOANARA: on the 2 m grid a 0.6 m path would fall between texels, so its mask is at least a
			// texel and a half wide (the terrain material draws the path from this mask)
			const pw = Math.max( p.w, tx * 0.8 );
			const R = pw * 2 + 2;
			const i0 = ix( x0 - R ), i1 = ix( x1 + R ) + 1;
			const j0 = ix( z0 - R ), j1 = ix( z1 + R ) + 1;
			for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

				const x = o + ( i + 0.5 ) * tx, z = o + ( j + 0.5 ) * tx;
				const [ dist ] = polylineDistance( p.pts, x, z );
				const w = pw * ( 1 + 0.25 * n2.noise( x / 6, z / 6 ) );
				const m = 1 - smoothstep( w * 0.6, w * 1.9, dist );
				if ( m <= 0 ) continue;
				const k = j * res + i;
				const v = Math.round( m * 255 );
				if ( v > this.path[ k ] ) this.path[ k ] = v;
				// sink up to 8 cm (none on the beach where it would disturb the swash)
				const sink = 0.08 * ( 1 - smoothstep( w * 0.4, w * 1.2, dist ) ) * smoothstep( 1.5, 3, H[ k ] );
				H[ k ] -= sink;

			}

		}

	}

	// Eroded embankment behind the bay beach (see TerrainData._scarp: unchanged but for the texel size).
	_scarp( H, D, R0, BZ ) {

		const res = this.res, o = this.origin, tx = this.texel, n = this.noise, n2 = this.noise2, n3 = this.noise3;
		const ix = ( v ) => Math.max( 1, Math.min( res - 2, Math.floor( ( v - o ) / tx ) ) );
		const scarp = this.scarp;
		const i0 = ix( - 200 ), i1 = ix( 230 ) + 1;
		const j0 = ix( - 190 ), j1 = ix( 0 ) + 1;
		for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

			const k = j * res + i;
			const bz = BZ[ k ];
			if ( bz < 0.3 ) continue;
			const e = - D[ k ];
			if ( e < 36 || e > 95 ) continue;
			const x = o + ( i + 0.5 ) * tx, z = o + ( j + 0.5 ) * tx;

			// gaps: village core, pier foot, footpaths, rock
			const vd = Math.hypot( ( x - VILLAGE.x ) * 0.8, z - VILLAGE.z );
			let gap = smoothstep( 45, 70, vd ) * smoothstep( 10, 22, Math.abs( x - WORLD.pier.x ) ) * ( 1 - smoothstep( 0.15, 0.4, R0[ k ] ) );
			for ( const p of PATHS ) {

				const [ dist ] = polylineDistance( p.pts, x, z );
				gap *= smoothstep( p.w + 1.5, p.w + 6, dist );

			}

			const Hs = ( 0.5 + 0.7 * smoothstep( - 0.4, 0.4, n3.noise( x / 38, 4.1 ) ) ) * gap * smoothstep( 0.3, 0.7, bz );
			if ( Hs < 0.02 ) continue;
			// slumped stretches: lower, wider, gentler faces
			const slump = smoothstep( 0.15, 0.6, n.noise( x / 23, 9.1 ) );
			const w = Math.max( 1.1 + slump * 1.8, tx * 0.9 );
			const hs = Hs * ( 1 - slump * 0.35 );
			const eS = Math.max( 44 + w * 0.5, 49 + n.noise( x / 45, 1.7 ) * 5 + n2.noise( x / 11, z / 11 ) * 1.5 );
			const t = e - eS;
			const face = smoothstep( - w * 0.5, w * 0.5, t );
			const back = 1 - smoothstep( 6, 24 + n2.noise( x / 30, 3.3 ) * 6, t );
			// fallen chunks and slumped sand at the toe
			const toe = smoothstep( - 4.5, - 2.5, t ) * ( 1 - smoothstep( - w * 0.5 - 0.4, - w * 0.5 + 0.3, t ) );
			const chunks = toe * Math.max( 0, n3.noise( x / 1.4, z / 1.4 ) + n2.noise( x / 3.1, z / 3.1 ) * 0.5 ) * 0.22 * hs;
			H[ k ] += hs * face * back + chunks;

			const faceM = smoothstep( - w * 0.5 - 0.35, - w * 0.5 + 0.25, t ) * ( 1 - smoothstep( w * 0.5 - 0.1, w * 0.5 + 0.7, t ) );
			const up = 0.55 + 0.45 * smoothstep( - w * 0.5, w * 0.5, t );
			const m = Math.max( faceM * up * smoothstep( 0.12, 0.35, hs ), toe * smoothstep( 0.02, 0.1, chunks ) * 0.3 );
			scarp[ k ] = Math.max( scarp[ k ], Math.round( clamp( m, 0, 1 ) * 255 ) );

		}

	}

	// Shallow seabed biomes: seagrass meadows and dark rubble / rock heads, 1.5 - 12 m deep (see
	// TerrainData._seabed). MOANARA: all round both islands and in the inland waters (seagrass only).
	_seabed( H, R0, ID, D ) {

		const res = this.res, o = this.origin, tx = this.texel, n = this.noise, n2 = this.noise2, n3 = this.noise3;
		const grass = this.seagrass, rubble = this.rubble;
		const rc = WORLD.reef.center, rr = WORLD.reef.radius;
		const px = WORLD.pier.x;
		const { i0, i1, j0, j1 } = this._seaWin;
		for ( let j = j0; j <= j1; j ++ ) {

			const z = o + ( j + 0.5 ) * tx;
			for ( let i = i0; i <= i1; i ++ ) {

				const k = j * res + i;
				const h = H[ k ];
				if ( h > - 1.2 || h < - 14 ) continue;
				if ( D[ k ] < 0 ) continue; // (a hollow on land is not seabed)
				const x = o + ( i + 0.5 ) * tx;
				const depth = - h;
				const r0 = R0[ k ];
				const inland = ID[ k ] !== 0;

				// exclusions (with ragged edges): reef core, the sandy swim / boat channel along the pier
				const rag = n2.noise( x / 9, z / 9 ) * 5 + n3.noise( x / 3.1, z / 3.1 ) * 1.5;
				const reef = 1 - smoothstep( rr * 0.6, rr * 0.8, Math.hypot( x - rc.x, z - rc.z ) + rag * 2 );
				const channel = ( 1 - smoothstep( 9, 13, Math.abs( x - px - 4 ) + rag ) ) * smoothstep( - 70, - 55, z ) * ( 1 - smoothstep( 45, 60, z + rag * 2 ) );
				const keep = ( 1 - reef ) * ( 1 - channel );
				if ( keep <= 0 ) continue;

				// seagrass: warped large-scale field with ragged margins, favouring 3 - 8 m; the depth
				// limits wander so the meadows never trace the (straight) isobaths of the bay
				const wx = x + n3.fbm( x / 60, z / 60, 2 ) * 26, wz = z + n3.fbm( x / 60 + 3.7, z / 60 - 8.1, 2 ) * 26;
				const dj = depth + n.noise( x / 23 + 5.5, z / 23 ) * 1.1 + n3.noise( x / 7, z / 7 ) * 0.3;
				const win = smoothstep( 1.7, 2.8, dj ) * ( 1 - smoothstep( 8.5, 12.5, dj ) ) * smoothstep( 1.2, 1.6, depth );
				const f = n.fbm( wx / 85, wz / 85, 3 ) + n2.noise( x / 17, z / 17 ) * 0.22 + n3.noise( x / 6, z / 6 ) * 0.08
					+ 0.12 * ( 1 - Math.abs( depth - 5.5 ) / 4 ) - 0.2 * r0 + ( inland ? 0.18 : 0 );
				let g = smoothstep( 0.1, 0.3, f ) * win * keep;
				if ( g > 0 ) {

					// blowouts: sand holes scoured inside the meadows
					const hole = smoothstep( 0.42, 0.62, n2.noise( x / 7.5 + 4.4, z / 7.5 ) + n3.noise( x / 2.7, z / 2.7 ) * 0.15 );
					g *= 1 - hole * 0.95;
					grass[ k ] = Math.round( g * 255 );
					H[ k ] = h + 0.12 * g * smoothstep( 2.2, 3.2, depth );

				}

				// rubble heads: sparse knobbly patches, more of them toward the rocky coasts
				const rw = inland ? 0 : smoothstep( 1.8, 3.0, depth ) * ( 1 - smoothstep( 11, 14, depth ) ) * keep;
				if ( rw > 0 ) {

					const b = n3.noise( x / 13 + 9.1, z / 13 - 2.2 ) + n.noise( x / 4.3, z / 4.3 ) * 0.3 + r0 * 0.35;
					const m = smoothstep( 0.52, 0.66, b ) * rw * ( 1 - g * 0.6 );
					if ( m > 0 ) {

						rubble[ k ] = Math.round( m * 255 );
						const knob = 0.5 + 0.5 * n2.ridged( x / 2.3, z / 2.3, 2 );
						H[ k ] = H[ k ] + 0.38 * m * knob * smoothstep( 2.4, 3.4, depth );

					}

				}

			}

		}

	}

	// rock / sand masks from the final shape (the gully mask was written with the profile)
	_masks( H, D, R0, BZ, SOFT ) {

		const res = this.res, o = this.origin, tx = this.texel, n2 = this.noise2, n3 = this.noise3;
		const rock = this.rock, sand = this.sand;
		const inv2t = 0.5 / tx;
		// baselines of the cavity / convexity tests in texels (Tidewater: 5 m and 3 m on a 1 m grid)
		const c5 = Math.max( 2, Math.round( 5 / tx ) ), c3 = Math.max( 1, Math.round( 3 / tx ) );
		const c5d = ( c5 * tx ) * ( c5 * tx ), c3d = ( c3 * tx ) * ( c3 * tx );
		const { i0, i1, j0, j1 } = this._seaWin;
		// everything outside the window is deep, sandy seabed
		sand.fill( 255 );
		for ( let j = j0; j <= j1; j ++ ) {

			const z = o + ( j + 0.5 ) * tx;
			for ( let i = i0; i <= i1; i ++ ) {

				const k = j * res + i;
				const h = H[ k ];
				const d = D[ k ];
				const r0 = R0[ k ];
				if ( h < - 14 ) {

					rock[ k ] = r0 * ( 1 - smoothstep( 80, 260, d ) );
					continue;

				}

				const x = o + ( i + 0.5 ) * tx;
				const gx = H[ k + 1 ] - H[ k - 1 ], gz = H[ k + res ] - H[ k - res ];
				const slope = Math.sqrt( gx * gx + gz * gz ) * inv2t;
				const bz = BZ[ k ];
				const nz = n2.noise( x / 23, z / 23 ) * 0.5 + n3.noise( x / 7, z / 7 ) * 0.25;

				// bare rock: steep faces, the rocky coast band, the seabed below cliffs
				// near the rocky shore even moderately steep ground is bare (sea cliffs, spray)
				const seaCliff = d < 0 ? r0 * ( 1 - smoothstep( 6, 38, - d ) ) : 0;
				const s0 = 1.45 - 0.75 * seaCliff + nz * 0.35;
				let steep = smoothstep( s0, s0 + 0.35, slope );
				// gully floors keep their soil and plants; spurs and faces between them go bare
				if ( steep > 0 && j > c5 && i > c5 && j < res - c5 - 1 && i < res - c5 - 1 ) {

					const cav = ( H[ k + c5 ] + H[ k - c5 ] + H[ k + c5 * res ] + H[ k - c5 * res ] - 4 * h ) / c5d;
					steep *= 1 - 0.85 * smoothstep( 0.01, 0.08, cav );

				}

				const coast = d < 0 ? r0 * ( 1 - smoothstep( 2, 16 + nz * 12, - d ) ) : r0 * ( 1 - smoothstep( 80, 260, d ) );
				let rk = Math.max( steep, coast * ( 0.75 + nz * 0.5 ) );
				// rounded outcrops (detail pass bumps): convex and steep-ish
				if ( j > c3 && i > c3 && j < res - c3 - 1 && i < res - c3 - 1 ) {

					const lap = ( H[ k + c3 ] + H[ k - c3 ] + H[ k + c3 * res ] + H[ k - c3 * res ] - 4 * h ) / c3d;
					rk = Math.max( rk, smoothstep( 0.55, 0.9, slope ) * smoothstep( - 0.12, - 0.3, lap ) * ( 1 - bz ) * 0.8 );

				}

				rock[ k ] = clamp( rk * ( 1 - this.scarp[ k ] / 255 ), 0, 1 );

				// loose sand: the bay beach and dunes, small coves, the seabed
				let sd;
				if ( d >= 0 ) sd = 1 - smoothstep( 0.4, 0.8, rk );
				else {

					const e = - d;
					// the beach proper runs just past the berm crest; behind it sandy soil grades
					// into the village lawn, while the dunes away from the village stay sandy
					const beach = bz * ( 1 - smoothstep( 36 + nz * 10, 50 + nz * 14, e ) );
					const backBeach = bz * 0.45 * ( 1 - smoothstep( 60 + nz * 20, 100 + nz * 20, e ) );
					const vd = Math.hypot( ( x - VILLAGE.x ) * 0.8, z - VILLAGE.z );
					const away = smoothstep( 80, 120, vd ) * smoothstep( 14, 30, Math.abs( x - WORLD.pier.x ) );
					const dune = bz * away * ( 1 - smoothstep( 4.5 + nz * 2, 7 + nz * 2, h ) ) * ( 1 - smoothstep( 110, 140, e ) );
					const cove = ( 1 - smoothstep( 6, 16, e ) ) * ( 1 - smoothstep( 0.25, 0.5, rk ) ) * ( 1 - smoothstep( 1.8, 3.2, h ) ) * ( 1 - smoothstep( 0.12, 0.3, slope ) );
					// MOANARA: the beaches of the low shores (everywhere the shore's cliff weight is low):
					// sand to the berm line, thinning into the back-beach over the next ~40 m
					const sf = SOFT[ k ] / 255;
					const strand = sf * Math.max( 1 - smoothstep( 30 + nz * 10, 46 + nz * 14, e ), 0.4 * ( 1 - smoothstep( 50 + nz * 20, 90 + nz * 20, e ) ) ) * ( 1 - smoothstep( 3.2, 5.5, h ) );
					sd = Math.max( beach, backBeach, dune, cove, strand ) * ( 1 - smoothstep( 0.3, 0.6, slope ) );

				}

				sand[ k ] = Math.round( clamp( sd, 0, 1 ) * 255 );

			}

		}

	}

	// ------------------------------------------------------------------ edits / queries

	// flatten a circular pad (for building foundations)
	flatten( x, z, radius, height, falloff = 4 ) {

		const { res, texel, origin } = this;
		const r = radius + falloff;
		this.pads.push( { x, z, radius, height } );
		const i0 = Math.max( 0, Math.floor( ( x - r - origin ) / texel ) ), i1 = Math.min( res - 1, Math.ceil( ( x + r - origin ) / texel ) );
		const j0 = Math.max( 0, Math.floor( ( z - r - origin ) / texel ) ), j1 = Math.min( res - 1, Math.ceil( ( z + r - origin ) / texel ) );
		for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

			const px = origin + ( i + 0.5 ) * texel, pz = origin + ( j + 0.5 ) * texel;
			const d = Math.hypot( px - x, pz - z );
			const t = 1 - smoothstep( radius, r, d );
			const k = j * res + i;
			this.heights[ k ] = lerp( this.heights[ k ], height, t );
			this.rock[ k ] *= 1 - t;

		}

	}

	heightAt( x, z ) {

		const { res, texel, origin, heights } = this;
		const fx = ( x - origin ) / texel - 0.5, fz = ( z - origin ) / texel - 0.5;
		if ( fx < 0 || fz < 0 || fx >= res - 1 || fz >= res - 1 ) return - 90;
		const i = Math.floor( fx ), j = Math.floor( fz );
		const tx = fx - i, tz = fz - j;
		const k = j * res + i;
		const a = heights[ k ], b = heights[ k + 1 ], c = heights[ k + res ], d = heights[ k + res + 1 ];
		return ( a * ( 1 - tx ) + b * tx ) * ( 1 - tz ) + ( c * ( 1 - tx ) + d * tx ) * tz;

	}

	normalAt( x, z, out ) {

		const e = this.texel;
		const hx = this.heightAt( x + e, z ) - this.heightAt( x - e, z );
		const hz = this.heightAt( x, z + e ) - this.heightAt( x, z - e );
		out.set( - hx, 2 * e, - hz ).normalize();
		return out;

	}

	// distance (m) from (x, z) to the nearest footpath edge (negative inside a path)
	pathDistance( x, z ) {

		let best = Infinity;
		for ( const p of PATHS ) best = Math.min( best, polylineDistance( p.pts, x, z )[ 0 ] - p.w );
		return best;

	}

	// min/max pyramid for CDLOD culling bounds
	buildMinMax() {

		const tile = 8; // texels per tile at the finest level
		const n = this.res / tile;
		this.mmTile = tile;
		this.mmN = n;
		const mn0 = new Float32Array( n * n ), mx0 = new Float32Array( n * n );
		const H = this.heights, res = this.res;
		for ( let tj = 0; tj < n; tj ++ ) for ( let ti = 0; ti < n; ti ++ ) {

			let mn = Infinity, mx = - Infinity;
			const jEnd = Math.min( res - 1, ( tj + 1 ) * tile ), iEnd = Math.min( res - 1, ( ti + 1 ) * tile );
			for ( let j = tj * tile; j <= jEnd; j ++ ) {

				const row = j * res;
				for ( let i = ti * tile; i <= iEnd; i ++ ) {

					const h = H[ row + i ];
					if ( h < mn ) mn = h;
					if ( h > mx ) mx = h;

				}

			}

			mn0[ tj * n + ti ] = mn;
			mx0[ tj * n + ti ] = mx;

		}

		this.mmMin = mn0;
		this.mmMax = mx0;
		// coarser levels: level l has n >> l tiles per side
		this.mmLevels = [ { n, min: mn0, max: mx0 } ];
		let cur = this.mmLevels[ 0 ];
		while ( cur.n > 1 ) {

			const m = cur.n >> 1;
			const mn = new Float32Array( m * m ), mx = new Float32Array( m * m );
			for ( let j = 0; j < m; j ++ ) for ( let i = 0; i < m; i ++ ) {

				const a = ( 2 * j ) * cur.n + 2 * i, b = a + cur.n;
				mn[ j * m + i ] = Math.min( cur.min[ a ], cur.min[ a + 1 ], cur.min[ b ], cur.min[ b + 1 ] );
				mx[ j * m + i ] = Math.max( cur.max[ a ], cur.max[ a + 1 ], cur.max[ b ], cur.max[ b + 1 ] );

			}

			cur = { n: m, min: mn, max: mx };
			this.mmLevels.push( cur );

		}

	}

	boundsFor( x0, z0, x1, z1 ) {

		const { origin, texel, mmTile } = this;
		// pick the pyramid level where the box spans only a few tiles per side
		const span = Math.max( x1 - x0, z1 - z0 ) / ( texel * mmTile );
		const l = Math.max( 0, Math.min( this.mmLevels.length - 1, Math.ceil( Math.log2( Math.max( 1, span / 2 ) ) ) ) );
		const L = this.mmLevels[ l ];
		const ts = texel * mmTile * ( 1 << l );
		const i0 = Math.floor( ( x0 - origin ) / ts ), i1 = Math.floor( ( x1 - origin ) / ts );
		const j0 = Math.floor( ( z0 - origin ) / ts ), j1 = Math.floor( ( z1 - origin ) / ts );
		let mn = Infinity, mx = - Infinity;
		let outside = false;
		for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

			if ( i < 0 || j < 0 || i >= L.n || j >= L.n ) {

				outside = true;
				continue;

			}

			const k = j * L.n + i;
			if ( L.min[ k ] < mn ) mn = L.min[ k ];
			if ( L.max[ k ] > mx ) mx = L.max[ k ];

		}

		if ( outside ) {

			mn = Math.min( mn, - 90 );
			mx = Math.max( mx, - 90 );

		}

		return [ mn - 1, mx + 2 ];

	}

	// ------------------------------------------------------------------ MOANARA: measurements

	// dry land (texels whose height is above the sea), in m2, total and per island footprint
	measureLand() {

		const cell = this.texel * this.texel;
		const out = { total: 0, byIsland: { 1: 0, 2: 0 }, outsideFootprints: 0, maxHeight: - Infinity, maxAt: null, byIslandMax: { 1: - Infinity, 2: - Infinity } };
		const H = this.heights, ID = this.island, res = this.res;
		for ( let k = 0; k < H.length; k ++ ) {

			const h = H[ k ];
			if ( h <= 0 ) continue;
			out.total += cell;
			const id = ID[ k ];
			if ( id ) {

				out.byIsland[ id ] += cell;
				if ( h > out.byIslandMax[ id ] ) out.byIslandMax[ id ] = h;

			} else out.outsideFootprints += cell;
			if ( h > out.maxHeight ) {

				out.maxHeight = h;
				out.maxAt = [ this.origin + ( k % res + 0.5 ) * this.texel, this.origin + ( Math.floor( k / res ) + 0.5 ) * this.texel ];

			}

		}

		return out;

	}

}
