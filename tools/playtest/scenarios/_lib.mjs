// Shared by the scenario files (09 Playtest Lab): how to read a step's record, and the flags the
// owners' own scenario scripts use (02's cur-scenarios.sh), kept in one place.
export const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
/** a line of the policy's own score */
export const score = (run, key) => (run && run.analysis && run.analysis.score ? run.analysis.score[key] : undefined);
/** median ms from a move to an answer whose name starts with … */
export const resp = (lab, move, starts) => { const r = lab && lab.responses.rows.find((x) => x.move === move && x.answer.startsWith(starts)); return r ? r.medianMs : null; };
/** the best mark and the best number the bus says was earned on an event (or anything) */
export const bestMark = (lab) => (lab ? lab.earned.bestMark : null);
export const eventNumber = (lab, id) => { const r = lab && lab.earned.rows.find((x) => x.what === `event ${id}`); return r ? r.number : null; };
export const dead = (lab) => (lab ? lab.dead.longestS : null);
export const warns = (lab, id) => !!(lab && lab.warnings.some((w) => w.id.startsWith(id)));
export const outing = (lab, i = 0) => (lab && lab.outings[i] ? lab.outings[i] : null);
export const MARK = ['none', 'low water', 'high water', 'spring tide'];
export const passed = (x) => !!(x && x.passed === true);
export const ran = (x) => !!(x && x.run);
/** every event 02's director can offer a dolphin (as its own scenario script names them) */
export const DOLPHIN = 'events=pod-run,narrows,against-the-tide,escort,breach-line,deep-hold,porpoise-sprint';
export const DATES = ['2026-12-20', '2026-12-21', '2026-12-22'];
