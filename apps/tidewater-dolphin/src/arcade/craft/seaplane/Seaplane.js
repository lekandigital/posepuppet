// Seaplanes — the three Schneider Trophy racers of the flight-playground demo (its own "ChatGPT"
// versions of the Macchi M.33, the Supermarine S.6B and the Macchi-Castoldi M.C.72), lying at the
// float, flown off the water and brought back to it.
//
// The models are that demo's files, unchanged, and are prepared here exactly as its
// prepareSeaplane() prepares them (src/aircraft-rigs.js in that repository):
//   · the blur and disc meshes of the propellers are left out; the real blades turn
//   · the propellers turn on the file's own "spin" animation (the M.C.72's two in opposite
//     directions, the M.33's dynamo windmill with its propeller), at a rate that follows the throttle
//   · ailerons move ±16°, elevators ±12°, the rudder ±10°, about the same axes
//   · materials get the demo's corrections (EngineModel `repair`)
// Two things are adapted to this world: the aircraft are drawn at their true size (the demo scales
// every aircraft to a 12-unit span for its hangar), and they sit in real water.
//
// The flying is ./FlightPhysics.ts: each aircraft's own weight, wing, power and drag, with the
// demo's handling (the stick asks for a bank and a climb; letting go levels her) kept as a flying
// aid over the physical aircraft.
//
// Craft frame (as Tidewater's boats): +z bow, +x port, y up from the waterline at rest.
// Model frame (glTF): nose −x, +y up, +z port: turned a quarter turn about y.

import { SPRAY } from '../../../../vendor/tidewater/src/fx/Spray.js';
import { Group, Vector3, setPose } from '../../world/kit.js';
import { EngineModel } from './EngineModel.js';
import { AIRFRAMES, aero, flightState, flightStep, assist, ALIGHT_MAX } from './FlightPhysics';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const sstep = ( a, b, x ) => { const t = clamp( ( x - a ) / ( b - a ), 0, 1 ); return t * t * ( 3 - 2 * t ); };
const DEG = Math.PI / 180;
const _v = new Vector3(), _w = new Vector3(), _p = new Vector3();
const AXIS_Z = new Vector3( 0, 0, 1 ), AXIS_Y = new Vector3( 0, 1, 0 );

// the demo's control travel, degrees (prepareSeaplane)
const TRAVEL = { aileron: 16, elevator: 12, rudder: 10 };

// Per aircraft, in the craft frame. `keel` is the lowest point of the hull or floats in the model
// (measured on the mesh); `draft` is how deep that sits at rest [E: from the weight and the size of
// the floats]; `floats` are the points that throw spray (the steps), `tail` the aft extent,
// `tip` the half span.
const SPECS = {
	m33: { file: 'm33.glb', keel: - 1.33, draft: 0.45, floats: [ [ 0, 0.5 ] ], tail: - 3.7, tip: 4.95, eye: 1.5, boardSpan: 1,
		line: 'Flying boat, 1925. Curtiss D-12 of 507 hp, 1,255 kg (historical). Lifts off near 155 km/h, about 346 flat out (computed here).' },
	s6b: { file: 's6b.glb', keel: - 1.79, draft: 0.5, floats: [ [ 1.2, 0.6 ], [ - 1.2, 0.6 ] ], tail: - 3.6, tip: 4.56, eye: 1.9, boardSpan: 2.5,
		line: 'Winner of the Trophy outright, 1931. Rolls-Royce R of 2,350 hp, 2,760 kg (historical). Lifts off near 245 km/h, about 630 flat out (computed here). Swings left as the power comes on: lean right.' },
	mc72: { file: 'mc72.glb', keel: - 1.64, draft: 0.52, floats: [ [ 1.37, 0.9 ], [ - 1.37, 0.9 ] ], tail: - 3.9, tip: 4.73, eye: 1.9, boardSpan: 2.5,
		line: 'Fastest piston seaplane ever, 709 km/h in 1934. Fiat AS.6, two propellers turning opposite ways, 2,907 kg (historical). Lifts off near 240 km/h (computed here). Runs straight.' },
};

export class Seaplane {

	constructor( id, world ) {

		const S = this.spec = SPECS[ id ];
		const a = this.a = AIRFRAMES[ id ];
		this.A = aero( a );
		this.id = id;
		this.name = a.name;
		this.kind = 'fly';
		this.world = world;
		this.boardRadius = 7;
		this.boardSpan = S.boardSpan; // half the length of the dock-side float
		this.homeRadius = 34;
		this.boardText = 'Board the ' + a.name;
		this.leaveText = 'Make fast and step off';
		this.ride = S.draft * 0.85; // how far she rises on her floats when planing

		this.root = new Group();
		this.root.name = 'arcade_' + id;
		this.holder = new Group();
		this.holder.rotation.y = Math.PI / 2;
		this.holder.position.y = - S.keel - S.draft;
		this.root.add( this.holder );
		this.model = new EngineModel( 'arcade_' + id );
		this.surfaces = { left: [], right: [], elevator: [], rudder: [] };

		this.s = flightState();
		this.ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0, turnG: 1.6 };
		this.stick = { x: 0, y: 0, lever: 0 };
		this.env = { wind: { x: 0, z: 0 }, waterH: 0, groundH: - 50, floatDrop: S.draft };
		this.float = { y: 0, vy: 0, pitch: 0, roll: 0 };
		this.shown = { aileron: 0, elevator: 0, rudder: 0 };
		this.spinT = 0;
		this.spinRate = 0;
		this.acc = 0;
		this.speed = 0;
		this.height = 0;
		this.wreck = 0; // seconds left of a mishap (then she is back on her mooring)
		this.aground = false;
		this.view = 0; // 0 chase, 1 close
		this.aboardT = 0;
		this.stats = { flights: 0, alightings: 0, firm: 0, mishaps: 0, topKmh: 0, topM: 0 };
		this.moor();
		world.scene.add( this.root );

	}

	// the demo's preparation of the model (see the header)
	async load( base ) {

		const m = this.model;
		await m.load( base + this.spec.file, { repair: true, hideMeshes: /propblur|propdisc/i } );
		this.holder.add( m.root );
		for ( const name of Object.keys( m.nodes ) ) {

			if ( ! name.startsWith( 'pivot_' ) ) continue;
			const o = m.nodes[ name ];
			if ( /aileronG/.test( name ) ) this.surfaces.left.push( o );
			if ( /aileronD/.test( name ) ) this.surfaces.right.push( o );
			if ( /profondeur/.test( name ) ) this.surfaces.elevator.push( o );
			if ( /direction/.test( name ) ) this.surfaces.rudder.push( o );

		}

		m.pose( 'spin', 0 );
		this.root.updateMatrixWorld( true );
		return this;

	}

	get berth() { return this.world.berths[ this.id ]; }

	moor() {

		const b = this.berth;
		this.s = flightState( b.x, b.z, b.psi, 0 );
		this.stick.x = this.stick.y = this.stick.lever = 0;
		this.acc = 0;
		this.wreck = 0;

	}

	enter() { this.aboardT = 0; this.view = 0; }

	// Step onto the dock-facing float beside the aircraft, following her heading as she moves.
	boardAt( out ) {

		const s = this.s, side = this.berth.boardSide;
		return out.set( s.x + Math.cos( s.chi ) * side, this.float.y, s.z - Math.sin( s.chi ) * side );

	}

	help() {

		return { title: 'Your body, flying the ' + this.name, lines: [
			{ move: 'Spread your arms', does: 'Opens the throttle. Drop them and it stays where you left it.' },
			{ move: 'Sit down low', does: 'Closes the throttle.' },
			{ move: 'Lean sideways', does: 'On the water it steers. In the air it banks, and she turns.' },
			{ move: 'Lean back', does: 'Stick back: lifts her off the water, then climbs. Lean forward to come down.' },
			{ move: 'Stand straight', does: 'Wings level, level flight. Near the water with the throttle closed she settles on by herself.' },
			{ move: 'Keys', does: 'E / Q throttle · Shift full power · W climb · S descend · A / D turn · C view · R back to the mooring' },
			{ move: this.name, does: this.spec.line },
		] };

	}

	// ------------------------------------------------------------------ what the player is asking for

	readStick( ctx, dt ) {

		const k = ctx.keys, st = this.stick;
		const kb = k.down( 'KeyW' ) || k.down( 'KeyS' ) || k.down( 'KeyA' ) || k.down( 'KeyD' ) || k.down( 'KeyE' ) || k.down( 'KeyQ' )
			|| k.down( 'ArrowUp' ) || k.down( 'ArrowDown' ) || k.down( 'ArrowLeft' ) || k.down( 'ArrowRight' ) || k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' );
		if ( kb ) ctx.keyboardUntil = ctx.now + 1.5;
		const sig = ctx.signal;
		let x = 0, y = 0;
		if ( sig && ctx.now > ( ctx.keyboardUntil ?? 0 ) ) {

			const ax = sig.axes;
			const dead = ( v, d ) => Math.abs( v ) < d ? 0 : ( v - Math.sign( v ) * d ) / ( 1 - d );
			x = clamp( dead( ax.leanX * 1.5, 0.1 ), - 1, 1 );
			y = clamp( - dead( ax.leanY * 1.6, 0.12 ), - 1, 1 ); // lean back = stick back
			// the throttle is a lever: arms spread push it open, sitting low pulls it closed, otherwise it stays.
			// (Both arms up is the gesture for stepping aboard and off, so that is not the throttle.)
			if ( this.aboardT > 2 ) {

				if ( ax.crouch > 0.45 ) st.lever -= 0.6 * dt;
				else if ( ax.armsOut > 0.55 && ax.armsRaised < 0.45 ) st.lever += 0.4 * dt;

			}

			ctx.source = 'body';

		} else {

			x = ( k.down( 'KeyD' ) || k.down( 'ArrowRight' ) ? 1 : 0 ) - ( k.down( 'KeyA' ) || k.down( 'ArrowLeft' ) ? 1 : 0 );
			y = ( k.down( 'KeyW' ) || k.down( 'ArrowUp' ) ? 1 : 0 ) - ( k.down( 'KeyS' ) || k.down( 'ArrowDown' ) ? 1 : 0 );
			st.lever += ( ( k.down( 'KeyE' ) ? 1 : 0 ) - ( k.down( 'KeyQ' ) ? 1 : 0 ) ) * 0.45 * dt;
			if ( k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' ) ) st.lever += 1.2 * dt; // full power, held
			ctx.source = 'keyboard';

		}

		st.lever = clamp( st.lever, 0, 1 );
		// a hand on the stick, not a switch: the stick moves over a fraction of a second
		const kx = 1 - Math.exp( - dt * 6 ), ky = 1 - Math.exp( - dt * 5 );
		st.x += ( x - st.x ) * kx;
		st.y += ( y - st.y ) * ky;
		if ( k.hit && k.hit( 'KeyC' ) ) this.view = ( this.view + 1 ) % 2;
		if ( k.hit && k.hit( 'KeyR' ) ) { this.moor(); ctx.events.push( { type: 'flight', what: 'reset', craft: this.id, say: 'Back on her mooring' } ); }

	}

	// ------------------------------------------------------------------ per frame

	update( dt, ctx, active ) {

		const S = this.spec, a = this.a, A = this.A;
		let s = this.s;
		const w = ctx.water( this );
		const ground = ctx.terrain( s.x, s.z );
		const env = this.env;
		env.wind.x = ctx.wind.x; env.wind.z = ctx.wind.z;
		env.waterH = w.h + this.ride;
		env.groundH = ground;
		const surface = Math.max( env.waterH, ground + S.draft );

		if ( active && this.wreck > 0 ) {

			// a mishap: she lies where she stopped for a moment, then the launch has her back on her mooring
			this.wreck -= dt;
			if ( this.wreck <= 0 ) { this.moor(); s = this.s; ctx.events.push( { type: 'flight', what: 'towed', craft: this.id, say: 'Towed back to her mooring' } ); }

		} else if ( active ) {

			this.aboardT += dt;
			this.readStick( ctx, dt );
			s = this.s;
			const px = s.x, pz = s.z, was = s.mode;
			this.acc += Math.min( dt, 0.1 );
			const h = 1 / 120;
			while ( this.acc >= h && this.wreck <= 0 ) {

				assist( a, s, this.stick, s.y - surface, this.ctl );
				flightStep( a, s, this.ctl, env, h );
				this.acc -= h;
				if ( s.events.length ) for ( const e of s.events.splice( 0 ) ) this.onEvent( e, ctx, was );

			}

			if ( this.wreck <= 0 ) this.obstacles( ctx, px, pz, w );
			if ( s.mode === 'air' ) {

				this.stats.topKmh = Math.max( this.stats.topKmh, s.airspeed * 3.6 );
				this.stats.topM = Math.max( this.stats.topM, s.y - w.h );

			}

		} else {

			// lying at the mooring: held by her lines, engine stopped
			const b = this.berth;
			s.mode = 'water';
			s.x += ( b.x - s.x ) * Math.min( 1, dt * 2 );
			s.z += ( b.z - s.z ) * Math.min( 1, dt * 2 );
			s.chi = b.psi; s.v = 0; s.gamma = 0; s.phi = 0; s.engine = false; s.power = 0; s.startT = 0;
			s.alpha = 3 * DEG; s.pitchAttitude = 3 * DEG; s.airspeed = 0; s.lift = 0; s.vs = 0;
			this.stick.lever = 0;

		}

		this.speed = s.mode === 'air' ? s.groundSpeed : s.v;
		this.height = Math.max( 0, s.y - surface );

		// ---- where she is drawn
		const f = this.float;
		const fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
		let pitch, roll;
		if ( s.mode === 'air' && this.wreck <= 0 ) {

			f.y = s.y; f.vy = 0;
			pitch = s.pitchAttitude - 2 * DEG; // the wing is set at about 2° on the fuselage [E]
			roll = s.phi;

		} else {

			// on the water: heave follows the sea under her (a damped spring); she rises on her floats as
			// they start to plane; at rest she rocks with the waves, on the step she skims over them
			const up = sstep( 0.35, 1.0, s.v / ( 0.38 * 1.08 * A.stall ) );
			const tgt = w.h + this.ride * up - ( this.wreck > 0 ? 0.5 : 0 );
			const om = 3.4, z = 0.7, sub = Math.min( dt, 1 / 30 );
			f.vy += ( om * om * ( tgt - f.y ) - 2 * z * om * f.vy ) * sub; f.y += f.vy * sub;
			if ( ! Number.isFinite( f.y ) ) { f.y = tgt; f.vy = 0; }
			const ny = Math.max( w.ny, 0.3 ), rock = 0.55 * ( 1 - 0.8 * up );
			const slopeF = - ( w.nx * fx + w.nz * fz ) / ny, slopeR = - ( w.nx * - fz + w.nz * fx ) / ny;
			pitch = s.pitchAttitude - 1.5 * DEG + Math.atan( slopeF ) * rock - ( this.wreck > 0 ? 22 * DEG : 0 );
			roll = s.phi + Math.atan( slopeR ) * rock + ( this.wreck > 0 ? 14 * DEG : 0 );

		}

		const ka = 1 - Math.exp( - dt * 9 );
		f.pitch += ( pitch - f.pitch ) * ka;
		f.roll += ( roll - f.roll ) * ka;
		setPose( this.root, s.x, f.y, s.z, s.chi, f.pitch, - f.roll ); // (setPose rolls port-down for +)

		// ---- propellers: the model's own animation; two turns a second of clip time at full throttle × 2, as the demo plays it
		const want = s.engine ? 0.3 + 1.7 * s.power : s.startT > 0 ? 0.22 : 0;
		this.spinRate += ( want - this.spinRate ) * ( 1 - Math.exp( - dt / ( want > this.spinRate ? 0.5 : 1.6 ) ) );
		this.spinT += dt * this.spinRate;
		this.model.pose( 'spin', this.spinT );

		// ---- control surfaces, through the demo's travel
		const sh = this.shown, kc = 1 - Math.exp( - dt * 9 ), c = this.ctl;
		const live = active && this.wreck <= 0;
		sh.aileron += ( ( live ? - clamp( this.stick.x, - 1, 1 ) : 0 ) - sh.aileron ) * kc; // demo sign: + = roll left
		sh.elevator += ( ( live ? clamp( s.mode === 'air' ? c.pitch * 1.6 + this.stick.y * 0.25 : this.stick.y, - 1, 1 ) : 0 ) - sh.elevator ) * kc;
		sh.rudder += ( ( live ? - clamp( this.stick.x, - 1, 1 ) : 0 ) - sh.rudder ) * kc; // demo sign: + = left
		for ( const o of this.surfaces.left ) o.quaternion.setFromAxisAngle( AXIS_Z, sh.aileron * TRAVEL.aileron * DEG );
		for ( const o of this.surfaces.right ) o.quaternion.setFromAxisAngle( AXIS_Z, - sh.aileron * TRAVEL.aileron * DEG );
		for ( const o of this.surfaces.elevator ) o.quaternion.setFromAxisAngle( AXIS_Z, sh.elevator * TRAVEL.elevator * DEG );
		for ( const o of this.surfaces.rudder ) o.quaternion.setFromAxisAngle( AXIS_Y, - sh.rudder * TRAVEL.rudder * DEG );
		this.root.updateMatrixWorld( true );

		if ( live && s.mode === 'water' ) this.spray( ctx, dt, w );

	}

	onEvent( e, ctx, was ) {

		const s = this.s;
		if ( e === 'unstick' ) { this.stats.flights ++; ctx.events.push( { type: 'flight', what: 'airborne', craft: this.id } ); }
		else if ( e === 'touchdown' || e === 'touchdown-hard' ) {

			if ( e === 'touchdown' ) this.stats.alightings ++; else this.stats.firm ++;
			this.burst( ctx, e === 'touchdown' ? 1 : 2 );
			ctx.events.push( { type: 'flight', what: e === 'touchdown' ? 'alighted' : 'alighted-hard', craft: this.id, kmh: Math.round( s.v * 3.6 ), say: e === 'touchdown' ? 'Down. A clean alighting' : 'Down, hard' } );

		} else if ( e.startsWith( 'crash' ) ) this.mishap( ctx, e === 'crash-water' ? 'She went in' : 'She hit the shore' );
		else ctx.events.push( { type: 'flight', what: e, craft: this.id, say: e === 'starter' ? 'Starting' : null } );

	}

	mishap( ctx, say ) {

		const s = this.s;
		if ( this.wreck > 0 ) return;
		this.stats.mishaps ++;
		this.burst( ctx, 4 );
		s.mode = 'water'; s.v = 0; s.gamma = 0; s.p = 0; s.engine = false; s.power = 0; s.startT = 0; s.vs = 0;
		this.stick.lever = 0;
		this.wreck = 2.6;
		ctx.events.push( { type: 'flight', what: 'mishap', craft: this.id, say } );

	}

	// the shore, the shallows and solid things. On the water at taxi speed she is stopped or slides
	// along; at speed, or in the air, hitting something is a mishap.
	obstacles( ctx, px, pz, w ) {

		const S = this.spec, s = this.s;
		if ( s.mode === 'water' ) {

			const depth = w.h - ctx.terrain( s.x, s.z );
			if ( depth < S.draft + 0.12 ) {

				if ( s.v > 14 ) return this.mishap( ctx, 'She ran ashore' );
				s.x = px; s.z = pz; s.v = 0;
				this.aground = true;
				return;

			}

			this.aground = false;

		}

		const fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
		const air = s.mode === 'air';
		for ( const along of [ 2.6, - 1.4 ] ) {

			_v.set( s.x + fx * along, air ? s.y - 0.4 : 0.3, s.z + fz * along );
			_w.copy( _v );
			ctx.colliders.resolveCapsule( _v, 1.5, 1.4 );
			const dx = _v.x - _w.x, dz = _v.z - _w.z, dl = Math.hypot( dx, dz );
			if ( dl < 1e-4 ) continue;
			if ( air || s.v > 14 ) return this.mishap( ctx, 'She hit something solid' );
			s.x += dx; s.z += dz;
			if ( ( dx * fx + dz * fz ) * Math.sign( s.v || 1 ) < 0 ) s.v *= 0.2;

		}

	}

	// ---- water thrown by the floats: more with speed, less as the wing takes the weight
	spray( ctx, dt, w ) {

		if ( ! ctx.spray ) return;
		const s = this.s, S = this.spec;
		if ( s.v < 2.5 ) return;
		const load = clamp( s.waterLoad / this.A.W, 0.08, 1 );
		const fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
		const k = clamp( s.v / 30, 0.1, 1 ) * load;
		for ( const [ px, pz ] of S.floats ) {

			_p.set( px, 0, pz );
			this.root.localToWorld( _p );
			_p.y = w.h + 0.05;
			const out = px === 0 ? 0 : Math.sign( px );
			for ( const side of px === 0 ? [ - 1, 1 ] : [ out ] ) {

				// thrown out and back from the step, carried along with the float
				_w.set( fx * s.v * 0.55 + fz * side * ( 2 + 4 * k ), 1.6 + 4.5 * k, fz * s.v * 0.55 - fx * side * ( 2 + 4 * k ) );
				ctx.spray.emit( _p, _w, Math.round( 3 + 12 * k ), 0.03, SPRAY.SPRAY, { spread: 0.8, jitter: 0.35, life: 1.1 } );

			}

			if ( k > 0.3 ) ctx.spray.emit( _p, _w.set( fx * s.v * 0.3, 1.2, fz * s.v * 0.3 ), Math.round( 4 * k ), 0.08, SPRAY.MIST, { spread: 1, jitter: 0.5, life: 1.6 } );

		}

	}

	burst( ctx, k ) {

		if ( ! ctx.spray ) return;
		const s = this.s, w = ctx.water( this );
		const fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
		for ( const [ px, pz ] of this.spec.floats ) {

			_p.set( px, 0, pz + 0.8 );
			this.root.localToWorld( _p );
			_p.y = w.h + 0.05;
			_w.set( fx * s.v * 0.5, 2.5 + 1.2 * k, fz * s.v * 0.5 );
			ctx.spray.emit( _p, _w, 40 * k, 0.035, SPRAY.SPRAY, { spread: 1.4, jitter: 0.6, life: 1.4 } );
			ctx.spray.emit( _p, _w, 12 * k, 0.09, SPRAY.MIST, { spread: 1.2, jitter: 0.6, life: 2 } );

		}

	}

	// ------------------------------------------------------------------ for the fleet

	pose() { return { x: this.s.x, y: this.float.y, z: this.s.z, psi: this.s.chi }; }

	velocity( out ) {

		const s = this.s, fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
		if ( s.mode === 'air' ) { const cg = Math.cos( s.gamma ); return out.set( fx * cg * s.v + this.env.wind.x, s.vs, fz * cg * s.v + this.env.wind.z ); }
		return out.set( fx * s.v, 0, fz * s.v );

	}

	// chase view, in the demo's proportions (29 back, 9 up, looking 30 ahead of a 12-unit aircraft) at true size
	camera() {

		const s = this.s, air = s.mode === 'air' ? 1 : sstep( 8, 40, s.v );
		const close = this.view === 1;
		return {
			dist: close ? 11 : 15 + 8 * air, height: close ? 3.2 : 4.6 + 2.4 * air, lookAhead: close ? 12 : 24,
			lookUp: this.spec.eye * 0.5 + ( s.mode === 'air' ? clamp( s.pitchAttitude, - 0.4, 0.4 ) * 14 : 0 ), stiff: 3.2, follow: 5,
		};

	}

	sample() { return { kind: 'fly', x: this.s.x, y: this.float.y, z: this.s.z, speed: this.speed, working: false }; }

	gauges() {

		const s = this.s;
		return { speedKnots: ( s.mode === 'air' ? s.airspeed : s.v ) * 1.94384, throttle: this.stick.lever, rpm: clamp( s.power, 0, 1 ), heading: ( ( Math.atan2( Math.sin( s.chi ), - Math.cos( s.chi ) ) * 180 / Math.PI ) + 360 ) % 360 };

	}

	readout() {

		const s = this.s, kmh = Math.round( ( s.mode === 'air' ? s.airspeed : s.v ) * 3.6 );
		const power = Math.round( this.stick.lever * 100 ) + ' %';
		if ( s.mode === 'air' ) return [
			[ 'airspeed', kmh + ' km/h' ],
			[ 'height', Math.round( this.height ) + ' m' ],
			[ 'climb', ( s.vs >= 0 ? '+' : '−' ) + Math.abs( s.vs ).toFixed( 1 ) + ' m/s' ],
			[ 'throttle', power ],
		];
		const head = - ( this.env.wind.x * Math.sin( s.chi ) + this.env.wind.z * Math.cos( s.chi ) );
		return [
			[ 'speed', kmh + ' km/h' ],
			[ 'lift-off', Math.round( this.A.stall * 1.3 * 3.6 ) + ' km/h' ],
			[ 'wind', Math.abs( head ) < 0.5 ? 'calm' : ( head > 0 ? 'head ' : 'tail ' ) + Math.abs( head ).toFixed( 0 ) + ' m/s' ],
			[ 'throttle', power ],
		];

	}

	status() {

		const s = this.s, A = this.A;
		if ( this.wreck > 0 ) return 'in the water';
		if ( s.mode === 'air' ) return s.stalled ? 'stalled' : this.height < 12 && s.vs < - 0.3 ? 'alighting' : s.vs > 1.5 ? 'climbing' : s.vs < - 1.5 ? 'descending' : 'airborne';
		if ( this.aground ) return 'aground';
		if ( s.startT > 0 ) return 'starting';
		if ( ! s.engine ) return 'engine stopped';
		if ( s.v > 0.75 * A.stall ) return s.power > 0.4 ? 'on the step' : 'running on';
		if ( s.v > 1.5 ) return s.power > 0.6 ? 'take-off run' : s.v > 11 ? 'running on' : 'taxiing';
		return 'engine idling';

	}

	// one line of advice for where she is in the flight (shown in the prompt pill when nothing else is)
	hint( ctx ) {

		const s = this.s, A = this.A, body = ctx.source === 'body';
		if ( this.wreck > 0 ) return null;
		if ( s.mode === 'water' ) {

			if ( ! s.engine && s.startT <= 0 ) return { key: body ? '↔' : 'E', text: body ? 'Spread your arms to open the throttle and start her' : 'Hold E to open the throttle and start her' };
			if ( s.power > 0.6 && s.airspeed > 1.18 * A.stall ) return { key: body ? '↑' : 'W', text: body ? 'Flying speed: lean back to lift off' : 'Flying speed: hold W to lift off' };
			if ( s.power > 0.6 ) return { key: '…', text: `Hold her straight · lift off at ${ Math.round( A.stall * 1.3 * 3.6 ) } km/h` };
			if ( s.engine && s.v < 4 && this.aboardT < 40 ) return { key: body ? '↔' : 'A', text: 'Taxi left away from the float, point at open water, then full throttle' };
			return null;

		}

		if ( this.height < 14 && this.stick.lever < 0.3 && s.airspeed > ALIGHT_MAX * A.stall ) return { key: '…', text: `Too fast to alight: holding off until ${ Math.round( ALIGHT_MAX * A.stall * 3.6 ) } km/h` };
		if ( this.height < 15 && this.stick.lever < 0.15 ) return { key: '…', text: 'Wings level: she is settling onto the water' };
		if ( this.stick.lever < 0.15 && s.airspeed < 1.25 * A.stall ) return { key: body ? '↔' : 'E', text: 'Slow, and the throttle is closed: she will sink. Open it, or come down to alight' };
		return null;

	}

	// far from the float, a mark shows the way home
	homeMark() {

		const b = this.berth, s = this.s;
		const d = Math.hypot( s.x - b.x, s.z - b.z );
		if ( d < 160 ) return null;
		return { x: b.x, y: 3, z: b.z, label: 'the float · ' + ( d >= 1000 ? ( d / 1000 ).toFixed( 1 ) + ' km' : Math.round( d / 10 ) * 10 + ' m' ) };

	}

	// for the play-test harness and the session
	telemetry() {

		const s = this.s;
		return { mode: s.mode, height: this.height, kmh: ( s.mode === 'air' ? s.airspeed : s.v ) * 3.6, vs: s.vs, chi: s.chi, phi: s.phi, gamma: s.gamma, lever: this.stick.lever, engine: s.engine, power: s.power, stallKmh: this.A.stall * 3.6, wreck: this.wreck > 0, stats: this.stats, g: s.loadFactor };

	}

	wakeScale() { const s = this.s; return s.mode === 'water' && this.wreck <= 0 ? 0.2 + 0.45 * clamp( s.v / 18, 0, 1 ) * clamp( s.waterLoad / this.A.W + 0.25, 0, 1 ) : 0; }

	canLeave() {

		const s = this.s;
		if ( this.wreck > 0 || s.mode === 'air' ) return { ok: false };
		return s.v < 2.5 ? { ok: true } : { ok: false, why: 'Close the throttle and let her stop' };

	}

}
