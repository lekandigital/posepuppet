// The sound seam — silent by default.
//
// No prompt other than 06 Sound creates audio nodes or adds audio files. Sound is driven by bus
// events: 06 attaches a driver here and every event on the bus reaches it at the instant it is
// published. An owner who needs a sound that no event implies asks for the event to be added
// (COORDINATION/REQUESTS.md); it does not play a sound itself.
//
//   kernel.sound.attach({ onEvent(e) { … }, update(dt, l) { … } });
//
// With ?soundLog the seam prints each event it hears and how late it reached here after it was
// published (it should be under a millisecond: the bus is synchronous), so the 150 ms budget can
// be checked before any sound exists. With ?noAudio nothing is ever attached.

import type { Bus, Envelope } from './bus';

export interface SoundListener {
  /** where the listener is (the camera) and whether it is under water */
  x: number;
  y: number;
  z: number;
  underwater: boolean;
  /** metres below the surface (0 above it) */
  depth: number;
}

export interface SoundDriver {
  /** every event on the bus, as it is published */
  onEvent(e: Envelope): void;
  /** once a frame */
  update?(dt: number, listener: SoundListener): void;
  /** the player muted or unmuted Tidewater's sound (M) */
  setMuted?(muted: boolean): void;
  dispose?(): void;
}

export class SoundSeam {
  private driver: SoundDriver | null = null;
  /** how many events the seam has heard (for tests and the harness) */
  heard = 0;

  constructor(bus: Bus, private opts: { disabled: boolean; log: boolean }) {
    bus.onAny((e) => {
      this.heard++;
      if (this.opts.log) console.log(`[sound] ${e.type} t=${e.t.toFixed(2)} s, heard ${(nowMs() - e.ms).toFixed(1)} ms after it was published`, e.data);
      if (this.driver) this.driver.onEvent(e);
    });
  }

  /** ?noAudio: nothing may make a sound */
  get disabled(): boolean {
    return this.opts.disabled;
  }

  /** 06 Sound attaches its driver here. Returns false (and attaches nothing) under ?noAudio */
  attach(d: SoundDriver): boolean {
    if (this.opts.disabled) return false;
    this.driver?.dispose?.();
    this.driver = d;
    return true;
  }

  get attached(): boolean {
    return this.driver !== null;
  }

  update(dt: number, listener: SoundListener): void {
    this.driver?.update?.(dt, listener);
  }

  setMuted(muted: boolean): void {
    this.driver?.setMuted?.(muted);
  }
}

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
