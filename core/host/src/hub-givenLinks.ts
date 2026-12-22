// The workspaces a server of yours gives its accounts' people (docs/decisions/0698), as an admin's app gives them: links
// for one person each, made here (a server makes none: it is no admin), handed to the server with whom it gives the
// workspace to; more handed as they are used, by whichever computer of an admin's holds the workspace; those left taken
// back when it is no longer given.
//
// More are handed hourly, and at once as they are used: between runs, one question kept open to each server you run
// (`watch`), which it holds until its workspaces given change (a link handed to someone), then answers. Not while this
// computer saves its battery or data (the hourly run is left for then); after a failure, asked again later.
import type { YourServers } from './yourServers.js';
import { decodeLink } from './peers/index.js';
import type { ServerGivenShown } from './serverAdmin.js';

/** How many links a workspace given is handed at a time; handed more once fewer than half are left. */
export const GIVEN_LINKS = 10;
/** How long each link works (they are handed more of before they end, as they are used). */
export const GIVEN_LINK_HOURS = 24 * 90;

export interface GivenLinksPort {
  servers(): YourServers | null;
  /** Links for one person each, as a member, for a workspace held here (its own id); null where it is not here, or you may not invite to it. */
  makeLinks(workspace: string, n: number): Promise<string[] | null>;
  /** Links taken back (their ids), in a workspace held here (its own id); nothing where it is not here. */
  revoke(workspace: string, ids: string[]): Promise<void>;
  /** Whether this computer holds a workspace, by its own id. */
  held(workspace: string): Promise<boolean>;
  /** This computer saves its battery or data now: no question kept open. */
  saving?(): boolean;
  log(m: string): void;
}

/** How long a question is kept open (a server holds it at most twenty minutes), and the waits after failures. */
const WATCH_WAIT_MS = 15 * 60_000;
/** At least this long between a watch's rounds (0702, low): a server answering at once each time is not asked at once. */
const WATCH_ROUND_MS = 3_000;
/**
 * The most links handed to one server for one workspace in a day (0702, low): what is left is the server's word, and a
 * server saying none are left at each round would otherwise have this computer make links without end.
 */
export const HANDED_A_DAY_MOST = GIVEN_LINKS * 10;
const DAY_MS = 24 * 60 * 60_000;
const WATCH_RETRY_MS = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];

export class GivenLinks {
  private running: Promise<void> | null = null;
  /** What each server's last answer said, in a word (by its key). */
  private readonly since = new Map<string, string>();
  /** Links handed, by server and workspace: when, and how many (HANDED_A_DAY_MOST). */
  private readonly handed = new Map<string, { at: number; n: number }[]>();
  /** The questions kept open, by server key. */
  private readonly watching = new Map<string, AbortController>();
  private stopped = false;

  constructor(private readonly p: GivenLinksPort) {}

  /** No more questions kept open: the hub closing; or (`forNow`) until the next run, as this computer saves its battery or data. */
  stop(forNow = false): void {
    if (!forNow) this.stopped = true;
    for (const c of this.watching.values()) c.abort();
    this.watching.clear();
  }

  /** A workspace given (its entry's own id, its name) by a server of yours: whom to, and its first links. */
  async give(serverKey: string, workspace: { id: string; name: string }, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<ServerGivenShown[]> {
    const servers = this.need();
    const links = await this.p.makeLinks(workspace.id, GIVEN_LINKS);
    if (!links) throw Object.assign(new Error('Only an admin can do this, from a computer that has the workspace'), { status: 403 });
    try {
      return await servers.admin.giveToPeople(serverKey, { name: workspace.name, ...whom, links });
    } catch (e) {
      await this.p.revoke(workspace.id, links.map((l) => decodeLink(l).id)).catch(() => undefined);
      throw e;
    }
  }

  /** No longer given: the links it had not given anyone taken back, where the workspace is here. */
  async ungive(serverKey: string, workspace: string): Promise<ServerGivenShown[]> {
    const servers = this.need();
    const ids = await servers.admin.ungive(serverKey, workspace);
    await this.p.revoke(workspace, ids).catch((e: Error) => this.p.log(`given workspaces: links not taken back: ${e.message}`));
    return servers.admin.given(serverKey);
  }

  /** More links handed to each server of yours you run, for each workspace it gives that is held here, as they are used. One run at a time. */
  topUp(): Promise<void> {
    this.running ??= this.once().catch((e: Error) => this.p.log(`given workspaces: ${e.message}`)).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async once(): Promise<void> {
    const servers = this.p.servers();
    const mine = (await servers?.list()) ?? [];
    for (const s of mine.filter((x) => x.role)) {
      const answer = await servers!.admin.givenHeld(s.key).catch(() => null);
      if (!answer) continue;
      this.since.set(s.key, answer.digest);
      await this.handMore(servers!, s, answer.given);
      // Watched only where it gives a workspace held here, whose links this computer can make.
      for (const g of answer.given) {
        if (!(await this.p.held(g.workspace))) continue;
        this.watch(s.key, s.name);
        break;
      }
    }
  }

  /** More links handed for each workspace it gives that has fewer than half left, where it is held here. */
  private async handMore(servers: YourServers, s: { key: string; name: string }, given: ServerGivenShown[]): Promise<void> {
    for (const g of given) {
      if (g.left >= GIVEN_LINKS / 2) continue;
      const key = `${s.key} ${g.workspace}`;
      const now = Date.now();
      const recent = (this.handed.get(key) ?? []).filter((h) => h.at > now - DAY_MS);
      const room = HANDED_A_DAY_MOST - recent.reduce((n, h) => n + h.n, 0);
      if (room <= 0) {
        this.p.log(`given workspaces: ${s.name} asked for more links for ${g.name} than a day's ${HANDED_A_DAY_MOST}; none made until tomorrow`);
        continue;
      }
      const links = await this.p.makeLinks(g.workspace, Math.min(GIVEN_LINKS - g.left, room));
      if (links?.length) this.handed.set(key, [...recent, { at: now, n: links.length }]);
      if (!links?.length) continue;
      await servers.admin.giveLinks(s.key, g.workspace, links);
      this.p.log(`given workspaces: ${links.length} more links for ${g.name} handed to ${s.name}`);
    }
  }

  /** One question kept open to a server you run (0698): answered as its links are used, and more handed at once. */
  private watch(key: string, name: string): void {
    if (this.stopped || this.watching.has(key) || this.p.saving?.()) return;
    const stop = new AbortController();
    this.watching.set(key, stop);
    void (async () => {
      let failed = 0;
      while (this.watching.get(key) === stop && !stop.signal.aborted && !this.p.saving?.()) {
        const servers = this.p.servers();
        if (!servers) break;
        try {
          const since = this.since.get(key);
          const r = await servers.admin.givenHeld(key, { wait: WATCH_WAIT_MS, ...(since ? { since } : {}) });
          if (stop.signal.aborted) break;
          failed = 0;
          // Not asked again at once, whatever it answers (WATCH_ROUND_MS).
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, WATCH_ROUND_MS);
            t.unref?.();
            stop.signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
          });
          if (stop.signal.aborted) break;
          if (r.digest === since) continue;
          this.since.set(key, r.digest);
          await this.handMore(servers, { key, name }, r.given);
          if (!r.given.length) break;
        } catch (e) {
          // Refused (you are no longer its owner or an admin, or it no longer keeps accounts): asked no more until a run.
          if (stop.signal.aborted || (e as { status?: number }).status === 400) break;
          const wait = WATCH_RETRY_MS[Math.min(failed++, WATCH_RETRY_MS.length - 1)]!;
          this.p.log(`given workspaces: ${name} not heard from (${(e as Error).message}); asked again in ${Math.round(wait / 60_000)} min`);
          await new Promise<void>((resolve) => {
            const t = setTimeout(resolve, wait);
            t.unref?.();
            stop.signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
          });
        }
      }
      if (this.watching.get(key) === stop) this.watching.delete(key);
    })();
  }

  private need(): YourServers {
    const s = this.p.servers();
    if (!s) throw Object.assign(new Error('This host does not have your settings, so it has no servers of yours'), { status: 404 });
    return s;
  }
}

