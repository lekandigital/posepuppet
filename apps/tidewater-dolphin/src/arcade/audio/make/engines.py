#!/usr/bin/env python3
"""The three aircraft engines, synthesised from their mechanics.

    python3 engines.py --out=<folder> --figures=<path to craft/seaplane/figures.ts> [--from=<commit>] [--only=m33,s6b,mc72]

KIND: every file this script makes is an APPROXIMATION. No recording of a running Curtiss D-12 or
Rolls-Royce R was found, and the recordings of the Fiat AS.6 run in 2023 belong to the people who
made them (docs/arcade/06-sound-research.md). What is made here is what the mechanics predict:

  pull, coast   a 60-degree V-12's exhaust, cylinder by cylinder: each exhaust valve opening lets a
                pulse of gas down a short open stub (a sharp front, a slower tail, the stub's own
                ring, a burst of jet noise). Twelve cylinders fire evenly, a bank on each side, so
                the note sits at the firing rate (rpm / 60 x 6) with a line at every half engine
                order from the cylinders' inequality. "pull" is an open throttle; "coast" a closed
                one: weak, uneven, popping in the stubs, the valve gear heard over it.
  motor         the same engine turned without firing: compression puffs and valve gear.
  prop          the propeller alone: harmonics of the blade rate (prop rpm / 60 x blades) with the
                strengths Gutin's formula gives for the tip speed, the blades slightly unequal,
                over the broadband wash.
  cross         (M.C.72) the two propellers' blades crossing: a sharp pulse train at twice one
                propeller's blade rate.
  charge        (S.6B, M.C.72) the supercharger: the impeller's own rate and its vane-passing tone.

The figures (cylinders, engine and propeller speed, blades, propeller radius) are READ from prompt
04's figures.ts and recorded in the manifest; this script keeps no second set. What is not in that
file (stub length, how unequal the cylinders are, the supercharger's gearing) is in ACOUSTIC below,
each an assumption named as one in the research record.

Every loop holds a whole number of engine cycles (or propeller turns), begins at crank angle zero,
and repeats exactly.
"""
import argparse
import os
import re
import sys

import numpy as np
from scipy import special

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import SR, add_wrapped, loop_filter, normalise, out_dirs, periodic_noise, rng, save, say  # noqa: E402
from scipy import signal  # noqa: E402

# the fraction of full speed each loop is made at: a third apart, so no loop is ever moved further than that
REVS = [0.11, 0.15, 0.20, 0.27, 0.36, 0.48, 0.64, 0.85, 1.13]
COAST_REVS = REVS[1:]
MOTOR_REVS = [0.05, 0.11, 0.22, 0.44]
CHARGE_REVS = [0.27, 0.36, 0.48, 0.64, 0.85, 1.13]

# What 04's figures do not hold. Each is an assumption of the sound model (see the research record).
ACOUSTIC = {
    # Curtiss D-12A: individual short stacks, a used and tired engine ("misfired and needed careful handling")
    'm33': dict(stub_m=0.30, gas_c=520.0, uneven=0.15, miss_idle=0.07, miss_pull=0.012, pops=0.03, sharp=1.0, intake=0.5, charger=None,
                name='Curtiss D-12A', what='Macchi M.33'),
    # Rolls-Royce R: very short stub exhausts, a racing engine on special fuel, supercharged
    's6b': dict(stub_m=0.14, gas_c=570.0, uneven=0.07, miss_idle=0.03, miss_pull=0.0, pops=0.07, sharp=1.6, intake=0.0,
                charger=dict(ratio=7.9, vanes=16), name='Rolls-Royce R', what='Supermarine S.6B'),
    # Fiat AS.6: each loop is ONE of its two V-12 halves (the engine plays two of them, a shade apart)
    'mc72': dict(stub_m=0.16, gas_c=560.0, uneven=0.08, miss_idle=0.03, miss_pull=0.0, pops=0.06, sharp=1.4, intake=0.0,
                 charger=dict(rpm_full=17000.0, vanes=16), name='Fiat AS.6', what='Macchi-Castoldi M.C.72'),
}

# a 60-degree V-12's firing order: the banks alternate every 60 degrees of crank; (bank, cylinder 1..6 from the front)
ORDER = [(0, 1), (1, 6), (0, 5), (1, 2), (0, 3), (1, 4), (0, 6), (1, 1), (0, 2), (1, 5), (0, 4), (1, 3)]


def read_figures(path):
    src = open(path, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r"^\s*(\w+): \{ engine: '([^']*)', cylinders: (\d+), engineRpm: (\d+), propRpm: (\d+), blades: (\d+)", src, re.M):
        out[m.group(1)] = dict(engine=m.group(2), cylinders=int(m.group(3)), engineRpm=int(m.group(4)), propRpm=int(m.group(5)), blades=int(m.group(6)))
    # the propeller's radius is in FIGURES, per aircraft, in file order (m33, s6b, mc72)
    radii = [float(x) for x in re.findall(r"key: 'propRadius'[^}]*?value: ([0-9.]+)", src)]
    for k, r in zip(['m33', 's6b', 'mc72'], radii):
        if k in out:
            out[k]['propRadius'] = r
    if set(out) != {'m33', 's6b', 'mc72'} or any('propRadius' not in v for v in out.values()):
        raise SystemExit(f'could not read ENGINES and propRadius for the three aircraft from {path}: got {out}')
    return out


def pulse(tau_r, tau_d, ring_hz, ring_tau, ring_amp, n):
    """What one exhaust valve opening sends out of a short open pipe. The flow rises fast and decays;
    an open end radiates the flow's rate of change, so the pressure is a sharp front and a slow
    return; the pipe rings at its quarter-wave resonance behind it."""
    t = np.arange(n) / SR
    q = (1 - np.exp(-t / tau_r)) * np.exp(-t / tau_d)
    p = np.diff(q, prepend=0.0)
    p /= max(np.max(np.abs(p)), 1e-12)
    p += ring_amp * np.exp(-t / ring_tau) * np.sin(2 * np.pi * ring_hz * t)
    return p


def v12(rpm, a, load, r, seconds, firing=True):
    """One V-12 at `rpm` crankshaft speed. load: 1 = open throttle, 0 = closed. Stereo, exactly periodic.
    firing=False: turned without ignition (compression puffs and valve gear only)."""
    cyc = 120.0 / rpm
    ncyc = max(4, int(round(seconds / cyc)))
    n = int(round(ncyc * cyc * SR))
    per = n / ncyc  # samples per cycle, exact
    bank = [np.zeros(n), np.zeros(n)]
    env = [np.zeros(n), np.zeros(n)]
    mech = np.zeros(n)

    fire_gap = cyc / 12.0
    # the front sharpens with load; a closed throttle is a soft puff
    tau_r = (0.00013 / a['sharp']) * (1 + 2.6 * (1 - load))
    tau_d = min(0.0011 + 0.0030 * (1 - load), 0.45 * fire_gap) + 0.0004
    ring_hz = a['gas_c'] / (4 * a['stub_m']) * (0.82 + 0.18 * load)  # hotter gas under load: the stub rings higher
    m = int(SR * 0.045)
    p_main = pulse(tau_r, tau_d, ring_hz, 0.0045, 0.30 + 0.25 * (1 - load), m)
    p_pop = pulse(tau_r * 0.8, tau_d * 2.2, ring_hz * 0.9, 0.009, 0.7, m)
    t_e = np.arange(int(SR * 0.03)) / SR
    e_shape = np.exp(-t_e / (0.0022 + 0.0030 * (1 - load)))
    puff = np.exp(-t_e / 0.007) * (1 - np.exp(-t_e / 0.0015))

    gr = rng('cyl', a['name'])
    gain = 1 + a['uneven'] * gr.standard_normal(12)           # the cylinders are never equal: fixed for the engine
    late = 0.15 * gr.standard_normal(12)                       # nor quite on time, degrees of crank
    click = [gr.standard_normal(int(SR * 0.0018)) * np.hanning(int(SR * 0.0018)) for _ in range(24)]
    miss = a['miss_pull'] if load > 0.5 else a['miss_idle'] * (1.0 if rpm < 900 else 0.45)
    sigma = 0.045 if load > 0.5 else 0.20

    for c in range(ncyc):
        for k, (b, cyl) in enumerate(ORDER):
            deg = 60.0 * k + late[k] + 0.25 * r.standard_normal()
            at = (c + deg / 720.0) * per
            # the stubs are spaced along the engine: the far ones arrive later and a little weaker
            at += (cyl - 1) * 0.15 / 343.0 * SR * 0.5
            amp = gain[k] * (1 + sigma * r.standard_normal()) * (1 - 0.035 * (cyl - 1))
            if firing:
                if r.random() < miss:
                    amp *= 0.12
                add_wrapped(bank[b], at, p_main, amp)
                add_wrapped(env[b], at, e_shape, abs(amp))
                # a closed throttle at speed: unburnt mixture lights in the stub, late and loud
                if load < 0.5 and r.random() < a['pops'] * min(1.0, rpm / 1200.0):
                    d = r.uniform(0.004, 0.010) * SR
                    add_wrapped(bank[b], at + d, p_pop, 1.3 + 0.5 * r.random())
                    add_wrapped(env[b], at + d, e_shape, 1.6)
            else:
                add_wrapped(env[b], at, puff, 0.5 * abs(amp))
            # valve gear: an exhaust valve and an inlet valve seat once a cycle for each cylinder
            add_wrapped(mech, at - 0.31 * per, click[2 * k], 1.0)
            add_wrapped(mech, at + 0.42 * per, click[2 * k + 1], 0.8)

    out = np.zeros((n, 2))
    jet_lo, jet_hi = (500.0, 7500.0) if firing else (150.0, 1600.0)
    for b in (0, 1):
        jet = periodic_noise(n, r, lo=jet_lo, hi=jet_hi, slope=-3.0) * env[b]
        sig = bank[b] + jet * ((0.42 + 0.50 * load) if firing else 1.0)
        near, far = (0, 1) if b == 0 else (1, 0)
        out[:, near] += sig
        out[:, far] += 0.5 * np.roll(sig, int(0.0006 * SR))
    # valve gear and timing gears, between the banks
    mech = loop_filter(mech, signal.butter(2, [2200, 7000], 'band', fs=SR, output='sos'))
    mech_level = (0.05 + 0.10 * (1 - load)) if firing else 0.30
    out += (mech * mech_level * np.sqrt(np.mean(out ** 2)) / max(np.sqrt(np.mean(mech ** 2)), 1e-12))[:, None]
    # the breath of twelve open intakes on an unsupercharged engine, beating at the firing rate
    if firing and a['intake'] > 0 and load > 0.5:
        t = np.arange(n) / SR
        fr = 12.0 / cyc
        fr_q = round(fr * n / SR) * SR / n
        breath = periodic_noise(n, r, lo=70, hi=650, slope=-3.0) * (1 + 0.7 * np.cos(2 * np.pi * fr_q * t))
        out += (a['intake'] * 0.35 * breath * np.sqrt(np.mean(out ** 2)))[:, None]
    out = loop_filter(out, signal.butter(2, 28, 'high', fs=SR, output='sos'))
    return out, ncyc


def propeller(rpm, blades, radius, r, seconds):
    """One propeller at `rpm`. Mono, exactly periodic over a whole number of turns."""
    shaft = rpm / 60.0
    nrev = max(3, int(round(seconds * shaft)))
    n = int(round(nrev / shaft * SR))
    t = np.arange(n) / SR
    shaft_q = nrev * SR / n
    bpf = shaft_q * blades
    mt = 2 * np.pi * radius * shaft / 343.0   # tip speed over the speed of sound, at rest
    x = np.zeros(n)
    power = 0.0
    for m in range(1, 80):
        f = m * bpf
        if f > 9000:
            break
        # Gutin: harmonic m of a B-bladed propeller, heard in the plane of the disc, goes as mB * J_mB(mB * Mt * 0.8)
        amp = abs(m * blades * special.jv(m * blades, m * blades * mt * 0.8))
        x += amp * np.cos(2 * np.pi * f * t + 0.9 * m)
        power += amp * amp / 2
    # two blades are never the same: one is a few percent stronger, which puts lines at the shaft's own rate
    x *= 1 + 0.05 * np.cos(2 * np.pi * shaft_q * t + 0.3)
    wash = periodic_noise(n, r, lo=160, hi=3600, slope=-3.0) * (1 + 0.55 * np.cos(2 * np.pi * bpf * t + 0.4))
    # the tones are set against the wash by their own strength: at full speed they stand about 9 dB over it,
    # and as the tips slow they fall away far faster than the wash does, as a real propeller's do
    ref = 0.33  # sqrt of the summed harmonic power at a tip Mach of about 0.77 for two blades
    y = wash + 2.8 * (x / ref)
    return y, nrev, mt


def crossing(rpm, radius, r, seconds):
    """Two two-bladed propellers turning opposite ways on one axis: a blade of one passes a blade of
    the other four times a turn (twice one propeller's blade rate), each time a sharp pulse. Mono."""
    shaft = rpm / 60.0
    nrev = max(3, int(round(seconds * shaft)))
    n = int(round(nrev / shaft * SR))
    t = np.arange(n) / SR
    f0 = 4 * nrev * SR / n
    x = np.zeros(n)
    mt = 2 * np.pi * radius * shaft / 343.0
    top = 2500 + 6000 * min(mt / 0.8, 1.2)
    for m in range(1, 60):
        f = m * f0
        if f > top:
            break
        x += m ** -0.55 * np.cos(2 * np.pi * f * t + 0.2 * m)
    x *= 1 + 0.08 * np.cos(2 * np.pi * (f0 / 4) * t)
    buzz = periodic_noise(n, r, lo=600, hi=5000, slope=-2.0) * np.maximum(0, np.cos(2 * np.pi * f0 * t)) ** 6
    return x / np.sqrt(np.mean(x * x)) + 0.5 * buzz / max(np.sqrt(np.mean(buzz * buzz)), 1e-12), nrev


def charger(engine_rpm, ch, engine_full, r, seconds):
    """A centrifugal supercharger geared to the crankshaft: its shaft's own whine and the tone of its
    vanes passing the diffuser, both rising with the engine, over the rush of air. Mono."""
    crank = engine_rpm / 60.0
    ratio = ch['ratio'] if 'ratio' in ch else ch['rpm_full'] / engine_full
    nrev = max(8, int(round(seconds * crank)))
    n = int(round(nrev / crank * SR))
    t = np.arange(n) / SR
    q = lambda f: round(f * n / SR) * SR / n   # a frequency that fits the loop a whole number of times
    imp = crank * ratio
    wob = 0.004 * np.sin(2 * np.pi * q(0.7) * t) + 0.002 * np.sin(2 * np.pi * q(crank / 2) * t)
    x = np.zeros(n)
    for mult, amp in ((1, 0.55), (2, 0.25), (3, 0.10)):
        f = q(imp * mult)
        if f < 15000:
            x += amp * np.sin(2 * np.pi * f * t + mult * f / max(imp, 1) * wob * 40)
    vp = q(imp * ch['vanes'])
    if vp < 16000:
        x += 0.5 * np.sin(2 * np.pi * vp * t + 60 * wob)
    rush = periodic_noise(n, r, lo=1800, hi=9000, slope=-1.0)
    x = x / max(np.sqrt(np.mean(x * x)), 1e-12) + 0.45 * rush
    return x, nrev, imp, vp


def catch_shot(rpm_idle, a, r, seconds=1.1):
    """She catches: the first cylinders fire late and unevenly, more of them take, and the note gathers
    toward tick-over. Stereo, not a loop (the coast loops take over as it ends)."""
    n = int(seconds * SR)
    out = np.zeros((n + int(SR * 0.06), 2))
    env = np.zeros((n + int(SR * 0.06), 2))
    m = int(SR * 0.045)
    ring_hz = a['gas_c'] / (4 * a['stub_m']) * 0.82
    p_main = pulse(0.00045 / a['sharp'], 0.0042, ring_hz, 0.006, 0.55, m)
    t_e = np.arange(int(SR * 0.03)) / SR
    e_shape = np.exp(-t_e / 0.005)
    t, k = 0.03, 0
    while t < seconds - 0.05:
        x = t / seconds
        # the crank gathers speed as more cylinders take: from a turn of the starter to tick-over
        rpm = rpm_idle * (0.45 + 0.55 * x)
        gap = 120.0 / rpm / 12.0
        take = 0.25 + 0.7 * x                      # how many of them fire
        b = ORDER[k % 12][0]
        if r.random() < take:
            amp = (0.55 + 0.6 * r.random()) * (0.6 + 0.4 * x)
            i = int(t * SR)
            out[i:i + m, b] += p_main * amp
            out[i:i + m, 1 - b] += 0.5 * p_main * amp
            env[i:i + len(e_shape), b] += e_shape * amp
        t += gap * (1 + 0.18 * r.standard_normal() * (1 - x))
        k += 1
    for b in (0, 1):
        nz = r.standard_normal(len(out))
        nz = signal.sosfilt(signal.butter(2, [500, 7000], 'band', fs=SR, output='sos'), nz)
        out[:, b] += 0.45 * nz * env[:, b] / max(np.sqrt(np.mean(nz * nz)), 1e-12) * 0.3
    out = out[:n]
    fade = int(SR * 0.12)
    out[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return signal.sosfilt(signal.butter(2, 28, 'high', fs=SR, output='sos'), out, axis=0)


def starter_shot(air, r, seconds=2.2):
    """The start, for as long as prompt 04's starter runs (2.2 s; its own note calls that a
    convenience: these engines took minutes by hand crank or compressed air). What is made: the
    clunk of engagement and, for the two racers started from an air bottle, the rush of the air.
    The engine's own turning is the motor loops, which follow the telemetry underneath this."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    # engagement: a short dull knock of metal
    k = int(SR * 0.05)
    knock = r.standard_normal(k) * np.exp(-np.arange(k) / (SR * 0.006))
    knock = signal.sosfilt(signal.butter(2, [180, 1400], 'band', fs=SR, output='sos'), knock)
    x[int(0.02 * SR):int(0.02 * SR) + k] += 1.6 * knock / np.max(np.abs(knock))
    if air:
        hiss = r.standard_normal(n)
        hiss = signal.sosfilt(signal.butter(2, [1400, 9000], 'band', fs=SR, output='sos'), hiss)
        envl = np.minimum(1, t / 0.08) * np.exp(-np.maximum(0, t - 1.5) / 0.35) * (0.8 + 0.2 * np.sin(2 * np.pi * 3.1 * t))
        x += 0.35 * hiss / np.sqrt(np.mean(hiss * hiss)) * envl
    else:
        # swung by hand: nothing but the knock and a second, smaller one as the crank is thrown out
        x[int(1.6 * SR):int(1.6 * SR) + k] += 0.8 * knock / np.max(np.abs(knock))
    fade = int(SR * 0.1)
    x[-fade:] *= np.linspace(1, 0, fade)
    return x


def entry(craft, fam, rev, cls, when, says, made, meta):
    a = ACOUSTIC[craft]
    return {
        'file': f'engines/{craft}/{fam}_{int(round(rev * 100)):03d}.ogg', 'group': f'engine:{craft}', 'class': cls,
        'kind': 'approximation', 'bus': 'world', 'origin': 'synthesised', 'when': when, 'says': says, 'made': made,
        'source': f'synthesised from the mechanics of the {a["name"]} ({a["what"]}); not a recording',
        'meta': dict(meta, family=fam, rev=rev),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--figures', required=True)
    ap.add_argument('--from', dest='src', default='')
    ap.add_argument('--only', default='m33,s6b,mc72')
    o = ap.parse_args()
    root = out_dirs(o.out)
    figs = read_figures(o.figures)
    made = f'make/engines.py (figures: craft/seaplane/figures.ts{" at " + o.src if o.src else ""})'
    import json
    with open(os.path.join(root, 'manifest.d', '_figures.json'), 'w') as f:
        json.dump({'figures': {k: {x: v[x] for x in ('cylinders', 'engineRpm', 'propRpm', 'blades', 'propRadius')} for k, v in figs.items()}, 'figuresFrom': o.src}, f, indent=1)

    for craft in o.only.split(','):
        fg, a = figs[craft], ACOUSTIC[craft]
        halves = 2 if fg['cylinders'] >= 24 else 1
        blades_each = fg['blades'] // halves
        say(f'== {craft}: {a["name"]}, {fg["cylinders"]} cyl, {fg["engineRpm"]} rpm, prop {fg["propRpm"]} rpm x {blades_each} blades' + (' x 2 propellers' if halves == 2 else ''))
        for rev in REVS:
            rpm = fg['engineRpm'] * rev
            secs = 4.4 if rev < 0.3 else 3.2
            x, ncyc = v12(rpm, a, 1.0, rng(craft, 'pull', rev), secs)
            e = entry(craft, 'pull', rev, 'engine', 'telemetry: craft.rev, .power, .load (open throttle)',
                      f'{a["name"]} under load at {rpm:.0f} rpm: the exhaust of twelve cylinders through open stubs, firing at {rpm / 10:.0f} a second',
                      made, dict(engineRpm=round(rpm, 1), firingHz=round(rpm / 10, 2), cycles=ncyc))
            e = save(root, f'eng.{craft}.pull.{int(round(rev * 100)):03d}', normalise(x, -23, loop=True), e, loop=True)
            say(f'  pull  {rev:4.2f} {rpm:6.0f} rpm  firing {rpm / 10:6.1f} Hz  {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  join {e["meta"]["joinStep"]}')
        for rev in COAST_REVS:
            rpm = fg['engineRpm'] * rev
            secs = 4.4 if rev < 0.3 else 3.2
            x, ncyc = v12(rpm, a, 0.0, rng(craft, 'coast', rev), secs)
            e = entry(craft, 'coast', rev, 'engine', 'telemetry: craft.rev with craft.power near 0 (closed throttle: ticking over, or turned by the propeller)',
                      f'{a["name"]} on a closed throttle at {rpm:.0f} rpm: soft uneven firing, pops in the stubs, valve gear',
                      made, dict(engineRpm=round(rpm, 1), firingHz=round(rpm / 10, 2), cycles=ncyc))
            e = save(root, f'eng.{craft}.coast.{int(round(rev * 100)):03d}', normalise(x, -23, loop=True), e, loop=True)
            say(f'  coast {rev:4.2f} {rpm:6.0f} rpm  {e["lufs"]:6.1f} LUFS  peak {e["peak"]:5.1f}  join {e["meta"]["joinStep"]}')
        for rev in MOTOR_REVS:
            rpm = fg['engineRpm'] * rev
            x, ncyc = v12(rpm, a, 0.0, rng(craft, 'motor', rev), 4.4, firing=False)
            e = entry(craft, 'motor', rev, 'engine', 'telemetry: craft.rev while craft.engine is false or craft.starting is true',
                      f'{a["name"]} turned without firing at {rpm:.0f} rpm (the starter, the run-down): compression puffs and valve gear',
                      made, dict(engineRpm=round(rpm, 1), cycles=ncyc))
            e = save(root, f'eng.{craft}.motor.{int(round(rev * 100)):03d}', normalise(x, -26, loop=True), e, loop=True)
            say(f'  motor {rev:4.2f} {rpm:6.0f} rpm  {e["lufs"]:6.1f} LUFS')
        for rev in REVS:
            prpm = fg['propRpm'] * rev
            x, nrev, mt = propeller(prpm, blades_each, fg['propRadius'], rng(craft, 'prop', rev), 3.2)
            e = entry(craft, 'prop', rev, 'propeller', 'telemetry: craft.rpm (the propeller\'s speed)',
                      f'the {a["what"]}\'s two-bladed propeller at {prpm:.0f} rpm: blade rate {prpm / 60 * blades_each:.1f} a second, tips at Mach {mt:.2f} at rest',
                      made, dict(propRpm=round(prpm, 1), bladeHz=round(prpm / 60 * blades_each, 2), tipMach=round(mt, 3), turns=nrev))
            e = save(root, f'eng.{craft}.prop.{int(round(rev * 100)):03d}', normalise(x, -23, loop=True), e, loop=True, kbps=64)
            say(f'  prop  {rev:4.2f} {prpm:6.0f} rpm  blade {prpm / 60 * blades_each:5.1f} Hz  tip M {mt:.2f}  {e["lufs"]:6.1f} LUFS')
        if halves == 2:
            for rev in REVS[2:]:
                prpm = fg['propRpm'] * rev
                x, nrev = crossing(prpm, fg['propRadius'], rng(craft, 'cross', rev), 3.2)
                e = entry(craft, 'cross', rev, 'propeller', 'telemetry: craft.rpm (the two propellers\' blades crossing)',
                          f'the M.C.72\'s two propellers passing each other at {prpm:.0f} rpm: {prpm / 60 * 4:.0f} crossings a second',
                          made, dict(propRpm=round(prpm, 1), crossHz=round(prpm / 60 * 4, 2), turns=nrev))
                e = save(root, f'eng.{craft}.cross.{int(round(rev * 100)):03d}', normalise(x, -23, loop=True), e, loop=True, kbps=64)
                say(f'  cross {rev:4.2f} {prpm:6.0f} rpm  {prpm / 60 * 4:6.1f} Hz  {e["lufs"]:6.1f} LUFS')
        # the moments: the start and the catch (the run-down is the motor loops; the ticking of cooling metal is recordings.py's)
        idle = fg['engineRpm'] * 0.15
        e = entry(craft, 'catch', 0.15, 'engine', "craft:engine { state: 'on' }", f'the {a["name"]} catching: the first cylinders fire unevenly and gather to tick-over', made, dict(engineRpm=round(idle, 1)))
        e['file'] = f'engines/{craft}/catch.ogg'; e['meta'] = dict(e['meta'], family='shot')
        e = save(root, f'eng.{craft}.catch', normalise(catch_shot(idle, a, rng(craft, 'catch')), -20, shot=True), e)
        say(f'  catch {e["lufs"]:6.1f} LUFS  {e["duration"]:.2f} s')
        air = a['charger'] is not None
        e = entry(craft, 'starter', 0.11, 'engine', "craft:engine { state: 'starting' }", ('the start from an air bottle: the knock of engagement and the rush of air' if air else 'the start by hand: the knock of the crank engaging and leaving') + ' (2.2 s, the length of prompt 04\'s starter)', made, dict(seconds=2.2))
        e['file'] = f'engines/{craft}/starter.ogg'; e['meta'] = dict(e['meta'], family='shot')
        e = save(root, f'eng.{craft}.starter', normalise(starter_shot(air, rng(craft, 'starter')), -24, shot=True), e, kbps=64)
        say(f'  starter {e["lufs"]:6.1f} LUFS  {e["duration"]:.2f} s')
        if a['charger']:
            for rev in CHARGE_REVS:
                rpm = fg['engineRpm'] * rev
                x, nrev, imp, vp = charger(rpm, a['charger'], fg['engineRpm'], rng(craft, 'charge', rev), 3.2)
                e = entry(craft, 'charge', rev, 'engine', 'telemetry: craft.rev and craft.load (the supercharger)',
                          f'the {a["name"]}\'s supercharger at {rpm:.0f} engine rpm: impeller {imp * 60:.0f} rpm, vane tone {vp:.0f} Hz',
                          made, dict(engineRpm=round(rpm, 1), impellerHz=round(imp, 1), vaneHz=round(vp, 1), turns=nrev))
                e = save(root, f'eng.{craft}.charge.{int(round(rev * 100)):03d}', normalise(x, -26, loop=True), e, loop=True, kbps=64)
                say(f'  charge {rev:4.2f} {rpm:6.0f} rpm  impeller {imp:6.1f} Hz  vanes {vp:7.0f} Hz  {e["lufs"]:6.1f} LUFS')


if __name__ == '__main__':
    main()
