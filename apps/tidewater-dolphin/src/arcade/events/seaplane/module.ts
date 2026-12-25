// The seaplanes' course and events (04 Seaplanes owns this directory).
//
//   the pylon course   round the island, always there when a seaplane is in hand: a flying start
//                      across the line south of the lighthouse, four pylons, a lap clock, the
//                      player's best clean lap flown beside them as a ghost aircraft (Course.ts,
//                      ghost.ts, GhostPlane.js)
//   three event cards  for 02's director: the pylon lap (one card, registered for each aircraft),
//                      the touch-and-go, and the scenic return
//   unlocking          as data (unlocks.ts)
//
// Everything the player is told goes through the kernel's slots (number, toast, markers); every
// fact goes on the bus (craft/seaplane/flyEvents.ts). Rival laps from 09 arrive through
// `arcade.flyCourse.addRival(run)`.
import { defineModule, type EventCard, type Kernel } from '../../kernel';
import type { Arcade } from '../../index';
import '../../craft/seaplane/flyEvents';
import { ALIGHT_AT } from '../../craft/seaplane/Seaplane.js';
import { flyProgress, type FlyProgress } from '../../craft/seaplane/flyProgress';
import { ISLAND_COURSE, CourseRun, lapText, lapMark, courseForWorld, worldOf, type CourseDef, type LapEvent } from './Course';
import { GhostRecorder, sampleGhost, type GhostRun, type GhostPose } from './ghost';
import { GhostPlanes } from './GhostPlane.js';
import { FLY_UNLOCKS, flyUnlocked } from './unlocks';
import { TOUCH_AT, TOUCH_MARKS, RETURN_MARKS, touchMark, returnMark, flyNeeds } from './cards';

export { TOUCH_AT };

/** what this module reads of a seaplane (Seaplane.js is plain JavaScript) */
interface Plane {
  id: string; kind: string; name: string; wreck: number; height: number;
  s: { x: number; y: number; z: number; chi: number; v: number; mode: 'water' | 'air'; airspeed: number };
  model: unknown; holder: unknown;
  /** the sortie (Sortie.ts): told when a lap is being timed, so that it does not advise easing the throttle */
  core: { racing: boolean; yieldMark: boolean; touching?: boolean };
}

// the course of the world in play: the original island's until install() has seen which world the app built
// (the Moanara Isles have a course of their own: Course.ts)
let course: CourseDef = ISLAND_COURSE;
/** how many times the kit's four-metre pylon the course's pylons and the start line's marks are drawn */
const PYLON_SCALE = 8, LINE_SCALE = 5;
const key = (craft: string): string => `${course.id}:${craft}`;
const km = (d: number): string => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m');

// ---- what the three cards and the per-frame system share (set up in install)
const H = {
  k: null as Kernel | null,
  arcade: null as Arcade | null,
  fly: null as { data: FlyProgress; save(): void } | null,
  run: new CourseRun(course),
  rec: new GhostRecorder(),
  ghosts: null as GhostPlanes | null,
  /** the lap being raced against: the player's best, or a rival's */
  against: null as { samples: number[]; seconds: number; splits: number[]; label: string } | null,
  /** where the ghost aircraft is this frame (null when none is drawn): published in the state block for the sound */
  ghostNow: null as { label: string; x: number; y: number; z: number; kmh: number; yaw: number } | null,
  rivals: [] as { craft: string; name: string; run: GhostRun }[],
  /** another owner's ghost of a seaplane, to be drawn as the aircraft (flyCourse.ghost): the craft and where, or null */
  guest: null as { craft: string; pose: GhostPose } | null,
  last: null as { craft: string; seconds: number; clean: boolean; best: boolean; mark: number } | null,
  delta: '' as string,
  /** the event card in play, if any */
  event: null as null | { id: string; kind: 'lap' | 'touch' | 'return'; body: string; t: number; number: number | null; done: boolean; touched: boolean; flewOn: boolean; /** she has been in the air since the card began */ flew: boolean },
  /** the card in play was begun by the development flag (?flyEvent): nobody else is running its clock */
  devEvent: false,
  shownFor: '' as string,
};
const plane = (): Plane | null => { const c = H.arcade?.fleet.active as unknown as Plane | null; return c && c.kind === 'fly' ? c : null; };
const _pose: GhostPose = { x: 0, y: 0, z: 0, yaw: 0, bank: 0, pitch: 0, speed: 0 };

// ------------------------------------------------------------------ the cards
//
// Each is the kernel's EventCard, plus the optional extras 02's director reads (better, done, cue,
// format, demo, peak). All three are the rest and the view: easy, no legs.
type Card = EventCard & { better?: 'higher' | 'lower'; done?(): boolean; cue?(): string; format?(n: number): string; demo?: string; peak?: boolean; abandon?(): void; accept?: 'gate' | 'near'; target?(): { x: number; z: number } | null };

// How 02's director takes one of these on (2026-12-25, F005). For an event of another body it lays a gate out along a
// stretch of water, and once the event is running it counts the player as having LEFT it when she is 140 m from that
// stretch's end for eight seconds (director/Outing.ts). Those are a swimmer's rules: an aircraft is two kilometres
// from anywhere in half a minute, so a flying event begun through a gate would be put down, unscored, eight seconds
// after she left the water. The director has one other way to take an event on, made for the humpback: by coming
// near something (`accept: 'near'`, `target()`), and such an event is never "left" by distance. Here the something is
// the aircraft herself, once she is in the air: nothing is threaded, where she flies is her own business, and the
// event's seconds are seconds of flying (her start, her cast-off and her run are the hand-over's way out, which 02's
// plan already allows a minute for). While she is aboard and still on the water the thing is kept sixty metres off her
// bow: further than the 21 m that is a yes, nearer than the 70 m that after a while is a no. Before she is boarded it
// is her berth (the director asks at composing time whether the thing is about at all).
// ONE MORE THING stood in the way, and only a played outing showed it (2026-12-25, 13:47 and 15:14): "never left by
// distance" is true only of an event with no course. A card that asks for ROOM is laid a course, and is left 75 m off
// it whatever it accepts by. So these cards ask for no room (cards.ts, flyNeeds).
const AHEAD_M = 60;
const nearHer = (body: string): { accept: 'near'; target(): { x: number; z: number } | null } => ({
  accept: 'near',
  target() {
    const c = plane();
    if (c && c.id === body) return c.s.mode === 'air' ? { x: c.s.x, z: c.s.z } : { x: c.s.x + Math.sin(c.s.chi) * AHEAD_M, z: c.s.z + Math.cos(c.s.chi) * AHEAD_M };
    const b = (H.arcade?.fleet.crafts as unknown as { id: string; berth?: { x: number; z: number } }[] | undefined)?.find((x) => x.id === body)?.berth;
    return b ? { x: b.x, z: b.z } : null;
  },
});

const begin = (id: string, kind: 'lap' | 'touch' | 'return', body: string): void => { H.event = { id, kind, body, t: 0, number: null, done: false, touched: false, flewOn: false, flew: false }; };
const finish = (id: string, number: number, unit: string, mark: 0 | 1 | 2 | 3): 0 | 1 | 2 | 3 => {
  if (H.event && H.event.id === id) H.event = null;
  H.k?.bus.emit('event:end', { event: id, number, unit, mark });
  H.k?.hud.number.set('fly:event', null);
  H.k?.markers.clear('fly:touch');
  return mark;
};

const lapCard = (body: string): Card => {
  const id = body === 'm33' ? 'pylon-lap' : `pylon-lap:${body}`;
  return {
    id, body, name: 'The pylon lap', effort: 'easy', usesLegs: false, unit: 's',
    // (read when asked, not when the card is made: the card is registered before the world is known)
    get seconds(): [number, number] { return course.cardSeconds; },
    needs: flyNeeds(body === 'm33' ? 4 : 6),
    better: 'lower', demo: 'none', peak: false, ...nearHer(body),
    begin() { begin(id, 'lap', body); },
    update(dt) { if (H.event) H.event.t += dt; },
    number() { return H.event?.number ?? (H.run.state.running ? H.run.state.t : 0); },
    done() { return !!H.event?.done; },
    cue() {
      const s = H.run.state;
      if (!s.running) return course.lineSays;
      return s.next < course.pylons.length ? `Round pylon ${s.next + 1} on the outside, turning left` : 'Back to the line';
    },
    format: lapText,
    end() { const n = H.event?.number ?? null; return finish(id, n ?? 0, 's', n === null ? 0 : lapMark(body, n, true, course)); },
    abandon() { H.event = null; },
  };
};

const touchCard: Card = {
  id: 'touch-and-go', body: 'm33', name: 'Touch and go', effort: 'easy', seconds: [60, 150], usesLegs: false, unit: 'm',
  needs: flyNeeds(4), better: 'lower', demo: 'none', peak: false, ...nearHer('m33'),
  begin() { begin('touch-and-go', 'touch', 'm33'); },
  update(dt) { if (H.event) H.event.t += dt; },
  number() { return H.event?.number ?? 0; },
  done() { return !!H.event?.done; },
  // (the first line told her to close the throttle: until 2026-12-25 that was the only way a body could touch the water.
  // Now a lean forward lets her down onto it at any speed, and either way is a touch)
  cue() { const e = H.event, c = plane(); return !e || !e.touched ? 'Touch the water by the buoy: lean forward to come down, or close the throttle' : e.flewOn ? 'Away again' : c && c.s.mode === 'air' ? 'Fly on' : 'Arms out: full power, and fly on'; },
  format: (n) => `${Math.round(n)} m`,
  // a touch within 60 m of the buoy, and flown on: spring tide; within 150 m: high water; touched and flown on anywhere: low water
  end() { const e = H.event, n = e?.number ?? null; return finish('touch-and-go', n ?? 0, 'm', touchMark(n, !!e?.flewOn)); },
  abandon() { H.event = null; },
};

const returnCard: Card = {
  id: 'scenic-return', body: 'm33', name: 'The scenic return', effort: 'easy', seconds: [70, 200], usesLegs: false, unit: 'm',
  needs: flyNeeds(4), better: 'lower', demo: 'none', peak: false, ...nearHer('m33'),
  begin() { begin('scenic-return', 'return', 'm33'); },
  update(dt) { if (H.event) H.event.t += dt; },
  number() { return H.event?.number ?? 0; },
  done() { return !!H.event?.done; },
  cue() { const c = plane(); return c && c.s.mode === 'air' ? 'Bring her home: alight off the bay and let her run to rest by the mark' : 'Let her run to rest'; },
  format: (n) => `${Math.round(n)} m`,
  // at rest within 120 m of the mark: spring tide; within 300 m: high water; a clean alighting and at rest anywhere: low water
  end() { const n = H.event?.number ?? null; return finish('scenic-return', n ?? 0, 'm', returnMark(n)); },
  abandon() { H.event = null; },
};

// ------------------------------------------------------------------ laps
function onLapEvent(e: LapEvent, c: Plane): void {
  const k = H.k!, fly = H.fly!;
  if (e.type === 'start') {
    H.rec.reset();
    H.delta = '';
    const best = fly.data.laps[key(c.id)];
    const rival = H.rivals.find((r) => r.craft === c.id && (!best || r.run.seconds < best.bestS));
    H.against = best ? { samples: best.ghost, seconds: best.bestS, splits: best.splits ?? [], label: 'your best' } : rival ? { samples: rival.run.samples, seconds: rival.run.seconds, splits: [], label: rival.name } : null;
    k.bus.emit('fly:lap:start', { craft: c.id, course: course.id, lap: e.lap, best: best ? best.bestS : null });
    if (e.lap === 1) k.hud.toast.show({ text: best ? `The clock is running. Your best: ${lapText(best.bestS)}` : 'The clock is running: round the four pylons, turning left', ms: 3200 });
  } else if (e.type === 'pylon') {
    const ref = H.against?.splits[e.pylon];
    const d = ref !== undefined ? e.seconds - ref : null;
    H.delta = d === null ? '' : `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(1)} s`;
    k.bus.emit('fly:pylon', { craft: c.id, course: course.id, pylon: e.pylon + 1, clean: e.clean, seconds: e.seconds });
    k.hud.toast.show({ text: e.clean ? `Pylon ${e.pylon + 1} · ${lapText(e.seconds)}${H.delta ? ' · ' + H.delta : ''}` : `Pylon ${e.pylon + 1} cut inside: this lap is timed but will not count`, ms: 2600 });
    if (H.event?.kind === 'lap') k.bus.emit('event:tick', { event: H.event.id, number: e.seconds, unit: 's' });
  } else if (e.type === 'lap') {
    const prev = fly.data.laps[key(c.id)];
    const best = e.clean && (!prev || e.seconds < prev.bestS);
    if (e.clean) {
      fly.data.cleanLaps[c.id] = (fly.data.cleanLaps[c.id] ?? 0) + 1;
      if (best) fly.data.laps[key(c.id)] = { bestS: Math.round(e.seconds * 100) / 100, ghost: H.rec.samples.slice(), splits: e.splits.map((s) => Math.round(s * 100) / 100), date: k.clock.dayKey() };
      fly.save();
    }
    const mark = lapMark(c.id, e.seconds, e.clean, course);
    H.last = { craft: c.id, seconds: e.seconds, clean: e.clean, best, mark };
    k.bus.emit('fly:lap', { craft: c.id, course: course.id, seconds: e.seconds, clean: e.clean, best, prev: prev ? prev.bestS : null });
    k.hud.toast.show({ text: !e.clean ? `Lap ${lapText(e.seconds)}, but a pylon was cut: it does not count` : best ? `Lap ${lapText(e.seconds)}: your best${prev ? ` (by ${(prev.bestS - e.seconds).toFixed(1)} s)` : ''}` : `Lap ${lapText(e.seconds)} · best ${lapText(prev!.bestS)}`, ms: 4200 });
    if (H.event?.kind === 'lap' && e.clean && (H.event.number === null || e.seconds < H.event.number)) { H.event.number = e.seconds; H.event.done = true; }
  } else {
    H.against = null; H.delta = '';
    k.bus.emit('fly:lap:abandon', { craft: c.id, course: course.id, why: e.why });
  }
}

export default defineModule({
  id: 'events/seaplane',
  order: 45,
  register(k) {
    for (const body of ['m33', 's6b', 'mc72']) k.registry.events.add(lapCard(body));
    k.registry.events.add(touchCard);
    k.registry.events.add(returnCard);
  },
  preload(_k, world) {
    // the ghost aircraft: one translucent copy of each seaplane, hidden (compiled behind the loading screen)
    const w = world as unknown as { scene: unknown; crafts: Plane[] };
    H.ghosts = new GhostPlanes(w.scene, w.crafts.filter((c) => c.kind === 'fly'));
  },
  install(k, a) {
    const arcade = a as Arcade;
    H.k = k; H.arcade = arcade;
    course = courseForWorld(worldOf(arcade.app as unknown as Parameters<typeof worldOf>[0]));
    H.run = new CourseRun(course);
    const fly = H.fly = arcade.progress.section<FlyProgress>('fly', flyProgress());
    const open = (): boolean => k.flags.has('open') || k.flags.has('noSave');
    // rivals (09) and anything else that wants the course: arcade.flyCourse
    (arcade as unknown as { flyCourse: unknown }).flyCourse = {
      course, marks: course.marks, unlocks: FLY_UNLOCKS,
      /** a rival's lap in the shared ghost format: on = 'fly:<course id>:<craft>' (a lap of another world's course is not taken) */
      addRival(name: string, run: GhostRun): void { const [, on, craft = 'm33'] = run.on.split(':'); if (on && on !== course.id) return; H.rivals.push({ craft, name, run }); H.rivals.sort((p, q) => q.run.seconds - p.run.seconds); },
      /** (02's request of 2026-12-25 01:26) Another owner's ghost of a seaplane, drawn as the aircraft itself: the
       *  translucent copy of `craft` put at a pose of the shared ghost format ({ x, y, z, yaw } and, if there are any,
       *  pitch and bank, radians), or hidden with null. Call it every frame the ghost should show: it is drawn from the
       *  next frame and stays until null is given. True if this build has a ghost of that craft to draw; false if it
       *  has none (keep your own mark then). While a pylon lap is showing its own ghost, the lap's is the one drawn. */
      ghost(craft: string, pose: { x: number; y: number; z: number; yaw: number; pitch?: number; bank?: number; speed?: number } | null): boolean {
        if (!pose) { if (!craft || (H.guest && H.guest.craft === craft)) { H.guest = null; if (!H.run.state.running) H.ghosts?.show('', null); } return true; }
        if (!H.ghosts || !(H.ghosts.by as Record<string, unknown>)[craft]) return false;
        H.guest = { craft, pose: { x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch ?? 0, bank: pose.bank ?? 0, speed: pose.speed ?? 0 } };
        if (!H.run.state.running) H.ghosts.show(craft, H.guest.pose);
        return true;
      },
      best: (craft: string) => fly.data.laps[key(craft)] ?? null,
      unlocked: (craft: string, chapter: number) => flyUnlocked(craft, { chapter, open: open() }, fly.data, course),
    };

    // ---- the touch-and-go and the scenic return listen to the craft's own events
    k.bus.on('craft:alight', (d) => {
      const e = H.event, c = plane();
      if (!e || !c || d.craft !== c.id) return;
      if (e.kind === 'touch' && !e.touched) {
        e.touched = true;
        e.number = Math.hypot(c.s.x - TOUCH_AT.x, c.s.z - TOUCH_AT.z);
        fly.data.touches++; fly.save();
        k.bus.emit('event:tick', { event: e.id, number: e.number, unit: 'm' });
        k.hud.toast.show({ text: `Touched ${Math.round(e.number)} m from the buoy${d.hard ? ', hard' : ''}. Arms out, and fly on`, ms: 3200 });
      }
    });
    k.bus.on('craft:takeoff', (d) => {
      const e = H.event, c = plane();
      if (!e || !c || d.craft !== c.id || e.kind !== 'touch' || !e.touched) return;
      e.flewOn = true; e.done = true;
      k.bus.emit('fly:touch', { craft: c.id, kmh: Math.round(c.s.airspeed * 3.6), clean: true, count: fly.data.touches });
    });
    // (2026-12-25) A touch at speed is a touch. Since a body and the old keys can be let down onto open water without
    // closing the throttle (the flight layer's skim), her hull on the sea by the buoy while she is still flying counts as
    // the alighting did, and flying on dry of it for a third of a second as the take-off did. Until then the only touch
    // the card knew was 04's alighting, so a player who did what the card's name says (touched, and went) scored nothing
    k.bus.on('flight:skim', (d) => {
      const e = H.event, c = plane();
      if (!e || !c || d.craft !== c.id || e.kind !== 'touch') return;
      if (d.on && !e.touched) {
        e.touched = true;
        e.number = Math.hypot(c.s.x - TOUCH_AT.x, c.s.z - TOUCH_AT.z);
        fly.data.touches++; fly.save();
        k.bus.emit('event:tick', { event: e.id, number: e.number, unit: 'm' });
        k.hud.toast.show({ text: `Touched ${Math.round(e.number)} m from the buoy at ${d.kmh} km/h. Fly on`, ms: 3200 });
      } else if (!d.on && e.touched && !e.flewOn && c.s.mode === 'air' && c.wreck <= 0) {
        e.flewOn = true; e.done = true;
        k.bus.emit('fly:touch', { craft: c.id, kmh: d.kmh, clean: true, count: fly.data.touches });
      }
    });
    k.bus.on('craft:mishap', () => { if (H.event && H.event.kind !== 'lap') H.event.done = true; });
    k.bus.on('craft:leave', () => { H.run.reset(); H.against = null; H.last = null; H.ghostNow = null; });

    k.registry.systems.add({
      id: 'events/seaplane', order: 36,
      update(f) {
        const c = plane();
        if (!c) {
          if (H.shownFor) { H.shownFor = ''; k.markers.clearAll('fly:'); k.hud.number.set('fly:lap', null); H.ghosts?.show(H.guest ? H.guest.craft : '', H.guest ? H.guest.pose : null); H.run.reset(); }
          return;
        }
        // ---- the course is laid whenever a seaplane is in hand
        if (H.shownFor !== c.id) {
          H.shownFor = c.id;
          // The kit's pylon is four metres tall: from an aircraft it cannot be seen at all (looked at
          // 2026-12-08). The course's pylons are the same piece eight times the size (32 m, about what the
          // contests' pylons stood), and the line's marks five times.
          course.pylons.forEach((p, i) => k.markers.set({ id: `fly:pylon:${i}`, kind: 'pylon', x: p.x, y: 0, z: p.z, scale: PYLON_SCALE }));
          // the line: a mark at its island end and one every 400 m out along it
          // (a mark every 400 m along the line, both ends included)
          for (let i = 0, n = Math.round((course.line.b.z - course.line.a.z) / 400); i <= n; i++) k.markers.set({ id: `fly:line:${i}`, kind: 'pylon', x: course.line.a.x, y: 0, z: course.line.a.z + i * 400, scale: LINE_SCALE });
        }
        const s = c.s, st = H.run.state;
        let lineOverMark = false;
        // (18-flight: a skim wets her floats without bringing her out of the air, and the course's rule is about the floats)
        if (!f.paused) for (const e of H.run.update(f.dt, s, s.mode === 'air' && !c.core.touching, c.wreck <= 0)) onLapEvent(e, c);
        c.core.racing = st.running;
        // ---- on a lap: the clock, the next mark to steer by, the ghost
        if (st.running) {
          H.rec.add(st.t, s.x, s.y, s.z, s.chi);
          const best = fly.data.laps[key(c.id)];
          const inEvent = H.event?.kind === 'lap';
          k.hud.number.set('fly:lap', {
            style: inEvent ? 'big' : 'timer', label: `${course.name}${st.cuts ? ' · a pylon was cut' : ''}`, value: lapText(st.t), unit: inEvent ? '' : undefined,
            cue: inEvent ? (st.next < course.pylons.length ? `pylon ${st.next + 1} of ${course.pylons.length}, on the outside` : 'back to the line') : undefined,
            foot: best ? `best ${lapText(best.bestS)}` : 'no clean lap yet', footStrong: H.delta || undefined, tone: H.delta.startsWith('−') ? 'ahead' : H.delta ? 'behind' : '',
            marks: course.marks[c.id], phase: 'lap',
          });
          const next = st.next < course.pylons.length ? course.pylons[st.next] : { x: course.line.a.x, z: Math.min(Math.max(s.z, course.line.a.z + 100), course.line.b.z - 100) };
          const d = Math.hypot(next.x - s.x, next.z - s.z);
          k.markers.set({ id: 'fly:next', kind: 'label', x: next.x, y: 6, z: next.z, label: `${st.next < course.pylons.length ? 'pylon ' + (st.next + 1) : 'the line'} · ${km(d)}`, clamp: true });
          const g = H.against ? sampleGhost(H.against.samples, st.t, _pose) : null;
          H.ghosts?.show(c.id, g);
          H.ghostNow = g ? { label: H.against!.label, x: Math.round(g.x * 10) / 10, y: Math.round(g.y * 10) / 10, z: Math.round(g.z * 10) / 10, kmh: Math.round(g.speed * 3.6), yaw: Math.round(g.yaw * 100) / 100 } : null;
          if (g) k.markers.set({ id: 'fly:ghost', kind: 'ghost', x: g.x, y: g.y, z: g.z, label: H.against!.label });
          else k.markers.clear('fly:ghost');
        } else {
          // (no lap's ghost: another owner's, if one has been given, or none)
          H.ghosts?.show(H.guest ? H.guest.craft : c.id, H.guest ? H.guest.pose : null);
          H.ghostNow = null;
          k.markers.clear('fly:ghost');
          // not on a lap: the last result stays up for a moment; in the air, the line is pointed out
          if (H.last && H.last.craft === c.id && s.mode === 'air') k.hud.number.set('fly:lap', { style: 'timer', label: course.name, value: lapText(H.last.seconds), foot: H.last.clean ? (H.last.best ? 'your best' : 'clean') : 'a pylon was cut', phase: 'result' });
          else k.hud.number.set('fly:lap', null);
          const zl = Math.min(Math.max(s.z, course.line.a.z + 150), course.line.b.z - 150);
          const dl = Math.hypot(course.line.a.x - s.x, zl - s.z);
          // pointed out only when it is ahead of her (within 70° of her heading): the alighting mark is the one a
          // player turning for home needs, and the default interface draws every mark behind the player in one place
          const ahead = dl > 1 && (Math.sin(s.chi) * (course.line.a.x - s.x) + Math.cos(s.chi) * (zl - s.z)) / dl > 0.34;   // her heading is (sin chi, cos chi)
          const lineUp = s.mode === 'air' && (H.event?.kind === 'lap' || (dl < 3000 && ahead));
          if (lineUp) k.markers.set({ id: 'fly:next', kind: 'label', x: course.line.a.x, y: 6, z: zl, label: `the line: cross it flying east · ${km(dl)}`, clamp: true });
          else k.markers.clear('fly:next');
          // (the two labels are drawn where their marks are: when the line and the alighting mark lie within twenty degrees
          // of each other from where she is, one was drawn on top of the other (a still of 2026-12-25, coming at the bay
          // from the east). The alighting mark stands aside then: it is the line she is flying at)
          const bl = Math.atan2(course.line.a.x - s.x, zl - s.z), bm = Math.atan2(ALIGHT_AT.x - s.x, ALIGHT_AT.z - s.z);
          lineOverMark = lineUp && Math.abs(Math.atan2(Math.sin(bl - bm), Math.cos(bl - bm))) < 0.35;
        }
        // ---- the two gentler events
        const e = H.event;
        if (e && s.mode === 'air') e.flew = true;
        // (02's director runs a card's clock through update(); a card begun by the development flag has only this)
        if (e && H.devEvent) e.t += f.dt;
        c.core.yieldMark = lineOverMark || (!!e && ((e.kind === 'touch' && !e.touched) || (e.kind === 'lap' && s.mode === 'air')));
        if (e && e.kind === 'touch') {
          k.markers.set({ id: 'fly:touch', kind: 'buoy', x: TOUCH_AT.x, y: 0, z: TOUCH_AT.z });
          if (!e.touched) k.markers.set({ id: 'fly:next', kind: 'label', x: TOUCH_AT.x, y: 3, z: TOUCH_AT.z, label: `touch here · ${km(Math.hypot(TOUCH_AT.x - s.x, TOUCH_AT.z - s.z))}`, clamp: true });
          k.hud.number.set('fly:event', { style: 'big', label: 'Touch and go', value: e.number === null ? '—' : String(Math.round(e.number)), unit: 'm', cue: touchCard.cue!(), marks: TOUCH_MARKS, phase: e.touched ? 'result' : 'air' });
        } else if (e && e.kind === 'return') {
          // at rest on the water AFTER having flown: a card begun at the berth (the development flag, or a director
          // that offers it before take-off) is not finished by sitting at the float for three seconds
          if (!e.done && e.flew && s.mode === 'water' && s.v < 2.5 && c.wreck <= 0 && e.t > 3) {
            e.number = Math.hypot(s.x - ALIGHT_AT.x, s.z - ALIGHT_AT.z); e.done = true;
            k.bus.emit('event:tick', { event: e.id, number: e.number, unit: 'm' });
          }
          k.hud.number.set('fly:event', { style: 'big', label: 'The scenic return', value: e.number === null ? '—' : String(Math.round(e.number)), unit: 'm', cue: returnCard.cue!(), marks: RETURN_MARKS, phase: e.done ? 'result' : 'air' });
        }
      },
    });

    k.registry.state.add('flyCourse', () => {
      const st = H.run.state, c = plane();
      return {
        course: course.id, name: course.name, world: course.world, lengthM: course.lengthM,
        // where the course is (what a player reads off the pylons and the line's marks)
        pylons: course.pylons.map((p) => [p.x, p.z]), centre: [course.centre.x, course.centre.z], line: [course.line.a.x, course.line.a.z, course.line.b.x, course.line.b.z],
        running: st.running, t: Math.round(st.t * 100) / 100, next: st.next, cuts: st.cuts, laps: st.laps, splits: st.splits.map((x) => Math.round(x * 10) / 10),
        best: c ? fly.data.laps[key(c.id)]?.bestS ?? null : null, last: H.last, ghost: !!H.against && st.running, against: H.against ? H.against.label : null,
        // every ghost aircraft in the air now: where it is, how fast over the sea (km/h) and its heading (for the sound: a ghost that passes can be heard to pass)
        ghosts: H.ghostNow && st.running ? [H.ghostNow] : [],
        cleanLaps: fly.data.cleanLaps, touches: fly.data.touches, event: H.event ? { id: H.event.id, number: H.event.number, done: H.event.done, touched: H.event.touched, flewOn: H.event.flewOn } : null,
        unlocked: Object.fromEntries(FLY_UNLOCKS.map((u) => [u.craft, flyUnlocked(u.craft, { chapter: Number(arcade.app.qs.get('chapter') ?? 1), open: open() }, fly.data, course).open])),
      };
    });
    // development: ?flyEvent=<card id> begins one of the cards as soon as a seaplane is boarded (the director is 02's)
    const dev = k.flags.get('flyEvent');
    if (dev) k.bus.on('craft:board', (d) => { const card = k.registry.events.get(dev); if (card && d.kind === 'fly' && (card.body === d.craft || dev === 'touch-and-go' || dev === 'scenic-return')) { H.devEvent = true; card.begin({ random: () => 0.5, player: () => ({ x: 0, y: 0, z: 0, kind: 'fly', speed: 0 }), calibration: null }); } });
  },
});
