// A release that would leave a server behind (0293), decided by the host (0613 §4.9; it was the shell's, updates.rs):
// before anything is downloaded, the shell asks (`updateHold`, with the release's version, its latest.json's protocol
// and minProtocol, and whether the person said Update Anyway for it), and shows what it is answered: `{ hold, servers }`.
// Held where any server of the workspaces would no longer sync with the release and does not update itself. A warning,
// never a block: Update Anyway takes it, a later look takes it once the servers have caught up, and a week after the
// first held it goes ahead whoever it leaves behind (<data>/update-held.json says since when). A release that says no
// protocols (one before 0293, or a manifest that says them wrongly) goes ahead, as do those whose servers are not known.
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

/** A server a release would leave behind, as the hub says it. */
export interface LeftBehind {
  workspace: string;
  server: string;
  /** The server's own key (0953), as Your servers knows it: its owner is offered Update… there. */
  key?: string;
  release: string | null;
}

/** An update held for servers it would leave behind goes ahead after this, whoever it leaves behind. */
export const HELD_MOST_MS = 7 * 24 * 3600 * 1000;

/** What looking for a release does: downloaded as ever (`go`), downloaded though held a week already (`long`), or held. */
export type Hold = 'go' | 'long' | 'held';

/** Whether to hold a release that leaves `behind` servers behind, held first at `since` (ms), now `now`. */
export function hold(behind: number, anyway: boolean, since: number | null, now: number): Hold {
  if (behind === 0 || anyway) return 'go';
  // A clock gone back: held, not gone ahead.
  if (since !== null && now - since >= HELD_MOST_MS) return 'long';
  return 'held';
}

/** How a release's devices speak to each other, and the oldest they still sync in; none where it does not say them. */
export function protocolsOf(protocol: unknown, min: unknown): { protocol: number; min: number } | null {
  return Number.isInteger(protocol) && Number.isInteger(min) && (min as number) >= 0 && (min as number) <= (protocol as number) ? { protocol: protocol as number, min: min as number } : null;
}

/** The servers' names, as the log says them: `hub (Notes, 0.19.2)`. */
export function serversSaid(servers: readonly LeftBehind[]): string {
  return servers.map((s) => `${s.server} (${s.workspace}${s.release ? `, ${s.release}` : ''})`).join(', ');
}

export interface UpdateHoldOptions {
  /** <data>/update-held.json: when an update was first held. */
  file: string;
  /** Which servers of the workspaces a release would no longer sync with, that do not update themselves. */
  leftBehind(release: { protocol: number; min: number }): Promise<LeftBehind[]>;
  log(line: string): void;
  now?(): number;
}

/** When an update was first held (ms); none: none is. Kept in seconds, as the shell kept it before. */
function heldSince(file: string): number | null {
  try {
    const since = (JSON.parse(readFileSync(file, 'utf8')) as { since?: unknown }).since;
    return typeof since === 'number' && Number.isFinite(since) ? since * 1000 : null;
  } catch {
    return null;
  }
}

/**
 * Whether to hold a release, and for which servers (0293): the shell's `updateHold`. The release's `version` and
 * `protocol`, `min` as its latest.json says them; `anyway`, the person said Update Anyway for it.
 */
export async function updateHold(o: UpdateHoldOptions, asked: { version: string; protocol: unknown; min: unknown; anyway: boolean }): Promise<{ hold: boolean; servers: LeftBehind[] }> {
  const clear = () => rmSync(o.file, { force: true });
  const protocols = protocolsOf(asked.protocol, asked.min);
  if (!protocols) {
    clear();
    return { hold: false, servers: [] };
  }
  const servers = await o.leftBehind(protocols).catch((e: Error) => {
    // Not known: as before this, it goes ahead.
    o.log(`[updates] which servers ${asked.version} would leave behind is not known (${e.message}): it goes ahead`);
    return [];
  });
  const now = o.now?.() ?? Date.now();
  const since = heldSince(o.file);
  switch (hold(servers.length, asked.anyway, since, now)) {
    case 'go':
      clear();
      return { hold: false, servers: [] };
    case 'long':
      o.log(`[updates] ${asked.version} would no longer sync with ${serversSaid(servers)}, held a week for them: it goes ahead (0293)`);
      clear();
      return { hold: false, servers: [] };
    case 'held':
      if (since === null) writeFileSync(o.file, JSON.stringify({ since: Math.floor(now / 1000) }));
      o.log(`[updates] ${asked.version} not downloaded: it would no longer sync with ${serversSaid(servers)}, which do not update themselves; Update Anyway takes it (0293)`);
      return { hold: true, servers };
  }
}
