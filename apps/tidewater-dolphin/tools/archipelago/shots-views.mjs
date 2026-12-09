// Named camera poses on the Moanara Isles, shared by the evidence shots (shots.mjs) and the
// performance runs (perf.mjs).
//
// Tidewater's convention: yaw 0 looks toward -z (north), pi/2 toward -x (west), pi toward +z
// (south, the open sea off the home cove); pitch > 0 looks up. Metres, y up, sea level 0.
// `ground: n` puts the eye n metres above the ground at that spot; `legacy: true` marks the poses
// that make sense in both worlds (the home cove).
const PI = Math.PI;
// Views of the archipelago. `legacy: true` ones exist in both worlds (same pose), for comparison.
export const VIEWS = {
	// ---- aerial
	aerialAll: { p: [ - 150, 2600, 1700 ], yaw: 0, pitch: - 0.86, time: 14.5 },
	aerialNui: { p: [ - 100, 1250, 1500 ], yaw: 0, pitch: - 0.62, time: 15.0 },
	aerialHome: { p: [ 80, 300, 560 ], yaw: 0.05, pitch: - 0.42, time: 15.0, legacy: true },
	aerialSound: { p: [ 1500, 620, - 2250 ], yaw: 2.35, pitch: - 0.42, time: 10.0 },
	aerialSummit: { p: [ - 420, 760, - 330 ], yaw: - 1.05, pitch: - 0.38, time: 16.0 },
	aerialTableland: { p: [ - 2050, 330, 900 ], yaw: - 1.2, pitch: - 0.25, time: 16.5 },
	aerialIti: { p: [ 1250, 520, - 3050 ], yaw: 2.45, pitch: - 0.45, time: 10.5 },
	aerialLagoon: { p: [ 1650, 380, - 100 ], yaw: 1.15, pitch: - 0.42, time: 9.5 },
	// ---- sea level
	seaHome: { p: [ 10, 2.2, 430 ], yaw: 0, pitch: 0.10, time: 16.2, legacy: true },
	seaSouth: { p: [ 0, 3, 1500 ], yaw: 0, pitch: 0.06, time: 15.5, legacy: true },
	seaTableland: { p: [ - 1900, 2.5, 760 ], yaw: - 1.35, pitch: 0.10, time: 16.5 },
	seaSound: { p: [ 650, 2.2, - 1420 ], yaw: 2.75, pitch: 0.16, time: 10.0 },
	seaChannel: { p: [ - 620, 2.2, - 2260 ], yaw: - 1.5, pitch: 0.10, time: 15.0 },
	seaIti: { p: [ 520, 2.2, - 1250 ], yaw: 0.02, pitch: 0.12, time: 15.5 },
	seaPeninsula: { p: [ - 1150, 2.5, - 1500 ], yaw: - 1.45, pitch: 0.14, time: 17.0 },
	// ---- ground level
	groundBeach: { p: [ 15, 3.0, - 58 ], yaw: PI, pitch: - 0.08, time: 16.2, legacy: true },
	groundVillage: { p: [ 62, 7, - 62 ], yaw: 0.34, pitch: 0.02, time: 15.5, legacy: true },
	groundValley: { p: [ 30, 0, - 300 ], yaw: 0.05, pitch: 0.22, time: 10.0, ground: 2.2 },
	groundSoundBeach: { p: [ 330, 0, - 1052 ], yaw: 0.6, pitch: 0.16, time: 10.5, ground: 2.0 },
	groundLagoon: { p: [ 860, 0, - 250 ], yaw: - 1.2, pitch: 0.06, time: 9.5, ground: 2.2 },
	groundTableland: { p: [ - 1170, 0, 360 ], yaw: 0.9, pitch: 0.02, time: 16.5, ground: 2.2 },
	groundWestBeach: { p: [ - 905, 0, - 322 ], yaw: 2.0, pitch: 0.12, time: 16.8, ground: 2.0 },
	// ---- underwater
	underHome: { p: [ - 70, - 2.5, 50 ], yaw: PI * 0.8, pitch: 0.25, time: 13.0, legacy: true },
	underReef: { p: [ - 64, - 3.4, 104 ], yaw: 2.2, pitch: 0.05, time: 13.0 },
	underSound: { p: [ 420, - 4.0, - 1180 ], yaw: 2.9, pitch: 0.12, time: 12.5 },
	underChannel: { p: [ - 140, - 6.0, - 2080 ], yaw: 0.9, pitch: 0.10, time: 12.5 },
	underLagoon: { p: [ 985, - 1.6, - 355 ], yaw: 1.2, pitch: 0.05, time: 12.5 },
	// ---- flight (the heights and speeds the seaplanes fly at)
	flightClimbOut: { p: [ - 60, 130, 520 ], yaw: 0.12, pitch: - 0.12, time: 16.0, legacy: true },
	flightRim: { p: [ - 900, 520, - 700 ], yaw: - 1.25, pitch: - 0.14, time: 16.5 },
	flightChannel: { p: [ - 1250, 90, - 2150 ], yaw: - 1.52, pitch: - 0.02, time: 15.0 },
	flightSouthCoast: { p: [ 1700, 160, 700 ], yaw: 1.25, pitch: - 0.06, time: 17.0 },
};
