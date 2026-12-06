// The session's ending (02 The Current owns this directory: Session, Progress and this file).
// Finish, on the bar, closes the session into the record and shows what it was; a new session
// starts behind the card.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';

export default defineModule({
  id: 'core',
  order: 20,
  install(k, a) {
    const arcade = a as Arcade;
    const finish = (): void => {
      const s = arcade.session.finish();
      const placeNames: Record<string, string> = {};
      for (const p of k.registry.places.list) placeNames[p.id] = p.name;
      k.bus.emit('session:finish', { activeSec: s.activeSec, playSec: s.playSec });
      const week = arcade.progress.thisWeek();
      k.hud.card.show({
        kind: 'ending', pauses: true,
        data: { summary: s, weekActiveSec: week.activeSec, weekDays: week.days, tideWeeks: arcade.progress.tideWeeks(), placeNames, now: k.clock.now() },
        plain: { kicker: 'Session', title: `${Math.round(s.activeSec / 60)} active minutes`, sub: `of ${Math.round(s.playSec / 60)} in the world` },
        actions: [{ id: 'keep', label: 'Keep going' }, { id: 'done', label: 'Done for now', primary: true }],
        // the two taps: how it felt, how hard it was (asked by the ending card's renderer)
        onAction(id, got) {
          if (id === 'done' && got.felt !== undefined && got.effort !== undefined) { arcade.progress.feeling(got.felt, got.effort); arcade.progress.save(); }
        },
      });
      arcade.log('finish', `${Math.round(s.activeSec)} active s`);
      arcade.startSession();
    };
    arcade.finish = finish;
    k.hud.actions.set('finish', { label: 'Finish', order: 90, onPress: finish });
  },
});
