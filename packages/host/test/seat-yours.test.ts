// A seat asks its person's computers for their workspaces (0467): it cannot read the list in their settings (sealed with
// their settings key, 0376, 0454), so, as they confirm in the browser with the present key only it holds
// (0174), a computer of theirs answers with the names, then with one workspace's entry, which the seat copies as any
// device of theirs does. An ask the server could make itself (not signed by a present key), or one answered already,
// is refused.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { createPerson, vouchFor, type Person } from '../src/peers/person.js';
import { vouchMessage } from '../src/peers/records.js';
import { WaitingSigner, type PresentVouch } from '../src/peers/present.js';
import { yoursAskMessage, yoursNonce, type YoursAsk } from '../src/peers/yoursAsk.js';
import { forSeat, type YouKeeper } from '../src/youStore.js';
import { startHub, type RunningHub, type SeatServer, type SeatServers } from './kuraa-host.js';
import { boxMessage } from '../src/settingsKeys.js';
import { boxOf, openSealedTo } from '../../../apps/web/src/browserBox.js';
import { noting, openYours, settingsKey, unsealSetting } from '../../client/src/openedYours.js';
import { seal } from '../src/sealing.js';
import type { SealedForBrowser } from '../../client/src/hubApi.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 };
const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

let testnet: Testnet;
const dirs: string[] = [];
const hubs: RunningHub[] = [];
beforeAll(async () => {
  testnet = await createTestnet(3);
});
afterAll(async () => {
  await testnet.destroy();
});
afterEach(async () => {
  for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const log = (name: string) => (process.env.PEER_LOG ? (m: string) => console.log(`[${name}] ${m}`) : () => undefined);

async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
  const end = Date.now() + ms * SLOW;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

function caller(h: RunningHub) {
  return async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
    const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    return { status: r.status, body: (await r.json()) as T };
  };
}

/** A computer of Ada's: a hub of its own, keeping her settings and identity. */
async function computer(ada: Person, name: string) {
  const home = temp(`kuraa-seat-yours-${name}-`);
  const h = await startHub({
    defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name,
    hosts: { timings: FAST },
    peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, signing: crypto.keyPair(), computer: name },
    log: log(name),
  });
  hubs.push(h);
  const you = (h.hub as unknown as { you: YouKeeper }).you;
  await until(() => !!you.host, 20_000, `${name} to keep Ada's settings`);
  return { h, call: caller(h), you };
}

/** A seat of Ada's on a server, approved from her laptop: its key held by the server; a present key in her browser. */
async function seat(ada: Person, source: Parameters<typeof forSeat>[0], seatServer?: () => SeatServer | null) {
  const home = temp('kuraa-seat-yours-seat-');
  const signing = crypto.keyPair();
  const browser = crypto.keyPair();
  const present: PresentVouch = {
    key: hex(browser), person: ada.id, personKey: hex(ada), name: ada.name,
    proof: vouchFor(ada, hex(browser)).proof,
    keyProof: crypto.sign(vouchMessage(hex(browser), ada.id, ada.name), browser.secretKey).toString('hex'),
  };
  const start = async () => {
    const signer = new WaitingSigner([hex(browser)], 20_000);
    const started = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), owner: false, create: false,
      you: { dir: join(home, 'you'), seat: { found: false, source: async () => forSeat(source) } }, hosts: { timings: FAST },
      ...(seatServer ? { seatServer } : {}),
      seatListed: join(home, 'yours-listed.json'),
      peers: {
        bootstrap: testnet.bootstrap as never, signing, person: null, vouched: vouchFor(ada, hex(signing), ada.name, { held: true }),
        heldByServer: true, present: { signer, vouches: [present] }, lan: false, computer: 'seat:test',
      } as never,
      log: log('seat'),
    });
    hubs.push(started);
    return started;
  };
  let h = await start();
  const call = <T>(path: string, init: RequestInit = {}) => caller(h)<T>(path, init);
  /** Her page, confirming each signature the seat asks of it with her passkey, as PresentSign does; what each was. */
  const confirmed: string[] = [];
  let on = true;
  const confirming = (async () => {
    while (on) {
      const asked = (await call<{ asked: { id: string; messages: Record<string, string>; what: string }[] }>('/hub/api/signing').catch(() => null))?.body.asked ?? [];
      for (const a of asked) {
        confirmed.push(a.what);
        const signature = crypto.sign(Buffer.from(a.messages[hex(browser)]!, 'hex'), browser.secretKey).toString('hex');
        await call(`/hub/api/signing/${a.id}`, { method: 'POST', body: JSON.stringify({ key: hex(browser), signature }) });
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  })();
  const stop = async () => {
    on = false;
    await confirming;
  };
  const you = (h.hub as unknown as { you: YouKeeper }).you;
  /** The seat stopped, as one unused is, and started again from its folder: its keys and her browser's the same. */
  const restart = async () => {
    hubs.splice(hubs.indexOf(h), 1);
    await h.close();
    h = await start();
  };
  return { get h() { return h; }, call, you, signing, browser, confirmed, stop, restart };
}

describe('a seat asks your computers for your workspaces (0467)', () => {
  it('lists them as your laptop answers, once you confirm, and copies one from it', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    await until(async () => Object.keys((await laptop.you.workspaces()) ?? {}).length === 1, 30_000, 'the laptop to list Grant in Ada’s settings');

    const s = await seat(ada, (await laptop.you.source())!);
    try {
      // The seat takes her settings from the laptop; it cannot read the list, so offers nothing until asked.
      let now: { workspaces: { id: string; name: string; on: string[] }[]; ask?: string; computers: { online: boolean }[] } | undefined;
      await until(async () => {
        const r = await s.call<NonNullable<typeof now>>('/hub/api/yours');
        now = r.status === 200 ? r.body : undefined;
        return !!now && now.computers.some((c) => c.online);
      }, 60_000, 'the seat to be connected to the laptop through Ada’s settings');
      expect(now).toMatchObject({ workspaces: [], ask: 'ask' });

      const asked = await s.call<NonNullable<typeof now>>('/hub/api/yours/ask', { method: 'POST' });
      expect(asked.status).toBe(200);
      expect(asked.body.ask).toBe('asked');
      expect(asked.body.workspaces).toEqual([expect.objectContaining({ name: 'Grant', on: [expect.any(String)] })]);
      expect(s.confirmed).toEqual(['Ask your other devices which workspaces they have']);
      // Kept: listed again without asking.
      expect((await s.call<NonNullable<typeof now>>('/hub/api/yours')).body.workspaces.map((w) => w.name)).toEqual(['Grant']);
      // And still once the seat has stopped and started again (0648): offered by name, not to be asked first.
      await s.restart();
      const again = await s.call<NonNullable<typeof now>>('/hub/api/yours');
      expect(again.status).toBe(200);
      expect(again.body).toMatchObject({ ask: 'asked', workspaces: [expect.objectContaining({ name: 'Grant', on: [expect.any(String)] })] });
      expect(s.confirmed).toHaveLength(1);
      await until(async () => (await s.call<NonNullable<typeof now>>('/hub/api/yours')).body.computers.some((c) => c.online), 60_000, 'the seat to be connected to the laptop again');

      const id = asked.body.workspaces[0]!.id;
      const copied = await s.call<{ workspace: { id: string; name: string; peers: boolean } }>(`/hub/api/yours/${id}`, { method: 'POST' });
      expect(copied.status).toBe(201);
      expect(copied.body.workspace).toMatchObject({ name: 'Grant', peers: true });
      expect(s.confirmed[1]).toBe('Copy “Grant” here from your other devices');
      // Here now: offered no more.
      expect((await s.call<NonNullable<typeof now>>('/hub/api/yours')).body.workspaces).toEqual([]);
    } finally {
      await s.stop();
    }
  });

  it('lets your browser open the list itself once your laptop sealed your settings key to it, and copies one without asking (0583)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    expect((await laptop.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) })).status).toBe(201);
    await until(async () => Object.keys((await laptop.you.workspaces()) ?? {}).length === 1, 30_000, 'the laptop to list Grant in Ada’s settings');
    const s = await seat(ada, (await laptop.you.source())!);
    try {
      await until(async () => {
        const r = await s.call<{ computers: { online: boolean }[] }>('/hub/api/yours');
        return r.status === 200 && r.body.computers.some((c) => c.online);
      }, 60_000, 'the seat to be connected to the laptop through Ada’s settings');
      // Her browser's box key, made from its present key as the page makes it, said in her settings: by that key alone.
      const key = hex(s.browser);
      const box = boxOf({ publicKey: key, secretKey: s.browser.secretKey.toString('hex') });
      const boxHex = Buffer.from(box.publicKey).toString('hex');
      const proof = crypto.sign(boxMessage(boxHex), s.browser.secretKey).toString('hex');
      const say = (b: object) => s.call('/hub/api/you/box', { method: 'POST', body: JSON.stringify(b) });
      const stranger = crypto.keyPair();
      expect((await say({ key: hex(stranger), box: boxHex, proof: crypto.sign(boxMessage(boxHex), stranger.secretKey).toString('hex') })).status).toBe(403);
      expect((await say({ key, box: boxHex, proof: crypto.sign(boxMessage('ab'.repeat(32)), s.browser.secretKey).toString('hex') })).status).toBe(400);
      expect((await say({ key, box: boxHex, proof })).status).toBe(200);

      // The laptop seals her settings key to it as it takes the change; the seat gives it, sealed, to her browser.
      let sealed: SealedForBrowser | undefined;
      await until(async () => {
        const r = await s.call<SealedForBrowser>('/hub/api/you/sealed');
        sealed = r.status === 200 ? r.body : undefined;
        return !!sealed?.current && sealed.sealedFor[key]?.id === sealed.current;
      }, 60_000, 'the laptop to seal Ada’s settings key to her browser');
      expect(sealed!.boxes).toEqual({ [key]: boxHex });
      // A box not hers opens nothing; hers opens the key, and with it the list, in the browser.
      expect(openSealedTo(boxOf({ publicKey: key, secretKey: 'cd'.repeat(64) }), sealed!.sealedFor[key]!.sealed)).toBeNull();
      const opened = openSealedTo(box, sealed!.sealedFor[key]!.sealed)!;
      expect(opened).toHaveLength(32);
      const list = await openYours(await settingsKey(Buffer.from(opened).toString('hex')), sealed!.workspaces, sealed!.held);
      expect(list.map(({ name, on }) => ({ name, on }))).toEqual([{ name: 'Grant', on: [expect.any(String)] }]);

      // A credential her computers share (0587): given her browser sealed, by its name only, and opened there.
      const token = 'online/git.example.org';
      const shared = { credential: 'tok-1', account: { name: 'ada' } };
      await laptop.you.changeSealed({ sealed: { [token]: seal(Buffer.from(opened), shared, token) } });
      let withToken: SealedForBrowser | undefined;
      await until(async () => !!(withToken = (await s.call<SealedForBrowser>(`/hub/api/you/sealed?credential=${encodeURIComponent(token)}`)).body).credential, 60_000, 'the seat to hold the token Ada’s computers share');
      expect(await unsealSetting(await settingsKey(Buffer.from(opened).toString('hex')), withToken!.credential!, token)).toEqual(shared);
      expect((await s.call<SealedForBrowser>('/hub/api/you/sealed?credential=online%2Fother.example.org')).body.credential).toBeUndefined();
      expect((await s.call<SealedForBrowser>('/hub/api/you/sealed')).body.credential).toBeUndefined();

      // The seat is given the names, and lists them as your computers' answer; copying gives it that one's entry.
      const given = await s.call<{ workspaces: { id: string; name: string }[]; ask: string }>('/hub/api/yours/opened', { method: 'POST', body: JSON.stringify({ workspaces: list.map(({ id, name, on }) => ({ id, name, on })) }) });
      expect(given.body).toMatchObject({ workspaces: [expect.objectContaining({ name: 'Grant' })], ask: 'asked' });
      const id = list[0]!.id;
      const wrong = { ...list[0]!.entry, src: { ...list[0]!.entry.src, workspace: { ...(list[0]!.entry.src.workspace as object), id: 'ef'.repeat(16) } } };
      expect((await s.call(`/hub/api/yours/${id}`, { method: 'POST', body: JSON.stringify({ entry: wrong }) })).status).toBe(400);
      const copied = await s.call<{ workspace: { name: string; peers: boolean } }>(`/hub/api/yours/${id}`, { method: 'POST', body: JSON.stringify({ entry: list[0]!.entry }) });
      expect(copied.status).toBe(201);
      expect(copied.body.workspace).toMatchObject({ name: 'Grant', peers: true });
      // Nothing asked of her computers, so nothing for her to confirm.
      expect(s.confirmed).toEqual([]);
    } finally {
      await s.stop();
    }
  }, 180_000);

  it('lets your browser say in your settings a workspace joined there by a link, so your laptop offers it (0583)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const bo = await createPerson('Bo', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    // Her settings need a key: one workspace of hers listed.
    expect((await laptop.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) })).status).toBe(201);
    await until(async () => Object.keys((await laptop.you.workspaces()) ?? {}).length === 1, 30_000, 'the laptop to list Grant');
    const bos = await computer(bo, 'Bo');
    await bos.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Shared' }) });
    const link = (await bos.call<{ link: string }>('/w/shared/api/peers/links', { method: 'POST', body: JSON.stringify({ hours: 24 }) })).body.link;
    const s = await seat(ada, (await laptop.you.source())!);
    try {
      await until(async () => {
        const r = await s.call<{ computers: { online: boolean }[] }>('/hub/api/yours');
        return r.status === 200 && r.body.computers.some((c) => c.online);
      }, 60_000, 'the seat to be connected to the laptop');
      // Joined in the browser, by Bo's link: held by the seat, in no list of hers.
      expect((await s.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'join', invitation: link, name: 'Shared' }) })).status).toBe(201);
      const key = hex(s.browser);
      const box = boxOf({ publicKey: key, secretKey: s.browser.secretKey.toString('hex') });
      const boxHex = Buffer.from(box.publicKey).toString('hex');
      expect((await s.call('/hub/api/you/box', { method: 'POST', body: JSON.stringify({ key, box: boxHex, proof: crypto.sign(boxMessage(boxHex), s.browser.secretKey).toString('hex') }) })).status).toBe(200);
      let sealed: SealedForBrowser | undefined;
      await until(async () => {
        const r = await s.call<SealedForBrowser>('/hub/api/you/sealed');
        sealed = r.status === 200 ? r.body : undefined;
        return !!sealed?.current && sealed.sealedFor[key]?.id === sealed.current && sealed.holding.some((h) => h.name === 'Shared');
      }, 60_000, 'Ada’s settings key sealed to her browser, and Shared held by the seat');
      const k = await settingsKey(Buffer.from(openSealedTo(box, sealed!.sealedFor[key]!.sealed)!).toString('hex'));
      const shared = sealed!.holding.find((h) => h.name === 'Shared')!;
      const change = (await noting(k, sealed!.workspaces, sealed!.holding))!;
      expect(Object.keys(change.workspaces)).toEqual([shared.workspace.id]);
      expect(change.holders.map((h) => h.key)).toEqual([shared.key]);
      // The seat writes only a workspace it holds, and only itself as its holder.
      const other = { workspaces: { ['ef'.repeat(16)]: change.workspaces[shared.workspace.id] }, holders: [] };
      expect((await s.call('/hub/api/yours/noted', { method: 'POST', body: JSON.stringify(other) })).status).toBe(400);
      const notMe = { workspaces: {}, holders: [{ ...change.holders[0]!, key: 'ab'.repeat(32) }] };
      expect((await s.call('/hub/api/yours/noted', { method: 'POST', body: JSON.stringify(notMe) })).status).toBe(400);
      expect((await s.call('/hub/api/yours/noted', { method: 'POST', body: JSON.stringify(change) })).status).toBe(200);
      // Said: nothing more to say; and the laptop offers it, held by the seat.
      const after = (await s.call<SealedForBrowser>('/hub/api/you/sealed')).body;
      expect(await noting(k, after.workspaces, after.holding)).toBeNull();
      await until(async () => {
        const r = await laptop.call<{ workspaces: { name: string; on: string[] }[] }>('/hub/api/yours');
        return r.status === 200 && r.body.workspaces.some((w) => w.name === 'Shared' && w.on.includes(shared.device));
      }, 60_000, 'the laptop to offer Shared, held by the seat');
    } finally {
      await s.stop();
    }
  }, 180_000);

  it('copies several, one after another and two at once, each opened and none left opening', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    for (const name of ['One', 'Two', 'Three', 'Four']) {
      const made = await laptop.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
      expect(made.status).toBe(201);
    }
    await until(async () => Object.keys((await laptop.you.workspaces()) ?? {}).length === 4, 30_000, 'the laptop to list all four');
    const s = await seat(ada, (await laptop.you.source())!);
    try {
      await until(async () => {
        const r = await s.call<{ computers: { online: boolean }[] }>('/hub/api/yours');
        return r.status === 200 && r.body.computers.some((c) => c.online);
      }, 60_000, 'the seat to be connected to the laptop');
      const asked = await s.call<{ workspaces: { id: string; name: string }[] }>('/hub/api/yours/ask', { method: 'POST' });
      const byName = new Map(asked.body.workspaces.map((w) => [w.name, w.id]));
      const copy = (name: string) => s.call<{ workspace?: { id: string }; error?: string }>(`/hub/api/yours/${byName.get(name)}`, { method: 'POST' });
      expect((await copy('One')).status).toBe(201);
      expect((await copy('Two')).status).toBe(201);
      const [three, four] = await Promise.all([copy('Three'), copy('Four')]);
      expect([three.status, four.status]).toEqual([201, 201]);
      const list = (await s.call<{ workspaces: { name: string; opening?: boolean; error?: string }[] }>('/hub/api/workspaces')).body.workspaces;
      expect(list.map((w) => w.name).sort()).toEqual(['Four', 'One', 'Three', 'Two']);
      expect(list.filter((w) => w.opening || w.error)).toEqual([]);
    } finally {
      await s.stop();
    }
  }, 300_000);

  it('refuses an ask the server could make itself, and one answered already', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const before = Date.now() - 1000;
    const laptop = await computer(ada, 'Laptop');
    const s = await seat(ada, (await laptop.you.source())!);
    try {
      await until(async () => {
        const r = await s.call<{ computers: { online: boolean }[] }>('/hub/api/yours');
        return r.status === 200 && r.body.computers.some((c) => c.online);
      }, 60_000, 'the seat to be connected to the laptop');
      const peers = s.you.peers()!;
      const link = [...peers.node.links.values()].find((l) => l.accepted)!;
      const base = { op: 'list' as const, workspace: null, held: [], at: Date.now() };
      const signedBy = (k: { publicKey: Buffer; secretKey: Buffer }, nonce = yoursNonce()): YoursAsk => ({
        ...base, nonce, key: hex(k), signature: crypto.sign(yoursAskMessage(peers.node.myKey, { ...base, nonce }), k.secretKey).toString('hex'),
      });

      // Signed by the key the server holds for the seat (vouched for, but marked held): not hers alone.
      await expect(peers.yours.ask(link, signedBy(s.signing))).rejects.toThrow(/not confirmed with a key only you hold/);
      // Signed by a key no one vouched for.
      await expect(peers.yours.ask(link, signedBy(crypto.keyPair()))).rejects.toThrow(/not confirmed with a key only you hold/);
      // Signed by her present key, but for another device: not this one's to ask.
      const other = { ...signedBy(s.browser) };
      other.signature = crypto.sign(yoursAskMessage('ab'.repeat(32), { ...base, nonce: other.nonce }), s.browser.secretKey).toString('hex');
      await expect(peers.yours.ask(link, other)).rejects.toThrow(/signature/);
      // Hers, answered once; the same again, refused.
      const ask = signedBy(s.browser);
      expect(await peers.yours.ask(link, ask)).toEqual([]);
      await expect(peers.yours.ask(link, ask)).rejects.toThrow(/answered already/);
      // Asked before the laptop started (0473, L7): it may have answered it then, before it started again.
      const earlier = { ...base, at: before, nonce: yoursNonce() };
      await expect(peers.yours.ask(link, { ...earlier, key: hex(s.browser), signature: crypto.sign(yoursAskMessage(peers.node.myKey, earlier), s.browser.secretKey).toString('hex') })).rejects.toThrow(/before this computer started/);
      // Too old.
      const old = { ...base, at: Date.now() - 10 * 60_000, nonce: yoursNonce() };
      await expect(peers.yours.ask(link, { ...old, key: hex(s.browser), signature: crypto.sign(yoursAskMessage(peers.node.myKey, old), s.browser.secretKey).toString('hex') })).rejects.toThrow(/too long ago/);
    } finally {
      await s.stop();
    }
  });
});

describe('a seat says what it may of your servers (0539)', () => {
  it('names the server it is on and your role there, counts the others, and does nothing with them', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-seat-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const here = 'ab'.repeat(32);
    // Two servers paired on the laptop (their entries sealed there: what each holds is nothing a seat reads).
    await laptop.you.changeServers({ [here]: 'sealed-here', ['cd'.repeat(32)]: 'sealed-other' });
    const s = await seat(ada, (await laptop.you.source())!, () => ({ name: 'docs.example.org', key: here, role: 'owner' }));
    try {
      let got: { servers: null; seat: SeatServers } | undefined;
      await until(async () => {
        const r = await s.call<NonNullable<typeof got>>('/hub/api/servers');
        got = r.status === 200 ? r.body : undefined;
        return !!got?.seat.here?.paired;
      }, 60_000, 'the seat to have Ada’s settings, her servers listed in them');
      expect(got).toEqual({ servers: null, seat: { here: { name: 'docs.example.org', key: here, role: 'owner', paired: true }, others: 1 } });
      // The rest stays the app's on her computers.
      expect((await s.call(`/hub/api/servers/${here}/people`)).status).toBe(403);
      expect((await s.call('/hub/api/servers/pair', { method: 'POST', body: JSON.stringify({ code: 'a b c' }) })).status).toBe(403);
    } finally {
      await s.stop();
    }
  });
});
