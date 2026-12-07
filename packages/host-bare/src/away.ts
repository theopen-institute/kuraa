// A phone's people's workspaces out of sight while they are signed out (0402): the Files app shows the app's Documents,
// so a signed-out person's workspaces there are moved into the app's own folder, which only Kuraa reads, and moved back
// as they sign in. A rename within the app's container: nothing is copied. Each person's list follows their folders.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

/**
 * A workspace folder under `from` moved to the same place under `to`; null where it is not under `from`. By the
 * platform's own paths (`relative`), not by a `/`: on Windows a folder's path goes by `\`.
 */
export function under(dir: string, from: string, to: string): string | null {
  const rel = relative(from, dir);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) return null;
  return join(to, rel);
}

/** `want`, or `want 2`, `want 3`… where it is taken. */
function free(want: string): string {
  let to = want;
  for (let i = 2; existsSync(to); i++) to = `${want} ${i}`;
  return to;
}

/**
 * Every workspace in a person's list (`registry`) that is under `from` moved to the same place under `to`, the list
 * changed to say where. Away (`from`: Documents, `to`: the app's own folder for them) as they sign out; back as they
 * sign in. One whose place is taken is put beside it (`name 2`). Returns how many moved.
 */
export function moveWorkspaces(registry: string, from: string, to: string, say: (m: string) => void): number {
  if (!existsSync(registry)) return 0;
  let list: { dir?: unknown }[];
  try {
    list = JSON.parse(readFileSync(registry, 'utf8')) as { dir?: unknown }[];
  } catch (e) {
    say(`could not read ${registry} to move its workspaces: ${(e as Error).message}`);
    return 0;
  }
  if (!Array.isArray(list)) return 0;
  let moved = 0;
  for (const e of list) {
    if (typeof e.dir !== 'string' || !existsSync(e.dir)) continue;
    const want = under(e.dir, from, to);
    if (!want) continue;
    const there = free(want);
    try {
      mkdirSync(dirname(there), { recursive: true });
      renameSync(e.dir, there);
      e.dir = there;
      moved++;
    } catch (err) {
      say(`could not move ${e.dir}: ${(err as Error).message}`);
    }
  }
  if (moved) {
    const tmp = `${registry}.moving.tmp`;
    writeFileSync(tmp, JSON.stringify(list, null, 2));
    renameSync(tmp, registry);
  }
  return moved;
}
