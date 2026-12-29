// The forks of the workspaces on this device (docs/decisions/1070): which exist, and which of them are here. A workspace
// and its forks share no network, so what one knows reaches another by a person in both alone: this device, holding the
// two open, tells each of the forks the other knows (peers/forksKnown.ts), as each opens, and every few minutes.
import type { ForksShown } from '@kuraa-writer/core-routes';
import { HttpError } from './base/errors.js';
import type { KeptHost } from './host-start.js';
import type { HubNodes } from './hub-nodes.js';
import type { Entry } from './hub-types.js';
import { originHere, type Peers } from './peers/index.js';

/** How often the workspaces here are asked again: one may have heard of a fork at any time. */
const TELL_MS = 5 * 60_000;

export interface HubForksPort {
  entry(id: string): Entry | undefined;
  /** The workspaces' hosts, while open. */
  readonly hosts: ReadonlyMap<string, KeptHost>;
  readonly nodes: Pick<HubNodes, 'heldWorkspace'>;
  /** The workspaces you deleted (0545), by their IDs: each yours alone, on no server, so there is no such copy any more. */
  deleted(): Promise<ReadonlySet<string>>;
  log(m: string): void;
}

export class HubForks {
  private timer: ReturnType<typeof setInterval> | null = null;
  private closed = false;
  private telling: Promise<void> | null = null;
  private again = false;

  constructor(private readonly p: HubForksPort) {}

  begin(): void {
    if (this.timer || this.closed) return;
    this.timer = setInterval(() => void this.tell(), TELL_MS);
    this.timer.unref?.();
  }

  close(): void {
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
  }

  /** Each open workspace told of the forks the others of its family know (one asked for meanwhile, once more after). */
  tell(): Promise<void> {
    this.again = true;
    return (this.telling ??= (async () => {
      while (this.again && !this.closed) {
        this.again = false;
        await this.tellNow().catch((e: Error) => this.p.log(`forks: ${e.message}`));
      }
    })().finally(() => {
      this.telling = null;
    }));
  }

  private async tellNow(): Promise<void> {
    const deleted = await this.p.deleted();
    for (const family of (await this.families()).values()) {
      // Only those this person is in: someone taken out of one neither says anything there nor carries out what it knows.
      const isIn: Peers[] = [];
      for (const peers of family) {
        const { policy, me } = await peers.node.policy();
        if (me && policy.role(me) !== null) isIn.push(peers);
      }
      if (isIn.length < 2) continue;
      const known = (await Promise.all(isIn.map((peers) => peers.forksKnown()))).flat().filter((f) => !deleted.has(f.fork));
      for (const peers of isIn) await peers.tellForks(known);
    }
  }

  /** The open workspaces that sync, by the first workspace of their line (origin.ts). */
  private async families(): Promise<Map<string, Peers[]>> {
    const out = new Map<string, Peers[]>();
    for (const { host } of this.p.hosts.values()) {
      const ws = host.peers && (await host.peers.node.identity.workspace());
      if (ws) out.set(originHere(ws), [...(out.get(originHere(ws)) ?? []), host.peers!]);
    }
    return out;
  }

  /**
   * The forks a workspace knows of, with the first workspace they all come from, and where each is on this device's list;
   * not one you deleted (1074), unless it is here again.
   */
  async of(id: string): Promise<ForksShown> {
    if (!this.p.entry(id)) throw new HttpError(404, `No workspace ${id}`);
    const peers = this.p.hosts.get(id)?.host.peers;
    const ws = peers && (await peers.node.identity.workspace());
    if (!ws) return { workspace: null, origin: null, forks: [] };
    const origin = originHere(ws);
    const names = new Map<string, string>();
    for (const one of [peers, ...((await this.families()).get(origin) ?? [])]) {
      for (const p of await one.node.identity.people()) if (p.name && !names.has(p.key)) names.set(p.key, p.name);
    }
    const here = async (workspace: string) => {
      const e = await this.p.nodes.heldWorkspace(workspace);
      if (!e) return null;
      // Who is in it (1075), as People lists them: read from its own host, on this device alone.
      const people = (await this.p.hosts.get(e.id)?.host.peers?.people().catch(() => null))?.people;
      const isIn = people && [...people].sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner')).map((p) => ({ id: p.id, name: p.name || null }));
      return { id: e.id, name: e.name, ...(isIn?.length ? { people: isIn } : {}) };
    };
    const deleted = await this.p.deleted();
    const forks: ForksShown['forks'] = [];
    for (const f of await peers.forksKnown()) {
      const at = await here(f.fork);
      if (at || !deleted.has(f.fork)) forks.push({ id: f.fork, from: f.from, by: { id: f.by, name: names.get(f.by) ?? null }, at: f.at, here: at });
    }
    const first = await here(origin);
    return { workspace: ws.id, origin: first || !deleted.has(origin) ? { id: origin, here: first } : null, forks };
  }
}
