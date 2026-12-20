// Does the onset probe (graph/onset.ts) measure what it says? Sounds whose first sample is at a known
// time are started the way the driver starts a confirmation, over a tone that never stops (the bell
// under a burst), and the probe's reports are compared with what is known. Run in a real browser by
// make/onset-check.mjs; nothing here is used by the game.
import { OnsetProbe, type OnsetResult } from '../graph/onset';

interface Case { id: string; leadMs: number; together: number }
interface Row extends OnsetResult { leadMs: number; offMs: number | null }

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function run(): Promise<Record<string, unknown>> {
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
  await ctx.resume();
  const probe = new OnsetProbe(ctx);
  for (let i = 0; i < 200 && !probe.ready; i++) await sleep(25);
  if (!probe.ready) return { ok: false, why: 'the worklet did not load' };
  // everything goes to a silent sink: the graph runs, nothing is heard
  const sink = ctx.createGain(); sink.gain.value = 0; sink.connect(ctx.destination);
  const bus = ctx.createGain(); bus.connect(sink);
  const bell = ctx.createOscillator(); bell.frequency.value = 880; bell.connect(bus); bell.start();
  const made = new Map<number, AudioBuffer>();
  const sound = (leadMs: number): AudioBuffer => {
    let b = made.get(leadMs);
    if (!b) {
      const lead = Math.round(leadMs * 48), n = lead + 4800;
      b = ctx.createBuffer(1, n, 48000);
      const d = b.getChannelData(0);
      for (let i = lead; i < n; i++) d[i] = 0.5 * Math.sin((i - lead) * 2 * Math.PI * 1000 / 48000 + 0.6);
      made.set(leadMs, b);
    }
    return b;
  };
  const cases: Case[] = [];
  for (let i = 0; i < 24; i++) cases.push({ id: `at-once-${i}`, leadMs: 0, together: 1 });
  for (let i = 0; i < 8; i++) cases.push({ id: `after-50-${i}`, leadMs: 50, together: 1 });
  for (let i = 0; i < 8; i++) cases.push({ id: `after-100-${i}`, leadMs: 100, together: 1 });
  for (let i = 0; i < 8; i++) cases.push({ id: `three-at-once-${i}`, leadMs: 0, together: 3 });
  const lead = new Map<string, number>();
  // the game's adapter reads the probe by drain(), every five seconds: read it the same way here, in pieces
  const drained: OnsetResult[] = [];
  let n = 0;
  for (const c of cases) {
    if (++n % 9 === 0) drained.push(...probe.drain());
    for (let k = 0; k < c.together; k++) {
      const id = c.together > 1 ? `${c.id}.${k}` : c.id;
      lead.set(id, c.leadMs);
      const src = ctx.createBufferSource(); src.buffer = sound(c.leadMs);
      const g = ctx.createGain(); g.gain.value = 0.7;
      src.connect(g); g.connect(bus);
      src.onended = () => { try { src.disconnect(); g.disconnect(); } catch { /* closed */ } };
      const eventMs = performance.now();
      src.start();
      probe.arm('check', id, eventMs, performance.now() - eventMs, g);
    }
    await sleep(60 + Math.random() * 90);
  }
  await sleep(900);
  drained.push(...probe.drain());
  const again = probe.drain().length;
  const rows: Row[] = drained.map((r) => { const l = lead.get(r.id) ?? 0; return { ...r, leadMs: l, offMs: r.graphMs === null ? null : Math.round((r.graphMs - l) * 10) / 10 }; });
  const off = rows.filter((r) => r.offMs !== null).map((r) => r.offMs as number).sort((a, b) => a - b);
  const device = probe.deviceMs();
  // the graph's own clock is read from the page a buffer at a time, so a start call can see a time up to one
  // device buffer old: the first sample may be reported that much after the call, and never before it
  const allowMs = Math.max(6, device.base + 3);
  const wrong = rows.filter((r) => r.offMs === null || r.offMs < -0.5 || r.offMs > allowMs);
  const rendered = rows.filter((r) => r.renderedMs !== null).map((r) => (r.renderedMs as number) - r.leadMs).sort((a, b) => a - b);
  const pct = (a: number[], p: number): number | null => (a.length ? Math.round(a[Math.min(a.length - 1, Math.floor(p * a.length))] * 10) / 10 : null);
  bell.stop();
  await ctx.close();
  return {
    ok: wrong.length === 0 && rows.length === lead.size && again === 0 && probe.total === lead.size && new Set(rows.map((r) => r.id)).size === lead.size,
    started: lead.size, reported: rows.length, readInPieces: true, leftAfterTheLastRead: again, measuredInAll: probe.total, unmeasured: rows.filter((r) => r.graphMs === null).length,
    allowMs, device, userAgent: navigator.userAgent,
    graphMinusKnownMs: { min: off[0] ?? null, median: pct(off, 0.5), p95: pct(off, 0.95), max: off[off.length - 1] ?? null },
    renderedMinusKnownMs: { min: rendered[0] ?? null, median: pct(rendered, 0.5), p95: pct(rendered, 0.95), max: rendered[rendered.length - 1] ?? null },
    wrong, rows,
  };
}

run().then((r) => {
  (window as unknown as Record<string, unknown>).__onsetCheck = r;
  const out = document.getElementById('out');
  if (out) out.textContent = JSON.stringify({ ...r, rows: undefined }, null, 1);
}).catch((e) => { (window as unknown as Record<string, unknown>).__onsetCheck = { ok: false, why: String(e) }; });
