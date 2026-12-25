// Seaplanes — the three Schneider Trophy racers of the flight-playground demo (its own "ChatGPT"
// versions of the Macchi M.33, the Supermarine S.6B and the Macchi-Castoldi M.C.72), lying at the
// float, flown off the water and brought back to it.
//
// The models retain the demo's geometry and animation (prepareSeaplane() in src/aircraft-rigs.js).
// The refinish adds cockpit detail and optional translucent blade sweeps:
//   · the propellers turn on the file's own "spin" animation (the M.C.72's two in opposite
//     directions, the M.33's dynamo windmill with its propeller), at a rate that follows the throttle
//   · ailerons move ±16°, elevators ±12°, the rudder ±10°, about the same axes
//   · legacy materials get the demo's corrections (EngineModel `repair`)
// Two things are adapted to this world: the aircraft are drawn at their true size (the demo scales
// every aircraft to a 12-unit span for its hangar), and they sit in real water.
//
// This file is the part of a seaplane that needs the engine: her model, where she is drawn, her
// spray, her camera, her dry hull. Everything she DOES (the pilot, the physics, the flying aid, the
// phases at the float, the cues, the mishap and the tow) is ./Sortie.ts, which has no engine in it
// and is flown whole in the tests.
//
// Craft frame (as Tidewater's boats): +z bow, +x port, y up from the waterline at rest.
// Model frame (glTF): nose −x, +y up, +z port: turned a quarter turn about y.

import { SPRAY } from '../../../../vendor/tidewater/src/fx/Spray.js';
import { Group, Vector3, setPose } from '../../world/kit.js';
import { BufferGeometry, BufferAttribute } from '../../../../vendor/tidewater/src/engine/index.js';
import { EngineModel } from './EngineModel.js';
import { Sortie, VIEWS, ALIGHT_AT, BAY_MOUTH, HOME_RADIUS } from './Sortie';
import { CAST } from './mooring';
import { SEATS } from './seats';
import { INSTRUMENTS, handDeg, readings } from './instruments';
import { ENGINES } from './figures';
import { liveryFor, LIVERIES } from './livery';

export { VIEWS, ALIGHT_AT, BAY_MOUTH };

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const sstep = ( a, b, x ) => { const t = clamp( ( x - a ) / ( b - a ), 0, 1 ); return t * t * ( 3 - 2 * t ); };
const DEG = Math.PI / 180;
const _v = new Vector3(), _w = new Vector3(), _p = new Vector3();
const AXIS_Z = new Vector3( 0, 0, 1 ), AXIS_Y = new Vector3( 0, 1, 0 );
const _hit = { dx: 0, dz: 0 };

// the demo's control travel, degrees (prepareSeaplane)
const TRAVEL = { aileron: 16, elevator: 12, rudder: 10 };

// Per aircraft, in the craft frame. `keel` is the lowest point of the hull or floats in the model
// (measured on the mesh); `draft` is how deep that sits at rest [E: from the weight and the size of
// the floats]; `floats` are the points that throw spray (the steps), `tail` the aft extent,
// `tip` the half span.
const SPECS = {
	// The M.33's hull is a shell with an open cockpit and nothing inside it. Looked at on 2026-12-08:
	// with only its outer faces drawn (as the demo draws it) you look down through the cockpit and
	// through the hull's bottom at the sea bed: "the plane's bottom is leaking water". Two things cure
	// it together. `inside`: her faces are drawn from both sides, so the hull has an inside to see.
	// `dry`: the inside of the hull under the cockpit, in the model's frame (nose −x, y up), where the
	// sea is not drawn (see dryHull below), since her cockpit sole is below the waterline. The racers'
	// floats are closed and their cockpits are two metres up: they need neither.
	// The volume is a prism along the hull: `x` its ends, `section` its outline in the z-y plane. It
	// must lie INSIDE the hull from every side, or it cuts a hole in the sea beside her: the first one
	// was a box 0.8 m wide up to 0.64 m above her waterline, where her rounded hull is only 0.45 m
	// wide, and from above a pale strip of sea bed showed along her side (stills of 2026-12-09).
	// Measured on the refinished file: the cockpit tub runs x −0.65 to 0.59 with its floor at y −1.01
	// (her waterline at rest is y −0.88); the hull's half-width is 0.46 at y −0.8, 0.42 at −0.6,
	// 0.39 at −0.5, 0.33 at −0.4, 0.29 at −0.3. The section below keeps 4 cm or more inside that,
	// from under the floor to 0.58 m above the waterline along the middle.
	m33: { file: 'm33.glb', keel: - 1.33, draft: 0.45, floats: [ [ 0, 0.5 ] ], tail: - 3.7, tip: 4.99, eye: 1.5, boardSpan: 1,
		inside: true, dry: { x: [ - 0.66, 0.6 ], section: [ [ - 0.38, - 1.1 ], [ 0.38, - 1.1 ], [ 0.38, - 0.62 ], [ 0.2, - 0.3 ], [ - 0.2, - 0.3 ], [ - 0.38, - 0.62 ] ] },
		line: 'Flying boat, 1925. Curtiss D-12 of about 450 hp, 1,255 kg. Slow, light on her wing and kind: the one to learn in.' },
	s6b: { file: 's6b.glb', keel: - 1.79, draft: 0.5, floats: [ [ 1.2, 0.6 ], [ - 1.2, 0.6 ] ], tail: - 3.6, tip: 4.56, eye: 1.9, boardSpan: 2.5,
		line: 'Winner of the Trophy outright, 1931. Rolls-Royce R of 2,350 hp, 2,760 kg. Swings left as the power comes on: lean right. Needs a long run and a lot of sky.' },
	mc72: { file: 'mc72.glb', keel: - 1.64, draft: 0.52, floats: [ [ 1.37, 0.9 ], [ - 1.37, 0.9 ] ], tail: - 3.9, tip: 4.73, eye: 1.9, boardSpan: 2.5,
		line: 'Fastest piston seaplane ever: 709 km/h in 1934. Fiat AS.6, two propellers turning opposite ways, so she runs straight. 2,907 kg.' },
};

export class Seaplane {

	constructor( id, world ) {

		const S = this.spec = SPECS[ id ];
		this.id = id;
		this.kind = 'fly';
		this.world = world;
		this.seat = SEATS[ id ];
		// everything she does: the pilot, the physics, the aid, the phases, the cues (no engine in it)
		this.core = new Sortie( id, world.berths[ id ], { draft: S.draft, ride: S.draft * 0.85, line: S.line } );
		this.a = this.core.a;
		this.A = this.core.A;
		this.name = this.a.name;
		this.boardRadius = 7;
		this.boardSpan = S.boardSpan; // half the length of the dock-side float
		this.homeRadius = HOME_RADIUS;
		this.boardText = 'Board the ' + this.name;
		this.leaveText = 'Make fast and step off';

		this.root = new Group();
		this.root.name = 'arcade_' + id;
		this.holder = new Group();
		this.holder.rotation.y = Math.PI / 2;
		this.holder.position.y = - S.keel - S.draft;
		this.root.add( this.holder );
		this.model = new EngineModel( 'arcade_' + id );
		this.surfaces = { left: [], right: [], elevator: [], rudder: [] };

		this.float = { y: 0, vy: 0, pitch: 0, roll: 0 };
		this.shown = { aileron: 0, elevator: 0, rudder: 0 };
		this.spinT = 0;
		this.spinRate = 0;
		this.input = { body: null, keys: { left: false, right: false, up: false, down: false, more: false, less: false, full: false }, hitView: false, hitReset: false, hitEnter: false, wind: { x: 0, z: 0 }, waterH: 0, ground: null, collide: null };
		world.scene.add( this.root );

	}

	// ---- what the rest of the game reads of her is the sortie's
	get s() { return this.core.s; }
	get pilot() { return this.core.pilot; }
	get ctl() { return this.core.ctl; }
	get env() { return this.core.env; }
	get cue() { return this.core.cue; }
	get stats() { return this.core.stats; }
	get notches() { return this.core.notches; }
	get speed() { return this.core.speed; }
	get height() { return this.core.height; }
	get phase() { return this.core.phase; }
	set phase( v ) { this.core.phase = v; }
	get assist() { return this.core.assist; }
	set assist( v ) { this.core.assist = v; }
	get wreck() { return this.core.wreck; }
	set wreck( v ) { this.core.wreck = v; }
	get view() { return this.core.view; }
	set view( v ) { this.core.view = v; }
	get aboardT() { return this.core.aboardT; }
	set aboardT( v ) { this.core.aboardT = v; }

	// the demo's preparation of the model (see the header)
	async load( base ) {

		const m = this.model;
		// her paint (livery.ts): the M.33 is the red Porco Rosso one unless the address asks for the blue by name
		// (?m33Livery=blue); the racers have one finish each. What was loaded is kept, and told in telemetry()
		const set = LIVERIES[ this.id ];
		const paint = liveryFor( this.id, set ? this.world.app?.qs?.get( set.flag ) : null, this.spec.file );
		if ( paint.unknown ) console.warn( `[arcade seaplane] ?${ set.flag }=${ this.world.app.qs.get( set.flag ) } is not a finish of the ${ this.name }: ${ Object.keys( set.files ).join( ', ' ) } (${ paint.livery } loaded)` );
		this.livery = paint.livery;
		this.modelFile = paint.file;
		await m.load( base + paint.file, { repair: true, hideMeshes: /propblur|propdisc/i, double: !! this.spec.inside } );
		// Old panes needed a cockpit-view workaround. The authored pane has its
		// own optical material and stays visible from either side.
		this.panes = m.authored ? [] : Object.keys( m.nodes ).filter( ( n ) => /vitre/i.test( n ) ).map( ( n ) => m.nodes[ n ] );
		this.glassOn = true;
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
		// the cockpit's needles (instruments.ts): each a function of degrees, for the parts this file has
		this.hands = ( INSTRUMENTS[ this.id ] || [] ).map( ( h ) => ( { h, turn: m.hand( h.node, h.face ) } ) ).filter( ( x ) => x.turn );
		this.root.updateMatrixWorld( true );
		this.dryHull();
		return this;

	}

	// No sea inside the hull. Tidewater draws its ocean as one surface, so where a hull's inside is
	// below the waterline and open to view (the M.33's cockpit), the sea shows inside it: "the plane's
	// bottom is leaking water". The engine already has the cure for its own boat: a closed volume that
	// follows the hull, behind whose nearest face the sea is not drawn (SceneRenderer.addHullMask).
	// The volume here is a prism inside the hull under the cockpit (SPECS.m33.dry), within the hull's
	// own outline from every side, so that it cannot cut a hole in the sea outside her. ?flyWetHull leaves it out
	// (to see the fault it cures).
	dryHull() {

		if ( this.dry ) return; // already kept dry
		const d = this.spec.dry, app = this.world.app;
		const off = app && app.qs && app.qs.has && app.qs.has( 'flyWetHull' );
		if ( ! d || off ) { this.dry = null; return; } // nothing to keep dry, or asked not to
		// The craft is built (and may finish loading) before the app has made its renderer: 03 found the
		// scull's cockpit full of sea for exactly this reason (DECISIONS.md, 2026-12-09). So this is asked
		// again from update() until the renderer is there; `dry` stays undefined meanwhile.
		if ( ! app || ! app.sceneRenderer || ! app.sceneRenderer.addHullMask ) return;
		// a closed prism: the section at each end, the sides between; every triangle wound to face outward
		const [ x0, x1 ] = d.x, S = d.section, n = S.length;
		const P = [];
		for ( const x of [ x0, x1 ] ) for ( const [ z, y ] of S ) P.push( x, y, z );
		const cx = ( x0 + x1 ) / 2, cy = S.reduce( ( a, q ) => a + q[ 1 ], 0 ) / n, cz = S.reduce( ( a, q ) => a + q[ 0 ], 0 ) / n;
		const I = [];
		const tri = ( a, b, c ) => {

			const ax = P[ a * 3 ], ay = P[ a * 3 + 1 ], az = P[ a * 3 + 2 ];
			const ux = P[ b * 3 ] - ax, uy = P[ b * 3 + 1 ] - ay, uz = P[ b * 3 + 2 ] - az, vx = P[ c * 3 ] - ax, vy = P[ c * 3 + 1 ] - ay, vz = P[ c * 3 + 2 ] - az;
			const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
			const out = nx * ( ax - cx ) + ny * ( ay - cy ) + nz * ( az - cz ) >= 0;
			if ( out ) I.push( a, b, c ); else I.push( a, c, b );

		};
		for ( let i = 1; i < n - 1; i ++ ) { tri( 0, i, i + 1 ); tri( n, n + i, n + i + 1 ); } // the two ends
		for ( let i = 0; i < n; i ++ ) { const j = ( i + 1 ) % n; tri( i, j, n + j ); tri( i, n + j, n + i ); } // the sides
		const g = new BufferGeometry();
		g.setAttribute( 'position', new BufferAttribute( new Float32Array( P ), 3 ) );
		g.setAttribute( 'normal', new BufferAttribute( new Float32Array( P.length ).fill( 0 ).map( ( _, i ) => ( i % 3 === 1 ? 1 : 0 ) ), 3 ) );
		g.setIndex( new BufferAttribute( new Uint16Array( I ), 1 ) );
		this.dry = app.sceneRenderer.addHullMask( g, this.model.root ) || true;

	}

	get berth() { return this.world.berths[ this.id ]; }

	moor() { this.core.moor(); }

	enter() { this.core.enter(); }

	// stepping off (the fleet calls this, then moor())
	leave() { this.core.leave(); }

	// Step onto the dock-facing float beside the aircraft, following her heading as she moves.
	boardAt( out ) {

		const s = this.s, side = this.berth.boardSide;
		return out.set( s.x + Math.cos( s.chi ) * side, this.float.y, s.z - Math.sin( s.chi ) * side );

	}

	help() { return this.core.help( this.name ); }

	// ------------------------------------------------------------------ per frame

	update( dt, ctx, active ) {

		const a = this.a, core = this.core;
		if ( this.dry === undefined && this.model && this.model.root ) this.dryHull();
		const w = ctx.water( this );
		// ---- what the sortie is given: the body or the keys, the wind, the sea and the ground under her
		const I = this.input, k = ctx.keys, sig = active ? ctx.signal : null;
		const K = I.keys;
		K.left = active && ( k.down( 'KeyA' ) || k.down( 'ArrowLeft' ) ); K.right = active && ( k.down( 'KeyD' ) || k.down( 'ArrowRight' ) );
		K.up = active && ( k.down( 'KeyW' ) || k.down( 'ArrowUp' ) ); K.down = active && ( k.down( 'KeyS' ) || k.down( 'ArrowDown' ) );
		K.more = active && k.down( 'KeyE' ); K.less = active && k.down( 'KeyQ' ); K.full = active && ( k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' ) );
		I.body = sig ? { leanX: sig.axes.leanX, leanY: sig.axes.leanY, crouch: sig.axes.crouch, armsOut: sig.axes.armsOut, armsRaised: sig.axes.armsRaised, seated: !! sig.seated } : null;
		I.hitView = active && !! k.hit && k.hit( 'KeyC' );
		I.hitReset = active && !! k.hit && k.hit( 'KeyR' );
		I.hitEnter = active && !! k.hit && ( k.hit( 'Enter' ) || k.hit( 'NumpadEnter' ) );
		I.wind = ctx.wind;
		I.waterH = w.h;
		I.ground = ctx.terrain;
		this.colliders = ctx.colliders;
		if ( ! I.collide ) I.collide = ( x, y, z ) => {

			// solid things (the float, its piles, the pier): how far a capsule here is pushed out of them
			_v.set( x, y, z );
			_w.copy( _v );
			this.colliders.resolveCapsule( _v, 1.5, 1.4 );
			_hit.dx = _v.x - _w.x; _hit.dz = _v.z - _w.z;
			return Math.hypot( _hit.dx, _hit.dz ) < 1e-4 ? null : _hit;

		};

		const out = core.step( dt, I, active );
		const s = core.s;
		if ( active ) {

			ctx.source = core.pilot.source;
			if ( core.pilot.source === 'keyboard' && ( K.left || K.right || K.up || K.down || K.more || K.less || K.full ) ) ctx.keyboardUntil = ctx.now + 1.5;

		}

		for ( const e of out.events ) {

			// the splash of an arrival, and of a mishap
			if ( e.what === 'alighted' ) this.burst( ctx, 1 );
			else if ( e.what === 'alighted-hard' ) this.burst( ctx, 2 );
			else if ( e.what === 'mishap' ) this.burst( ctx, 4 );
			ctx.events.push( e );

		}

		if ( ctx.bus ) for ( const b of out.bus ) ctx.bus.emit( b.type, b.data );

		const A = this.A;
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
			const tgt = w.h + core.spec.ride * up - ( this.wreck > 0 ? 0.5 : 0 );
			const om = 3.4, z = 0.7, sub = Math.min( dt, 1 / 30 );
			f.vy += ( om * om * ( tgt - f.y ) - 2 * z * om * f.vy ) * sub; f.y += f.vy * sub;
			if ( ! Number.isFinite( f.y ) ) { f.y = tgt; f.vy = 0; }
			const ny = Math.max( w.ny, 0.3 ), rock = 0.55 * ( 1 - 0.8 * up );
			const slopeF = - ( w.nx * fx + w.nz * fz ) / ny, slopeR = - ( w.nx * - fz + w.nz * fx ) / ny;
			// The sea's slope is read at ONE point under her. A hull nine metres long does not follow the
			// slope of a ripple one metre long, and a moored aircraft is held by her lines and her wing-tip
			// floats. Following the point's slope as it came, she pitched 7 degrees at her mooring in the
			// bay's ordinary breeze and 26 in a storm, rolled 30, and put her after hull under (measured
			// in the page, 2026-12-09: the stills showed her tail awash). So at rest the slope is taken
			// slowly (0.9 s, a heavy hull's answer) and what it may add is bounded (3.5 degrees of pitch,
			// 5 of roll); on the step she skims and answers the water at once, as before.
			const tau = 0.9 + ( 0.11 - 0.9 ) * up, kf = 1 - Math.exp( - sub / tau );
			f.sf = ( f.sf ?? slopeF ) + ( slopeF - ( f.sf ?? slopeF ) ) * kf;
			f.sr = ( f.sr ?? slopeR ) + ( slopeR - ( f.sr ?? slopeR ) ) * kf;
			const limP = ( 3.5 + 6.5 * up ) * DEG, limR = ( 5 + 7 * up ) * DEG;
			pitch = s.pitchAttitude - 1.5 * DEG + clamp( Math.atan( f.sf ) * rock, - limP, limP ) - ( this.wreck > 0 ? 22 * DEG : 0 );
			roll = s.phi + clamp( Math.atan( f.sr ) * rock, - limR, limR ) + ( this.wreck > 0 ? 14 * DEG : 0 );

		}

		const ka = 1 - Math.exp( - dt * 9 );
		f.pitch += ( pitch - f.pitch ) * ka;
		f.roll += ( roll - f.roll ) * ka;
		setPose( this.root, s.x, f.y, s.z, s.chi, f.pitch, - f.roll ); // (setPose rolls port-down for +)

		// ---- propellers: the model's own animation; two turns a second of clip time at full throttle × 2, as the demo plays it
		// (the speed is the sortie's `rev`, the same number telemetry and the read-out carry: what is seen is what is heard)
		this.spinRate = 2 * this.core.rev;
		this.spinT += dt * this.spinRate;
		this.model.pose( 'spin', this.spinT );
		this.model.showPropellerMotion( this.spinRate > ( this.model.blurring ? 0.55 : 0.75 ) );

		// ---- the cockpit's needles: from the numbers telemetry (and so the sound) carries
		if ( this.hands && this.hands.length ) {

			const R = readings( { engineRpm: ( ENGINES[ this.id ] ? ENGINES[ this.id ].engineRpm : this.a.propRpm ) * core.rev, airKmh: core.air().kmh, heightM: core.height, climbMs: s.mode === 'air' ? s.vs : 0 } );
			for ( const x of this.hands ) x.turn( handDeg( x.h, R[ x.h.reads ] ) );

		}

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
		this.glass( ! ( active && VIEWS[ this.view ] === 'cockpit' ) );

	}

	// ---- water thrown by the floats: more with speed, less as the wing takes the weight
	spray( ctx, dt, w ) {

		if ( ! ctx.spray ) return;
		const s = this.s, S = this.spec;
		const k = this.core.sprayAmount(); // the same number telemetry gives the sound
		if ( k <= 0 ) return;
		const fx = Math.sin( s.chi ), fz = Math.cos( s.chi );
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

	// The windscreen's glass is drawn dark and stippled from behind (looked at 2026-12-08: from the
	// M.C.72's seat it hid most of the view), so it is not drawn while the view is the pilot's own.
	glass( on ) {

		if ( on === this.glassOn || ! this.panes ) return;
		this.glassOn = on;
		for ( const p of this.panes ) p.visible = on;

	}

	// The view while she is at her berth and being cast off: from off her port quarter, out on the
	// water, looking back at her with the float and the village behind. (The chase view starts
	// fifteen metres astern of her, which at the M.33's berth is on the far side of the pier, looking
	// through its piles: looked at 2026-12-08.) Over the last three seconds of the cast-off it moves to
	// where the chase view is, so the hand-over is not a cut. Called by the seaplane module after the
	// fleet's chase has placed the camera.
	quayCamera( cam ) {

		const b = this.berth, s = this.s, core = this.core;
		const k = core.phase === 'casting' ? sstep( CAST.seconds - 3, CAST.seconds, core.castT ) : 0;
		const fx = Math.sin( b.psi ), fz = Math.cos( b.psi ), lx = Math.cos( b.psi ), lz = - Math.sin( b.psi );
		const qx = b.x - fx * 4 + lx * 24, qy = 4.6, qz = b.z - fz * 4 + lz * 24;
		const K = this.camera();
		const ax = s.x + Math.sin( s.chi ) * K.lookAhead, ay = this.float.y + ( K.lookUp ?? 0.6 ), az = s.z + Math.cos( s.chi ) * K.lookAhead;
		cam.position.set( qx + ( cam.position.x - qx ) * k, qy + ( cam.position.y - qy ) * k, qz + ( cam.position.z - qz ) * k );
		cam.up.set( 0, 1, 0 );
		_w.set( s.x + ( ax - s.x ) * k, 1.3 + ( ay - 1.3 ) * k, s.z + ( az - s.z ) * k );
		cam.lookAt( _w );
		cam.updateMatrixWorld( true );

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
		return { speedKnots: ( s.mode === 'air' ? s.airspeed : s.v ) * 1.94384, throttle: this.pilot.lever, rpm: clamp( this.core.rev, 0, 1 ), heading: ( ( Math.atan2( Math.sin( s.chi ), - Math.cos( s.chi ) ) * 180 / Math.PI ) + 360 ) % 360 };

	}

	readout() { return this.core.readout(); }

	status() { return this.core.status(); }

	// one line of advice for where she is in the flight (shown in the prompt pill when nothing else is)
	hint( ctx ) { return this.core.hint( ctx.source ); }

	// a mark to steer by: in the air, where to bring her to rest; on the water a long way out, the float
	homeMark() { return this.core.homeMark(); }

	// for the play-test harness, the session and the sound (06 reads power, rpm and mode from here)
	// (dryHull: true once the sea is kept out of her hull, false while it is not yet, null for an aircraft with no hull in the water)
	// (model, livery: the file she was loaded from and her paint, as load() chose them; hands: how many cockpit needles are bound)
	telemetry() { return { ...this.core.telemetry(), dryHull: this.spec.dry ? !! this.dry : null, model: this.modelFile ?? null, livery: this.livery ?? null, hands: this.hands ? this.hands.length : 0 }; }

	wakeScale() { return this.core.wakeScale(); }

	canLeave() { return this.core.canLeave(); }

}
