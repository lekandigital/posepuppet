// The modules of the arcade layer, found automatically.
//
// Each owner keeps a module file in its own directory (module.ts, or <name>.module.ts where a
// directory is shared), and its flags in <name>.flags.ts. Vite finds them here at build time:
// NOBODY EDITS THIS FILE, or any central list, to add a craft, a place, an event, a system, an
// interface renderer or a flag. A module is { id, order?, register?, preload?, install? }
// (kernel/index.ts: ArcadeModule), in that order of life:
//
//   register(k)                  before the world is built: craft, event cards, pure data
//   preload(k, world, progress)  while it is built: your own objects in the scene
//   install(k, arcade)           once the arcade exists: places, systems, state blocks, renderers
//
// Unit tests run under Node, where import.meta.glob does not exist; they never import this file
// (they import the pure logic they test).

import { createKernel, getKernel, type ArcadeModule, type FlagDef, type Kernel } from './kernel';

const moduleFiles = import.meta.glob<{ default: ArcadeModule }>(['./**/module.ts', './**/*.module.ts'], { eager: true });
const flagFiles = import.meta.glob<{ default: FlagDef[] }>('./**/*.flags.ts', { eager: true });

/** every module, in order (order, then path) */
export const MODULES: (ArcadeModule & { path: string })[] = Object.entries(moduleFiles)
  .filter(([, m]) => m && m.default && typeof m.default.id === 'string')
  .map(([path, m]) => ({ ...m.default, path }))
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.path.localeCompare(b.path));

export const FLAG_DEFS: FlagDef[] = Object.values(flagFiles).flatMap((f) => f.default ?? []);

/** the page's kernel, with every flag definition */
export function pageKernel(): Kernel {
  return getKernel(() => createKernel({ qs: new URLSearchParams(location.search), flagDefs: FLAG_DEFS }));
}

let registered = false;
/** run every module's register() once */
export function registerModules(k: Kernel): void {
  if (registered) return;
  registered = true;
  for (const m of MODULES) m.register?.(k);
}

export function installModules(k: Kernel, arcade: unknown): void {
  for (const m of MODULES) m.install?.(k, arcade);
}
