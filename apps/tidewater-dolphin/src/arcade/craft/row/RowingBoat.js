// Rowing boats — the single scull and the rowboat, as real models (public/models/arcade/row/, made
// by ./assets/convert-boats.mjs from the model-lab packages; credits in that folder). Each is drawn
// through Tidewater's engine by ./RowModel.js: one mesh for the hull, the oars on their own pivots
// (swing, lift, feather), the scull's seat on its slide. The sea is not drawn inside either hull
// (the model's hull volume is registered with the renderer's hull mask, as Tidewater's own boat is).
// The physics is ./RowPhysics.ts: the blades drive the boat through the water, stroke by stroke.
//
// By body the blades go where the hands are: the tracker's stroke detector (packages/body-input,
// stroke v2) reports where the hands are within the stroke, and the oars follow it, so a slow pull
// is a slow blade, half a pull is half an arc and a pause is a pause. What the stroke was worth
// (its length against the player's own reach, the hinge, the steadiness) builds the boat's RUN
// (./run.ts), in three tiers, and the top tier arms the power ten.
//
// Model frame: +z bow, +x port, y up, origin on the keel amidships. The rower faces the stern.
// The rower is still the jointed lay figure (prompt 12 seats Lekan's characters: ./boats.ts has the
// seat, the feet and the grips it needs).

import { SPRAY } from '../../../../vendor/tidewater/src/fx/Spray.js';
import { Group, Vector3, setPose, LayFigure, bend } from '../../world/kit.js';
import { rowState, rowStep, makeRower, rowerStep, makeFollower, rowerFollow } from './RowPhysics';
import { BOATS, workingOars, spareOars, seatOf, anchorsOf, rowBodyConfig } from './boats';
import { RowModel } from './RowModel.js';
import { Run } from './run';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const DEG = Math.PI / 180;
const _v = new Vector3(), _w = new Vector3(), _g = new Vector3();

export class RowingCraft {

	static async make( id, world ) {

		const S = BOATS[ id ];
		const model = await new RowModel( 'arcade_' + id ).load( `${ world.baseUrl }models/arcade/row/${ id }.glb`, S.look );
		return new RowingCraft( id, world, model );

	}

	constructor( id, world, model ) {

		const S = this.spec = BOATS[ id ];
		this.id = id;
		this.name = S.name;
		this.kind = 'row';
		// Reach is measured to the hull, and the boats lie BEHIND the float, where the dolphin cannot go
		// (water under 1.8 m is shore to the swim simulation; its current holds a swimmer three to five
		// metres off the float's seaward edge and carries them along it). Ten metres (twelve for a
		// swimmer) reaches a boat from as far off that edge as a seaplane's float is reached from.
		// Which craft is offered is decided by who the player is alongside, not by this (kernel/boarding.ts).
		this.boardRadius = 10;
		this.boardSpan = S.boardSpan; // metres of hull either side of amidships that can be come alongside
		// How near her berth counts as home for stepping off. The fleet's default is 16 m; a boat that
		// comes in on the sea side of the float and is let run down ends 17 to 20 m from a berth on
		// the shore side (first page run of the follow rower: stopped 17.4 m off, no prompt, could not
		// be stepped off). Easy strokes now move her little, so she is not carried in on her way
		this.homeRadius = 23;
		this.fov = 62;
		this.world = world;
		this.h = S.hull;
		this.model = model;
		this.flags = world.kernel ? world.kernel.flags : null;

		// ---- the model, and the sea kept out of it
		this.root = new Group();
		this.root.name = 'arcade_' + id;
		this.root.add( model.root );
		// The craft are built while the page is still loading, before the host has made its scene
		// renderer, so the hull volume is handed over on the first frame that finds one (keepDry)
		this.dry = false;
		this.keepDry();

		// ---- the two working oars: [ port, starboard ], each a chain of pivots in the model
		this.oars = workingOars( S ).map( ( o ) => ( {
			rig: o, sgn: o.side,
			sweep: model.node( 'sweep_' + o.name ), lift: model.node( 'lift_' + o.name ), feather: model.node( 'feather_' + o.name ),
			grip: model.node( 'grip_' + o.name ), blade: model.node( 'blade_' + o.name ),
		} ) );
		// the rowboat's spare pair stays shipped, along the thwarts beside the rower
		for ( const o of spareOars( S ) ) {

			const sweep = model.node( 'sweep_' + o.name );
			if ( ! sweep ) continue;
			// blades toward the wide stern, handles forward beside the rower's thwart, lying on the thwarts
			sweep.position.set( o.side * 0.3, ( o.moored ? o.moored[ 1 ] : o.lock[ 1 ] ) + 0.015, 0.36 );
			sweep.rotation.set( 0, o.side * 90 * DEG, 0 );
			const fe = model.node( 'feather_' + o.name );
			if ( fe ) fe.rotation.set( 0, 0, 0 );

		}

		this.slide = model.node( 'slide_seat' );

		// ---- the rower: a jointed wooden lay figure, hands on the handles (not polished: prompt 12 replaces it)
		this.figure = new LayFigure( world.mats, { torso: 0.25, head: 0.2, armUL: 0.085, armLL: 0.07, armUR: 0.085, armLR: 0.07, legUL: 0.13, legLL: 0.1, legUR: 0.13, legLR: 0.1 } );
		this.root.add( this.figure.group );

		this.s = rowState();
		this.rower = makeRower();
		this.follower = makeFollower();
		this.run = new Run();
		this.float = { y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0 };
		this.ends = { bow: 0, stern: 0, arm: 1 };
		this.acc = 0;
		this.speed = 0;
		this.lastCount = null;
		this.intent = { rate: 0, ampL: 1, ampR: 1, steer: 0, hold: false, finishNow: false };
		this.follow = { active: false, phase: 0, rate: 0, effort: 0.6, steer: 0, hold: false, u: 0 };
		this.mode = 'keys'; // who is rowing: 'body' (the blades follow the hands) or 'keys' (a stroke cycle)
		this.working = false;
		this.aground = false;
		this.pushOff = 0;
		this.shipped = 1; // 1 = oars shipped (at the berth), 0 = in the oarlocks
		this.legs = 1;
		// the last counted stroke, and the outing so far
		this.last = { quality: 0, length: 0, hinge: 0, rate: 0, metres: 0, force: 0, t: 0 };
		this.strokes = 0;
		this.distAtStroke = 0;
		this.peakForce = 0;
		this.keyStroke = 0;
		this.bowAcc = 0;
		this.seen = 0; // seconds aboard
		this.moor();
		world.scene.add( this.root );

	}

	get berth() { return this.world.berths[ this.id ]; }

	moor() {

		const b = this.berth;
		this.s = rowState( b.x, b.z, b.psi );
		this.rower = makeRower();
		this.follower = makeFollower();
		this.run.reset();
		this.acc = 0;

	}

	// stepping aboard: push off from the float (the boat is shoved a couple of metres clear, sideways)
	enter() {

		this.pushOff = 1.8;
		this.coxHeading = null;
		this.coxTarget = null;
		this.lastCount = null;
		this.seen = 0;
		this.strokes = 0;
		this.distAtStroke = 0;

	}

	// the stroke is read facing the camera unless the player chose side-on (?rowStance=side; the gear sheet)
	stance() { return this.flags && this.flags.get( 'rowStance' ) === 'side' ? 'side' : 'facing'; }

	// the body-input core while aboard: see rowBodyConfig(). `reach` is the player's calibrated
	// reach when a calibration has one (./calibration.ts), else 0: learnt from their own strokes.
	bodyConfig() { return rowBodyConfig( this.stance(), this.calibratedReach ?? 0 ); }

	help() {

		const side = this.stance() === 'side';
		return { title: 'Your body, rowing', lines: [
			{ move: 'Row', does: side ? 'Side-on to the camera: reach both hands forward, pull them back to your ribs. The blades go where your hands are.' : 'Reach both hands forward, pull them back to your ribs. The blades go where your hands are.' },
			{ move: 'Long and steady', does: 'A long stroke with your hips and knees bending is worth most. Steady strokes build her run.' },
			{ move: 'Lean sideways', does: 'Pull harder on one side: she turns the way you lean.' },
			{ move: 'Stop rowing', does: 'She runs on, then slows. Lean while she runs and the inside blade trails: she swings round.' },
			{ move: 'Arms out wide', does: 'Hold water: both blades square, a brake. (Standing, sitting down low does the same.)' },
			{ move: 'Full run, then lift the rate', does: 'The power ten: ten long strokes, and her speed at the tenth.' },
			{ move: 'Keys', does: 'W row · Shift sprint · A / D turn · S hold water' },
		] };

	}

	// ------------------------------------------------------------------ what the player is asking for

	readIntent( ctx, dt = 1 / 60 ) {

		const k = ctx.keys;
		const kb = k.down( 'KeyW' ) || k.down( 'KeyS' ) || k.down( 'KeyA' ) || k.down( 'KeyD' );
		if ( kb ) ctx.keyboardUntil = ctx.now + 1.5;
		const sig = ctx.signal;
		if ( sig && ctx.now > ( ctx.keyboardUntil ?? 0 ) ) {

			const st = sig.stroke, f = this.follow, ax = sig.axes;
			// both arms up is boarding and stepping off, never rowing
			const gesture = ax.armsRaised > 0.5;
			f.active = !! st && st.active && ! gesture;
			f.phase = st ? st.phase : 0;
			f.rate = st ? st.rate : 0;
			// lean to steer (the default). Side-on to the camera a lean is toward or away from the lens,
			// which a camera reads worst: there the boat holds her own course and a lean only nudges it
			f.steer = this.stance() === 'side' ? this.cox( ax.leanX, dt ) : clamp( ax.leanX * 1.3, - 1, 1 );
			// hold water: arms out wide (works seated), or, when not rowing, sitting down low
			f.hold = ( ax.armsOut > 0.7 && ax.armsRaised < 0.35 ) || ( ! f.active && ax.crouch > 0.5 );
			if ( st && this.lastCount !== null && st.count > this.lastCount ) this.counted( ctx, st.quality ?? 0.6, st.length ?? 0.6, st.hinge ?? 0, st.rate, ( st.ampL + st.ampR ) / 2 );
			this.lastCount = st ? st.count : null;
			f.effort = this.run.effort( this.strokes ? this.last.quality : 0.6, this.strokes ? this.last.length : 0.6 );
			this.mode = 'body';
			ctx.source = 'body';

		} else {

			const it = this.intent;
			it.finishNow = false;
			const sprint = k.down( 'ShiftLeft' ) || k.down( 'ShiftRight' );
			it.rate = k.down( 'KeyW' ) ? ( sprint ? 34 / 60 : 24 / 60 ) : 0;
			it.ampL = it.ampR = 1;
			it.steer = ( k.down( 'KeyD' ) ? 1 : 0 ) - ( k.down( 'KeyA' ) ? 1 : 0 );
			it.hold = k.down( 'KeyS' );
			this.lastCount = null;
			this.mode = 'keys';
			ctx.source = 'keyboard';

		}

	}

	// the cox (side-on stance): steer for the event's mark when there is one (events/row sets
	// coxTarget), else hold the heading she had, which a lean turns slowly
	cox( lean, dt ) {

		const s = this.s;
		if ( this.coxHeading === undefined || this.coxHeading === null ) this.coxHeading = s.psi;
		const t = this.coxTarget;
		if ( t ) this.coxHeading = Math.atan2( t.x - s.x, t.z - s.z );
		else this.coxHeading -= lean * 0.5 * dt; // a lean to the right turns her to the right (ψ falls)
		let e = this.coxHeading - s.psi;
		e = Math.atan2( Math.sin( e ), Math.cos( e ) );
		return clamp( - e * 2.4 + lean * 0.5, - 1, 1 );

	}

	// a stroke has been counted (by the tracker, or a key stroke's finish): what it was worth
	counted( ctx, quality, length, hinge, rate, amp = 0 ) {

		const s = this.s;
		// this stroke's own rate: one over the time since the stroke before
		const gap = ctx.now - this.last.t;
		const inst = this.strokes > 0 && gap > 0.6 && gap < 4 ? 1 / gap : undefined;
		this.strokes ++;
		const metres = s.distance - this.distAtStroke;
		this.distAtStroke = s.distance;
		this.last = { quality, length, hinge, rate, metres, force: this.peakForce, t: ctx.now, amp };
		if ( this.onStroke ) this.onStroke( this.last );
		this.peakForce = 0;
		const ch = this.run.stroke( { quality, length, rate, inst, speed: this.speed } );
		this.publish( ctx, ch );
		if ( ctx.bus ) ctx.bus.emit( 'stroke', { craft: this.id, force: this.last.force, quality, rate, tier: this.run.tier, length } );

	}

	publish( ctx, ch ) {

		if ( ! ctx.bus ) return;
		if ( ch.tier ) ctx.bus.emit( 'row:run', { craft: this.id, tier: ch.tier.tier } );
		if ( ch.tenStroke ) ctx.bus.emit( 'row:powerten', { craft: this.id, stroke: ch.tenStroke.n, speed: ch.tenStroke.speed } );
		// (what a listener cannot work out from those two is kept here for the interface: see module.ts)
		if ( ch.tenBegan ) this.tenBeganAt = ctx.now;
		if ( ch.tenDone ) this.tenDoneAt = ctx.now;
		if ( ch.tenAbandoned ) this.tenDoneAt = null;

	}

	// ------------------------------------------------------------------ per frame

	// Hand the closed hull volume to the renderer, once: the sea is then not drawn behind its
	// nearest face, which is what keeps the water out of the boat
	keepDry() {

		if ( this.dry || ! this.model.maskGeometry ) return this.dry;
		const sr = this.world.app && this.world.app.sceneRenderer;
		if ( ! sr || ! sr.addHullMask ) return false;
		sr.addHullMask( this.model.maskGeometry, this.root );
		this.dry = true;
		return true;

	}

	// The sea toward her bow and her stern: two points of Tidewater's water query of her own (the fleet
	// asks for one, amidships). Only a boat whose spec asks (floatEnds: the 8 m shell; the query has 64
	// points for the whole game, and a 4 m boat with 40 cm of freeboard does not need them). Answers
	// come back a few frames late, like the fleet's; until the first has come, or if the query has no
	// room left, there is no answer and she floats on the one point.
	waterAtEnds() {

		const q = this.world.app && this.world.app.query;
		if ( ! this.spec.floatEnds || ! q || ! q.allocate || this.endSlot === - 1 ) return null;
		if ( this.endSlot === undefined ) {

			try { this.endSlot = q.allocate( 'arcade:row:' + this.id, 2 ); } catch ( e ) { this.endSlot = - 1; return null; }
			this.endSince = q.version;

		}

		const s = this.s, arm = this.h.lengthM * 0.3, lead = this.speed > 0.2 ? q.latency : 0;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		const cx = s.x + fx * s.u * lead, cz = s.z + fz * s.u * lead;
		q.setPoint( this.endSlot, cx + fx * arm, cz + fz * arm );
		q.setPoint( this.endSlot + 1, cx - fx * arm, cz - fz * arm );
		if ( ! q.cpuValid || q.version < this.endSince + 3 ) return null;
		const bow = q.cpu[ this.endSlot * 4 ], stern = q.cpu[ ( this.endSlot + 1 ) * 4 ];
		if ( ! Number.isFinite( bow ) || ! Number.isFinite( stern ) ) return null;
		this.ends.bow = bow; this.ends.stern = stern; this.ends.arm = arm;
		return this.ends;

	}

	update( dt, ctx, active ) {

		if ( ! this.dry ) this.keepDry();
		const S = this.spec, s = this.s, h = this.h;
		if ( active ) {

			this.seen += dt;
			this.readIntent( ctx, dt );
			const px = s.x, pz = s.z;
			if ( this.pushOff > 0 ) {

				// away from the float: the float lies along x, so "away" is −z for the boats on its shore side
				const k = Math.min( this.pushOff, 1 ) * 1.5 * dt;
				s.z -= k;
				this.pushOff -= dt;

			}

			s.dragScale = this.run.dragScale();
			this.acc += Math.min( dt, 0.1 );
			const hstep = 1 / 120;
			let catchNow = false, releaseNow = false;
			while ( this.acc >= hstep ) {

				if ( this.mode === 'body' ) { this.follow.u = s.u; rowerFollow( h, this.rower, this.follower, this.follow, hstep ); }
				else { rowerStep( h, this.rower, this.intent, hstep ); this.intent.finishNow = false; }
				rowStep( h, s, this.rower.oars, hstep, ctx.wind );
				this.peakForce = Math.max( this.peakForce, Math.abs( s.bladeForce[ 0 ] ), Math.abs( s.bladeForce[ 1 ] ) );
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
			this.publish( ctx, this.run.update( dt, this.rower.rowing ) );
			if ( catchNow ) { this.splash( ctx, 0.9, true ); ctx.events.push( { type: 'catch', craft: this.id } ); }
			if ( releaseNow ) {

				this.splash( ctx, 0.6, false );
				// the blades leave the water: the third moment of a stroke (the catch, the drive, the release).
				// For a body the stroke is COUNTED a little later, when the tracker is sure of the finish
				if ( ctx.bus ) ctx.bus.emit( 'row:release', { craft: this.id, speed: Math.round( this.speed * 100 ) / 100 } );
				// a key stroke counts at its finish (the tracker counts the body's own)
				if ( this.mode === 'keys' ) this.counted( ctx, 0.75, 1, 0, this.rower.rate );

			}

			this.bowWave( ctx, dt );
			this.shipped = Math.max( 0, this.shipped - dt / 0.7 );

		} else {

			// lying at the berth: oars shipped, the boat held by its lines
			const b = this.berth;
			s.x += ( b.x - s.x ) * Math.min( 1, dt * 2 );
			s.z += ( b.z - s.z ) * Math.min( 1, dt * 2 );
			s.psi = b.psi; s.u = s.v = s.w = 0;
			this.rower.rowing = false;
			for ( const o of this.rower.oars ) { o.angle += ( 0.25 - o.angle ) * Math.min( 1, dt * 3 ); o.depth = 0; o.rate = 0; }
			this.rower.feather = 1;
			this.working = false;
			this.speed = 0;
			this.shipped = Math.min( 1, this.shipped + dt / 0.7 );

		}

		// ---- floating: heave, pitch and roll follow the water under the hull (a damped spring).
		// A long hull lies across several waves at once: her height and trim come from the sea at
		// three places along her (amidships, and toward each end), not from the slope at one point,
		// which pitched an 8 m shell like a cork and put her deck ends under in the harbour's chop
		const w = ctx.water( this ), ends = this.waterAtEnds();
		const f = this.float, om = S.freq, z = 0.55;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		const ny = Math.max( w.ny, 0.3 );
		const slopeR = - ( w.nx * - fz + w.nz * fx ) / ny;
		const slopeF = ends ? ( ends.bow - ends.stern ) / ( 2 * ends.arm ) : - ( w.nx * fx + w.nz * fz ) / ny;
		const level = ends ? 0.5 * w.h + 0.25 * ( ends.bow + ends.stern ) : w.h;
		const sub = Math.min( dt, 1 / 30 );
		// rowing adds its own motion: the bow lifts a little on the drive, the stern squats at speed
		const drive = active ? clamp( ( s.thrust || 0 ) / 500, - 0.5, 1 ) : 0;
		// empty at her berth she rides high; she settles as the rower steps in
		const draft = S.draft + ( S.draftLight - S.draft ) * this.shipped;
		const tgt = [ level - draft, Math.atan( slopeF ) * 0.9 + drive * 0.012, - Math.atan( slopeR ) * 0.9 - ( active ? s.w * 0.06 : 0 ) ];
		f.vy += ( om * om * ( tgt[ 0 ] - f.y ) - 2 * z * om * f.vy ) * sub; f.y += f.vy * sub;
		f.vp += ( om * om * ( tgt[ 1 ] - f.pitch ) - 2 * z * om * f.vp ) * sub; f.pitch += f.vp * sub;
		f.vr += ( om * om * ( tgt[ 2 ] - f.roll ) - 2 * z * om * f.vr ) * sub; f.roll += f.vr * sub;
		setPose( this.root, s.x, f.y, s.z, s.psi, f.pitch, f.roll );

		this.poseOars();
		this.poseSeat();
		this.root.updateMatrixWorld( true );
		// the rower is the player: an unmanned boat at her berth is empty
		const manned = active || this.shipped < 0.999;
		this.figure.group.visible = manned;
		if ( manned ) { this.poseFigure( active ); this.root.updateMatrixWorld( true ); }

	}

	// the dip of a working oar below level: clear of the water on the recovery, buried on the drive
	dipOf( c ) { const S = this.spec; return S.dipOut + ( S.dipIn - S.dipOut ) * c.depth; }

	// the oars: in the oarlocks they follow the rower (swing about the pin, lift, feather); shipped
	// (at the berth) they lie inboard along the boat. `shipped` eases between the two.
	poseOars() {

		const S = this.spec, k = this.shipped * this.shipped * ( 3 - 2 * this.shipped );
		for ( let i = 0; i < 2; i ++ ) {

			const o = this.oars[ i ], c = this.rower.oars[ i ], r = o.rig;
			if ( ! o.sweep ) continue;
			const m = r.moored || r.lock;
			o.sweep.position.set( r.lock[ 0 ] + ( m[ 0 ] - r.lock[ 0 ] ) * k, r.lock[ 1 ] + ( m[ 1 ] - r.lock[ 1 ] ) * k, r.lock[ 2 ] + ( m[ 2 ] - r.lock[ 2 ] ) * k );
			const sweep = o.sgn * c.angle, shippedSweep = r.mooredSweepDeg * DEG;
			o.sweep.rotation.set( 0, sweep + ( shippedSweep - sweep ) * k, 0 );
			o.lift.rotation.set( 0, 0, - o.sgn * this.dipOf( c ) * ( 1 - k ) );
			o.feather.rotation.set( o.sgn * S.squareTurn * ( 1 - this.rower.feather ) * ( 1 - k ), 0, 0 );

		}

	}

	// how far through the stroke the oars are: 0 at the catch, 1 at the finish; the legs drive first
	poseSeat() {

		const h = this.h, r = this.rower;
		const a0 = h.oar.catchDeg * DEG, a1 = h.oar.finishDeg * DEG;
		this.q = clamp( ( ( r.oars[ 0 ].angle + r.oars[ 1 ].angle ) / 2 - a0 ) / ( a1 - a0 ), 0, 1 );
		this.legs = clamp( this.q / 0.6, 0, 1 );
		if ( this.slide ) {

			const sl = this.spec.rig.slide;
			this.slide.position.z = sl.base[ 2 ] + sl.travelM * ( this.legs - 0.5 );

		}

	}

	// the handle end of a working oar, in the model frame (from the drawn grip node)
	handle( i ) {

		const o = this.oars[ i ];
		if ( ! o.grip ) return [ 0, 0.6, 0 ];
		o.grip.getWorldPosition( _g );
		this.root.worldToLocal( _g );
		return [ _g.x, _g.y, _g.z ];

	}

	// both grips and the seat in WORLD metres, as they are this frame (for whoever seats a character: prompt 12)
	grips() {

		const out = [];
		for ( let i = 0; i < 2; i ++ ) { const o = this.oars[ i ]; if ( o.grip ) { o.grip.getWorldPosition( _g ); out.push( [ _g.x, _g.y, _g.z ] ); } }
		const seat = seatOf( this.spec, this.legs );
		_g.set( seat[ 0 ], seat[ 1 ], seat[ 2 ] );
		this.root.localToWorld( _g );
		return { port: out[ 0 ], starboard: out[ 1 ], seat: [ _g.x, _g.y, _g.z ] };

	}

	bladeWorld( i, out ) {

		const o = this.oars[ i ];
		if ( o.blade ) { o.blade.getWorldPosition( out ); return out; }
		return out.set( this.s.x, 0, this.s.z );

	}

	poseFigure( active ) {

		const S = this.spec, fg = this.figure, r = this.rower;
		const q = this.q ?? 1, legs = this.legs;
		const lean = active || r.rowing ? ( - 28 + 46 * clamp( ( q - 0.25 ) / 0.6, 0, 1 ) ) * DEG : 4 * DEG; // − toward the stern (the rower faces aft)
		const seat = seatOf( S, legs );
		const hip = [ 0, seat[ 1 ] + 0.09, seat[ 2 ] ];
		const torso = 0.5;
		const sh = [ 0, hip[ 1 ] + Math.cos( lean ) * torso, hip[ 2 ] + Math.sin( lean ) * torso ];
		fg.bone( 'torso', hip, sh );
		fg.bone( 'head', [ sh[ 0 ], sh[ 1 ] + 0.06, sh[ 2 ] + Math.sin( lean ) * 0.03 ], [ sh[ 0 ], sh[ 1 ] + 0.3, sh[ 2 ] + Math.sin( lean ) * 0.08 ] );
		const shipped = this.shipped > 0.5;
		for ( let i = 0; i < 2; i ++ ) {

			const sgn = i === 0 ? 1 : - 1, side = i === 0 ? 'L' : 'R';
			const shoulder = [ sgn * 0.19, sh[ 1 ] - 0.03, sh[ 2 ] ];
			// at the berth the hands rest on the knees; in the oarlocks they hold the handles
			const hand = shipped ? [ sgn * 0.16, hip[ 1 ] + 0.14, hip[ 2 ] - 0.3 ] : this.handle( i );
			const elbow = bend( shoulder, hand, 0.3, 0.29, [ sgn * 0.6, - 0.7, 0.35 ] );
			fg.bone( 'armU' + side, shoulder, elbow );
			fg.bone( 'armL' + side, elbow, hand );
			const hipJ = [ sgn * 0.1, hip[ 1 ] - 0.02, hip[ 2 ] ];
			const foot = [ sgn * 0.11, S.feet[ 1 ] + 0.04, S.feet[ 2 ] ];
			const knee = bend( hipJ, foot, 0.46, 0.46, [ sgn * 0.12, 1, - 0.1 ] );
			fg.bone( 'legU' + side, hipJ, knee );
			fg.bone( 'legL' + side, knee, foot );

		}

	}

	// the catch and the release. Entry: a small plop thrown forward. Release: water flung aft off the
	// blade, and the PUDDLE it leaves (a slow knot of spray that falls where the blade came out and
	// lies there as foam while the boat runs on: the row of puddles astern is how fast she is going).
	splash( ctx, k, entry ) {

		if ( ! ctx.spray ) return;
		const fx = Math.sin( this.s.psi ), fz = Math.cos( this.s.psi ), u = this.s.u;
		for ( let i = 0; i < 2; i ++ ) {

			if ( this.rower.oars[ i ].depth < 0.05 && ! entry ) continue;
			this.bladeWorld( i, _v );
			_v.y = ctx.waterH + 0.03;
			_w.set( fx * ( entry ? 0.6 : - 1.6 ) + fx * u, 1.1 + 0.6 * k, fz * ( entry ? 0.6 : - 1.6 ) + fz * u );
			ctx.spray.emit( _v, _w, Math.round( 26 * k ), 0.016, SPRAY.DROPLET, { spread: 0.9, jitter: 0.12, life: 0.9 } );
			if ( ! entry ) {

				ctx.spray.emit( _v, _w.multiplyScalar( 0.5 ), 8, 0.05, SPRAY.MIST, { spread: 0.6, jitter: 0.1, life: 0.8 } );
				_w.set( 0, 0.5, 0 );
				ctx.spray.emit( _v, _w, 22, 0.03, SPRAY.SPRAY, { spread: 0.55, jitter: 0.22, life: 0.7 } );

			}

		}

	}

	// the bow wave: a thin sheet peeling off each side of the stem, more of it the faster she goes
	bowWave( ctx, dt ) {

		if ( ! ctx.spray || this.speed < 1.4 ) return;
		const S = this.spec, s = this.s;
		const k = clamp( ( this.speed - 1.4 ) / 3, 0, 1 );
		this.bowAcc += dt * ( 10 + 70 * k );
		const n = Math.floor( this.bowAcc );
		if ( n < 1 ) return;
		this.bowAcc -= n;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		_v.set( 0, S.draft + 0.02, S.rig.hull.bowZ - 0.25 );
		this.root.localToWorld( _v );
		_v.y = ctx.waterH + 0.04;
		for ( const side of [ - 1, 1 ] ) {

			// outward and a little up and forward of the boat's own way
			_w.set( fx * s.u * 0.75 + - fz * side * ( 0.5 + 0.9 * k ), 0.5 + 0.9 * k, fz * s.u * 0.75 + fx * side * ( 0.5 + 0.9 * k ) );
			ctx.spray.emit( _v, _w, n, 0.02, k > 0.5 ? SPRAY.SPRAY : SPRAY.DROPLET, { spread: 0.35, jitter: 0.06, life: 0.6 } );

		}

	}

	// ------------------------------------------------------------------ for the fleet

	pose() { return { x: this.s.x, y: this.float.y, z: this.s.z, psi: this.s.psi }; }

	velocity( out ) {

		const s = this.s, fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		return out.set( fx * s.u - fz * s.v, 0, fz * s.u + fx * s.v );

	}

	// The chase camera. Under way it is low and close behind the stern, so the water goes by near
	// the lens and the hull is seen to surge on each stroke (a soft follow: she pulls away on the
	// drive and the camera comes up on the recovery). Near the float it is higher and further back:
	// the fleet's camera is not kept out of the float or the other craft (CONTRACT.md, section 10).
	camera() {

		const S = this.spec, b = this.berth;
		const home = clamp( 1 - ( Math.hypot( this.s.x - b.x, this.s.z - b.z ) - 10 ) / 14, 0, 1 );
		const c = S.cam, k = clamp( this.speed / 4, 0, 1 );
		const dist = c.dist - 0.5 * k, height = c.height - 0.15 * k;
		return { dist: dist + ( 7.5 - dist ) * home, height: height + ( 2.7 - height ) * home, lookAhead: c.lookAhead + 1.2 * k, lookUp: c.lookUp, stiff: 2.2, follow: 3.4 + 2.6 * home };

	}

	sample() { return { kind: 'row', x: this.s.x, y: this.float.y, z: this.s.z, speed: this.speed, working: false }; }

	gauges() {

		const s = this.s;
		return { speedKnots: this.speed * 1.94384, throttle: clamp( this.rower.rate / 0.6, 0, 1 ), rpm: clamp( Math.max( s.bladeForce[ 0 ], s.bladeForce[ 1 ] ) / 300, 0, 1 ), heading: ( ( Math.atan2( Math.sin( s.psi ), - Math.cos( s.psi ) ) * 180 / Math.PI ) + 360 ) % 360 };

	}

	// strokes, metres, seconds, and the stroke's length against the player's own: no watts, no calories
	readout() {

		const r = this.rower;
		const spm = Math.round( r.rate * 60 );
		const split = this.speed > 0.4 ? 500 / this.speed : 0;
		return [
			[ 'speed', this.speed.toFixed( 1 ) + ' m/s' ],
			[ 'rate', r.rowing && spm > 0 ? spm + ' /min' : '—' ],
			[ 'stroke', this.strokes && this.mode === 'body' ? Math.round( this.last.length * 100 ) + ' % of your reach' : '—' ],
			[ '500 m', split ? Math.floor( split / 60 ) + ':' + String( Math.floor( split % 60 ) ).padStart( 2, '0' ) : '—' ],
		];

	}

	status() { return this.aground ? 'aground' : this.run.ten ? 'power ten' : this.rower.rowing ? 'rowing' : this.speed > 0.3 ? 'running on' : 'at rest'; }

	// one line for the moment
	hint() {

		const t = this.run.ten;
		if ( t ) return { key: String( t.strokes.length ), text: `Power ten: ${ t.strokes.length } of 10. Long strokes` };
		if ( this.run.armed ) return { key: '10', text: 'Full run. Lift the rate for a power ten' };
		return null;

	}

	// for the harness (window.__ARCADE.state().craft) and the interface
	telemetry() {

		const r = this.run, t = r.ten;
		return {
			run: Math.round( r.run * 1000 ) / 1000, tier: r.tier, armed: r.armed, ten: t ? t.strokes.length : null,
			lastTen: r.lastTen ? { speed: Math.round( r.lastTen.speed * 100 ) / 100, full: r.lastTen.full, meanLength: Math.round( r.lastTen.meanLength * 100 ) / 100 } : null,
			strokes: this.strokes, stroke: { quality: this.last.quality, length: this.last.length, hinge: this.last.hinge, metres: Math.round( this.last.metres * 10 ) / 10 },
			rowMode: this.mode, rowing: this.rower.rowing, aground: this.aground, dry: this.dry, distance: Math.round( this.s.distance * 10 ) / 10,
			u: Math.round( this.s.u * 100 ) / 100, oar: Math.round( this.rower.oars[ 0 ].angle * 100 ) / 100, blade: Math.round( this.rower.oars[ 0 ].depth * 100 ) / 100,
			// either working blade in the water this frame (between a catch and its release, holding water, or a blade trailed to turn)
			wet: this.rower.oars[ 0 ].depth > 0.001 || this.rower.oars[ 1 ].depth > 0.001,
		};

	}

	// where a rower sits and holds, in the model frame (./boats.ts): published for prompt 12
	anchors() { return anchorsOf( this.spec ); }

	// what an event needs to know of the boat in hand (events/row/)
	facts() {

		const s = this.s;
		return { id: this.id, x: s.x, z: s.z, psi: s.psi, speed: this.speed, strokes: this.strokes, length: this.last.length, quality: this.last.quality, rate: this.rower.rate, distance: s.distance, run: this.run, body: this.mode === 'body' };

	}

	wakeScale() { return this.spec.wake; }

	canLeave() {

		return this.speed < 1.6 ? { ok: true } : { ok: false, why: 'Slow down to step off' };

	}

}
