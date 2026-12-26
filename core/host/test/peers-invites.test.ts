// Invite links, and what a device says to whoever connects (0136; peers-setup.ts, 0684).
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { decodeLink, holderProofFor, linkProofFor, withoutSecret } from '../src/peers/invite.js';
import { MIN_PROTOCOL, PROTOCOL, PeerLink, type ControlMessage } from '../src/peers/link.js';
import { belongsFor } from '../src/peers/topics.js';
import { type RecordParts } from '../src/peers/gossip.js';
import { dialTcp } from '../src/peers/tcp.js';
import type { SwarmConnection } from 'hyperswarm';
import { repositoryAt } from '../src/repositoryAt.js';
import { failedJoins } from '../src/peers/joinReport.js';
import { LET_IN_AGAIN } from '../src/peers/inviting.js';
import { LinkLife } from '../src/peers/linkState.js';
import { NOTES, SLOW, api, dirs, file, git, hosts, inviteFrom, joinWorkspace, people, personFor, repo, signingKeyFor, signingKeys, start, testnet, until } from './peers-setup.js';

/** A device's link as its messages are handed to a node here, on no connection: what the node says to it kept in `said`. */
class StandIn extends LinkLife {
  belongs = false;
  proved = false;
  readonly said = Promise.resolve();
  hello: { workspace: string } | null = null;
  readonly present = new Set<string>();

  constructor(readonly key: string, private readonly told: ControlMessage[]) {
    super();
  }

  send(m: ControlMessage): void {
    if (!this.closed) this.told.push(m);
  }

  queue(fn: () => Promise<void>): void {
    void fn();
  }

  takeRefs(): boolean {
    return true;
  }

  close(): void {
    this.ended();
  }
}

describe('invite links', () => {
  async function joinBy(link: string, name: string, timeoutMs = 20_000 * SLOW): Promise<string> {
    const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${name}-`));
    dirs.push(parent);
    const dir = join(parent, 'notes');
    await joinWorkspace({ dir, invitation: link, name, bootstrap: testnet.bootstrap as never, timeoutMs, log: process.env.PEER_LOG ? (m) => console.log(`[join ${name}] ${m}`) : undefined });
    git(dir, 'config', 'user.name', name);
    git(dir, 'config', 'user.email', `${name}@example.org`);
    return dir;
  }

  it('for anyone: let several people join as full devices, through an admin’s device, with the one that made it away (0711)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    // Used once while Ada's device is there…
    const dirB = await joinBy(link, 'bee');
    expect(file(dirB)).toBe(NOTES);
    const b = await start(dirB);
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.name === 'bee' && d.online), 15_000, 'bee paired');
    // Bo made an admin, who could have made the link (0711: a member's device leaves letting people in to them).
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    // …and again with it gone: Bo's device lets the next one in.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const dirC = await joinBy(link, 'cee');
    expect(file(dirC)).toBe(NOTES);
    const c = await start(dirC);
    // A full device: its work reaches the others, and theirs reaches it. Not bee at first, which let it in by a link it
    // did not make (0670): held back on cee until another device shows it in still.
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-cee.md', content: '# Cee\n' }) });
    // Ada's device, back, takes cee in too (cee shows its link; bee vouches for it).
    const a2 = await start(dirA);
    await until(() => git(dirA, 'remote').split('\n').includes('cee'), 20_000, 'Ada’s device pairs with cee');
    await until(() => { try { return readFileSync(join(dirA, 'from-cee.md'), 'utf8') === '# Cee\n'; } catch { return false; } }, 20_000, 'cee’s work on Ada’s device');
    // Ada's device shows bee in: bee no longer held back, and cee's work reaches it too.
    await until(() => { try { return readFileSync(join(dirB, 'from-cee.md'), 'utf8') === '# Cee\n'; } catch { return false; } }, 20_000, 'cee’s work on bee');
    void b;
    void a2;
  });

  it('let a device join only through one the link’s maker vouches for, not through anyone who knows the workspace’s secret', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const l = decodeLink(link);
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    // Mallory has the workspace's secret (an old link, say) and a copy, and a device that takes the link.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-m-'));
    dirs.push(parent);
    const dirM = join(parent, 'notes');
    execFileSync('git', ['clone', '-q', dirA, dirM]);
    const mallory = new Identity(repositoryAt(dirM), join(dirM, '.git', 'kuraa'));
    await mallory.adopt({ id: l.workspace.id, secret: git(dirA, 'config', 'kuraa.secret'), forkedFrom: null });
    await mallory.addRemote(l.issuer.key, l.issuer.name);
    await start(dirM);
    // The device joining hears from her, but does not join through her.
    await expect(joinBy(link, 'late', 6000)).rejects.toThrow('No device was online to let you in');
  });

  it('for one person: let one device in, then no one else, wherever they try', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await inviteFrom(a);
    expect(decodeLink(link).once).toBe(true);
    const dirB = await joinBy(link, 'bee');
    const b = await start(dirB);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee paired');
    expect((await a.host.peers!.links()).map((l) => l.state)).toEqual(['used']);
    // Used up on every device: Bo's device learns it too, and lets no one else in by it, saying why (its topic still
    // announced a while: 0677).
    await until(async () => (await b.host.peers!.node.identity.revokedLinks()).includes(decodeLink(link).id), 15_000, 'Bo’s device learns it was used');
    await expect(joinBy(link, 'late', 20_000)).rejects.toThrow('Could not join: the link was used, or revoked');
  });

  // The audit of 25 December: a join stopped midway (the app closed, the phone put away) left its folder half made and
  // the link used, so the same person, asking again, was told "the link was used, or revoked", for good.
  it('for one person: let the one it was used by in again, into a new folder, and still no one else (1037)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await inviteFrom(a);
    const dirB = await joinBy(link, 'bee');
    await until(async () => (await a.host.peers!.links()).map((l) => l.state).join() === 'used', 15_000, 'the link used');
    // Bo's join stopped there: its folder never opened again. The same person, the same key, a new folder.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-bee-again-'));
    dirs.push(parent);
    const again = join(parent, 'notes');
    people.set(again, await personFor(dirB));
    signingKeys.set(again, signingKeyFor(dirB));
    await joinWorkspace({ dir: again, invitation: link, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const b = await start(again);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'Bo’s new folder paired');
    expect((await a.host.peers!.people()).people.filter((p) => p.name === 'Bo')).toHaveLength(1);
    // Anyone else by it: as before.
    await expect(joinBy(link, 'late', 20_000)).rejects.toThrow('Could not join: the link was used, or revoked');
    // Revoked on purpose, not the one it was used by either.
    await a.host.peers!.revokeLink(decodeLink(link).id);
    const third = join(mkdtempSync(join(tmpdir(), 'kuraa-peer-bee-third-')), 'notes');
    dirs.push(third);
    people.set(third, await personFor(dirB));
    signingKeys.set(third, signingKeyFor(dirB));
    await expect(joinWorkspace({ dir: third, invitation: link, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 })).rejects.toThrow('the link was');
  });

  // The audit of 2026-12: a device joining whose connection was replaced while it was let in had its link for one person
  // used up, and was let in on the next one silently: it waited for a welcome that never came, then could not join again.
  // 0615: a welcome held every record in one message, and one over 16 MiB (some 25,000 records) closed the link it went
  // on, so a workspace past that could no longer be joined. Here, one record a message (two after the welcome): the
  // welcome's alone do not show the device welcoming to be in, so the device joining takes them all together.
  it('welcome a device joining with the records in parts, taken together', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const node = a.host.peers!.node;
    (node as unknown as { gossiping: { parts: RecordParts } }).gossiping.parts = { most: 2, bytes: 1024 * 1024, welcome: 1 };
    const link = await inviteFrom(a);
    const sent = vi.spyOn(PeerLink.prototype, 'send');
    onTestFinished(() => sent.mockRestore());
    const dir = await joinBy(link, 'bee');
    expect(file(dir)).toBe(NOTES);
    const at = sent.mock.calls.findIndex(([m]) => m.type === 'welcome');
    const welcome = sent.mock.calls[at]![0] as Extract<ControlMessage, { type: 'welcome' }>;
    expect(welcome.records).toHaveLength(1);
    expect(welcome.parts).toBeGreaterThan(1);
    // Its parts: the records messages sent on its link right after it.
    const parts = sent.mock.calls.map(([m], i) => ({ m, on: sent.mock.contexts[i] })).slice(at + 1).filter((x) => x.on === sent.mock.contexts[at]).slice(0, welcome.parts);
    expect(parts.map((x) => x.m.type)).toEqual(Array(welcome.parts).fill('records'));
    const ws = (await node.identity.workspace())!.id;
    expect((await node.identity.devicesIn(welcome.records, ws)).has(node.myKey)).toBe(false);
    // All the device welcoming held, held by the one that joined.
    // Or a later one of what a device says of itself (its `ack`, made again as it took the join): only the latest is kept.
    const kept = JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'records.json'), 'utf8')) as { sig: string; kind: string; by: string }[];
    const held = new Set([...kept.map((r) => r.sig), ...kept.filter((r) => r.kind === 'ack').map((r) => `ack:${r.by}`)]);
    const welcomed = [welcome, ...parts.map((x) => x.m)].flatMap((m) => (m as { records: { sig: string; kind: string; by: string }[] }).records);
    expect(welcomed.length).toBeGreaterThan(3);
    expect(welcomed.filter((r) => !held.has(r.sig) && !(r.kind === 'ack' && held.has(`ack:${r.by}`)))).toEqual([]);
  });

  it('for one person: welcome a device joining on the connection it has, its first gone while it was let in', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    // Only what it is told is looked at here: the app's part (fetching, rooms) is not.
    node.events = {};
    const ticket = await inviteFrom(a);
    const l = decodeLink(ticket);
    const signing = crypto.keyPair();
    const signer = signing.publicKey.toString('hex');
    const key = crypto.keyPair().publicKey.toString('hex');
    const hello = { type: 'hello', workspace: l.workspace.id, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'joiner', link: withoutSecret(ticket), signer, linkProof: linkProofFor(l, signer)!, holderProof: holderProofFor(l, signing, key)! } as ControlMessage;
    const connection = () => {
      const said: ControlMessage[] = [];
      const link = new StandIn(key, said);
      return { link, said, message: (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m) };
    };
    // Its hello taken, and its connection gone at once.
    const first = connection();
    const heard = first.message(hello);
    first.link.close();
    await heard;
    expect(first.link.accepted).toBe(false);
    // On the one it has now: welcomed.
    const second = connection();
    await second.message(hello);
    expect(second.said.map((m) => m.type)).toContain('welcome');
    expect(second.link.accepted).toBe(true);
    // Gone again once let in, before its join came: welcomed again on the next.
    second.link.close();
    const third = connection();
    await third.message(hello);
    expect(third.said.map((m) => m.type)).toContain('welcome');
    expect(third.said.map((m) => m.type)).not.toContain('bye');
  });

  // 0654: a joining device shows the link's key's word for its signing key to whomever it reaches on the link's topic
  // (a device removed, a stranger announcing there). Shown again from a key of another's, it lets no one in: the
  // signing key's own word names the device it joins from. Nor is a hello without that word (an older Kuraa's) taken.
  it('for one person: let no one in by a joining device’s proof shown again from another device', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    node.events = {};
    const ticket = await inviteFrom(a);
    const l = decodeLink(ticket);
    const signing = crypto.keyPair();
    const signer = signing.publicKey.toString('hex');
    const joiner = crypto.keyPair().publicKey.toString('hex');
    const hello = { type: 'hello', workspace: l.workspace.id, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'joiner', link: withoutSecret(ticket), signer, linkProof: linkProofFor(l, signer)!, holderProof: holderProofFor(l, signing, joiner)! } as ControlMessage;
    const connection = (key: string) => {
      const said: ControlMessage[] = [];
      const link = new StandIn(key, said);
      return { link, said, message: (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m) };
    };
    // The same hello from another device: turned away, nothing given, and the link for one person not used up.
    const thief = connection(crypto.keyPair().publicKey.toString('hex'));
    await thief.message(hello);
    expect(thief.said.map((m) => m.type)).not.toContain('welcome');
    expect(thief.said.map((m) => m.type)).toContain('bye');
    expect(thief.link.accepted).toBe(false);
    // Without the signing key's word (none since 0654 lacks it, 0754): turned away, as one shown the link.
    const { holderProof: _, ...older } = hello as Extract<ControlMessage, { type: 'hello' }>;
    const old = connection(crypto.keyPair().publicKey.toString('hex'));
    await old.message(older as ControlMessage);
    expect(old.said.find((m) => m.type === 'bye')).toMatchObject({ reason: expect.stringContaining('did not show it holds the link') });
    expect(old.link.accepted).toBe(false);
    // The device it was made for: welcomed, the link still there for it.
    const own = connection(joiner);
    await own.message(hello);
    expect(own.said.map((m) => m.type)).toContain('welcome');
    expect(own.link.accepted).toBe(true);
  });

  // 1000 A7: the link for one person was used up before the policy said who was let in by it, and that saying failing
  // (a policy operation held back, the signer gone) was only logged: the device was welcomed, its join counted for no
  // one, and the link was spent. Now said in the policy first: failing, nothing is used up, the device is told to ask
  // again, and its next try lets it in.
  it('for one person: a device that could not be said let in is told to ask again, the link not used up, and let in at its next try', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    node.events = {};
    const ticket = await inviteFrom(a);
    const l = decodeLink(ticket);
    const signing = crypto.keyPair();
    const signer = signing.publicKey.toString('hex');
    const key = crypto.keyPair().publicKey.toString('hex');
    const hello = { type: 'hello', workspace: l.workspace.id, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name: 'joiner', link: withoutSecret(ticket), signer, linkProof: linkProofFor(l, signer)!, holderProof: holderProofFor(l, signing, key)! } as ControlMessage;
    const connection = () => {
      const said: ControlMessage[] = [];
      const link = new StandIn(key, said);
      return { link, said, message: (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m) };
    };
    const admit = vi.spyOn(node.identity, 'admit').mockRejectedValueOnce(new Error('held back'));
    onTestFinished(() => admit.mockRestore());
    const first = connection();
    await first.message(hello);
    expect(first.said.map((m) => m.type)).not.toContain('welcome');
    expect(first.said.find((m) => m.type === 'bye')).toMatchObject({ reason: expect.stringContaining(LET_IN_AGAIN) });
    expect(first.link.accepted).toBe(false);
    expect((await a.host.peers!.links()).map((x) => x.state)).not.toContain('used');
    expect((node as unknown as { membership: { admission: { letIn: Map<string, unknown> } } }).membership.admission.letIn.has(key)).toBe(false);
    // Its next try: let in, said in the policy, and the link used up.
    const second = connection();
    await second.message(hello);
    expect(second.said.map((m) => m.type)).toContain('welcome');
    expect(second.link.accepted).toBe(true);
    expect(await node.identity.letInBy(l.id, signer)).toBe(true);
    expect((await a.host.peers!.links()).map((x) => x.state)).toEqual(['used']);
  });

  it('for one person: a join whose first try could not be said let in goes on, and is let in as it connects again', async () => {
    const a = await start(repo());
    const admit = vi.spyOn(a.host.peers!.node.identity, 'admit').mockRejectedValueOnce(new Error('held back'));
    onTestFinished(() => admit.mockRestore());
    const link = await inviteFrom(a);
    const dir = await joinBy(link, 'bee', 40_000 * SLOW);
    expect(file(dir)).toBe(NOTES);
    expect(admit).toHaveBeenCalledTimes(2);
    expect((await a.host.peers!.links()).map((x) => x.state)).toEqual(['used']);
  });

  it('a join that fails says in its log what it tried and how each ended, and keeps it for a report (0996)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    await a.host.peers!.revokeLink(decodeLink(link).id);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-late-'));
    dirs.push(parent);
    const said: string[] = [];
    await expect(joinWorkspace({ dir: join(parent, 'notes'), invitation: link, name: 'late', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, log: (m) => said.push(m) })).rejects.toThrow('Could not join: the link was revoked');
    const report = said.find((m) => m.startsWith('join report: '));
    expect(report).toBeDefined();
    const lines = report!.split('\n');
    expect(lines[0]).toMatch(/^join report: failed: Could not join: the link was revoked, after \d+\.\d s$/);
    // Ada's device reached, and what it said.
    const ada = a.host.peers!.node.myKey.slice(0, 8);
    expect(lines.some((l) => new RegExp(`^ +\\d+\\.\\d s {2}(DHT|local network|TCP) to .*${ada}…`).test(l))).toBe(true);
    expect(lines.some((l) => new RegExp(`^ +\\d+\\.\\d s {2}${ada}… connected`).test(l))).toBe(true);
    expect(lines.some((l) => / turned it away: .*revoked/.test(l))).toBe(true);
    // How this computer stands on the network, last.
    expect(lines.at(-1)).toMatch(/^ {2}This computer/);
    expect(failedJoins().at(-1)).toBe(report);
  });

  it('stop working once revoked (on every device) or expired, whichever admin made them', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const dirB = await joinBy(link, 'bee');
    const b = await start(dirB);
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.online), 15_000, 'bee paired');
    // Revoked on Ada's device: Bo's device learns it, and no one gets in by it, there or here.
    const { id } = decodeLink(link);
    await a.host.peers!.revokeLink(id);
    await until(() => { try { return git(dirB, 'config', '--get-all', 'kuraa.revokedlinks') === id; } catch { return false; } }, 15_000, 'Bo’s device learns of the revocation');
    expect((await a.host.peers!.links()).map((l) => l.state)).toEqual(['revoked']);
    await expect(joinBy(link, 'late', 20_000)).rejects.toThrow('Could not join: the link was revoked');
    // Expired: refused before looking.
    const expired = await a.host.peers!.inviteLink({ hours: -1, once: false });
    await expect(joinBy(expired, 'later', 4000)).rejects.toThrow('This invite link has expired');
    // A link another admin made lets people in like any other.
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const fromBo = await b.host.peers!.inviteLink({ hours: 24, once: false });
    expect(file(await joinBy(fromBo, 'welcome'))).toBe(NOTES);
  });
});

// 0136: a device's first hello, sent before it hears anything, gave whoever connected its name, and to one it did not
// know its person's name and identity and every policy operation its key signed. Anyone who knows a device's key can
// connect: it is in clear on the local network, seen by DHT nodes, known to whoever was a member once.
describe('what a device says to whoever connects', () => {
  const freePort = () => new Promise<number>((resolve) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });

  // 0674: and its workspace's ID, which never changes: whoever saw the keys of its devices could tie them together.
  it('tells one that knows only its key nothing of who it is or which workspace, nor more for a code made up to show it knows the secret', async () => {
    const port = await freePort();
    const dirA = repo();
    const a = await start(dirA, { net: { peerPort: port, publicAddress: '127.0.0.1' } });
    const ada = await personFor(dirA);
    const { device } = await a.host.peers!.status();
    const ws = (await a.host.peers!.node.identity.workspace())!.id;
    // A stranger dials Ada's device by its key, as anyone who has seen it can.
    const said: ControlMessage[] = [];
    const link = new PeerLink(dialTcp('127.0.0.1', port, device.key, crypto.keyPair()) as unknown as SwarmConnection, () => undefined);
    link.onMessage((m) => said.push(m));
    await until(() => said.some((m) => m.type === 'hello'), 10_000, 'Ada’s device’s hello');
    const hello = said.find((m) => m.type === 'hello') as Extract<ControlMessage, { type: 'hello' }>;
    expect(hello.workspace).toBe('');
    expect(hello.digest).toBe('');
    for (const k of ['forkedFrom', 'name', 'version', 'proof', 'heads', 'spaces', 'data', 'tcp', 'dht', 'relay', 'relays', 'link', 'signer']) expect(hello).not.toHaveProperty(k);
    // A code it made up, and no proof: turned away, told nothing more.
    link.send({ type: 'hello', workspace: ws, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, belongs: crypto.randomBytes(32).toString('hex'), name: 'eve' });
    await until(() => said.some((m) => m.type === 'bye'), 10_000, 'the stranger turned away');
    expect(said.filter((m) => m.type === 'hello')).toHaveLength(1);
    const all = JSON.stringify(said);
    for (const s of [ws, ada.id, ada.publicKey.toString('hex'), 'Ada', device.name]) expect(all).not.toContain(s);
    link.close();
    // Nor is it told whether the workspace is held here, asked by its tag on a connection (1037, sixth decision): a
    // key never in it, showing nothing, a made-up code or a link no member signed, is not answered; this device is.
    const eve = crypto.keyPair().publicKey.toString('hex');
    const node = a.host.peers!.node;
    expect(await node.mayAsk(eve, undefined)).toBe(false);
    expect(await node.mayAsk(eve, { belongs: crypto.randomBytes(32).toString('hex'), link: 'kuraa-invite:nothing', signer: eve })).toBe(false);
    expect(await node.mayAsk(eve, { belongs: belongsFor(git(dirA, 'config', 'kuraa.secret'), eve, device.key) })).toBe(true);
  });

  it('lets in a device of someone given a place, whose records it has not had, by what that one shows once it has shown it knows the secret', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    // Ada gives Bo a place; Bo's device has the workspace as Ada's had it (copied, secret and all), and a key of its own.
    const bo = await personFor(dirB, 'Bo');
    await a.host.peers!.setRole(bo.id, 'member');
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    cpSync(dirA, dirB, { recursive: true });
    rmSync(join(dirB, '.git', 'kuraa', 'device.json'));
    git(dirB, 'config', 'kuraa.devicename', 'bee');
    const again = await start(dirA);
    const b = await start(dirB);
    const boKey = (await b.host.peers!.status()).device.key;
    // Bo's device knows Ada's, which does not know it: Ada's says so, with a code from the secret; Bo's answers with
    // what shows it is in, and is let in by it.
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.key === boKey && d.online), 30_000, 'Bo’s device online on Ada’s');
    await until(async () => (await again.host.peers!.people()).people.some((p) => p.name === 'Bo'), 15_000, 'Bo a person of the workspace on Ada’s device');
    await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => existsSync(join(dirA, 'from-bo.md')), 20_000, 'Bo’s file on Ada’s device');
  }, 90_000);

  // The audit of 2026-12: each hello a stranger sent in the moment before its link closed was heard, and each turned
  // away again (tens of thousands of them, as fast as they came).
  it('hears one hello from a device turned away, however many it sends', async () => {
    const port = await freePort();
    const a = await start(repo(), { net: { peerPort: port, publicAddress: '127.0.0.1' } });
    const { device } = await a.host.peers!.status();
    const said: ControlMessage[] = [];
    const link = new PeerLink(dialTcp('127.0.0.1', port, device.key, crypto.keyPair()) as unknown as SwarmConnection, () => undefined);
    link.onMessage((m) => said.push(m));
    await until(() => said.some((m) => m.type === 'hello'), 10_000, 'Ada’s device’s hello');
    const hello = { type: 'hello', workspace: 'ff'.repeat(16), forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL } as ControlMessage;
    for (let i = 0; i < 20_000; i++) link.send(hello);
    await until(() => link.closed, 10_000, 'the stranger let go of');
    expect(said.filter((m) => m.type === 'bye')).toHaveLength(1);
  });

  // 1032: the device turning another away said nothing in its own log, and only it knows why.
  it('says in its log which device it turned away and why: once for each reason, and so many an hour', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    node.events = {};
    const logged: string[] = [];
    (node as unknown as { o: { log(m: string): void } }).o.log = (m) => void logged.push(m);
    const lines = () => logged.filter((m) => m.startsWith('peers: turned '));
    const met = async (key: string, name: string, workspace: string) => {
      const link = new StandIn(key, []);
      await (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, { type: 'hello', workspace, forkedFrom: null, merges: '', digest: '', protocol: PROTOCOL, minProtocol: MIN_PROTOCOL, name } as ControlMessage);
      return link;
    };
    const ws = (await node.identity.workspace())!.id;
    const key = 'c'.repeat(64);
    const link = await met(key, 'server\nforged', ws);
    // Not one lost, to be looked for at once.
    expect(link.refused).toBe(true);
    await met(key, 'server\nforged', ws);
    expect(lines()).toEqual(['peers: turned server forged (cccccccc…) away: not in this workspace']);
    await met(key, 'server\nforged', 'ff'.repeat(16));
    expect(lines()).toHaveLength(2);
    for (let i = 0; i < 40; i++) await met(crypto.randomBytes(32).toString('hex'), 'stranger', ws);
    expect(lines()).toHaveLength(20);
  });

  // The audit of 2026-12: a want saying it holds nothing was answered with every record, each time it was sent.
  it('answers a device asking for records again and again a few times at once, then the rest together, once', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    const ws = (await node.identity.workspace())!.id;
    const sent: ControlMessage[] = [];
    const link = new StandIn('b'.repeat(64), sent);
    link.hello = { workspace: ws };
    link.letIn();
    const message = (m: ControlMessage) => (node as unknown as { message(l: unknown, m: ControlMessage): Promise<void> }).message(link, m);
    const records = () => sent.filter((m) => m.type === 'records').length;
    await Promise.all(Array.from({ length: 50 }, () => message({ type: 'want', have: [] })));
    expect(records()).toBe(8);
    expect((sent.find((m) => m.type === 'records') as { records: unknown[] }).records.length).toBeGreaterThan(0);
    // What it asked meanwhile, answered once, in a moment.
    await until(() => records() === 9, 5000, 'the rest answered');
    await new Promise((r) => setTimeout(r, 1500));
    expect(records()).toBe(9);
  });
});
