// The pace events (02 The Current): registered before the world is built, as plain cards. The
// director (director/module.ts) offers and runs them. The stand-ins for other owners' events are
// NOT registered here: the director adds each one on the first frame, and only if its id is free.
import { defineModule } from '../../kernel';
import { againstTheTide, escort, lighthouseRun, narrows, podRun } from './pace';

export default defineModule({
  id: 'events/current',
  order: 60,
  register(k) {
    for (const make of [podRun, againstTheTide, escort, narrows, lighthouseRun]) k.registry.events.add(make());
  },
});
