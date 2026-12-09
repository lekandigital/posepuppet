// ArchipelagoReef — Tidewater's Reef (vendored world/Reef.js, pinned 4811ba4, never edited) on a
// terrain whose texels are not 1 m.
//
// Reef.placeMeadows reads the terrain's seagrass mask with `Math.floor( x - T.origin )` as the texel
// index, which is right on Tidewater's own 1 m grid and wrong on the archipelago's 2 m grid (it
// would read a far corner of the domain and plant no mask-driven meadows at all). Rather than copy
// that 140-line method to change one line, the original runs unchanged against a 1 m VIEW of the
// mask over the bay it works in (it scans x -210 .. 130, z -40 .. 210).
import { Reef } from '../../vendor/tidewater/src/world/Reef.js';

const VIEW = 512, VIEW_ORIGIN = - 256; // 1 m cells over x, z in [ -256, 256 )

export class ArchipelagoReef extends Reef {

	placeMeadows( rng, stats ) {

		const real = this.terrain;
		if ( ! real.seagrass || real.texel === 1 ) return super.placeMeadows( rng, stats );
		const sg = new Uint8Array( VIEW * VIEW );
		for ( let j = 0; j < VIEW; j ++ ) {

			const gj = Math.floor( ( VIEW_ORIGIN + j + 0.5 - real.origin ) / real.texel );
			for ( let i = 0; i < VIEW; i ++ ) {

				const gi = Math.floor( ( VIEW_ORIGIN + i + 0.5 - real.origin ) / real.texel );
				sg[ j * VIEW + i ] = real.seagrass[ gj * real.res + gi ];

			}

		}

		// the view: the three fields the mask lookup reads; everything else is the real terrain's
		const over = { seagrass: sg, res: VIEW, origin: VIEW_ORIGIN };
		this.terrain = new Proxy( real, {
			get( t, k ) {

				if ( k in over ) return over[ k ];
				const v = t[ k ];
				return typeof v === 'function' ? v.bind( t ) : v;

			},
		} );
		try {

			return super.placeMeadows( rng, stats );

		} finally {

			this.terrain = real;

		}

	}

}
