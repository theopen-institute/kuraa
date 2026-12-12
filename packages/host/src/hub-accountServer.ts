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
// - And the workspaces it gives you (0698, given.ts there): each joined once by a link it binds to this device; those it
//   gives you to keep remembered (`kept`), so your app does not take you out of them while it keeps your identity.
import { readAccount, serverInfo } from './serverAccount.js';
import { isHexKey } from './peers/shapes.js';
import type { YourServer, YourServers } from './yourServers.js';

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
  /** The workspaces the server keeping your identity gives you (0698), as this device asks; null from one before. */
  given(account: { server: string; email: string }, serverKey: string): Promise<GivenToYou[] | null>;
  /** Whether this computer holds a workspace, by its own id. */
  held(workspace: string): Promise<boolean>;
  /** A workspace joined by an invite link, as the app joins one. */
  join(link: string): Promise<void>;
  log(m: string): void;
}

/** A workspace the server keeping your identity gives you (0698), as it says: a link bound to this device, or that you are in. */
export interface GivenToYou {
  workspace: string;
  name: string;
  kept: boolean;
  member?: boolean;
  waiting?: boolean;
  link?: string;
}

/** The DHT key a server keeping accounts listens on for its people's apps (0698); else null (one before). */
export function atOf(accounts: unknown): string | null {
  const at = (accounts as { at?: unknown } | null)?.at;
  return isHexKey(at) ? at : null;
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
    // Where it listens for your app (0698: any server keeping accounts says it; 0697's, only one keeping their workspaces).
    const keeps = keepsAt(info.accounts);
    const at = keeps ?? atOf(info.accounts);
    if (!at || !isHexKey(info.key)) {
      if (kept?.key === info.key) await servers.notAccount(info.key);
      return;
    }
    const s = await servers.keepAccount({ name: info.name, key: info.key, at }, !!keeps);
    if (!s) return;
    if (keeps && s.newWorkspaces && !(await this.hand(servers, s))) return;
    await this.take(servers, s, account);
  }

  /** Each workspace you own handed to it once (0697); false where it was not reached, the rest left for the next run. */
  private async hand(servers: YourServers, s: YourServer): Promise<boolean> {
    const me = await this.p.personId();
    if (!me) return true;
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
        if ((e as { status?: number }).status === 502) return false;
      }
    }
    return true;
  }

  /**
   * The workspaces it gives you (0698): each joined once, by the link it bound to this device, where you are not in it
   * and it is not here already; remembered as joined where you are in it, so one you leave is not joined again. Those it
   * gives you to keep, kept to say so as you would leave one. Not asked of a server before 0698 (it says nothing).
   */
  private async take(servers: YourServers, s: YourServer, account: { server: string; email: string }): Promise<void> {
    const given = await this.p.given(account, s.key);
    if (!given) return;
    await servers.setKept(s.key, given.filter((g) => g.kept).map((g) => g.workspace));
    const joined = new Set(s.joined ?? []);
    for (const g of given) {
      if (joined.has(g.workspace)) continue;
      if (g.member || (await this.p.held(g.workspace))) {
        joined.add(g.workspace);
        await servers.markJoined(s.key, g.workspace);
        continue;
      }
      if (!g.link) {
        this.p.log(`${g.name}, given you by ${s.name}, waits for a link from its admin (0698)`);
        continue;
      }
      try {
        joined.add(g.workspace);
        await this.p.join(g.link);
        await servers.markJoined(s.key, g.workspace);
        this.p.log(`${g.name} joined, given you by ${s.name} (0698)`);
      } catch (e) {
        this.p.log(`${g.name}, given you by ${s.name}, not joined: ${(e as Error).message}`);
      }
    }
  }
}
