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
// aid over the physical aircraft, at one of three levels. What the player asks for is ./Pilot.ts.
//
// A sortie, as the craft sees it (`phase`):
//   moored    nobody aboard: she lies at her berth, held by her lines
//   aboard    the player is aboard at the berth, engine stopped
//   casting   the engine has fired: the launch swings her bows out and lets her go 17 m off the
//             float, pointing down the bay. Nothing is asked of the player (a body cannot pivot a
//             nine-metre wing between two moored aircraft, and a real racer was never taxied off a
//             pontoon either: she was handled by a crew)
//   free      hers to taxi, fly and bring back
//   warping   the player has stepped off near the float: she is walked back onto her berth
//
// Craft frame (as Tidewater's boats): +z bow, +x port, y up from the waterline at rest.
// Model frame (glTF): nose −x, +y up, +z port: turned a quarter turn about y.

import { SPRAY } from '../../../../vendor/tidewater/src/fx/Spray.js';
import { Group, Vector3, setPose } from '../../world/kit.js';
import { BufferGeometry, BufferAttribute } from '../../../../vendor/tidewater/src/engine/index.js';
import { EngineModel } from './EngineModel.js';
import { AIRFRAMES, aero, flightState, flightStep, engineStep, assist, predictAlight, ALIGHT_MAX, ROTATE_AT } from './FlightPhysics';
import { pilotState, pilotStep, notchOf, NOTCHES, NOTCH_NAMES } from './Pilot';
import { SEATS } from './seats';
import { CAST, WARP, castPose, castAim, castEnd, walkHomeStep } from './mooring';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const sstep = ( a, b, x ) => { const t = clamp( ( x - a ) / ( b - a ), 0, 1 ); return t * t * ( 3 - 2 * t ); };
const wrap = ( a ) => Math.atan2( Math.sin( a ), Math.cos( a ) );
const DEG = Math.PI / 180;
const _v = new Vector3(), _w = new Vector3(), _p = new Vector3();
const _cast = { x: 0, z: 0, chi: 0 };
const AXIS_Z = new Vector3( 0, 0, 1 ), AXIS_Y = new Vector3( 0, 1, 0 );

// the demo's control travel, degrees (prepareSeaplane)
const TRAVEL = { aileron: 16, elevator: 12, rudder: 10 };

// the middle of the bay's mouth (measured on the terrain: deep water between the two arms): where
// the cast-off leaves her pointing
export const BAY_MOUTH = { x: 20, z: 330 };
// alighting: where she should come to rest (the bay's mouth, on the line the cast-off points her down:
// 250 m of taxi from the float), and the heading she comes in on (north, toward the float)
export const ALIGHT_AT = { x: 22, z: 250 };
const INBOUND = Math.PI;
// a tow on request: stopped on the water this far from the berth, both arms up (or Enter) sends the launch
const TOW = { beyond: 250, wait: 4, hold: 0.9 };

export const VIEWS = [ 'chase', 'close', 'cockpit' ];

// Per aircraft, in the craft frame. `keel` is the lowest point of the hull or floats in the model
// (measured on the mesh); `draft` is how deep that sits at rest [E: from the weight and the size of
// the floats]; `floats` are the points that throw spray (the steps), `tail` the aft extent,
// `tip` the half span.
const SPECS = {
	// `dry`: the inside of the hull under the open cockpit, in the model's frame (nose −x, y up): the
	// sea is not drawn inside it (see dryHull below). Only the flying boat needs one: her cockpit sole is
	// below the waterline. The racers' floats are closed and their cockpits are two metres up.
	m33: { file: 'm33.glb', keel: - 1.33, draft: 0.45, floats: [ [ 0, 0.5 ] ], tail: - 3.7, tip: 4.99, eye: 1.5, boardSpan: 1,
		dry: { x: [ - 1.05, 1.35 ], y: [ - 1.27, - 0.24 ], z: [ - 0.4, 0.4 ] },
		line: 'Flying boat, 1925. Curtiss D-12 of about 450 hp, 1,255 kg. Slow, light on her wing and kind: the one to learn in.' },
	s6b: { file: 's6b.glb', keel: - 1.79, draft: 0.5, floats: [ [ 1.2, 0.6 ], [ - 1.2, 0.6 ] ], tail: - 3.6, tip: 4.56, eye: 1.9, boardSpan: 2.5,
		line: 'Winner of the Trophy outright, 1931. Rolls-Royce R of 2,350 hp, 2,760 kg. Swings left as the power comes on: lean right. Needs a long run and a lot of sky.' },
	mc72: { file: 'mc72.glb', keel: - 1.64, draft: 0.52, floats: [ [ 1.37, 0.9 ], [ - 1.37, 0.9 ] ], tail: - 3.9, tip: 4.73, eye: 1.9, boardSpan: 2.5,
		line: 'Fastest piston seaplane ever: 709 km/h in 1934. Fiat AS.6, two propellers turning opposite ways, so she runs straight. 2,907 kg.' },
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
		this.seat = SEATS[ id ];
		this.boardRadius = 7;
		this.boardSpan = S.boardSpan; // half the length of the dock-side float
		this.homeRadius = 34;
		this.boardText = 'Board the ' + a.name;
		this.leaveText = 'Make fast and step off';
		this.ride = S.draft * 0.85; // how far she rises on her floats when planing
		/** how much the flying aid does: 'full' | 'standard' | 'expert' (set by the seaplane module) */
		this.assist = 'standard';
		this.notches = NOTCHES[ id ];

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
		this.pilot = pilotState();
		this.stick = this.pilot; // (the physics reads x, y and lever from it)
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
		this.view = 0; // index into VIEWS
		this.aboardT = 0;
		this.phase = 'moored';
		this.castT = 0;
		this.warp = null; // { leg } while she is being walked back to her berth
		this.leaving = false;
		this.notchSaid = - 1;
		this.cue = { t: 0, stopM: 0, touchM: 0, toStop: 0, inbound: false, away: false, close: false, over: false };
		this.idleFar = 0; // seconds stopped a long way out with the throttle closed
		this.towHold = 0;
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
		this.dryHull();
		return this;

	}

	// No sea inside the hull. Tidewater draws its ocean as one surface, so where a hull's inside is
	// below the waterline and open to view (the M.33's cockpit), the sea shows inside it: "the plane's
	// bottom is leaking water". The engine already has the cure for its own boat: a closed volume that
	// follows the hull, behind whose nearest face the sea is not drawn (SceneRenderer.addHullMask).
	// The volume here is a box inside the hull under the cockpit, well within the hull's own outline
	// from every side, so it can never cut a hole in the sea outside her. ?flyWetHull leaves it out
	// (to see the fault it cures).
	dryHull() {

		const d = this.spec.dry, app = this.world.app;
		const off = app && app.qs && app.qs.has && app.qs.has( 'flyWetHull' );
		if ( ! d || off || ! app || ! app.sceneRenderer || ! app.sceneRenderer.addHullMask ) return;
		const [ x0, x1 ] = d.x, [ y0, y1 ] = d.y, [ z0, z1 ] = d.z;
		const P = [ x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1 ];
		const I = [ 0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5 ];
		const g = new BufferGeometry();
		g.setAttribute( 'position', new BufferAttribute( new Float32Array( P ), 3 ) );
		g.setAttribute( 'normal', new BufferAttribute( new Float32Array( P.length ).fill( 0 ).map( ( _, i ) => ( i % 3 === 1 ? 1 : 0 ) ), 3 ) );
		g.setIndex( new BufferAttribute( new Uint16Array( I ), 1 ) );
		this.dry = app.sceneRenderer.addHullMask( g, this.model.root );

	}

	get berth() { return this.world.berths[ this.id ]; }

	// Back on her berth, at rest. After a normal stepping-off near the float she is walked back
	// (`warping`) instead of being put back in one frame.
	moor() {

		const b = this.berth;
		const walk = this.leaving && this.s.mode === 'water' && this.wreck <= 0 && Math.hypot( this.s.x - b.x, this.s.z - b.z ) < WARP.within;
		this.leaving = false;
		if ( walk ) {

			const s = this.s;
			s.v = 0; s.engine = false; s.power = 0; s.startT = 0; s.gamma = 0; s.phi = 0;
			this.warp = { leg: 0 };
			this.phase = 'warping';

		} else {

			this.s = flightState( b.x, b.z, b.psi, 0 );
			this.warp = null;
			this.phase = 'moored';

		}

		const P = this.pilot;
		P.x = P.y = P.lever = 0; P.notch = 0; P.spreadT = P.spreadN = 0; P.dipT = 0; P.dipCounted = P.dipClosed = false;
		this.notchSaid = 0;
		this.acc = 0;
		this.wreck = 0;
		this.castT = 0;

	}

	enter() {

		this.aboardT = 0;
		this.phase = 'aboard';
		this.warp = null;

	}

	// stepping off (the fleet calls this, then moor())
	leave() { this.leaving = true; }

	// Step onto the dock-facing float beside the aircraft, following her heading as she moves.
	boardAt( out ) {

		const s = this.s, side = this.berth.boardSide;
		return out.set( s.x + Math.cos( s.chi ) * side, this.float.y, s.z - Math.sin( s.chi ) * side );

	}

	help() {

		const full = this.assist === 'full';
		return { title: 'Your body, flying the ' + this.name, lines: [
			{ move: 'Spread both arms', does: 'More power, a notch at a time while you hold them out: taxi, cruise, full. Drop them and it stays.' },
			{ move: 'Dip your knees', does: 'One notch less. Stay down a moment and the throttle closes.' },
			{ move: 'Lean sideways', does: 'On the water it steers. In the air it banks, and she turns.' },
			{ move: 'Lean back', does: full ? 'Climbs. She lifts off by herself at flying speed. Lean forward to come down.' : 'Stick back: lifts her off the water, then climbs. Lean forward to come down.' },
			{ move: 'Stand straight', does: 'Wings level, level flight. With the throttle closed she glides down and settles on the water by herself.' },
			{ move: 'Flying is a rest', does: 'It counts no active minutes. Look at the bay.' },
			{ move: 'Keys', does: 'E / Q throttle · Shift full power · W climb · S descend · A / D turn · C view · R back to the mooring' },
			{ move: this.name, does: this.spec.line },
		] };

	}

	// ------------------------------------------------------------------ what the player is asking for

	readPilot( ctx, dt ) {

		const k = ctx.keys, P = this.pilot;
		const keys = {
			left: k.down( 'KeyA' ) || k.down( 'ArrowLeft' ), right: k.down( 'KeyD' ) || k.down( 'ArrowRight' ),
			up: k.down( 'KeyW' ) || k.down( 'ArrowUp' ), down: k.down( 'KeyS' ) || k.down( 'ArrowDown' ),
			more: k.down( 'KeyE' ), less: k.down( 'KeyQ' ), full: k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' ),
		};
		const sig = ctx.signal;
		const body = sig ? { leanX: sig.axes.leanX, leanY: sig.axes.leanY, crouch: sig.axes.crouch, armsOut: sig.axes.armsOut, armsRaised: sig.axes.armsRaised, seated: !! sig.seated } : null;
		// the arms are still coming down from the boarding gesture for the first second aboard; while
		// she is being cast off the lever stays at taxi power
		pilotStep( P, dt, body, keys, { notches: this.notches, throttle: this.aboardT > 1, maxNotch: this.phase === 'free' ? 3 : 1 } );
		if ( this.phase !== 'free' ) P.lever = Math.min( P.lever, this.notches[ 1 ] );
		this.armsUp = !! sig && sig.axes.armsRaised > 0.7;
		ctx.source = P.source;
		if ( P.source === 'keyboard' && ( keys.left || keys.right || keys.up || keys.down || keys.more || keys.less || keys.full ) ) ctx.keyboardUntil = ctx.now + 1.5;
		for ( const e of P.events.splice( 0 ) ) {

			const n = e === 'closed' ? 0 : Number( e.split( ':' )[ 1 ] );
			if ( n === this.notchSaid ) continue;
			this.notchSaid = n;
			ctx.events.push( { type: 'flight', what: 'throttle', craft: this.id, say: n === 0 ? 'Throttle closed' : NOTCH_NAMES[ n ][ 0 ].toUpperCase() + NOTCH_NAMES[ n ].slice( 1 ) + ' power' } );
			if ( ctx.bus ) ctx.bus.emit( 'fly:throttle', { craft: this.id, notch: n, name: NOTCH_NAMES[ n ] } );

		}

		if ( k.hit && k.hit( 'KeyC' ) ) { this.view = ( this.view + 1 ) % VIEWS.length; if ( ctx.bus ) ctx.bus.emit( 'fly:view', { craft: this.id, view: VIEWS[ this.view ] } ); }
		if ( k.hit && k.hit( 'KeyR' ) ) { this.moor(); this.phase = 'aboard'; ctx.events.push( { type: 'flight', what: 'reset', craft: this.id, say: 'Back on her mooring' } ); }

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
			if ( this.wreck <= 0 ) { this.moor(); this.phase = 'aboard'; s = this.s; ctx.events.push( { type: 'flight', what: 'towed', craft: this.id, say: 'Towed back to her mooring' } ); }

		} else if ( active ) {

			if ( this.phase === 'moored' || this.phase === 'warping' ) this.enter();
			this.aboardT += dt;
			this.readPilot( ctx, dt );
			s = this.s;
			const px = s.x, pz = s.z, was = s.mode;
			if ( this.phase === 'free' ) {

				this.acc += Math.min( dt, 0.1 );
				const h = 1 / 120;
				while ( this.acc >= h && this.wreck <= 0 ) {

					assist( a, s, this.pilot, s.y - surface, this.ctl, this.assist );
					flightStep( a, s, this.ctl, env, h );
					this.acc -= h;
					if ( s.events.length ) for ( const e of s.events.splice( 0 ) ) this.onEvent( e, ctx, was );

				}

				if ( this.wreck <= 0 ) this.obstacles( ctx, px, pz, w );
				if ( this.wreck <= 0 ) { this.cues( dt, env, surface ); this.tow( dt, ctx ); }

			} else {

				// at the berth, or being cast off: only the engine runs; the launch has her
				engineStep( s, this.pilot.lever, dt );
				if ( s.events.length ) for ( const e of s.events.splice( 0 ) ) this.onEvent( e, ctx, was );
				if ( this.phase === 'casting' ) {

					this.castT += dt;
					castPose( this.berth, this.castT, this.castTo || BAY_MOUTH, _cast );
					s.v = Math.hypot( _cast.x - px, _cast.z - pz ) / Math.max( dt, 1e-3 );
					s.x = _cast.x; s.z = _cast.z; s.chi = _cast.chi;
					s.waterLoad = A.W;
					if ( this.castT >= CAST.seconds ) { this.phase = 'free'; s.v = 1.2; this.acc = 0; ctx.events.push( { type: 'flight', what: 'cast-off', craft: this.id, say: 'Cast off. She is yours' } ); if ( ctx.bus ) ctx.bus.emit( 'fly:castoff', { craft: this.id } ); }

				} else s.v = 0;

				s.y = env.waterH; s.gamma = 0; s.phi = 0; s.mode = 'water'; s.airspeed = s.v; s.groundSpeed = s.v; s.vs = 0;
				s.alpha = s.pitchAttitude = 3 * DEG;

			}

			if ( s.mode === 'air' ) {

				this.stats.topKmh = Math.max( this.stats.topKmh, s.airspeed * 3.6 );
				this.stats.topM = Math.max( this.stats.topM, s.y - w.h );

			}

		} else if ( this.phase === 'warping' ) this.walkHome( dt );
		else {

			// lying at the mooring: held by her lines, engine stopped
			const b = this.berth;
			this.phase = 'moored';
			s.mode = 'water';
			s.x += ( b.x - s.x ) * Math.min( 1, dt * 2 );
			s.z += ( b.z - s.z ) * Math.min( 1, dt * 2 );
			s.chi = b.psi; s.v = 0; s.gamma = 0; s.phi = 0; s.engine = false; s.power = 0; s.startT = 0;
			s.alpha = 3 * DEG; s.pitchAttitude = 3 * DEG; s.airspeed = 0; s.lift = 0; s.vs = 0;
			this.pilot.lever = 0;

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
			const up = sstep( 0.35, 1.0, s.v / a.humpV );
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
		const sh = this.shown, kc = 1 - Math.exp( - dt * 9 ), c = this.ctl, P = this.pilot;
		const live = active && this.wreck <= 0 && this.phase === 'free';
		sh.aileron += ( ( live ? - clamp( P.x, - 1, 1 ) : 0 ) - sh.aileron ) * kc; // demo sign: + = roll left
		sh.elevator += ( ( live ? clamp( s.mode === 'air' ? c.pitch * 1.6 + P.y * 0.25 : c.pitch, - 1, 1 ) : 0 ) - sh.elevator ) * kc;
		sh.rudder += ( ( live ? - clamp( s.mode === 'air' ? P.x : c.yaw, - 1, 1 ) : 0 ) - sh.rudder ) * kc; // demo sign: + = left
		for ( const o of this.surfaces.left ) o.quaternion.setFromAxisAngle( AXIS_Z, sh.aileron * TRAVEL.aileron * DEG );
		for ( const o of this.surfaces.right ) o.quaternion.setFromAxisAngle( AXIS_Z, - sh.aileron * TRAVEL.aileron * DEG );
		for ( const o of this.surfaces.elevator ) o.quaternion.setFromAxisAngle( AXIS_Z, sh.elevator * TRAVEL.elevator * DEG );
		for ( const o of this.surfaces.rudder ) o.quaternion.setFromAxisAngle( AXIS_Y, - sh.rudder * TRAVEL.rudder * DEG );
		this.root.updateMatrixWorld( true );

		if ( active && this.wreck <= 0 && s.mode === 'water' && this.phase !== 'aboard' ) this.spray( ctx, dt, w );

	}

	// Twice a second in the air: ask the aircraft where she would stop if the throttle were closed now
	// (a forward run of the same physics and aid), and compare that with the resting place off the
	// bay's mouth. From it come the three cues a newcomer flies home by: turn back, close the throttle
	// now, and go round.
	cues( dt, env, surface ) {

		const s = this.s, C = this.cue;
		C.t -= dt;
		if ( s.mode !== 'air' ) { C.close = C.over = C.away = false; C.inbound = false; C.stopM = C.touchM = 0; return; }
		if ( C.t > 0 ) return;
		C.t = 0.5;
		const p = predictAlight( this.a, s, this.assist, env, surface );
		C.stopM = p.stopM; C.touchM = p.touchM;
		const dx = ALIGHT_AT.x - s.x, dz = ALIGHT_AT.z - s.z;
		C.toStop = Math.hypot( dx, dz );
		const bearing = Math.abs( wrap( Math.atan2( dx, dz ) - s.chi ) ); // how far off the nose the resting place is
		C.inbound = bearing < 0.45 && Math.cos( s.chi - INBOUND ) > 0.6;
		const b = this.berth, home = Math.hypot( b.x - s.x, b.z - s.z );
		// far enough out to turn round and come in: what she needs to stop from here, the width of her
		// turn at this speed (two radii at 60° of bank), and a kilometre to settle on the line
		const room = p.stopM + 2 * s.v * s.v / ( 9.81 * 1.73 ) + 1000;
		C.room = room;
		C.away = home > Math.max( 2500, room ) && Math.abs( wrap( Math.atan2( b.x - s.x, b.z - s.z ) - s.chi ) ) > 1.2;
		// closing now would bring her to rest within about 100 m short of, or 150 m past, the resting place
		C.close = C.inbound && p.ok && p.stopM >= C.toStop - 100 && p.stopM <= C.toStop + 150;
		// she would run on past it by more than the taxi-in: toward the float and the beach
		C.over = C.inbound && p.stopM > C.toStop + 190;

	}

	// A long way from the float, stopped, throttle closed: raising both arms (or Enter) sends the
	// launch, and she is towed back to her mooring. So that a flight which ends far out is never a
	// long, dull taxi, and a lost aircraft is never a stuck one.
	tow( dt, ctx ) {

		const s = this.s, b = this.berth;
		const far = s.mode === 'water' && s.v < 1.5 && this.pilot.lever < 0.02 && Math.hypot( s.x - b.x, s.z - b.z ) > TOW.beyond;
		this.idleFar = far ? this.idleFar + dt : 0;
		const offered = this.idleFar > TOW.wait;
		const key = ctx.keys.hit && ( ctx.keys.hit( 'Enter' ) || ctx.keys.hit( 'NumpadEnter' ) );
		this.towHold = offered && this.armsUp ? this.towHold + dt : 0;
		if ( offered && ( key || this.towHold > TOW.hold ) ) {

			this.moor();
			this.phase = 'aboard';
			this.idleFar = 0; this.towHold = 0;
			ctx.events.push( { type: 'flight', what: 'towed', craft: this.id, say: 'Towed back to her mooring' } );

		}

	}

	// After a stepping-off: she is walked back onto her berth by her lines (./mooring.ts): first to a
	// point straight off the berth while her bows come round, then in sideways, so no wing crosses
	// the float's piles or another aircraft.
	walkHome( dt ) {

		const s = this.s;
		_cast.x = s.x; _cast.z = s.z; _cast.chi = s.chi;
		const r = walkHomeStep( _cast, this.warp, this.berth, dt );
		s.x = _cast.x; s.z = _cast.z; s.chi = _cast.chi; s.v = r.v;
		s.mode = 'water'; s.engine = false; s.power = 0; s.startT = 0; s.gamma = 0; s.phi = 0; s.alpha = s.pitchAttitude = 3 * DEG; s.airspeed = 0; s.vs = 0;
		this.pilot.lever = 0;
		if ( r.arrived ) { this.warp = null; this.phase = 'moored'; }

	}

	onEvent( e, ctx ) {

		const s = this.s;
		if ( e === 'unstick' ) { this.stats.flights ++; ctx.events.push( { type: 'flight', what: 'airborne', craft: this.id } ); }
		else if ( e === 'touchdown' || e === 'touchdown-hard' ) {

			if ( e === 'touchdown' ) this.stats.alightings ++; else this.stats.firm ++;
			this.burst( ctx, e === 'touchdown' ? 1 : 2 );
			ctx.events.push( { type: 'flight', what: e === 'touchdown' ? 'alighted' : 'alighted-hard', craft: this.id, kmh: Math.round( s.v * 3.6 ), say: e === 'touchdown' ? 'Down. A clean alighting' : 'Down, hard' } );

		} else if ( e.startsWith( 'crash' ) ) this.mishap( ctx, e === 'crash-water' ? 'She went in' : 'She hit the shore' );
		else {

			// cast off: bows to the part of the bay's mouth that gives her run the most wind on the nose
			if ( e === 'engine-on' && this.phase === 'aboard' ) { this.phase = 'casting'; this.castT = 0; this.castTo = castAim( castEnd( this.berth ), ctx.wind ); }
			ctx.events.push( { type: 'flight', what: e, craft: this.id, say: e === 'starter' ? 'Starting' : e === 'engine-on' ? 'Casting off' : null } );

		}

	}

	mishap( ctx, say ) {

		const s = this.s;
		if ( this.wreck > 0 ) return;
		this.stats.mishaps ++;
		this.burst( ctx, 4 );
		s.mode = 'water'; s.v = 0; s.gamma = 0; s.p = 0; s.engine = false; s.power = 0; s.startT = 0; s.vs = 0;
		this.pilot.lever = 0; this.pilot.notch = 0;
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

	// Chase view, in the demo's proportions (29 back, 9 up, looking 30 ahead of a 12-unit aircraft) at
	// true size. The horizon stays level in every view: the camera never rolls with the aircraft
	// (the fleet's chase keeps the world's up; so does the cockpit view below).
	camera() {

		const s = this.s, air = s.mode === 'air' ? 1 : sstep( 8, 40, s.v );
		const close = this.view === 1;
		return {
			dist: close ? 11 : 15 + 8 * air, height: close ? 3.2 : 4.6 + 2.4 * air, lookAhead: close ? 12 : 24,
			lookUp: this.spec.eye * 0.5 + ( s.mode === 'air' ? clamp( s.pitchAttitude, - 0.4, 0.4 ) * 14 : 0 ), stiff: 3.2, follow: 5,
		};

	}

	// The cockpit view: the camera at the pilot's eyes, looking where the nose points, with the
	// horizon level (the aircraft banks around the view; the view does not bank). Called by the
	// seaplane module before rendering, after the fleet's chase has run, when view is 'cockpit'.
	cockpitCamera( cam ) {

		const e = this.seat.eye, s = this.s;
		_p.set( e[ 0 ], e[ 1 ], e[ 2 ] );
		this.root.localToWorld( _p );
		const th = this.float.pitch + this.seat.lookUpDeg * DEG;
		const ct = Math.cos( th );
		cam.position.copy( _p );
		cam.up.set( 0, 1, 0 );
		_w.set( _p.x + Math.sin( s.chi ) * ct * 60, _p.y + Math.sin( th ) * 60, _p.z + Math.cos( s.chi ) * ct * 60 );
		cam.lookAt( _w );
		cam.updateMatrixWorld( true );

	}

	// flying is the rest in this game: it never counts as active time (and the game says so, once)
	sample() { return { kind: 'fly', x: this.s.x, y: this.float.y, z: this.s.z, speed: this.speed, working: false }; }

	gauges() {

		const s = this.s;
		return { speedKnots: ( s.mode === 'air' ? s.airspeed : s.v ) * 1.94384, throttle: this.pilot.lever, rpm: clamp( s.power, 0, 1 ), heading: ( ( Math.atan2( Math.sin( s.chi ), - Math.cos( s.chi ) ) * 180 / Math.PI ) + 360 ) % 360 };

	}

	// the lever, in a word: 'closed', 'taxi', 'cruise', 'full' (or a percentage between notches, by keys)
	powerWord() {

		const P = this.pilot, n = P.notch >= 0 ? P.notch : notchOf( P.lever, this.notches );
		return P.notch >= 0 || Math.abs( P.lever - this.notches[ n ] ) < 0.02 ? NOTCH_NAMES[ n ] : Math.round( P.lever * 100 ) + ' %';

	}

	readout() {

		const s = this.s, kmh = Math.round( ( s.mode === 'air' ? s.airspeed : s.v ) * 3.6 );
		const power = this.powerWord();
		if ( s.mode === 'air' ) return [
			[ 'airspeed', kmh + ' km/h' ],
			[ 'height', Math.round( this.height ) + ' m' ],
			[ 'climb', ( s.vs >= 0 ? '+' : '−' ) + Math.abs( s.vs ).toFixed( 1 ) + ' m/s' ],
			[ 'power', power ],
		];
		const head = - ( this.env.wind.x * Math.sin( s.chi ) + this.env.wind.z * Math.cos( s.chi ) );
		return [
			[ 'speed', kmh + ' km/h' ],
			[ 'lift-off', Math.round( this.A.stall * ROTATE_AT * 3.6 ) + ' km/h' ],
			[ 'wind', Math.abs( head ) < 0.5 ? 'calm' : ( head > 0 ? 'head ' : 'tail ' ) + Math.abs( head ).toFixed( 0 ) + ' m/s' ],
			[ 'power', power ],
		];

	}

	status() {

		const s = this.s, A = this.A;
		if ( this.wreck > 0 ) return 'in the water';
		if ( s.mode === 'air' ) return s.stalled ? 'stalled' : this.height < 12 && s.vs < - 0.3 ? 'alighting' : s.vs > 1.5 ? 'climbing' : s.vs < - 1.5 ? 'descending' : 'airborne';
		if ( this.aground ) return 'aground';
		if ( s.startT > 0 ) return 'starting';
		if ( ! s.engine ) return 'engine stopped';
		if ( this.phase === 'casting' ) return 'casting off';
		if ( s.v > 0.75 * A.stall ) return s.power > 0.4 ? 'on the step' : 'running on';
		if ( s.v > 1.5 ) return s.power > 0.6 ? 'take-off run' : s.v > 11 ? 'running on' : 'taxiing';
		return 'engine idling';

	}

	// one line of advice for where she is in the flight (shown in the prompt pill when nothing else is)
	hint( ctx ) {

		const s = this.s, A = this.A, body = ctx.source === 'body', P = this.pilot;
		if ( this.wreck > 0 ) return null;
		if ( s.mode === 'water' ) {

			if ( this.phase === 'aboard' && ! s.engine && s.startT <= 0 ) return { key: body ? '↔' : 'E', text: body ? 'Spread both arms to start the engine' : 'Hold E to open the throttle and start her' };
			if ( this.phase === 'aboard' ) return { key: '…', text: 'Starting' };
			if ( this.phase === 'casting' ) return { key: '…', text: 'Casting off: the launch swings her bows out to sea' };
			const lift = Math.round( A.stall * ROTATE_AT * 3.6 );
			if ( s.power > 0.5 && s.airspeed > ROTATE_AT * A.stall ) return this.assist === 'full' ? { key: '↑', text: 'Flying speed: she lifts off' } : { key: body ? '↑' : 'W', text: body ? 'Flying speed: lean back to lift off' : 'Flying speed: hold W to lift off' };
			if ( s.power > 0.5 ) return { key: '…', text: this.a.torque > 0.4 ? `She swings left: lean right to hold her straight · lift off at ${ lift } km/h` : `Hold her straight · lift off at ${ lift } km/h` };
			const home = Math.hypot( s.x - this.berth.x, s.z - this.berth.z );
			if ( this.stats.flights + this.stats.mishaps === 0 || s.v < 1 && home > 60 ) {

				if ( P.lever < 0.02 ) return { key: body ? '↔' : 'E', text: body ? 'Spread both arms for taxi power' : 'Hold E for power' };
				if ( home < 220 ) return { key: body ? '↔' : 'E', text: body ? 'She points down the bay. Hold both arms out for full power, and lean to keep her straight' : 'She points down the bay. Hold Shift for full power, and keep her straight with A and D' };

			}

			if ( this.idleFar > TOW.wait ) return { key: body ? '↑' : '↵', text: body ? 'A long way from the float. Raise both arms for a tow back, or arms out to taxi' : 'A long way from the float. Enter for a tow back, or E to taxi' };
			if ( home < 45 && P.lever > 0.02 && this.stats.flights > 0 ) return { key: body ? '↓' : 'Q', text: body ? 'At the float: dip and stay down to close the throttle' : 'At the float: close the throttle (hold Q)' };
			if ( s.v > 2.5 && P.lever < 0.02 && home > 40 ) return { key: '…', text: body ? 'Running on. Arms out for taxi power, and lean to steer for the float' : 'Running on. A little throttle (E), and steer for the float' };
			return null;

		}

		const closed = P.lever < 0.02, C = this.cue, aided = this.assist !== 'expert';
		if ( closed ) {

			if ( this.height < 14 && s.airspeed > ALIGHT_MAX * A.stall && aided ) return { key: '…', text: `Too fast to alight: holding off until ${ Math.round( ALIGHT_MAX * A.stall * 3.6 ) } km/h` };
			if ( this.height < 15 ) return { key: '…', text: 'Wings level: she is settling onto the water' };
			if ( C.over ) return { key: body ? '↔' : 'E', text: body ? 'She will not stop before the float: arms out, and go round' : 'She will not stop before the float: open the throttle (E) and go round' };
			if ( aided ) return { key: '…', text: body ? 'Throttle closed: gliding down to alight. Arms out to go round again' : 'Throttle closed: gliding down to alight. E to go round again' };
			if ( s.airspeed < 1.25 * A.stall ) return { key: body ? '↔' : 'E', text: 'Slow, and the throttle is closed: she will sink. Open it, or come down to alight' };
			return null;

		}

		if ( C.close ) return { key: body ? '↓' : 'Q', text: body ? 'Dip and stay down to close the throttle: she will glide in from here' : 'Close the throttle now (hold Q): she will glide in from here' };
		if ( C.over && this.height < 60 ) return { key: '…', text: 'Too close to alight this time: fly on and come round again' };
		if ( C.away ) return { key: '↔', text: body ? 'A long way out. Lean to turn back for the float' : 'A long way out. Turn back for the float' };
		return null;

	}

	// A mark to steer by: in the air, where to bring her to rest (off the bay's mouth, a short taxi
	// from the float); on the water a long way out, the float itself.
	homeMark() {

		const b = this.berth, s = this.s;
		const km = ( d ) => ( d >= 1000 ? ( d / 1000 ).toFixed( 1 ) + ' km' : Math.round( d / 10 ) * 10 + ' m' );
		if ( s.mode === 'air' ) {

			const d = Math.hypot( s.x - ALIGHT_AT.x, s.z - ALIGHT_AT.z );
			return d < 120 ? null : { x: ALIGHT_AT.x, y: 2, z: ALIGHT_AT.z, label: 'alight here · ' + km( d ) };

		}

		const d = Math.hypot( s.x - b.x, s.z - b.z );
		if ( d < 160 ) return null;
		return { x: b.x, y: 3, z: b.z, label: 'the float · ' + km( d ) };

	}

	// for the play-test harness, the session and the sound (06 reads power, rpm and mode from here)
	telemetry() {

		const s = this.s, P = this.pilot;
		return {
			mode: s.mode, phase: this.phase, height: this.height, kmh: ( s.mode === 'air' ? s.airspeed : s.v ) * 3.6, vs: s.vs, chi: s.chi, phi: s.phi, gamma: s.gamma,
			lever: P.lever, notch: P.notch >= 0 ? P.notch : notchOf( P.lever, this.notches ), engine: s.engine, starting: s.startT > 0, power: s.power, rpm: Math.round( this.a.propRpm * ( s.engine ? 0.25 + 0.75 * s.power : 0 ) ),
			stallKmh: this.A.stall * 3.6, wreck: this.wreck > 0, stats: this.stats, g: s.loadFactor, assist: this.assist, view: VIEWS[ this.view ], stalled: s.stalled,
			// where she would stop if the throttle were closed now (in the air), how far the resting place is, and what the cue says
			stopM: Math.round( this.cue.stopM ), touchM: Math.round( this.cue.touchM ), toStop: Math.round( this.cue.toStop ), room: Math.round( this.cue.room || 0 ), cue: this.cue.close ? 'close' : this.cue.over ? 'over' : this.cue.away ? 'back' : '',
		};

	}

	wakeScale() { const s = this.s; return s.mode === 'water' && this.wreck <= 0 ? 0.2 + 0.45 * clamp( s.v / 18, 0, 1 ) * clamp( s.waterLoad / this.A.W + 0.25, 0, 1 ) : 0; }

	canLeave() {

		const s = this.s;
		if ( this.wreck > 0 || s.mode === 'air' ) return { ok: false };
		if ( this.phase === 'casting' ) return { ok: false, why: 'Casting off' };
		return s.v < 2.5 ? { ok: true } : { ok: false, why: 'Close the throttle and let her stop' };

	}

}
