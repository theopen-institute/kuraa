// What the review of the policy for 0.36.3 found, mended (1012), read as every device reads its records: a handover stands
// after its giver moves their identity, and after they recover it; a former owner's
// longer chain with the same handover in it leaves the workspace the new owner's, who undoes what it let in; a link granted by a key its
// person revoked lets no one in, whoever admits by it; and a genesis pinned and not held is not the same as no policy.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { checkpointMessage, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, move, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { handoverMessage, makeOp, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import { policyRead, recordOrder } from '../src/peers/policyOrder.js';
import { stateSaid } from './policyOrderOf.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import { joinOp } from './policyOf.js';
import { causeOf, clashWords, type Refusals } from '../src/peers/clashes.js';
import { policyEntry } from '../src/peers/records.js';
import { logKey, logStateOf } from '../src/peers/log.js';

/**
 * A handover by its giver's identity's own act (0979): to `who` (or, with `link`, whoever joins by it), the `n`th of the
 * workspace's, signed by `by`'s identity key for the operation `d`'s signing key makes.
 */
const handedBy = (genesis: string, by: Person, who: Person, d: Device, n = 1, link?: string): PolicyOp => ({
  t: 'owner', who: who.id, n, ...(link ? { link } : {}), personKey: hex(by.key),
  given: sign(handoverMessage(WS, genesis, { who: who.id, ...(link ? { link } : {}) }, n, hex(d.signing)), by.key, 'identity'),
});

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; events: KeyEvent[]; recovery: Key }
/** A device: its own key and the key it signs operations with. */
interface Device { device: Key; signing: Key }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
let clock = 1000;
const at = () => ++clock;

function person(): Person {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { id: identityId(icp), key, events: [icp], recovery };
}
const device = (): Device => ({ device: crypto.keyPair(), signing: crypto.keyPair() });
const events = (p: Person, d: Device) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e, at: at() }, d.device));
/** A person's statement for a device's signing key (0702). */
function statement(d: Device, p: Person) {
  const m = vouchMessage(hex(d.signing), p.id, 'X', false, 'cd'.repeat(32));
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(p.key), name: 'X', proof: sign(m, p.key, 'identity'), keyProof: sign(m, d.signing, 'device'), box: 'cd'.repeat(32), at: at() }, d.device);
}
const signs = (d: Device) => signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), at: at() }, d.device);
const who = (p: Person, d: Device) => [...events(p, d), statement(d, p), signs(d)];
const record = (e: PolicyEntry, d: Device) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, at: at() }, d.device);
const member = (p: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: p.id, role: 'member' });

/** A workspace of Ada's as its records, read as every device reads them (recordOrder, its own judge of the chain). */
function workspace() {
  const ada = person();
  const laptop = device();
  const records: MemberRecord[] = [...who(ada, laptop)];
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop.signing);
  records.push(record(genesis, laptop));
  world = { records, pin: genesis.id };
  let tip = genesis.id;
  /** `parents`: made beside the others, after these alone; else after the last. */
  const op = (o: PolicyOp, d: Device, parents?: string[]) => {
    const e = makeOp(WS, o, parents ?? [tip], d.signing);
    if (!parents) tip = e.id;
    records.push(record(e, d));
    return e;
  };
  // As every device reads them.
  const read = () => recordOrder(records, WS, genesis.id);
  const policy = () => policyRead(read(), WS, genesis.id);
  /** The next checkpoint as the order reads it, written by `d`. */
  const settle = (d: Device) => {
    const said = nextCheckpoint(read());
    if (!said) return null;
    const c = checkpoint(said, d);
    records.push(c);
    return c;
  };
  return { ada, laptop, records, genesis, op, read, policy, settle, tip: () => tip };
}

/** The workspace made last (workspace): what a checkpoint made by hand says the state of. */
let world: { records: MemberRecord[]; pin: string } | null = null;

/**
 * A checkpoint by `d`, named and signed by the key it signs with (0940), saying the state the log makes up to its last
 * place (1013): the one given (nextCheckpoint's), or, made by hand, as the records of the workspace made last have it now
 * (what it places must be among them already).
 */
function checkpoint(said: { previous: string | null; placed: string[]; state?: string; full?: string }, d: Device, signing = d.signing): MemberRecord {
  const state = said.state ?? stateSaid(world!.records, WS, world!.pin, said.previous, said.placed);
  const id = checkpointId(said.previous, said.placed, state, said.full);
  return signRecord({ kind: 'checkpoint', workspace: WS, subject: id, placed: said.placed, state, ...(said.full !== undefined ? { full: said.full } : {}), ...(said.previous ? { previous: said.previous } : {}), signer: hex(signing), proof: sign(checkpointMessage(WS, id), signing, 'device'), at: at() }, d.device);
}

/** Ada's identity's revocation of a signing key, passed on by `by`, as having seen `heads` of the policy alone (0708). */
const revocation = (w: ReturnType<typeof workspace>, key: Key, by: Device, heads: string[]) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: w.ada.id, personKey: hex(w.ada.key), proof: sign(revokeKeyMessage(hex(key)), w.ada.key, 'identity'), policyHeads: heads, at: at() }, by.device);


const local = (k: Key) => ({ publicKey: hex(k), sign: async (t: Uint8Array) => crypto.sign(Buffer.from(t), k.secretKey) });
/** `w`'s records as every device reads them. */
const as = (w: ReturnType<typeof workspace>) => {
  const read = recordOrder(w.records, WS, w.genesis.id);
  return { read, policy: policyRead(read, WS, w.genesis.id) };
};

/** Ada's workspace handed to Bo by her identity's own act (0979), placed by her laptop, Bo's device settling after it. */
function handed(settled = true) {
  const w = workspace();
  const bo = person();
  const bos = device();
  w.records.push(...who(bo, bos));
  const grant = w.op(member(bo), w.laptop);
  const first = w.settle(w.laptop)!;
  const handover = w.op(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.laptop);
  if (settled) {
    w.settle(w.laptop);
    w.op(member(person()), bos);
    w.settle(bos);
  }
  expect(w.policy().owner).toBe(bo.id);
  const event = (e: KeyEvent) => w.records.push(signRecord({ kind: 'key-event', workspace: WS, subject: w.ada.id, event: e, at: at() }, w.laptop.device));
  const move_ = async () => event(await move(w.ada.events, local(w.ada.key), local(crypto.keyPair()), [hex(w.laptop.signing)]));
  const recover = (keep: string[]) => event(rotate(w.ada.events, w.ada.recovery, crypto.keyPair(), keep));
  return { w, bo, bos, grant, first, handover, move: move_, recover };
}

describe('a handover, and what its giver’s identity does after (1012)', () => {
  it('stands after they move it to another device, settled or not, on every device', async () => {
    const h = handed();
    await h.move();
    {
      const { read, policy } = as(h.w);
      expect(policy.owner).toBe(h.bo.id);
      expect(read.final).toEqual([h.handover.id]);
      expect(read.chain.length).toBe(3);
    }
    const tail = handed(false);
    await tail.move();
    expect(as(tail.w).policy.owner).toBe(tail.bo.id);
  });

  it.each(['keeping the laptop', 'leaving the laptop behind'])('stands after they recover it, %s, and the new owner settles on', (how) => {
    const h = handed();
    h.recover(how === 'keeping the laptop' ? [hex(h.w.laptop.signing)] : []);
    const { read, policy } = as(h.w);
    expect(policy.owner).toBe(h.bo.id);
    expect(read.chain.length).toBe(3);
    const cy = person();
    h.w.op(member(cy), h.bos);
    h.w.settle(h.bos);
    expect(as(h.w).read.chain.length).toBe(4);
    expect(as(h.w).policy.role(cy.id)).toBe('member');
  });

  it('one not settled yet is undone by a recovery, as whoever took the identity could have made it', () => {
    const h = handed(false);
    h.recover([hex(h.w.laptop.signing)]);
    expect(as(h.w).policy.owner).toBe(h.w.ada.id);
  });
});

describe('a former owner’s longer chain with the same handover in it (1012, 1013)', () => {
  it('is read, the workspace the new owner’s on it too, and what it let in undone by the new owner’s own entry', () => {
    const h = handed();
    const cy = person();
    h.w.records.push(...who(cy, device()));
    h.w.op({ t: 'revoke', group: WORKSPACE, who: h.w.ada.id }, h.bos);
    h.w.settle(h.bos);
    const cyIn = h.w.op({ t: 'grant', group: WORKSPACE, who: cy.id, role: 'admin' }, h.w.laptop, [h.grant.id]);
    const more = [1, 2, 3, 4].map((i) => h.w.op({ t: 'unlink', link: `${i}`.padStart(16, '0'), group: WORKSPACE }, h.w.laptop, [cyIn.id]));
    let previous = h.first.subject;
    for (const e of [cyIn, ...more, h.handover]) {
      const c = checkpoint({ previous, placed: [`p:${e.id}`] }, h.w.laptop);
      h.w.records.push(c);
      previous = c.subject;
    }
    // Read, as the longer (till 0.37 a rule of its own made it lose; by the rule for conflicts, 1013, what it did is
    // undone by a new entry, not by the reading): the workspace is Bo's on it too, Ada is out by Bo's removal, not
    // placed there yet, and whom she let in is in until Bo takes them out, on the chain his device goes on from.
    for (const list of [h.w.records, [...h.w.records].reverse()]) {
      const p = policyRead(recordOrder(list, WS, h.w.genesis.id), WS, h.w.genesis.id);
      expect(p.owner).toBe(h.bo.id);
      expect(p.role(cy.id)).toBe('admin');
      expect(p.role(h.w.ada.id)).toBeNull();
    }
    h.w.op({ t: 'revoke', group: WORKSPACE, who: cy.id }, h.bos, [h.w.tip(), more.at(-1)!.id]);
    while (h.w.settle(h.bos));
    expect(h.w.read().tail).toEqual([]);
    expect(h.w.policy().owner).toBe(h.bo.id);
    expect(h.w.policy().role(cy.id)).toBeNull();
    expect(h.w.policy().role(h.w.ada.id)).toBeNull();
  });
});

describe('a link granted by a key its person revoked (1012)', () => {
  it('lets no one in, though a server admits by it; one who joined before the revocation stays', () => {
    const w = workspace();
    const [phone, server, mals, bos] = [device(), device(), device(), device()];
    const [mal, bo] = [person(), person()];
    w.records.push(statement(phone, w.ada), signs(phone), ...who(mal, mals), ...who(bo, bos));
    const joins = (link: string, d: Device, role: 'member' | 'admin' | 'server', by: Device) => {
      w.op({ t: 'admit', link, key: hex(d.signing) }, by);
      return w.op(joinOp(WS, w.genesis.id, { signer: hex(d.signing), granter: w.laptop.signing, link, role, once: true, issuer: hex(w.laptop.signing) }), d);
    };
    joins('aa'.repeat(8), server, 'server', w.laptop);
    joins('ab'.repeat(8), bos, 'member', server);
    w.records.push(revocation(w, w.laptop.signing, phone, [w.tip()]));
    w.settle(phone);
    for (const [link, role] of [['bb', 'member'], ['cc', 'admin']] as const) {
      const j = joins(link.repeat(8), mals, role, server);
      expect(w.policy().clashes.find((c) => c.lost === j.id)?.refused).toBe('droppedKey');
      expect(w.policy().role(mal.id)).toBeNull();
    }
    expect(w.policy().isServer(hex(server.signing))).toBe(true);
    expect(w.policy().role(bo.id)).toBe('member');
  });

  it('one who joined as it was revoked, unseen by whoever revoked it, is refused and said, to be made again, as by a key dropped', () => {
    const w = workspace();
    const [phone, bos] = [device(), device()];
    const bo = person();
    w.records.push(statement(phone, w.ada), signs(phone), ...who(bo, bos));
    const seen = w.tip();
    w.op({ t: 'admit', link: 'ab'.repeat(8), key: hex(bos.signing) }, phone);
    const j = w.op(joinOp(WS, w.genesis.id, { signer: hex(bos.signing), granter: w.laptop.signing, link: 'ab'.repeat(8), role: 'member', once: true, issuer: hex(w.laptop.signing) }), bos);
    expect(w.policy().role(bo.id)).toBe('member');
    w.records.push(revocation(w, w.laptop.signing, phone, [seen]));
    expect(w.policy().clashes.find((c) => c.lost === j.id)?.refused).toBe('droppedKey');
  });
});

describe('a genesis pinned and not held (1012)', () => {
  it('is said, unlike a workspace with no policy', () => {
    const w = workspace();
    expect(w.policy().awaits).toBeNull();
    const without = w.records.filter((r) => r.subject !== w.genesis.id);
    const p = policyRead(recordOrder(without, WS, w.genesis.id), WS, w.genesis.id);
    expect([p.founded, p.awaits]).toEqual([false, w.genesis.id]);
    expect(policyRead(recordOrder([], WS, null), WS, null).awaits).toBeNull();
  });
});

describe('a checkpoint says the state its places make (1013)', () => {
  it('one that says another is not followed, and said; what it placed stays read after the chain, and the next goes on from the last agreed', () => {
    const w = workspace();
    const bo = person();
    w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    expect(w.read().chain.map((c) => c.id)).toEqual([first.subject]);
    const cy = person();
    w.op(member(cy), w.laptop);
    // The owner's device reads the log otherwise (a bug, another version): the same places, another state.
    const said = nextCheckpoint(w.read())!;
    const other = checkpoint({ ...said, state: 'ee'.repeat(32) }, w.laptop);
    w.records.push(other);
    const read = w.read();
    expect(read.chain.map((c) => c.id)).toEqual([first.subject]);
    expect(read.disagrees).toEqual([other.subject]);
    // Nothing lost by it: the change counts as any not placed yet does.
    expect(read.tail).toHaveLength(1);
    expect(w.policy().role(cy.id)).toBe('member');
    // One that says the state this device works out is followed beside it.
    const agreed = w.settle(w.laptop)!;
    expect(w.read().chain.map((c) => c.id)).toEqual([first.subject, agreed.subject]);
    expect(w.read().tail).toEqual([]);
    // And the one not followed is past: the chain went on beside it, so nothing says the two disagree any more.
    expect(w.read().disagrees).toEqual([]);
  });

  it('the first says the state in full, and what comes after is judged from it: nothing before it judged again', () => {
    const w = workspace();
    const [bo, cy] = [person(), person()];
    const toBo = w.op(member(bo), w.laptop);
    const first = w.settle(w.laptop)!;
    expect(first.full).toBeDefined();
    const toCy = w.op(member(cy), w.laptop);
    const read = w.read();
    expect(read.base?.covered.has(`p:${toBo.id}`)).toBe(true);
    const p = w.policy();
    expect([p.role(bo.id), p.role(cy.id)]).toEqual(['member', 'member']);
    // Bo's grant is the state's word, not judged here; Cy's is judged.
    expect(p.judged).toEqual([toCy.id]);
    // The same as the whole log read from its first entry.
    expect(p.said()).toBe(policyRead({ order: read.order }, WS, w.genesis.id).said());
    // The next says it only once enough is placed since.
    expect(w.settle(w.laptop)!.full).toBeUndefined();
  });

  // The state in full stands for all before it (1013): the judging's state, and what the entries said of who is who.
  it('who is who goes on from a state said in full: a device stated after it, a key revoked, an identity recovered, read as from the top', () => {
    const w = workspace();
    const [bo, cy, dee] = [person(), person(), person()];
    const [bos, phone, bophone] = [device(), device(), device()];
    w.records.push(...who(bo, bos), statement(phone, w.ada), signs(phone));
    w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    expect(w.settle(w.laptop)!.full).toBeDefined();
    // After it: Bo states a second device, which lets Cy in; Ada's phone is revoked, and what it does then is passed
    // over; Bo recovers his identity keeping only the second device, and the first goes on (where its word ends is the
    // log's order's to say: the same either way).
    w.records.push(statement(bophone, bo), signs(bophone));
    const toCy = w.op(member(cy), bophone);
    w.records.push(revocation(w, phone.signing, w.laptop, [w.tip()]));
    const byPhone = w.op(member(dee), phone);
    const rotated = rotate(bo.events, bo.recovery, crypto.keyPair(), [hex(bophone.signing)]);
    w.records.push(signRecord({ kind: 'key-event', workspace: WS, subject: bo.id, event: rotated, at: at() }, bos.device));
    w.op({ t: 'unlink', link: '0'.repeat(16), group: WORKSPACE }, bos);
    const read = w.read();
    expect(read.base).not.toBeNull();
    const covered = read.base!.covered;
    expect([...covered].some((k) => k.startsWith('c:'))).toBe(true);
    const [top, taken] = [logStateOf(read.order, WS, w.genesis.id), logStateOf(read.order, WS, w.genesis.id, read.base!)];
    expect(taken).toEqual(top);
    const p = w.policy();
    expect([p.role(cy.id), p.role(dee.id)]).toEqual(['member', null]);
    expect(p.counted.has(toCy.id)).toBe(true);
    expect(p.passedOver.get(byPhone.id)).toBe('cut');
    // And with none of the entries it stands for at hand: only what came after it.
    const alone = logStateOf(read.order.filter((r) => !covered.has(logKey(r))), WS, w.genesis.id, read.base!);
    expect(alone).toEqual(top);
    // A text that is no state, taken at another's word: read from the top.
    expect(logStateOf(read.order, WS, w.genesis.id, { state: '{"judging":null,"who":[]}', covered })).toEqual(top);
    expect(logStateOf(read.order, WS, w.genesis.id, { state: 'not a state', covered })).toEqual(top);
  });

  // Asked of the policy as it stands, not of an entry of the log (Health, of each refused change: may it be made again?):
  // who is who as at the log's end. It threw for a change naming a key (a computer removed), found by the review of 23 December.
  it('says whether a change naming a key would be refused now, from the top and from a state said in full', () => {
    const w = workspace();
    const bo = person();
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    const drop: PolicyOp = { t: 'drop', key: hex(bos.signing) };
    expect(w.policy().refuses(drop, w.ada.id, hex(w.laptop.signing))).toBeNull();
    expect(w.policy().refuses(drop, bo.id, hex(bos.signing))).toBeNull();
    expect(w.policy().refuses({ t: 'drop', key: hex(w.laptop.signing) }, bo.id, hex(bos.signing))).toBe('notAdmin');
    w.settle(w.laptop);
    expect(w.read().base).not.toBeNull();
    expect(w.policy().refuses(drop, w.ada.id, hex(w.laptop.signing))).toBeNull();
    expect(w.policy().refuses(handedBy(w.genesis.id, w.ada, bo, w.laptop), w.ada.id, hex(w.laptop.signing))).toBeNull();
  });

  // What Health shows (Identity.refusals): a policy taken up from a state knows only what was refused since.
  it('what was refused before a state said in full is still said by the log read from the top', () => {
    const w = workspace();
    const [bo, cy] = [person(), person()];
    const bos = device();
    w.records.push(...who(bo, bos));
    w.op(member(bo), w.laptop);
    // Bo, a member, lets Cy in: refused.
    const refused = w.op(member(cy), bos);
    expect(w.policy().clashes.map((c) => c.lost)).toEqual([refused.id]);
    expect(w.settle(w.laptop)!.full).toBeDefined();
    const read = w.read();
    expect(read.base?.covered.has(`p:${refused.id}`)).toBe(true);
    expect(w.policy().clashes).toEqual([]);
    expect(w.policy().role(cy.id)).toBeNull();
    const fromTop = policyRead({ order: read.order }, WS, w.genesis.id);
    expect(fromTop.clashes).toEqual([{ lost: refused.id, refused: 'notAdmin' }]);
    expect(fromTop.judged).toContain(refused.id);
  });

  // Step 6: each refusal with its place in the log and the entry before it that made it so, found one way from the log.
  it('a refused change is said with its place in the log and the entry that made it so; one by a key signed out, with its revocation', async () => {
    const w = workspace();
    const [bo, cy] = [person(), person()];
    const [bos, phone] = [device(), device()];
    w.records.push(...who(bo, bos), statement(phone, w.ada), signs(phone));
    const toBo = w.op({ t: 'grant', group: WORKSPACE, who: bo.id, role: 'admin' }, w.laptop);
    w.settle(w.laptop);
    const out = w.op({ t: 'revoke', group: WORKSPACE, who: bo.id }, w.laptop);
    w.settle(w.laptop);
    // Bo, who had not heard, lets Cy in; and Ada's phone, signed out since, lets Dee in.
    const refused = w.op(member(cy), bos, [toBo.id]);
    const revoked = revocation(w, phone.signing, w.laptop, [w.tip()]);
    w.records.push(revoked);
    w.settle(w.laptop);
    const dee = person();
    const cut = w.op(member(dee), phone);
    const said = async () => {
      const read = w.read();
      const p = policyRead({ order: read.order }, WS, w.genesis.id);
      const refusals: Refusals = { clashes: p.clashes, judged: p.judged, passedOver: p.passedOver, counted: p.counted, places: new Map(read.keys.map((k, i) => [k, i + 1])), order: read.order };
      const entries = new Map(w.records.filter((r) => r.kind === 'policy').map((r) => [r.subject, policyEntry(r)]));
      const whose = new Map([[hex(w.laptop.signing), w.ada.id], [hex(phone.signing), w.ada.id], [hex(bos.signing), bo.id]]);
      const names = new Map([[w.ada.id, 'Ada'], [bo.id, 'Bo'], [cy.id, 'Cy'], [dee.id, 'Dee']]);
      return { read, lines: await clashWords(w.policy(), entries, async (k) => whose.get(k) ?? null, names, null, (k) => k, () => undefined, refusals) };
    };
    const { read, lines } = await said();
    const place = (id: string) => read.keys.indexOf(`p:${id}`) + 1;
    const line = lines.find((l) => l.lost === refused.id)!;
    expect(line.words).toBe('Bo made Cy a member, but it had no effect: Bo was not in the workspace at the time.');
    expect(line).toMatchObject({ place: place(refused.id), cause: { id: out.id, place: place(out.id) } });
    expect(line.where).toBe(`Entry ${place(refused.id)} in the workspace’s log. Before it, entry ${place(out.id)}: Ada took Bo out.`);
    expect(place(out.id)).toBeLessThan(place(refused.id));
    // The phone's, not placed yet: with no place, and its key's revocation before it.
    expect(read.keys).not.toContain(`p:${cut.id}`);
    const signedOut = lines.find((l) => l.lost === cut.id)!;
    expect(signedOut.words).toBe('Ada made Dee a member, but it had no effect: the device it was made on was no longer theirs by then.');
    expect(signedOut.place).toBeUndefined();
    expect(signedOut.cause).toEqual({ id: revoked.subject, place: read.keys.indexOf(logKey(revoked)) + 1 });
    // With the day its maker's clock said (the test's: a second into 1970, or the evening before where the clock is behind).
    expect(signedOut.where).toMatch(new RegExp(`^Not settled in the workspace’s log yet\\. Before it, entry ${read.keys.indexOf(logKey(revoked)) + 1}: Ada signed that device out on \\d+ \\w+ 19\\d\\d\\.$`));
    // A refusal that turns on a rule alone names no entry.
    expect(causeOf(policyEntry(w.records.find((r) => r.subject === cut.id)!), 'ownersOnly', w.ada.id, [])).toBeNull();
  });

  it('one whose state in full is not what this device works out is not followed; one agreed with before is taken at its word', () => {
    const w = workspace();
    const bo = person();
    w.op(member(bo), w.laptop);
    const said = nextCheckpoint(w.read())!;
    // The same places and the same hash, the state in full another: Bo an admin.
    const other = checkpoint({ ...said, full: said.full!.replace('"member"', '"admin"') }, w.laptop);
    expect(other.full).not.toBe(said.full);
    w.records.push(other);
    expect(w.read().chain).toEqual([]);
    expect(w.read().disagrees).toEqual([other.subject]);
    expect(w.policy().role(bo.id)).toBe('member');
    // A device that agreed with it before (kept from an earlier start, or named by what it joined by) asks no more.
    const trusting = recordOrder(w.records, WS, w.genesis.id, new Set([other.subject]));
    expect(trusting.chain.map((c) => c.id)).toEqual([other.subject]);
    expect(policyRead(trusting, WS, w.genesis.id).role(bo.id)).toBe('admin');
  });

  it('one that says none, as before 1013, is read by no one', () => {
    const w = workspace();
    w.op(member(person()), w.laptop);
    const said = nextCheckpoint(w.read())!;
    const id = checkpointId(said.previous, said.placed, said.state);
    const { state: _state, ...old } = checkpoint(said, w.laptop);
    w.records.push({ ...old, subject: id } as MemberRecord);
    expect(w.read().chain).toEqual([]);
    expect(w.read().disagrees).toEqual([]);
  });
});
