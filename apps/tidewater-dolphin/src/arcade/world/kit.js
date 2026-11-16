// Arcade world kit — small helpers for building things that belong in Tidewater.
//
// New objects are made with Tidewater's own parts wherever it has them: the village's geometry
// builder (world/village/GeoBuilder.js), its prop functions (world/Props.js: rowboat, oar, cleat,
// buoy, …) and its wood / hard materials (the instances the village already uses, so no new
// pipelines are compiled and the weathering, wetness and underwater lighting are identical).
// Nothing in vendor/ is edited.

import { Group, Mesh, Vector3, Quaternion, Matrix4 } from '../../../vendor/tidewater/src/engine/index.js';
import { Builder } from '../../../vendor/tidewater/src/world/village/GeoBuilder.js';
import { WOOD, HARD, C, lin, Rand } from '../../../vendor/tidewater/src/world/Props.js';
import { mulberry32 } from '../../../vendor/tidewater/src/util/Noise.js';

export { Builder, WOOD, HARD, C, lin, Group, Mesh, Vector3, Quaternion, Matrix4 };

export const rand = ( seed ) => new Rand( mulberry32( seed ) );

// A Builder's wood / hard batches as meshes in a Group, drawn with the village's materials.
// (rope is folded into hard exactly as Village._assemble does)
export function meshesFrom( B, mats, { name = 'arcade', castShadow = true } = {} ) {

	const group = new Group();
	group.name = name;
	const rope = B.batches.rope;
	if ( rope && rope.vcount > 0 ) {

		B.batch( 'hard' ).append( rope, ( d ) => [ d[ 0 ], 0, 0, 2 + d[ 1 ] ] );
		delete B.batches.rope;

	}

	for ( const key of [ 'wood', 'hard' ] ) {

		const b = B.batches[ key ];
		if ( ! b || b.vcount === 0 ) continue;
		const mesh = new Mesh( b.build(), mats[ key ] );
		mesh.name = name + '_' + key;
		mesh.castShadow = castShadow;
		mesh.receiveShadow = true;
		group.add( mesh );

	}

	return group;

}

const _q = new Quaternion();
const _e = { x: 0, y: 0, z: 0 };

// position + heading (ψ: forward = (sin ψ, cos ψ)) + pitch (nose up +) + roll (right side down +)
export function setPose( obj, x, y, z, psi, pitch = 0, roll = 0 ) {

	obj.position.set( x, y, z );
	obj.rotation.order = 'YXZ';
	obj.rotation.set( - pitch, psi, - roll );

}

// ---- limbs: one unit rod (y from 0 to 1, radius 0.5) reused for every bone of a figure
let _unitRod = null;
function unitRodGeometry() {

	if ( _unitRod ) return _unitRod;
	const B = new Builder();
	B.rod( 'wood', [ 0, 0, 0 ], [ 0, 1, 0 ], 0.5, 0.42, { segs: 7, capTop: true, capBot: true, tint: lin( 0xd9b98a ), data: WOOD( 0.31, 0.25, 0, 0 ) } );
	_unitRod = B.batches.wood.build();
	return _unitRod;

}

const _a = new Vector3(), _b = new Vector3(), _d = new Vector3(), _Y = new Vector3( 0, 1, 0 );

// A jointed wooden figure (an artist's lay figure): bones are unit rods stretched between joints
// given in the parent's frame. It shows what the body is doing in a craft without pretending to be
// a person.
export class LayFigure {

	constructor( mats, bones ) {

		this.group = new Group();
		this.group.name = 'arcade_figure';
		this.bones = {};
		for ( const [ name, thick ] of Object.entries( bones ) ) {

			const m = new Mesh( unitRodGeometry(), mats.wood );
			m.name = 'figure_' + name;
			m.castShadow = true;
			m.receiveShadow = true;
			m.userData = { thick };
			this.group.add( m );
			this.bones[ name ] = m;

		}

	}

	// stretch a bone from a to b ([x, y, z] in the group's frame)
	bone( name, a, b ) {

		const m = this.bones[ name ];
		if ( ! m ) return;
		_a.set( a[ 0 ], a[ 1 ], a[ 2 ] );
		_b.set( b[ 0 ], b[ 1 ], b[ 2 ] );
		_d.subVectors( _b, _a );
		const L = Math.max( _d.length(), 1e-4 );
		_d.divideScalar( L );
		m.position.copy( _a );
		m.quaternion.setFromUnitVectors( _Y, _d );
		const t = m.userData.thick;
		m.scale.set( t, L, t );

	}

}

// two-bone reach: the elbow / knee position for a limb from `root` to `tip` with segment lengths
// l1, l2, bending toward `pole` (all [x, y, z])
export function bend( root, tip, l1, l2, pole ) {

	_a.set( tip[ 0 ] - root[ 0 ], tip[ 1 ] - root[ 1 ], tip[ 2 ] - root[ 2 ] );
	let d = _a.length();
	const max = ( l1 + l2 ) * 0.999;
	if ( d > max ) d = max;
	if ( d < 1e-4 ) return [ root[ 0 ], root[ 1 ] - l1, root[ 2 ] ];
	_a.normalize();
	const along = ( l1 * l1 - l2 * l2 + d * d ) / ( 2 * d );
	const off = Math.sqrt( Math.max( l1 * l1 - along * along, 0 ) );
	// pole direction made perpendicular to the limb axis
	_b.set( pole[ 0 ], pole[ 1 ], pole[ 2 ] );
	_b.addScaledVector( _a, - _b.dot( _a ) );
	if ( _b.lengthSq() < 1e-6 ) _b.set( 0, - 1, 0 ).addScaledVector( _a, _a.y );
	_b.normalize();
	return [ root[ 0 ] + _a.x * along + _b.x * off, root[ 1 ] + _a.y * along + _b.y * off, root[ 2 ] + _a.z * along + _b.z * off ];

}

export { _q as scratchQuat, _e as scratchEuler };
