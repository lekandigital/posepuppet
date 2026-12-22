// BayLife — the animals that notice, and a little traffic (08 The Bay).
//
// Every animal here is one Tidewater already has, doing what its species already does in Tidewater's
// own code; what is added is where it does it and what it answers to. Nothing in vendor/ is edited.
//
//   fish that part        the vendored schools flee one point. The host gives them the camera, six
//                         metres behind the swimmer; here they are given the swimmer (Tidewater's own
//                         reef fish through their own update, the additions' site fish through
//                         additions.threat), so the school opens round the body, not behind it.
//   birds over the shoal  more of Tidewater's own terns (its Flyer and its tern behaviour: patrol a
//                         lane, hover, plunge, lift off), given a lane over the shoal the scenery
//                         placed. A bird diving offshore is how the shoal is found.
//   birds in rising air   more of Tidewater's own frigatebirds, two to a plume, circling where 05's
//                         air really rises: the plumes are read from 05's Pteranodon each few seconds
//                         (its own `air.plumeNear`), so the circle stands where the lift is at that
//                         height in that wind, and goes when the lift goes (a low sun, a night).
//                         In a build without 05 there is no such air and no such birds.
//   the humpback          Tidewater's whale swims a loop through the bay. On the days 02's calendar
//                         gives her (`current:day.whale`: the first weekend of a month) she swims
//                         it; on other days her loop is laid off the mouth of the bay instead, by the
//                         same construction as the vendored one over other points. In a build
//                         without 02 nothing says which day it is and she is left as Tidewater has her.
//   a boat far out        on most days (the kernel clock's own stream), one boat crossing beyond
//                         the far buoy: the fishing boat the wreck is, afloat. Never near a lane.
//   the pod               02 owns the pod's two dolphins (director/Swimmers.js). When 02's director
//                         offers them (arcade.current.pod), they are called alongside while the
//                         player's surge is at its second tier or above and let go when it has been
//                         below it for a few seconds. Without that there is no pod here: nothing
//                         stands in for a dolphin.

import { BufferGeometry, InstancedBufferAttribute, InstancedMesh, Vector3, Matrix4, Quaternion, Euler, CatmullRomCurve3 } from '../../../../vendor/tidewater/src/engine/index.js';
import { mulberry32 } from '../../../../vendor/tidewater/src/util/Noise.js';
import { BIRD } from '../../../../vendor/tidewater/src/world/wildlife/BirdShapes.js';
import { Flyer } from '../../../../vendor/tidewater/src/world/wildlife/Flight.js';
import { inRowingLane, inSeaplaneWater } from './sites';

const TAU = Math.PI * 2;
const _m = new Matrix4(), _q = new Quaternion(), _e = new Euler( 0, 0, 0, 'YXZ' ), _p = new Vector3(), _s = new Vector3();

/** the humpback's loop on a day that is not hers: off the mouth of the bay, (x, z) relative to the mouth's own middle */
const OFFSHORE = [ [ 95, 40 ], [ 70, 130 ], [ 10, 190 ], [ - 70, 160 ], [ - 110, 80 ], [ - 80, 10 ], [ - 10, - 10 ], [ 55, - 5 ] ];

export class BayLife {

	/** `app`: the host; `sites`: world/bay/sites.ts; `clock`: the kernel's; `emit(what, x, z)`: world:appearance */
	constructor( app, { sites, clock, emit } ) {

		this.app = app;
		this.sites = sites;
		this.emit = emit;
		this.t = 0;
		this.rng = mulberry32( 0xB1D5 );
		this.terns = [];
		this.soarers = []; // { a, plume }
		this.plumes = [];
		this._plumeT = 99;
		this._threat = new Vector3();
		this.dives = 0;
		this.pod = { on: false, since: 0, below: 0, tier: 0 };
		this.boat = null;
		this.whale = { mode: 'as it is', inshore: false };
		this._hookFish();
		this._terns();
		// (the boat is made of the sunken skiff's own model, which may still be loading: tried again each second until it is in)
		this._clock = clock;
		this._boatT = 0;
		this._boatTries = 0;
		this._boat( clock );

	}

	// ---------------------------------------------------------------- fish that part

	_hookFish() {

		const reef = this.app.reef;
		const fish = reef && reef.fish;
		if ( ! fish || typeof fish.update !== 'function' || fish._bayHooked ) return;
		fish._bayHooked = true;
		const base = fish.update.bind( fish );
		// (the host calls reef.update( dt, camera.position ), which hands the same point to its schools)
		fish.update = ( dt, at ) => base( dt, this._useThreat ? this._threat : at );

	}

	// ---------------------------------------------------------------- birds over the shoal

	_bird( kind, species ) {

		const birds = this.app.wildlife && this.app.wildlife.birds;
		if ( ! birds || ! Array.isArray( birds.agents ) ) return null;
		// (as Birds' own constructor makes one: Birds.js, `add`)
		const f = new Flyer( species, this.rng(), mulberry32( Math.floor( this.rng() * 1e9 ) ) );
		const a = { kind, f, state: 'fly', t: 0, perch: null, id: birds.agents.length, hy: 0, hp: 0, hyT: 0, hpT: 0, headT: 0, visible: true, bay: true };
		birds.agents.push( a );
		return a;

	}

	_terns() {

		const S = this.sites.shoal;
		if ( ! S ) return;
		for ( let i = 0; i < 3; i ++ ) {

			const a = this._bird( 'tern', BIRD.TERN );
			if ( ! a ) return;
			// a tern's lane runs along x: across the shoal, a little to one side of it or the other
			a.lane = { x0: S.x - 26 - i * 4, x1: S.x + 26 + i * 4, z: S.z + ( i - 1 ) * 7, y: 8.5 + i * 1.6 };
			a.f.place( a.lane.x0 + ( a.lane.x1 - a.lane.x0 ) * this.rng(), a.lane.y, a.lane.z, i % 2 ? Math.PI / 2 : - Math.PI / 2 );
			a.state = 'patrol';
			a.t = 3 + this.rng() * 7;
			this.terns.push( { a, was: 'patrol' } );

		}

	}

	// ---------------------------------------------------------------- birds in rising air

	/** 05's Pteranodon, where the build has it: its thermals and its own reading of the air */
	_soarer() {

		const crafts = ( this.app.arcadeWorld && this.app.arcadeWorld.crafts ) || [];
		const c = crafts.find( ( x ) => x && x.id === 'pteranodon' );
		return c && c.air && typeof c.air.plumeNear === 'function' && Array.isArray( c.thermals ) ? c : null;

	}

	_plumes( cam ) {

		const c = this._soarer();
		if ( ! c ) return;
		const T = this.app.terrainData;
		if ( ! this.soarers.length ) {

			// the four plumes nearest the home water (the float), two birds to each
			const near = c.thermals.slice().sort( ( p, q ) => Math.hypot( p.x - 30, p.z - 40 ) - Math.hypot( q.x - 30, q.z - 40 ) ).slice( 0, 4 );
			for ( const th of near ) for ( let k = 0; k < 2; k ++ ) {

				const a = this._bird( 'frigate', BIRD.FRIGATE );
				if ( ! a ) return;
				const base = Math.max( T.heightAt( th.x, th.z ), 0 );
				const y = base + ( th.top - base ) * ( 0.34 + 0.16 * k );
				a.state = 'soar';
				a.home = { x: th.x, z: th.z };
				a.circle = { x: th.x, y, z: th.z, r: 20 + k * 9 + this.rng() * 6, dir: k ? 1 : - 1, t: this.rng() * 100 };
				a.f.windK = 0.6;
				const ang = this.rng() * TAU;
				a.f.place( th.x + Math.cos( ang ) * 30, y, th.z + Math.sin( ang ) * 30, ang );
				this.soarers.push( { a, th, y, up: 0 } );

			}

		}

		this.plumes = [];
		for ( const s of this.soarers ) {

			// where the best of that plume is at the bird's height, in this wind, under this sun
			const p = c.air.plumeNear( s.th.x, s.y, s.th.z, s.th.id );
			const here = p && p.id === s.th.id && p.up > 0.6;
			s.up = here ? p.up : 0;
			if ( here ) { s.a.home.x = p.x; s.a.home.z = p.z; this.plumes.push( { id: s.th.id, x: +p.x.toFixed( 1 ), z: +p.z.toFixed( 1 ), y: Math.round( s.y ), up: +p.up.toFixed( 2 ) } ); }
			// no lift: it glides away seaward and does not mark a plume that is not there
			else { s.a.home.x = s.th.x + 500; s.a.home.z = s.th.z + 900; }

		}

		void cam;

	}

	// ---------------------------------------------------------------- the humpback

	/** `inshore`: true on her days (the vendored loop through the bay), false on the others (a loop off the mouth), null to leave her as she is */
	setWhaleDay( inshore ) {

		const whale = this.app.whale, b = whale && whale.brain;
		if ( ! b || inshore === null || inshore === undefined ) return;
		if ( ! this._whaleHome ) this._whaleHome = { length: b.length, rN: b.rN, rPos: b.rPos, rYaw: b.rYaw, yawWrap: b.yawWrap, curve: b.curve };
		const want = inshore ? 'inshore' : 'offshore';
		if ( this.whale.mode === want ) return;
		if ( inshore ) Object.assign( b, this._whaleHome );
		else {

			const route = this._offshoreRoute();
			if ( ! route ) { this.whale.mode = 'as it is'; return; } // this world has no such water: she keeps the loop she has
			Object.assign( b, route );

		}

		this.whale.mode = want;
		this.whale.inshore = !! inshore;
		// (put on her new loop as her constructor puts her on the first, with the run-in behind her)
		try { b._place( 0 ); if ( Array.isArray( b.history ) ) b.history.length = 0; for ( let i = 60; i >= 0; i -- ) b._record( - i * 0.4 ); } catch ( e ) { console.warn( '[bay] the humpback could not be put on her loop', e ); }

	}

	/** her loop off the mouth, built as WhaleBrain._buildRoute builds the vendored one (a closed centripetal curve, an arc-length table every 0.25 m) */
	_offshoreRoute() {

		const T = this.app.terrainData;
		const half = ( T.size || 2048 ) / 2 - 60;
		// the mouth's middle: the deepest water on the bay's axis 250 to 360 m out
		let mx = 10, mz = 300, deep = 0;
		for ( let z = 250; z <= 360; z += 10 ) for ( let x = - 40; x <= 60; x += 10 ) { const d = - T.heightAt( x, z ); if ( d > deep ) { deep = d; mx = x; mz = z; } }
		const pts = OFFSHORE.map( ( [ dx, dz ] ) => new Vector3( mx + dx, 0, mz + 20 + dz ) );
		// she needs the water the vendored loop has (8.8 m at least everywhere on it)
		for ( const p of pts ) if ( Math.abs( p.x ) > half || Math.abs( p.z ) > half || - T.heightAt( p.x, p.z ) < 9.5 ) return null;
		const curve = new CatmullRomCurve3( pts, true, 'centripetal', 0.5 );
		curve.arcLengthDivisions = 4000;
		const length = curve.getLength();
		const n = Math.ceil( length / 0.25 );
		const rPos = new Float64Array( ( n + 1 ) * 2 ), rYaw = new Float64Array( n + 1 );
		const p = new Vector3(), tg = new Vector3();
		let prevYaw = 0;
		for ( let i = 0; i <= n; i ++ ) {

			const u = i / n;
			curve.getPointAt( u, p );
			curve.getTangentAt( u, tg );
			if ( - T.heightAt( p.x, p.z ) < 8.8 ) return null;
			rPos[ i * 2 ] = p.x; rPos[ i * 2 + 1 ] = p.z;
			let yaw = Math.atan2( tg.x, tg.z );
			if ( i > 0 ) yaw = prevYaw + Math.atan2( Math.sin( yaw - prevYaw ), Math.cos( yaw - prevYaw ) );
			rYaw[ i ] = prevYaw = yaw;

		}

		return { length, rN: n, rPos, rYaw, yawWrap: rYaw[ n ] - rYaw[ 0 ], curve };

	}

	// ---------------------------------------------------------------- a boat far out

	_boat( clock ) {

		const app = this.app, T = app.terrainData;
		if ( ! clock || this._boatDone ) return;
		const model = app.additions && app.additions.models && app.additions.models.get( 'wreck_boat' );
		if ( ! model || ! model.ready || ! model.lods || ! model.lods.length ) return; // not in yet: update() asks again
		this._boatDone = true;
		// most days, not every day; where and which way, from the day
		const r = clock.stream( 'traffic' );
		if ( r() > 0.72 ) { this.boatDay = false; return; }
		this.boatDay = true;
		const half = ( T.size || 2048 ) / 2 - 90;
		const far = this.sites.buoy ? this.sites.buoy.z + 250 + r() * 120 : 760 + r() * 120;
		const z = Math.min( far, half );
		const x0 = - 520, x1 = 520;
		// deep water all along her line, and clear of every lane (the scull's ends at z 570, the seaplanes' water at the mouth)
		for ( let x = x0; x <= x1; x += 130 ) if ( - T.heightAt( x, z ) < 12 || inRowingLane( x, z ) || inSeaplaneWater( x, z ) ) return;
		// the model's coarsest level, drawn as one instance of its own material (as ModelInstances draws it)
		const L = model.lods[ model.lods.length - 1 ];
		this.boat = { meshes: [], x: x0 + ( x1 - x0 ) * r(), z, dir: r() < 0.5 ? 1 : - 1, x0, x1, speed: 2.2 + r() * 0.8, yaw: 0, scale: 1.55, said: false };
		for ( const prim of L.prims ) {

			const geo = new BufferGeometry();
			for ( const name of [ 'position', 'normal', 'uv' ] ) if ( prim.geometry.getAttribute( name ) ) geo.setAttribute( name, prim.geometry.getAttribute( name ) );
			geo.setIndex( prim.geometry.index );
			geo.boundingSphere = prim.geometry.boundingSphere;
			// (fade 1, not outgoing: wholly drawn; no algae film: its random is 0)
			geo.setAttribute( 'iData', new InstancedBufferAttribute( new Float32Array( [ 1, 0, 0.5, 0 ] ), 4 ) );
			const mesh = new InstancedMesh( geo, prim.material, 1 );
			mesh.name = 'bay_boat_far_out';
			mesh.count = 1;
			mesh.castShadow = false;
			mesh.receiveShadow = true;
			mesh.frustumCulled = false;
			mesh.staticVelocity = false;
			app.scene.add( mesh );
			this.boat.meshes.push( mesh );

		}

		this.boat.yaw = this.boat.dir > 0 ? Math.PI / 2 : - Math.PI / 2;

	}

	_boatStep( dt, cam ) {

		if ( ! this._boatDone && this._boatTries < 90 ) { this._boatT += dt; if ( this._boatT > 1 ) { this._boatT = 0; this._boatTries ++; this._boat( this._clock ); } }
		const B = this.boat;
		if ( ! B ) return;
		// to and fro along her line, coming about wide at each end
		if ( B.x > B.x1 ) B.dir = - 1; else if ( B.x < B.x0 ) B.dir = 1;
		const want = B.dir > 0 ? Math.PI / 2 : - Math.PI / 2;
		const d = Math.atan2( Math.sin( want - B.yaw ), Math.cos( want - B.yaw ) );
		B.yaw += Math.max( - 0.12 * dt, Math.min( 0.12 * dt, d ) );
		B.x += Math.sin( B.yaw ) * B.speed * dt;
		B.z += Math.cos( B.yaw ) * B.speed * dt * 0.4;
		const t = this.t;
		// she sits to her marks and works in the swell a little (there is no sea height to read out there)
		_e.set( Math.sin( t * 0.7 ) * 0.035, B.yaw, Math.sin( t * 0.53 + 1 ) * 0.06 );
		_q.setFromEuler( _e );
		_m.compose( _p.set( B.x, - 0.55 + Math.sin( t * 0.6 ) * 0.12, B.z ), _q, _s.setScalar( B.scale ) );
		for ( const m of B.meshes ) { m.setMatrixAt( 0, _m ); m.instanceMatrix.needsUpdate = true; }
		if ( ! B.said && Math.hypot( cam.x - B.x, cam.z - B.z ) < 900 ) { B.said = true; this.emit( 'boat', B.x, B.z ); }

	}

	// ---------------------------------------------------------------- the pod

	/** the surge's tier, as 01 publishes it (surge:tier) */
	setTier( tier ) {

		this.pod.tier = tier;

	}

	_pod( dt, player, dolphin ) {

		const P = this.pod;
		const cur = this.app.arcade && this.app.arcade.current;
		const comps = cur && Array.isArray( cur.pod ) ? cur.pod : null;
		// (an event of 02's has them: they are its, and are not called away)
		const free = comps && ( typeof cur.podFree !== 'function' || cur.podFree() || P.on );
		const up = dolphin && P.tier >= 2;
		if ( up ) P.below = 0; else P.below += dt;
		const want = !! free && ( up || ( P.on && P.below < 4.5 ) );
		if ( want && ! P.on ) { P.on = true; P.since = this.t; this.emit( 'pod', player.x, player.z ); }
		else if ( ! want && P.on ) { P.on = false; if ( comps ) for ( const c of comps ) c.release(); this.emit( 'pod-leaves', player.x, player.z ); }
		if ( ! P.on || ! comps ) return;
		// alongside: one on each bow, a little ahead, at the swimmer's own pace and depth
		const yaw = player.yaw ?? 0, fx = Math.sin( yaw ), fz = Math.cos( yaw ), sx = Math.cos( yaw ), sz = - Math.sin( yaw );
		const depth = Math.min( 6, Math.max( 1.2, - player.y + 0.2 ) );
		comps.forEach( ( c, i ) => {

			// (ahead of the swimmer, not behind: the camera is behind, and a companion on the quarter was half out of
			// the picture at its edge: seen in the page, 2026-12-21)
			const side = i % 2 ? - 1 : 1, off = 3.0 + 1.3 * Math.floor( i / 2 ), ahead = 1.8 + i * 0.9;
			c.station( player.x + sx * side * off + fx * ahead, player.z + sz * side * off + fz * ahead, yaw, Math.max( player.speed, 3 ), depth );

		} );

	}

	// ---------------------------------------------------------------- every frame

	/** `player`: the arcade's own sample ({ x, y, z, speed, kind, yaw? }); `dolphin`: true while the dolphin is the player */
	update( dt, camera, player, dolphin ) {

		this.t += dt;
		const cam = camera.position;
		// ---- the point the fish flee: the swimmer while the dolphin is the player, else the camera as before
		this._useThreat = !! ( dolphin && player );
		if ( this._useThreat ) this._threat.set( player.x, player.y, player.z );
		if ( this.app.additions ) this.app.additions.threat = this._useThreat ? this._threat : null;

		// ---- the terns: a plunge is said once, where it happened
		for ( const k of this.terns ) {

			const st = k.a.state;
			if ( st !== k.was ) { if ( st === 'dive' ) { this.dives ++; this.emit( 'birds-diving', k.a.f.x, k.a.f.z ); } k.was = st; }

		}

		// ---- the plumes, read again every three seconds (the wind and the sun move them)
		this._plumeT += dt;
		if ( this._plumeT > 3 ) { this._plumeT = 0; this._plumes( cam ); }

		// ---- the humpback: said once each time she comes into the bay on a day that is hers
		const wb = this.app.whale && this.app.whale.brain;
		if ( wb && wb.position && this.whale.inshore ) {

			const inBay = wb.position.z < 240 && Math.abs( wb.position.x ) < 150;
			if ( inBay && ! this._whaleIn ) this.emit( 'humpback', wb.position.x, wb.position.z );
			this._whaleIn = inBay;

		}

		this._boatStep( dt, cam );
		if ( player ) this._pod( dt, player, dolphin );

	}

	/** for the harness (small) */
	state() {

		const B = this.boat;
		return {
			terns: this.terns.map( ( k ) => k.a.state ), dives: this.dives,
			soarers: this.soarers.length, plumes: this.plumes,
			whale: this.whale.mode, pod: this.pod.on, tier: this.pod.tier,
			boat: B ? [ Math.round( B.x ), Math.round( B.z ) ] : null,
			// (true: a day with a boat; false: a day without; null: her model is not in yet)
			boatDay: this.boatDay ?? null,
			fishAt: this._useThreat ? 'swimmer' : 'camera',
		};

	}

}

