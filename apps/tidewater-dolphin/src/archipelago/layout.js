// Which world the app builds, and what the Moanara world changes in Tidewater's shared layout.
//
//   archipelago (default)   the Moanara Isles: Moanara Nui and Moanara Iti, 8192 m domain
//   legacy                  Tidewater's own island exactly as vendored, 2048 m domain
//                           (?world=legacy; also ?world=tidewater, ?legacy)
//
// The vendored engine reads its layout from one mutable object, WORLD (world/WorldLayout.js). The
// Moanara world keeps every home-cove anchor of that object where it was (beach, pier, boat dock,
// village, spawn, start): the cove was laid on the original bay for exactly that reason (see
// tools/archipelago/bake.py). It changes the domain size and moves the reef, nothing else.

export const WORLD_IDS = [ 'archipelago', 'legacy' ];
export const COAST_URL = 'world/moanara/coast.json';

export function selectedWorld( search = typeof location !== 'undefined' ? location.search : '' ) {

	const qs = new URLSearchParams( search );
	const w = ( qs.get( 'world' ) || '' ).toLowerCase();
	if ( qs.has( 'legacy' ) || w === 'legacy' || w === 'tidewater' || w === 'original' ) return 'legacy';
	return 'archipelago';

}

// The original values of the WORLD fields the Moanara layout touches (to describe the difference).
export const LEGACY_LAYOUT = { terrainSize: 2048, terrainRes: 2048, reef: { x: - 78, z: 58 } };

// Moanara: the home cove is two thirds the width of the original bay and its west flank comes within
// 45 m of the old reef site, so the reef platform lies 17 m further out and along: the same depth
// of water under it (about 5.5 m of sand), 85 m from the dolphin's spawn (was 78) and clear of the
// float, the pier and the sites on the cove floor.
export const MOANARA_LAYOUT = {
	reef: { x: - 84, z: 74 },
	// shore-wave field: 4 m cells, as on the original island (512 over 2048 m)
	shoreFieldCell: 4,
};

export function applyMoanaraLayout( WORLD, pkg ) {

	WORLD.terrainSize = pkg.domain.size;
	WORLD.terrainRes = pkg.domain.res;
	WORLD.reef.center.x = MOANARA_LAYOUT.reef.x;
	WORLD.reef.center.z = MOANARA_LAYOUT.reef.z;
	WORLD.world = 'archipelago';
	WORLD.worldName = pkg.name;
	WORLD.islands = pkg.islands.map( ( i ) => ( { id: i.id, name: i.name } ) );
	return WORLD;

}

export async function loadCoastPackage( baseUrl = '/' ) {

	const res = await fetch( baseUrl.replace( /\/?$/, '/' ) + COAST_URL );
	if ( ! res.ok ) throw new Error( `coast package ${ COAST_URL }: HTTP ${ res.status }` );
	return res.json();

}
