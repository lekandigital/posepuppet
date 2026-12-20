// The small chart of the bay with its depth (07 Glass): the data for ui/cards/log.ts.
// Sampled once from the engine's own terrain (heights in metres, the sea at zero); the home bay is
// a horseshoe about 400 m wide opening to the sea at z = 240, and it keeps its coordinates in both
// worlds (the original island and the Moanara Isles).

import type { BayChart } from './cards/log';

/** the window of the world the chart shows, metres */
export const CHART = { x0: -200, x1: 280, z0: -70, z1: 290, cols: 48, rows: 36 };

let cached: { terrain: unknown; depth: number[] } | null = null;

export function bayChart(terrain: { heightAt(x: number, z: number): number } | null, places: { x: number; z: number; name: string; found: boolean }[], you: { x: number; z: number } | null): BayChart | null {
  if (!terrain) return null;
  const C = CHART;
  if (!cached || cached.terrain !== terrain) {
    const depth: number[] = [];
    // drawn as the player sees it from the float looking out: the open sea at the top. Looking along
    // +z with y up, +x is to the left, so x runs right to left across the chart.
    for (let r = 0; r < C.rows; r++) for (let c = 0; c < C.cols; c++) {
      const z = C.z1 - ((r + 0.5) / C.rows) * (C.z1 - C.z0);
      const x = C.x1 - ((c + 0.5) / C.cols) * (C.x1 - C.x0);
      let hgt = 0;
      try { hgt = terrain.heightAt(x, z); } catch { hgt = 0; }
      depth.push(Number.isFinite(hgt) ? -hgt : 0);
    }
    cached = { terrain, depth };
  }
  const uv = (x: number, z: number): { u: number; v: number } => ({ u: (C.x1 - x) / (C.x1 - C.x0), v: (C.z1 - z) / (C.z1 - C.z0) });
  const inside = (p: { u: number; v: number }): boolean => p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1;
  const y = you ? uv(you.x, you.z) : null;
  return {
    cols: C.cols, rows: C.rows, depth: cached.depth,
    places: places.map((p) => ({ ...uv(p.x, p.z), found: p.found, name: p.name })).filter(inside),
    you: y && inside(y) ? y : null,
  };
}
