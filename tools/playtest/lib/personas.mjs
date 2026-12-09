// Personas: the bodies that play the game (09 Playtest Lab).
//
// A persona is three things, kept apart so that ANY policy can be played as any persona:
//
//   body    limits on the synthetic performer (how fast it can squat and stand, how it is framed,
//           how still it stands) and a FILTER between the policy and the body: whatever the policy
//           asks for is made shallower, slower, less even, later or faultier before the body does it.
//           The policy does not have to know. This is what makes "Lazy really moves half as much" a
//           fact about the body and not about one policy.
//   seeing  how late the player sees the game (reaction time).
//   style   how the player decides: what they follow, how long they hesitate at something new, how
//           often they decline. Hesitation is applied by the filter (to any policy), and only the
//           Newcomer has any (the specification's one to two seconds): everyone else is late by their
//           reaction time alone. (On 2026-12-09 a Regular that hesitated 0.3 s made 01's own policy
//           fail its cue check: the policy times its command, and the body was moving 0.3 s later.) The rest can
//           only be honoured by a policy that reads it (`mem.lab.persona.style`): the lab's own
//           `tw-*` policies do, and an owner's policy may.
//
//   node tools/playtest/play.mjs tidewater --policy=<any> --inject --persona=<id>[:<variant>]
//
// The seven of the package's GAMEPLAY_VALIDATION.md, and two added on 2026-12-08 (package v3):
//
//   regular    the reference form: 1.2 kicks a second at full depth, a full squat, a brisk stand
//   newcomer   shallow kicks (60 % of the reference), a slow uneven cadence, shallow slow squats, leans at the
//              standing start, hesitates one to two seconds before each new thing, sees the game later
//   chaser     full depth and more, quicker, fast clean stands, hardly hesitates
//   lazy       half of everything that is effort (kick, squat, reach, rhythm), slowly; it leans at 70 %. By default it stands its standing start and sea trial honestly and is
//              lazy afterwards (a game that measures the player would otherwise measure laziness as their best);
//              `lazy:always` is lazy from the first frame, calibration included
//   seated     waist-up landmarks only (the camera sees no legs); a squat becomes a forward fold and a reach.
//              `seated:chair` is a body sitting on a chair with its legs in the picture (thighs level)
//   tired      regular for five minutes, then cadence and depth fall by a third; declines some events.
//              `tired:<seconds>` moves the moment (for short tests)
//   erratic    regular, with mistakes on a schedule: tracking drops out, steps out of frame, holds a lean, sits
//              down, spreads the arms; leans at the standing start
//   keyboard   no body at all: the camera is never used and nothing is injected. The policy's commands are turned
//              into the keys a keyboard player would hold (the game adapter's `keymap`), or the policy gives keys
//              itself (`keys: ['KeyW', …]`, `mouse: { dx, dy }`)
//   freeflier  a regular body whose style is to have no goal: it picks a flying animal and simply flies
//   skill:<1..5>  five bodies at rising skill (1 the Newcomer's form, 3 the Regular's, 5 the Chaser's) for rival ladders
//
// Personas are generated bodies, not people. Their value is comparison: Lazy against Regular against
// Chaser on the same task. Nothing a persona does says whether a person would enjoy it.

import { HUMAN_RATES } from './performer.mjs';

const R = HUMAN_RATES;
/** what "the reference form" is, in the performer's own units (policies written at these values are Regular) */
export const REFERENCE = { kick: { hz: 1.2, amp: 0.25 }, squat: 0.6, lean: 9, row: { spm: 26, amp: 1 }, flap: { hz: 1.2, amp: 0.5 } };

const BODY1 = { depth: 1, cadence: 1, uneven: 0, squat: 1, reach: 1, lean: 1 };

export const PERSONAS = {
  regular: {
    id: 'regular', title: 'Regular', shows: 'the standard outing\'s pacing and totals',
    performer: { seed: 1, stillness: 'real', rates: R }, reactionMs: 220, body: BODY1,
    style: { follows: 'the current', hesitateS: [0, 0], declines: 0 },
  },
  newcomer: {
    id: 'newcomer', title: 'Newcomer', shows: 'a first breach under 90 s; nothing needs skill to finish',
    performer: { seed: 11, stillness: 'real', rates: { ...R, crouch: 1.25, leanX: 30, leanY: 30 } }, reactionMs: 320,
    body: { depth: 0.6, cadence: 0.8, uneven: 0.25, squat: 0.7, reach: 0.85, lean: 0.75 },
    style: { follows: 'Luma and the cues on screen', hesitateS: [1.0, 2.0], declines: 0 },
    start: { leanDeg: 7, forS: 1.6 },
  },
  chaser: {
    id: 'chaser', title: 'Chaser', shows: 'the skill ceiling exists and can be reached',
    performer: { seed: 5, stillness: 'real', rates: { ...R, crouch: 3.2, armsUp: 3.5, armsOut: 3.5 } }, reactionMs: 180,
    body: { depth: 1.2, cadence: 1.125, uneven: 0, squat: 1.17, reach: 1, lean: 1.2 },
    style: { follows: 'marks', hesitateS: [0, 0], declines: 0 },
  },
  lazy: {
    id: 'lazy', title: 'Lazy', shows: 'lazy movement earns little',
    performer: { seed: 7, stillness: 'real', rates: { ...R, crouch: 1.1 } }, reactionMs: 260,
    // half of everything that is effort. It leans at 70 %, not 50: on 2026-12-09 a half lean left Keel's tour circling
    // its marks (the dolphin's turning circle was wider than the mark), and a persona that cannot arrive where the
    // effort is asked for shows nothing about what lazy effort earns.
    body: { depth: 0.5, cadence: 0.85, uneven: 0, squat: 0.5, reach: 0.5, lean: 0.7 },
    style: { follows: 'the least that registers', hesitateS: [0, 0], declines: 0 },
    calibrate: 'honest',
    variants: { always: { calibrate: 'own' } },
  },
  seated: {
    id: 'seated', title: 'Seated', shows: 'the whole game can be played and marked seated',
    performer: { seed: 3, stillness: 'real', framing: 'upper', rates: { ...R, leanY: 60 } }, reactionMs: 220, body: BODY1,
    style: { follows: 'the current', hesitateS: [0, 0], declines: 0 },
    seatedMap: { foldDeg: 30 },
    variants: { chair: { performer: { seed: 3, stillness: 'real', framing: 'seated', seated: true, rates: { ...R, leanY: 60 } } } },
  },
  tired: {
    id: 'tired', title: 'Tired', shows: 'declining is graceful; the outing still ends well',
    performer: { seed: 13, stillness: 'real', rates: R }, reactionMs: 240, body: BODY1,
    style: { follows: 'the current', hesitateS: [0, 0], declines: 0.4 },
    after: { atS: 300, fadeS: 30, depth: 0.67, cadence: 0.67, squat: 0.67, crouchRate: 1.3 },
    arg: (P, v) => { const s = Number(v); if (Number.isFinite(s) && s > 0) P.after = { ...P.after, atS: s, fadeS: Math.min(30, s / 4) }; },
  },
  erratic: {
    id: 'erratic', title: 'Erratic', shows: 'recovery from mistakes and from lost tracking',
    performer: { seed: 17, stillness: 'real', rates: R }, reactionMs: 220, body: BODY1,
    style: { follows: 'the current', hesitateS: [0, 0], declines: 0 },
    start: { leanDeg: 7, forS: 2 },
    faults: { everyS: [14, 26], firstAfterS: 8, kinds: ['dropout', 'out of frame', 'lean held', 'sat down', 'arms out', 'dropout'] },
  },
  // five bodies at rising skill, for the rival ladders (tools/playtest/rivals.mjs): skill:1 is the Newcomer's form
  // without its hesitation, skill:3 the Regular, skill:5 the Chaser. `skill` alone is skill:3.
  skill: {
    id: 'skill', title: 'Skill', shows: 'a ladder of rivals, gentlest first',
    performer: { seed: 29, stillness: 'real', rates: R }, reactionMs: 220, body: BODY1, skill: 3,
    style: { follows: 'the route', hesitateS: [0, 0], declines: 0 },
    arg: (P, v) => {
      const k = Math.min(5, Math.max(1, Math.round(Number(v) || 3)));
      const at = (a) => a[k - 1];
      P.skill = k; P.title = `Skill ${k} of 5`;
      P.body = { depth: at([0.6, 0.8, 1, 1.1, 1.2]), cadence: at([0.8, 0.9, 1, 1.06, 1.125]), uneven: at([0.2, 0.08, 0, 0, 0]), squat: at([0.7, 0.85, 1, 1.08, 1.17]), reach: 1, lean: at([0.8, 0.9, 1, 1.1, 1.2]) };
      P.reactionMs = at([320, 260, 220, 200, 180]);
      P.performer = { ...P.performer, seed: 29 + k, rates: { ...R, crouch: at([1.25, 1.6, 2, 2.6, 3.2]) } };
    },
  },
  keyboard: {
    id: 'keyboard', title: 'Keyboard', shows: 'everything can be played without a camera',
    performer: null, reactionMs: 220, body: BODY1, keys: true,
    style: { follows: 'the current', hesitateS: [0, 0], declines: 0 },
  },
  freeflier: {
    id: 'freeflier', title: 'Free flier', shows: 'a flying animal can be chosen and flown with nothing asked, nagged or locked',
    performer: { seed: 19, stillness: 'real', rates: R }, reactionMs: 220, body: BODY1,
    style: { follows: 'nothing: no goal', hesitateS: [0, 0], declines: 1, goal: 'none' },
  },
};
export const PERSONA_IDS = Object.keys(PERSONAS);

/** 'lazy', 'lazy:always', 'tired:120', 'seated:chair' → a persona object (a copy; plain data, safe to send to the page) */
export function personaFor(spec) {
  if (!spec) return null;
  if (typeof spec === 'object') return spec;
  const [id, arg] = String(spec).split(':');
  const base = PERSONAS[id];
  if (!base) throw new Error(`unknown persona "${id}": have ${PERSONA_IDS.join(', ')}`);
  const P = JSON.parse(JSON.stringify({ ...base, variants: undefined, arg: undefined }));
  P.spec = String(spec);
  if (arg !== undefined && arg !== '') {
    if (base.variants && base.variants[arg]) Object.assign(P, JSON.parse(JSON.stringify(base.variants[arg])), { variant: arg });
    else if (base.arg) { base.arg(P, arg); P.variant = arg; }
    else throw new Error(`persona "${id}" has no variant "${arg}"${base.variants ? `: have ${Object.keys(base.variants).join(', ')}` : ''}`);
  }
  return P;
}

/** one line for a report */
export function describePersona(P) {
  if (!P) return 'the policy\'s own body (no persona given)';
  if (P.keys) return 'Keyboard: no body and no camera; keys only';
  const b = P.body, bits = [];
  if (b.depth !== 1) bits.push(`depth × ${b.depth}`);
  if (b.cadence !== 1) bits.push(`cadence × ${b.cadence}`);
  if (b.uneven) bits.push(`uneven ± ${Math.round(b.uneven * 100)} %`);
  if (b.squat !== 1) bits.push(`squat × ${b.squat}`);
  if (b.reach !== 1) bits.push(`reach × ${b.reach}`);
  if (b.lean !== 1) bits.push(`lean × ${b.lean}`);
  if (P.performer.rates.crouch !== R.crouch) bits.push(`squats and stands at ${P.performer.rates.crouch} a second`);
  if (P.performer.framing === 'upper') bits.push('seen from the waist up');
  if (P.performer.seated) bits.push('sitting, legs in the picture');
  if (P.seatedMap) bits.push('a squat is a forward fold');
  if (P.after) bits.push(`after ${P.after.atS} s cadence and depth × ${P.after.depth}`);
  if (P.start) bits.push(`leans ${P.start.leanDeg}° for the first ${P.start.forS} s`);
  if (P.faults) bits.push(`a mistake every ${P.faults.everyS[0]} to ${P.faults.everyS[1]} s`);
  if (P.calibrate === 'honest') bits.push('calibrates honestly first');
  return `${P.title}${P.variant ? ` (${P.variant})` : ''}: ${bits.length ? bits.join(', ') : 'the reference form'}; sees the game ${P.reactionMs} ms late${P.style.hesitateS[1] > 0 ? `; hesitates ${P.style.hesitateS[0]} to ${P.style.hesitateS[1]} s at something new` : ''}`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERIODIC = ['kick', 'dip', 'row', 'march', 'flap', 'wing', 'sway'];
const REACH_KEYS = ['armsOut', 'armsUp', 'handsFwd', 'armOutR', 'armUpR', 'armOutL', 'armUpL'];
const STEER_KEYS = ['leanX', 'leanY', 'yaw'];

/**
 * The filter between a policy and the body. `apply(cmd, t, ctx)` gives the command the body will act on.
 *   ctx.ready        the game has taken the standing start (before that nothing hesitates and no mistake is made)
 *   ctx.calibrating  the game is measuring the player (a sea trial): an honest calibrator plays its best
 * `state` is the record: hesitations, mistakes made (when, what, how long), whether fatigue has set in.
 */
export function createPersonaFilter(P) {
  const rng = mulberry32(((P.performer ? P.performer.seed : 23) * 31 + 5) >>> 0);
  const between = ([a, b]) => a + (b - a) * rng();
  const st = { id: P.id, hesitations: 0, hesitatedS: 0, faults: [], tiredAt: null, held: null, heldUntil: -1, tag: undefined, fault: null, nextFaultAt: P.faults ? (P.faults.firstAfterS ?? 8) + between(P.faults.everyS) * 0.5 : Infinity, readyAt: null };
  const scale = (o, k, f, cap) => { if (o && typeof o[k] === 'number') o[k] = cap !== undefined ? Math.min(cap, o[k] * f) : o[k] * f; };

  return {
    state: st,
    apply(cmd, t, ctx = {}) {
      const ready = ctx.ready !== false;
      if (ready && st.readyAt === null) st.readyAt = t;
      const out = { ...cmd, pose: { ...(cmd.pose ?? {}) } };
      for (const k of PERIODIC) if (cmd[k]) out[k] = { ...cmd[k] };

      // ---- the standing start: some players are leaning when the game takes "upright"
      if (P.start && t < P.start.forS) out.pose.leanX = (out.pose.leanX ?? 0) + P.start.leanDeg;

      // ---- hesitation: something new is acted on a moment late. Steering goes straight through
      // (a hesitating player still holds a course); what waits is the action: rhythm, squat, arms.
      const action = (c) => { const a = { pose: {} }; for (const k of PERIODIC) if (c[k]) a[k] = c[k]; for (const [k, v] of Object.entries(c.pose ?? {})) if (!STEER_KEYS.includes(k)) a.pose[k] = v; if (c.dropout) a.dropout = true; return a; };
      if (ready && !cmd.done && cmd.tag !== st.tag) {
        const first = st.tag === undefined;
        st.tag = cmd.tag;
        if (!first && st.held && P.style.hesitateS[1] > 0) { const h = between(P.style.hesitateS); st.heldUntil = t + h; st.hesitations++; st.hesitatedS += h; }
      }
      let acting = out;
      if (ready && t < st.heldUntil && st.held) {
        acting = { ...out, pose: { ...st.held.pose } };
        for (const k of STEER_KEYS) if (out.pose[k] !== undefined) acting.pose[k] = out.pose[k];
        for (const k of PERIODIC) { if (st.held[k]) acting[k] = st.held[k]; else delete acting[k]; }
        acting.hesitating = true;
      } else if (ready) st.held = action(out);
      const c = acting;

      // ---- the body's limits. An honest calibrator plays its best while the game measures it.
      const honest = P.calibrate === 'honest' && (!ready || ctx.calibrating);
      let b = honest ? BODY1 : P.body;
      if (P.after && st.readyAt !== null) {
        const since = t - st.readyAt - P.after.atS;
        if (since > 0) {
          if (st.tiredAt === null) st.tiredAt = t;
          const k = Math.min(1, since / Math.max(1, P.after.fadeS ?? 30));
          b = { ...b, depth: b.depth * (1 + (P.after.depth - 1) * k), cadence: b.cadence * (1 + (P.after.cadence - 1) * k), squat: b.squat * (1 + ((P.after.squat ?? 1) - 1) * k) };
        }
      }
      const wobble = b.uneven ? 1 + b.uneven * Math.sin(t * 1.7 + 0.6 * Math.sin(t * 0.37)) : 1;
      const cad = b.cadence * wobble;
      scale(c.kick, 'hz', cad); scale(c.kick, 'amp', b.depth);
      scale(c.dip, 'hz', cad); scale(c.dip, 'depth', b.squat);
      scale(c.row, 'spm', cad); scale(c.row, 'amp', b.depth, 1);
      scale(c.march, 'hz', cad); scale(c.march, 'liftDeg', b.depth);
      scale(c.flap, 'hz', cad); scale(c.flap, 'amp', b.depth);
      scale(c.wing, 'hz', cad); scale(c.wing, 'amp', b.depth);
      scale(c.pose, 'crouch', b.squat, 1);
      scale(c.pose, 'hop', b.squat);
      for (const k of REACH_KEYS) scale(c.pose, k, b.reach);
      for (const k of ['leanX', 'leanY']) if (!(P.start && t < P.start.forS && k === 'leanX')) scale(c.pose, k, b.lean);

      // ---- a seated or waist-up player: there are no legs to squat with. The dive is a forward fold, the
      // burst is sitting tall with the arms thrown up (01 The Verb's seated mapping); knee dips become the torso wave.
      if (P.seatedMap) {
        const sq = c.pose.crouch ?? 0;
        if (sq > 0) { c.pose.leanY = (c.pose.leanY ?? 0) + P.seatedMap.foldDeg * Math.min(1, sq / REFERENCE.squat); c.pose.crouch = 0; }
        if (c.dip) { c.kick = c.kick ?? { hz: c.dip.hz, amp: REFERENCE.kick.amp * Math.min(1.2, (c.dip.depth ?? 0.3) / 0.3) }; delete c.dip; }
        if (c.pose.hop) c.pose.hop = 0;
      }

      // ---- mistakes on a schedule (never while the game is taking the standing start)
      if (P.faults && ready) {
        if (!st.fault && t >= st.nextFaultAt) {
          const kind = P.faults.kinds[Math.floor(rng() * P.faults.kinds.length)];
          const dur = kind === 'dropout' ? 0.4 + rng() * 0.9 : kind === 'out of frame' ? 3.4 : kind === 'lean held' ? 2.5 + rng() * 1.5 : kind === 'sat down' ? 1.6 : 1.4;
          st.fault = { kind, from: t, until: t + dur, side: rng() < 0.5 ? -1 : 1 };
          st.faults.push({ t: +t.toFixed(1), kind, seconds: +dur.toFixed(1) });
        }
        if (st.fault) {
          const f = st.fault;
          if (t >= f.until) { st.fault = null; st.nextFaultAt = t + between(P.faults.everyS); }
          else {
            c.fault = f.kind;
            if (f.kind === 'dropout') c.dropout = true;
            else if (f.kind === 'out of frame') { for (const k of PERIODIC) delete c[k]; c.pose = { stepX: 2.6 * f.side }; }
            else if (f.kind === 'lean held') c.pose.leanX = 11 * f.side;
            else if (f.kind === 'sat down') { for (const k of PERIODIC) delete c[k]; c.pose = { ...c.pose, crouch: 0.85 }; }
            else if (f.kind === 'arms out') c.pose = { ...c.pose, armsOut: 1, armsUp: 0 };
          }
        }
      }
      return c;
    },
  };
}
