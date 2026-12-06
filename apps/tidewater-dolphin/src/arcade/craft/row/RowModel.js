// RowModel — a rowing boat's GLB (made by assets/convert-boats.mjs) drawn through Tidewater's engine:
// its glTF reader, its Textures and its scene Materials, so the boat is lit, shadowed, fogged, wetted
// at the waterline and motion-vectored like everything else in the bay.
//
// It is the seaplanes' loader (craft/seaplane/EngineModel.js, prompt 04's: read, not changed) with
// what a wooden boat needs and an aircraft does not:
//   - the model's NORMAL map and its occlusion / roughness / metal map, as well as its base colour
//     (planks, nail heads and worn paint are in those maps, not in the 8,560 triangles);
//   - the HULL VOLUME (the node `water_mask`): not drawn, handed to the renderer's hull mask so
//     that the sea is never drawn inside the boat (engine/render/SceneRenderer.js addHullMask: the
//     surface behind the nearest face of a registered closed volume is discarded, which is how
//     Tidewater's own lobster boat stays dry);
//   - no animation clips: the oars, the feather and the sliding seat are named nodes the craft
//     turns itself (sweep_<oar> → lift_<oar> → feather_<oar>, slide_seat).
//
// Supported: node TRS hierarchy, indexed triangles, POSITION / NORMAL / TEXCOORD_0, embedded JPEG
// or PNG images, base colour + normal + ORM textures and factors, opaque materials.

import { Group, Mesh, BufferGeometry, BufferAttribute, Color } from '../../../../vendor/tidewater/src/engine/index.js';
import { Texture } from '../../../../vendor/tidewater/src/engine/gpu/Texture.js';
import { generateMipmaps } from '../../../../vendor/tidewater/src/engine/gpu/Mipmaps.js';
import { loadGLB, decodeImage } from '../../../../vendor/tidewater/src/engine/loaders/GLTF.js';
import { commonModule } from '../../../../vendor/tidewater/src/engine/render/wgsl/common.js';
import { standard } from '../../../../vendor/tidewater/src/materials/Materials.js';

const SURFACE = /* wgsl */`
#if HAS_ALBEDO
	let ca = textureSample( texAlbedo, smpAnisoRepeat, in.uv );
	s.albedo *= ca.rgb;
#endif
#if HAS_ORM
	let orm = textureSample( texOrm, smpAnisoRepeat, in.uv );
	s.roughness *= orm.g;
	s.metalness *= orm.b;
#endif
#if HAS_NORMAL
	let nm = textureSample( texNormal, smpAnisoRepeat, in.uv ).xyz * 2.0 - 1.0;
	s.normal = perturbNormalByMap( in.P, in.N, in.uv, nm );
#endif
`;

export class RowModel {

	constructor( name ) {

		this.name = name;
		this.root = new Group();
		this.root.name = name;
		this.nodes = {};
		this.materials = [];
		this.textures = [];
		this.triangles = 0;
		this.maskGeometry = null; // the hull volume, in the model frame

	}

	// opts: { roughness, metalness, tint: [ r, g, b ] (linear, multiplies the base colour), byMaterial: { name: { roughness, metalness, tint } } }
	async load( url, opts = {} ) {

		const g = await loadGLB( url );
		const texCache = new Map();
		const tex = async ( info, srgb ) => {

			if ( ! info ) return null;
			const src = g.textures[ info.index ].source;
			if ( ! texCache.has( src ) ) {

				const im = g.images[ src ];
				const px = await decodeImage( im.bytes, im.mimeType );
				const t = new Texture( { label: this.name + '_tex' + src, width: px.width, height: px.height, format: srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', data: px.data, mips: true, usage: [ 'sample', 'copyDst' ], sampler: 'anisoRepeat' } );
				t.getGPU();
				generateMipmaps( t );
				texCache.set( src, t );
				this.textures.push( t );

			}

			return texCache.get( src );

		};

		const matCache = new Map();
		const material = async ( index ) => {

			if ( matCache.has( index ) ) return matCache.get( index );
			const gm = g.materials[ index ] || {};
			const pbr = gm.pbrMetallicRoughness || {};
			const o = { ...opts, ...( ( opts.byMaterial || {} )[ gm.name ] || {} ) };
			const albedo = await tex( pbr.baseColorTexture, true );
			const normal = await tex( gm.normalTexture, false );
			const orm = await tex( pbr.metallicRoughnessTexture, false );
			const base = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
			const tint = o.tint || [ 1, 1, 1 ];
			const textures = {};
			if ( albedo ) textures.texAlbedo = albedo;
			if ( normal ) textures.texNormal = normal;
			if ( orm ) textures.texOrm = orm;
			const m = standard( {
				name: this.name + '-' + ( gm.name || index ),
				modules: [ commonModule ],
				textures,
				color: new Color( base[ 0 ] * tint[ 0 ], base[ 1 ] * tint[ 1 ], base[ 2 ] * tint[ 2 ] ),
				// with an ORM map the factors scale the map; without one they are the values
				roughness: o.roughness ?? pbr.roughnessFactor ?? 0.8,
				metalness: o.metalness ?? pbr.metallicFactor ?? 0,
				surface: SURFACE,
				side: 'double',
				defines: { HAS_ALBEDO: albedo ? 1 : 0, HAS_NORMAL: normal ? 1 : 0, HAS_ORM: orm ? 1 : 0 },
			} );
			m.underwaterLighting = 'lite';
			matCache.set( index, m );
			this.materials.push( m );
			return m;

		};

		const geometry = ( p ) => {

			const A = p.attributes;
			const geo = new BufferGeometry();
			geo.setAttribute( 'position', new BufferAttribute( A.POSITION.array, 3 ) );
			if ( A.NORMAL ) geo.setAttribute( 'normal', new BufferAttribute( A.NORMAL.array, 3 ) );
			if ( A.TEXCOORD_0 ) geo.setAttribute( 'uv', new BufferAttribute( A.TEXCOORD_0.array, 2 ) );
			if ( p.indices ) geo.setIndex( new BufferAttribute( p.indices instanceof Uint8Array ? new Uint16Array( p.indices ) : p.indices, 1 ) );
			if ( ! A.NORMAL ) geo.computeVertexNormals();
			geo.computeBoundingBox();
			geo.computeBoundingSphere();
			return geo;

		};

		const build = async ( index ) => {

			const n = g.nodes[ index ];
			if ( n.name === 'water_mask' ) {

				// the hull volume: kept as geometry for the renderer's hull mask, never drawn
				const p = ( g.meshes[ n.mesh ] || [] )[ 0 ];
				if ( p ) this.maskGeometry = geometry( p );
				return null;

			}

			const grp = new Group();
			grp.name = n.name;
			grp.position.set( n.t[ 0 ], n.t[ 1 ], n.t[ 2 ] );
			grp.quaternion.set( n.r[ 0 ], n.r[ 1 ], n.r[ 2 ], n.r[ 3 ] );
			grp.scale.set( n.s[ 0 ], n.s[ 1 ], n.s[ 2 ] );
			if ( n.name ) this.nodes[ n.name ] = grp;
			if ( n.mesh !== undefined ) {

				for ( const p of g.meshes[ n.mesh ] || [] ) {

					if ( ! p.attributes.POSITION || ( p.mode ?? 4 ) !== 4 ) continue;
					const mesh = new Mesh( geometry( p ), await material( p.material ?? 0 ) );
					mesh.name = n.name;
					mesh.castShadow = true;
					mesh.receiveShadow = true;
					grp.add( mesh );
					this.triangles += Math.round( ( p.indices ? p.indices.length : p.attributes.POSITION.array.length / 3 ) / 3 );

				}

			}

			for ( const c of n.children ) { const k = await build( c ); if ( k ) grp.add( k ); }
			return grp;

		};

		for ( const r of g.roots ) { const k = await build( r ); if ( k ) this.root.add( k ); }
		return this;

	}

	node( name ) { return this.nodes[ name ] || null; }

}
