// AnimalModel — a rigged animal drawn by Tidewater's own skinning (vendor engine/render/Skinning.js,
// unmodified), with what a body the player flies needs on top of it:
//
//   - clips mixed by weights the craft sets every frame (flap against glide, launch into flight),
//     each with its own clock, which the craft may also set outright (a wing driven by the flight
//     core's own beat phase, so the wing in the picture is the wing doing the work);
//   - a hook between the blended pose and the skeleton's world matrices, for the few bones the
//     flight itself should move (a head held level in a bank);
//   - placing by heading, attitude and bank;
//   - measuring: the skinned extent of the whole mesh, and where a named joint is in the world.
//
// The files are the lab's packages made game-sized by tools/assets/bird/pack-animal.mjs: one mesh
// on the first skin, so the vendored loader and SkinnedModel take them as they are.
// Model frame (the lab's): +Y up, +Z forward, +X left, metres.

import { loadGLB } from '../../../../../vendor/tidewater/src/engine/loaders/GLTF.js';
import { SkinnedModel } from '../../../../../vendor/tidewater/src/engine/render/Skinning.js';
import { Group, Quaternion, Vector3 } from '../../../../../vendor/tidewater/src/engine/index.js';

// ---- flat-array helpers (copies of the module-private ones in Skinning.js; column-major 4x4)

function composeTRS( out, o, t, r, s ) {

	const x = r[ 0 ], y = r[ 1 ], z = r[ 2 ], w = r[ 3 ];
	const x2 = x + x, y2 = y + y, z2 = z + z;
	const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
	const sx = s[ 0 ], sy = s[ 1 ], sz = s[ 2 ];
	out[ o ] = ( 1 - ( yy + zz ) ) * sx; out[ o + 1 ] = ( xy + wz ) * sx; out[ o + 2 ] = ( xz - wy ) * sx; out[ o + 3 ] = 0;
	out[ o + 4 ] = ( xy - wz ) * sy; out[ o + 5 ] = ( 1 - ( xx + zz ) ) * sy; out[ o + 6 ] = ( yz + wx ) * sy; out[ o + 7 ] = 0;
	out[ o + 8 ] = ( xz + wy ) * sz; out[ o + 9 ] = ( yz - wx ) * sz; out[ o + 10 ] = ( 1 - ( xx + yy ) ) * sz; out[ o + 11 ] = 0;
	out[ o + 12 ] = t[ 0 ]; out[ o + 13 ] = t[ 1 ]; out[ o + 14 ] = t[ 2 ]; out[ o + 15 ] = 1;

}

function mul4( out, o, a, ao, b, bo ) {

	for ( let c = 0; c < 4; c ++ ) {

		const b0 = b[ bo + c * 4 ], b1 = b[ bo + c * 4 + 1 ], b2 = b[ bo + c * 4 + 2 ], b3 = b[ bo + c * 4 + 3 ];
		for ( let r = 0; r < 4; r ++ ) out[ o + c * 4 + r ] = a[ ao + r ] * b0 + a[ ao + 4 + r ] * b1 + a[ ao + 8 + r ] * b2 + a[ ao + 12 + r ] * b3;

	}

}

const _qy = new Quaternion(), _qx = new Quaternion(), _qz = new Quaternion();
const _X = new Vector3( 1, 0, 0 ), _Y = new Vector3( 0, 1, 0 ), _Z = new Vector3( 0, 0, 1 );

// a glTF material's own colour, where it has no texture to give one (the monarch's joints)
const ownColour = ( info ) => {

	const f = info.gltfMaterial && info.gltfMaterial.pbrMetallicRoughness && info.gltfMaterial.pbrMetallicRoughness.baseColorFactor;
	return f && ! info.textures.albedo ? { color: [ f[ 0 ], f[ 1 ], f[ 2 ] ] } : {};

};

export class AnimalModel extends SkinnedModel {

	// url: a packed .glb. scale: metres of world for a metre of file. materials: as SkinnedModel's
	static async load( url, { scale = 1, materials = null } = {} ) {

		const gltf = await loadGLB( url );
		const m = new AnimalModel( gltf );
		await m._buildMeshes( materials || ownColour );
		m.scale = scale;
		m.group.scale.setScalar( scale );
		m.root.add( m.group );
		m.tick( 0 );
		return m;

	}

	constructor( gltf ) {

		super( gltf );
		// what the scene holds: `root` is placed in the world; the skinned meshes hang under it, scaled
		this.root = new Group();
		this.root.name = 'animal';
		this.scale = 1;
		// the mix: clip name -> { clip, time, weight, speed, loop, auto }
		this.mix = new Map();
		// ( local, model ) => void: move bones after the clips are blended (local[ node ] = { t, r, s })
		this.hook = null;
		// The joint the model is HELD BY (node index; - 1: the file's origin). The lab's clips each carry the
		// body at a height of their own (the flying clips a metre and a half above the standing ones), so
		// the craft says which joint is "where the animal is" and place() puts that joint at the place given,
		// whatever the clips are doing. It also means a bank or a pitch turns the animal about its body.
		this.anchor = - 1;
		this._names = new Map( gltf.nodes.map( ( n, i ) => [ n.name, i ] ) );

	}

	has( name ) { return this.clips.has( name ); }

	// a clip's layer in the mix (made at weight 0 the first time it is asked for)
	layer( name ) {

		let l = this.mix.get( name );
		if ( ! l ) {

			const clip = this.clips.get( name );
			if ( ! clip ) throw new Error( 'AnimalModel: no clip ' + name );
			l = { clip, name, time: 0, weight: 0, speed: 1, loop: true, auto: true, target: 1, fade: 1, ended: false };
			this.mix.set( name, l );

		}

		return l;

	}

	// ease every layer's weight toward `want` ({ clip: weight }; a clip not named goes to 0) over about `tau` seconds
	blend( want, dt, tau = 0.25 ) {

		const k = tau > 0 ? 1 - Math.exp( - dt / tau ) : 1;
		for ( const name in want ) this.layer( name );
		for ( const [ name, l ] of this.mix ) l.weight += ( ( want[ name ] || 0 ) - l.weight ) * k;

	}

	// start a clip from its beginning (a one-shot: launch, landing)
	restart( name, { loop = false, speed = 1 } = {} ) {

		const l = this.layer( name );
		l.time = 0; l.loop = loop; l.speed = speed; l.ended = false;
		return l;

	}

	// once a frame, before rendering: advance the clocks, pose, upload. dt = 0 poses without motion (a teleport)
	tick( dt ) {

		if ( dt === 0 ) this._first = true;
		this._held = false;
		const act = [];
		let W = 0;
		for ( const l of this.mix.values() ) {

			if ( l.auto ) l.time += dt * l.speed;
			const d = l.clip.duration;
			if ( d > 0 ) {

				if ( l.loop ) l.time = ( ( l.time % d ) + d ) % d;
				else if ( l.time >= d ) { l.time = d; l.ended = true; } else if ( l.time < 0 ) l.time = 0;

			} else l.time = 0;
			if ( l.weight > 1e-4 ) { act.push( l ); W += l.weight; }

		}

		// (the base class blends this.layers by weight; under a total of 1 the rest pose makes up the difference)
		this.layers = act;
		const saved = act.map( ( l ) => l.weight );
		if ( W > 1 ) for ( const l of act ) l.weight /= W;
		this._pose();
		act.forEach( ( l, i ) => { l.weight = saved[ i ]; } );

	}

	// the base pose, then the hook, then the skeleton again if the hook moved anything
	_pose() {

		super._pose();
		if ( ! this.hook || this.hook( this.local, this ) === false ) return;
		const Wm = this.world, M = this._hookM || ( this._hookM = new Float32Array( 16 ) );
		for ( const i of this.order ) {

			const L = this.local[ i ];
			composeTRS( M, 0, L.t, L.r, L.s );
			const p = this.parent[ i ];
			if ( p < 0 ) Wm.set( M, i * 16 );
			else mul4( Wm, i * 16, Wm, p * 16, M, 0 );

		}

		// this frame's joints only: last frame's half was already moved along by the base pose
		const J = this.joints, D = this.jointData, ibm = this.skin.inverseBindMatrices;
		for ( let j = 0; j < J; j ++ ) mul4( D, j * 16, Wm, this.skin.joints[ j ] * 16, ibm, j * 16 );
		this.jointBuffer.write( D );

	}

	// where it is and how it sits in the air: heading ψ (forward = sin ψ, cos ψ), attitude θ (nose up), bank φ (right wing down)
	place( x, y, z, psi, theta = 0, bank = 0 ) {

		if ( this.anchor >= 0 ) {

			const W = this.world, i = this.anchor * 16, s = this.scale;
			this.group.position.set( - W[ i + 12 ] * s, - W[ i + 13 ] * s, - W[ i + 14 ] * s );

		}

		this.root.position.set( x, y, z );
		_qy.setFromAxisAngle( _Y, psi );
		_qx.setFromAxisAngle( _X, - theta );
		_qz.setFromAxisAngle( _Z, bank );
		this.root.quaternion.copy( _qy ).multiply( _qx ).multiply( _qz );
		this.root.updateMatrixWorld( true );

	}

	node( name ) { return this._names.has( name ) ? this._names.get( name ) : - 1; }

	// a joint's place in the model's own frame this pose (file units), as [ x, y, z ]
	nodeLocal( index ) {

		const W = this.world;
		return index < 0 ? [ 0, 0, 0 ] : [ W[ index * 16 + 12 ], W[ index * 16 + 13 ], W[ index * 16 + 14 ] ];

	}

	// a joint's place in the world this frame (by node index), or null
	nodeWorld( index, out ) {

		if ( index < 0 ) return null;
		const W = this.world;
		return out.set( W[ index * 16 + 12 ], W[ index * 16 + 13 ], W[ index * 16 + 14 ] ).applyMatrix4( this.group.matrixWorld );

	}

	// the skinned extent of the whole mesh in the model's own frame (file units), from every `step`-th vertex
	bounds( step = 3 ) {

		const g = this.gltf, node = g.nodes.find( ( n ) => n.mesh !== undefined && n.skin !== undefined );
		const D = this.jointData, J = this.joints;
		const min = [ Infinity, Infinity, Infinity ], max = [ - Infinity, - Infinity, - Infinity ];
		const S = new Float32Array( 16 );
		for ( const prim of g.meshes[ node.mesh ] ) {

			const P = prim.attributes.POSITION.array, JI = prim.attributes.JOINTS_0.array, JW = prim.attributes.WEIGHTS_0.array;
			const norm = prim.attributes.WEIGHTS_0.normalized ? ( JW instanceof Uint8Array ? 1 / 255 : 1 / 65535 ) : 1;
			for ( let v = 0; v < P.length / 3; v += step ) {

				S.fill( 0 );
				let ws = 0;
				for ( let k = 0; k < 4; k ++ ) {

					const w = JW[ v * 4 + k ] * norm;
					if ( w === 0 ) continue;
					ws += w;
					const o = Math.min( JI[ v * 4 + k ], J - 1 ) * 16;
					for ( let e = 0; e < 16; e ++ ) S[ e ] += D[ o + e ] * w;

				}

				if ( ws <= 0 ) continue;
				const x = P[ v * 3 ], y = P[ v * 3 + 1 ], z = P[ v * 3 + 2 ];
				const px = ( S[ 0 ] * x + S[ 4 ] * y + S[ 8 ] * z + S[ 12 ] ) / ws;
				const py = ( S[ 1 ] * x + S[ 5 ] * y + S[ 9 ] * z + S[ 13 ] ) / ws;
				const pz = ( S[ 2 ] * x + S[ 6 ] * y + S[ 10 ] * z + S[ 14 ] ) / ws;
				if ( px < min[ 0 ] ) min[ 0 ] = px; if ( px > max[ 0 ] ) max[ 0 ] = px;
				if ( py < min[ 1 ] ) min[ 1 ] = py; if ( py > max[ 1 ] ) max[ 1 ] = py;
				if ( pz < min[ 2 ] ) min[ 2 ] = pz; if ( pz > max[ 2 ] ) max[ 2 ] = pz;

			}

		}

		return { min, max };

	}

}
