// Arcade world — everything the arcade layer adds to the scene, built during Tidewater's own
// loading (before its pipeline precompile and warm-up frames), so nothing is compiled or uploaded
// in the middle of play. Logic is wired later by installArcade().
//
// What is built is whatever the modules registered (src/arcade/modules.ts): the float grows its
// fittings from the registered berths, every registered craft is made, then each module may add
// its own objects (preload). Nobody edits this file to add a craft.

import { buildFloat, FLOAT } from './DockSite.js';
import { MODULES, pageKernel, registerModules } from '../modules';
import { mulberry32 } from '../kernel/clock';

export async function preloadArcade( app, progress = async () => {} ) {

	const kernel = pageKernel();
	registerModules( kernel );
	const defs = kernel.registry.craft.list();
	const berths = Object.fromEntries( defs.map( ( d ) => [ d.id, d.berth ] ) );
	const mats = app.village.materials;
	const baseUrl = import.meta.env?.BASE_URL ?? './';
	const world = { app, scene: app.scene, mats, berths, float: null, crafts: [], site: FLOAT, baseUrl, kernel };
	await progress( 0.27, 'Building the float…' );
	world.float = buildFloat( { terrain: app.terrainData, colliders: app.colliders, mats, berths: defs.map( ( d ) => d.berth ) } );
	app.scene.add( world.float.group );

	// ?crafts=scull,rowboat limits the fleet (tests)
	const want = app.qs.get( 'crafts' );
	const has = ( id ) => ! want || want.split( ',' ).includes( id );
	// craft are made in registration order; those that load files load together, behind one line of loading text
	const said = new Set();
	const making = [];
	for ( const def of defs.filter( ( d ) => has( d.id ) ) ) {

		if ( def.loadingText && ! said.has( def.loadingText ) ) { said.add( def.loadingText ); await progress( 0.275, def.loadingText ); }
		making.push( Promise.resolve().then( () => def.create( world ) ).catch( ( e ) => { console.warn( '[arcade] craft not loaded', def.id, e ); return null; } ) );

	}

	for ( const c of await Promise.all( making ) ) if ( c ) world.crafts.push( c );

	// In ?bench mode Math.random is seeded, so that Tidewater's reference shots can be compared from
	// one build to the next (vendor core/BenchSeed.js). Every object that is made draws an id from it,
	// so anything a module adds here would move the birds and the lens droplets in every reference
	// shot. What modules add is therefore built on a generator of its own: a reference shot of a
	// build with a module's additions differs from one without them only by the additions.
	const bench = /[?&]bench\b/.test( location.search );
	const hostRandom = Math.random, ownRandom = mulberry32( 0x7AD3A7E5 );
	for ( const m of MODULES ) {

		if ( ! m.preload ) continue;
		if ( bench ) Math.random = ownRandom;
		try { await m.preload( kernel, world, progress ); } finally { Math.random = hostRandom; }

	}

	return world;

}
