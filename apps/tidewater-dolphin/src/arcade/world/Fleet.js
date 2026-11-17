// The fleet — every craft that lies at the float, who is using which, and the handing over of the
// input and the camera. One craft at a time is the player; the others lie at their berths, riding
// the same water. Tidewater's own systems do the rest: the water query gives each hull the sea
// under it, the wake simulation follows whichever boat is moving, the spray system takes the
// splashes, and the walker / dolphin take the player back when they step off.

import { G } from '../../../vendor/tidewater/src/core/Globals.js';
import { Vector3 } from './kit.js';
import { FLOAT, BERTHS, ASHORE } from './DockSite.js';

const clamp = ( x, a, b ) => Math.min( Math.max( x, a ), b );
const _v = new Vector3(), _aim = new Vector3(), _vel = new Vector3();

export class Fleet {

	constructor( app, world ) {

		this.app = app;
		this.world = world;
		this.crafts = world.crafts;
		this.active = null;
		this.cameFrom = 'dolphin';
		this.prompt = null; // { key, text } shown in Tidewater's own prompt pill
		this.nearest = null;
		this.events = []; // drained by the arcade (sound, session)
		this.cam = { x: 0, y: 3, z: 0, ready: false, yaw: 0 };
		this.raise = 0; // seconds both arms have been held up (boarding / stepping off by body)
		this.lastNear = null;
		this.viewer = { position: new Vector3(), mode: 'boat' };
		this.ctx = {
			keys: app.input, signal: null, frame: null, now: 0, source: 'keyboard', keyboardUntil: 0, events: this.events,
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
		this.raise = 0;
		// the wake follows this craft now (water craft only), at its own strength
		if ( c.wakeScale && a.wake ) {

			if ( ! this._wakeHome ) this._wakeHome = { boat: a.wake.boat, amplitude: a.wake.amplitude.value, sourceGain: a.wake.sourceGain, foamGain: a.wake.foamGain.value };
			a.wake.boat = this.wakeProxy;

		}

		a.camera.fov = c.fov || 58;
		a.camera.updateProjectionMatrix();
		this.events.push( { type: 'board', craft: c.id } );
		return true;

	}

	// put the active craft back on its berth and forget it (the player is handled by the caller)
	release() {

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

		this.events.push( { type: 'leave', craft: c.id } );

	}

	// step off: back to what the player was (the walker on the float, or the dolphin beside it)
	leave( force = false ) {

		const c = this.active, a = this.app;
		if ( ! c ) return false;
		if ( ! force ) {

			const ok = c.canLeave ? c.canLeave( this.ctx ) : { ok: true };
			if ( ! ok.ok ) { this.events.push( { type: 'refuse', why: ok.why } ); return false; }

		}

		const p = c.pose();
		const nearFloat = Math.abs( p.z - FLOAT.z ) < 16 && p.x > FLOAT.xWest - 14 && p.x < FLOAT.xEast + 6;
		this.release();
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

	// both arms held up, or Enter: board the nearest craft / step off at the float
	armsUp( dt ) {

		const s = this.ctx.signal;
		const up = !! s && s.axes.armsRaised > 0.7 && s.confidence > 0.5;
		this.raise = up ? this.raise + dt : 0;
		if ( this.raise > 0.8 ) { this.raise = - 1.5; return true; } // (then a pause before it can fire again)
		return false;

	}

	lookForCraft( dt ) {

		const a = this.app;
		this.prompt = null;
		this.nearest = null;
		if ( a.freeCam || ( a.arcade && a.arcade.modalOpen() ) ) return;
		const p = this.playerPos();
		let best = null, bd = Infinity;
		for ( const c of this.crafts ) {

			const q = c.pose();
			// (a big craft is boarded at its own boarding point, not its middle: an aircraft by the tail)
			let qx = q.x, qz = q.z;
			if ( c.boardAt ) { c.boardAt( _v ); qx = _v.x; qz = _v.z; }
			const d = Math.hypot( qx - p.x, qz - p.z );
			if ( d < c.boardRadius + ( a.playerMode === 'dolphin' ? 2 : 0 ) && d < bd && Math.abs( p.y - q.y ) < 6 ) { bd = d; best = c; }

		}

		// a swimmer glides on past: the craft stays within reach for a few seconds after the first approach
		if ( best ) this.lastNear = { c: best, until: this.ctx.now + 3.5 };
		else if ( this.lastNear && this.ctx.now < this.lastNear.until ) {

			const q = this.lastNear.c.pose();
			if ( Math.hypot( q.x - p.x, q.z - p.z ) < this.lastNear.c.boardRadius + 12 ) best = this.lastNear.c;

		}

		// Tidewater's walker has its own E prompt (its boat, ladders, the stalls): never talk over it
		if ( a.playerMode !== 'dolphin' && a.player.prompt ) best = null;
		this.nearest = best;
		const gesture = this.armsUp( dt );
		if ( ! best ) return;
		this.prompt = { key: '↵', text: `${ best.boardText || 'Board the ' + best.name.toLowerCase() } · Enter, or raise both arms` };
		if ( a.input.hit( 'Enter' ) || a.input.hit( 'NumpadEnter' ) || gesture ) this.board( best );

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
		const gesture = c.kind === 'bird' ? false : this.armsUp( dt );
		if ( near && can.ok && ( a.input.hit( 'Enter' ) || a.input.hit( 'NumpadEnter' ) || gesture ) ) this.leave();
		// Backspace: give the craft up wherever it is (it is brought back to its berth)
		else if ( a.input.hit( 'Backspace' ) ) this.leave( true );

	}

	sample() {

		return this.active ? this.active.sample() : null;

	}

}

export { BERTHS };
