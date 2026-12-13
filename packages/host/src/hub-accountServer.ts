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
// - Between runs, one question kept open to it (`watch`): it holds its answer until there is something new for you (a
//   workspace given, links handed once none were left), then this runs at once; asked again as each answer comes. Not
//   while this computer saves its battery or data (the hourly run is left for then); after a failure, again later.
// - A link the workspace refused (used or revoked: LinkRefused), said to the server as it is next asked, which drops it
//   and hands another (a few times at most); that link not tried again (0702, low).
import { accountServerInfo, readAccount } from './serverAccount.js';
import { isHexKey } from './peers/shapes.js';
import { LinkRefused } from './errors.js';
import type { YourServer, YourServers } from './yourServers.js';
import type { SetForYou } from './serverSets.js';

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
  /**
   * The workspaces the server keeping your identity gives you (0698), as this device asks, with the answer's digest;
   * with `wait` and `since`, held until there is something new. Null from one before.
   */
  given(account: { server: string; email: string }, serverKey: string, o?: { wait?: number; since?: string; signal?: AbortSignal; failed?: string[] }): Promise<{ given: GivenToYou[]; sets?: SetForYou | null; digest: string } | null>;
  /** What the server keeping your identity sets for you changed (0699): your pages told, to draw it. */
  setsChanged?(): void;
  /** This computer saves its battery or data now: no question kept open. */
  saving?(): boolean;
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

/** How long a question is kept open (a server holds it at most twenty minutes), and the waits after failures. */
export const WATCH_WAIT_MS = 15 * 60_000;
const WATCH_RETRY_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

export class AccountServer {
  private running: Promise<void> | null = null;
  private again = false;
  /** What the server's last answer said, in a word: asked with, the next is held until it says otherwise. */
  private since: string | null = null;
  private watching: { key: string; stop: AbortController } | null = null;
  private stopped = false;
  /** Links the workspace refused, not tried again; and the workspaces whose link is to be said refused, as it is next asked. */
  private readonly refused = new Set<string>();
  private toSay = new Set<string>();

  constructor(private readonly p: AccountServerPort) {}

  /** No more questions kept open: the hub closing; or (`forNow`) until the next run, as this computer saves its battery or data. */
  stop(forNow = false): void {
    if (!forNow) this.stopped = true;
    this.watching?.stop.abort();
    this.watching = null;
  }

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
      // Your identity taken back from it (Move…): no longer marked as keeping it, nor setting anything for you (0699).
      if (kept) {
        await servers.notAccount(kept.key);
        if (kept.sets) this.p.setsChanged?.();
      }
      return;
    }
    const info = await accountServerInfo(this.p.personFile, account);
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
    if (await this.take(servers, s, account)) this.watch(s.key);
  }

  /**
   * One question kept open to the server keeping your identity (0698): answered when there is something new for you,
   * which is then taken at once (a run); asked again after each answer, until your identity is no longer kept there,
   * this computer saves its battery or data, or the hub closes. After a failure, asked again later and later.
   */
  private watch(key: string): void {
    if (this.stopped || this.watching?.key === key || this.p.saving?.()) return;
    this.watching?.stop.abort();
    const me = { key, stop: new AbortController() };
    this.watching = me;
    void (async () => {
      let failed = 0;
      while (this.watching === me && !me.stop.signal.aborted && !this.p.saving?.()) {
        const account = await readAccount(this.p.personFile).catch(() => null);
        if (!account || (await this.p.servers()?.accountServer())?.key !== key) break;
        try {
          const r = await this.p.given(account, key, { wait: WATCH_WAIT_MS, ...(this.since ? { since: this.since } : {}), signal: me.stop.signal });
          if (!r) break;
          failed = 0;
          if (r.digest !== this.since) {
            await this.run();
            // A server answering at once each time (its answer changing as it is taken) is not asked in a loop.
            await new Promise((resolve) => setTimeout(resolve, 3000).unref?.());
          }
        } catch (e) {
          if (me.stop.signal.aborted) break;
          const wait = WATCH_RETRY_MS[Math.min(failed++, WATCH_RETRY_MS.length - 1)]!;
          this.p.log(`the server keeping your identity: not heard from (${(e as Error).message}); asked again in ${Math.round(wait / 60_000)} min`);
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, wait);
            t.unref?.();
            me.stop.signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
          });
        }
      }
      if (this.watching === me) this.watching = null;
    })();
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
  private async take(servers: YourServers, s: YourServer, account: { server: string; email: string }): Promise<boolean> {
    const said = [...this.toSay];
    const answer = await this.p.given(account, s.key, said.length ? { failed: said } : {});
    if (!answer) return false;
    for (const w of said) this.toSay.delete(w);
    this.since = answer.digest;
    // What it sets for you (0699), kept with it among your servers; your pages told where it changed.
    if (await servers.setSets(s.key, answer.sets ?? null)) this.p.setsChanged?.();
    const given = answer.given;
    await servers.setKept(s.key, given.filter((g) => g.kept).map((g) => g.workspace));
    const joined = new Set(s.joined ?? []);
    for (const g of given) {
      if (joined.has(g.workspace)) continue;
      if (g.member || (await this.p.held(g.workspace))) {
        joined.add(g.workspace);
        await servers.markJoined(s.key, g.workspace);
        continue;
      }
      if (!g.link || this.refused.has(g.link)) {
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
        // Refused by the workspace: said to the server, asked again at once for another.
        if (e instanceof LinkRefused) {
          if (this.refused.size >= 1000) this.refused.clear();
          this.refused.add(g.link);
          this.toSay.add(g.workspace);
          this.again = true;
        }
      }
    }
    return true;
  }
}
