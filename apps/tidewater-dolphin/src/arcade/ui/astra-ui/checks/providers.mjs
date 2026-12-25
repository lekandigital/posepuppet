// providers.mjs — which parts of the game a build must hold for Astra's interface, by profile (07 Glass).
//
// The adapter (../game.ts, `providers()`) says, for every part of the game it reads, whether the running build has
// it. A check decides what that means from the PROFILE it was asked to judge, never from what happens to be there:
//
//   integration   the combined game, every lane merged (Prompt 10's candidate, 07's combined trial). Every provider
//                 is required. One that is absent FAILS, by name.
//   standalone    one lane's own branch (07's worktree on its own, where 01, 02, 06, 08 and 18 are not merged). No
//                 other lane's provider is required. One that is absent is a named SKIP, with what the interface
//                 does without it; one that is present is still checked.
//
// A visit's own address can switch a provider off whatever the build holds: under `?noAudio` (without `soundProbe`)
// 06 constructs nothing, by its own rule (audio/module.ts), so its section of the save is never made. That is said as
// a waiver for that visit, with the reason, and the provider is judged in the visit that has the sound on. A waiver
// is never implied: it is given by the caller, per visit, from that visit's own address.
//
// The adapter's own list is the list: a provider this file does not know, or one this file requires that the adapter
// does not report, fails (so a renamed or dropped provider cannot pass by being unknown).

export const PROVIDERS = {
  '01-verb': 'the dive on hold, the burst on release, the leap’s measurement',
  '02-director': 'today’s current and its clock',
  '02-book': 'the log’s chapters, Open bay',
  '03-oars': 'the rowboat and the single scull',
  '04-seaplanes': 'the three racing seaplanes',
  '05-bird': 'the Pteranodon and the butterfly',
  '06-sound': 'the sound engine and its section of the save',
  '08-bay': 'the day’s light and conditions, Night in the bay',
  '18-flight': 'the aim, the climb, the skim and the landing of an aircraft',
};

export const PROFILES = {
  integration: { required: Object.keys(PROVIDERS), says: 'the combined game: every lane’s part is required' },
  standalone: { required: [], says: 'one lane’s own branch: another lane’s part that is absent is a named skip' },
};

/** what a visit's own address switches off, whatever the build holds: { id: reason } */
export function waivedBy(query) {
  const q = new URLSearchParams(query);
  return q.has('noAudio') && !q.has('soundProbe')
    ? { '06-sound': 'this visit says ?noAudio: 06 constructs nothing under it and makes no section in the save, so 06 is judged in the visit with the sound on' }
    : {};
}

/**
 * @param list     the adapter's own report: [{ id, present, without }]
 * @param profile  'integration' | 'standalone'
 * @param waive    { id: reason } for this visit (waivedBy)
 * @returns { ok, missing: [id], skipped: [{ id, why }], present: [id], faults: [text] }
 */
export function judge(list, profile, waive = {}) {
  const P = PROFILES[profile];
  if (!P) throw new Error(`providers.mjs: no profile "${profile}" (integration | standalone)`);
  const faults = [];
  if (!Array.isArray(list) || !list.length) faults.push('the adapter reported no providers at all');
  const got = new Map((Array.isArray(list) ? list : []).map((p) => [p.id, p]));
  for (const id of got.keys()) if (!(id in PROVIDERS)) faults.push(`the adapter reports a provider this check does not know: ${id}`);
  const missing = [], skipped = [], present = [];
  for (const id of Object.keys(PROVIDERS)) {
    const p = got.get(id);
    if (!p) { faults.push(`the adapter does not report ${id}`); continue; }
    if (p.present) { present.push(id); continue; }
    if (waive[id]) { skipped.push({ id, why: waive[id] }); continue; }
    if (P.required.includes(id)) missing.push(id);
    else skipped.push({ id, why: `not in this build (${profile}): ${p.without}` });
  }
  return { ok: !missing.length && !faults.length, missing, skipped, present, faults };
}
