// The workspaces a server of yours gives its accounts' people (docs/decisions/0698), as an admin's app gives them: links
// for one person each, made here (a server makes none: it is no admin), handed to the server with whom it gives the
// workspace to; more handed as they are used, hourly, by whichever computer of an admin's holds the workspace; those
// left taken back when it is no longer given.
import type { YourServers } from './yourServers.js';
import type { ServerGivenShown } from './peers/serverAdd.js';
import { decodeLink } from './peers/invite.js';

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
  log(m: string): void;
}

export class GivenLinks {
  private running: Promise<void> | null = null;

  constructor(private readonly p: GivenLinksPort) {}

  /** A workspace given (its entry's own id, its name) by a server of yours: whom to, and its first links. */
  async give(serverKey: string, workspace: { id: string; name: string }, whom: { domains: string[]; emails: string[]; kept: boolean }): Promise<ServerGivenShown[]> {
    const servers = this.need();
    const links = await this.p.makeLinks(workspace.id, GIVEN_LINKS);
    if (!links) throw Object.assign(new Error('Only an admin of the workspace gives it, from a computer that holds it'), { status: 403 });
    try {
      return await servers.giveToPeople(serverKey, { name: workspace.name, ...whom, links });
    } catch (e) {
      await this.p.revoke(workspace.id, links.map((l) => decodeLink(l).id)).catch(() => undefined);
      throw e;
    }
  }

  /** No longer given: the links it had not given anyone taken back, where the workspace is here. */
  async ungive(serverKey: string, workspace: string): Promise<ServerGivenShown[]> {
    const servers = this.need();
    const ids = await servers.ungive(serverKey, workspace);
    await this.p.revoke(workspace, ids).catch((e: Error) => this.p.log(`given workspaces: links not taken back: ${e.message}`));
    return servers.given(serverKey);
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
      const given = await servers!.given(s.key).catch(() => null);
      for (const g of given ?? []) {
        if (g.left >= GIVEN_LINKS / 2) continue;
        const links = await this.p.makeLinks(g.workspace, GIVEN_LINKS - g.left);
        if (!links?.length) continue;
        await servers!.giveLinks(s.key, g.workspace, links);
        this.p.log(`given workspaces: ${links.length} more links for ${g.name} handed to ${s.name}`);
      }
    }
  }

  private need(): YourServers {
    const s = this.p.servers();
    if (!s) throw Object.assign(new Error('Your settings are not kept by this host, so it keeps no servers of yours'), { status: 404 });
    return s;
  }
}

