#!/usr/bin/env python3
"""06 Sound: the pitch shift the player's own aircraft was under in a flight played in the game, frame by frame,
from the sound's own tape (the craft's place and velocity, and the listener's place and the velocity the sound's
module gave it, twenty times a second). The same arithmetic as acoustics.ts dopplerRate. Reads only.

  view-doppler.py <tape.json> [more tapes]
"""
import json, math, sys
C = 343.0
def clamp(v, a, b): return max(a, min(b, v))
def dop(src, sv, lis, lv):
    dx, dy, dz = lis['x'] - src['x'], lis['y'] - src['y'], lis['z'] - src['z']
    d = math.sqrt(dx * dx + dy * dy + dz * dz)
    if d < 1e-3: return 1.0, d
    nx, ny, nz = dx / d, dy / d, dz / d
    vs = clamp(sv['x'] * nx + sv['y'] * ny + sv['z'] * nz, -0.9 * C, 0.9 * C)
    vl = clamp(lv['x'] * nx + lv['y'] * ny + lv['z'] * nz, -0.9 * C, 0.9 * C)
    return clamp((C - vl) / (C - vs), 0.5, 2), d
cents = lambda r: 1200 * math.log2(r)
for path in sys.argv[1:]:
    j = json.load(open(path))
    frames = j.get('frames') or []
    events = j.get('events') or []
    rows = []
    for i, f in enumerate(frames):
        c = f.get('craft'); l = f.get('listener')
        if not c or not l: continue
        sp = math.sqrt(sum(c['vel'][k] ** 2 for k in 'xyz'))
        r, d = dop(c['pos'], c['vel'], l, {'x': l['vx'], 'y': l['vy'], 'z': l['vz']})
        lsp = math.sqrt(l['vx'] ** 2 + l['vy'] ** 2 + l['vz'] ** 2)
        step = 0.0
        if rows:
            p = rows[-1]
            dt = f['t'] - p['t']
            if dt > 0: step = math.sqrt(sum((l[k] - p['l'][k]) ** 2 for k in 'xyz')) / dt
        rows.append({'t': f['t'], 'view': c['t'].get('view'), 'speed': sp, 'lspeed': lsp, 'd': d, 'raw': r, 'l': l, 'lstep': step, 'kind': c['kind'], 'id': c['id']})
    print(f'== {path}: {len(frames)} frames, {len(rows)} with a craft, {rows[0]["t"] if rows else None} to {rows[-1]["t"] if rows else None} s')
    views = [(e[0], e[2]) for e in events if e[1] == 'fly:view']
    print('  fly:view events:', [(round(t, 2), d) for t, d in views][:12])
    # the view key as the tape has it, and every change of it
    changes = [(rows[i]['t'], rows[i - 1]['view'], rows[i]['view']) for i in range(1, len(rows)) if rows[i]['view'] != rows[i - 1]['view']]
    print('  changes of view in the telemetry:', changes[:12])
    fast = [r for r in rows if r['speed'] > 20]
    if fast:
        worst = sorted(fast, key=lambda r: -abs(cents(r['raw'])))[:6]
        print(f'  frames faster than 20 m/s: {len(fast)}; listener distance {min(r["d"] for r in fast):.1f} to {max(r["d"] for r in fast):.1f} m')
        print('  the raw shift between craft and listener (before the cockpit mix takes it off), the six largest:')
        for r in sorted(worst, key=lambda r: r['t']):
            print(f'    t {r["t"]:7.2f} s  view {r["view"]}  craft {r["speed"]:6.1f} m/s  listener {r["lspeed"]:6.1f} m/s (moved {r["lstep"]:7.1f} m/s since the frame before)  distance {r["d"]:5.1f} m  shift {r["raw"]:.4f} ({cents(r["raw"]):+.0f} cents)')
        import statistics
        cs = [abs(cents(r['raw'])) for r in fast]
        print(f'  over those frames: median {statistics.median(cs):.1f} cents, 95th {sorted(cs)[int(0.95 * len(cs))]:.1f}, largest {max(cs):.1f}')
    # around each change of view and each jump of the listener: two seconds of frames
    jumps = [r['t'] for r in rows if r['lstep'] > 400]
    print(f'  frames where the listener moved faster than 400 m/s since the frame before (a cut, by the module\'s rule, as far as 20 frames a second can show it): {[round(t, 2) for t in jumps][:20]}')
    marks = sorted(set([round(t, 2) for t, _, _ in changes] + [round(t, 2) for t in jumps]))
    for m in marks[:8]:
        print(f'  -- around t {m} s')
        for r in rows:
            if m - 0.3 <= r['t'] <= m + 1.0:
                print(f'    t {r["t"]:7.2f}  view {r["view"]}  craft {r["speed"]:6.1f} m/s  listener {r["lspeed"]:6.1f} m/s  moved {r["lstep"]:7.1f} m/s  distance {r["d"]:5.1f} m  raw shift {cents(r["raw"]):+7.1f} cents')
