// ArchipelagoRocks — Tidewater's Rocks (vendored world/Rocks.js, pinned 4811ba4, never edited) with
// its placement pass re-derived for the Moanara Isles. Geometry, material, LOD, culling and colliders
// are the engine's own (inherited). `_place` below is a copy of Rocks._place with four changes, each
// marked `MOANARA:`: the grid scan and the seabed pass cover the land's bounding box instead of
// fixed windows round the original island, outcrops reach the higher summits, the boulder groups at
// the ends of the home beach sit at the cove's ends, and the seabed pass indexes the rubble mask by
// the terrain's texel size.
import * as THREE from '../../vendor/tidewater/src/engine/index.js';
import { Noise2D, smoothstep as sstep } from '../../vendor/tidewater/src/util/Noise.js';
import { WORLD } from '../../vendor/tidewater/src/world/WorldLayout.js';
import { Rocks } from '../../vendor/tidewater/src/world/Rocks.js';
import { ROCK_STYLES } from '../../vendor/tidewater/src/world/terrain/RockGeometry.js';

export class ArchipelagoRocks extends Rocks {

	_place( rand ) {

		const T = this.terrainData;
		const out = [];
		const clusterNoise = new Noise2D( 913 );
		const cell = 2.5;
		const grid = new Map();
		const key = ( i, j ) => i * 73856093 ^ j * 19349663;
		const free = ( x, z, r ) => {

			const i0 = Math.floor( ( x - r - 6 ) / cell ), i1 = Math.floor( ( x + r + 6 ) / cell );
			const j0 = Math.floor( ( z - r - 6 ) / cell ), j1 = Math.floor( ( z + r + 6 ) / cell );
			for ( let j = j0; j <= j1; j ++ ) for ( let i = i0; i <= i1; i ++ ) {

				const list = grid.get( key( i, j ) );
				if ( ! list ) continue;
				for ( const o of list ) if ( Math.hypot( o.x - x, o.z - z ) < ( o.r + r ) * 0.9 ) return false;

			}

			return true;

		};

		const occupy = ( x, z, r ) => {

			const k = key( Math.floor( x / cell ), Math.floor( z / cell ) );
			let list = grid.get( k );
			if ( ! list ) grid.set( k, list = [] );
			list.push( { x, z, r } );

		};

		const rockAt = ( x, z ) => {

			const fx = ( x - T.origin ) / T.texel - 0.5, fz = ( z - T.origin ) / T.texel - 0.5;
			const i = Math.max( 0, Math.min( T.res - 2, Math.floor( fx ) ) ), j = Math.max( 0, Math.min( T.res - 2, Math.floor( fz ) ) );
			return T.rock[ j * T.res + i ];

		};

		const n = new THREE.Vector3();
		const slopeAt = ( x, z ) => {

			const e = 1.5;
			const hx = T.heightAt( x + e, z ) - T.heightAt( x - e, z ), hz = T.heightAt( x, z + e ) - T.heightAt( x, z - e );
			return Math.hypot( hx, hz ) / ( 2 * e );

		};

		// keep-out zones
		const foot = this.village && this.village.getFootprints ? this.village.getFootprints() : [];
		const pier = WORLD.pier, spawn = WORLD.spawn.position, reef = WORLD.reef;
		const walk = [ [ 55, - 65 ], [ 54.6, - 72 ], [ 52.4, - 82 ], [ 48.4, - 92 ], [ 44.8, - 100.5 ], [ 42.6, - 107.2 ] ];
		const segDist = ( pts, x, z ) => {

			let best = Infinity;
			for ( let k = 0; k < pts.length - 1; k ++ ) {

				const a = pts[ k ], b = pts[ k + 1 ];
				const abx = b[ 0 ] - a[ 0 ], abz = b[ 1 ] - a[ 1 ];
				const t = Math.max( 0, Math.min( 1, ( ( x - a[ 0 ] ) * abx + ( z - a[ 1 ] ) * abz ) / ( abx * abx + abz * abz ) ) );
				best = Math.min( best, Math.hypot( x - a[ 0 ] - abx * t, z - a[ 1 ] - abz * t ) );

			}

			return best;

		};

		const blocked = ( x, z, r, h ) => {

			for ( const f of foot ) if ( Math.hypot( x - f.x, z - f.z ) < f.r + r + 2 ) return true;
			if ( segDist( walk, x, z ) < r + 4 ) return true;
			if ( Math.abs( x - pier.x ) < r + 9 && z > pier.zStart - 8 && z < pier.zEnd + 12 ) return true;
			if ( Math.hypot( x - spawn.x, z - spawn.z ) < r + 10 ) return true;
			if ( Math.hypot( x - reef.center.x, z - reef.center.z ) < reef.radius + r + 12 ) return true;
			if ( T.pathDistance && T.pathDistance( x, z ) < r + 1.5 ) return true;
			// the sandy beach of the bay stays clear above the waterline (a few rocks at its ends)
			if ( x > - 125 && x < 155 && z > - 125 && h > - 1.2 && z < 40 ) return true;
			return false;

		};

		const add = ( x, z, size, style, { sink = 0.3, tilt = 0.25, align = 0.5, tumble = 0 } = {} ) => {

			const h = T.heightAt( x, z );
			if ( blocked( x, z, size, h ) || ! free( x, z, size ) ) return false;
			T.normalAt( x, z, n );
			const st = ROCK_STYLES[ style ].scale;
			const sx = size * ( 0.8 + 0.4 * rand() ), sy = size * ( 0.75 + 0.5 * rand() ), sz = size * ( 0.8 + 0.4 * rand() );
			// sit on the lowest ground under the rock, sunk by a fraction of its height
			let g = h;
			for ( let a = 0; a < 6; a ++ ) g = Math.min( g, T.heightAt( x + Math.cos( a ) * size * 0.7, z + Math.sin( a ) * size * 0.7 ) );
			const y = g - sy * st[ 1 ] * sink;
			// orientation: random yaw, a random tilt, partly following the ground
			const q = new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 0, 1, 0 ), rand() * Math.PI * 2 );
			const tq = new THREE.Quaternion().setFromUnitVectors( new THREE.Vector3( 0, 1, 0 ), new THREE.Vector3( 0, 1, 0 ).lerp( n, align ).normalize() );
			const tt = rand() < tumble ? 2.2 : tilt; // some boulders rolled over: any face may be up
			const rq = new THREE.Quaternion().setFromEuler( new THREE.Euler( ( rand() - 0.5 ) * tt, 0, ( rand() - 0.5 ) * tt ) );
			q.premultiply( rq ).premultiply( tq );
			const m = new THREE.Matrix4().compose( new THREE.Vector3( x, y, z ), q, new THREE.Vector3( sx, sy, sz ) );
			out.push( { x, y, z, size, sy: sy / size, style, matrix: m, radius: Math.max( sx, sy, sz ) * 1.5 } );
			occupy( x, z, size );
			return true;

		};

		const pick = ( weights ) => {

			let s = 0;
			for ( const w of weights ) s += w;
			let r = rand() * s;
			for ( let i = 0; i < weights.length; i ++ ) {

				r -= weights[ i ];
				if ( r <= 0 ) return i;

			}

			return weights.length - 1;

		};

		// ---- rubble and boulders around the sea stacks
		for ( const s of T.rockSites || [] ) {

			if ( s.kind !== 'stack' ) continue;
			const count = Math.round( 6 + s.r * 1.2 );
			for ( let k = 0; k < count * 3 && k < 80; k ++ ) {

				const a = rand() * Math.PI * 2, d = s.r * ( 0.9 + rand() * 1.4 );
				add( s.x + Math.cos( a ) * d, s.z + Math.sin( a ) * d, 0.8 + rand() * rand() * 3.5, pick( [ 3, 3, 1, 1 ] ), { sink: 0.25, tilt: 0.6, tumble: 0.4 } );

			}

		}

		// ---- grid scan: shore boulders, talus, hillside outcrops, headland scatter
		// MOANARA: the land's bounding box (Tidewater: z -880 .. 330, x -640 .. 640)
		const lb = T.landBounds;
		const step = 2.2;
		for ( let z = lb.z0 - 40; z < lb.z1 + 40; z += step ) {

			for ( let x = lb.x0 - 40; x < lb.x1 + 40; x += step ) {

				const jx = x + ( rand() - 0.5 ) * step, jz = z + ( rand() - 0.5 ) * step;
				const h = T.heightAt( jx, jz );
				if ( h < - 7 || h > 600 ) continue; // (MOANARA: outcrops up to the summits; Tidewater: 250)
				const r = rockAt( jx, jz );
				const u = rand();

				if ( h < 3.5 ) {

					// rocky shore: boulder fields in the splash zone, partially submerged, in clusters
					// (sparser toward the bay so its ends stay readable)
					if ( r < 0.45 ) continue;
					const cl = sstep( - 0.05, 0.45, clusterNoise.noise( jx / 23, jz / 23 ) );
					const bay = Math.abs( jx - 10 ) < 210 && jz > - 130 && jz < 80 ? 0.35 : 1;
					const p = 0.09 * cl * bay * sstep( 0.45, 0.8, r ) * ( h > - 2.5 ? 1 : 0.35 );
					if ( u > p ) continue;
					const size = 0.6 + rand() * rand() * 3.4;
					add( jx, jz, size, pick( [ 4, 3, 2, 1 ] ), { sink: h < 0 ? 0.2 : 0.22, tilt: 0.7, align: 0.3, tumble: 0.45 } );
					continue;

				}

				const slope = slopeAt( jx, jz );
				if ( r > 0.35 && slope < 0.75 ) {

					// talus / outcrops where bare rock meets gentler ground
					const p = 0.03 * sstep( 0.35, 0.7, r ) * ( 1 - sstep( 0.5, 0.75, slope ) );
					if ( u > p ) continue;
					const big = rand() < 0.25;
					const size = big ? 1.6 + rand() * 3.2 : 0.4 + rand() * rand() * 1.6;
					add( jx, jz, size, pick( big ? [ 1, 3, 2, 1 ] : [ 4, 2, 1, 0.5 ] ), { sink: big ? 0.45 : 0.3, tilt: 0.5, align: big ? 0.8 : 0.4 } );

				} else if ( r < 0.35 && slope > 0.25 && slope < 0.9 && h > 6 ) {

					// occasional outcrops breaking through the vegetated slopes
					if ( u > 0.0016 ) continue;
					const size = 1.5 + rand() * 3.5;
					add( jx, jz, size, pick( [ 1, 2, 3, 0.5 ] ), { sink: 0.55, tilt: 0.3, align: 0.9 } );

				}

			}

		}

		// ---- where the beach meets the headlands: a few boulder groups against the rocky ends,
		// each a big anchor rock with smaller ones tumbled around it
		for ( const side of [ - 1, 1 ] ) {

			const seeds = [];
			for ( let k = 0; k < 400 && seeds.length < 3; k ++ ) {

				// MOANARA: the ends of the home cove's beach (Tidewater: x -195 .. -135 / 145 .. 205, z -70 .. 20)
				const x = side < 0 ? - 165 + rand() * 60 : 95 + rand() * 60;
				const z = - 60 + rand() * 100;
				const h = T.heightAt( x, z );
				if ( h < - 1.5 || h > 2.5 || rockAt( x, z ) < 0.25 ) continue;
				if ( seeds.some( ( q ) => Math.hypot( q[ 0 ] - x, q[ 1 ] - z ) < 14 ) ) continue;
				seeds.push( [ x, z ] );

			}

			for ( const [ cx, cz ] of seeds ) {

				add( cx, cz, 1.8 + rand() * 1.4, pick( [ 3, 2, 1, 0 ] ), { sink: 0.3, tilt: 0.4, align: 0.4, tumble: 0.3 } );
				const n = 3 + Math.floor( rand() * 5 );
				for ( let k = 0; k < n * 3; k ++ ) {

					const a = rand() * Math.PI * 2, d = 2.5 + rand() * 5;
					const x = cx + Math.cos( a ) * d, z = cz + Math.sin( a ) * d;
					const h = T.heightAt( x, z );
					if ( h < - 2 || h > 3 ) continue;
					add( x, z, 0.4 + rand() * rand() * 1.4, pick( [ 4, 2, 1, 0 ] ), { sink: 0.2, tilt: 0.6, align: 0.4, tumble: 0.5 } );

				}

			}

		}

		// ---- seabed: low algae-covered rocks in the rubble patches (2 - 10 m deep)
		if ( T.rubble ) {

			const res = T.res;
			// MOANARA: every shallow shelf round both islands (Tidewater: z -120 .. 360, x -420 .. 420), and
			// the rubble mask is indexed by the terrain's texel (the original assumes 1 m)
			for ( let z = lb.z0 - 260; z < lb.z1 + 260; z += 3 ) for ( let x = lb.x0 - 260; x < lb.x1 + 260; x += 3 ) {

				const jx = x + ( rand() - 0.5 ) * 3, jz = z + ( rand() - 0.5 ) * 3;
				const i = Math.floor( ( jx - T.origin ) / T.texel ), j = Math.floor( ( jz - T.origin ) / T.texel );
				if ( i < 0 || j < 0 || i >= res || j >= res ) continue;
				if ( T.rubble[ j * res + i ] < 170 || rand() > 0.12 ) continue;
				const h = T.heightAt( jx, jz );
				if ( h > - 2 || h < - 10 ) continue;
				add( jx, jz, 0.45 + rand() * rand() * 1.1, pick( [ 3, 3, 1, 0 ] ), { sink: 0.4, tilt: 0.5, align: 0.6, tumble: 0.5 } );

			}

		}

		return out;

	}

}
