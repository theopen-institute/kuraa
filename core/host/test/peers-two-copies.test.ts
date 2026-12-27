// A workspace that goes on as two copies (1050): handed on while a device of the giver's went on by itself. A trial, on
// real hosts, of what the rule rests on: that each copy keeps all that was written, and that what is written in one
// still reaches the other. Skipped, as it does not hold (2026-12-27; KURAA_TWO_COPIES_SAY=1 prints what each has):
// - each copy is told of the other, and stays as it is: holds;
// - Bo's file reaches the phone, the laptop's does not (the phone's copy has the laptop signed out);
// - the phone's file waits on Bo's device for a change of the phone's log, which never counts there (an hour, then
//   it is judged without it: policyWaiting.ts);
// - and once it is brought in, the phone's merge, made without the laptop's file, takes that file from Bo's copy too
//   (seen with the wait cut short): where the copies differ on who may write, what one refuses is undone in the other.
// What crosses between two copies is the owner's to decide (1050, Not decided).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { createPerson } from '../src/peers/person.js';
import { revokeKeyMessage } from '../src/peers/records.js';
import { type RunningHost } from './kuraa-host.js';
import { SLOW, api, dirs, git, hosts, inviteFrom, joinWorkspace, repo, signingKeyFor, start, testnet, until } from './peers-setup.js';

const SAY = !!process.env.KURAA_TWO_COPIES_SAY;
const post = (h: RunningHost, path: string, content: string) => api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
const stop = async (h: RunningHost) => {
  await h.close();
  hosts.splice(hosts.indexOf(h), 1);
};
const pinOf = (h: RunningHost) => h.host.peers!.node.identity.pin();
const ownerOf = async (h: RunningHost) => (await h.host.peers!.people()).owner ?? null;

describe('a workspace that goes on as two copies (1050)', () => {
  it.skip('keeps all that was written in each, and what is written in one reaches the other', async () => {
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
    phone = await start(dirP, { person: ada });
    const old = signingKeyFor(dirA).publicKey.toString('hex');
    const node = phone.host.peers!.node;
    await node.identity.revokeKey(ada.id, ada.publicKey.toString('hex'), old, crypto.sign(revokeKeyMessage(old), ada.secretKey!).toString('hex'), await node.tipsApart(), { secret: false });
    await node.membersChanged();
    await until(() => node.orderHere(true), 20_000, 'the phone made the primary device');
    await phone.host.peers!.setRole(bo.id, 'admin');
    await until(async () => (await settledOn(phone)) && (await node.settling()).writer === 'here', 20_000, 'the phone’s change settled');
    expect(await pinOf(phone)).toBe(first);
    expect((await post(phone, 'phone.md', '# From the phone, alone\n')).status).toBe(201);

    // Bo's device comes back, and writes too.
    bos = await start(dirB, { person: bo });
    expect((await post(bos, 'bo.md', '# From Bo, the owner there\n')).status).toBe(201);
    const told = async (h: RunningHost) => (await h.host.peers!.node.settling()).copies ?? [];
    const said = async () => ({
      phone: { pin: (await pinOf(phone)) === first ? 'first' : (await pinOf(phone)) === begun ? 'begun' : 'other', owner: (await ownerOf(phone)) === ada.id ? 'Ada' : 'Bo', copies: await told(phone), has: ['laptop.md', 'bo.md', 'phone.md'].filter((f) => existsSync(join(dirP, f))) },
      bos: { pin: (await pinOf(bos)) === first ? 'first' : (await pinOf(bos)) === begun ? 'begun' : 'other', owner: (await ownerOf(bos)) === ada.id ? 'Ada' : 'Bo', copies: await told(bos), has: ['laptop.md', 'bo.md', 'phone.md'].filter((f) => existsSync(join(dirB, f))) },
    });
    try {
      await until(async () => (await told(phone)).length > 0 && (await told(bos)).length > 0, 30_000, 'each copy told of the other');
      await until(() => existsSync(join(dirB, 'phone.md')) && existsSync(join(dirP, 'bo.md')) && existsSync(join(dirP, 'laptop.md')), 30_000, 'what was written in each copy in the other');
    } finally {
      if (SAY) console.log('TWO COPIES', JSON.stringify(await said()), '\nBO LOG\n' + git(dirB, 'log', '--format=%h %an | %s', '--name-status', '-8'), '\nPHONE LOG\n' + git(dirP, 'log', '--format=%h %an | %s', '--name-status', '-8'));
    }
    // Two copies still, each its own: nothing of either undone.
    expect(await pinOf(phone)).toBe(first);
    expect(await ownerOf(phone)).toBe(ada.id);
    expect(await pinOf(bos)).toBe(begun);
    expect(await ownerOf(bos)).toBe(bo.id);
    expect(await told(phone)).toEqual([{ genesis: begun, owner: bo.id, handed: true }]);
    expect((await told(bos)).map((c) => c.owner)).toEqual([ada.id]);

    // The laptop, signed out in the phone's copy and in Bo's still Ada's: what it writes now reaches Bo's.
    laptop = await start(dirA, { person: ada });
    expect((await post(laptop, 'later.md', '# From the laptop, later\n')).status).toBe(201);
    await until(() => existsSync(join(dirB, 'later.md')), 30_000, 'the laptop’s later file on Bo’s');
    if (SAY) {
      await new Promise((r) => setTimeout(r, 8000 * SLOW));
      console.log('TWO COPIES later.md on the phone:', existsSync(join(dirP, 'later.md')), JSON.stringify(await said()));
    }
  });
});
