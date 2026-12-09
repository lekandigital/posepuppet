// URL flags of the flight layer (18 Flight). Data only: see kernel/flags.ts.
import type { FlagDef } from '../kernel/flags';

const flags: FlagDef[] = [
  { name: 'flyControls', kind: 'value', values: 'wt | classic', owner: '18-flight', describe: 'Which conventional controls the seaplanes take: wt (Mouse Aim and its keys; the default) or classic (04\'s keys A D W S, E Q, Shift, exactly as they were; this layer then does nothing). Overrides the saved setting for the visit.' },
  { name: 'flyProfile', kind: 'value', values: 'mouseAim | direct | mouseJoystick', owner: '18-flight', describe: 'The control profile for the visit: Mouse Aim (the Instructor flies to the aim), direct controls (keys or a pad on the surfaces), or the mouse as a joystick.' },
  { name: 'flyMode', kind: 'value', values: 'arcade | realistic', owner: '18-flight', describe: 'The simulation preset for the visit: how the air treats the aircraft. Separate from the control profile.' },
  { name: 'flyBody', kind: 'value', values: 'rigid | classic', owner: '18-flight', describe: 'What a body flies in the air for the visit: rigid (the same aircraft a mouse flies, so Arcade, Realistic and damage apply; the default) or classic (04\'s point-mass model exactly as it was).' },
  { name: 'flyHarness', kind: 'switch', owner: '18-flight', describe: 'The playtest harness stands in for the mouse (window.__FLIGHT.mouse(dx, dy)); no pointer lock is asked for.' },
  { name: 'flyDebug', kind: 'switch', owner: '18-flight', describe: 'Show the flight layer\'s numbers on the screen: aim, nose and path, angle of attack, sideslip, g, the surfaces and what is limiting her.' },
];
export default flags;
