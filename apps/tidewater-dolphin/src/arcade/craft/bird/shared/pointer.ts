// The mouse, for the flying animals: its movement while the pointer is locked to the picture (Mouse
// Aim) or while the free-look key is held, and its buttons while it is locked. The one file of
// craft/bird that touches the DOM for input. The game's own Input (vendor) goes on reading the
// same events for its own cameras and is not changed; the aircraft's layer (18 Flight) does the
// same for craft of kind 'fly' and never sees an animal.
//
// The pointer is taken only when the player clicks the picture while an animal is theirs and Mouse
// Aim is on; Esc gives it back (the browser's rule); leaving the animal, opening a sheet, bringing
// out the free camera or switching Mouse Aim off gives it back at once. A window that loses focus
// forgets every button and every count: nothing is left held.

import type { Pointer } from './FlyingAnimal';

export class MousePointer {
  private dx = 0;
  private dy = 0;
  private down = [false, false, false];
  private hit = [false, false, false];
  private locked = false;
  /** may the picture take the pointer now? */
  wanted: () => boolean = () => false;
  /** is free look held? (the mouse is then read without a lock as well) */
  looking: () => boolean = () => false;
  /** a test standing in for a locked pointer: it adds counts here and says `locked` (tools/playtest/policies/bird-route.mjs) */
  readonly standIn = { locked: false, dx: 0, dy: 0, down: [false, false, false], hit: [false, false, false] };

  constructor(private readonly canvas: HTMLCanvasElement | null) {
    if (!canvas || typeof window === 'undefined') return;
    canvas.addEventListener('mousedown', (e) => {
      if (this.locked) { if (e.button >= 0 && e.button < 3) { this.down[e.button] = true; this.hit[e.button] = true; } return; }
      if (e.button !== 0 || !this.wanted()) return;
      // (raw movement where the browser has it, as the aircraft ask: no pointer acceleration in the aim)
      const ask = canvas.requestPointerLock as (o?: { unadjustedMovement: boolean }) => Promise<void> | void;
      try { const p = ask.call(canvas, { unadjustedMovement: true }); if (p && typeof p.catch === 'function') p.catch(() => { try { const q = ask.call(canvas); if (q && typeof q.catch === 'function') q.catch(() => {}); } catch { /* refused */ } }); } catch { /* refused */ }
    });
    window.addEventListener('mouseup', (e) => { if (e.button >= 0 && e.button < 3) this.down[e.button] = false; });
    window.addEventListener('mousemove', (e) => { if (this.locked || this.looking()) { this.dx += e.movementX; this.dy += e.movementY; } });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) this.forget(); });
    window.addEventListener('blur', () => this.forget());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.forget(); });
  }

  private forget(): void { this.dx = this.dy = 0; this.down.fill(false); this.hit.fill(false); }

  get isLocked(): boolean { return this.locked; }

  /** give the pointer back, if the picture has it */
  release(): void {
    if (this.locked && typeof document !== 'undefined' && document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.standIn.locked = false; this.standIn.dx = this.standIn.dy = 0; this.standIn.down.fill(false); this.standIn.hit.fill(false);
  }

  /** this frame's mouse; taking it empties it */
  take(): Pointer {
    const S = this.standIn;
    const out: Pointer = {
      locked: this.locked || S.locked,
      dx: this.dx + S.dx, dy: this.dy + S.dy,
      down: [this.down[0] || S.down[0], this.down[1] || S.down[1], this.down[2] || S.down[2]],
      hit: [this.hit[0] || S.hit[0], this.hit[1] || S.hit[1], this.hit[2] || S.hit[2]],
    };
    this.dx = this.dy = 0; this.hit.fill(false); S.dx = S.dy = 0; S.hit.fill(false);
    return out;
  }
}
