// Companion swimmers — Luma, the pod, and the translucent ghosts of a best run and of a rival.
// They are the game's own dolphin (public/models/dolphin/dolphin.glb, its eight clips), loaded a
// second time into models of their own: THE PLAYER'S DOLPHIN IS NOT TOUCHED, its model, materials
// and textures are never read or changed here.
//
// What is different from the player's dolphin, and why:
//   textures   decoded once at 1024 px and shared by every companion. (The file's three textures
//              are 4096 px: 256 MB on the GPU for each model that decodes them itself. Five
//              companions share 16 MB.)
//   look       a tint and a faint glow per companion, and for the ghosts a see-through weave
//              (a screen-door discard that the temporal resolve turns into translucency, so they
//              stay in the opaque pass: sorted, fogged by distance under water, no new blend state).
//   motion     posed by director/Luma.ts (a plain swimming body), not by the swim simulation.
//
// Everything is built during loading (the module's preload), so the pipelines are compiled behind
// the loading screen with everything else.

import { Group, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { Texture, generateMipmaps, loadGLB } from '../../../vendor/tidewater/src/engine/webgpu.js';
import { DolphinSkinnedModel } from '../../dolphin/DolphinSkinnedModel.js';

const TEX = 1024;
const XFADE_S = 0.3, JUMP_XFADE_S = 0.15, FAST_ON = 7.8, FAST_OFF = 7.4;

const SURFACE = /* wgsl */ `
#if HAS_ORM
	s.ao *= orm.r;
#endif
	s.albedo = s.albedo * mat.tint;
	s.emissive += mat.glow;
	if ( mat.ghost < 0.999 ) {
		// interleaved gradient noise, shifted every frame: the temporal resolve averages it into see-through
		let px = in.pixel + f32( frame.frameIndex % 16u ) * vec2f( 5.588238, 3.453171 );
		let n = fract( 52.9829189 * fract( dot( px, vec2f( 0.06711056, 0.00583715 ) ) ) );
		// brighter at the silhouette, so a ghost reads as an outline of light
		let rim = pow( 1.0 - abs( dot( normalize( s.normal ), in.V ) ), 2.0 );
		if ( n > mat.ghost + rim * 0.45 ) { discard; }
		s.emissive += mat.glow * ( 1.0 + rim * 3.0 );
	}
`;

async function reducedTexture( bytes, mimeType, srgb, label ) {

	const bmp = await createImageBitmap( new Blob( [ bytes ], { type: mimeType } ), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: TEX, resizeHeight: TEX, resizeQuality: 'high' } );
	const cv = new OffscreenCanvas( TEX, TEX );
	const ctx = cv.getContext( '2d', { willReadFrequently: true } );
	ctx.drawImage( bmp, 0, 0 );
	const d = ctx.getImageData( 0, 0, TEX, TEX ).data;
	bmp.close && bmp.close();
	const t = new Texture( { label, width: TEX, height: TEX, format: srgb ? 'rgba8unorm-srgb' : 'rgba8unorm', data: new Uint8Array( d.buffer, d.byteOffset, d.byteLength ), mips: true, usage: [ 'sample', 'copyDst' ], sampler: 'anisoRepeat' } );
	t.getGPU();
	generateMipmaps( t );
	return t;

}

const clamp = ( v, lo, hi ) => Math.min( Math.max( v, lo ), hi );

// One companion: a skinned model in a group, with the same clip logic as the player's dolphin
// (dolphin/dolphinActor.ts: base swim cycle, fast cycle, Jump in the air, additive bank and pitch).
export class Swimmer {

	constructor( id, model, scale ) {

		this.id = id;
		this.model = model;
		this.group = new Group();
		this.group.name = 'arcade_swimmer_' + id;
		this.group.add( model.group );
		this.group.scale.setScalar( scale );
		this.group.visible = false;
		this.left = model.addAdditive( 'SwimLeft' );
		this.right = model.addAdditive( 'SwimRight' );
		this.up = model.addAdditive( 'SwimUp' );
		this.down = model.addAdditive( 'SwimDown' );
		model.play( 'SwimForward', { fade: XFADE_S, loop: true, speed: 1, from: Math.random() } );
		model.update( 0 );
		this.base = 'SwimForward';
		this.air = false;
		this.prevPitch = 0;
		for ( const m of model.meshes ) m.castShadow = false;

	}

	get visible() { return this.group.visible; }
	set visible( v ) { this.group.visible = v; }

	// opacity of a ghost (0..1; 1 = solid), its tint and glow (linear rgb)
	look( { tint, glow, ghost } ) {

		for ( const m of this.model.materials ) {

			if ( tint ) m.uniforms.tint.value.set( tint[ 0 ], tint[ 1 ], tint[ 2 ] );
			if ( glow ) m.uniforms.glow.value.set( glow[ 0 ], glow[ 1 ], glow[ 2 ] );
			if ( ghost !== undefined ) m.uniforms.ghost.value = ghost;

		}

	}

	// pose: { x, y, z, yaw, pitch, roll, speed, airborne, kickRate } (director/Luma.ts SwimPose); waterLift: metres to ride the swell
	apply( dt, p, lift = 0 ) {

		const g = this.group;
		g.position.set( p.x, p.y + lift, p.z );
		g.rotation.set( 0, 0, 0 );
		g.rotateY( p.yaw );
		g.rotateX( p.pitch );
		g.rotateZ( - p.roll );
		g.updateMatrixWorld( true );
		const model = this.model;
		if ( p.airborne ) {

			if ( ! this.air ) { model.play( 'Jump', { fade: JUMP_XFADE_S, loop: false, speed: 1, from: 0 } ); this.base = 'Jump'; }

		} else {

			if ( this.air ) { model.play( 'SwimForward', { fade: XFADE_S, loop: true, speed: 1, from: 0 } ); this.base = 'SwimForward'; }
			const want = p.speed > FAST_ON ? 'SwimForwardFast' : this.base === 'SwimForwardFast' && p.speed >= FAST_OFF ? 'SwimForwardFast' : 'SwimForward';
			if ( want !== this.base ) { model.play( want, { fade: XFADE_S, loop: true, speed: 1, from: 0 } ); this.base = want; }

		}

		this.air = !! p.airborne;
		const ts = clamp( 0.7 + 0.9 * ( ( p.speed < 0.75 ? 0 : p.kickRate ) / 1.6 ), 0.7, 1.6 );
		for ( const l of model.layers ) if ( l.clip.name === 'SwimForward' || l.clip.name === 'SwimForwardFast' ) l.speed = ts;
		const bankW = clamp( Math.abs( p.roll ) / 0.9, 0, 1 );
		this.left.weight = p.roll < 0 ? bankW : 0;
		this.right.weight = p.roll > 0 ? bankW : 0;
		const rate = dt > 0 ? ( p.pitch - this.prevPitch ) / dt : 0;
		this.prevPitch = p.pitch;
		const pitchW = clamp( Math.abs( rate ) / 1.5, 0, 1 );
		this.up.weight = rate < 0 ? pitchW : 0;
		this.down.weight = rate > 0 ? pitchW : 0;
		model.update( dt );

	}

}

// specs: [ { id, scale, tint: [r,g,b], glow: [r,g,b], ghost: 0..1 } ]. Returns { byId: Map, list }.
export async function loadSwimmers( url, scene, specs ) {

	const gltf = await loadGLB( url );
	// the Jump clip bakes about two metres of root travel: the game moves the animal, the clip keeps rotations
	const rootNodes = new Set( gltf.nodes.map( ( n, i ) => ( n.name.includes( 'Dolphin_Root' ) ? i : - 1 ) ).filter( ( i ) => i >= 0 ) );
	gltf.animations = gltf.animations.map( ( c ) => ( c.name === 'Jump' ? { ...c, channels: c.channels.filter( ( ch ) => ! ( ch.path === 'translation' && rootNodes.has( ch.node ) ) ) } : c ) );

	// one reduced set of textures for every companion
	const gm = gltf.materials[ 0 ] || {}, pbr = gm.pbrMetallicRoughness || {};
	const img = ( info ) => ( info ? gltf.images[ gltf.textures[ info.index ].source ] : null );
	const shared = {};
	const a = img( pbr.baseColorTexture ), o = img( pbr.metallicRoughnessTexture ), n = img( gm.normalTexture );
	if ( a ) shared.albedo = await reducedTexture( a.bytes, a.mimeType, true, 'swimmerAlbedo' );
	if ( o ) shared.orm = await reducedTexture( o.bytes, o.mimeType, false, 'swimmerOrm' );
	if ( n ) shared.normal = await reducedTexture( n.bytes, n.mimeType, false, 'swimmerNormal' );
	// the models themselves are built from a copy of the file that names no textures (so none is decoded
	// again at full size); the file's own bytes are dropped once the textures above exist
	const bare = {
		...gltf,
		images: [],
		materials: gltf.materials.map( ( m ) => ( { ...m, pbrMetallicRoughness: { ...( m.pbrMetallicRoughness || {} ), baseColorTexture: undefined, metallicRoughnessTexture: undefined }, normalTexture: undefined, occlusionTexture: undefined } ) ),
	};

	const list = [];
	for ( const s of specs ) {

		const model = await DolphinSkinnedModel.create( bare, {
			materials: () => ( {
				textures: shared,
				surface: SURFACE,
				uniforms: { tint: [ 'vec3f', new Vector3( ...( s.tint || [ 1, 1, 1 ] ) ) ], glow: [ 'vec3f', new Vector3( ...( s.glow || [ 0, 0, 0 ] ) ) ], ghost: [ 'f32', s.ghost ?? 1 ] },
			} ),
		} );
		const sw = new Swimmer( s.id, model, s.scale ?? 1 );
		scene.add( sw.group );
		list.push( sw );

	}

	return { list, byId: new Map( list.map( ( s ) => [ s.id, s ] ) ) };

}
