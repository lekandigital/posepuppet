// The standalone BodyArcade Dolphin (apps/dolphin): the Ecco-inspired swim inside a real San Francisco Bay
// outline, served at /dolphin/ by the PosePuppet dev server (box :5260, tunnelled). ?pp=companion: the page
// consumes an external producer (the harness) instead of opening a camera.
import { swimAdapter } from './_swim.mjs';
export default swimAdapter({ id: 'dolphin', label: 'BodyArcade Dolphin (pool / SF Bay)', base: () => process.env.PP_URL ?? 'http://127.0.0.1:5260', path: '/dolphin/', handle: '__DOLPHIN', flags: 'pp=companion&hud=0' });
