// Rowing's two points of Tidewater's water query, shared in time.
//
// The water query has 64 points for the whole game and the game takes all of them (counted in the
// page: 50 before rowing, 9 for the director, 3 more craft for the birds, and these 2). Rowing has
// two things to ask the sea: where it stands toward the shell's bow and stern (so that 8 m of hull
// lies on it and not through it), and where it stands at the two blades of whichever boat is being
// rowed (so that a blade is put in the water and not in the air beside a wave: the sea 2.7 m out
// from a hull differs from the sea amidships by 9 cm rms in the inner bay and 15 to 24 further out).
// That is four points, and there are two. The sea changes slowly beside how often it can be asked,
// so the two points take turns: each job that wants them gets every other answer.
//
// The query answers a few frames after it is asked, and says which points an answer was for
// (resultInputs). An answer is given to the job whose points it was asked at; the points then go to
// the next job that wants them. Time is counted in answers, not in seconds.

const NEAR = 1.5; // an answer belongs to a job when its first point is within this of what the job last asked for (m)

export class RowWater {

	constructor() {

		this.slot = undefined; // undefined: not asked for yet; -1: the query had no room
		this.jobs = [];
		this.cur = 0;
		this.version = - 1;

	}

	// A job: its owner sets `want` and the two points `p` (x0, z0, x1, z1) every frame; it reads the sea's
	// height `h` and slope `g` (dh/dx, dh/dz) at each, and `age()` in answers since they were last filled
	job() {

		const j = { want: false, p: new Float32Array( 4 ), sent: new Float32Array( 4 ), asked: false, h: [ 0, 0 ], g: [ [ 0, 0 ], [ 0, 0 ] ], at: - 1e9 };
		this.jobs.push( j );
		return j;

	}

	// how many answers ago this job's were filled (a large number when never)
	age( j ) { return this.version - j.at; }

	// true while the points exist (or have not been asked for yet): a job may then hope for answers
	available() { return this.slot !== - 1; }

	// Ask for the two points NOW (craft/row/module.ts calls this when rowing installs, 2026-12-25). Until
	// then they were asked for on the first frame a boat wanted them, which is after every other owner
	// has installed: in a build with everyone the flight's skim (order 45) left four points "for whoever
	// comes later", the director (order 80) took them, and rowing was refused on its first frame, silently
	// (found by measuring the holders by name in First Light's candidate A and reading 02's change of
	// 2026-12-25). Asked for at rowing's own place in the order (30), the skim's own rule then leaves two
	// fewer for itself and the director still finds four. It asks once; a second call does nothing.
	reserve( q ) {

		if ( this.slot !== undefined || ! q || ! q.allocate ) return this.slot;
		try { this.slot = q.allocate( 'arcade:row', 2 ); } catch ( e ) { this.slot = - 1; return this.slot; }
		this.version = q.version;
		return this.slot;

	}

	// Every frame, by every rowing craft (it does nothing twice): take an answer if there is a new one,
	// and put the points where the job whose turn it is wants them.
	step( q ) {

		if ( this.slot === - 1 || ! q || ! q.allocate ) return;
		if ( ! this.jobs.some( ( j ) => j.want ) ) return;
		if ( this.slot === undefined ) {

			// (not reserved at install: a boat built with no module, as the tests build one.) Asked for on
			// the first frame a job wants them; if the query is full, nobody gets any
			if ( this.reserve( q ) === - 1 ) return;

		}

		const k = this.slot * 4;
		if ( q.cpuValid && q.version !== this.version ) {

			this.version = q.version;
			const c = q.cpu, ri = q.resultInputs;
			// whose points was this answer for? (the job that asked nearest to where it was answered)
			let who = null, best = NEAR;
			for ( const j of this.jobs ) {

				if ( ! j.asked ) continue;
				const d = ri ? Math.hypot( ri[ k ] - j.sent[ 0 ], ri[ k + 1 ] - j.sent[ 1 ] ) : ( j === this.jobs[ this.cur ] ? 0 : Infinity );
				if ( d < best ) { best = d; who = j; }

			}

			if ( who && Number.isFinite( c[ k ] ) && Number.isFinite( c[ k + 4 ] ) ) {

				for ( let i = 0; i < 2; i ++ ) {

					const b = k + i * 4;
					who.h[ i ] = c[ b ];
					const nx = Number.isFinite( c[ b + 1 ] ) ? c[ b + 1 ] : 0, nz = Number.isFinite( c[ b + 2 ] ) ? c[ b + 2 ] : 0;
					const ny = Math.max( Math.sqrt( Math.max( 1 - nx * nx - nz * nz, 0.05 ) ), 0.3 );
					who.g[ i ][ 0 ] = - nx / ny; who.g[ i ][ 1 ] = - nz / ny;

				}

				who.at = this.version;

			}

			// the next job that wants the points
			for ( let n = 1; n <= this.jobs.length; n ++ ) {

				const next = ( this.cur + n ) % this.jobs.length;
				if ( this.jobs[ next ].want ) { this.cur = next; break; }

			}

		}

		let j = this.jobs[ this.cur ];
		if ( ! j || ! j.want ) { j = this.jobs.find( ( x ) => x.want ); if ( ! j ) return; this.cur = this.jobs.indexOf( j ); }
		q.setPoint( this.slot, j.p[ 0 ], j.p[ 1 ] );
		q.setPoint( this.slot + 1, j.p[ 2 ], j.p[ 3 ] );
		j.sent.set( j.p );
		j.asked = true;

	}

}
