// BayWorld — what the bay layer puts in the scene and sets on the world (08 The Bay).
//
//   the lighthouse's lamp      a lantern that shows from the far buoy: lit for the rest of a week that
//                              has reached 75 active minutes
//   the harbour's lanterns     on posts along the pier and on the mooring buoys: lit from 150
//   the mooring field          five mooring buoys in the shelter of the pier
//   the far buoy               a tall cage buoy with a flashing light, out where the lamp is still in sight
//   living light               on a moonlit swim: motes that wake where the dolphin moves and fade behind it
//   the mood                   the day's hour, cloud, haze, sea and light under water, as settings of
//                              controls Tidewater already has (world/bay/moods.ts says which figures)
//
// Everything that is a thing is made with Tidewater's own builder and the village's hard material
// (world/kit.js), behind the loading screen, and only moved and switched in play. What glows is an
// unlit material whose colour is its light: four of them (lamp, lantern, buoy, living light), made
// here once, so their pipelines are compiled with everything else. Nothing in vendor/ is edited;
// every control that is set is one the game's own Sky, Ocean and Shore tabs set, and what it was
// is kept so that it can be put back.

import { BufferGeometry, Float32BufferAttribute, Uint16BufferAttribute, Mesh, InstancedMesh, Group, Vector3, Matrix4, Quaternion, Color, DynamicDrawUsage } from '../../../../vendor/tidewater/src/engine/index.js';
import { basicMaterial } from '../../../../vendor/tidewater/src/engine/render/Material.js';
import { G } from '../../../../vendor/tidewater/src/core/Globals.js';
import { WORLD } from '../../../../vendor/tidewater/src/world/WorldLayout.js';
import { Builder, HARD, C, lin, meshesFrom, rand } from '../kit.js';
import { flashAt, lampShare } from './moods';

const TAU = Math.PI * 2;

/** the colours of the bay's own lights (linear): the lamp's warm white, a lantern's amber, the far buoy's white, living light */
export const LIGHT = {
	lamp: [ 1.0, 0.9, 0.68 ],
	lantern: [ 1.0, 0.66, 0.34 ],
	buoy: [ 0.86, 0.96, 1.0 ],
	glow: [ 0.22, 1.0, 0.84 ],
};

/** a small sphere (position, normal, uv): what a light is drawn as */
function sphere( rings = 8, segs = 12 ) {

	const p = [], n = [], uv = [], idx = [];
	for ( let j = 0; j <= rings; j ++ ) {

		const v = j / rings, th = v * Math.PI;
		for ( let i = 0; i <= segs; i ++ ) {

			const u = i / segs, ph = u * TAU;
			const x = Math.sin( th ) * Math.cos( ph ), y = Math.cos( th ), z = Math.sin( th ) * Math.sin( ph );
			p.push( x, y, z ); n.push( x, y, z ); uv.push( u, v );

		}

	}

	for ( let j = 0; j < rings; j ++ ) for ( let i = 0; i < segs; i ++ ) {

		const a = j * ( segs + 1 ) + i, b = a + segs + 1;
		idx.push( a, a + 1, b, b, a + 1, b + 1 );

	}

	const g = new BufferGeometry();
	g.setAttribute( 'position', new Float32BufferAttribute( p, 3 ) );
	g.setAttribute( 'normal', new Float32BufferAttribute( n, 3 ) );
	g.setAttribute( 'uv', new Float32BufferAttribute( uv, 2 ) );
	g.setIndex( new Uint16BufferAttribute( idx, 1 ) );
	g.computeBoundingSphere();
	return g;

}

function glowMaterial( name ) {

	// unlit: what is drawn is the colour itself (the scene's fog, haze and exposure still apply to it)
	const m = basicMaterial( { name, color: new Color( 0, 0, 0 ), emissive: new Color( 0, 0, 0 ) } );
	m.localLightsCheap = true;
	return m;

}

const setGlow = ( mat, rgb, k ) => { mat.emissive.setRGB( rgb[ 0 ] * k, rgb[ 1 ] * k, rgb[ 2 ] * k ); };

const _v = new Vector3(), _m = new Matrix4(), _q = new Quaternion(), _s = new Vector3();

export class BayWorld {

	/** `world`: what a module's preload is given (app, scene, mats). `sites`, `lamp`: world/bay/sites.ts. */
	constructor( world, { sites, lamp } ) {

		const app = this.app = world.app;
		this.sites = sites;
		this.lampAt = lamp;
		this.group = new Group();
		this.group.name = 'bay';
		world.scene.add( this.group );
		const mats = world.mats;
		const R = rand( 0xBA708 );
		this.t = 0;
		/** what the week has earned, and what a visit forces (?bayLights=) */
		this.lit = { lamp: false, lanterns: false };
		this.mats = { lamp: glowMaterial( 'bay-glow-lamp' ), lantern: glowMaterial( 'bay-glow-lantern' ), buoy: glowMaterial( 'bay-glow-buoy' ), glow: glowMaterial( 'bay-glow-living' ) };
		const ball = this._ball = sphere();
		const light = ( mat, r ) => { const m = new Mesh( ball, mat ); m.name = 'bay_light'; m.castShadow = false; m.receiveShadow = false; m.scale.setScalar( r ); m.visible = false; this.group.add( m ); return m; };

		// ---- the lighthouse's lamp
		this.lamp = lamp ? light( this.mats.lamp, 2.12 ) : null;
		if ( this.lamp ) { this.lamp.position.set( lamp.x, lamp.y, lamp.z ); this.lamp.updateMatrixWorld( true ); }

		// ---- the harbour's lanterns: posts along the pier's east rail, and one on each mooring buoy
		this.lanterns = []; // { mesh, x, y, z, light }
		const P = WORLD.pier;
		{

			const B = new Builder();
			const d = HARD( R.next(), 0.35, 0.6, 0.5 );
			const xE = P.x + P.width / 2 - 0.12;
			for ( let z = P.zStart + 14; z <= P.zEnd - 8; z += 13 ) {

				// an iron post on the rail's line with a bracket and a caged lantern
				B.cyl( 'hard', xE, P.deckHeight, z, 0.035, 0.045, 2.15, { segs: 6, tint: C.iron, data: d } );
				B.cyl( 'hard', xE, P.deckHeight + 2.15, z, 0.13, 0.02, 0.07, { segs: 6, tint: C.iron, data: d } );
				B.cyl( 'hard', xE, P.deckHeight + 1.83, z, 0.1, 0.1, 0.03, { segs: 6, tint: C.iron, data: d } );
				for ( let k = 0; k < 4; k ++ ) { const a = k / 4 * TAU + 0.4; B.cyl( 'hard', xE + Math.cos( a ) * 0.09, P.deckHeight + 1.84, z + Math.sin( a ) * 0.09, 0.008, 0.008, 0.31, { segs: 4, tint: C.iron, data: d } ); }
				const m = light( this.mats.lantern, 0.075 );
				m.position.set( xE, P.deckHeight + 2.0, z );
				m.updateMatrixWorld( true );
				this.lanterns.push( { mesh: m, x: xE, y: P.deckHeight + 2.0, z, light: null, float: false } );

			}

			const g = meshesFrom( B, mats, { name: 'bay_pier_lanterns', castShadow: false } );
			g.updateMatrixWorld( true );
			this.group.add( g );

		}

		// ---- the mooring field: a white conical buoy with a pick-up ring and a short lantern staff
		this.buoys = []; // { group, x, z, phase, lantern }
		for ( const b of ( sites.moorings && sites.moorings.buoys ) || [] ) {

			const B = new Builder();
			const d = HARD( R.next(), 0.12, 0, 0.42 );
			B.lathe( 'hard', 0, - 0.42, 0, [ [ 0, 0 ], [ 0.2, 0.04 ], [ 0.46, 0.36 ], [ 0.5, 0.56 ], [ 0.3, 0.92 ], [ 0.09, 1.05 ], [ 0, 1.06 ] ], { segs: 14, tint: C.white, data: d } );
			B.cyl( 'hard', 0, 0.17, 0, 0.505, 0.505, 0.11, { segs: 14, tint: C.blue, data: d } );
			B.torus( 'hard', 0, 0.7, 0, 0.1, 0.018, { tint: C.galv, data: HARD( R.next(), 0.3, 1, 0.4 ) } );
			B.cyl( 'hard', 0, 0.62, 0, 0.02, 0.024, 0.74, { segs: 6, tint: C.galv, data: HARD( R.next(), 0.3, 1, 0.4 ) } );
			const g = meshesFrom( B, mats, { name: 'bay_mooring_buoy', castShadow: true } );
			const lm = new Mesh( ball, this.mats.lantern );
			lm.name = 'bay_light'; lm.castShadow = false; lm.scale.setScalar( 0.065 ); lm.position.set( 0, 1.42, 0 ); lm.visible = false;
			g.add( lm );
			g.position.set( b.x, 0, b.z );
			this.group.add( g );
			this.buoys.push( { group: g, x: b.x, z: b.z, phase: R.next() * TAU, lantern: lm } );
			this.lanterns.push( { mesh: lm, x: b.x, y: 1.42, z: b.z, light: null, float: true } );

		}

		// ---- the far buoy: a pillar buoy with a lattice cage, a topmark and a light, 4.6 m over the water
		this.far = null;
		if ( sites.buoy ) {

			const B = new Builder();
			const d = HARD( R.next(), 0.3, 0, 0.5 ), iron = HARD( R.next(), 0.5, 1, 0.5 );
			B.lathe( 'hard', 0, - 0.9, 0, [ [ 0, 0 ], [ 0.5, 0.06 ], [ 1.05, 0.5 ], [ 1.15, 0.95 ], [ 1.05, 1.3 ], [ 0.5, 1.5 ], [ 0, 1.52 ] ], { segs: 16, tint: C.red, data: d } );
			B.cyl( 'hard', 0, 0.42, 0, 1.16, 1.16, 0.16, { segs: 16, tint: C.white, data: d } );
			// the cage: four legs leaning in to a ring, two bands
			for ( let k = 0; k < 4; k ++ ) { const a = k / 4 * TAU + 0.3; B.rod( 'hard', [ Math.cos( a ) * 0.72, 0.6, Math.sin( a ) * 0.72 ], [ Math.cos( a ) * 0.22, 3.9, Math.sin( a ) * 0.22 ], 0.035, 0.03, { segs: 5, tint: C.red, data: iron } ); }
			B.torus( 'hard', 0, 1.9, 0, 0.5, 0.025, { tint: C.red, data: iron } );
			B.torus( 'hard', 0, 3.1, 0, 0.33, 0.022, { tint: C.red, data: iron } );
			// the topmark (a cone, point up) and the lantern's housing
			B.cyl( 'hard', 0, 3.9, 0, 0.02, 0.34, 0.55, { segs: 10, tint: C.red, data: d } );
			B.cyl( 'hard', 0, 4.45, 0, 0.09, 0.11, 0.16, { segs: 8, tint: C.iron, data: iron } );
			// under water: the mooring's first metres of chain as a tube, so that it reads from below
			B.cyl( 'hard', 0, - 5.4, 0, 0.045, 0.045, 4.6, { segs: 5, tint: C.iron, data: iron } );
			const g = meshesFrom( B, mats, { name: 'bay_far_buoy', castShadow: true } );
			const lm = new Mesh( ball, this.mats.buoy );
			lm.name = 'bay_light'; lm.castShadow = false; lm.scale.setScalar( 0.16 ); lm.position.set( 0, 4.7, 0 );
			g.add( lm );
			g.position.set( sites.buoy.x, 0, sites.buoy.z );
			this.group.add( g );
			this.far = { group: g, x: sites.buoy.x, z: sites.buoy.z, light: lm, phase: R.next() * TAU };

		}

		// ---- living light: a pool of motes
		this.trailN = 180;
		this.trail = new InstancedMesh( sphere( 4, 6 ), this.mats.glow, this.trailN );
		this.trail.name = 'bay_living_light';
		this.trail.count = 0;
		this.trail.castShadow = false;
		this.trail.receiveShadow = false;
		this.trail.frustumCulled = false;
		this.trail.instanceMatrix.setUsage( DynamicDrawUsage );
		this.trail.visible = false;
		this.group.add( this.trail );
		this.motes = []; // { x, y, z, t0, life, r }
		this._lastMote = null;
		this._rand = rand( 0x61077 );
		this.glow = 0; // 0..1: how much living light the mood has

		// ---- the mood
		this.mood = null;
		this._kept = null; // the controls as they were before a mood was set
		this._moonK = 1;
		this.group.updateMatrixWorld( true );

	}

	// ---------------------------------------------------------------- the lights of the week

	/** local lights for the lanterns and the lamp (the game's own night lights; made once the game has its light list) */
	_ensureLights() {

		const L = this.app.localLights;
		if ( ! L || this._lights ) return;
		this._lights = true;
		for ( const l of this.lanterns ) {

			l.pos = new Vector3( l.x, l.y, l.z );
			l.light = L.add( { position: l.pos, color: new Color( LIGHT.lantern[ 0 ], LIGHT.lantern[ 1 ], LIGHT.lantern[ 2 ] ), intensity: 0, range: 9, kind: 'lantern', flicker: 0.06 } ) || null;

		}

		if ( this.lampAt ) {

			this._lampPos = new Vector3( this.lampAt.x, this.lampAt.y, this.lampAt.z );
			this._lampLight = L.add( { position: this._lampPos, color: new Color( LIGHT.lamp[ 0 ], LIGHT.lamp[ 1 ], LIGHT.lamp[ 2 ] ), intensity: 0, range: 34, kind: 'lantern' } ) || null;

		}

	}

	setLit( lamp, lanterns ) {

		this.lit.lamp = !! lamp && !! this.lamp;
		this.lit.lanterns = !! lanterns;

	}

	// ---------------------------------------------------------------- the mood

	/** read the controls a mood sets, as they are now */
	_read() {

		const a = this.app, s = a.settings;
		const v = ( o ) => ( o && typeof o.value === 'number' ? o.value : null );
		return {
			hour: s.timeOfDay, exposure: s.exposure,
			clouds: a.clouds && a.clouds.coverage ? v( a.clouds.coverage ) : null,
			haze: a.haze ? v( a.haze.density ) : null, airShafts: a.haze ? v( a.haze.shafts ) : null,
			shafts: a.underwater ? v( a.underwater.shafts ) : null,
			caustics: a.caustics ? v( a.caustics.strength ) : null,
			snow: a.marineSnow ? v( a.marineSnow.opacity ) : null,
			env: v( G.envIntensity ),
			bloom: a.post && a.post.bloom && typeof a.post.bloom.strength === 'object' ? v( a.post.bloom.strength ) : null,
			swellScale: a.fft && a.fft.swell ? a.fft.swell.scale : null,
			wind: v( G.windSpeed ),
		};

	}

	/** Tidewater's own sea state by its name, through the Ocean tab's own preset (the one place that knows how) */
	_sea( name ) {

		try {

			const tab = this.app.ui && this.app.ui.ui && this.app.ui.ui.getTab ? this.app.ui.ui.getTab( 'ocean' ) : null;
			const list = tab && tab.controls ? tab.controls() : [];
			for ( const c of list ) {

				if ( ! c || ! c.presets ) continue;
				if ( typeof c.apply === 'function' ) { c.apply( name ); return true; }
				const p = c.presets.find && c.presets.find( ( q ) => q.label === name );
				if ( p && typeof p.apply === 'function' ) { p.apply(); return true; }

			}

		} catch ( e ) { console.warn( '[bay] the sea state could not be set', e ); }
		return false;

	}

	/**
	 * Make the world look like a mood (world/bay/moods.ts), or with null put back what was there.
	 * Returns what was actually set, read back from the controls: that is what `world:time` and
	 * `world:weather` are published from.
	 */
	setMood( mood ) {

		const a = this.app, s = a.settings;
		if ( ! mood ) {

			if ( this._kept ) this._write( this._kept, this._keptSea );
			this._kept = null; this.mood = null; this.glow = 0; this._moonK = 1;
			return this._read();

		}

		if ( ! this._kept ) { this._kept = this._read(); this._keptSea = this._kept.wind !== null && this._kept.wind < 5 ? 'Calm' : 'Breezy'; }
		this.mood = mood;
		this.glow = mood.glow;
		this._moonK = mood.moon;
		s.timeSpeed = 0;
		const snow = this._kept.snow !== null ? this._kept.snow * mood.snow : null;
		this._write( { hour: mood.hour, exposure: mood.exposure, clouds: mood.clouds, haze: mood.haze, airShafts: mood.airShafts, shafts: mood.shafts, caustics: mood.caustics, snow, env: mood.env, bloom: mood.bloom, swellScale: mood.swellScale }, mood.sea );
		this._hookMoon();
		return this._read();

	}

	_write( w, sea ) {

		const a = this.app, s = a.settings;
		const put = ( o, val ) => { if ( o && typeof o.value === 'number' && val !== null && val !== undefined ) o.value = val; };
		if ( sea && this._seaNow !== sea && this._sea( sea ) ) this._seaNow = sea;
		if ( w.swellScale !== null && w.swellScale !== undefined && a.fft && a.fft.swell && a.fft.swell.scale !== w.swellScale ) {

			a.fft.swell.scale = w.swellScale;
			if ( typeof a.fft.updateSpectrumUniforms === 'function' ) a.fft.updateSpectrumUniforms();

		}

		if ( w.hour !== null && w.hour !== undefined ) s.timeOfDay = w.hour;
		if ( w.exposure !== null && w.exposure !== undefined ) s.exposure = w.exposure;
		if ( a.clouds ) put( a.clouds.coverage, w.clouds );
		if ( a.haze ) { put( a.haze.density, w.haze ); put( a.haze.shafts, w.airShafts ); }
		if ( a.underwater ) put( a.underwater.shafts, w.shafts );
		if ( a.caustics ) put( a.caustics.strength, w.caustics );
		if ( a.marineSnow ) put( a.marineSnow.opacity, w.snow );
		put( G.envIntensity, w.env );
		if ( w.bloom !== null && w.bloom !== undefined && a.post && typeof a.post.setBloom === 'function' ) a.post.setBloom( w.bloom );

	}

	/** the moon's light, for a moonlit mood: the host writes the sun's (or the moon's) colour every frame, so the
	 *  multiplier is applied after it, in the host's own step (the method is wrapped on this page's app object, once) */
	_hookMoon() {

		const a = this.app;
		if ( this._moonHooked || typeof a.applyAtmosphereReadback !== 'function' ) return;
		this._moonHooked = true;
		const base = a.applyAtmosphereReadback.bind( a );
		a.applyAtmosphereReadback = () => {

			base();
			const k = this._moonK, n = G.night.value;
			// (the moon's own light, and the night sky's: under water the second is most of what there is to see by)
			if ( k !== 1 && n > 0.01 ) { const m = 1 + ( k - 1 ) * n; G.sunColor.value.multiplyScalar( m ); G.skyIrradiance.value.multiplyScalar( 1 + ( m - 1 ) * 0.9 ); }

		};

	}

	// ---------------------------------------------------------------- every frame

	/** `player`: { x, y, z, speed, kind } (the arcade's own sample); `dolphin`: true while the dolphin is the player */
	update( dt, camera, player, dolphin ) {

		this.t += dt;
		this._ensureLights();
		const t = this.t, cam = camera.position;
		const night = G.night.value;
		const waterH = this.app.cameraWaterHeight ?? 0;

		// ---- the lamp: a flash as the lantern turns, never smaller on the screen than a few pixels
		if ( this.lamp ) {

			const on = this.lit.lamp;
			if ( this.lamp.visible !== on ) this.lamp.visible = on;
			if ( on ) {

				const dx = cam.x - this.lampAt.x, dy = cam.y - this.lampAt.y, dz = cam.z - this.lampAt.z;
				const dist = Math.hypot( dx, dy, dz );
				const f = flashAt( t, Math.atan2( dx, dz ) );
				// The lantern room's own glass is 2.03 m from the tower's axis between the deck and the eave (read off
				// the model): a light inside it is not seen. So the light is the lantern itself, lit: a drum a hand wider
				// than the glass and as tall as it, which from across the bay is a point, and never smaller on the
				// screen than a few pixels (it grows with distance as a glare does).
				const far = Math.max( 0, dist - 420 ) * 0.0042;
				const rx = 2.12 + far, ry = 1.52 + far * 0.8;
				if ( Math.abs( this.lamp.scale.x - rx ) > 0.01 ) { this.lamp.scale.set( rx, ry, rx ); this.lamp.updateMatrixWorld( true ); }
				// by day it has the sky to beat; at night the exposure is up and a little is a great deal
				setGlow( this.mats.lamp, LIGHT.lamp, ( 30 - 24.5 * night ) * lampShare( night ) * ( 0.3 + 0.7 * f ) );

			}

			if ( this._lampLight ) this._lampLight.intensity = on ? 26 : 0;

		}

		// ---- the lanterns
		{

			const on = this.lit.lanterns;
			const k = on ? ( 7 - 4.6 * night ) * lampShare( night ) * ( 0.94 + 0.06 * Math.sin( t * 9.1 ) * Math.sin( t * 5.3 ) ) : 0;
			setGlow( this.mats.lantern, LIGHT.lantern, k );
			for ( const l of this.lanterns ) {

				if ( l.mesh.visible !== on ) l.mesh.visible = on;
				if ( l.light ) { l.light.intensity = on ? 4.2 : 0; if ( l.float ) l.pos.y = waterH + l.y; }

			}

		}

		// ---- the buoys ride the sea where the camera is (there is no sea height to be had elsewhere without
		// a water query, and all sixty-four are spoken for) and nod a little, each in its own time
		for ( const b of this.buoys ) {

			const near = Math.hypot( cam.x - b.x, cam.z - b.z ) < 320;
			if ( b.group.visible !== near ) b.group.visible = near;
			if ( ! near ) continue;
			b.group.position.y = waterH * 0.85 + Math.sin( t * 1.3 + b.phase ) * 0.05;
			b.group.rotation.set( Math.sin( t * 0.9 + b.phase ) * 0.07, 0, Math.cos( t * 1.1 + b.phase * 1.7 ) * 0.07 );
			b.group.updateMatrixWorld( true );

		}

		if ( this.far ) {

			const F = this.far, g = F.group;
			g.position.y = waterH * 0.8 + Math.sin( t * 0.8 + F.phase ) * 0.12;
			g.rotation.set( Math.sin( t * 0.6 + F.phase ) * 0.09, 0, Math.cos( t * 0.7 + F.phase ) * 0.09 );
			// a group flash: two short flashes every six seconds, as a mark at the edge of a chart shows
			const ph = ( t + F.phase ) % 6;
			const fl = ph < 0.35 || ( ph > 1.1 && ph < 1.45 ) ? 1 : 0.05;
			const dist = Math.hypot( cam.x - F.x, cam.y - 4.7, cam.z - F.z );
			const r = Math.max( 0.16, dist * 0.0036 ) * ( 0.55 + 0.45 * fl );
			F.light.scale.setScalar( r );
			setGlow( this.mats.buoy, LIGHT.buoy, ( 30 - 22 * night ) * lampShare( night ) * fl );
			g.updateMatrixWorld( true );

		}

		// ---- living light: woken by the dolphin's own movement, fading behind it
		this._living( dt, player, dolphin, night, camera );

	}

	_living( dt, player, dolphin, night, camera ) {

		const glow = this.glow * Math.min( 1, night * 1.4 );
		const t = this.t, M = this.motes;
		if ( glow > 0.02 && dolphin && player && player.y < - 0.25 ) {

			const L = this._lastMote;
			const moved = L ? Math.hypot( player.x - L.x, player.y - L.y, player.z - L.z ) : 1;
			// a spark every thirty centimetres swum (more of them the faster the body moves), a few thrown wide.
			// FAINT: the first setting (a mote every 15 cm, up to 7 cm across, at 5.5) was a string of lamps behind
			// the dolphin in the recorded route of 2026-12-21, and the chase camera flew through them.
			if ( moved > 0.3 ) {

				const n = Math.min( 3, Math.floor( moved / 0.3 ) );
				for ( let i = 0; i < n && M.length < this.trailN; i ++ ) {

					const R = this._rand, k = ( i + R.next() ) / n;
					const wide = R.next() < 0.18 ? 1.0 : 0.34;
					M.push( {
						x: ( L ? L.x + ( player.x - L.x ) * k : player.x ) + ( R.next() - 0.5 ) * wide,
						y: ( L ? L.y + ( player.y - L.y ) * k : player.y ) + ( R.next() - 0.5 ) * wide * 0.8,
						z: ( L ? L.z + ( player.z - L.z ) * k : player.z ) + ( R.next() - 0.5 ) * wide,
						t0: t, life: 1.1 + R.next() * 1.5, r: 0.009 + R.next() * 0.016,
					} );

				}

				this._lastMote = { x: player.x, y: player.y, z: player.z };

			}

		} else this._lastMote = null;
		// (the oldest first: they are pushed in order, so the dead are at the front)
		while ( M.length && t - M[ 0 ].t0 > M[ 0 ].life ) M.shift();
		const mesh = this.trail;
		const n = M.length;
		if ( n === 0 ) { if ( mesh.visible ) { mesh.visible = false; mesh.count = 0; } return; }
		for ( let i = 0; i < n; i ++ ) {

			const m = M[ i ], age = ( t - m.t0 ) / m.life;
			// it flares as it wakes and dies away slowly; it drifts up a little as it goes
			let k = Math.min( 1, age * 9 ) * Math.pow( 1 - age, 1.6 );
			// (nothing glows against the lens: gone within a metre and a half of the eye, whole from four)
			if ( camera ) { const c = camera.position, dc = Math.hypot( m.x - c.x, m.y - c.y, m.z - c.z ), f = Math.min( 1, Math.max( 0, ( dc - 1.5 ) / 2.5 ) ); k *= f * f * ( 3 - 2 * f ); }
			_s.setScalar( Math.max( 1e-4, m.r * k ) );
			_m.compose( _v.set( m.x, m.y + age * 0.25, m.z ), _q, _s );
			mesh.setMatrixAt( i, _m );

		}

		mesh.count = n;
		mesh.visible = true;
		mesh.instanceMatrix.clearUpdateRanges();
		mesh.instanceMatrix.addUpdateRange( 0, n * 16 );
		mesh.instanceMatrix.needsUpdate = true;
		setGlow( this.mats.glow, LIGHT.glow, 2.0 * Math.max( glow, 0.0001 ) );

	}

	/** how many motes are alight (for the harness) */
	get living() { return this.motes.length; }

}
