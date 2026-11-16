// Arcade world — everything the arcade layer adds to the scene, built during Tidewater's own
// loading (before its pipeline precompile and warm-up frames), so nothing is compiled or uploaded
// in the middle of play. Logic is wired later by installArcade().

import { buildFloat, BERTHS, FLOAT } from './DockSite.js';
import { RowingCraft } from './RowingBoat.js';

export async function preloadArcade( app, progress = async () => {} ) {

	const mats = app.village.materials;
	const world = { app, scene: app.scene, mats, berths: BERTHS, float: null, crafts: [], site: FLOAT };
	await progress( 0.27, 'Building the float…' );
	world.float = buildFloat( { terrain: app.terrainData, colliders: app.colliders, mats } );
	app.scene.add( world.float.group );
	const want = app.qs.get( 'crafts' ); // ?crafts=scull,rowboat limits the fleet (tests)
	const has = ( id ) => ! want || want.split( ',' ).includes( id );
	if ( has( 'rowboat' ) ) world.crafts.push( new RowingCraft( 'rowboat', world ) );
	if ( has( 'scull' ) ) world.crafts.push( new RowingCraft( 'scull', world ) );
	return world;

}
