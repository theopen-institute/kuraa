// A workspace that goes on as two copies (1050): handed on while a device of the giver's went on by itself. On real
// hosts: each copy is told of the other and stays as it is, and written work does not cross between them: each copy
// judges work by its own record of who is in, and a merge one makes without what it refuses would take that out of
// the other's folder. (Tried without the rule: the phone's merge, made without the file of the laptop it signed out,
// took that file out of Bo's folder.) KURAA_TWO_COPIES_SAY=1 prints what each has.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { createPerson } from '../src/peers/person.js';
import { revokeKeyMessage } from '../src/peers/records.js';
import { type RunningHost } from './kuraa-host.js';
import { SLOW, api, dirs, hosts, inviteFrom, joinWorkspace, repo, signingKeyFor, start, testnet, until } from './peers-setup.js';

const SAY = !!process.env.KURAA_TWO_COPIES_SAY;
const post = (h: RunningHost, path: string, content: string) => api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
const stop = async (h: RunningHost) => {
  await h.close();
  hosts.splice(hosts.indexOf(h), 1);
};
// Of two devices the one with the lower key merges, and the other leaves it the work for a minute (0866) before it
// looks at it itself, and holds it back: keys are drawn, so in half the runs. Here, soon.
const soon = { mergerStallMs: 1000 };
const pinOf = (h: RunningHost) => h.host.peers!.node.identity.pin();
const ownerOf = async (h: RunningHost) => (await h.host.peers!.people()).owner ?? null;

describe('a workspace that goes on as two copies (1050)', () => {
  it('keeps each copy whole: what is written in one is not brought into the other, and nothing is taken out of either', async () => {
    const home = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(home);
    const ada = await createPerson('Ada', join(home, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(home, 'bo', 'person.json'));
    const dirA = repo();
    let laptop = await start(dirA, { person: ada });
    const joinAs = async (name: string, person: typeof ada) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      await joinWorkspace({ dir, invitation: await inviteFrom(laptop), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person });
      return dir;
    };
    const dirP = await joinAs('phone', ada);
    const dirB = await joinAs('bee', bo);
    let phone = await start(dirP, { person: ada });
    let bos = await start(dirB, { person: bo });
    const first = await pinOf(laptop);
    const settledOn = async (h: RunningHost) => {
      const s = await h.host.peers!.node.settling();
      return s.settled === s.of && !s.waitingFor;
    };
    await until(async () => (await settledOn(laptop)) && (await settledOn(phone)) && (await settledOn(bos)) && (await pinOf(phone)) === first && (await pinOf(bos)) === first && (await laptop.host.peers!.people()).people.length === 2, 30_000, 'all three settled under the first beginning');
    await until(async () => (await phone.host.peers!.people()).people.some((p) => p.id === bo.id), 20_000, 'Bo known on the phone');

    // The phone is off as Ada hands the workspace to Bo on her laptop: the log begins again under Bo.
    await stop(phone);
    await laptop.host.peers!.makeOwner(bo.id);
    await until(async () => (await pinOf(laptop)) !== first && (await pinOf(laptop)) === (await pinOf(bos)), 30_000, 'the log begun again on the laptop and Bo’s');
    const begun = await pinOf(bos);
    expect((await post(laptop, 'laptop.md', '# From the laptop, after\n')).status).toBe(201);
    await until(() => existsSync(join(dirB, 'laptop.md')), 20_000, 'the laptop’s file on Bo’s');

    // Both go off. The phone, which heard nothing, goes on by itself: Ada signs the laptop out there, has the phone
    // confirm changes, and makes Bo an admin. Then it writes.
    await stop(laptop);
    await stop(bos);
    phone = await start(dirP, { person: ada, timings: soon });
    const old = signingKeyFor(dirA).publicKey.toString('hex');
    const node = phone.host.peers!.node;
    await node.identity.revokeKey(ada.id, ada.publicKey.toString('hex'), old, crypto.sign(revokeKeyMessage(old), ada.secretKey!).toString('hex'), await node.tipsApart());
    await node.membersChanged();
    await until(() => node.orderHere(true), 20_000, 'the phone made the primary device');
    await phone.host.peers!.setRole(bo.id, 'admin');
    await until(async () => (await settledOn(phone)) && (await node.settling()).writer === 'here', 20_000, 'the phone’s change settled');
    expect(await pinOf(phone)).toBe(first);
    expect((await post(phone, 'phone.md', '# From the phone, alone\n')).status).toBe(201);

    // Bo's device comes back, and writes too.
    bos = await start(dirB, { person: bo, timings: soon });
    expect((await post(bos, 'bo.md', '# From Bo, the owner there\n')).status).toBe(201);
    const told = async (h: RunningHost) => (await h.host.peers!.node.settling()).copies ?? [];
    const said = async () => ({
      phone: { pin: (await pinOf(phone)) === first ? 'first' : (await pinOf(phone)) === begun ? 'begun' : 'other', owner: (await ownerOf(phone)) === ada.id ? 'Ada' : 'Bo', copies: await told(phone), has: ['laptop.md', 'bo.md', 'phone.md'].filter((f) => existsSync(join(dirP, f))) },
      bos: { pin: (await pinOf(bos)) === first ? 'first' : (await pinOf(bos)) === begun ? 'begun' : 'other', owner: (await ownerOf(bos)) === ada.id ? 'Ada' : 'Bo', copies: await told(bos), has: ['laptop.md', 'bo.md', 'phone.md'].filter((f) => existsSync(join(dirB, f))) },
    });
    const waits = async (h: RunningHost) => (await h.host.peers!.status()).policyWaits?.length ?? 0;
    try {
      await until(async () => (await told(phone)).length > 0 && (await told(bos)).length > 0, 30_000, 'each copy told of the other');
      // Each holds the other's work back, as the other copy's.
      await until(async () => (await waits(bos)) > 0, 30_000, 'the phone’s work held back on Bo’s');
      // And time enough for either to have brought the other's in, as they did within seconds before.
      await new Promise((r) => setTimeout(r, 6000 * SLOW));
    } finally {
      if (SAY) console.log('TWO COPIES', JSON.stringify(await said()));
    }
    const has = (dir: string) => ['laptop.md', 'bo.md', 'phone.md', 'later.md'].filter((f) => existsSync(join(dir, f)));
    expect(has(dirP)).toEqual(['phone.md']);
    expect(has(dirB)).toEqual(['laptop.md', 'bo.md']);
    // Two copies still, each its own: nothing of either undone.
    expect(await pinOf(phone)).toBe(first);
    expect(await ownerOf(phone)).toBe(ada.id);
    expect(await pinOf(bos)).toBe(begun);
    expect(await ownerOf(bos)).toBe(bo.id);
    expect(await told(phone)).toEqual([{ owner: bo.id, handed: true }]);
    expect((await told(bos)).map((c) => c.owner)).toEqual([ada.id]);

    // Ada's sign-out of the laptop is her identity's word, and holds in both copies: Bo's device turns it away too.
    laptop = await start(dirA, { person: ada });
    await until(async () => (await laptop.host.peers!.status()).removed, 30_000, 'the laptop told it was signed out');
    expect(has(dirP)).toEqual(['phone.md']);
    expect(has(dirB)).toEqual(['laptop.md', 'bo.md']);
    // Two joins, five starts and a wait on purpose: 40 to 55 s on a CI runner, so not the default minute.
  }, 240_000 * SLOW);
});
