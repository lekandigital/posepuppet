// Rowing boats — the single scull and the rowboat. The hulls and oars are Tidewater's own
// (world/Props.js rowboat() and oar(), the village's wood); the scull's shell is a lathe-turned
// cedar spindle built with the same builder. The physics is ./RowPhysics.ts: the oar blades
// drive the boat through the water, stroke by stroke.
//
// Model frame (as Tidewater's boats): +z bow, +x port, y up, origin on the keel amidships.

import { rowboat, oar } from '../../../../vendor/tidewater/src/world/Props.js';
import { SPRAY } from '../../../../vendor/tidewater/src/fx/Spray.js';
import { Builder, WOOD, HARD, C, lin, Group, Vector3, meshesFrom, setPose, LayFigure, bend } from '../../world/kit.js';
import { SCULL, ROWBOAT, rowState, rowStep, makeRower, rowerStep } from './RowPhysics';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const DEG = Math.PI / 180;
const _v = new Vector3(), _w = new Vector3();

const SPECS = {
	scull: {
		// body geometry is set from the oarlock pin (the rower "works through the pin"): at the catch
		// the hips are just astern of it, at the finish about 0.6 m toward the bow
		hull: SCULL, name: 'Single scull', draft: 0.09, lockY: 0.39, seatY: 0.22, seatZ: 0.74, slide: 0.655, footZ: - 0.14, footY: 0.2,
		dipIn: 12.5 * DEG, dipOut: 6.6 * DEG, bladeTint: lin( 0xc23b2e ), camDist: 8.5, camHeight: 2.4, wake: 0.06, freq: 5.5, halfBeam: 0.2,
	},
	rowboat: {
		// the rower sits on the midship thwart (z = 0.49 in Tidewater's rowboat); the oarlocks are 0.26 m astern of the hips
		hull: ROWBOAT, name: 'Rowboat', draft: 0.15, lockY: 0.58, seatY: 0.4, seatZ: 0.49, slide: 0, footZ: - 0.26, footY: 0.1,
		dipIn: 19 * DEG, dipOut: 9 * DEG, bladeTint: null, camDist: 7, camHeight: 2.6, wake: 0.12, freq: 4.2, halfBeam: 0.62,
	},
};

function buildScullHull( B ) {

	const L = 8.2, R = 0.145;
	const profile = [];
	for ( let i = 0; i <= 18; i ++ ) {

		const t = i / 18;
		// fine entry, fullest a little aft of amidships, fine run
		const r = R * Math.pow( Math.sin( Math.PI * Math.pow( t, 0.92 ) ), 0.8 );
		profile.push( [ Math.max( r, 0.0 ), t * L ] );

	}

	const cedar = lin( 0xc58a4e );
	B.lathe( 'wood', 0, 0.1, - L / 2, profile, { rx: Math.PI / 2, sz: 0.72, segs: 14, tint: cedar, data: WOOD( 0.42, 0.12, 0, 0 ) } );
	// washboards round the cockpit, seat rails, stretcher
	for ( const s of [ - 1, 1 ] ) {

		B.beam( 'wood', [ s * 0.17, 0.215, - 0.5 ], [ s * 0.17, 0.215, 1.1 ], 0.012, 0.06, { tint: lin( 0x8d5a2e ), data: WOOD( 0.2, 0.2, 0, 0 ) } );
		B.rod( 'hard', [ s * 0.09, 0.212, 0.0 ], [ s * 0.09, 0.212, 0.85 ], 0.008, 0.008, { segs: 5, tint: C.galv, data: HARD( 0.3, 0, 0.9, 0.3 ) } );

	}

	B.beam( 'wood', [ - 0.17, 0.215, 1.1 ], [ 0.17, 0.215, 1.1 ], 0.012, 0.06, { tint: lin( 0x8d5a2e ), data: WOOD( 0.25, 0.2, 0, 0 ) } );
	B.box( 'wood', 0, 0.26, - 0.2, 0.28, 0.02, 0.24, { rx: - 0.8, grain: 0, tint: lin( 0x6d4a2a ), data: WOOD( 0.6, 0.3, 0, 0 ) } );
	// riggers: two stays each side to the oarlock pin
	const lockZ = SCULL.oar.lockZ, sp = SCULL.oar.spread;
	for ( const s of [ - 1, 1 ] ) {

		for ( const dz of [ - 0.32, 0.3 ] ) B.rod( 'hard', [ s * 0.14, 0.2, lockZ + dz ], [ s * sp, 0.37, lockZ ], 0.011, 0.011, { segs: 5, tint: C.galv, data: HARD( 0.4 + dz, 0, 0.9, 0.3 ) } );
		B.cyl( 'hard', s * sp, 0.35, lockZ, 0.012, 0.012, 0.09, { segs: 6, tint: C.galv, data: HARD( 0.5, 0, 0.9, 0.3 ) } );

	}

	// bow ball, fin
	B.lathe( 'hard', 0, 0.1, L / 2 - 0.02, [ [ 0, 0 ], [ 0.03, 0.01 ], [ 0.035, 0.035 ], [ 0.02, 0.065 ], [ 0, 0.07 ] ], { rx: Math.PI / 2, segs: 8, tint: C.white, data: HARD( 0.1, 0, 0, 0.5 ) } );
	B.box( 'hard', 0, - 0.07, - 2.6, 0.006, 0.14, 0.2, { tint: C.black, data: HARD( 0.2, 0, 0, 0.4 ) } );

}

export class RowingCraft {

	constructor( id, world ) {

		const S = this.spec = SPECS[ id ];
		this.id = id;
		this.name = S.name;
		this.kind = 'row';
		// Reach is measured to the hull, and the boats lie BEHIND the float, where the dolphin cannot go
		// (water under 1.8 m is shore to the swim simulation; its current holds a swimmer three to five
		// metres off the float's seaward edge and carries them along it). Ten metres (twelve for a
		// swimmer) reaches a boat from as far off that edge as a seaplane's float is reached from.
		// Which craft is offered is decided by who the player is alongside, not by this (kernel/boarding.ts).
		this.boardRadius = 10;
		this.boardSpan = id === 'scull' ? 3 : 1.8; // metres of hull either side of amidships that can be come alongside
		this.world = world;
		const mats = world.mats;
		this.h = S.hull;

		// ---- hull
		const B = new Builder();
		if ( id === 'scull' ) buildScullHull( B );
		else rowboat( B, 0, 0, 0, 0, { oars: false, seed: 0.37, hull: lin( 0x2a6f86 ), bottom: lin( 0x8f3a2a ), trim: C.white } );
		this.root = new Group();
		this.root.name = 'arcade_' + id;
		this.root.add( meshesFrom( B, mats, { name: 'arcade_' + id + '_hull' } ) );

		// ---- oars: a pivot at each oarlock; the oar lies along the pivot's +x (handle at −inboard)
		const o = this.h.oar;
		this.oars = [];
		for ( let i = 0; i < 2; i ++ ) {

			const sgn = i === 0 ? 1 : - 1; // model +x is port
			const OB = new Builder();
			oar( OB, [ - o.inboard, 0, 0 ], [ o.outboard, 0, 0 ], 0.2 + i * 0.4, S.bladeTint );
			const pivot = new Group();
			pivot.position.set( sgn * o.spread, S.lockY, o.lockZ );
			pivot.rotation.order = 'YZX';
			pivot.add( meshesFrom( OB, mats, { name: 'arcade_' + id + '_oar' + i } ) );
			this.root.add( pivot );
			this.oars.push( { pivot, sgn } );

		}

		// ---- the rower: a jointed wooden lay figure, hands on the handles
		this.figure = new LayFigure( mats, { torso: 0.25, head: 0.2, armUL: 0.085, armLL: 0.07, armUR: 0.085, armLR: 0.07, legUL: 0.13, legLL: 0.1, legUR: 0.13, legLR: 0.1 } );
		this.root.add( this.figure.group );

		this.s = rowState();
		this.rower = makeRower();
		this.float = { y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0 };
		this.acc = 0;
		this.speed = 0;
		this.strokesSeen = 0;
		this.lastCount = null;
		this.intent = { rate: 0, ampL: 1, ampR: 1, steer: 0, hold: false, finishNow: false };
		this.working = false;
		this.aground = false;
		this.pushOff = 0;
		this.moor();
		world.scene.add( this.root );

	}

	get berth() { return this.world.berths[ this.id ]; }

	moor() {

		const b = this.berth;
		this.s = rowState( b.x, b.z, b.psi );
		this.rower = makeRower();
		this.acc = 0;

	}

	// stepping aboard: push off from the float (the boat is shoved a couple of metres clear, sideways)
	enter() {

		this.pushOff = 1.8;

	}

	help() {

		return { title: 'Your body, rowing', lines: [
			{ move: 'Row', does: 'Reach both hands forward, pull them back to your ribs. The blades follow you.' },
			{ move: 'Longer, quicker', does: 'More speed. The blade has to outrun the water.' },
			{ move: 'Lean sideways', does: 'Pull harder on one side: the boat turns the way you lean.' },
			{ move: 'Stop rowing', does: 'She runs on, then slows. Lean while she runs and the inside blade trails: she swings round.' },
			{ move: 'Sit down low', does: 'Hold water: both blades square, a brake.' },
			{ move: 'Keys', does: 'W row · Shift sprint · A / D turn · S hold water' },
		] };

	}

	// ------------------------------------------------------------------ what the player is asking for

	readIntent( ctx ) {

		const it = this.intent, k = ctx.keys;
		it.finishNow = false;
		const kb = k.down( 'KeyW' ) || k.down( 'KeyS' ) || k.down( 'KeyA' ) || k.down( 'KeyD' );
		if ( kb ) ctx.keyboardUntil = ctx.now + 1.5;
		const sig = ctx.signal;
		if ( sig && ctx.now > ( ctx.keyboardUntil ?? 0 ) ) {

			const st = sig.stroke;
			const rowing = !! st && st.active && st.rate > 0.12;
			it.rate = rowing ? st.rate : 0;
			// a full reach-and-pull moves the hands about 0.45 arm lengths
			it.ampL = rowing ? clamp( st.ampL / 0.45, 0.3, 1 ) : 1;
			it.ampR = rowing ? clamp( st.ampR / 0.45, 0.3, 1 ) : 1;
			it.steer = clamp( sig.axes.leanX * 1.3, - 1, 1 );
			it.hold = ! rowing && sig.axes.crouch > 0.5; // sit down into it: hold water
			if ( st && this.lastCount !== null && st.count > this.lastCount ) it.finishNow = true;
			this.lastCount = st ? st.count : null;
			ctx.source = 'body';

		} else {

			it.rate = k.down( 'KeyW' ) ? ( k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' ) ? 34 / 60 : 24 / 60 ) : 0;
			it.ampL = it.ampR = 1;
			it.steer = ( k.down( 'KeyD' ) ? 1 : 0 ) - ( k.down( 'KeyA' ) ? 1 : 0 );
			it.hold = k.down( 'KeyS' );
			this.lastCount = null;
			ctx.source = 'keyboard';

		}

	}

	// ------------------------------------------------------------------ per frame

	update( dt, ctx, active ) {

		const S = this.spec, s = this.s, h = this.h;
		if ( active ) {

			this.readIntent( ctx );
			const px = s.x, pz = s.z;
			if ( this.pushOff > 0 ) {

				// away from the float: the float lies along x, so "away" is −z for the boats on its shore side
				const k = Math.min( this.pushOff, 1 ) * 1.5 * dt;
				s.z -= k;
				this.pushOff -= dt;

			}

			this.acc += Math.min( dt, 0.1 );
			const hstep = 1 / 120;
			let catchNow = false, releaseNow = false;
			while ( this.acc >= hstep ) {

				rowerStep( h, this.rower, this.intent, hstep );
				this.intent.finishNow = false;
				rowStep( h, s, this.rower.oars, hstep, ctx.wind );
				catchNow = catchNow || this.rower.catchNow;
				releaseNow = releaseNow || this.rower.releaseNow;
				this.acc -= hstep;

			}

			// ---- the bottom and solid things: a boat cannot go where there is no water for it
			const depth = - ctx.terrain( s.x, s.z );
			this.aground = depth < S.draft + 0.06;
			if ( this.aground ) {

				s.x = px; s.z = pz; s.u *= - 0.15; s.v = 0; s.w *= 0.5;

			} else {

				// solid things (piles, the float, the pier): the hull is pushed clear, and only the part of
				// its velocity that runs INTO the obstacle is lost (it can still slide along the float)
				_v.set( s.x, 0.25, s.z );
				_w.copy( _v );
				ctx.colliders.resolveCapsule( _v, S.halfBeam, 0.6 );
				const px2 = _v.x - _w.x, pz2 = _v.z - _w.z, pl = Math.hypot( px2, pz2 );
				if ( pl > 1e-5 ) {

					s.x = _v.x; s.z = _v.z;
					const nx = px2 / pl, nz = pz2 / pl;
					const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
					let vx = fx * s.u - fz * s.v, vz = fz * s.u + fx * s.v;
					const into = vx * nx + vz * nz;
					if ( into < 0 ) { vx -= into * nx * 1.1; vz -= into * nz * 1.1; }
					s.u = vx * fx + vz * fz; s.v = - vx * fz + vz * fx;

				}

			}

			this.working = this.rower.rowing;
			this.speed = Math.hypot( s.u, s.v );
			if ( catchNow ) this.splash( ctx, 0.9, true );
			if ( releaseNow ) this.splash( ctx, 0.6, false );
			if ( releaseNow ) ctx.events.push( { type: 'stroke', craft: this.id, force: Math.max( Math.abs( s.bladeForce[ 0 ] ), Math.abs( s.bladeForce[ 1 ] ) ) } );
			if ( catchNow ) ctx.events.push( { type: 'catch', craft: this.id } );

		} else {

			// lying at the berth: oars shipped (trailing), the boat held by its lines
			const b = this.berth;
			s.x += ( b.x - s.x ) * Math.min( 1, dt * 2 );
			s.z += ( b.z - s.z ) * Math.min( 1, dt * 2 );
			s.psi = b.psi; s.u = s.v = s.w = 0;
			this.rower.rowing = false;
			for ( const o of this.rower.oars ) { o.angle += ( 1.25 - o.angle ) * Math.min( 1, dt * 3 ); o.depth = 0; o.rate = 0; }
			this.rower.feather = 1;
			this.working = false;
			this.speed = 0;

		}

		// ---- floating: heave, pitch and roll follow the water under the hull (a damped spring)
		const w = ctx.water( this );
		const f = this.float, om = S.freq, z = 0.55;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		const ny = Math.max( w.ny, 0.3 );
		const slopeF = - ( w.nx * fx + w.nz * fz ) / ny, slopeR = - ( w.nx * - fz + w.nz * fx ) / ny;
		const sub = Math.min( dt, 1 / 30 );
		// rowing adds its own motion: the bow lifts a little on the drive, the stern squats at speed
		const drive = active ? clamp( ( s.thrust || 0 ) / 500, - 0.5, 1 ) : 0;
		const tgt = [ w.h - S.draft, Math.atan( slopeF ) * 0.9 + drive * 0.012, - Math.atan( slopeR ) * 0.9 - ( active ? s.w * 0.06 : 0 ) ];
		f.vy += ( om * om * ( tgt[ 0 ] - f.y ) - 2 * z * om * f.vy ) * sub; f.y += f.vy * sub;
		f.vp += ( om * om * ( tgt[ 1 ] - f.pitch ) - 2 * z * om * f.vp ) * sub; f.pitch += f.vp * sub;
		f.vr += ( om * om * ( tgt[ 2 ] - f.roll ) - 2 * z * om * f.vr ) * sub; f.roll += f.vr * sub;
		setPose( this.root, s.x, f.y, s.z, s.psi, f.pitch, f.roll );

		// ---- oars
		const o = h.oar;
		for ( let i = 0; i < 2; i ++ ) {

			const { pivot, sgn } = this.oars[ i ];
			const c = this.rower.oars[ i ];
			const dip = S.dipOut + ( S.dipIn - S.dipOut ) * c.depth;
			pivot.rotation.set( ( 1 - this.rower.feather ) * Math.PI / 2 * sgn, sgn > 0 ? c.angle : Math.PI - c.angle, - dip );

		}

		this.poseFigure( active );
		this.root.updateMatrixWorld( true );

	}

	// the handle end of an oar in the model frame
	handle( i ) {

		const { sgn } = this.oars[ i ];
		const c = this.rower.oars[ i ], o = this.h.oar, S = this.spec;
		const dip = S.dipOut + ( S.dipIn - S.dipOut ) * c.depth;
		const ca = Math.cos( c.angle ), sa = Math.sin( c.angle ), cd = Math.cos( dip );
		// shaft direction (outboard): ( sgn cos θ, 0, − sin θ ), dipped; the handle is the other way
		return [ sgn * o.spread - sgn * ca * cd * o.inboard, S.lockY + Math.sin( dip ) * o.inboard, o.lockZ + sa * cd * o.inboard ];

	}

	bladeWorld( i, out ) {

		const { sgn } = this.oars[ i ];
		const c = this.rower.oars[ i ], o = this.h.oar, S = this.spec;
		const dip = S.dipOut + ( S.dipIn - S.dipOut ) * c.depth;
		const ca = Math.cos( c.angle ), sa = Math.sin( c.angle ), cd = Math.cos( dip ), L = o.outboard - 0.25;
		out.set( sgn * o.spread + sgn * ca * cd * L, S.lockY - Math.sin( dip ) * L, o.lockZ - sa * cd * L );
		return this.root.localToWorld( out );

	}

	poseFigure( active ) {

		const S = this.spec, fg = this.figure, r = this.rower, h = this.h;
		// how far through the stroke the oars are: 0 at the catch, 1 at the finish
		const a0 = h.oar.catchDeg * DEG, a1 = h.oar.finishDeg * DEG;
		const q = clamp( ( ( r.oars[ 0 ].angle + r.oars[ 1 ].angle ) / 2 - a0 ) / ( a1 - a0 ), 0, 1 );
		const legs = clamp( q / 0.6, 0, 1 ); // legs drive first, then the back swings
		const lean = active || r.rowing ? ( - 28 + 46 * clamp( ( q - 0.25 ) / 0.6, 0, 1 ) ) * DEG : 4 * DEG; // − toward the stern (the rower faces aft)
		const hipZ = S.seatZ - S.slide * ( 1 - legs );
		const hip = [ 0, S.seatY + 0.09, hipZ ];
		const torso = 0.5;
		const sh = [ 0, hip[ 1 ] + Math.cos( lean ) * torso, hip[ 2 ] + Math.sin( lean ) * torso ];
		fg.bone( 'torso', hip, sh );
		fg.bone( 'head', [ sh[ 0 ], sh[ 1 ] + 0.06, sh[ 2 ] + Math.sin( lean ) * 0.03 ], [ sh[ 0 ], sh[ 1 ] + 0.3, sh[ 2 ] + Math.sin( lean ) * 0.08 ] );
		for ( let i = 0; i < 2; i ++ ) {

			const sgn = i === 0 ? 1 : - 1, side = i === 0 ? 'L' : 'R';
			const shoulder = [ sgn * 0.19, sh[ 1 ] - 0.03, sh[ 2 ] ];
			const hand = this.handle( i );
			const elbow = bend( shoulder, hand, 0.3, 0.29, [ sgn * 0.6, - 0.7, 0.35 ] );
			fg.bone( 'armU' + side, shoulder, elbow );
			fg.bone( 'armL' + side, elbow, hand );
			const hipJ = [ sgn * 0.1, hip[ 1 ] - 0.02, hip[ 2 ] ];
			const foot = [ sgn * 0.11, S.footY, S.footZ ];
			const knee = bend( hipJ, foot, 0.46, 0.46, [ sgn * 0.12, 1, - 0.1 ] );
			fg.bone( 'legU' + side, hipJ, knee );
			fg.bone( 'legL' + side, knee, foot );

		}

	}

	splash( ctx, k, entry ) {

		if ( ! ctx.spray ) return;
		for ( let i = 0; i < 2; i ++ ) {

			if ( this.rower.oars[ i ].depth < 0.05 && ! entry ) continue;
			this.bladeWorld( i, _v );
			_v.y = ctx.waterH + 0.03;
			const fx = Math.sin( this.s.psi ), fz = Math.cos( this.s.psi );
			// entry: a small plop thrown forward; release: water flung aft off the blade
			_w.set( fx * ( entry ? 0.6 : - 1.6 ) + fx * this.s.u, 1.1 + 0.6 * k, fz * ( entry ? 0.6 : - 1.6 ) + fz * this.s.u );
			ctx.spray.emit( _v, _w, Math.round( 26 * k ), 0.016, SPRAY.DROPLET, { spread: 0.9, jitter: 0.12, life: 0.9 } );
			if ( ! entry ) ctx.spray.emit( _v, _w.multiplyScalar( 0.5 ), 8, 0.05, SPRAY.MIST, { spread: 0.6, jitter: 0.1, life: 0.8 } );

		}

	}

	// ------------------------------------------------------------------ for the fleet

	pose() { return { x: this.s.x, y: this.float.y, z: this.s.z, psi: this.s.psi }; }

	velocity( out ) {

		const s = this.s, fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		return out.set( fx * s.u - fz * s.v, 0, fz * s.u + fx * s.v );

	}

	camera() { return { dist: this.spec.camDist, height: this.spec.camHeight, lookAhead: 2.5, lookUp: 0.5, stiff: 2.2 }; }

	sample() { return { kind: 'row', x: this.s.x, y: this.float.y, z: this.s.z, speed: this.speed, working: false }; }

	gauges() {

		const s = this.s;
		return { speedKnots: this.speed * 1.94384, throttle: clamp( this.rower.rate / 0.6, 0, 1 ), rpm: clamp( Math.max( s.bladeForce[ 0 ], s.bladeForce[ 1 ] ) / 300, 0, 1 ), heading: ( ( Math.atan2( Math.sin( s.psi ), - Math.cos( s.psi ) ) * 180 / Math.PI ) + 360 ) % 360 };

	}

	readout() {

		const r = this.rower, s = this.s;
		const spm = Math.round( r.rate * 60 );
		const split = this.speed > 0.4 ? 500 / this.speed : 0;
		return [
			[ 'speed', this.speed.toFixed( 1 ) + ' m/s' ],
			[ 'rate', r.rowing ? spm + ' /min' : '—' ],
			[ '500 m', split ? Math.floor( split / 60 ) + ':' + String( Math.floor( split % 60 ) ).padStart( 2, '0' ) : '—' ],
		];

	}

	status() { return this.aground ? 'aground' : this.rower.rowing ? 'rowing' : this.speed > 0.3 ? 'running on' : 'at rest'; }

	wakeScale() { return this.spec.wake; }

	canLeave( ctx ) {

		return this.speed < 1.6 ? { ok: true } : { ok: false, why: 'Slow down to step off' };

	}

}
