// The current's light — a pool of small glowing motes, drawn where the director says. The ribbon
// on and under the water, the gathering of a gate, a ghost's wake are all made of these.
//
// One instanced mesh, built behind the loading screen: camera-facing discs with a soft edge. They
// are drawn in the OPAQUE pass and write depth (the soft edge is a screen-door discard that the
// temporal resolve smooths), because that is what makes them read under water: Tidewater's
// underwater fog is a post pass over the scene depth, so a mote is fogged at its own distance, and
// a mote below the surface is seen from above through the water, refracted with everything else.
// Nothing here touches the water, the sky or the post chain.
//
// 08 The Bay may restyle the current by replacing this renderer: director/module.ts exposes it as
// arcade.current.lights (an object with begin(), mote(x, y, z, size, r, g, b) and end()).

import { PlaneGeometry, InstancedBufferGeometry, InstancedBufferAttribute, Mesh, DynamicDrawUsage } from '../../../vendor/tidewater/src/engine/index.js';
import { Material } from '../../../vendor/tidewater/src/engine/webgpu.js';
import { LAYERS } from '../../../vendor/tidewater/src/core/SceneRenderer.js';

export const MOTES = 224;

export class Lights {

	constructor( { scene }, count = MOTES ) {

		this.count = count;
		const quad = new PlaneGeometry( 1, 1 );
		const geo = new InstancedBufferGeometry();
		geo.index = quad.index;
		geo.setAttribute( 'position', quad.getAttribute( 'position' ) );
		geo.setAttribute( 'uv', quad.getAttribute( 'uv' ) );
		this.moteData = new Float32Array( count * 4 ); // x, y, z, size (0 = not drawn)
		this.tintData = new Float32Array( count * 4 ); // r, g, b (linear, times brightness), softness
		this.aMote = new InstancedBufferAttribute( this.moteData, 4 ).setUsage( DynamicDrawUsage );
		this.aTint = new InstancedBufferAttribute( this.tintData, 4 ).setUsage( DynamicDrawUsage );
		geo.setAttribute( 'aMote', this.aMote );
		geo.setAttribute( 'aTint', this.aTint );
		geo.instanceCount = count;

		const mat = new Material( {
			name: 'ArcadeCurrentLight',
			lit: false,
			side: 'double',
			uniforms: { level: [ 'f32', 1 ] },
			attributes: { aMote: 'vec4f', aTint: 'vec4f' },
			varyings: { vTint: 'vec4f' },
			vertex: /* wgsl */`
	let c = v.aMote;
	// a disc facing the camera (its right and up axes, in the world)
	let right = vec3f( frame.view[ 0 ][ 0 ], frame.view[ 1 ][ 0 ], frame.view[ 2 ][ 0 ] );
	let up = vec3f( frame.view[ 0 ][ 1 ], frame.view[ 1 ][ 1 ], frame.view[ 2 ][ 1 ] );
	// (a mote the camera is about to pass through shrinks to nothing: at two metres a lane light filled
	// a sixth of the frame as a burnt-out disc, in the chase camera's stills of 2026-12-09)
	let nearCam = smoothstep( 1.4, 5.0, distance( frame.cameraPos, c.xyz ) );
	let q = v.position.xy * max( c.w, 0.0 ) * nearCam;
	o.vTint = v.aTint;
	v.useWorld = true;
	v.worldPos = c.xyz + right * q.x + up * q.y;
	v.worldNormal = normalize( frame.cameraPos - c.xyz );
`,
			surface: /* wgsl */`
	let r = length( in.uv - 0.5 ) * 2.0;
	if ( r >= 1.0 ) { discard; }
	// a bright heart and a wide soft skirt; the skirt is thinned by a noise that changes every frame
	// (the temporal resolve turns that into a glow), so the mote stays in the opaque pass
	let fall = pow( 1.0 - r, 1.25 );
	let px = in.pixel + f32( frame.frameIndex % 16u ) * vec2f( 5.588238, 3.453171 );
	let n = fract( 52.9829189 * fract( dot( px, vec2f( 0.06711056, 0.00583715 ) ) ) );
	if ( fall * in.vs.vTint.a < n * 0.6 + 0.015 ) { discard; }
	// LIGHT, not paint: several times brighter than the daylight it stands in (the bloom does the
	// rest), with a floor so that it still shows when the day is nearly gone
	let ambient = frame.sunColor * 0.22 + frame.skyIrradiance;
	let lum = dot( ambient, vec3f( 0.2126, 0.7152, 0.0722 ) );
	// (bright enough to bloom, not so bright that it burns to white: at nine times daylight the ribbon read
	// as a line of foam, with no colour left in it)
	s.albedo = in.vs.vTint.rgb * mat.level * ( lum * 3.6 + 0.3 ) * ( 0.3 + 1.9 * fall * fall );
	s.emissive = vec3f( 0.0 );
	s.alpha = 1.0;
`,
		} );
		this.material = mat;
		this.mesh = new Mesh( geo, mat );
		this.mesh.name = 'arcade_current_light';
		this.mesh.frustumCulled = false;
		this.mesh.castShadow = false;
		this.mesh.receiveShadow = false;
		this.mesh.layers.set( LAYERS.OPAQUE );
		this.mesh.visible = false;
		scene.add( this.mesh );
		this.n = 0;
		this.drawn = 0;

	}

	// overall brightness (1 = as designed)
	set level( v ) { this.material.uniforms.level.value = v; }

	begin() { this.n = 0; }

	// one mote: a disc `size` metres across at (x, y, z), linear colour (r, g, b), softness 0..1 (1 = solid heart)
	mote( x, y, z, size, r, g, b, soft = 1 ) {

		if ( this.n >= this.count || ! ( size > 0 ) ) return;
		const k = this.n * 4;
		this.moteData[ k ] = x; this.moteData[ k + 1 ] = y; this.moteData[ k + 2 ] = z; this.moteData[ k + 3 ] = size;
		this.tintData[ k ] = r; this.tintData[ k + 1 ] = g; this.tintData[ k + 2 ] = b; this.tintData[ k + 3 ] = soft;
		this.n ++;

	}

	end() {

		// what was drawn last frame and is not drawn now is put away (size 0)
		for ( let i = this.n; i < this.drawn; i ++ ) this.moteData[ i * 4 + 3 ] = 0;
		const any = this.n > 0 || this.drawn > 0;
		this.drawn = this.n;
		this.mesh.visible = this.n > 0;
		if ( any ) { this.aMote.needsUpdate = true; this.aTint.needsUpdate = true; }

	}

}
