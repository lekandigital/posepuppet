// What the world remembers, in the running game (02 The Current owns this directory: Session,
// Progress, the book, the ending). This module makes the book (the tide's marks as they are passed,
// the log, chapters, sea legs, the welcome back, the Today screen's data), puts Finish on the bar,
// and gives the harness its state blocks. The director (director/module.ts) takes Finish over when
// an outing is in hand.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import { Book, setBook } from './book';
import { lastEnding, showEnding } from './ending';
import { marksTally } from '../progress/marks';
import { CHAPTERS } from '../progress/log';

export default defineModule({
  id: 'core',
  order: 20,
  install(k, a) {
    const arcade = a as Arcade;
    const book = new Book(k, arcade);
    setBook(book);

    // Finish, on the bar: a swim with no current in hand still ends in the four beats
    const finish = (): void => {
      showEnding(k, arcade, book, { outing: { length: 'free', mood: '', finished: false, declined: 0 }, moment: null });
    };
    arcade.finish = finish;
    k.hud.actions.set('finish', { label: 'Finish', order: 90, onPress: () => arcade.finish() });

    // ---- bodies open with the log's chapters (or at once, in open bay). A craft that is not open
    // yet still lies at the float to be seen; coming alongside her says when she opens, and nothing more.
    k.registry.craft.gate = (def) => book.available(def.chapter);
    let lockedPrompt: { key: string; text: string } | null = null;
    const lockedNear = (x: number, z: number): { name: string; chapter: number } | null => {
      for (const c of arcade.fleet.crafts) {
        if (k.registry.craft.isOpen(c.id)) continue;
        const b = arcade.fleet.world.berths[c.id] as { x: number; z: number } | undefined;
        const def = k.registry.craft.get(c.id);
        if (b && def && Math.abs(b.x - x) < 5 && Math.abs(b.z - z) < 13) return { name: def.name, chapter: def.chapter ?? 1 };
      }
      return null;
    };

    // ---- the progress document as a file (07 Glass gives these a place in the gear sheet)
    (arcade as unknown as { progressFile: unknown }).progressFile = {
      /** the text of the file to save, and the name to save it under */
      text: (): string => arcade.progress.exportText(),
      name: (): string => arcade.progress.exportName(),
      /** take a document from a file's text: { ok: true, from } or { ok: false, why } */
      load: (text: string) => arcade.progress.importText(text),
    };

    let started = false;
    k.registry.systems.add({
      id: 'core', order: 20,
      update(f) {
        // (once every module has installed: the registries are complete)
        if (!started) { started = true; book.start(); }
        book.frame();
        // alongside a craft whose chapter has not opened
        const near = f.mode === 'dolphin' && !arcade.fleet.prompt ? lockedNear(f.player.x, f.player.z) : null;
        if (near) {
          const text = `The ${near.name.toLowerCase()} is for a later page of the log: "${CHAPTERS[Math.min(near.chapter, CHAPTERS.length) - 1].name}". Keep the week's tide and it opens.`;
          if (!lockedPrompt || lockedPrompt.text !== text) { lockedPrompt = { key: '·', text }; k.hud.prompt.set(lockedPrompt); }
        } else if (lockedPrompt) { if (k.hud.prompt.get() === lockedPrompt) k.hud.prompt.set(null); lockedPrompt = null; }
      },
    });

    // ---- pages of the field guide: marks and bay records, the log
    arcade.guide.set('marks', () => {
      const p = arcade.progress.data;
      const names = new Map<string, string>(k.registry.events.list().map((e) => [`event:${e.id}`, e.name]));
      const rows = Object.entries(p.marks).filter(([, m]) => m.mark > 0).map(([key, m]): [string, string] => [names.get(key) ?? key.replace(/^(event|passage):/, ''), ['', 'Low water', 'High water', 'Spring tide'][m.mark]]);
      return rows.length ? { title: 'Marks', rows } : null;
    });
    arcade.guide.set('log', () => {
      const v = book.view();
      return { title: `The log · ${v.found} of ${v.total}`, rows: v.chapters.filter((c) => c.open).map((c): [string, string] => [c.name, `${c.found} of ${c.total}`]) };
    });

    // ---- what the harness reads
    const st = k.registry.state;
    st.add('tide', () => { const t = arcade.progress.tide(); return { weeks: t.weeks, best: t.best, state: t.state, absorbed: t.absorbed, keptTotal: t.keptTotal, keptBefore: t.keptBefore, weekSec: Math.round(t.week.activeSec), kept: t.week.kept, lighthouse: t.week.lighthouse, harbour: t.week.harbour }; });
    st.add('log', () => { const v = book.view(); return { chapter: v.chapter, openBay: book.openBay(), found: v.found, total: v.total, next: v.next, nextLine: v.nextLine, opened: Object.keys(arcade.progress.data.log.opened).length, entries: Object.keys(arcade.progress.data.log.entries).length }; });
    st.add('marks', () => ({ ...marksTally(arcade.progress.data.marks), byKey: Object.fromEntries(Object.entries(arcade.progress.data.marks).map(([key, m]) => [key, m.mark])), records: Object.fromEntries(Object.entries(arcade.progress.data.records.events).map(([key, r]) => [key, r.best])) }));
    st.add('sealegs', () => { const s = arcade.progress.seaLegs(); return { level: s.level, frac: Math.round(s.frac * 100) / 100, pending: s.pending, bonusSec: arcade.progress.data.sealegs.bonusSec }; });
    st.add('today', () => { const t = book.today(); return { date: t.date, conditions: t.conditions, suggested: t.suggested, offer: t.offer, welcomeBack: t.welcomeBack, first: t.first, monthlyDue: t.monthlyDue, tideWords: t.tideWords, nextLine: t.log.nextLine, coming: t.coming.slice(0, 3) }; });
    st.add('ending', () => lastEnding);
    st.add('progress', () => ({ v: arcade.progress.data.v, origin: arcade.progress.origin, outings: arcade.progress.data.totals.outings, sessions: arcade.progress.data.totals.sessions, daysAway: book.daysAway }));
  },
});
