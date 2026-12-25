// What another device says, each message, already checked for its kind's shape (link.ts, deliver: 0163, 0621), handed
// to what takes it (0028, 0066, 0071, 0072, 0112, 0368, 0400, 0467): a hello (hearing.ts), a welcome (welcomes.ts), a
// bye, and from a device let in, its branches, rooms, work, your workspaces, device data, records, policy operations,
// what it lacks, the workspaces it is also in, a server's health (serverWord.ts) and whom it reaches. Part of a
// workspace's node (node.ts), which it reaches through InboxContext.
import type { Identity } from './identity.js';
import type { WorkspaceIdentity } from './config.js';
import type { Gossip } from './gossip.js';
import type { Tunnels } from './tunnels.js';
import { byeHeardHere, type Hearing } from './hearing.js';
import type { Welcomes } from './welcomes.js';
import type { ServerWord } from './serverWord.js';
import type { Saying } from './saying.js';
import type { NodeEvents } from './nodeTypes.js';
import { MAX_HAVE, MAX_RECORDS } from './gossip.js';
import type { ControlMessage, PeerLink } from './link.js';
import { saidByPeer } from './said.js';
import type { SpaceKeyring } from './spaceKeyring.js';
import type { SealedPacks } from './sealedPacks.js';

/** What taking a message reaches of the node it is part of (node.ts builds it): each read as it is when asked. */
export interface InboxContext {
  readonly identity: Identity;
  /** What takes a hello, a welcome, a server's health, and the phones that may be woken (saying.ts). */
  readonly hearing: Hearing;
  readonly welcomes: Welcomes;
  readonly serverWord: ServerWord;
  readonly saying: Saying;
  /** Who is in, passed on (gossip.ts), and the workspaces of this computer others share (tunnels.ts). */
  readonly gossiping: Gossip;
  readonly tunnels: Tunnels;
  /** Space keys, passed among readers' devices (0073, spaceKeyring.ts). */
  readonly spaceKeys: SpaceKeyring;
  /** Sealed pack logs, among readers' devices (0073, sealedPacks.ts). */
  readonly sealedPacks: SealedPacks;
  ws(): WorkspaceIdentity;
  events(): NodeEvents;
  /** NodeOptions.joining, as it is now. */
  joining(): boolean;
  /** Whether a device is out of the workspace (node.ts, isOut). */
  isOut(device: string): boolean;
  /** The workspace's secret on file changed (node.ts, secretChanged). */
  secretChanged(): Promise<void>;
  /** Signed records taken (node.ts, takeRecords). */
  takeRecords(link: PeerLink, records: unknown[]): Promise<void>;
  /** Reach the members the devices connected here say they reach (reach.ts, reach). */
  reach(): Promise<void>;
  log(m: string): void;
}

export class Inbox {
  constructor(private readonly ctx: InboxContext) {}

  /**
   * A message from a device, taken: one at a time, in the order sent (link.ts, serve), once this device's hello went. By
   * where the link stands (linkState.ts):
   * - told to go: its own bye alone, in the moment before the link closes;
   * - closed while this device's hello was made (a message still waiting then is not taken at all: link.ts, queue): its
   *   bye, which says why, and its hello, for what it says of itself (hearing.ts);
   * - not let in: its hello, its bye, and, this device joining, its welcome with the records of its parts (welcomes.ts);
   * - in: everything.
   */
  async take(link: PeerLink, m: ControlMessage): Promise<void> {
    await link.said;
    const at = link.state.at;
    // Turned away by it, whether this device took it in or not: a device joining has not yet (0072).
    if (m.type === 'bye' && (at === 'turned-away' || at === 'closed')) return this.bye(link, m);
    if (at === 'turned-away') return;
    // A hello: what the device says of itself, and whether it is let in (hearing.ts).
    if (m.type === 'hello') return this.ctx.hearing.take(link, m);
    if (at === 'closed') return;
    // Whatever comes once a welcome's parts are being taken: one of them, or what ends them, the device in then.
    if ((at === 'joining' || at === 'in') && (await this.ctx.welcomes.take(link, m))) return;
    if (m.type === 'bye') return this.bye(link, m);
    if (link.state.at === 'in') await this.fromOneIn(link, m);
  }

  /** The other end turns this device away: said to the node's events, and the link closed. */
  private bye(link: PeerLink, m: Extract<ControlMessage, { type: 'bye' }>): void {
    // Logged from a device let in, or while joining (whoever turns this one away says why): not a stranger's words (0112).
    // Its "this device" and "the other" turned to this side (byeHeardHere).
    const reason = byeHeardHere(saidByPeer(m.reason));
    if (link.accepted || this.ctx.joining()) this.ctx.log(`peers: ${saidByPeer(link.remote ?? link.hello?.name ?? link.key.slice(0, 8))} turned this device away: ${reason}`);
    link.refused = true;
    this.ctx.events().refused?.(link, reason);
    link.close();
  }

  /** What a device let in says, but its hello, its welcome and its bye. */
  private async fromOneIn(link: PeerLink, m: ControlMessage): Promise<void> {
    // Out of the workspace since it was let in, and being let go of: only its asking for the records it lacks
    // answered, so it learns it is out (answerWant: never the secret); nothing else it says is taken.
    if (this.ctx.isOut(link.key) && m.type !== 'want') return;
    if (m.type === 'refs') {
      // Passed over where it said newer before (1000 A6: a hello made before its refs moved, come after).
      if (!link.takeRefs(m)) return;
      if (link.heads) this.ctx.saying.wakes.refs(link.key, link.heads);
      this.ctx.events().refs?.(link);
    }
    else if (m.type === 'room') this.ctx.events().room?.(link, m);
    else if (m.type === 'work' || m.type === 'worked' || m.type === 'work-stop' || m.type === 'work-unwanted') {
      // Work asked of this device, or answered (0368): only between devices of this workspace, let in.
      if (link.hello?.workspace === this.ctx.ws().id) this.ctx.events().work?.(link, m);
    }
    else if (m.type === 'yours' || m.type === 'yours-answer') {
      // A server device asking a computer of its person's for their workspaces, or answered (0467): only between devices of this workspace (your settings'), let in.
      if (link.hello?.workspace === this.ctx.ws().id) this.ctx.events().yours?.(link, m);
    }
    else if (m.type === 'data') {
      if (link.hello?.workspace === this.ctx.ws().id) this.ctx.events().data?.(link, m.shelf, m.frame);
    }
    else if (m.type === 'records') {
      if (link.hello?.workspace === this.ctx.ws().id) await this.ctx.takeRecords(link, m.records.slice(0, MAX_RECORDS));
      if (link.hello?.workspace === this.ctx.ws().id && m.unheld) {
        const ids = m.unheld.slice(0, 100);
        const held = new Set((await this.ctx.identity.records()).filter((r) => r.kind === 'policy').map((r) => r.subject));
        if (ids.length) this.ctx.events().unheld?.(link, ids.filter((id) => !held.has(id)));
      }
    }
    else if (m.type === 'ops') {
      if (link.hello?.workspace === this.ctx.ws().id) await this.ctx.gossiping.asked(link, { ops: m.ids.slice(0, 100) });
    }
    else if (m.type === 'want') {
      if (link.hello?.workspace === this.ctx.ws().id) await this.ctx.gossiping.asked(link, { want: { have: m.have.slice(0, MAX_HAVE), reply: m.reply === true } });
    }
    else if (m.type === 'also') {
      this.ctx.tunnels.heardAlso(link, m.entries);
    }
    else if (m.type === 'health') {
      // Only a server's word (0121), and where its web side is (0268): serverWord.ts.
      await this.ctx.serverWord.health(link, m);
    }
    else if (m.type === 'space-keys') {
      if (link.hello?.workspace === this.ctx.ws().id) await this.ctx.spaceKeys.take(link, m);
    }
    else if (m.type === 'pack-logs') {
      if (link.hello?.workspace === this.ctx.ws().id) await this.ctx.sealedPacks.take(link, m);
    }
    else if (m.type === 'secret') {
      // The workspace's secret, handed by a device in (0916): taken where the counted removal carries it and this device
      // could not open it there (hearing.ts, node.ts handSecret).
      if (link.hello?.workspace === this.ctx.ws().id && !this.ctx.isOut(link.key) && (await this.ctx.identity.handedSecret(m.secret))) {
        this.ctx.log(`peers: ${link.remote ?? `${link.key.slice(0, 8)}…`} handed this device the workspace's secret made anew`);
        await this.ctx.secretChanged();
      }
    }
    else if (m.type === 'present') {
      link.present = new Set(m.keys);
      await this.ctx.reach();
      if (!link.closed) this.ctx.events().shown?.(link);
    }
  }
}
