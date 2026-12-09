// Hand-authored large-scale structure of the Moanara Isles, in the manner of Tidewater's
// world/terrain/IslandShape.js: ridge skeletons (polylines of [ x, z, crest height, half width ]),
// volcanic plugs, tablelands, the valleys that stay open, sea stacks. The SHORELINES are data
// (public/world/moanara/coast.json); everything inside them is authored here and carved by the
// engine's own erosion noise in ArchipelagoTerrainData.
//
// The story the skeleton tells:
//
//   MOANARA NUI is the eroded rim of a breached caldera. Its long concave north-east shore is the
//   drowned crater ("the Sound"); the rim stands behind it as an amphitheatre of fluted walls,
//   highest at the back (the summit tooth, ~560 m), running out north along the peninsula as a
//   knife ridge and east to a headland. South of the rim the home valley drops to the cove where
//   the village is; a long spine runs south-west to a cliff-bound tableland on the south-west
//   lobe; a lower line of hills closes the lagoon basin in the east.
//
//   MOANARA ITI is one steep peak with four ridges, one down each arm of the island.
//
// Coordinates are world metres (x east, z south); see eval/archipelago/coast-field.png for the
// map they were laid out on (tools/archipelago/coast-preview.mjs).

export const NUI = 1, ITI = 2;

// Ridge skeleton. Polylines of [ x, z, crest height (m), optional half width (m) ].
export const RIDGES = [
	// ---- Nui: the caldera rim, from the tip of the north peninsula round to the north-east head
	[ [ - 245, - 1905, 30 ], [ - 300, - 1790, 105 ], [ - 365, - 1640, 190 ], [ - 415, - 1480, 250 ], [ - 410, - 1330, 285 ], [ - 350, - 1170, 315 ],
		[ - 250, - 1010, 350 ], [ - 110, - 870, 400 ], [ 60, - 780, 445 ], [ 235, - 735, 470 ], [ 420, - 745, 425 ], [ 590, - 790, 370 ],
		[ 760, - 840, 310 ], [ 910, - 905, 235 ], [ 1030, - 985, 150 ], [ 1095, - 1050, 55 ] ],
	// spurs off the peninsula to the north-west heads
	[ [ - 415, - 1480, 235 ], [ - 560, - 1470, 150 ], [ - 700, - 1490, 60 ] ],
	[ [ - 350, - 1170, 300 ], [ - 470, - 1090, 185 ], [ - 560, - 1010, 70 ] ],
	// ---- Nui: the south-west spine, rim to the tableland
	[ [ - 250, - 1010, 335 ], [ - 400, - 800, 300 ], [ - 540, - 590, 275 ], [ - 680, - 380, 255 ], [ - 840, - 170, 240 ], [ - 985, 30, 225 ],
		[ - 1110, 220, 205 ], [ - 1195, 390, 185 ], [ - 1245, 540, 130 ], [ - 1270, 650, 50 ] ],
	// spurs from the spine down to the south coast heads
	[ [ - 540, - 590, 262 ], [ - 470, - 330, 215 ], [ - 425, - 90, 170 ], [ - 405, 120, 110 ], [ - 410, 245, 40 ] ],
	[ [ - 840, - 170, 230 ], [ - 790, 30, 170 ], [ - 755, 140, 80 ] ],
	// spur to the west head above the west beach
	[ [ - 680, - 380, 245 ], [ - 760, - 600, 160 ], [ - 730, - 720, 70 ] ],
	// ---- Nui: the two spurs framing the home valley, rim to the flanks of the cove
	[ [ - 110, - 870, 385 ], [ - 180, - 640, 300 ], [ - 215, - 430, 215 ], [ - 225, - 240, 135 ], [ - 195, - 90, 70, 150 ], [ - 165, 5, 26, 90 ] ],
	[ [ 420, - 745, 410 ], [ 335, - 540, 305 ], [ 290, - 345, 205 ], [ 265, - 170, 125 ], [ 215, - 45, 62, 150 ], [ 170, 25, 24, 90 ] ],
	// east flank of the cove out to the head beyond it
	[ [ 265, - 170, 120 ], [ 335, - 30, 92 ], [ 400, 75, 62, 150 ], [ 425, 175, 26, 90 ] ],
	// ---- Nui: the east hills that close the lagoon basin, and their spurs to the south-east heads
	[ [ 335, - 540, 295 ], [ 500, - 440, 240 ], [ 650, - 320, 195 ], [ 745, - 150, 172 ], [ 835, 20, 160 ], [ 975, 150, 132 ], [ 1120, 235, 92 ], [ 1270, 290, 30 ] ],
	[ [ 745, - 150, 165 ], [ 650, 70, 128 ], [ 570, 215, 60 ] ],
	[ [ 835, 20, 152 ], [ 800, 240, 108 ], [ 765, 385, 38 ] ],
	[ [ 975, 150, 125 ], [ 1005, 340, 78 ], [ 1000, 455, 28 ] ],
	// ---- Iti: the peak and a ridge down each of the four arms
	[ [ 270, - 2640, 34 ], [ 330, - 2520, 96 ], [ 420, - 2380, 160 ], [ 495, - 2230, 205 ], [ 505, - 2130, 212 ], [ 500, - 2000, 176 ], [ 485, - 1880, 138 ],
		[ 425, - 1770, 96 ], [ 330, - 1690, 36 ] ],
	[ [ 485, - 1880, 132 ], [ 640, - 1770, 108 ], [ 820, - 1690, 78 ], [ 990, - 1610, 34 ] ],
	[ [ 420, - 2380, 150 ], [ 290, - 2310, 118 ], [ 150, - 2290, 78 ], [ 10, - 2275, 28 ] ],
	[ [ 495, - 2230, 196 ], [ 640, - 2350, 138 ], [ 780, - 2430, 76 ], [ 905, - 2455, 26 ] ],
];

// default half width: narrower than Tidewater's 2.5 h + 50 so the big ridges keep steep flanks
// instead of merging into one cone (the islands are 2 - 3 km across, not 1)
for ( const r of RIDGES ) for ( const p of r ) if ( p.length < 4 ) p.push( 1.55 * p[ 2 ] + 70 );

// bounding boxes (with the widest half width) for a cheap reject
const BOXES = RIDGES.map( ( r ) => {

	let x0 = Infinity, x1 = - Infinity, z0 = Infinity, z1 = - Infinity, w = 0;
	for ( const p of r ) {

		x0 = Math.min( x0, p[ 0 ] ); x1 = Math.max( x1, p[ 0 ] ); z0 = Math.min( z0, p[ 1 ] ); z1 = Math.max( z1, p[ 1 ] ); w = Math.max( w, p[ 3 ] );

	}

	return [ x0 - w, x1 + w, z0 - w, z1 + w ];

} );

// Tablelands: [ polyline of [ x, z ], half width, height, edge width ]. A flat top with an
// escarpment for an edge: where one reaches the coast it stands as a sea cliff.
export const TABLELANDS = [
	// the south-west lobe of Nui
	{ pts: [ [ - 1105, 215 ], [ - 1175, 370 ], [ - 1235, 520 ] ], w: 205, h: 158, edge: 95 },
	// a bench on the south coast between the two spurs
	{ pts: [ [ - 640, 60 ], [ - 560, 150 ] ], w: 110, h: 84, edge: 70 },
];

const P = 6;
const CREST = 0.07;
const CREST_N = Math.sqrt( 1 + CREST * CREST ) - CREST;

// Smooth envelope height of the skeleton at (x, z): Tidewater's ridgeEnvelope (same cross
// profile, same p-norm blend) over this skeleton, plus the tablelands.
export function ridgeEnvelope( x, z ) {

	let sum = 0;
	for ( let r = 0; r < RIDGES.length; r ++ ) {

		const bb = BOXES[ r ];
		if ( x < bb[ 0 ] || x > bb[ 1 ] || z < bb[ 2 ] || z > bb[ 3 ] ) continue;
		const pts = RIDGES[ r ];
		let best = 0;
		for ( let k = 0; k < pts.length - 1; k ++ ) {

			const a = pts[ k ], b = pts[ k + 1 ];
			const abx = b[ 0 ] - a[ 0 ], abz = b[ 1 ] - a[ 1 ];
			let t = ( ( x - a[ 0 ] ) * abx + ( z - a[ 1 ] ) * abz ) / ( abx * abx + abz * abz );
			t = t < 0 ? 0 : t > 1 ? 1 : t;
			const dx = x - ( a[ 0 ] + abx * t ), dz = z - ( a[ 1 ] + abz * t );
			const Wd = a[ 3 ] + ( b[ 3 ] - a[ 3 ] ) * t;
			const u0 = Math.sqrt( dx * dx + dz * dz ) / Wd;
			if ( u0 >= 1 ) continue;
			// rounded crest (soft |u|), renormalised so u = 1 at the foot
			const u = ( Math.sqrt( u0 * u0 + CREST * CREST ) - CREST ) / CREST_N;
			const q = 1 - u;
			const v = ( a[ 2 ] + ( b[ 2 ] - a[ 2 ] ) * t ) * q * q * ( 1 + 0.5 * u );
			if ( v > best ) best = v;

		}

		if ( best > 0 ) {

			const b2 = best * best;
			sum += b2 * b2 * b2;

		}

	}

	for ( const T of TABLELANDS ) {

		const dist = polyDist( T.pts, x, z );
		if ( dist >= T.w ) continue;
		const s = ( T.w - dist ) / T.edge;
		const v = T.h * ( s >= 1 ? 1 : s * s * ( 3 - 2 * s ) );
		const b2 = v * v;
		sum += b2 * b2 * b2;

	}

	return sum > 0 ? Math.pow( sum, 1 / P ) : 0;

}

function polyDist( pts, x, z ) {

	let best = Infinity;
	for ( let k = 0; k < pts.length - 1; k ++ ) {

		const a = pts[ k ], b = pts[ k + 1 ];
		const abx = b[ 0 ] - a[ 0 ], abz = b[ 1 ] - a[ 1 ];
		let t = ( ( x - a[ 0 ] ) * abx + ( z - a[ 1 ] ) * abz ) / ( abx * abx + abz * abz );
		t = t < 0 ? 0 : t > 1 ? 1 : t;
		const dx = x - ( a[ 0 ] + abx * t ), dz = z - ( a[ 1 ] + abz * t );
		const d = dx * dx + dz * dz;
		if ( d < best ) best = d;

	}

	return Math.sqrt( best );

}

// Volcanic plugs: [ x, z, radius, height above the envelope ]
export const PLUGS = [
	[ 240, - 728, 118, 92 ], // the summit tooth of Nui
	[ 52, - 792, 74, 58 ], // its western shoulder
	[ - 412, - 1425, 58, 52 ], // the needle on the peninsula
	[ 752, - 842, 62, 44 ], // the east rim tower
	[ - 690, - 372, 54, 40 ], // on the south-west spine
	[ 502, - 2152, 60, 46 ], // the peak of Iti
];

// Valleys and lowlands that the massif leaves open: polylines of [ x, z, half width ]. The home
// valley behind the village is not in this list (it keeps Tidewater's own formula, extended).
export const VALLEYS = [
	// the lagoon basin on the east side of Nui, open to the barrier beach
	{ pts: [ [ 1215, - 350, 250 ], [ 1040, - 360, 300 ], [ 880, - 390, 250 ], [ 730, - 450, 150 ], [ 640, - 500, 70 ] ] },
	// the floor of the crater behind the long beach of the Sound
	{ pts: [ [ 330, - 1060, 300 ], [ 300, - 965, 250 ], [ 270, - 885, 150 ] ] },
	{ pts: [ [ 700, - 1120, 230 ], [ 690, - 1030, 150 ], [ 675, - 965, 80 ] ] },
	{ pts: [ [ - 60, - 1270, 190 ], [ - 150, - 1180, 130 ], [ - 215, - 1110, 60 ] ] },
	// the lowland behind the west beach
	{ pts: [ [ - 940, - 330, 220 ], [ - 860, - 270, 150 ], [ - 790, - 230, 70 ] ] },
	// two valleys on the south coast between the spurs
	{ pts: [ [ - 590, 300, 150 ], [ - 600, 160, 120 ], [ - 640, 20, 80 ], [ - 690, - 110, 40 ] ] },
	{ pts: [ [ - 290, 95, 130 ], [ - 310, - 60, 110 ], [ - 335, - 230, 70 ], [ - 360, - 370, 30 ] ] },
	// south-east: the valley between the east hills' spurs
	{ pts: [ [ 700, 345, 130 ], [ 705, 200, 100 ], [ 715, 40, 60 ] ] },
	// Iti: the saddles that hold its two ponds
	{ pts: [ [ 489, - 2482, 110 ], [ 470, - 2440, 60 ] ] },
	{ pts: [ [ 118, - 2340, 100 ], [ 150, - 2325, 50 ] ] },
];

for ( const v of VALLEYS ) {

	let x0 = Infinity, x1 = - Infinity, z0 = Infinity, z1 = - Infinity, w = 0;
	for ( const p of v.pts ) {

		x0 = Math.min( x0, p[ 0 ] ); x1 = Math.max( x1, p[ 0 ] ); z0 = Math.min( z0, p[ 1 ] ); z1 = Math.max( z1, p[ 1 ] ); w = Math.max( w, p[ 2 ] );

	}

	v.box = [ x0 - w - 40, x1 + w + 40, z0 - w - 40, z1 + w + 40 ];

}

// how open (0 .. 1) the authored valleys leave (x, z); `jitter` (m) wanders the edges
export function valleyOpen( x, z, jitter = 0 ) {

	let open = 0;
	for ( const v of VALLEYS ) {

		const bb = v.box;
		if ( x < bb[ 0 ] || x > bb[ 1 ] || z < bb[ 2 ] || z > bb[ 3 ] ) continue;
		const pts = v.pts;
		for ( let k = 0; k < pts.length - 1; k ++ ) {

			const a = pts[ k ], b = pts[ k + 1 ];
			const abx = b[ 0 ] - a[ 0 ], abz = b[ 1 ] - a[ 1 ];
			let t = ( ( x - a[ 0 ] ) * abx + ( z - a[ 1 ] ) * abz ) / ( abx * abx + abz * abz );
			t = t < 0 ? 0 : t > 1 ? 1 : t;
			const dx = x - ( a[ 0 ] + abx * t ), dz = z - ( a[ 1 ] + abz * t );
			const w = a[ 2 ] + ( b[ 2 ] - a[ 2 ] ) * t;
			const u = ( Math.sqrt( dx * dx + dz * dz ) + jitter ) / w;
			if ( u >= 1 ) continue;
			// open across the inner quarter, then the walls lean back over the rest of the half width
			const s = u <= 0.25 ? 1 : 1 - ( u - 0.25 ) / 0.75;
			const o = s * s * ( 3 - 2 * s );
			if ( o > open ) open = o;

		}

	}

	return open;

}

// Sea stacks off the cliffed heads: [ x, z, radius, height ]. Stouter than Tidewater's (5 - 10 m
// radius on a 1 m grid): on the 2 m grid a thin column has no room for a wall and a crown, and the
// cliffs behind these are several times taller. tools/archipelago/terrain-preview.mjs
// reports the water depth under each one.
export const SEA_STACKS = [
	// off the south-west lobe of Nui
	[ - 1335, 748, 20, 30 ], [ - 1372, 716, 12, 17 ], [ - 1296, 772, 11, 12 ], [ - 1492, 470, 17, 24 ], [ - 1512, 512, 11, 13 ],
	// the south coast heads either side of the home cove (well clear of the cove itself)
	[ - 418, 322, 19, 27 ], [ - 446, 350, 11, 14 ], [ - 762, 232, 14, 19 ],
	[ 436, 262, 19, 28 ], [ 462, 240, 11, 13 ], [ 412, 286, 9, 10 ],
	// the south-east heads
	[ 770, 470, 16, 21 ], [ 1012, 536, 19, 26 ], [ 1040, 512, 11, 12 ], [ 1392, 352, 16, 20 ],
	// the north-east head of the rim and the tip of the peninsula
	[ 1150, - 1118, 20, 31 ], [ 1178, - 1090, 12, 15 ], [ - 222, - 2000, 19, 28 ], [ - 262, - 1985, 11, 13 ],
	// Iti: the tips of its arms
	[ 236, - 2716, 14, 19 ], [ - 82, - 2262, 14, 18 ], [ 1108, - 1528, 16, 22 ], [ 262, - 1602, 12, 16 ], [ 962, - 2478, 12, 15 ],
];
