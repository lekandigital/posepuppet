// Preview helpers for the archipelago tools: PNG output through the app's own codec
// (eval/lib/png.mjs), a 5x7 bitmap font and lines. No dependencies.
import { writeFileSync } from 'node:fs';
import { encodePNG } from '../../eval/lib/png.mjs';

export function writePNG( path, w, h, rgb ) {

	writeFileSync( path, encodePNG( w, h, rgb, 3 ) );

}

// 5x7 glyphs, one string of 35 chars ('#' = ink) per character
const GLYPHS = {
	'0': '.###.#...##..###.#.###..##...#.###.', '1': '..#...##....#....#....#....#...###.', '2': '.###.#...#....#...#...#...#...#####',
	'3': '.###.#...#....#..##.....##...#.###.', '4': '...#...##..#.#.#..#.#####...#....#.', '5': '######....####.....#....##...#.###.',
	'6': '..##..#...#....####.#...##...#.###.', '7': '#####....#...#...#...#....#....#...', '8': '.###.#...##...#.###.#...##...#.###.',
	'9': '.###.#...##...#.####....#...#..##..', '-': '...............#####...............', '.': '.............................##..##',
	' ': '...................................', 'x': '..........#...#.#.#...#...#.#.#...#', 'z': '..........#####...#...#...#...#####',
	'm': '..........##.#.#.#.##.#.##...##...#', 'k': '#....#....#..#.#.#..##...#.#..#..#.', ':': '.....##...##.........##...##.......',
	'N': '#...###..##.#.##..###...##...##...#', 'S': '.####....#.....###.....#....#####..', 'E': '######....#....####.#....#....#####',
	'W': '#...##...##...##.#.##.#.###.###...#', 'h': '#....#....#.##.##..##...##...##...#', '/': '....#....#...#...#...#...#....#....',
	'=': '..........#####.....#####..........', ',': '.........................##...#..#.', '%': '##..###..#...#...#...#...#..###..##',
};

export function drawText( rgb, w, h, x, y, text, col = [ 255, 255, 255 ], scale = 2 ) {

	let cx = x;
	for ( const ch of String( text ) ) {

		const g = GLYPHS[ ch ] || GLYPHS[ ch.toLowerCase() ] || GLYPHS[ ' ' ];
		for ( let r = 0; r < 7; r ++ ) for ( let c = 0; c < 5; c ++ ) {

			if ( g[ r * 5 + c ] !== '#' ) continue;
			for ( let sy = 0; sy < scale; sy ++ ) for ( let sx = 0; sx < scale; sx ++ ) {

				const X = cx + c * scale + sx, Y = y + r * scale + sy;
				if ( X < 0 || Y < 0 || X >= w || Y >= h ) continue;
				const o = ( Y * w + X ) * 3;
				rgb[ o ] = col[ 0 ]; rgb[ o + 1 ] = col[ 1 ]; rgb[ o + 2 ] = col[ 2 ];

			}

		}

		cx += 6 * scale;

	}

}

export function drawLine( rgb, w, h, x0, y0, x1, y1, col = [ 255, 255, 255 ], alpha = 1 ) {

	const n = Math.max( 1, Math.ceil( Math.max( Math.abs( x1 - x0 ), Math.abs( y1 - y0 ) ) ) );
	for ( let s = 0; s <= n; s ++ ) {

		const X = Math.round( x0 + ( x1 - x0 ) * s / n ), Y = Math.round( y0 + ( y1 - y0 ) * s / n );
		if ( X < 0 || Y < 0 || X >= w || Y >= h ) continue;
		const o = ( Y * w + X ) * 3;
		for ( let c = 0; c < 3; c ++ ) rgb[ o + c ] = rgb[ o + c ] * ( 1 - alpha ) + col[ c ] * alpha;

	}

}
