// The scull's 500 m regatta by body in the sea of a day, WHERE THERE IS NO DIRECTOR (03 Oars, 2026-12-25).
//
// In the game that has 02's director the 500 m is not offered: it does not fit in the director's
// water, and inside an outing both boats race 250 m (docs/arcade/03-oars.md, "Stage B"). The 500 m
// bay course itself is unchanged, and the only way it is raced today is through rowing's own
// stand-in start (the day gate), which stands down when a director exists. So this run is played
// with ?noCurrent: A ROUTE THROUGH A FLAG, NOT THE DEFAULT GAME, and every record of it says so.
//
// Without the director nobody publishes the day (`current:day`), so 08 makes no sea of it and the
// bay has the vendored default sea whatever ?date= says (read in the page on 2026-12-25:
// row03-FX-cards-moanara-breezy-nodirector-01: no `world:weather`, `arcade.bay.world()` null).
// The day is therefore SET BY HAND, once, through 08's own handle for exactly that
// (`arcade.bay.setDay`, "the same as hearing 02's current:day"): 2026-12-25 as 02's calendar gives
// it and as 08 made a sea of it in every other run of that date ("Breezy", swell 0.49). That one
// call is the only thing here that a player could not do; the score says what 08 then showed.
// Everything else is the default: the Moanara Isles (or ?world=legacy), the whole fleet at the
// float (no ?crafts=), 07's interface.
//
//   box.sh play row-regatta-sea --from=<a build> --policies=<game/03-oars> --date=2026-12-25 --capture
//
// (the player is tools/playtest/policies/row-outing.mjs with the regatta's goal; its score says the
// place, the time and how often the sea came over her deck ends)
import base from './row-regatta.mjs';
import { PICTURE } from './row-picture.mjs';

const DAY = { date: '2026-12-25', hour: 16.4, sky: 'gold', swell: 0.49, moonlit: false, whale: false, words: 'Late light, turning gold' };
const SEA = `
  try {
    const B = window.__ARCADE && window.__ARCADE.bay;
    if (!mem.rowDay && B && typeof B.setDay === 'function') { B.setDay(${JSON.stringify(DAY)}); mem.rowDay = { at: +t.toFixed(1), asked: ${JSON.stringify(DAY)}, world: null }; }
    else if (mem.rowDay && !mem.rowDay.world && B && t - mem.rowDay.at > 2) { mem.rowDay.world = B.world(); }
  } catch (e) { mem.rowDayError = String(e && e.message).slice(0, 160); }
`;
const policy = new Function('s', 't', 'mem', 'goal', `const play = ${base.policy.toString()};\n  const act = play(s, t, mem, goal);\n${PICTURE}\n${SEA}\n  return act;`);

export default {
  ...base,
  name: 'row-regatta-sea',
  describe: 'Regular rower in the scull, no director (?noCurrent), the whole fleet at the float, the day\'s sea set by hand through 08\'s own handle: through the day gate into the 500 m regatta (place and time; the sea over her deck ends).',
  flags: 'rowEvent=regatta&noCurrent',
  policy,
  score(ctx) {
    const out = base.score(ctx);
    const m = (ctx && ctx.mem) || {};
    return { 'the sea (set by hand through arcade.bay.setDay: no director publishes the day)': m.rowDay ? JSON.stringify(m.rowDay.world || m.rowDay.asked) : `not set${m.rowDayError ? ': ' + m.rowDayError : ''}`, ...out };
  },
};
