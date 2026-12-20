// A flight written down frame by frame, for telling apart what moves the picture: the player's
// hand, the air, the animal's own bob, its animation, and the camera. Off unless asked for
// (window.__BIRD.trace.start() with ?birdDebug); a driver takes the rows when the flight is over.
// Nothing here changes a flight: it only reads.

export const TRACE_COLUMNS = [
  't', 'dt', 'mode',
  // the animal, as the flight core has it
  'x', 'y', 'z', 'psi', 'theta', 'bank', 'vx', 'vy', 'vz', 'airspeed', 'beating', 'phase', 'open',
  // as it is drawn (the model's own pitch rocks with the beat)
  'drawY', 'drawTheta',
  // what was asked
  'turn', 'pitch', 'beats', 'hold', 'fold', 'flare', 'source',
  // the air it is in
  'airX', 'airY', 'airZ', 'gust',
  // the camera: where it is, where it looks, and the smoothed animal it follows
  'camX', 'camY', 'camZ', 'camYaw', 'lookX', 'lookY', 'lookZ', 'followX', 'followY', 'followZ',
  // the aim (Mouse Aim), and the free look's offsets
  'aimOn', 'aimYaw', 'aimPitch', 'lookYaw', 'lookPitch',
] as const;

export const MODES = ['home', 'perched', 'takeoff', 'air', 'landing', 'stand', 'launch', 'water'];
export const SOURCES = ['keyboard', 'body', 'mouse'];

export class Trace {
  on = false;
  rows: number[][] = [];
  /** at most ten minutes at sixty frames a second */
  cap = 36000;
  start(): void { this.rows = []; this.on = true; }
  stop(): void { this.on = false; }
  push(row: number[]): void { if (this.on && this.rows.length < this.cap) this.rows.push(row); }
  take(): { columns: readonly string[]; modes: string[]; sources: string[]; rows: number[][] } {
    const rows = this.rows; this.rows = [];
    return { columns: TRACE_COLUMNS, modes: MODES, sources: SOURCES, rows };
  }
}
