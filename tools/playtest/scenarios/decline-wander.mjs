// Decline and wander (GAMEPLAY_VALIDATION.md): Tired and Erratic.
// "The current waits; nothing breaks; Finish works anywhere."
import { score, outing, DOLPHIN } from './_lib.mjs';
export default {
  name: 'decline-wander', title: 'Decline and wander',
  asks: 'Tired and Erratic players: the current waits, nothing breaks, tracking that is lost is found again, and Finish works anywhere.',
  steps: [
    // any build: the tour as an erratic player and as one who tires a minute in
    { id: 'tour-erratic', policy: 'tw-tour', persona: 'erratic', seconds: 300 },
    { id: 'tour-tired', policy: 'tw-tour', persona: 'tired:45', seconds: 300 },
    // with a current (02): its own decliner and wanderer, and whole outings as Tired and Erratic
    { id: 'decline', policy: 'cur-decline', seconds: 900, flags: `length=swim&${DOLPHIN}`, date: '2026-12-21', says: '02\'s decliner' },
    { id: 'wander', policy: 'cur-wander', seconds: 600, flags: `length=swim&${DOLPHIN}`, date: '2026-12-20', says: '02\'s wanderer' },
    { id: 'outing-tired', policy: 'cur-outing', persona: 'tired:240', seconds: 900, flags: `length=swim&${DOLPHIN}`, date: '2026-12-21' },
    { id: 'outing-erratic', policy: 'cur-outing', persona: 'erratic', seconds: 900, flags: `length=swim&${DOLPHIN}`, date: '2026-12-22' },
    // a sortie by an erratic pilot (04)
    { id: 'sortie-erratic', policy: 'fly-sortie', seconds: 700, env: { FLY_PLANE: 'm33', FLY_PERSONA: 'erratic' }, says: '04\'s erratic' },
  ],
  columns: [
    { title: 'Mistakes made', value: (run) => (run.player && run.player.filter && run.player.filter.faults ? run.player.filter.faults.length : null) },
    { title: 'Tired from s', value: (run) => (run.player && run.player.filter && run.player.filter.tiredAt != null ? Math.round(run.player.filter.tiredAt) : null) },
    { title: 'Tracking lost > 5 s', value: (run, lab) => (lab ? lab.stuck.filter((s) => s.kind.startsWith('tracking')).length : null) },
    { title: 'Stuck', value: (run, lab) => (lab ? lab.stuck.filter((s) => !s.kind.startsWith('tracking')).length : null) },
    { title: 'Outing finished', value: (run, lab) => (outing(lab) ? (outing(lab).finished ? 'yes' : 'NO') : null) },
    { title: 'Declined', value: (run, lab) => (outing(lab) ? outing(lab).events.filter((e) => e.outcome === 'declined').length : null) },
    { title: 'Page errors', value: (run) => (run.errors ? run.errors.length : null) },
  ],
  checks: ({ runs, byId }) => {
    const got = runs.filter((x) => x.run);
    const out = [
      { ok: got.length ? got.every((x) => !x.lab || !x.lab.stuck.some((s) => /never found/.test(s.kind))) : null, text: 'tracking that was lost was always found again' },
      { ok: got.length ? got.every((x) => (x.run.errors ?? []).length === 0) : null, text: 'nothing broke: no page error in any run' },
      { ok: got.length ? got.every((x) => !x.lab || !x.lab.stuck.some((s) => s.kind === 'working and going nowhere')) : null, text: 'no player ended up working and going nowhere' },
    ];
    const e = byId['tour-erratic'];
    if (e && e.run && e.run.player && e.run.player.filter) out.push({ ok: e.run.player.filter.faults.length >= 2, text: `the Erratic player really made mistakes (${e.run.player.filter.faults.map((f) => f.kind).join(', ')})` });
    const w = runs.filter((x) => x.lab && x.lab.outings.length);
    out.push({ ok: w.length ? w.every((x) => x.lab.outings[0].finished) : null, text: w.length ? 'every outing still reached its ending' : 'no outing in this tree: "the current waits" and "Finish works anywhere" cannot be judged here' });
    return out;
  },
};
