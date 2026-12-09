// Raise both arms to say yes (07 Glass). Pure: tested in Node.
//
// One pose means "yes": both arms raised, held for a short while, with the progress shown so that
// it cannot fire by accident and the player can see it coming. Everything else on a card is done
// with a pointer or a key. The rules:
//
//   · the arms must have been DOWN since the card opened (a player who arrives with their arms up,
//     or who has just boarded something by raising them, has not answered this card);
//   · the card must have been open long enough to be read (`readS`);
//   · the hold must be continuous: lowering the arms empties the progress quickly, it does not pause;
//   · a body the tracker is unsure of counts as arms down;
//   · it fires once. After firing, the arms must come down before anything can fire again.
//
// The same thresholds as the fleet's boarding and 02's ending (raised above 0.7, down below 0.3,
// confidence above 0.5), so that one gesture means one thing everywhere.

export interface HoldOptions {
  /** seconds the arms must stay up (default 0.8: the ending's own figure) */
  holdS?: number;
  /** seconds the card must have been open before a hold can begin (default 1.2) */
  readS?: number;
  /** how fast the progress empties when the arms come down, per second (default 4: gone in a quarter of a second) */
  drainPerS?: number;
}

export const ARMS_UP = 0.7;
export const ARMS_DOWN = 0.3;
export const MIN_CONFIDENCE = 0.5;

export class HoldToConfirm {
  private readonly holdS: number;
  private readonly readS: number;
  private readonly drain: number;
  private openFor = 0;
  private held = 0;
  private wereDown = false;
  private spent = false;

  constructor(o: HoldOptions = {}) {
    this.holdS = o.holdS ?? 0.8;
    this.readS = o.readS ?? 1.2;
    this.drain = o.drainPerS ?? 4;
  }

  /** a new card: nothing carried over from the last one */
  reset(): void {
    this.openFor = 0;
    this.held = 0;
    this.wereDown = false;
    this.spent = false;
  }

  /** 0..1: how far along the hold is (what the ring on the button shows) */
  get progress(): number {
    return Math.min(1, this.held / this.holdS);
  }

  /** the player may begin a hold now (the hint "raise both arms" is true) */
  get armed(): boolean {
    return this.wereDown && !this.spent && this.openFor >= this.readS;
  }

  /** One frame. `armsRaised` is the body signal's axis (0..1), or null when there is no body.
   *  Returns true on the frame the hold completes. */
  update(dt: number, armsRaised: number | null, confidence = 1): boolean {
    this.openFor += dt;
    const sure = armsRaised !== null && confidence > MIN_CONFIDENCE;
    const up = sure && armsRaised! > ARMS_UP;
    if (sure && armsRaised! < ARMS_DOWN) { this.wereDown = true; this.spent = false; }
    if (!up || !this.wereDown || this.spent || this.openFor < this.readS) {
      this.held = Math.max(0, this.held - this.drain * this.holdS * dt);
      return false;
    }
    this.held += dt;
    if (this.held >= this.holdS) {
      this.held = 0;
      this.spent = true;
      this.wereDown = false;
      return true;
    }
    return false;
  }
}
