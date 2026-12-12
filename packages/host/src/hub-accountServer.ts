// The server keeping your identity, where it keeps the workspaces you own too (docs/decisions/0697): kept among your
// servers, and handed each workspace you own that it does not hold, as Add a server… would hand it, but with no words
// typed and no role there (the server takes a link for a server you granted, by your account).
//
// - Run as the hub's settings open, and as you sign in with an account or move your identity to one: the server asked
//   what it keeps (`/auth/api/info`, its `accounts.keeps`), kept as yours where it says so, unmarked where it no longer
//   does, or where no server keeps your identity now.
// - Each workspace handed once (`handed`, in your settings, so every computer of yours knows): one whose owner took the
//   server out is not handed again; Add a server… still adds it by hand. With New workspaces unticked, none is.
// - Only workspaces that sync and whose owner you are: a server joins only by its owner's link.
import { readAccount, serverInfo } from './serverAccount.js';
import { isHexKey } from './peers/shapes.js';
import type { YourServers } from './yourServers.js';

/** A workspace here, as handing it is decided: its entry on the hub, its own id, whether you own it, its servers' keys. */
export interface WorkspaceHeld {
  entry: string;
  id: string;
  name: string;
  owned: boolean;
  servers: ReadonlySet<string>;
}

export interface AccountServerPort {
  /** Whose hub this is: which server keeps their identity is kept beside it (serverAccount.ts). */
  personFile: string;
  servers(): YourServers | null;
  /** Your identity's id, as this computer keeps it; null where none. */
  personId(): Promise<string | null>;
  /** The workspaces here that sync, as `me` is in them. */
  workspaces(me: string): Promise<WorkspaceHeld[]>;
  /** A workspace (its entry) handed to a server of yours, as Add a server… does. */
  give(serverKey: string, entry: string): Promise<void>;
  log(m: string): void;
}

/** The DHT key a server listens on for workspaces handed to it, where it keeps its accounts' (0697); else null. */
export function keepsAt(accounts: unknown): string | null {
  const at = (accounts as { keeps?: { at?: unknown } } | null)?.keeps?.at;
  return isHexKey(at) ? at : null;
}

export class AccountServer {
  private running: Promise<void> | null = null;
  private again = false;

  constructor(private readonly p: AccountServerPort) {}

  /** Kept and handed, one run at a time; asked for meanwhile, run once more after. Never throws: said in the log. */
  run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.once().catch((e: Error) => this.p.log(`the server keeping your identity: ${e.message}`));
      } while (this.again);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async once(): Promise<void> {
    const servers = this.p.servers();
    if (!servers) return;
    const account = await readAccount(this.p.personFile);
    const kept = await servers.accountServer();
    if (!account) {
      // Your identity taken back from it (Move…): no longer marked as keeping it.
      if (kept) await servers.notAccount(kept.key);
      return;
    }
    const info = await serverInfo(account.server);
    if (kept && kept.key !== info.key) await servers.notAccount(kept.key);
    const at = keepsAt(info.accounts);
    if (!at || !isHexKey(info.key)) {
      if (kept?.key === info.key) await servers.notAccount(info.key);
      return;
    }
    const s = await servers.keepAccount({ name: info.name, key: info.key, at });
    if (!s?.newWorkspaces) return;
    const me = await this.p.personId();
    if (!me) return;
    const handed = new Set(s.handed ?? []);
    for (const w of await this.p.workspaces(me)) {
      if (!w.owned || handed.has(w.id)) continue;
      handed.add(w.id);
      // In it already (added by hand, or by another computer of yours meanwhile): remembered, not handed again.
      if (w.servers.has(s.key)) {
        await servers.markHanded(s.key, w.id);
        continue;
      }
      try {
        await this.p.give(s.key, w.entry);
        await servers.markHanded(s.key, w.id);
        this.p.log(`[${w.entry}] handed to ${s.name}, which keeps your identity (0697)`);
      } catch (e) {
        // Not reached: the rest wait for the next run, not each its own wait. Refused: said, and tried again next run.
        this.p.log(`[${w.entry}] not handed to ${s.name}: ${(e as Error).message}`);
        if ((e as { status?: number }).status === 502) return;
      }
    }
  }
}
