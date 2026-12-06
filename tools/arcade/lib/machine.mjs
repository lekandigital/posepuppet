// What the machine was doing: load, free memory, swap in use, free disk. Written into every run's
// record so that a number taken under pressure can be told from one that was not.
import { execFileSync } from 'node:child_process';
import { statfsSync } from 'node:fs';
import { cpus, freemem, loadavg, totalmem } from 'node:os';
import { LIMITS } from './limits.mjs';

const sh = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
const r1 = (x) => Math.round(x * 10) / 10;

/** free space on the volume the worktrees live on, GiB */
export function diskFreeGiB(path = LIMITS.TW_MAC_VOLUME) {
  try { const s = statfsSync(path); return r1((s.bavail * s.bsize) / 2 ** 30); } catch { return null; }
}

export function machineState() {
  const st = { at: new Date().toISOString(), load: loadavg().map(r1), cores: cpus().length, memFreePct: null, swapUsedMB: null, diskFreeGiB: diskFreeGiB() };
  if (process.platform === 'darwin') {
    // the kernel's own "memory free percentage" (what `memory_pressure` prints); os.freemem() counts only idle pages here
    const lvl = Number(sh('sysctl', ['-n', 'kern.memorystatus_level']));
    st.memFreePct = Number.isFinite(lvl) && lvl > 0 ? lvl : null;
    const m = /used = ([\d.]+)M/.exec(sh('sysctl', ['-n', 'vm.swapusage']));
    st.swapUsedMB = m ? Math.round(Number(m[1])) : null;
  } else {
    st.memFreePct = Math.round((100 * freemem()) / totalmem());
  }
  return st;
}

/** why a run's timings should not be trusted, as short words; empty = taken on a quiet machine */
export function pressure(start, end, { captured = false, others = [] } = {}) {
  const why = [];
  if (captured) why.push('captured');
  if (others.length) why.push('shared');
  if (Math.max(start.load[0], end.load[0]) > start.cores) why.push('load');
  if (Math.min(start.memFreePct ?? 100, end.memFreePct ?? 100) < 20) why.push('memory');
  if (start.swapUsedMB !== null && end.swapUsedMB !== null && end.swapUsedMB - start.swapUsedMB > 200) why.push('swapping');
  if ((end.diskFreeGiB ?? 99) < LIMITS.TW_MAC_RUN_GB) why.push('disk');
  return why;
}

export function machineLine(start, end) {
  const pair = (a, b, unit = '') => (a === null || a === undefined ? '?' : end ? `${a}${unit} → ${b}${unit}` : `${a}${unit}`);
  return `load ${start.load.join(' / ')}${end ? ` → ${end.load.join(' / ')}` : ''} on ${start.cores} cores · memory free ${pair(start.memFreePct, end?.memFreePct, '%')} · swap in use ${pair(start.swapUsedMB, end?.swapUsedMB, ' MB')} · disk free ${pair(start.diskFreeGiB, end?.diskFreeGiB, ' GiB')}`;
}
