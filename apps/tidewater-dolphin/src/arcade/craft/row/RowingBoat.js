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
import { RowWater } from './water.js';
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
		this.seaRate = { has: false, prev: [ 0, 0, 0 ], v: [ 0, 0, 0 ] }; // how fast the sea under her is rising and tilting
		this.ends = { bow: 0, stern: 0, arm: 1, gb: [ 0, 0 ], gs: [ 0, 0 ] };
		// rowing's two water-query points, shared in time by every rowing boat in this world (./water.js):
		// the shell's ends, and the blades of whichever boat is being rowed
		this.water = world.rowWater || ( world.rowWater = new RowWater() );
		this.endsJob = this.spec.floatEnds ? this.water.job() : null;
		this.bladesJob = this.water.job();
		this.sea = { h: 0, gx: 0, gz: 0 }; // the sea amidships this frame and its slope (dh/dx, dh/dz): where splashes are put
		this.deckSea = null; // the sea against her deck at her worse end, m (above 0: water over the deck); null without end points
		this.shipAcc = 0;
		this.rough = 0.05;
		this.workAcc = [ 0, 0 ];
		this.camRise = 0; this.endsSeen = false; this.seaAtCam = 0; this.seaCamRate = 0; this.camDt = 1 / 60;
		this.windLow = { x: 0, z: 0 };
		this.restT = 0; this.restOn = 0;
		this.dipNow = [ null, null ]; // each working oar's dip as last set against the sea (dipLive)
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
		this.aboard = false;
		this.s = rowState( b.x, b.z, b.psi );
		this.rower = makeRower();
		this.follower = makeFollower();
		this.run.reset();
		this.acc = 0;

	}

	// stepping aboard: push off from the float (the boat is shoved a couple of metres clear, sideways)
	enter() {

		this.aboard = true; // until she is moored again (the fleet moors her when the player leaves)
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

		const q = this.world.app && this.world.app.query, j = this.endsJob;
		if ( ! j ) return null;
		if ( ! q || ! q.allocate || ! this.water.available() ) { j.want = false; return null; }
		const s = this.s, arm = this.h.lengthM * this.spec.floatEnds, lead = this.speed > 0.2 ? q.latency : 0;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		const cx = s.x + fx * s.u * lead, cz = s.z + fz * s.u * lead;
		j.p[ 0 ] = cx + fx * arm; j.p[ 1 ] = cz + fz * arm; j.p[ 2 ] = cx - fx * arm; j.p[ 3 ] = cz - fz * arm;
		j.want = true;
		this.water.step( q );
		if ( this.water.age( j ) > 6 ) return null; // no answer yet, or none lately
		const e = this.ends;
		e.bow = j.h[ 0 ]; e.stern = j.h[ 1 ]; e.arm = arm;
		e.gb[ 0 ] = j.g[ 0 ][ 0 ]; e.gb[ 1 ] = j.g[ 0 ][ 1 ]; e.gs[ 0 ] = j.g[ 1 ][ 0 ]; e.gs[ 1 ] = j.g[ 1 ][ 1 ];
		return e;

	}

	// Ask the sea where it stands at her two blades (the points are shared: ./water.js). Only while
	// someone is aboard with the oars out; the answer is used by dipLive and by the splashes.
	askBlades( active ) {

		const q = this.world.app && this.world.app.query, j = this.bladesJob;
		const out = ( active || this.aboard ) && this.shipped < 0.5 && !! ( this.oars[ 0 ].blade && this.oars[ 1 ].blade );
		j.want = out && !! q && this.water.available();
		if ( ! j.want ) return;
		const s = this.s, lead = this.speed > 0.2 ? q.latency + 0.03 : 0;
		const vx = Math.sin( s.psi ) * s.u * lead, vz = Math.cos( s.psi ) * s.u * lead;
		for ( let i = 0; i < 2; i ++ ) { this.oars[ i ].blade.getWorldPosition( _g ); j.p[ i * 2 ] = _g.x + vx; j.p[ i * 2 + 1 ] = _g.z + vz; }
		this.water.step( q );

	}

	// the sea at blade i: asked of the water when it has answered lately, else the sea amidships
	bladesKnown() { return this.bladesJob.want && this.water.age( this.bladesJob ) <= 6; }
	bladeSea( i ) { return this.bladesKnown() ? this.bladesJob.h[ i ] : this.sea.h; }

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
			// The wind she feels is the wind at the water in the lee of an island, about half of what
			// Tidewater blows at 10 m (a quarter of the force). The whole of it sailed a resting shell
			// off at over a metre a second and blew a rower who was paddling gently in away from the
			// float (row-outing-whole, 2026-12-09).
			this.windLow.x = ctx.wind.x * 0.5; this.windLow.z = ctx.wind.z * 0.5;
			// Resting on her blades: when her rower has stopped and she has run down, the blades are
			// laid on the water, as a sculler does to sit steady, and they hold her against the breeze
			const idle = ! this.rower.rowing && this.rower.oars[ 0 ].depth < 0.01 && this.rower.oars[ 1 ].depth < 0.01;
			this.restT = idle ? this.restT + dt : 0;
			this.restOn += ( ( idle && this.restT > 1.2 && this.speed < 1.2 ? 1 : 0 ) - this.restOn ) * Math.min( 1, dt / 0.6 );
			s.restDrag = this.restOn;
			this.acc += Math.min( dt, 0.1 );
			const hstep = 1 / 120;
			let catchNow = false, releaseNow = false;
			while ( this.acc >= hstep ) {

				if ( this.mode === 'body' ) { this.follow.u = s.u; rowerFollow( h, this.rower, this.follower, this.follow, hstep ); }
				else { rowerStep( h, this.rower, this.intent, hstep ); this.intent.finishNow = false; }
				rowStep( h, s, this.rower.oars, hstep, this.windLow );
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
			this.workWater( ctx, dt );
			this.shipped = Math.max( 0, this.shipped - dt / 0.7 );

		} else if ( this.aboard ) {

			// Someone is aboard and the game is not driving her: the free camera is out (the fleet passes
			// "not active" for the craft in hand then). She stays where she is, her rower still, and
			// floats; her way is kept for when the camera comes back. Without this she was hauled back to
			// her berth with her oars shipped the moment a player pressed F to look around.
			this.working = false;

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
		// for the camera (camera()): the sea where the camera is, and how fast it is rising there
		const seaCam = Number.isFinite( ctx.waterH ) ? ctx.waterH : w.h;
		this.seaCamRate += ( clamp( ( seaCam - this.seaAtCam ) / Math.max( dt, 1 / 240 ), - 3, 3 ) - this.seaCamRate ) * Math.min( 1, dt / 0.15 );
		this.endsSeen = !! ends; this.seaAtCam = seaCam; this.camDt = Math.min( dt, 0.1 );
		const f = this.float, om = S.freq, z = 0.55;
		const fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		const ny = Math.max( w.ny, 0.3 );
		// the surface's slope amidships (dh/dx, dh/dz); with end points, the mean of the three: a long
		// hull lies across the ripples that tilt the sea at any one point (measured in the page: the
		// slope across her at one point reached 20 degrees, the mean of three 9 to 14)
		let gx = - w.nx / ny, gz = - w.nz / ny;
		// how rough the sea is here: its slope at one point, averaged over a few seconds (about 0.04 in a
		// calm, 0.08 in the inner bay on the default day, 0.13 further out). The blades go by it (dipLive)
		this.rough += ( Math.min( Math.hypot( gx, gz ), 0.4 ) - this.rough ) * Math.min( 1, dt / 4 );
		if ( ends ) { gx = ( gx + ends.gb[ 0 ] + ends.gs[ 0 ] ) / 3; gz = ( gz + ends.gb[ 1 ] + ends.gs[ 1 ] ) / 3; }
		this.sea.h = w.h; this.sea.gx = gx; this.sea.gz = gz;
		const slopeR = gx * - fz + gz * fx;
		const slopeF = ends ? ( ends.bow - ends.stern ) / ( 2 * ends.arm ) : gx * fx + gz * fz;
		// Her height: with end points she rides the higher of the sea amidships and the sea at her
		// ends. A straight hull cannot follow a sea that curves under her; the renderer does not let
		// her part it either; so of the two ways to be wrong she bridges a trough on her ends (her
		// middle lifts a little clear) and does not put her deck ends through a crest. Chosen against
		// Tidewater's own default sea recorded along her length (test/arcade/row/sea/breezy.json).
		const level = ends ? Math.max( w.h, 0.5 * ( ends.bow + ends.stern ) ) : w.h;
		const sub = Math.min( dt, 1 / 30 );
		// rowing adds its own motion: the bow lifts a little on the drive, the stern squats at speed
		const drive = active ? clamp( ( s.thrust || 0 ) / 500, - 0.5, 1 ) : 0;
		// empty at her berth she rides high; she settles as the rower steps in
		const draft = S.draft + ( S.draftLight - S.draft ) * this.shipped;
		// Heel: the slope at the hull is no guide to the sea at her blades (recorded: the sea 2.7 m off
		// is nearer the sea amidships than to amidships plus the slope there, 9 cm against 20), and a
		// rower keeps a boat on her feet, so with someone aboard she takes a small part of it
		const heel = active || this.aboard ? S.rollGain : S.rollGainEmpty;
		const tgt = [ level - draft, Math.atan( slopeF ) * ( ends ? 1 : S.pitchGain ) + drive * 0.012, - Math.atan( slopeR ) * heel - ( active ? s.w * 0.06 : 0 ) ];
		// What damps a hull is her speed THROUGH the water, not past the sky: the spring's damping is
		// taken against how fast the sea itself is moving. Damped against a fixed frame she lagged the
		// half-metre swell at the float by up to 20 cm (measured in the page), which is more than a
		// shell's freeboard: her deck went under on every crest. The sea's rate is its change from
		// frame to frame, smoothed (the water query answers in steps, a few frames late).
		const sea = this.seaRate, kq = Math.min( 1, sub / 0.1 );
		for ( let i = 0; i < 3; i ++ ) {

			const raw = sea.has ? clamp( ( tgt[ i ] - sea.prev[ i ] ) / Math.max( dt, 1 / 240 ), - 3, 3 ) : 0;
			sea.v[ i ] += ( raw - sea.v[ i ] ) * kq;
			sea.prev[ i ] = tgt[ i ];

		}

		sea.has = true;
		f.vy += ( om * om * ( tgt[ 0 ] - f.y ) - 2 * z * om * ( f.vy - sea.v[ 0 ] ) ) * sub; f.y += f.vy * sub;
		f.vp += ( om * om * ( tgt[ 1 ] - f.pitch ) - 2 * z * om * ( f.vp - sea.v[ 1 ] ) ) * sub; f.pitch += f.vp * sub;
		f.vr += ( om * om * ( tgt[ 2 ] - f.roll ) - 2 * z * om * ( f.vr - sea.v[ 2 ] ) ) * sub; f.roll += f.vr * sub;
		setPose( this.root, s.x, f.y, s.z, s.psi, f.pitch, f.roll );
		this.shipWater( ctx, ends, dt );

		this.root.updateMatrixWorld( true ); // the oars are set against the sea: they need to know where the hull now is
		this.askBlades( active );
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

	// The dip that puts oar i's blade where the water is. The design angles (dipOf) are right for a
	// boat lying level at her laden draft on flat water; in a sea she heaves, trims, heels, and rides
	// high over a trough, and a blade set by them rows the air on one side and digs on the other
	// (seen in the first stills of her under way). So each frame the blade's middle is measured in
	// the world against the sea amidships (the best guide there is to the sea at the blade without
	// asking the water for it) and the dip is corrected by the difference: one step a frame is enough.
	dipLive( i, c ) {

		const S = this.spec, o = this.oars[ i ];
		if ( this.dipNow[ i ] === null || ! o.blade ) return ( this.dipNow[ i ] = this.dipOf( c ) );
		// The sea at the blade: asked of the water when the shared points have answered lately. When
		// they have not (the query was full, or the answer is late), the sea amidships stands in for it,
		// which is 9 cm out rms in the inner bay and 15 to 24 further out; so then she does what a
		// rower does in a chop: buries the blades deeper and carries them higher the rougher it is
		const known = this.bladesKnown();
		const more = clamp( ( this.rough - 0.03 ) * 1.6, 0, 0.14 ) * ( known ? 0.25 : 1 );
		// (resting on her blades, they lie at the water)
		const clear = ( S.blade.clear + more * 0.6 ) * ( 1 - this.restOn );
		const want = - ( S.blade.buried + more * 0.6 ) * c.depth + clear * ( 1 - c.depth ); // the blade's tip above the sea
		o.blade.getWorldPosition( _g );
		const err = ( _g.y - this.bladeSea( i ) ) - want; // above 0: the blade is too high
		return ( this.dipNow[ i ] = clamp( this.dipNow[ i ] + clamp( err / S.blade.mid, - 0.2, 0.2 ), - 0.6, 0.95 ) );

	}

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
			// (shipped, the oars lie inboard and the sea has no say; the correction starts afresh when they are next put out)
			if ( k > 0.5 ) this.dipNow[ i ] = null;
			o.lift.rotation.set( 0, 0, - o.sgn * ( k > 0.5 ? this.dipOf( c ) : this.dipLive( i, c ) ) * ( 1 - k ) );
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

	// the sea's height near her (within a few metres), from the sea amidships and its slope
	seaNear( x, z ) { return this.sea.h + this.sea.gx * ( x - this.s.x ) + this.sea.gz * ( z - this.s.z ); }

	// When the sea does come over an end of her deck (a steep sea, in the outer bay), it comes over as
	// water does: thrown up and aside. `deckSea` says how far the sea stands above her deck at the
	// worse end (above 0: over it), for the telemetry and the playtests.
	shipWater( ctx, ends, dt ) {

		if ( ! ends ) { this.deckSea = null; return; }
		// She rides ON the sea at her two end points, so it is beyond them, at her very tips, that a
		// steep sea comes over: the sea there is carried on from each end point along its own slope
		const S = this.spec, f = this.float, deck = S.rig.hull.sheerY, half = this.h.lengthM / 2, on = half - ends.arm;
		const fx0 = Math.sin( this.s.psi ), fz0 = Math.cos( this.s.psi ), rise = Math.sin( f.pitch ) * half;
		// (the slope carried on: mostly the surface's own at the end point, which a ripple can stand on
		// end, with a part of the trend from amidships to that end; never more than 27 degrees. Unbounded, one
		// steep ripple once put the sea "133 cm over her deck" for a frame: row-crossing-lazy, 2026-12-09)
		const out = ( local, trend ) => clamp( 0.75 * local + 0.25 * trend, - 0.5, 0.5 ) * on;
		const tipB = ends.bow + out( ends.gb[ 0 ] * fx0 + ends.gb[ 1 ] * fz0, ( ends.bow - this.sea.h ) / ends.arm );
		const tipS = ends.stern + out( - ( ends.gs[ 0 ] * fx0 + ends.gs[ 1 ] * fz0 ), ( ends.stern - this.sea.h ) / ends.arm );
		const overB = tipB - ( f.y + rise ) - deck, overS = tipS - ( f.y - rise ) - deck;
		this.deckSea = Math.max( overB, overS );
		if ( ! ctx.spray || this.deckSea < - 0.02 ) { this.shipAcc = 0; return; }
		this.shipAcc += dt;
		if ( this.shipAcc < 0.12 ) return;
		this.shipAcc = 0;
		const k = clamp( ( this.deckSea + 0.02 ) / 0.15, 0.2, 1 ), sgn = overB > overS ? 1 : - 1;
		const fx = Math.sin( this.s.psi ), fz = Math.cos( this.s.psi );
		_v.set( 0, deck, sgn * ( half - 0.5 ) );
		this.root.localToWorld( _v );
		for ( const side of [ - 1, 1 ] ) {

			_w.set( fx * this.s.u * 0.5 - fz * side * ( 0.8 + 0.8 * k ), 0.9 + 1.2 * k, fz * this.s.u * 0.5 + fx * side * ( 0.8 + 0.8 * k ) );
			ctx.spray.emit( _v, _w, Math.round( 6 + 14 * k ), 0.02, SPRAY.SPRAY, { spread: 0.6, jitter: 0.15, life: 0.7 } );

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
			_v.y = this.bladeSea( i ) + 0.03; // the sea where the blade is (ctx.waterH is the sea at the camera: a metre out in a swell)
			_w.set( fx * ( entry ? 0.6 : - 1.6 ) + fx * u, 1.1 + 0.6 * k, fz * ( entry ? 0.6 : - 1.6 ) + fz * u );
			ctx.spray.emit( _v, _w, Math.round( 26 * k ), 0.016, SPRAY.DROPLET, { spread: 0.9, jitter: 0.12, life: 0.9 } );
			if ( ! entry ) {

				ctx.spray.emit( _v, _w.multiplyScalar( 0.5 ), 8, 0.05, SPRAY.MIST, { spread: 0.6, jitter: 0.1, life: 0.8 } );
				_w.set( 0, 0.5, 0 );
				ctx.spray.emit( _v, _w, 22, 0.03, SPRAY.SPRAY, { spread: 0.55, jitter: 0.22, life: 0.7 } );

			}

		}

	}

	// The water a working blade moves. Tidewater's water is so clear that a buried blade looks, in a
	// picture, exactly like one in the air (found by measuring: the blade in the first stills was 19 cm
	// under and looked dry). So while a blade is pulling, a little white water is left where its loom
	// goes into the sea: the swirl that becomes the puddle. Nothing when the blade is only trailed.
	workWater( ctx, dt ) {

		if ( ! ctx.spray ) return;
		const s = this.s, fx = Math.sin( s.psi ), fz = Math.cos( s.psi );
		for ( let i = 0; i < 2; i ++ ) {

			const c = this.rower.oars[ i ], o = this.oars[ i ], f = Math.abs( s.bladeForce[ i ] || 0 );
			if ( c.depth < 0.6 || f < 30 || ! o.sweep || ! o.blade ) { this.workAcc[ i ] = 0; continue; }
			this.workAcc[ i ] += dt;
			if ( this.workAcc[ i ] < 0.07 ) continue;
			this.workAcc[ i ] = 0;
			// where the oar goes through the surface, between the oarlock and the blade's tip
			o.sweep.getWorldPosition( _v ); o.blade.getWorldPosition( _g );
			const sea = this.bladeSea( i ), t = clamp( ( _v.y - sea ) / Math.max( _v.y - _g.y, 0.05 ), 0.3, 1 );
			_v.lerp( _g, t ); _v.y = sea + 0.02;
			const k = clamp( f / 260, 0.25, 1 );
			// left behind by the boat (the blade is nearly still in the water), lifted a little
			_w.set( - fx * 0.3, 0.25 + 0.35 * k, - fz * 0.3 );
			ctx.spray.emit( _v, _w, Math.round( 3 + 7 * k ), 0.035, SPRAY.SPRAY, { spread: 0.9, jitter: 0.16, life: 0.55 } );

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
		_v.y = this.seaNear( _v.x, _v.z ) + 0.04;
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
		const dist0 = c.dist - 0.5 * k, height0 = c.height - 0.15 * k;
		const dist = dist0 + ( 7.5 - dist0 ) * home, height = height0 + ( 2.7 - height0 ) * home;
		// Keep her in sight, and keep the camera dry. The camera is low, and in the outer bay the sea
		// stands a metre either way. Two recordings of the regatta showed what that does: frames of
		// open sea with a number on them (a crest between the camera and the boat), and frames from
		// under the surface (the sea where the camera is rises up to 2 m/s, the fleet learns its height
		// a few frames late, and its 45 cm of clearance is gone on a slow machine). So the camera is
		// lifted, through the fleet's own `rise`:
		//   - above the sea where the camera is, taken a third of a second ahead at the rate it is rising;
		//   - above the sea amidships and at her stern point;
		//   - and, for the shell, until its line to her deck clears the sea at her stern point, which
		//     lies about half way along that line;
		// each with a margin that grows with how rough it is (70 cm in a calm, a metre in the outer
		// bay). On calm water nothing changes. The fleet still looks at her: she stays in the middle
		// of the picture and the horizon stays level.
		const yb = this.float.y, yt = yb + 0.3, margin = 0.6 + 3 * this.rough;
		let need = Math.max( this.seaAtCam + Math.max( 0, this.seaCamRate ) * 0.35, this.sea.h ) + margin;
		if ( this.endsSeen ) {

			const f = clamp( this.ends.arm / dist, 0.3, 0.9 );
			need = Math.max( need, this.ends.stern + margin * 0.6, yt + ( this.ends.stern + 0.25 - yt ) / f );

		}

		const want = clamp( need - ( yb + height ), 0, 3.5 );
		// Up at once; down over about four seconds. The next crest is a few seconds behind this one, and
		// a camera that came straight back down was caught by it (a third recording: still lost her in
		// six frames of 48 and went under in two). Held up, it rides above the sea it is in: about half
		// a metre higher than on calm water in the inner bay, a metre and a half in the open sea.
		const dt = this.camDt;
		this.camRise += ( want - this.camRise ) * ( want > this.camRise ? 1 - Math.exp( - dt / 0.06 ) : 1 - Math.exp( - dt / 4 ) );
		return { dist, height, rise: this.camRise, lookAhead: c.lookAhead + 1.2 * k, lookUp: c.lookUp, stiff: 2.2, follow: 3.4 + 2.6 * home };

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
			// the sea against her deck at her worse end, m (above 0: water over the deck); null for a boat that floats on one point
			deckSea: this.deckSea === null ? null : Math.round( this.deckSea * 100 ) / 100,
			// the blades are being set against the sea asked for AT them (false: against the sea amidships)
			bladesKnown: this.bladesKnown(),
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
