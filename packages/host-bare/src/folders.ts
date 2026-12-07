// The phone's folders, where they were and where they are now (0275).
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { under } from './away.js';

/**
 * The app's folders moved since it last started (iOS gives an app a new container, its files carried over, when it is
 * updated or installed again): the workspaces in the list that were in the old ones taken where they are now, before
 * the hub reads the list: each person's list on the phone (0402). Where the folders were is kept beside them (`folders`).
 */
export function followMoved(registries: string[], folders: string, now: { app: string; root: string }, say: (m: string) => void): void {
  let was: { app?: unknown; root?: unknown } = {};
  try {
    was = JSON.parse(readFileSync(folders, 'utf8')) as typeof was;
  } catch {
    // None yet (its first start, or one before this was kept): nothing to follow.
  }
  const moves = (['root', 'app'] as const)
    .filter((k) => typeof was[k] === 'string' && was[k] !== now[k])
    .map((k) => [was[k] as string, now[k]] as const);
  for (const registry of moves.length ? registries : []) {
    if (!existsSync(registry)) continue;
    try {
      const list = JSON.parse(readFileSync(registry, 'utf8')) as { dir?: unknown }[];
      let moved = 0;
      for (const e of Array.isArray(list) ? list : []) {
        if (typeof e.dir !== 'string') continue;
        const dir = e.dir;
        const to = moves.map(([old, there]) => (dir === old ? there : under(dir, old, there))).find((d) => d !== null);
        if (!to) continue;
        e.dir = to;
        moved++;
      }
      if (moved) {
        const tmp = `${registry}.moved.tmp`;
        writeFileSync(tmp, JSON.stringify(list, null, 2));
        renameSync(tmp, registry);
        say(`the app's folders moved: ${moved} workspace${moved === 1 ? '' : 's'} followed them`);
      }
    } catch (e) {
      // The hub says what it makes of a list it cannot read; only following it is given up.
      say(`could not follow the app's folders to where they are now: ${(e as Error).message}`);
    }
  }
  writeFileSync(folders, JSON.stringify(now));
}
