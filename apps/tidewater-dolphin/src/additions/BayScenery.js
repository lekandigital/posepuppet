// BayScenery — the places prompt 08 The Bay adds to the scenery additions (2026-12-21).
//
// The eight categories of SceneryAdditions.js are the Checkpoint 10 layer and stay exactly as they
// were (same seeds, same records, same counts: test/unit.ts pins them). What is here is a second
// list, placed only when the arcade layer is in the page (never with ?noArcade, which must give the
// Checkpoint 10 app exactly), and obeying the same switches: ?noAdditions loads none of it,
// ?additions=id,id only the named ones, ?original starts it switched off, the Play tab's
// Original / Enhanced switch turns it off and on with the rest.
//
//   seaStack       a stack of bedded rock at the east head of the bay's mouth, the one thing in the
//                  bay that stands out of the water in the dolphin's own depth: the landmark to steer
//                  by from anywhere in the bay
//   drownedBridge  one stone bridge of three arches on the bed east of the deep channel, its deck
//                  three metres under: the middle arch is a swim-through eleven metres wide (the two
//                  side arches are full of fallen rock); a screen of kelp on the shoreward side with a
//                  break where the arch is
//   fallenRoof     between the colonnade and the temple: the one roof stone still up on four columns,
//                  pieces of the rest in the sand under it. The way down the colonnade goes under it
//   wreckGarden    beside the sunken skiff in the east meadow: the statue and the column drums she
//                  was carrying when she went down
//   shoal          a ball of silversides to seaward of the stack (Tidewater's own fish)
//   headlandFlowers  flowers by the lighthouse and at the hill's stand, for 05's butterfly: not imported
//                  models but more of Tidewater's own plants (BayFlowers.js)
//
// Solids. Every solid instance here is real geometry and nothing else is promised of it on this
// branch: it is rasterised into its category's max-height field like every other addition (so the
// contact surface the Checkpoint 10 dolphin, the walker and the fish meet is a block under each
// span, exactly as the temple's has always been), and prompt 19's layer (game/19-underwater) reads
// the same instances' triangles for its signed-distance volumes, which is what opens an arch and
// makes a pillar a pillar. Two rules keep the rest of the game as it was:
//   - a field never rises above TOP_LIMIT (−2.5 m). A category whose rock does (the sea stack)
//     says `capField`, and its field is cut off there: the dolphin's swimmable mask, which is built
//     once from the composite ground, is the same with the category on or off, so switching it off
//     leaves nothing invisible behind. What stands above the water is kept from boats by collider
//     cylinders that are added and taken away with the category (SceneryAdditions.setCategory).
//   - every submerged solid tops out at or below DECK_TOP (−3.0 m), so prompt 02's director, which
//     asks for 2.6 m of water along each straight line between its anchors, loses none of them.
//
// Placement is deterministic and adapts to the bed it finds (the original island and the Moanara
// Isles have the same home cove with different depths): each site is the first of a short list of
// candidates that has the water it needs; a site that finds none is simply not there, and the
// place that goes with it is not registered (play/Places.ts).

import { FLOWERS_CATEGORY, placeHeadlandFlowers } from './BayFlowers.js';

const TAU = Math.PI * 2;
export const TOP_LIMIT = - 2.5;
/** the highest a submerged solid of this file may reach, m */
export const DECK_TOP = - 3.0;

// mulberry32 (as SceneryAdditions.js)
function rng( seed ) {

	let s = seed >>> 0;
	return () => {

		s = ( s + 0x6d2b79f5 ) | 0;
		let t = Math.imul( s ^ ( s >>> 15 ), 1 | s );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

// The two models this file brings in (public/models/additions/, CREDITS.md). Both CC0.
export const BAY_MODELS = {
	// "Canal bridge" by ninelionar: three arches, 13.7 m long at scale 1; the middle arch is 5.1 m
	// wide at its foot and 2.55 m high, the side arches 3.2 by 1.3 m (measured on the triangles)
	canal_bridge: { kind: 'textured', solid: true, castShadow: true, lodDist: [ 45, 120, 520 ], algae: 0.6, size: [ 5.69, 4.24, 13.73 ] },
	// "Medieval Statue" by Daniel Andersson: untextured marble, drawn with the stone surface the
	// statue head uses (same shared material: no new pipeline)
	marble_statue: { kind: 'stone', stonePal: 0.78, stoneTile: 0.65, solid: true, castShadow: false, lodDist: [ 14, 40, 150 ], algae: 0.6, size: [ 0.58, 1.64, 0.67 ] },
};

export const BAY_CATEGORIES = [
	{
		id: 'seaStack', label: 'The sea stack', seed: 0x57AC4, capField: true, colliders: true,
		// seen from across the bay and from the far buoy: the levels of detail reach further than a boulder's
		lodDist: { boulder_layered: [ 90, 260, 1500 ], rock_tall: [ 90, 260, 1500 ], rock_cluster: [ 70, 200, 1200 ], rock_slab: [ 40, 120, 500 ], rock_lump: [ 30, 90, 400 ] },
		tooltip: 'A stack of bedded rock at the east head of the bay\'s mouth, eighteen metres out of the water, with a lower shoulder beside it and rocks awash at its foot (photogrammetric rocks already in the game, CC0).',
		rationale: 'The bay had nothing standing in the dolphin\'s own water to steer by: every landmark was on the shore. One silhouette that reads from the float, from the temple\'s roof and from the far buoy.',
	},
	{
		id: 'drownedBridge', label: 'The drowned bridge', seed: 0xB41D6,
		tooltip: 'A stone bridge of three arches on the bed east of the deep channel, its deck three metres under the surface; the middle arch is a swim-through. A screen of kelp stands on its shoreward side with a break where the arch is (imported: Canal bridge by ninelionar, CC0; kelp and rocks already in the game).',
		rationale: 'A swim-through in bright water: an opening to steer for and thread, on the way from the mouth of the bay to the colonnade, in the same stone as the temple.',
	},
	{
		id: 'fallenRoof', label: 'The fallen roof', seed: 0xFA11E,
		tooltip: 'Between the colonnade and the temple: the one roof stone still carried on four columns, pieces of the rest in the sand under it (the Broken Stone Slab and Ancient Column already in the game).',
		rationale: 'The colonnade led to the temple across twelve metres of empty sand. A roof to pass under on the way down makes the approach a passage.',
	},
	{
		id: 'wreckGarden', label: 'The wreck garden', seed: 0x6A4DE,
		tooltip: 'Beside the sunken skiff in the east meadow: a marble statue on its back in the seagrass and two column drums, what she was carrying when she went down (imported: Medieval Statue by Daniel Andersson, CC0; column already in the game).',
		rationale: 'The skiff was one object in a meadow. Three things that belong together make it a place and suggest what happened.',
	},
];

// ---------------------------------------------------------------- helpers

/** the seabed at x, z, or null where one of Tidewater's own reef structures stands */
function sand( L, x, z ) {

	return L._sandAt( x, z );

}

/** lowest, highest and mean seabed over a turned rectangle (half extents hx along the model's x, hz along its z) */
function bedUnder( L, x, z, yaw, hx, hz, nx = 5, nz = 9 ) {

	const T = L.app.terrainData;
	const c = Math.cos( yaw ), s = Math.sin( yaw );
	let lo = Infinity, hi = - Infinity, sum = 0, n = 0, reef = false;
	for ( let j = 0; j < nz; j ++ ) for ( let i = 0; i < nx; i ++ ) {

		const lx = ( i / ( nx - 1 ) * 2 - 1 ) * hx, lz = ( j / ( nz - 1 ) * 2 - 1 ) * hz;
		// a model's (x, z) turned about +y by yaw: (x cos + z sin, −x sin + z cos)
		const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
		const g = T.heightAt( px, pz );
		if ( sand( L, px, pz ) === null ) reef = true;
		lo = Math.min( lo, g ); hi = Math.max( hi, g ); sum += g; n ++;

	}

	return { lo, hi, mean: sum / n, reef };

}

function rec( models, id, r ) {

	( models[ id ] || ( models[ id ] = [] ) ).push( r );
	return r;

}

// ---------------------------------------------------------------- the sea stack

// The stack's rocks, about its centre (metres; yaw in radians; `rise`: how far the rock's own
// height reaches above its base at the scale given, for the record). Composed from silhouettes of
// the scans (docs/arcade/08-bay.md has the sheet): the bedded boulder drawn up tall is the stack,
// the tall rock is its shoulder, the cluster and the slab are the rocks awash and the ledge.
const STACK_PARTS = [
	{ id: 'boulder_layered', dx: 0, dz: 0, s: [ 2.3, 4.5, 2.5 ], yaw: 0.6, roll: 0.03, sink: 1.5 },
	// (the shoulder stands landward, on the shallower side; the rocks awash are to seaward)
	{ id: 'rock_tall', dx: 6.4, dz: 3.4, s: [ 1.7, 3.1, 1.8 ], yaw: 2.1, roll: - 0.08, sink: 1.0 },
	{ id: 'rock_cluster', dx: - 6.2, dz: - 4.8, s: 1.35, yaw: 1.2, sink: 0.9 },
	{ id: 'rock_slab', dx: 3.6, dz: - 7.4, s: 1.7, yaw: 0.4, sink: 0.5 },
	{ id: 'rock_lump', dx: - 2.5, dz: 8.2, s: 2.3, yaw: 2.9, sink: 0.4 },
	{ id: 'rock_lump', dx: 10.5, dz: - 1.8, s: 1.8, yaw: 4.4, sink: 0.4 },
	{ id: 'rock_lump', dx: - 9.8, dz: 3.6, s: 1.6, yaw: 0.9, sink: 0.4 },
];
/** candidates (x, z), the first with 7.5 to 15 m of water at its middle on bare sand: the east head in both worlds */
// (the first five are the original island's east head; the next the Moanara cove's, where that water is 19 m deep
// and the shelf under the eastern shore is the place; the last two are off the original island's mouth)
const STACK_SITES = [ [ 122, 214 ], [ 120, 212 ], [ 124, 218 ], [ 118, 222 ], [ 126, 226 ], [ 176, 178 ], [ 186, 184 ], [ 172, 172 ], [ 130, 316 ], [ 134, 324 ] ];

export function placeSeaStack( L, def, sizes ) {

	const rand = rng( def.seed );
	const models = {};
	let site = null;
	for ( const [ x, z ] of STACK_SITES ) {

		// (a stack stands on the edge of its headland's shelf: the bed may fall away across it, but
		// its middle is in swimmable depth and nothing under it dries)
		const b = bedUnder( L, x, z, 0, 9, 9, 5, 5 );
		const mid = - L.app.terrainData.heightAt( x, z );
		if ( b.reef || mid < 7.5 || mid > 15 || - b.hi < 3.5 || b.hi - b.lo > 6.5 ) continue;
		site = { x, z, bed: - mid };
		break;

	}

	if ( ! site ) return { models, stack: null };
	let top = - Infinity;
	const colliders = [];
	for ( const p of STACK_PARTS ) {

		const x = site.x + p.dx, z = site.z + p.dz;
		const g = L.app.terrainData.heightAt( x, z );
		const s = Array.isArray( p.s ) ? p.s : [ p.s, p.s, p.s ];
		const size = sizes[ p.id ].size;
		const y = g - p.sink;
		const t = y + size[ 1 ] * s[ 1 ];
		if ( t > top ) top = t;
		rec( models, p.id, { x, y, z, yaw: p.yaw, pitch: 0, roll: p.roll || 0, s: p.s, rnd: rand() } );
		// what stands out of the water keeps boats off: a cylinder about each such rock (its waist, not its foot)
		if ( t > 0.5 ) colliders.push( { x, z, radius: Math.max( size[ 0 ] * s[ 0 ], size[ 2 ] * s[ 2 ] ) * 0.36, yMin: - 3, yMax: t } );

	}

	return { models, stack: { x: site.x, z: site.z, bed: site.bed, top }, colliders };

}

// ---------------------------------------------------------------- the drowned bridge

// The bridge at scale S: 12.5 m across the way under it, 30 m long, 9.3 m high; the middle arch
// 11.2 m wide at its foot and 5.6 m high, the side arches 7 m by 2.9 m. Its piers stand on the
// lowest bed under any of them (nothing of it hangs over the sand), so the bed is higher under some
// of the middle arch: a site is taken only if the arch keeps MIN_CLEAR of water under its crown all
// the way through. The two side arches are too low for a body to pass and wide enough to try: they
// are filled with fallen rock, so that the one way through is the one that is wide enough.
// Where no bed takes it at that size (the Moanara cove's floor is rougher), it is tried a size smaller with a
// little more give: 27 m long, the middle arch 10.2 m by 5.1 m, never less than 3.2 m under the crown.
const BRIDGE_SIZES = [ { s: 2.2, clear: 3.4, bury: 2.4, slack: 1.2 }, { s: 2.0, clear: 3.2, bury: 2.6, slack: 1.4 } ];
/** the model's own measures at scale 1 (m): half the middle arch, the pier beyond it, the side arch, the abutment; the crowns */
const ARCH = { mid: 2.55, pier: 3.4, side: 6.6, end: 6.86, crown: 2.55, sideCrown: 1.3 };
/** candidates (x, z, yaw): the bridge lies along its own z, the way under it is along its x */
// (the first eight are beds of the original island's bay; the rest the Moanara cove's, which is 18 m deep at those
// and has its eleven to thirteen metres nearer the shore)
const BRIDGE_SITES = [ [ 88, 170, 0.26 ], [ 88, 172, 0.4 ], [ 91, 170, 0 ], [ 88, 176, 0.52 ], [ 85, 179, 1.57 ], [ 90, 168, 0.26 ], [ 94, 173, 0 ], [ 70, 179, 1.57 ],
	[ 106, 142, 1.57 ], [ 102, 146, 1.31 ], [ 106, 138, 1.31 ], [ 102, 142, 1.57 ], [ 110, 150, 0.79 ], [ 106, 146, 1.31 ], [ 138, 190, 0.26 ], [ 146, 198, 2.62 ] ];
/** a sunlit arch: the deck no deeper than this, m */
const BRIDGE_DEEPEST_DECK = - 5.6;

export function placeDrownedBridge( L, def, sizes ) {

	const rand = rng( def.seed );
	const models = {};
	const T = L.app.terrainData;
	const size = sizes.canal_bridge.size;
	let S = BRIDGE_SIZES[ 0 ].s, hx = 0, hz = 0, h = 0;
	// the bed under a band of the bridge's length (from z0 to z1 of the model, both ways from the middle), across its whole width
	const band = ( x, z, yaw, z0, z1 ) => {

		const c = Math.cos( yaw ), s = Math.sin( yaw );
		let lo = Infinity, hi = - Infinity, reef = false;
		for ( const sgn of ( z0 < 0 ? [ 1 ] : [ - 1, 1 ] ) ) for ( let i = 0; i < 5; i ++ ) for ( let j = 0; j < 3; j ++ ) {

			const lx = ( i / 4 * 2 - 1 ) * hx, lz = sgn * ( z0 + ( z1 - z0 ) * j / 2 ) * S;
			const px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
			const g = T.heightAt( px, pz );
			if ( sand( L, px, pz ) === null ) reef = true;
			if ( g < lo ) lo = g;
			if ( g > hi ) hi = g;

		}

		return { lo, hi, reef };

	};

	let site = null;
	sizes: for ( const B of BRIDGE_SIZES ) {

		S = B.s; hx = size[ 0 ] * S / 2; hz = size[ 2 ] * S / 2; h = size[ 1 ] * S;
		for ( const [ x, z, yaw ] of BRIDGE_SITES ) {

			const piers = band( x, z, yaw, ARCH.mid, ARCH.pier ), ends = band( x, z, yaw, ARCH.side, ARCH.end ), mid = band( x, z, yaw, - ARCH.mid * 0.94, ARCH.mid * 0.94 );
			if ( piers.reef || ends.reef || mid.reef ) continue;
			// on the lowest bed under a pier or an abutment, and its deck under DECK_TOP (and not so deep that the arch is out of the light)
			const y = Math.min( Math.min( piers.lo, ends.lo ) - 0.1, DECK_TOP - h );
			const crown = y + ARCH.crown * S;
			if ( crown - mid.hi < B.clear || mid.hi - y > B.bury || Math.min( piers.lo, ends.lo ) - y > B.slack || y + h < BRIDGE_DEEPEST_DECK ) continue;
			site = { x, z, yaw, y, floorHi: mid.hi, floorLo: mid.lo };
			break sizes;

		}

	}

	if ( ! site ) return { models, bridge: null };
	const { x, z, yaw, y } = site;
	rec( models, 'canal_bridge', { x, y, z, yaw, pitch: 0, roll: 0, s: S, rnd: rand() } );
	const c = Math.cos( yaw ), s = Math.sin( yaw );
	const at = ( lx, lz ) => [ x + lx * c + lz * s, z - lx * s + lz * c ];
	// the way through: along the model's x, under the middle arch. `floor` is the bed at its middle
	// (the highest bed anywhere under the arch is `floorHi`: the least water under the crown is crown − floorHi)
	const through = { x, z, psi: Math.atan2( c, - s ), floor: T.heightAt( x, z ), floorHi: site.floorHi, crown: y + ARCH.crown * S, width: ARCH.mid * 2 * S, length: hx * 2 };
	// fallen rock in the two side arches: two slabs in each, each on its own bed, turned with the bridge
	const slab = sizes.rock_slab.size;
	for ( const sgn of [ - 1, 1 ] ) for ( const lx of [ - hx * 0.46, hx * 0.46 ] ) {

		const [ px, pz ] = at( lx + ( rand() - 0.5 ) * 0.8, sgn * ( ARCH.pier + ARCH.side ) / 2 * S );
		const g = T.heightAt( px, pz );
		// (as wide as the arch, and as high as its crown where the bed is lowest)
		const k = Math.max( 1.0, Math.min( 1.25, ( y + ARCH.sideCrown * S - g + 0.5 ) / slab[ 1 ] ) );
		rec( models, 'rock_slab', { x: px, y: g - 0.45, z: pz, yaw: yaw + Math.PI / 2 + ( rand() - 0.5 ) * 0.5, pitch: 0, roll: ( rand() - 0.5 ) * 0.12, s: [ 1.05, k, 1.02 ], rnd: rand() } );

	}

	// smaller rock bedded against the feet of the middle piers and the ends
	for ( const [ lx, lz ] of [ [ - hx * 1.12, - ARCH.pier * S ], [ hx * 1.12, - ARCH.pier * S ], [ - hx * 1.12, ARCH.pier * S ], [ hx * 1.12, ARCH.pier * S ], [ 0, - hz * 1.06 ], [ 0, hz * 1.06 ] ] ) {

		const [ px, pz ] = at( lx, lz * 1.04 );
		const g = sand( L, px, pz );
		if ( g === null ) { rand(); rand(); rand(); continue; }
		const id = rand() < 0.5 ? 'rock_lump' : 'rock_mossy';
		rec( models, id, { x: px, y: g - 0.35, z: pz, yaw: rand() * TAU, pitch: 0, roll: 0, s: 1.1 + rand() * 0.7, rnd: rand() } );

	}

	// the kelp screen on the shoreward (shallower) side, 9 to 15 m off the bridge and as long as it
	// is, with a break as wide as the arch in line with it; a few stalks on the far side as well
	const shore = T.heightAt( ...at( 16, 0 ) ) > T.heightAt( ...at( - 16, 0 ) ) ? 1 : - 1;
	const kelp = [];
	let tries = 0;
	while ( kelp.length < 30 && tries ++ < 500 ) {

		const far = kelp.length >= 24;
		const lx = ( far ? - shore : shore ) * ( hx + 4 + rand() * ( far ? 4 : 7 ) );
		const lz = ( rand() * 2 - 1 ) * ( hz + 2 );
		if ( Math.abs( lz ) < ( far ? 8.2 : 6.8 ) ) continue; // the break
		const [ px, pz ] = at( lx, lz );
		if ( kelp.some( ( o ) => Math.hypot( o[ 0 ] - px, o[ 1 ] - pz ) < 1.7 ) ) continue;
		const g = sand( L, px, pz );
		if ( g === null || - g < 6.5 || ! L._clear( px, pz, 1 ) ) continue;
		if ( L._stand( models, rand, 'kelp_tall', px, pz, 0.62 + rand() * 0.3 ) ) kelp.push( [ px, pz ] );

	}

	for ( let i = 0, t = 0; i < 9 && t < 120; t ++ ) {

		const o = kelp[ Math.floor( rand() * kelp.length ) ];
		if ( ! o ) break;
		const px = o[ 0 ] + ( rand() - 0.5 ) * 5, pz = o[ 1 ] + ( rand() - 0.5 ) * 5;
		if ( L._stand( models, rand, [ 'kelp_bush', 'seaweed_b', 'seaweed_c' ][ Math.floor( rand() * 3 ) ], px, pz, 0.5 + rand() * 0.4 ) ) i ++;

	}

	return { models, bridge: { x, y, z, yaw, s: S, top: y + h, shore }, through };

}

// ---------------------------------------------------------------- the fallen roof

// One bay of roof between the colonnade's last standing columns and the temple. Four columns of its
// own carry the one roof stone that is left (the broken slab laid flat: its thickness up, its length
// across the aisle, settled toward the east); pieces of the rest lie in the sand under it.
// The slab at scale [ t, w, l ]: `t` thick (the model's x, 0.9 m), `w` wide (its y, 2.14 m), `l` long (its z, 2.35 m).
const ROOF = { s: [ 1.4, 3.0, 4.5 ], aisle: 10, bay: 6.0, clear: 5.2 };

export function placeFallenRoof( L, def, sizes ) {

	const rand = rng( def.seed );
	const models = {};
	const T = L.app.terrainData;
	const P = L.placed.drownedTemple;
	if ( ! P || ! P.temple || ! P.columns || ! P.columns.length ) return { models, roof: null };
	// the aisle's own line: midway between the two rows of the colonnade, south of its last standing column
	const xs = P.columns.map( ( c ) => c[ 0 ] );
	const ax = ( Math.min( ...xs ) + Math.max( ...xs ) ) / 2;
	const zLast = Math.max( ...P.columns.map( ( c ) => c[ 1 ] ) );
	const zTemple = P.temple.z - sizes.temple.size[ 2 ] / 2;
	// the bay stands midway between the last column and the temple's edge, if there is room for it
	const zc = ( zLast + zTemple ) / 2 + 0.6;
	if ( zTemple - zLast < ROOF.bay + 3.5 ) return { models, roof: null };
	const slab = sizes.slab.size, col = sizes.column.size;
	const thick = slab[ 0 ] * ROOF.s[ 0 ], wide = slab[ 1 ] * ROOF.s[ 1 ], long = slab[ 2 ] * ROOF.s[ 2 ];
	const half = ROOF.aisle / 2;
	// the roof stone's underside: ROOF.clear over the aisle's bed at its middle, a little lower to the east (it has settled)
	const bed = T.heightAt( ax, zc );
	const under = bed + ROOF.clear;
	const tilt = 0.09; // rad, down to the east
	const posts = [];
	for ( const sx of [ - 1, 1 ] ) for ( const sz of [ - 1, 1 ] ) {

		const x = ax + sx * half, z = zc + sz * ROOF.bay / 2;
		const g = sand( L, x, z );
		if ( g === null ) return { models: {}, roof: null };
		const topAt = under - Math.tan( tilt ) * sx * half;
		const hgt = topAt - ( g - 0.25 );
		if ( hgt < 2 || hgt > col[ 1 ] * 1.25 ) return { models: {}, roof: null };
		posts.push( { x, z, top: topAt } );
		rec( models, 'column', { x, y: g - 0.25, z, yaw: rand() * TAU, pitch: 0, roll: 0, s: [ 1, hgt / col[ 1 ], 1 ], rnd: rand() } );

	}

	// the stone that is still up. Laid flat: roll a quarter turn puts the slab's thickness (its x) up
	// and its width (its y) along −x; a quarter turn of yaw then lays its length (its z) across the
	// aisle. The record's origin is the slab's base (y = 0): after the roll that is its east or west face.
	// (Euler order YXZ: yaw, then pitch, then roll.)
	const up = { x: ax, y: under + thick / 2 + 0.02, z: zc - wide / 2, yaw: Math.PI / 2, pitch: tilt, roll: Math.PI / 2, s: ROOF.s, rnd: rand() };
	rec( models, 'slab', up );
	// what came down with the rest of the roof: two pieces lying flat in the sand under the west side
	for ( const [ dx, dz ] of [ [ - 2.8, - 4.6 ], [ - 3.4, 1.4 ] ] ) {

		const x = ax + dx + ( rand() - 0.5 ), z = zc + dz + ( rand() - 0.5 );
		const g = sand( L, x, z );
		if ( g === null ) { rand(); rand(); continue; }
		rec( models, 'slab', { x, y: g - 0.25, z, yaw: rand() * TAU, pitch: Math.PI / 2 - 0.1, roll: 0, s: 0.9 + rand() * 0.4, rnd: rand() } );

	}

	return {
		models,
		roof: { x: ax, z: zc, bed, under, top: under + thick, wide, long, clear: ROOF.clear, psi: 0, posts },
	};

}

// ---------------------------------------------------------------- the wreck garden

export function placeWreckGarden( L, def, sizes ) {

	const rand = rng( def.seed );
	const models = {};
	const M = L.placed.seagrassMeadows && L.placed.seagrassMeadows.models;
	const skiff = M && M.skiff && M.skiff[ 0 ];
	if ( ! skiff ) return { models, garden: null };
	const T = L.app.terrainData;
	const st = sizes.marble_statue.size, col = sizes.column.size;
	// the statue: three times life, on its back beside the skiff's quarter, head up the slope, a third sunk in the sand
	const S = 3.0;
	let statue = null;
	for ( const [ dx, dz, yaw ] of [ [ 4.6, - 2.6, 0.5 ], [ - 4.4, 2.8, 3.6 ], [ 3.2, 4.4, 1.9 ], [ - 3.4, - 4.6, 5.1 ] ] ) {

		const x = skiff.x + dx, z = skiff.z + dz;
		const g = sand( L, x, z );
		if ( g === null || ! L._clear( x, z, 3 ) ) continue;
		// lying back: pitch −80° about its own x puts its height along the ground behind it
		statue = rec( models, 'marble_statue', { x, y: g + st[ 2 ] * S * 0.18, z, yaw, pitch: - 1.38, roll: 0.1, s: S, rnd: rand() } );
		break;

	}

	// two drums of a column, one lying, one on end and leaning
	const drums = [];
	for ( const [ dx, dz, lying ] of [ [ - 3.6, - 3.0, true ], [ 1.4, 5.2, false ], [ 6.4, 2.6, true ] ] ) {

		if ( drums.length >= 2 ) break;
		const x = skiff.x + dx, z = skiff.z + dz;
		const g = sand( L, x, z );
		if ( g === null || ( statue && Math.hypot( x - statue.x, z - statue.z ) < 2.6 ) ) continue;
		const k = 0.28 + rand() * 0.1; // a drum is about a third of a column
		const r = lying
			? { x, y: g + col[ 0 ] * 0.5 - 0.18, z, yaw: rand() * TAU, pitch: Math.PI / 2 - 0.05, roll: 0, s: [ 1, k, 1 ], rnd: rand() }
			: { x, y: g - 0.3, z, yaw: rand() * TAU, pitch: 0.16, roll: - 0.1, s: [ 1, k, 1 ], rnd: rand() };
		drums.push( rec( models, 'column', r ) );

	}

	// weed between them (the meadow's own clumps, a little taller)
	for ( let i = 0, t = 0; i < 10 && t < 80; t ++ ) {

		const a = rand() * TAU, d = 2 + rand() * 6;
		const x = skiff.x + Math.cos( a ) * d, z = skiff.z + Math.sin( a ) * d;
		if ( L._stand( models, rand, [ 'seaweed_a', 'seaweed_b', 'seaweed_c' ][ Math.floor( rand() * 3 ) ], x, z, 0.5 + rand() * 0.35 ) ) i ++;

	}

	return { models, garden: statue ? { x: skiff.x, y: skiff.y, z: skiff.z, bed: T.heightAt( skiff.x, skiff.z ), statue: { x: statue.x, z: statue.z } } : null };

}

// ---------------------------------------------------------------- the shoal

// A ball of silversides with jacks working it, in open water to seaward of the stack: Tidewater's
// own fish (SiteFish), nothing imported. The birds that dive on it are the bay layer's
// (src/arcade/world/bay/BayLife.js): more of Tidewater's own terns, given a lane over it.
export const SHOAL_CATEGORY = {
	id: 'shoal', label: 'The shoal', seed: 0x5A0A1,
	tooltip: 'A ball of silversides with jacks working it, in open water to seaward of the sea stack (Tidewater\'s own fish).',
	rationale: 'Something half-seen offshore: terns diving where the fish are is how a swimmer, or a bird, finds them.',
};

export function placeShoal( L, def ) {

	const T = L.app.terrainData;
	const S = L.placed.seaStack && L.placed.seaStack.stack;
	const from = S || { x: 122, z: 214 };
	// 70 to 110 m off the stack, to seaward and away from the bay's axis: the first bearing with 7 to 14 m over bare sand all round
	for ( const d of [ 84, 96, 72, 108 ] ) for ( const deg of [ 20, 35, 5, 50, - 10, 65 ] ) {

		const a = deg * Math.PI / 180;
		const x = from.x + Math.sin( a ) * d, z = from.z + Math.cos( a ) * d;
		let ok = true;
		for ( const [ ox, oz ] of [ [ 0, 0 ], [ 14, 0 ], [ - 14, 0 ], [ 0, 14 ], [ 0, - 14 ] ] ) { const g = sand( L, x + ox, z + oz ); if ( g === null || - g < 7 || - g > 14 ) ok = false; }
		if ( ! ok ) continue;
		const fish = [ { id: 'shoalFish', seed: def.seed, center: [ x, z ], radius: 26, anchors: [ [ x, z ], [ x + 6, z - 4 ], [ x - 5, z + 5 ] ], groups: [
			[ 'silverside', 170, { x, z, r: 14, band: [ 6, 15 ] } ],
			[ 'silverside', 90, { x: x + 7, z: z - 5, r: 12, band: [ 6, 15 ] } ],
			[ 'jack', 7, { x, z, r: 20, band: [ 6, 15 ] } ],
			[ 'barracuda', 1, { x: x - 6, z: z + 6, r: 18, band: [ 6, 15 ] } ],
		] } ];
		return { models: {}, fish, shoal: { x, z, depth: - T.heightAt( x, z ) } };

	}

	return { models: {}, shoal: null };

}

// (two that are not made of imported models: Tidewater's own fish, and more of its own flowering plants, BayFlowers.js)
BAY_CATEGORIES.push( SHOAL_CATEGORY );
BAY_CATEGORIES.push( FLOWERS_CATEGORY );

export const BAY_PLACERS = {
	seaStack: placeSeaStack,
	drownedBridge: placeDrownedBridge,
	fallenRoof: placeFallenRoof,
	wreckGarden: placeWreckGarden,
	shoal: placeShoal,
	headlandFlowers: placeHeadlandFlowers,
};
