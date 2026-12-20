// The Astra compositor (07 Glass): draws the Astra material under the interface's DOM.
// (Being built: this first version only says whether the material can be drawn here.)

export interface EngineLike {
  engine?: { canvas?: HTMLCanvasElement };
  post?: { outputTexture: unknown };
}

export class AstraCompositor {
  regionCount = 0;

  static supported(_engine: EngineLike | null): boolean { return false; }

  static create(_root: HTMLElement, _engine: EngineLike | null, _opts: { debug: boolean }): AstraCompositor {
    throw new Error('the Astra compositor is not built yet');
  }

  setActive(_on: boolean): void {}
  setEnhanced(_on: boolean): void {}
  frame(_dt: number): void {}
}
