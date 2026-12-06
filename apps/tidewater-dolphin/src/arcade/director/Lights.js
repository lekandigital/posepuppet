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

import { PlaneGeometry, InstancedBufferGeometry, InstancedBufferAttribute, Mesh, DynamicDrawUsage, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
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
		this.mote = new Float32Array( count * 4 ); // x, y, z, size (0 = not drawn)
		this.tint = new Float32Array( count * 4 ); // r, g, b (linear, times brightness), softness
		this.aMote = new InstancedBufferAttribute( this.mote, 4 ).setUsage( DynamicDrawUsage );
		this.aTint = new InstancedBufferAttribute( this.tint, 4 ).setUsage( DynamicDrawUsage );
		geo.setAttribute( 'aMote', this.aMote );
		geo.setAttribute( 'aTint', this.aTint );
		geo.instanceCount = count;

		const mat = new Material( {
			name: 'ArcadeCurrentLight',
			lit: false,
			side: 'double',
			uniforms: { level: [ 'f32', 1 ], camRight: [ 'vec3f', new Vector3( 1, 0, 0 ) ], camUp: [ 'vec3f', new Vector3( 0, 1, 0 ) ] },
			attributes: { aMote: 'vec4f', aTint: 'vec4f' },
			varyings: { vTint: 'vec4f' },
			vertex: /* wgsl */`
	let c = v.aMote;
	// a disc facing the camera (its right and up axes, in the world)
	let right = vec3f( frame.view[ 0 ][ 0 ], frame.view[ 1 ][ 0 ], frame.view[ 2 ][ 0 ] );
	let up = vec3f( frame.view[ 0 ][ 1 ], frame.view[ 1 ][ 1 ], frame.view[ 2 ][ 1 ] );
	let q = v.position.xy * max( c.w, 0.0 );
	o.vTint = v.aTint;
	v.useWorld = true;
	v.worldPos = c.xyz + right * q.x + up * q.y;
	v.worldNormal = normalize( frame.cameraPos - c.xyz );
`,
			surface: /* wgsl */`
	let r = length( in.uv - 0.5 ) * 2.0;
	if ( r >= 1.0 ) { discard; }
	// a bright heart and a soft skirt; the skirt is thinned by a noise that changes every frame
	let fall = pow( 1.0 - r, 1.5 );
	let px = in.pixel + f32( frame.frameIndex % 16u ) * vec2f( 5.588238, 3.453171 );
	let n = fract( 52.9829189 * fract( dot( px, vec2f( 0.06711056, 0.00583715 ) ) ) );
	if ( fall * in.vs.vTint.a < n * 0.85 + 0.02 ) { discard; }
	// bright against whatever the day is: the light it stands in, and a floor so that it still shows at night
	let ambient = frame.sunColor * 0.22 + frame.skyIrradiance;
	let lum = dot( ambient, vec3f( 0.2126, 0.7152, 0.0722 ) );
	s.albedo = in.vs.vTint.rgb * mat.level * ( lum * 2.6 + 0.12 ) * ( 0.55 + 2.2 * fall * fall );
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
		this.mote[ k ] = x; this.mote[ k + 1 ] = y; this.mote[ k + 2 ] = z; this.mote[ k + 3 ] = size;
		this.tint[ k ] = r; this.tint[ k + 1 ] = g; this.tint[ k + 2 ] = b; this.tint[ k + 3 ] = soft;
		this.n ++;

	}

	end() {

		// what was drawn last frame and is not drawn now is put away (size 0)
		for ( let i = this.n; i < this.drawn; i ++ ) this.mote[ i * 4 + 3 ] = 0;
		const any = this.n > 0 || this.drawn > 0;
		this.drawn = this.n;
		this.mesh.visible = this.n > 0;
		if ( any ) { this.aMote.needsUpdate = true; this.aTint.needsUpdate = true; }

	}

}
