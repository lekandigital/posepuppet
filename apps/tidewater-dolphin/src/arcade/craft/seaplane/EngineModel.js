// EngineModel — a binary glTF with its node tree kept (pivots, named parts), drawn through
// Tidewater's engine: its glTF reader, its Textures and its scene Materials, so an imported
// aircraft is lit, shadowed, fogged and motion-vectored like everything else. Used for the three
// Schneider Trophy seaplanes (propellers, control surfaces and canopies stay on their own pivots).
//
// Supported: node TRS hierarchy, indexed triangles, POSITION / NORMAL / TEXCOORD_0, embedded
// images, OPAQUE, MASK and BLEND materials, and rotation / translation / scale clips.
// The authored Schneider exports also use core material maps, IOR, clearcoat and specular
// factors. BLEND runs in the late pass and casts no shadow.
//
// `maps: true` reads a material's normal map and its (occlusion-)roughness-metal map as well as its
// base colour, for ANY model (asked for by 03 Oars on 2026-12-08, so that the game can have one
// rigid-model loader: a wooden boat's planks and nail heads are in those maps). Roughness is the
// map's green channel and metalness its blue, as glTF has them; occlusion (red) is not read. The
// authored Schneider exports read them without being asked.
//
// `repair: true` applies the material corrections the flight-playground demo makes to these models
// at run time (its rig-tools.js repairMaterials): sRGB colour textures with anisotropic filtering,
// front faces only (both for transparent parts), index of refraction 1.5, specular intensity 0.25,
// environment reflections at 0.35, metalness capped at 0.3, roughness no lower than 0.48.

import {
	Group, Mesh, BufferGeometry, BufferAttribute, Color,
} from '../../../../vendor/tidewater/src/engine/index.js';
import { Texture } from '../../../../vendor/tidewater/src/engine/gpu/Texture.js';
import { generateMipmaps } from '../../../../vendor/tidewater/src/engine/gpu/Mipmaps.js';
import { loadGLB, decodeImage } from '../../../../vendor/tidewater/src/engine/loaders/GLTF.js';
import { commonModule } from '../../../../vendor/tidewater/src/engine/render/wgsl/common.js';
import { standard, physical } from '../../../../vendor/tidewater/src/materials/Materials.js';
import { Quaternion } from '../../../../vendor/tidewater/src/engine/math/Quaternion.js';
import { LAYERS } from '../../../../vendor/tidewater/src/core/SceneRenderer.js';

const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const _qa = new Quaternion(), _qb = new Quaternion();

function toFloat( acc ) {

	const a = acc.array;
	if ( a instanceof Float32Array ) return a;
	const out = new Float32Array( a.length );
	const k = acc.normalized && NORM[ acc.componentType ] ? 1 / NORM[ acc.componentType ] : 1;
	for ( let i = 0; i < a.length; i ++ ) out[ i ] = a[ i ] * k;
	return out;

}

const SURFACE = /* wgsl */`
#if HAS_ALBEDO
	let ca = textureSample( texAlbedo, smpAnisoRepeat, in.uv );
	s.albedo *= ca.rgb;
	s.alpha *= ca.a;
#endif
#if HAS_METALLIC_ROUGHNESS
	let finish = textureSample( texMetallicRoughness, smpAnisoRepeat, in.uv );
	s.roughness *= finish.g;
	s.metalness *= finish.b;
#endif
#if HAS_NORMAL_MAP
	let normal = textureSample( texNormal, smpAnisoRepeat, in.uv ).xyz * 2.0 - 1.0;
	s.normal = perturbNormalByMap( in.P, in.N, in.uv, vec3f( normal.xy * mat.normalScale, normal.z ) );
#endif
`;

// the one material every lap ghost is drawn with: pale, translucent, a little self-lit so that it
// reads against dark water and against the sky (made once, behind the loading screen)
let _ghostMaterial = null;
export function ghostMaterial() {

	if ( ! _ghostMaterial ) {

		_ghostMaterial = standard( {
			name: 'arcade-ghost', modules: [ commonModule ], color: new Color( 0.62, 0.86, 1.0 ), roughness: 0.7, metalness: 0,
			emissive: new Color( 0.35, 0.6, 0.85 ), emissiveIntensity: 0.55, opacity: 0.42, transparent: true, depthWrite: false, side: 'front',
		} );
		_ghostMaterial.underwaterLighting = 'lite';
		_ghostMaterial.userData = { blend: true };

	}

	return _ghostMaterial;

}

export class EngineModel {

	constructor( name ) {

		this.name = name;
		this.root = new Group();
		this.root.name = name;
		this.nodes = {}; // by glTF node name
		this.materials = [];
		this.textures = [];
		this.triangles = 0;
		this.clips = {}; // by clip name: { duration, channels: [ { group, path, times, values, step } ] }
		this.skipped = []; // names of meshes left out by hideMeshes
		this.shutters = [];
		this.blurring = false;
		this.authored = false;

	}

	// opts: { repair, roughness, metalness, hide: [ node names ], hideMeshes: RegExp, glass: { opacity }, double, maps }
	async load( url, opts = {} ) {

		const g = await loadGLB( url );
		this.authored = g.json.asset?.extras?.tidewaterFidelity === 'schneider-fidelity-1';
		const repair = opts.repair && ! this.authored;
		const maps = this.authored || !! opts.maps;
		const texCache = new Map();
		const tex = async ( info, format = 'rgba8unorm' ) => {

			if ( ! info ) return null;
			const src = g.textures[ info.index ].source;
			const key = src + ':' + format;
			if ( ! texCache.has( key ) ) {

				const im = g.images[ src ];
				const px = await decodeImage( im.bytes, im.mimeType );
				const t = new Texture( { label: this.name + '_tex' + src, width: px.width, height: px.height, format, data: px.data, mips: true, usage: [ 'sample', 'copyDst' ], sampler: 'anisoRepeat' } );
				t.getGPU();
				generateMipmaps( t );
				texCache.set( key, t );
				this.textures.push( t );

			}

			return texCache.get( key );

		};

		const matCache = new Map();
		const material = async ( index ) => {

			if ( matCache.has( index ) ) return matCache.get( index );
			const gm = g.materials[ index ] || {};
			const pbr = gm.pbrMetallicRoughness || {};
			const base = pbr.baseColorFactor || [ 1, 1, 1, 1 ];
			const alphaTest = gm.alphaMode === 'MASK' ? ( gm.alphaCutoff ?? 0.5 ) : 0;
			if ( base[ 3 ] < alphaTest ) {

				matCache.set( index, null );
				return null;

			}
			const albedo = await tex( pbr.baseColorTexture, 'rgba8unorm-srgb' );
			const finish = maps ? await tex( pbr.metallicRoughnessTexture ) : null;
			const normal = maps ? await tex( gm.normalTexture ) : null;
			const textures = {};
			if ( albedo ) textures.texAlbedo = albedo;
			if ( finish ) textures.texMetallicRoughness = finish;
			if ( normal ) textures.texNormal = normal;
			const blend = gm.alphaMode === 'BLEND';
			const rough = opts.roughness ?? pbr.roughnessFactor ?? 0.45, metal = opts.metalness ?? pbr.metallicFactor ?? 0;
			const make = repair || this.authored ? physical : standard;
			const ext = gm.extensions || {};
			const coat = ext.KHR_materials_clearcoat;
			const m = make( {
				name: this.name + '-' + ( gm.name || index ),
				modules: [ commonModule ],
				textures,
				color: new Color( base[ 0 ], base[ 1 ], base[ 2 ] ),
				roughness: repair ? Math.max( rough, 0.48 ) : rough,
				metalness: repair ? Math.min( metal, 0.3 ) : metal,
				...( repair ? { ior: 1.5, specularIntensity: 0.25, envMapIntensity: 0.35 } : {} ),
				...( this.authored ? {
					ior: ext.KHR_materials_ior?.ior ?? 1.5,
					specularIntensity: ext.KHR_materials_specular?.specularFactor ?? 1,
					clearcoat: coat?.clearcoatFactor ?? 0,
					clearcoatRoughness: coat?.clearcoatRoughnessFactor ?? 0,
				} : {} ),
				opacity: base[ 3 ] * ( blend ? ( opts.glass?.opacity ?? 1 ) : 1 ),
				surface: SURFACE,
				// `double`: draw the inside faces too (a hull with an open cockpit and no interior of its own)
				side: ( ! this.authored && opts.double ) || gm.doubleSided || blend ? 'double' : 'front',
				transparent: blend,
				depthWrite: ! blend,
				alphaTest,
				uniforms: normal ? { normalScale: [ 'f32', gm.normalTexture.scale ?? 1 ] } : {},
				defines: {
					HAS_ALBEDO: albedo ? 1 : 0,
					HAS_METALLIC_ROUGHNESS: finish ? 1 : 0,
					HAS_NORMAL_MAP: normal ? 1 : 0,
				},
			} );
			m.underwaterLighting = 'lite';
			m.userData = { blend, motionBlurOpacity: gm.extras?.motionBlurOpacity };
			matCache.set( index, m );
			this.materials.push( m );
			return m;

		};

		const hide = new Set( opts.hide || [] );
		const byIndex = new Map();
		const build = async ( index ) => {

			const n = g.nodes[ index ];
			const blade = this.authored ? g.json.nodes[ index ].extras?.motionBlurBlade : undefined;
			const grp = new Group();
			byIndex.set( index, grp );
			grp.name = n.name;
			grp.position.set( n.t[ 0 ], n.t[ 1 ], n.t[ 2 ] );
			grp.quaternion.set( n.r[ 0 ], n.r[ 1 ], n.r[ 2 ], n.r[ 3 ] );
			grp.scale.set( n.s[ 0 ], n.s[ 1 ], n.s[ 2 ] );
			if ( n.name ) this.nodes[ n.name ] = grp;
			if ( hide.has( n.name ) ) grp.visible = false;
			const left = ! blade && n.mesh !== undefined && opts.hideMeshes && opts.hideMeshes.test( n.name );
			if ( left ) this.skipped.push( n.name );
			if ( n.mesh !== undefined && ! hide.has( n.name ) && ! left ) {

				for ( const p of g.meshes[ n.mesh ] || [] ) {

					const A = p.attributes;
					if ( ! A.POSITION || ( p.mode ?? 4 ) !== 4 ) continue;
					const mat = await material( p.material ?? 0 );
					if ( ! mat ) continue;
					const geo = new BufferGeometry();
					geo.setAttribute( 'position', new BufferAttribute( toFloat( A.POSITION ), 3 ) );
					if ( A.NORMAL ) geo.setAttribute( 'normal', new BufferAttribute( toFloat( A.NORMAL ), 3 ) );
					if ( A.TEXCOORD_0 ) geo.setAttribute( 'uv', new BufferAttribute( toFloat( A.TEXCOORD_0 ), 2 ) );
					if ( p.indices ) geo.setIndex( new BufferAttribute( p.indices instanceof Uint8Array ? new Uint16Array( p.indices ) : p.indices, 1 ) );
					if ( ! A.NORMAL ) geo.computeVertexNormals();
					geo.computeBoundingBox();
					geo.computeBoundingSphere();
					const mesh = new Mesh( geo, mat );
					mesh.name = n.name;
					mesh.castShadow = ! mat.userData.blend;
					mesh.receiveShadow = true;
					if ( mat.userData.blend ) mesh.layers.set( LAYERS.TRANSPARENT );
					if ( blade ) {

						grp.visible = false;
						mat.opacity = mat.userData.motionBlurOpacity;
						this.shutters.push( { group: grp, blade } );

					}
					grp.add( mesh );
					this.triangles += Math.round( ( p.indices ? p.indices.length : A.POSITION.array.length / 3 ) / 3 );

				}

			}

			for ( const c of n.children ) grp.add( await build( c ) );
			return grp;

		};

		for ( const r of g.roots ) this.root.add( await build( r ) );
		for ( const an of g.animations || [] ) {

			const channels = an.channels.map( ( c ) => ( { group: byIndex.get( c.node ), path: c.path, times: c.times, values: c.values, step: c.step } ) ).filter( ( c ) => c.group );
			this.clips[ an.name ] = { duration: an.duration, channels };

		}

		return this;

	}

	// A hand that turns on a dial: gives back a function of degrees that turns the part `name` about the
	// line through the middle of the part `about`, at right angles to it (the normal of its first
	// triangle, taken to point at the nose, -x: clockwise for the pilot is then a positive angle), or
	// null when the file has no such parts. Both are meshes in their rest pose with no pivot of their
	// own, so the turn is a rotation and the shift that keeps the pivot where it is.
	hand( name, about ) {

		const node = this.nodes[ name ], ref = this.nodes[ about ];
		const face = ref && ref.children.find( ( c ) => c.geometry );
		if ( ! node || ! face ) return null;
		const P = face.geometry.attributes.position.array, I = face.geometry.index ? face.geometry.index.array : null;
		let c = [ 0, 0, 0 ], lo = [ 1e9, 1e9, 1e9 ], hi = [ - 1e9, - 1e9, - 1e9 ];
		for ( let i = 0; i < P.length; i += 3 ) for ( let k = 0; k < 3; k ++ ) { lo[ k ] = Math.min( lo[ k ], P[ i + k ] ); hi[ k ] = Math.max( hi[ k ], P[ i + k ] ); }
		c = c.map( ( _, k ) => ( lo[ k ] + hi[ k ] ) / 2 );
		// the dial's plane: the largest of its triangles' normals (a degenerate first triangle would give nothing)
		let n = [ - 1, 0, 0 ], best = 0;
		const tri = ( a, b, d ) => {

			const ux = P[ b ] - P[ a ], uy = P[ b + 1 ] - P[ a + 1 ], uz = P[ b + 2 ] - P[ a + 2 ], vx = P[ d ] - P[ a ], vy = P[ d + 1 ] - P[ a + 1 ], vz = P[ d + 2 ] - P[ a + 2 ];
			const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot( x, y, z );
			if ( l > best ) { best = l; n = [ x / l, y / l, z / l ]; }

		};
		if ( I ) for ( let i = 0; i + 2 < I.length; i += 3 ) tri( I[ i ] * 3, I[ i + 1 ] * 3, I[ i + 2 ] * 3 );
		else for ( let i = 0; i + 8 < P.length; i += 9 ) tri( i, i + 3, i + 6 );
		if ( n[ 0 ] > 0 ) n = n.map( ( v ) => - v );
		return ( deg ) => {

			const t = deg * Math.PI / 180, s2 = Math.sin( t / 2 ), co = Math.cos( t ), si = Math.sin( t );
			node.quaternion.set( n[ 0 ] * s2, n[ 1 ] * s2, n[ 2 ] * s2, Math.cos( t / 2 ) );
			// the pivot turned (Rodrigues), and the shift that puts it back
			const d = n[ 0 ] * c[ 0 ] + n[ 1 ] * c[ 1 ] + n[ 2 ] * c[ 2 ];
			const x = n[ 1 ] * c[ 2 ] - n[ 2 ] * c[ 1 ], y = n[ 2 ] * c[ 0 ] - n[ 0 ] * c[ 2 ], z = n[ 0 ] * c[ 1 ] - n[ 1 ] * c[ 0 ];
			node.position.set( c[ 0 ] - ( c[ 0 ] * co + x * si + n[ 0 ] * d * ( 1 - co ) ), c[ 1 ] - ( c[ 1 ] * co + y * si + n[ 1 ] * d * ( 1 - co ) ), c[ 2 ] - ( c[ 2 ] * co + z * si + n[ 2 ] * d * ( 1 - co ) ) );

		};

	}

	// Image representation only. The original spin clip continues to drive every shaft.
	showPropellerMotion( on ) {

		if ( ! this.shutters.length || on === this.blurring ) return;
		this.blurring = on;
		for ( const { group, blade } of this.shutters ) {

			group.visible = on;
			this.setVisible( blade, ! on );

		}

	}

	// put the nodes of a clip where they are at `time` seconds into it (looping)
	pose( name, time ) {

		const clip = this.clips[ name ];
		if ( ! clip || ! ( clip.duration > 0 ) ) return;
		const t = ( ( time % clip.duration ) + clip.duration ) % clip.duration;
		for ( const c of clip.channels ) {

			const T = c.times, V = c.values, n = T.length;
			let k = 0;
			while ( k < n - 2 && T[ k + 1 ] <= t ) k ++;
			const span = T[ k + 1 ] - T[ k ];
			const u = c.step || span <= 0 ? 0 : Math.min( Math.max( ( t - T[ k ] ) / span, 0 ), 1 );
			if ( c.path === 'rotation' ) {

				_qa.set( V[ k * 4 ], V[ k * 4 + 1 ], V[ k * 4 + 2 ], V[ k * 4 + 3 ] );
				_qb.set( V[ k * 4 + 4 ], V[ k * 4 + 5 ], V[ k * 4 + 6 ], V[ k * 4 + 7 ] );
				c.group.quaternion.copy( _qa ).slerp( _qb, u );

			} else {

				const o = c.path === 'translation' ? c.group.position : c.group.scale, a = k * 3, b = a + 3;
				o.set( V[ a ] + ( V[ b ] - V[ a ] ) * u, V[ a + 1 ] + ( V[ b + 1 ] - V[ a + 1 ] ) * u, V[ a + 2 ] + ( V[ b + 2 ] - V[ a + 2 ] ) * u );

			}

		}

	}

	// A second copy of the model's node tree that shares its geometry and is drawn with ONE material
	// (a lap ghost: translucent, unlit by textures). Nothing is uploaded twice; the copy's pivots are
	// its own, so it can be posed separately. Transparent parts (glass) are left out.
	ghost( material, name = this.name + '_ghost' ) {

		const copy = ( src ) => {

			const g = new Group();
			g.name = src.name;
			g.position.copy( src.position );
			g.quaternion.copy( src.quaternion );
			g.scale.copy( src.scale );
			for ( const c of src.children ) {

				if ( c.geometry ) {

					if ( c.material && c.material.userData && c.material.userData.blend ) continue;
					const m = new Mesh( c.geometry, material );
					m.name = c.name;
					m.castShadow = false;
					m.receiveShadow = false;
					m.layers.set( LAYERS.TRANSPARENT );
					g.add( m );

				} else g.add( copy( c ) );

			}

			return g;

		};

		const root = copy( this.root );
		root.name = name;
		return root;

	}

	node( name ) { return this.nodes[ name ] || null; }

	setVisible( name, v ) { const n = this.nodes[ name ]; if ( n ) n.visible = v; }

}
