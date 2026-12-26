// A link's life as a state (1000 S2): what it goes through, what is taken of what the other end says in each, and the
// two places that stepped outside the link's queue: a joining node going on as the workspace's device (becomeMember),
// and work going on for a link closed meanwhile.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { duplexPair } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SwarmConnection } from 'hyperswarm';
import { Inbox, type InboxContext } from '../src/peers/inbox.js';
import { LinkLife, type LinkState } from '../src/peers/linkState.js';
import { MIN_PROTOCOL, PROTOCOL, type ControlMessage, type PeerLink } from '../src/peers/link.js';
import { PeerNode } from '../src/peers/node.js';
import type { NodeEvents } from '../src/peers/nodeTypes.js';
import { personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { repositoryAt } from '../src/repositoryAt.js';

const dirs: string[] = [];
const nodes: PeerNode[] = [];
afterEach(async () => {
  for (const n of nodes.splice(0)) await n.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  vi.restoreAllMocks();
});

/** What the tests reach of a node besides what it gives. */
interface Inside {
  o: { joining?: boolean; ticket?: string };
  linkUp(conn: SwarmConnection, key: string, letGo: () => void, tag: string): void;
  tags(key: string): string[];
  gossiping: { asked(link: PeerLink, ask: unknown): Promise<void> };
}
const inside = (node: PeerNode) => node as unknown as Inside;

const BEE = 'b'.repeat(64);

/** A node in a workspace of its own, on a network that reaches no one, and what it is told of its links, in order. */
async function started() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-link-state-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '--allow-empty', '-m', 'Base'], { cwd: dir });
  const git = repositoryAt(dir);
  const node = new PeerNode({ dir, git, stateDir: join(dir, '.git', 'kuraa'), branch: async () => 'main', keys: new PersonKeys(personFile()), log: () => undefined, bootstrap: ['192.0.2.1:49737'], lan: false, offerRelay: false });
  nodes.push(node);
  await node.start(true);
  const told: string[] = [];
  const events: NodeEvents = { accepted: (l) => void told.push(`accepted ${l.key.slice(0, 1)}`), closed: (l) => void told.push(`closed ${l.key.slice(0, 1)}`) };
  return { node, told, events, member: { git, branch: async () => 'main', log: () => undefined, keys: new PersonKeys(personFile()) } };
}

/** A connection from a device, its link here, and what it says handed to it as it comes, in the link's turn. */
function connect(node: PeerNode, key = BEE) {
  const [here] = duplexPair();
  // As whoever shares the connection out makes it (asking.ts): on this workspace's tag, the connection closed once the link lets go of it.
  inside(node).linkUp(Object.assign(here, { remotePublicKey: Buffer.from(key, 'hex'), publicKey: Buffer.from(node.myKey, 'hex') }) as unknown as SwarmConnection, key, () => here.destroy(), inside(node).tags(key)[0]!);
  const link = node.links.get(key)!;
  const says = (m: Record<string, unknown>) => (link as unknown as { deliver(m: unknown): void }).deliver(m);
  /** All it said so far taken. */
  const taken = () => new Promise<void>((done) => link.queue(async () => done()));
  return { link, says, taken };
}

const hello = (node: PeerNode): ControlMessage => ({ type: 'hello', workspace: node.ws.id, forkedFrom: null, merges: '', digest: '', heads: {}, protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'bee' }) as ControlMessage;

/** The device a member, as the records say: read slowly, as records are, so that what runs beside it can. */
function memberFrom(node: PeerNode, key = BEE) {
  vi.spyOn(node.identity, 'members').mockImplementation(async () => {
    await new Promise((r) => setTimeout(r, 20));
    return [{ key, name: 'bee' }];
  });
}

describe('a joining node going on as the workspace’s device', () => {
  it('hears a hello kept while it joined in the link’s turn, not beside another hello: let in once', async () => {
    const { node, told, events, member } = await started();
    Object.assign(inside(node).o, { joining: true, ticket: 'a link' });
    const { link, says, taken } = connect(node);
    says(hello(node) as never);
    await taken();
    expect(link.accepted).toBe(false);
    expect(link.hello).not.toBeNull();
    memberFrom(node);
    // Its hello again (its branches moved, say), come as the node goes on: heard beside the one kept, each saw the
    // device not let in yet, and each let it in.
    vi.spyOn(node, 'membersChanged').mockImplementationOnce(async () => says(hello(node) as never));
    await node.becomeMember(member, events);
    await taken();
    expect(link.accepted).toBe(true);
    expect(told).toEqual(['accepted b']);
  });

  it('tells of a device let in as it goes on once, not again with those let in before', async () => {
    const { node, told, events, member } = await started();
    Object.assign(inside(node).o, { joining: true, ticket: 'a link' });
    const { link, says, taken } = connect(node);
    memberFrom(node);
    vi.spyOn(node, 'membersChanged').mockImplementationOnce(async () => {
      says(hello(node) as never);
      await taken();
    });
    await node.becomeMember(member, events);
    await taken();
    expect(link.accepted).toBe(true);
    expect(told).toEqual(['accepted b']);
  });
});

describe('a link closed while what the other end said is being taken', () => {
  it('is not told let in after it was told closed', async () => {
    const { node, told, events } = await started();
    node.events = events;
    memberFrom(node);
    const { link, says } = connect(node);
    const asked = vi.spyOn(inside(node).gossiping, 'asked').mockImplementationOnce(async () => link.close());
    says(hello(node) as never);
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 200));
    expect(told).toEqual(['closed b']);
  });

  it('is let in by nothing, nor welcomed, where it closed before', async () => {
    const { node, told, events } = await started();
    node.events = events;
    memberFrom(node);
    const { link, says } = connect(node);
    const asked = vi.spyOn(inside(node).gossiping, 'asked');
    says(hello(node) as never);
    // Its hello under way: the members being read.
    await vi.waitFor(() => expect(node.identity.members).toHaveBeenCalled());
    link.close();
    await new Promise((r) => setTimeout(r, 200));
    expect(link.accepted).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    expect(told).toEqual([]);
  });
});

describe('where a link stands', () => {
  class Life extends LinkLife {
    end = () => this.ended();
  }

  it('is in only once let in, and stays what it was once told to go or closed', () => {
    const l = new Life();
    expect([l.state.at, l.accepted, l.closed]).toEqual(['connecting', false, false]);
    l.awaits('joining');
    expect([l.state.at, l.accepted]).toEqual(['joining', false]);
    // Heard again as the workspace's device: its proof waited for now.
    l.awaits('proving');
    expect(l.state.at).toBe('proving');
    expect(l.letIn()).toBe(true);
    // In: nothing puts it back to waiting.
    l.awaits('proving');
    expect([l.state.at, l.accepted]).toEqual(['in', true]);
    l.turnedAway();
    expect([l.state.at, l.accepted, l.closed]).toEqual(['turned-away', true, false]);
    expect(l.end()).toBe(true);
    expect([l.state.at, l.accepted, l.closed]).toEqual(['closed', true, true]);
    expect(l.end()).toBe(false);
  });

  it('is not let in once told to go, nor once closed', () => {
    const gone = new Life();
    gone.turnedAway();
    expect([gone.letIn(), gone.state.at, gone.accepted]).toEqual([false, 'turned-away', false]);
    gone.end();
    gone.turnedAway();
    expect([gone.letIn(), gone.state.at, gone.accepted]).toEqual([false, 'closed', false]);
  });
});

describe('what is taken of what a link says', () => {
  /** Which kinds were handed on, from a link standing at `at`. */
  async function taken(at: LinkState['at'], kinds: ControlMessage['type'][]) {
    const handed: string[] = [];
    const events = new Proxy({}, { get: (_, name) => () => void handed.push(String(name)) });
    const inbox = new Inbox({
      hearing: { take: async () => void handed.push('hello') },
      welcomes: { take: async (_: unknown, m: ControlMessage) => m.type === 'welcome' && !!handed.push('welcome') },
      saying: { wakes: { refs: () => undefined } },
      isOut: () => false,
      joining: () => false,
      ws: () => ({ id: 'w' }),
      log: () => undefined,
      events: () => events,
    } as unknown as InboxContext);
    for (const type of kinds) {
      const link = Object.assign(new (class extends LinkLife { close() { this.ended(); } })(), { said: Promise.resolve(), key: BEE, hello: { workspace: 'w' }, takeRefs: () => true });
      if (at === 'joining' || at === 'proving') link.awaits(at);
      else if (at === 'in') link.letIn();
      else if (at === 'turned-away') link.turnedAway();
      else if (at === 'closed') link.close();
      await inbox.take(link as unknown as PeerLink, { type, reason: 'no' } as unknown as ControlMessage);
    }
    return handed;
  }

  it.each([
    ['connecting', ['hello', 'refused']],
    ['joining', ['hello', 'welcome', 'refused']],
    ['proving', ['hello', 'refused']],
    ['in', ['hello', 'welcome', 'refs', 'work', 'refused']],
    ['turned-away', ['refused']],
    // Closed as this device's own hello was being made: what its hello says of itself, and why it went.
    ['closed', ['hello', 'refused']],
  ] as const)('%s: %j', async (at, handed) => {
    expect(await taken(at, ['hello', 'welcome', 'refs', 'work', 'bye'])).toEqual(handed);
  });
});
