// BayFlowers — flowers by the lighthouse and more of them at the hill's stand (08 The Bay, for 05's butterfly).
//
// 05's monarch lives on the lighthouse's rail and flies to flowers. The nearest flowers were 165 m
// away, up the wind and across a wood (a minute's crossing), and the stand it reached had one plant
// in reach (05's record, "Remaining visible faults" 8 and 11; its request of 2026-12-20). Here:
//
//   the keeper's flowers   a bed of heliconias and birds of paradise on the headland beside the
//                          lighthouse, the nearest of them 14 to 22 m from the tower: an easy first
//                          flight down from the rail
//   the lee bed            five more where a monarch that leaves the rail in the default breeze comes down:
//                          about forty metres downwind, ten metres below the rail
//   the stand              five more plants within seven metres of the plant that was the nearest
//                          flower to the lighthouse: several distinct plants within reach of one another
//
// Why two beds by the lighthouse (found by flying it, 2026-12-21: tools/playtest/policies/bay-firstflight.mjs,
// docs/arcade/08-bay.md "Flowers"). In the game's default breeze (7 m/s at ten metres, off the land) a monarch
// cruises at 4.5 m/s: it cannot fly up the wind over open ground. One beat off the rail and it is carried twenty
// metres downwind in three seconds, six metres ABOVE the rail (the air rises over the headland), and nothing
// upwind of where it then is can be reached: not the keeper's flowers eleven metres from its perch, and not the
// rail again. On a calm day (half that wind) the keeper's flowers are three seconds away. So: the keeper's
// flowers stay where the rail looks (they are what keeps 05's choice of side, and they are the calm day's
// flowers), and the lee bed is put where the breeze takes it, further from the tower than the keeper's nearest
// plant so that the side of the rail is still chosen by that one.
//
// They are Tidewater's own plants: the vendored broadleaf mesh (its heliconia and bird of paradise),
// the vendored leaf material and the vendored instance / level-of-detail type, drawn as one more
// instanced mesh. Nothing in vendor/ is changed, no new material is made and no pipeline compiled.
//
// So that 05 can land on them with no change of its own: its perches are computed from
// `app.vegetation.records.heliconias` / `.strelitzias` (each { x, y, z, s, yaw }) by replaying the
// vendored builders' flowers, and the plants here are drawn by the same mesh under the same
// transform. Their records are therefore APPENDED to those two lists (marked `bay: true`) when the
// scenery is built, which is before the arcade layer makes its craft. What is appended is exactly
// what is drawn.
//
// The rail. 05 seats the monarch on the side of the gallery's rail that looks most nearly toward
// the nearest flower to the tower (never the side over the keeper's house). Lekan's brief of
// 2026-12-21 asks that its exact perch be preserved, so the nearest of the new flowers is put
// squarely off the side 05 chooses today: the choice is the same with the new flowers and without
// them, and it is no longer within a few degrees of flipping to the next side.
//
// Limits, said plainly: the records are appended only when the category starts switched on (with
// ?original, or a category list that leaves it out, there are no such flowers and no such perches);
// a player who switches the category off in the Play tab afterwards hides plants whose perches 05
// still holds until the page is loaded again. 05 is asked (COORDINATION/REQUESTS.md) to read
// `additions.flowers()` instead, which says what is on at the moment.

import { BufferGeometry } from '../../vendor/tidewater/src/engine/index.js';
import { VegType } from '../../vendor/tidewater/src/world/vegetation/InstanceLOD.js';

const TAU = Math.PI * 2;
/** the kind of plant rides on the whole part of an instance's seed (vendored PlantGeometry.js: BROADLEAF) */
const KIND = { heliconia: 13, strelitzia: 14 };
/** the vendored broadleaf type's own fade (Vegetation.js: BROAD_FADE) */
const FADE = [ 85, 105 ];
/** the gallery rail of the lighthouse model, in its own frame (read off lighthouse.glb; 05's lighthouse.ts holds the same) */
const RAIL = { axisX: - 3.812, axisZ: - 0.008, r: 2.855, sides: 8, houseSide: 2, y: 14.15 };
/** How a monarch leaves the rail in a breeze it cannot fly against (05's flight as measured in the page on 2026-12-21,
 *  tools/playtest/policies/bay-firstflight.mjs; the figures are its, rounded):
 *    - one beat and nothing asked: it glides on its own heading at about 2.7 m/s while the breeze carries it, and the
 *      air rising over the headland lifts it: 3.2 s on it is 20 m away and 6 m ABOVE the rail;
 *    - turned back into the breeze with its wings working and its nose down it flies at its cruise (4.5 m/s), so it
 *      still goes backwards over the ground at the breeze's speed less that, coming down about 1.6 m/s;
 *    - it holds where that descent has brought it to a few metres over the ground (seen at 3 to 8 m, 40 m downwind of
 *      the tower, for as long as it was watched). That is where the lee bed is put. */
const DRIFT = { seconds: 3.2, glide: 2.7, lift: 6, cruise: 4.5, sink: 1.6, over: 4 };
/** The game's breeze where the scenery is placed: the ocean's local wave system's own wind (vendored OceanFFT.js: 7 m/s
 *  from 25 degrees by default; the sea presets change its speed, never its direction). The scenery is placed BEFORE the
 *  ocean is made and before the UI writes G.windDir, so the uniform cannot be read here: the ocean's own figures are
 *  used where it exists and its shipped defaults where it does not yet. (x, z): the way it blows, as the fleet reads it. */
function seaWind( app ) {

	const L = app && app.fft && app.fft.local;
	const deg = L && Number.isFinite( L.windDirection ) ? L.windDirection : 25, speed = L && Number.isFinite( L.windSpeed ) ? L.windSpeed : 7;
	const a = deg * Math.PI / 180;
	return { x: Math.cos( a ), z: Math.sin( a ), speed };

}
/** the model's plan, in its own frame, with a margin: nothing is planted inside it */
const HOUSE = { x0: - 8.6, x1: 8.6, z0: - 4.8, z1: 4.8 };

export const FLOWERS_CATEGORY = {
	id: 'headlandFlowers', label: 'Headland flowers', seed: 0xF10E5, flowers: true,
	tooltip: 'A bed of heliconias and birds of paradise beside the lighthouse, and five more plants at the nearest stand on the hill (Tidewater\'s own plants, mesh and material: more instances of them).',
	rationale: 'The butterfly that lives on the lighthouse\'s rail had a minute\'s crossing to the nearest flower and one plant to visit when it got there.',
};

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

/** the side of the rail 05 seats the monarch on for a flower at (fx, fz): the one whose outward bearing looks most nearly at it, never the house's */
export function railSide( tower, yaw, fx, fz ) {

	let best = ( RAIL.houseSide + RAIL.sides / 2 ) % RAIL.sides, bestScore = - Infinity;
	for ( let k = 0; k < RAIL.sides; k ++ ) {

		if ( k === RAIL.houseSide ) continue;
		const b = k / RAIL.sides * TAU + yaw; // a bearing of the model becomes that bearing plus the yaw in the world
		const qx = tower.x + Math.sin( b ) * RAIL.r, qz = tower.z + Math.cos( b ) * RAIL.r;
		const d = Math.hypot( fx - qx, fz - qz ) || 1;
		const score = ( Math.sin( b ) * ( fx - qx ) + Math.cos( b ) * ( fz - qz ) ) / d;
		if ( score > bestScore ) { bestScore = score; best = k; }

	}

	return best;

}

/**
 * Where the flowers go. `L`: the scenery layer (its app has the vegetation and the terrain; its
 * `placed.headland` has the lighthouse). Returns { models: {}, flowers: { heliconias, strelitzias }, … }
 * with empty lists where there is no lighthouse, no vegetation (a test without a page) or no ground for them.
 */
export function placeHeadlandFlowers( L, def ) {

	const none = { models: {}, flowers: { heliconias: [], strelitzias: [] }, beds: null };
	const app = L.app, veg = app.vegetation, T = app.terrainData;
	const H = L.placed.headland;
	const lh = H && H.models && H.models.lighthouse && H.models.lighthouse[ 0 ];
	if ( ! veg || ! veg.records || ! lh ) return none;
	const rand = rng( def.seed );
	const yaw = lh.yaw || 0, s0 = Array.isArray( lh.s ) ? lh.s[ 0 ] : ( lh.s ?? 1 );
	const cy = Math.cos( yaw ), sy = Math.sin( yaw );
	// a point of the model in the world (turn about y by yaw, scale)
	const toWorld = ( lx, lz ) => ( { x: lh.x + ( lx * cy + lz * sy ) * s0, z: lh.z + ( - lx * sy + lz * cy ) * s0 } );
	const toModel = ( x, z ) => { const dx = ( x - lh.x ) / s0, dz = ( z - lh.z ) / s0; return { x: dx * cy - dz * sy, z: dx * sy + dz * cy }; };
	const tower = toWorld( RAIL.axisX, RAIL.axisZ );
	const R = veg.records;
	// every plant the vegetation already has, with the room it takes (m at scale 1): nothing is planted into another
	const taken = [];
	for ( const [ kind, r ] of [ [ 'palms', 1.3 ], [ 'trees', 2.4 ], [ 'bananas', 1.6 ], [ 'shrubs', 1.2 ], [ 'youngPalms', 1.2 ], [ 'ferns', 0.6 ], [ 'monsteras', 0.8 ], [ 'elephantEars', 0.9 ], [ 'heliconias', 0.9 ], [ 'strelitzias', 0.7 ] ] ) {

		for ( const p of R[ kind ] || [] ) if ( ! p.bay ) taken.push( { x: p.x, z: p.z, r: r * ( p.s || 1 ) } );

	}

	const mine = [];
	const free = ( x, z, r ) => taken.every( ( t ) => Math.hypot( t.x - x, t.z - z ) > t.r + r ) && mine.every( ( t ) => Math.hypot( t.x - x, t.z - z ) > t.r + r + 0.5 );
	// ground a plant can stand on: land well above the swash, not steep, and not in the lighthouse's own plan
	const ground = ( x, z ) => {

		const h = T.heightAt( x, z );
		if ( h < 2.2 ) return null;
		const e = 0.8;
		const gx = ( T.heightAt( x + e, z ) - T.heightAt( x - e, z ) ) / ( 2 * e ), gz = ( T.heightAt( x, z + e ) - T.heightAt( x, z - e ) ) / ( 2 * e );
		if ( Math.hypot( gx, gz ) > 0.75 ) return null; // steeper than the vegetation's own plants stand on (its rule: the ground's normal 0.8 up)
		const m = toModel( x, z );
		if ( m.x > HOUSE.x0 && m.x < HOUSE.x1 && m.z > HOUSE.z0 && m.z < HOUSE.z1 ) return null;
		return h;

	};
	const out = { heliconias: [], strelitzias: [] };
	const plant = ( kind, x, z, h, sc ) => {

		const strel = kind === 'strelitzia';
		// (the scatter's own record: Scatter.js, the heliconia and the bird of paradise)
		const r = { x, y: h - ( strel ? 0.03 : 0.04 ), z, s: sc, yaw: rand() * TAU, la: rand() * TAU, l: rand() * ( strel ? 0.03 : 0.04 ), H: 0.02, seed: rand(), bay: true };
		( strel ? out.strelitzias : out.heliconias ).push( r );
		mine.push( { x, z, r: ( strel ? 0.7 : 0.9 ) * sc } );
		return r;

	};

	// ---- which side of the rail 05 looks from today: toward the nearest flower the vegetation has
	const flowers = [ ...( R.heliconias || [] ), ...( R.strelitzias || [] ) ].filter( ( p ) => ! p.bay );
	let nearest = null;
	for ( const p of flowers ) { const d = Math.hypot( p.x - tower.x, p.z - tower.z ); if ( d <= 600 && ( ! nearest || d < nearest.d ) ) nearest = { x: p.x, z: p.z, d, s: p.s || 1 }; }
	const side = nearest ? railSide( tower, yaw, nearest.x, nearest.z ) : ( RAIL.houseSide + RAIL.sides / 2 ) % RAIL.sides;
	const bearing = side / RAIL.sides * TAU + yaw;

	// ---- the keeper's flowers: the first as squarely off that side of the rail as the ground allows (and never so far
	// round that 05 would look from another side), the rest in a bed about it, all of them further from the tower
	let first = null;
	search: for ( const off of [ 0, 0.06, - 0.06, 0.12, - 0.12, 0.2, - 0.2, 0.28, - 0.28 ] ) for ( let d = 14; d <= 26; d += 1 ) {

		const b = bearing + off;
		const x = tower.x + Math.sin( b ) * d, z = tower.z + Math.cos( b ) * d;
		const h = ground( x, z );
		if ( h === null || ! free( x, z, 0.9 ) || railSide( tower, yaw, x, z ) !== side ) continue;
		first = { r: plant( 'heliconia', x, z, h, 1.05 ), d };
		break search;

	}

	const bed = [];
	if ( first ) {

		bed.push( first.r );
		// a bed is a few plants near one another: within nine metres of the first (fourteen where the ground is poor)
		for ( const reach of [ 9, 14 ] ) {

			let tries = 0;
			while ( bed.length < 9 && tries ++ < 500 ) {

				const a = rand() * TAU, q = 1.8 + Math.sqrt( rand() ) * ( reach - 1.8 );
				const x = first.r.x + Math.cos( a ) * q, z = first.r.z + Math.sin( a ) * q;
				const kind = rand() < 0.68 ? 'heliconia' : 'strelitzia';
				const sc = 0.85 + rand() * 0.33;
				const dt = Math.hypot( x - tower.x, z - tower.z );
				if ( dt < first.d + 1.6 || dt > 36 ) continue;
				const h = ground( x, z );
				if ( h === null || ! free( x, z, ( kind === 'strelitzia' ? 0.7 : 0.9 ) * sc ) ) continue;
				bed.push( plant( kind, x, z, h, sc ) );

			}

			if ( bed.length >= 6 ) break;

		}

	}

	// ---- the lee bed: where the breeze carries a monarch off that side of the rail. Every plant of it is further
	// from the tower than the keeper's nearest, so 05's side of the rail is still chosen by that one.
	const lee = [];
	let leeAt = null;
	const wind = seaWind( app ), ws = wind.speed;
	if ( first && ws > 2 ) {

		const fx = Math.sin( bearing ), fz = Math.cos( bearing );
		const ux = wind.x, uz = wind.z; // downwind
		const perch = { x: tower.x + fx * RAIL.r * s0, z: tower.z + fz * RAIL.r * s0 };
		const railY = lh.y + RAIL.y * s0;
		// where it is when it first answers: carried by the breeze, gliding on its heading, lifted
		let px = perch.x + ( ux * ws + fx * DRIFT.glide ) * DRIFT.seconds, pz = perch.z + ( uz * ws + fz * DRIFT.glide ) * DRIFT.seconds, py = railY + DRIFT.lift;
		// then backwards over the ground and down, until it is a few metres over the ground (or over the sea: no bed)
		const back = Math.max( ws - DRIFT.cruise, 0.5 );
		let down = null;
		for ( let t = 0; t < 40; t += 0.25 ) {

			const x = px + ux * back * t, z = pz + uz * back * t, y = py - DRIFT.sink * t;
			const h = T.heightAt( x, z );
			if ( y <= Math.max( h, 0 ) + DRIFT.over ) { down = h > 2.2 ? { x, z } : null; break; }

		}

		const fits = ( x, z, r ) => {

			const h = ground( x, z );
			if ( h === null || ! free( x, z, r ) ) return null;
			return Math.hypot( x - tower.x, z - tower.z ) < first.d + 2.5 ? null : h;

		};
		if ( down ) search: for ( const along of [ 0, - 2.5, 2.5, - 5, 5, - 7.5 ] ) for ( const across of [ 0, 3, - 3, 6, - 6 ] ) {

			const x = down.x + ux * along - uz * across, z = down.z + uz * along + ux * across;
			const h = fits( x, z, 0.9 );
			if ( h === null ) continue;
			lee.push( plant( 'heliconia', x, z, h, 1.02 ) );
			leeAt = { x, z, fromTowerM: Math.hypot( x - tower.x, z - tower.z ), belowRailM: railY - h, comesDownAt: down };
			break search;

		}

		let tries = 0;
		while ( leeAt && lee.length < 5 && tries ++ < 300 ) {

			const a = rand() * TAU, q = 1.9 + Math.sqrt( rand() ) * 4.2;
			const x = leeAt.x + Math.cos( a ) * q, z = leeAt.z + Math.sin( a ) * q;
			const kind = lee.length % 2 ? 'strelitzia' : 'heliconia';
			const sc = 0.86 + rand() * 0.3;
			const h = fits( x, z, ( kind === 'strelitzia' ? 0.7 : 0.9 ) * sc );
			if ( h === null ) continue;
			lee.push( plant( kind, x, z, h, sc ) );

		}

	}

	// ---- the stand: five more plants round the plant that was the nearest flower
	const stand = [];
	if ( nearest ) {

		let tries = 0;
		while ( stand.length < 5 && tries ++ < 900 ) {

			const a = rand() * TAU, d = 2.0 + rand() * 4.8;
			const x = nearest.x + Math.cos( a ) * d, z = nearest.z + Math.sin( a ) * d;
			const h = ground( x, z );
			const kind = stand.length % 2 === 0 ? 'heliconia' : 'strelitzia';
			const sc = 0.88 + rand() * 0.3;
			if ( h === null || ! free( x, z, ( kind === 'strelitzia' ? 0.7 : 0.9 ) * sc ) ) continue;
			stand.push( plant( kind, x, z, h, sc ) );

		}

	}

	return {
		models: {}, flowers: out,
		beds: {
			tower, side, bearing,
			keeper: first ? { x: first.r.x, z: first.r.z, fromTowerM: first.d, plants: bed.length } : null,
			lee: leeAt ? { ...leeAt, plants: lee.length } : null,
			stand: nearest ? { x: nearest.x, z: nearest.z, fromTowerM: nearest.d, plants: stand.length } : null,
		},
	};

}

/** the plants, drawn: one instanced mesh of the vendored broadleaf geometry with the vendored leaf material */
export class FlowerBeds {

	constructor( vegetation, flowers, parent ) {

		this.parent = parent;
		this.type = null;
		this.count = 0;
		const src = vegetation && vegetation.broadleaf && vegetation.broadleaf.near && vegetation.broadleaf.near.meshes[ 0 ];
		const recs = [
			...flowers.heliconias.map( ( r ) => ( { ...r, seed: KIND.heliconia + r.seed * 0.999, qr: FADE[ 1 ] + 10 } ) ),
			...flowers.strelitzias.map( ( r ) => ( { ...r, seed: KIND.strelitzia + r.seed * 0.999, qr: FADE[ 1 ] + 10 } ) ),
		];
		if ( ! src || ! recs.length ) return;
		// the mesh's own vertex data, shared (the instance attributes are this type's own: a level sets them on the geometry it is given)
		const geo = new BufferGeometry();
		for ( const name in src.geometry.attributes ) if ( name !== 'iPos' && name !== 'iDat' ) geo.setAttribute( name, src.geometry.attributes[ name ] );
		geo.setIndex( src.geometry.index );
		geo.boundingSphere = src.geometry.boundingSphere;
		this.type = new VegType( 'bay-flowers', recs, {
			fade: FADE, margin: 10, sortNear: true,
			near: [ { geometry: geo, material: src.material, castShadow: true, name: 'additions-headlandFlowers' } ],
		} );
		for ( const m of this.type.meshes ) { m.renderOrder = 1; parent.add( m ); }
		this.count = recs.length;
		this.geometry = geo;

	}

	get ready() { return !! this.type; }

	update( camera ) {

		if ( ! this.type ) return;
		const p = camera.position;
		// (refilled when the camera has moved its refresh distance, as the vegetation's own types are)
		if ( this.type.overdue( p ) > 0 ) this.type.update( p, true );

	}

	get triangles() { return this.type && this.type.near ? this.type.near.triangles : 0; }

	get drawCalls() { return this.type && this.type.near && this.type.near.count > 0 ? this.type.near.meshes.length : 0; }

	dispose() {

		if ( ! this.type ) return;
		for ( const m of this.type.meshes ) this.parent.remove( m );
		this.type = null;

	}

}
