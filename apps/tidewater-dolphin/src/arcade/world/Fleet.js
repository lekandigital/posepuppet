// The fleet — every craft that lies at the float, who is using which, and the handing over of the
// input and the camera. One craft at a time is the player; the others lie at their berths, riding
// the same water. The craft are whatever was registered (kernel/craft.ts); the interface they keep
// is the Craft type there. Tidewater's own systems do the rest: the water query gives each hull the sea
// under it, the wake simulation follows whichever boat is moving, the spray system takes the
// splashes, and the walker / dolphin take the player back when they step off.

import { G } from '../../../vendor/tidewater/src/core/Globals.js';
import { Vector3 } from './kit.js';
import { FLOAT, ASHORE } from './DockSite.js';
import { Boarding } from '../kernel/boarding';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const _v = new Vector3(), _aim = new Vector3(), _vel = new Vector3();

export class Fleet {

	// `kernel`: the arcade's kernel (its bus is handed to every craft as ctx.bus)
	constructor( app, world, kernel ) {

		this.app = app;
		this.world = world;
		this.kernel = kernel;
		this.crafts = world.crafts;
		this.active = null;
		this.cameFrom = 'dolphin';
		this.prompt = null; // { key, text } shown in Tidewater's own prompt pill
		this.nearest = null;
		this.events = []; // drained by the arcade (sound, session)
		this.cam = { x: 0, y: 3, z: 0, ready: false, yaw: 0 };
		// which craft is on offer and what an arms-up hold boards (the rule and its tests: kernel/boarding.ts)
		this.boarding = new Boarding();
		this.viewer = { position: new Vector3(), mode: 'boat' };
		this.ctx = {
			keys: app.input, signal: null, frame: null, now: 0, source: 'keyboard', keyboardUntil: 0, events: this.events, bus: kernel ? kernel.bus : null,
			terrain: ( x, z ) => app.terrainData.heightAt( x, z ), colliders: app.colliders, spray: app.spray,
			wind: { x: 0, z: 0 }, waterH: 0,
			water: ( craft ) => this.waterAt( craft ),
		};
		// ---- water under each hull: one query point per craft (height and surface normal)
		this.slot = app.query.allocate( 'arcade', Math.max( this.crafts.length, 1 ) );
		this.waterCache = this.crafts.map( () => ( { h: 0, nx: 0, ny: 1, nz: 0 } ) );
		// ---- the wake follows the active watercraft: a stand-in for the boat the wake simulation reads
		this.wakeProxy = { position: new Vector3(), velocity: new Vector3(), driven: false, throttle: 0, rpm: 0, forward: ( out ) => out.set( Math.sin( this._psi ), 0, Math.cos( this._psi ) ) };
		this._psi = 0;
		this._wakeHome = null;

	}

	// before query.update(): where each hull will be when the answer comes back
	queueQueries() {

		const q = this.app.query, lead = q.latency;
		for ( let i = 0; i < this.crafts.length; i ++ ) {

			const c = this.crafts[ i ], p = c.pose();
			let x = p.x, z = p.z;
			if ( c === this.active && c.velocity ) { c.velocity( _vel ); x += _vel.x * lead; z += _vel.z * lead; }
			q.setPoint( this.slot + i, x, z );

		}

	}

	waterAt( craft ) {

		const i = this.crafts.indexOf( craft ), q = this.app.query, w = this.waterCache[ i ];
		if ( q.cpuValid ) {

			const k = ( this.slot + i ) * 4, c = q.cpu;
			if ( Number.isFinite( c[ k ] ) ) {

				w.h = c[ k ];
				w.nx = Number.isFinite( c[ k + 1 ] ) ? c[ k + 1 ] : 0;
				w.nz = Number.isFinite( c[ k + 2 ] ) ? c[ k + 2 ] : 0;
				w.ny = Math.sqrt( Math.max( 1 - w.nx * w.nx - w.nz * w.nz, 0.05 ) );

			}

		}

		return w;

	}

	byId( id ) { return this.crafts.find( ( c ) => c.id === id ) || null; }

	// ------------------------------------------------------------------ boarding and stepping off

	// where the player is now (dolphin or Tidewater's walker / boat)
	playerPos() {

		const a = this.app;
		if ( a.playerMode === 'dolphin' ) { const s = a.dolphin.state(); return { x: s.x, y: s.y, z: s.z }; }
		const p = a.player.mode === 'boat' || a.player.mode === 'deck' ? a.boatCtl.position : a.player.position;
		return { x: p.x, y: p.y, z: p.z };

	}

	board( id ) {

		const c = typeof id === 'string' ? this.byId( id ) : id;
		if ( ! c || this.active === c ) return false;
		const a = this.app;
		if ( this.active ) this.release();
		else this.cameFrom = a.playerMode === 'dolphin' ? 'dolphin' : 'walk';
		a.enterArcade();
		this.active = c;
		c.moor();
		if ( c.enter ) c.enter( this.ctx );
		this.cam.ready = false;
		this.boarding.reset();
		// the wake follows this craft now (water craft only), at its own strength
		if ( c.wakeScale && a.wake ) {

			if ( ! this._wakeHome ) this._wakeHome = { boat: a.wake.boat, amplitude: a.wake.amplitude.value, sourceGain: a.wake.sourceGain, foamGain: a.wake.foamGain.value };
			a.wake.boat = this.wakeProxy;

		}

		a.camera.fov = c.fov || 58;
		a.camera.updateProjectionMatrix();
		this.events.push( { type: 'board', craft: c.id, kind: c.kind, name: c.name } );
		return true;

	}

	// put the active craft back on its berth and forget it (the player is handled by the caller).
	// `forced`: the craft was given up where it was (Backspace, a change of play mode), not tied up
	release( forced = true ) {

		const c = this.active, a = this.app;
		if ( ! c ) return;
		if ( c.leave ) c.leave( this.ctx );
		c.moor();
		this.active = null;
		if ( this._wakeHome && a.wake ) {

			a.wake.boat = this._wakeHome.boat;
			a.wake.amplitude.value = this._wakeHome.amplitude;
			a.wake.sourceGain = this._wakeHome.sourceGain;
			a.wake.foamGain.value = this._wakeHome.foamGain;
			this._wakeHome = null;

		}

		this.events.push( { type: 'leave', craft: c.id, kind: c.kind, forced } );

	}

	// step off: back to what the player was (the walker on the float, or the dolphin beside it)
	leave( force = false ) {

		const c = this.active, a = this.app;
		if ( ! c ) return false;
		if ( ! force ) {

			const ok = c.canLeave ? c.canLeave( this.ctx ) : { ok: true };
			if ( ! ok.ok ) { this.events.push( { type: 'refuse', craft: c.id, why: ok.why } ); return false; }

		}

		const p = c.pose();
		const nearFloat = Math.abs( p.z - FLOAT.z ) < 16 && p.x > FLOAT.xWest - 14 && p.x < FLOAT.xEast + 6;
		this.release( force );
		if ( this.cameFrom === 'walk' ) a.leaveArcade( 'walk', { x: ASHORE.x, z: ASHORE.z, yaw: ASHORE.yaw } );
		else {

			// the dolphin surfaces where the craft was left if that is open water, else off the float
			const open = ! nearFloat && a.terrainData.heightAt( p.x, p.z ) < - 2.5;
			const x = open ? p.x : 36, z = open ? p.z : FLOAT.z + 20;
			a.dolphin.placeAt( x, z, - 1.2, open ? p.psi : 0 );
			a.leaveArcade( 'dolphin' );

		}

		return true;

	}

	// ------------------------------------------------------------------ per frame (before rendering)

	drive( dt, paused ) {

		const a = this.app, ctx = this.ctx;
		ctx.now += dt;
		const wd = G.windDir.value, ws = G.windSpeed.value;
		ctx.wind.x = wd.x * ws; ctx.wind.z = wd.y * ws;
		ctx.waterH = a.cameraWaterHeight ?? 0;
		ctx.signal = a.arcade ? a.arcade.body.latestSignal() : null;
		ctx.frame = a.arcade ? a.arcade.body.latestFrame() : null;
		// a body signal that has gone stale is no signal
		if ( ctx.signal && a.arcade && a.arcade.signalAgeMs() > 400 ) ctx.signal = null;

		for ( const c of this.crafts ) c.update( dt, ctx, c === this.active && ! paused );

		const c = this.active;
		if ( c ) {

			const p = c.pose();
			this.viewer.position.set( p.x, p.y, p.z );
			this.viewer.mode = c.kind === 'ride' ? 'walk' : 'boat';
			if ( c.wakeScale && a.wake && this._wakeHome ) {

				this._psi = p.psi;
				this.wakeProxy.position.set( p.x, p.y, p.z );
				c.velocity( this.wakeProxy.velocity );
				const k = c.wakeScale();
				this.wakeProxy.driven = k > 0 && this.wakeProxy.velocity.length() > 0.4;
				this.wakeProxy.throttle = 0; this.wakeProxy.rpm = 0;
				a.wake.amplitude.value = this._wakeHome.amplitude * k;
				a.wake.foamGain.value = this._wakeHome.foamGain * Math.min( 1, k * 2.5 );

			}

			if ( ! paused ) this.chase( dt, c, p );
			this.steppingOff( dt, c, p );

		} else this.lookForCraft( dt );

	}

	// the chase camera: behind and above, swinging round after the heading, never under the sea or the ground
	chase( dt, c, p ) {

		const a = this.app, cam = this.cam, K = c.camera();
		const fx = Math.sin( p.psi ), fz = Math.cos( p.psi );
		if ( ! cam.ready ) { cam.yaw = p.psi; cam.ready = true; cam.x = p.x - fx * K.dist; cam.z = p.z - fz * K.dist; cam.y = p.y + K.height; }
		let d = p.psi - cam.yaw;
		d = Math.atan2( Math.sin( d ), Math.cos( d ) );
		cam.yaw += d * ( 1 - Math.exp( - dt * ( K.stiff ?? 2.5 ) ) );
		const cx = Math.sin( cam.yaw ), cz = Math.cos( cam.yaw );
		const tx = p.x - cx * K.dist, tz = p.z - cz * K.dist, ty = p.y + K.height + ( K.rise ?? 0 );
		const k = 1 - Math.exp( - dt * ( K.follow ?? 6 ) );
		cam.x += ( tx - cam.x ) * k; cam.z += ( tz - cam.z ) * k; cam.y += ( ty - cam.y ) * k;
		const floor = Math.max( ( a.cameraWaterHeight ?? 0 ) + 0.45, a.terrainData.heightAt( cam.x, cam.z ) + 0.6 );
		if ( cam.y < floor ) cam.y = floor;
		a.camera.position.set( cam.x, cam.y, cam.z );
		a.camera.up.set( 0, 1, 0 );
		_aim.set( p.x + fx * K.lookAhead, p.y + ( K.lookUp ?? 0.6 ), p.z + fz * K.lookAhead );
		a.camera.lookAt( _aim );
		a.camera.updateMatrixWorld( true );

	}

	// what the body is doing with its arms, for the boarding gesture
	armsInput() {

		const s = this.ctx.signal;
		return { up: !! s && s.axes.armsRaised > 0.7 && s.confidence > 0.5, raised: s ? s.axes.armsRaised : null };

	}

	// where the player is and which way they face (the dolphin's own heading; the walker's view)
	playerFacing() {

		const a = this.app, p = this.playerPos();
		if ( a.playerMode === 'dolphin' ) p.heading = a.dolphin.state().yaw;
		else { a.camera.getWorldDirection( _aim ); p.heading = Math.hypot( _aim.x, _aim.z ) > 0.2 ? Math.atan2( _aim.x, _aim.z ) : null; }
		return p;

	}

	// a craft as the boarding rule sees it: its boarding point, the line of hull either side, its reach
	candidate( c, swimming ) {

		const q = c.pose();
		let x = q.x, y = q.y, z = q.z;
		// a big craft supplies its own boarding point: the aircraft's dock-facing float.
		// (A flying animal's is on the water, while it sits on a cliff or a lighthouse's rail: it is boarded at its
		// boarding point's HEIGHT too, or its own height puts it out of every swimmer's reach. kernel(request), 05.)
		if ( c.boardAt ) { c.boardAt( _v ); x = _v.x; z = _v.z; if ( c.kind === 'bird' ) y = _v.y; }
		return { id: c.id, x, y, z, psi: q.psi, span: c.boardSpan ?? 0, radius: c.boardRadius + ( swimming ? 2 : 0 ) };

	}

	// Which craft is on offer, and boarding it. The rule is kernel/boarding.ts: the craft the player
	// is alongside (then the one they face), held steady; Enter boards it; both arms up boards the
	// craft the player was answering when they began to raise them (a swimmer glides on several
	// metres meanwhile); N offers the next craft within reach.
	lookForCraft( dt ) {

		const a = this.app;
		this.prompt = null;
		this.nearest = null;
		if ( a.freeCam || ( a.arcade && a.arcade.modalOpen() ) ) { this.boarding.reset(); return; }
		const swimming = a.playerMode === 'dolphin';
		const out = this.boarding.update( dt, this.playerFacing(), this.crafts.map( ( c ) => this.candidate( c, swimming ) ), {
			...this.armsInput(), next: a.input.hit( 'KeyN' ),
			// Tidewater's walker has its own E prompt (its boat, ladders, the stalls): never talk over it
			suppress: ! swimming && !! a.player.prompt,
		} );
		const target = out.target ? this.byId( out.target ) : null;
		this.nearest = target;
		if ( ! target ) return;
		this.prompt = { key: '↵', text: `${ target.boardText || 'Board the ' + target.name.toLowerCase() } · Enter, or raise both arms${ out.several ? ' · N for the next craft' : '' }` };
		if ( a.input.hit( 'Enter' ) || a.input.hit( 'NumpadEnter' ) || out.fired ) this.board( target );

	}

	steppingOff( dt, c, p ) {

		const a = this.app;
		const b = this.world.berths[ c.id ];
		const home = c.homeRadius ?? 16;
		const near = Math.hypot( p.x - b.x, p.z - b.z ) < home || ( Math.abs( p.z - FLOAT.z ) < 9 && p.x > FLOAT.xWest - 6 && p.x < FLOAT.xEast + 3 );
		const can = c.canLeave ? c.canLeave( this.ctx ) : { ok: true };
		this.prompt = null;
		// the craft's own advice for the moment (how to start her, when to lift off), if it has any
		const hint = c.hint ? c.hint( this.ctx ) : null;
		if ( near && can.ok ) this.prompt = hint ? { key: hint.key, text: `${ hint.text } · Enter to step off` } : { key: '↵', text: `${ c.leaveText || 'Tie up and step off' } · Enter, or raise both arms` };
		else if ( hint ) this.prompt = hint;
		else if ( near && can.why ) this.prompt = { key: '…', text: can.why };
		// (arms held up before she is near enough or slow enough: the hold waits, and steps off when she is)
		const gesture = c.kind === 'bird' ? false : this.boarding.aboard( dt, this.armsInput(), near && can.ok ).fired;
		if ( near && can.ok && ( a.input.hit( 'Enter' ) || a.input.hit( 'NumpadEnter' ) || gesture ) ) this.leave();
		// Backspace: give the craft up wherever it is (it is brought back to its berth)
		else if ( a.input.hit( 'Backspace' ) ) this.leave( true );

	}

	sample() {

		return this.active ? this.active.sample() : null;

	}

}
