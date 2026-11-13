// The retired Shared World (apps/shared-world, CP05–CP09: Twin Bay, caves), /shared-world/ on the box server.
import { swimAdapter } from './_swim.mjs';
export default swimAdapter({ id: 'sharedworld', label: 'Shared World (retired; ?view=region = Twin Bay + caves)', base: () => process.env.PP_URL ?? 'http://127.0.0.1:5260', path: '/shared-world/', handle: '__SHARED_WORLD', flags: 'view=region&pp=companion&hud=0' });
