// Every request a server takes from a computer of its people's (0442, 0451, 0638…; 1000 M5): read as it was sent, over a
// connection, in one list; anything else refused before anyone is asked, as is a request whose word does not check; and
// who may ask each, by their role and whether the identity itself or a device of theirs asks.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { personKeys, serverAdds, type AddAnswer, type AddRequest, type IdentitySigner } from '@kuraa-writer/host';
import { Paired } from '../src/paired.js';

let testnet: Testnet;
const dirs: string[] = [];
const running: { close(): Promise<void> }[] = [];
beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const r of running.splice(0).reverse()) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (name: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-requests-${name}-`));
  dirs.push(d);
  return d;
};

const ID = 'e'.repeat(64);
const WS = 'f'.repeat(32);

/**
 * Each kind of request, as sent; who may ask it (`anyone`: a word of the server's own says; `role`: its owner and admins;
 * `owner`); and whether a device of theirs may ask, or their identity alone.
 */
const REQUESTS: { [K in AddRequest['t']]: { ask: Extract<AddRequest, { t: K }>; may: 'anyone' | 'role' | 'owner'; identity?: true } } = {
  'add': { ask: { t: 'add', link: 'kuraa-invite:none', by: 'Desk' }, may: 'role' },
  'keep-settings': { ask: { t: 'keep-settings', link: 'kuraa-invite:none', by: 'Desk' }, may: 'anyone' },
  'claim': { ask: { t: 'claim', claim: 'A'.repeat(43) }, may: 'anyone' },
  'people': { ask: { t: 'people' }, may: 'role' },
  'admin-words': { ask: { t: 'admin-words' }, may: 'owner', identity: true },
  'remove-admin': { ask: { t: 'remove-admin', id: ID }, may: 'owner', identity: true },
  'owner': { ask: { t: 'owner', id: ID }, may: 'owner', identity: true },
  'succeed': { ask: { t: 'succeed', id: ID, name: 'Ada', events: [{ t: 'icp' }] }, may: 'role', identity: true },
  'settings': { ask: { t: 'settings' }, may: 'role' },
  'set-settings': { ask: { t: 'set-settings', change: { name: 'Lab' } }, may: 'owner', identity: true },
  'test-mail': { ask: { t: 'test-mail', to: 'ada@example.org' }, may: 'owner' },
  'restart': { ask: { t: 'restart' }, may: 'owner' },
  'update': { ask: { t: 'update' }, may: 'owner' },
  'about': { ask: { t: 'about' }, may: 'role' },
  'leave': { ask: { t: 'leave', workspace: WS }, may: 'owner', identity: true },
  'accounts': { ask: { t: 'accounts' }, may: 'role' },
  'invite': { ask: { t: 'invite', email: 'bo@example.org', name: 'Bo', workspaces: [WS] }, may: 'owner', identity: true },
  'resend-invite': { ask: { t: 'resend-invite', email: 'bo@example.org' }, may: 'owner', identity: true },
  'cancel-invite': { ask: { t: 'cancel-invite', email: 'bo@example.org' }, may: 'owner' },
  'given': { ask: { t: 'given', wait: 10, since: 'x' }, may: 'role' },
  'give': { ask: { t: 'give', name: 'Notes', domains: ['example.org'], emails: ['bo@example.org'], kept: true, links: ['l'] }, may: 'role' },
  'give-links': { ask: { t: 'give-links', workspace: WS, links: ['l'] }, may: 'role' },
  'ungive': { ask: { t: 'ungive', workspace: WS }, may: 'role' },
  'for-people': { ask: { t: 'for-people' }, may: 'role' },
  'set-for-people': { ask: { t: 'set-for-people', components: { words: { on: true, fixed: false } }, limits: { workspaces: 3, bytes: null }, reports: true }, may: 'owner', identity: true },
  'device-key': { ask: { t: 'device-key' }, may: 'anyone', identity: true },
  'device': { ask: { t: 'device', vouched: { a: 1 }, you: { b: 2 }, xwing: { c: 3 } }, may: 'anyone', identity: true },
  'device-vault': { ask: { t: 'device-vault' }, may: 'anyone' },
  'device-open': { ask: { t: 'device-open', vault: ID }, may: 'anyone' },
  'component': { ask: { t: 'component', feature: 'words', kind: 'count', body: { d: 4 } }, may: 'anyone' },
};
const KINDS = Object.values(REQUESTS);

/** Not requests: of no kind, a field missing or past its limits. */
const NOT_REQUESTS: Record<string, unknown>[] = [
  { t: 'reboot' }, {}, { t: 'add', by: 'Desk' }, { t: 'claim', claim: 'short' }, { t: 'owner', id: 'Ada' }, { t: 'remove-admin' }, { t: 'set-settings', change: 'name' },
  { t: 'leave', workspace: '../x' }, { t: 'given', wait: 21 * 60_000 }, { t: 'given', wait: -1 }, { t: 'give', name: 'Notes', domains: [], emails: [], kept: 'yes', links: [] },
  { t: 'set-for-people', components: { words: true }, limits: { workspaces: null, bytes: null } }, { t: 'device-open', vault: 'x' }, { t: 'component', feature: 'Words', kind: 'count' },
];

describe('what a server is asked', () => {
  it('each kind is read as it was sent, from whom it was; anything else, and a word that does not check, is refused unasked', async () => {
    const { listenForAdds, askServer } = await serverAdds();
    const keys = await personKeys();
    const ada = await keys.createPerson('Ada', join(tmp('ada'), 'person.json'));
    const heard: { r: AddRequest; from: string }[] = [];
    // One listener for each few asks: each takes thirty a minute from an address.
    const listen = async () => {
      const keyPair = crypto.keyPair();
      running.push(await listenForAdds({ bootstrap: testnet.bootstrap as never, keyPair, answer: async (r, who) => (heard.push({ r, from: who.id }), { t: 'done' }) }));
      return Buffer.from(keyPair.publicKey).toString('hex');
    };
    const as = { bootstrap: testnet.bootstrap as never, as: ada };
    const at = await listen();
    for (const { ask } of KINDS) {
      expect(await askServer(at, ask, as), ask.t).toEqual({ t: 'done' });
      const { r, from } = heard.pop()!;
      expect(from).toBe(ada.id);
      expect(r).toEqual({ ...ask, as: expect.objectContaining({ name: 'Ada' }) });
    }
    const other = await listen();
    for (const r of NOT_REQUESTS) await expect(askServer(other, r as never, as), JSON.stringify(r)).rejects.toThrow(/refused: Not a request this server takes/);
    // Signed with another's key.
    await expect(askServer(other, { t: 'people' }, { ...as, as: { name: 'Ada', events: ada.events, secretKey: crypto.keyPair().secretKey } })).rejects.toThrow(/could not be checked/);
    expect(heard).toEqual([]);
  }, 120_000);

  it('someone with a role retired into another identity (1010): their role is the other’s, the owner’s too, and they have none', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const keys = await personKeys();
    const [owner, admin, now] = await Promise.all(['Ada', 'Bob', 'Ada now'].map((n) => keys.createPerson(n, join(tmp(n), 'person.json'))));
    const paired = new Paired({ data: tmp('data'), signing: crypto.keyPair(), name: 'Shelf', join: async () => undefined });
    await paired.people.start();
    const ask = async (r: AddRequest, who: IdentitySigner): Promise<AddAnswer> => {
      const h = crypto.randomBytes(32);
      return paired.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, who))), h)!).catch((e: Error) => ({ t: 'refused', message: e.message }));
    };
    for (const [who, role] of [[owner!, 'person'], [admin!, 'admin']] as const) {
      const claim = newClaim();
      await paired.people.offerClaim(claim, role, Date.now() + 60_000);
      await ask({ t: 'claim', claim }, who);
    }
    const into = { t: 'succeed' as const, id: now!.id, name: 'Ada now', events: now!.events };
    // Another's log under the id named: refused, nothing changed.
    expect(await ask({ ...into, events: admin!.events }, owner!)).toMatchObject({ t: 'refused' });
    expect(paired.people.roleOf(owner!.id)).toBe('owner');
    expect(await ask(into, owner!)).toMatchObject({ t: 'done' });
    expect([paired.people.roleOf(owner!.id), paired.people.roleOf(now!.id), paired.people.roleOf(admin!.id)]).toEqual([null, 'owner', 'admin']);
    // An admin retired into the owner: the owner still, and one role between them.
    expect(await ask(into, admin!)).toMatchObject({ t: 'done' });
    expect([paired.people.roleOf(admin!.id), paired.people.roleOf(now!.id)]).toEqual([null, 'owner']);
    expect(await ask({ t: 'people' }, now!)).toMatchObject({ t: 'people', you: 'owner', admins: [] });
    expect(await ask(into, owner!)).toMatchObject({ t: 'refused', code: 'no-role' });
  }, 60_000);

  it('who may ask each: no one without a role, an admin nothing of the owner’s, a device nothing of the identity’s', async () => {
    const { checkIdentity, identityProof, newClaim } = await serverAdds();
    const keys = await personKeys();
    const [owner, admin, stranger] = await Promise.all(['Ada', 'Bob', 'Cy'].map((n) => keys.createPerson(n, join(tmp(n), 'person.json'))));
    const dev = crypto.keyPair();
    const laptop: IdentitySigner = { name: 'Ada', events: owner!.events, secretKey: null, device: { key: dev, vouched: keys.vouchFor(owner!, dev.publicKey.toString('hex'), 'Laptop') } };
    const shown = { components: {}, limits: { workspaces: null, bytes: null }, by: null, changed: null };
    const paired = new Paired({ data: tmp('data'), signing: crypto.keyPair(), name: 'Shelf', join: async () => undefined, forPeople: () => ({ shown: async () => shown, set: async () => shown }) as never });
    await paired.people.start();
    const ask = async (r: AddRequest, who: IdentitySigner): Promise<AddAnswer> => {
      const h = crypto.randomBytes(32);
      return paired.answer(r, checkIdentity(JSON.parse(JSON.stringify(identityProof(h, who))), h)!).catch((e: Error) => ({ t: 'refused', message: e.message }));
    };
    for (const [who, role] of [[owner!, 'person'], [admin!, 'admin']] as const) {
      const claim = newClaim();
      await paired.people.offerClaim(claim, role, Date.now() + 60_000);
      expect(await ask({ t: 'claim', claim }, who)).toMatchObject({ t: 'claimed' });
    }
    const [noRole, notOwner, notIdentity] = [/not this server’s owner or an admin/, /only the server’s owner/, /needs your identity key/];
    const why = (a: AddAnswer) => (a.t === 'refused' ? a.message : '');
    for (const { ask: r, may, identity } of KINDS) {
      const by = async (who: IdentitySigner) => why(await ask(r, who));
      const stranged = await ask(r, stranger!);
      if (may === 'anyone') expect(why(stranged), r.t).not.toMatch(noRole);
      else expect(stranged, r.t).toMatchObject({ t: 'refused', code: 'no-role', message: expect.stringMatching(noRole) });
      if (may === 'owner') expect(await by(admin!), r.t).toMatch(notOwner);
      else expect(await by(admin!), r.t).not.toMatch(/owner or an admin|only the server’s owner/);
      if (identity) expect(await by(laptop), r.t).toMatch(notIdentity);
      else expect(await by(laptop), r.t).not.toMatch(notIdentity);
      // The owner herself: whatever else is said, not that she may not. (An admin's words open a listener on the
      // network: paired.test.ts.)
      if (r.t !== 'admin-words') expect(await by(owner!), r.t).not.toMatch(/not this server’s owner|only the server’s owner|needs your identity key/);
    }
    // Leaving is anyone's with a role, from a device too: an admin's own.
    expect(await ask({ t: 'remove-admin', id: admin!.id! }, admin!)).toMatchObject({ t: 'done' });
    expect(await ask({ t: 'people' }, admin!)).toMatchObject({ t: 'refused', code: 'no-role' });
    expect(await ask({ t: 'remove-admin', id: owner!.id! }, laptop)).toMatchObject({ t: 'done' });
  }, 60_000);
});
