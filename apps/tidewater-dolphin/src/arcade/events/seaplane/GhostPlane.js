// The lap ghost: a translucent copy of each seaplane, shown where the best lap was at this moment
// of the lap. Built behind the loading screen from the aircraft's own model (shared geometry, one
// material), hidden until a lap with a ghost is being flown.
import { Group, setPose } from '../../world/kit.js';
import { ghostMaterial } from '../../craft/seaplane/EngineModel.js';

export class GhostPlanes {

	// `planes`: the seaplanes the fleet built (craft/seaplane/Seaplane.js)
	constructor( scene, planes ) {

		this.by = {};
		for ( const p of planes ) {

			if ( ! p.model || ! p.model.root ) continue;
			const root = new Group();
			root.name = 'arcade_ghost_' + p.id;
			const holder = new Group();
			holder.rotation.y = p.holder.rotation.y;
			holder.position.y = p.holder.position.y;
			holder.add( p.model.ghost( ghostMaterial() ) );
			root.add( holder );
			root.visible = false;
			scene.add( root );
			this.by[ p.id ] = root;

		}

		this.shown = null;

	}

	// put the ghost of `id` at a pose (GhostPose of ./ghost.ts); null hides every ghost
	show( id, pose ) {

		const g = pose ? this.by[ id ] : null;
		if ( this.shown && this.shown !== g ) this.shown.visible = false;
		this.shown = g || null;
		if ( ! g ) return;
		setPose( g, pose.x, pose.y, pose.z, pose.yaw, pose.pitch, - pose.bank );
		g.visible = true;
		g.updateMatrixWorld( true );

	}

}
