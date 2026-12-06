// The arcade layer's interface (07 Glass owns this directory): the body layer's chip, standing
// start and help, and the default renderer of every interface slot.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { BodyUI } from './bodyUI';
import { DefaultHud } from './hud';

export default defineModule({
  id: 'ui',
  order: 10, // first, so that every later module's slots are drawn from their first frame
  install(k, a) {
    const arcade = a as Arcade;
    // development and automated runs never offer the camera when told not to (?noCamera)
    const bodyUI = new BodyUI(arcade.body, { allowCamera: !k.flags.has('noCamera') });
    k.hud.help.attach({ set: (title, lines) => bodyUI.setHelp(title, lines), show: (ms) => bodyUI.showHelp(ms) });
    // toasts go to Tidewater's own (the app's UI is made before the arcade is installed)
    const toast = (text: string, ms: number): void => { arcade.app.ui?.ui?.toast?.(text, ms); };
    new DefaultHud(bodyUI.root, k.hud, k.markers, toast);
    // the default prompt is Tidewater's own prompt pill: the arcade hands hud.prompt to it (Arcade.vendorPrompt)
    arcade.promptInVendorPill = true;
  },
});
