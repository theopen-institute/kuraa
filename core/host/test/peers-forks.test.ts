// Equal members, and forks (0038), and someone who lost their identity (0686; peers-setup.ts, 0684).
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { searchFeature } from '@kuraa-writer/search';
import { type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { commitSigner } from '../src/signing.js';
import { revokeKeyMessage } from '../src/peers/records.js';
import { placesToGive } from '../src/peers/founding.js';
import { makeCopyOurs } from '../src/copiedFolder.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { startHost, type RunningHost } from './kuraa-host.js';
import { ANOTHER_COPY_HERE } from '../src/peers/peers.js';
import { decodeLink } from '../src/peers/invite.js';
import { peerCommand } from '../src/peers/cli.js';
import { standardManifests } from '@kuraa-writer/own-components';
import { ADA, BO, FAST, NOTES, PIXEL, SLOW, api, connect, deviceKeysFor, deviceOfSomeone, dirs, file, follow, git, head, hosts, insertAt, inviteFrom, joinWorkspace, pair, people, personFor, repo, signingKeyFor, signingKeys, start, swarmOf, testnet, together, until } from './peers-setup.js';

describe('someone who lost their identity (0686)', () => {
  it('an admin gives a new identity of theirs their place: groups, roles, permissions and spaces; the old one out; shown as continuing it', async () => {
    const dir = repo();
    mkdirSync(join(dir, 'field'));
    writeFileSync(join(dir, 'field', 'day.md'), '# Day\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Field');
    const a = await start(dir);
    const peers = a.host.peers!;
    const ada = (await peers.node.me())!.id;
    const old = (await personFor(`device:${await deviceOfSomeone(a, 'Bo')}`)).id;
    const next = (await personFor(`device:${await deviceOfSomeone(a, 'Bo')}`)).id;
    await peers.setGroupRole('field', old, 'admin');
    await peers.setPermissions('field/', { write: [old, 'admins'], read: [old, 'admins'] });
    // The owner's own place is not given this way; nor someone's to themselves.
    await expect(peers.recognise(ada, next)).rejects.toThrow('founds the workspace again');
    await expect(peers.recognise(old, old)).rejects.toThrow('their own place');
    expect(await peers.recognise(old, next)).toEqual({ spacesLeft: 0 });
    const { policy } = await peers.node.policy();
    expect(policy.role(old)).toBeNull();
    expect(policy.role(next)).toBe('member');
    expect(policy.role(next, 'field')).toBe('admin');
    expect(policy.mayWrite(next, 'field/day.md')).toBe(true);
    expect(policy.mayWrite(old, 'field/day.md')).toBe(false);
    const read = policy.readFor('field/day.md')!;
    expect(policy.mayRead(next, read.space ?? null)).toBe(true);
    expect(read.audience).not.toContain(old);
    const shown = (await peers.people()).people.find((p) => p.id === next);
    expect(shown?.continues).toEqual({ id: old, name: 'Bo' });
  });
});

describe('a workspace founded again (0688, 0689)', () => {
  it('a member founds it again in the lost owner’s place; another goes on there by a link, their places given back; the old workspace holds both out, and says where it went on', async () => {
    const { a, b } = await pair();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const cy = (await c.host.peers!.node.me())!.id;
    await until(async () => (await a.host.peers!.node.policy()).policy.role(cy) !== null, 15_000, 'Cy in');
    await a.host.peers!.setRole(cy, 'admin');
    await a.host.peers!.setGroupRole('field', cy, 'member');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(cy, 'field') === 'member', 15_000, 'Bo sees Cy in field');
    // Bo, a member, claims ownership, contesting Ada's (0753): nothing of hers swapped.
    await b.host.fork();
    // Ada, connected, holds the claim's notice as Bo's device leaves: it waited until she showed it, not a while (Peers.reachedSince).
    expect((await a.host.peers!.node.identity.records()).some((r) => r.kind === 'founded')).toBe(true);
    const founded = (await b.host.peers!.node.policy()).policy;
    expect(founded.owner).toBe(bo);
    expect(founded.role(cy)).toBeNull();
    // Offered their places, Ada (contested, not swapped) and Cy are still in the workspace before (0753).
    expect((await b.host.peers!.people()).stillBefore?.map((p) => p.id).sort()).toEqual([ada, cy].sort());
    // Cy goes on there, by Bo's link: this copy, not a new one.
    const link = await b.host.peers!.inviteLink({ hours: 24, once: false });
    await c.host.goOnIn(link);
    // And Cy's going on there, as Cy's device leaves.
    expect((await a.host.peers!.node.identity.records()).some((r) => r.kind === 'joined' && r.person === cy)).toBe(true);
    await until(async () => {
      const p = (await c.host.peers!.node.policy()).policy;
      return p.owner === bo && p.role(cy) === 'admin' && p.role(cy, 'field') === 'member';
    }, 30_000, 'Cy’s places given back, as Cy’s copy sees it');
    expect(git(dirC, 'config', 'kuraa.genesis')).toBe(git(b.host.dir, 'config', 'kuraa.genesis'));
    // The old workspace: as it was, Bo and Cy out of it, nothing of the new one counted there.
    const old = (await a.host.peers!.node.policy()).policy;
    expect(old.owner).toBe(ada);
    expect(old.role(bo)).toBeNull();
    expect(old.role(cy)).toBeNull();
    expect(git(a.host.dir, 'config', 'kuraa.genesis')).not.toBe(git(b.host.dir, 'config', 'kuraa.genesis'));
    // Those who stay are told of the claim, contesting whose place, and who joined it (0689, 0753).
    // Shown once the founded record is here, its signer known as Bo, and Ada's policy's owner the one it names
    // (foundedRecords): on timeout (once on CI), which of these was not so.
    await until(async () => !!(await a.host.peers!.people()).claims?.length, 15_000, 'Ada told of the claim').catch(async (e: Error) => {
      const id = a.host.peers!.node.identity;
      const records = (await id.records()).filter((r) => r.kind === 'founded' || r.kind === 'joined');
      const said = await Promise.all(records.map(async (r) => `${r.kind} by ${r.signer?.slice(0, 8)} (${(await id.personOfKey(r.signer!).catch(() => null))?.slice(0, 8) ?? 'unknown'}) of ${r.person?.slice(0, 8)}`));
      const { policy } = await a.host.peers!.node.policy();
      throw new Error(`${e.message}; Ada's records: ${said.join('; ') || 'none'}; her policy's owner ${policy.owner?.slice(0, 8)}, founded ${policy.founded}; Bo ${bo.slice(0, 8)}`);
    });
    await until(async () => !!(await a.host.peers!.people()).claims?.[0]?.joined.some((j) => j.id === cy), 15_000, 'Ada told that Cy joined it');
    expect((await a.host.peers!.people()).claims).toEqual([expect.objectContaining({ claimant: { id: bo, name: 'Bo' }, owner: { id: ada, name: 'Ada' }, reclaims: false, genesis: git(b.host.dir, 'config', 'kuraa.genesis') })]);
    // Given back by whoever may (0689): Cy, an admin there, gives a place in a group, not an admin's (the owner's), and
    // nothing given or taken since it was founded again.
    const { policy: now } = await c.host.peers!.node.policy();
    const entries = await c.host.peers!.node.identity.policyEntries();
    const ops = placesToGive(now, entries, cy, { owner: ada, reclaims: false, roles: [['workspace', cy, 'admin'], ['workspace', bo, 'admin'], ['newgroup', bo, 'member']] });
    expect(ops).toEqual([{ t: 'grant', group: 'newgroup', who: bo, role: 'member' }]);
  }, 120_000);

  it('the owner’s new identity, not in it, reclaims it from a copy; a member joins by its link, their place given back (0738, 0753)', async () => {
    const { a, b, dirA } = await pair();
    const bo = (await b.host.peers!.node.me())!.id;
    await a.host.peers!.setRole(bo, 'admin');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(bo) === 'admin', 15_000, 'Bo an admin');
    // Ada lost her identity: her copy, opened where her new one signs in, as Open a folder… makes it this device's.
    await a.close();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-n-'));
    dirs.push(parent);
    const dirN = join(parent, 'notes');
    cpSync(dirA, dirN, { recursive: true });
    await makeCopyOurs(dirN, 'device');
    const n = await start(dirN, { person: await personFor(dirN, 'Ada') });
    const adaNew = (await n.host.peers!.node.me())!.id;
    await n.host.fork({ reclaims: true });
    const founded = (await n.host.peers!.node.policy()).policy;
    expect(founded.owner).toBe(adaNew);
    expect(founded.role(bo)).toBeNull();
    // Bo chooses to go on there, by its link: Bo's place given back.
    await b.host.goOnIn(await n.host.peers!.inviteLink({ hours: 24, once: false }));
    await until(async () => {
      const p = (await b.host.peers!.node.policy()).policy;
      return p.owner === adaNew && p.role(bo) === 'admin';
    }, 30_000, 'Bo’s place given back under the new owner');
    expect(git(b.host.dir, 'config', 'kuraa.genesis')).toBe(git(dirN, 'config', 'kuraa.genesis'));
  }, 120_000);

  // 1000 A7: the owner's claim said its notice and had the node leaving before the policy refused the owner's leaving,
  // leaving a notice of a workspace never made on every device, and the node leaving until the host stopped.
  it('the owner’s own claim, in it, is refused before anything is said or done', async () => {
    const a = await start(repo());
    const node = a.host.peers!.node;
    const genesis = git(a.host.dir, 'config', 'kuraa.genesis');
    await expect(a.host.fork()).rejects.toThrow('The owner must first give the owner’s role to someone else');
    expect((await node.identity.records()).some((r) => r.kind === 'founded')).toBe(false);
    expect((node as unknown as { left: boolean }).left).toBe(false);
    expect(a.host.peers?.node).toBe(node);
    expect(git(a.host.dir, 'config', 'kuraa.genesis')).toBe(genesis);
    // Nor leaving by itself, by the same words.
    await expect(a.host.peers!.leave()).rejects.toThrow('The owner must first give the owner’s role to someone else');
    expect((node as unknown as { left: boolean }).left).toBe(false);
  });

  it('an admin invites someone who lost their identity back in their place: whoever joins by the link takes it, the old one out (0738)', async () => {
    const { a, b } = await pair();
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    await a.host.peers!.setGroupRole('field', bo, 'member');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(bo, 'field') === 'member', 15_000, 'Bo in field');
    // Never the owner's place (founded again instead), nor anyone's not in it.
    await expect(a.host.peers!.inviteLink({ hours: 24, once: false, place: ada })).rejects.toThrow('owner');
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false, place: bo });
    expect(decodeLink(link).once).toBe(true);
    // Bo's new identity joins by it, on a computer of theirs.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: link, name: 'bee-again', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    const boNew = (await c.host.peers!.node.me())!.id;
    await until(async () => {
      const p = (await a.host.peers!.node.policy()).policy;
      return p.role(boNew) === 'member' && p.role(boNew, 'field') === 'member' && p.role(bo) === null;
    }, 30_000, 'Bo’s new identity in Bo’s place, the old one out');
    // Given once: the link's place let go of.
    await until(async () => !(await a.host.peers!.node.identity.links()).some((l) => l.place), 15_000, 'the link’s place let go of');
    await until(async () => (await a.host.peers!.people()).people.find((p) => p.id === boNew)?.continues?.id === bo, 15_000, 'shown as continuing Bo');
  }, 120_000);

  it('a member claims it for an owner who lost everything, and hands it back to their new identity by a link: the owner’s places and role theirs as they join (0862)', async () => {
    const { a, b } = await pair();
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    mkdirSync(join(a.host.dir, 'field'), { recursive: true });
    await a.host.peers!.setGroupRole('field', ada, 'member');
    await a.host.peers!.setPermissions('field/', { write: [ada], read: [ada, bo] });
    await until(async () => (await b.host.peers!.node.policy()).policy.mayWrite(ada, 'field/day.md') && !(await b.host.peers!.node.policy()).policy.mayWrite(bo, 'field/day.md'), 15_000, 'Bo sees field as Ada’s');
    // Not before a claim, nor by anyone but its owner.
    await expect(b.host.peers!.inviteLink({ hours: 24, once: false, owner: true })).rejects.toThrow('Only the owner of this claim');
    // Bo, a member, claims it in Ada's place, contesting it (0753): nothing of hers swapped to him.
    await b.host.fork();
    expect((await b.host.peers!.people()).handBack).toEqual({ owner: { id: ada, name: 'Ada' } });
    const link = await b.host.peers!.inviteLink({ hours: 24, once: false, owner: true });
    expect(decodeLink(link).once).toBe(true);
    expect((await b.host.peers!.people()).handBack?.invited).toBeGreaterThan(0);
    // Ada's new identity joins by it, on a new computer of hers.
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-n-'));
    dirs.push(parent);
    const dirN = join(parent, 'notes');
    await joinWorkspace({ dir: dirN, invitation: link, name: 'ada-again', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const n = await start(dirN);
    const adaNew = (await n.host.peers!.node.me())!.id;
    await until(async () => {
      const p = (await b.host.peers!.node.policy()).policy;
      return p.owner === adaNew && p.role(adaNew, 'field') === 'member' && p.mayWrite(adaNew, 'field/day.md');
    }, 30_000, 'the claim handed to Ada’s new identity: her places and the owner’s role');
    const { policy } = await b.host.peers!.node.policy();
    expect(policy.role(bo)).toBe('admin');
    expect(policy.mayWrite(bo, 'field/day.md')).toBe(false);
    expect(policy.readFor('field/day.md')?.audience).toEqual(expect.arrayContaining([adaNew, bo]));
    // Given once, and no longer Bo's to hand on.
    await until(async () => !(await b.host.peers!.node.identity.links()).some((l) => l.owner), 15_000, 'the link’s hand-back let go of');
    expect((await b.host.peers!.people()).handBack).toBeUndefined();
    await until(async () => (await n.host.peers!.node.policy()).policy.owner === adaNew, 30_000, 'Ada’s new computer sees her its owner');
  }, 120_000);
});

describe('equal members, and forks', () => {
  it('let only admins invite and remove: a link puts its holder in as a member unless it says admin (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    // A workspace made now: its genesis names Ada its admin, and is pinned.
    expect((await a.host.peers!.people()).people).toEqual([{ id: ada.id, role: 'owner', name: 'Ada', devices: [a.host.peers!.node.myKey], you: true, changes: true }]);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    // Where the policy begins, as each works it out from the records (0746): the same start on both.
    expect(await b.host.peers!.node.identity.pin()).toBe(await a.host.peers!.node.identity.pin());
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(a, bo.id)) === 'member' && (await role(b, bo.id)) === 'member', 15_000, 'Bo a member on both');
    // A member may not invite, nor remove a device, nor make himself an admin.
    await expect(b.host.peers!.inviteLink({ hours: 1, once: true })).rejects.toThrow('Only an admin');
    await expect(b.host.peers!.removeDevice(a.host.peers!.node.myKey)).rejects.toThrow('removed by its own person');
    await expect(b.host.peers!.setRole(bo.id, 'admin')).rejects.toThrow('owner');
    expect((await api(b, `/api/peers/devices/${a.host.peers!.node.myKey}`, { method: 'DELETE' })).status).toBe(403);
    // Ada, the owner, makes him an admin: then he may invite, but only as members (admins are the owner's to make: 0070),
    // among those who may change it (0728).
    expect((await a.host.peers!.people()).people.find((p) => p.id === ada.id)?.role).toBe('owner');
    await a.host.peers!.setRole(bo.id, 'admin');
    await until(async () => (await role(b, bo.id)) === 'admin', 15_000, 'Bo an admin on his device');
    expect(decodeLink(await b.host.peers!.inviteLink({ hours: 1, once: true })).grant).toMatchObject({ group: 'can-change', role: 'member' });
    await expect(b.host.peers!.inviteLink({ hours: 1, once: true, role: 'admin' })).rejects.toThrow('owner');
    await expect(b.host.peers!.setRole(ada.id, 'member')).rejects.toThrow('owner');
    await expect(b.host.peers!.removePerson(ada.id)).rejects.toThrow('owner');
    // The owner stays: she cannot take herself out; she takes Bo out, with his device.
    await expect(a.host.peers!.removePerson(ada.id)).rejects.toThrow('owner');
    await a.host.peers!.removePerson(bo.id);
    expect(await role(a, bo.id)).toBeNull();
    await until(async () => (await b.host.peers!.status()).removed, 15_000, 'Bo’s device removed');
  });

  // 0659: someone taken out held the link for anyone they joined by, whole, and could join again by it from a new
  // device (or as someone new), welcomed with the secret made anew to keep them out. Revoked as they are taken out, and
  // unlinked in the policy; the others stay open, unless the admin asks to close them all (0676), revoked and unlinked too.
  it.each([false, true])('revoke the link a person taken out joined by, and the others where asked (%s) (0659, 0676)', async (closeLinks) => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const theirs = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const other = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: theirs, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    const role = async (h: RunningHost, id: string) => (await h.host.peers!.people()).people.find((p) => p.id === id)?.role ?? null;
    await until(async () => (await role(a, bo.id)) === 'member', 15_000, 'Bo a member');
    const state = async (code: string) => (await a.host.peers!.links()).find((l) => l.id === decodeLink(code).id)?.state;
    expect(await state(theirs)).toBe('active');
    await a.host.peers!.removePerson(bo.id, { closeLinks });
    // The link Bo joined by: revoked on record and unlinked, so no device lets anyone in by it, whoever holds it.
    expect(await state(theirs)).toBe('revoked');
    expect((await a.host.peers!.node.identity.policy()).unlinked.has(decodeLink(theirs).id)).toBe(true);
    expect(await a.host.peers!.node.identity.refuseGrant(decodeLink(theirs))).toBe('the link was revoked');
    // The one he did not join by: open, unless asked to close every one (0676).
    expect(await state(other)).toBe(closeLinks ? 'revoked' : 'active');
    expect(await a.host.peers!.node.identity.refuseGrant(decodeLink(other))).toBe(closeLinks ? 'the link was revoked' : null);
    expect((await a.host.peers!.node.identity.policy()).unlinked.has(decodeLink(other).id)).toBe(closeLinks);
    await until(async () => (await b.host.peers!.status()).removed, 15_000, 'Bo’s device removed');
  });

  // The audit of 2026-12: someone taken out kept the link their device had to the device that took them out, and a
  // device that paid no heed to being out went on fetching from it and hearing its rooms.
  it('let go of the link of someone taken out, even if their device pays no heed: nothing more is fetched by it (0072)', async () => {
    const { a, b, dirB } = await pair();
    const aKey = a.host.peers!.node.myKey;
    const bKey = b.host.peers!.node.myKey;
    const bo = (await personFor(dirB)).id;
    await until(() => !!a.host.peers!.node.links.get(bKey)?.accepted && !!b.host.peers!.node.links.get(aKey)?.accepted, 15_000, 'the two linked');
    const remote = git(dirB, 'remote');
    expect(await b.host.peers!.node.fetch(remote)).toBe(true);
    // Bo's device takes none of the records it is sent: it does not hear it is out, and keeps its link.
    (b.host.peers!.node as unknown as { takeRecords: () => Promise<void> }).takeRecords = async () => undefined;
    await a.host.peers!.removePerson(bo);
    // At once, while it is told: nothing served it.
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
    // Then let go of, and not let in again.
    await until(() => !a.host.peers!.node.links.get(bKey)?.accepted, 5_000, 'Bo’s link let go of');
    await new Promise((r) => setTimeout(r, 3000));
    expect(a.host.peers!.node.links.get(bKey)?.accepted ?? false).toBe(false);
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
  }, 60_000);

  it('let someone only read, by their invite or an admin’s tick, through an ordinary group and rule (0508); a link made before still lets its holder change things (0729)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    expect((await a.host.peers!.people()).changers).toBe('everyone');
    // A link for someone who may change it, while everyone may: among those who may all the same (0729).
    const changing = await a.host.peers!.inviteLink({ hours: 24, once: true });
    expect(decodeLink(changing).grant?.group).toBe('can-change');
    expect(await a.host.peers!.people()).toMatchObject({ changers: 'everyone', changersGroup: 'can-change' });
    // A link for someone who only reads: those in the workspace now (Ada) chosen first, the link into the workspace alone.
    const reading = await a.host.peers!.inviteLink({ hours: 24, once: true, changes: false });
    expect(decodeLink(reading).grant?.group).toBe('workspace');
    const chosen = await a.host.peers!.people();
    expect(chosen).toMatchObject({ changers: 'chosen', changersGroup: 'can-change' });
    expect(chosen.people.find((p) => p.id === ada.id)?.changes).toBe(true);
    expect((await a.host.peers!.rules()).permissions).toContainEqual({ path: '', private: false, write: ['admins', 'group:can-change'], read: null });
    // A link for someone who may change it puts them among the chosen; an admin's is never one who only reads.
    expect(decodeLink(await a.host.peers!.inviteLink({ hours: 24, once: true })).grant?.group).toBe('can-change');
    await expect(a.host.peers!.inviteLink({ hours: 24, once: true, role: 'admin', changes: false })).rejects.toThrow('An admin can always change');

    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: changing, name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 15_000, 'Bo in the workspace');
    // By the link made before the people were chosen: he may change it (0729).
    expect((await a.host.peers!.people()).people.find((p) => p.id === bo.id)?.changes).toBe(true);
    await until(async () => (await b.host.peers!.access('notes.md')).canWrite, 15_000, 'Bo may change it by his link');
    // Unticked: read only.
    await a.host.peers!.setChanges(bo.id, false);
    expect((await a.host.peers!.people()).people.find((p) => p.id === bo.id)?.changes).toBe(false);
    // On Bo's device: read only, told so with whom to ask; no file marked for it.
    await until(async () => !(await b.host.peers!.access('notes.md')).canWrite, 15_000, 'read only on Bo’s device');
    expect((await b.host.peers!.access('notes.md')).onlyReading).toEqual(['Ada']);
    // Nor may he make a file, at the top or in a folder; Ada may.
    expect(await b.host.peers!.mayMake('')).toBe(false);
    expect(await b.host.peers!.mayMake('chapters')).toBe(false);
    expect(await a.host.peers!.mayMake('')).toBe(true);
    expect((await b.host.peers!.marks(['notes.md'])).files.get('notes.md')).toBeUndefined();
    await expect(b.host.peers!.setChanges(bo.id, true)).rejects.toThrow();
    await expect(a.host.peers!.setChanges(ada.id, false)).rejects.toThrow('An admin can always change');

    // Ticked: Bo may change it.
    await a.host.peers!.setChanges(bo.id, true);
    await until(async () => (await b.host.peers!.access('notes.md')).canWrite, 15_000, 'Bo may change it');
    expect(await b.host.peers!.mayMake('')).toBe(true);
    // Everyone again: the rule gone, the group kept for the links made meanwhile (0729), named so it is not listed.
    await a.host.peers!.setChangers('everyone');
    expect(await a.host.peers!.people()).toMatchObject({ changers: 'everyone', changersGroup: 'can-change' });
    // Chosen again: the same group, everyone in it at once, so no one's say changed.
    await a.host.peers!.setChangers('chosen');
    const again = await a.host.peers!.people();
    expect(again).toMatchObject({ changers: 'chosen', changersGroup: 'can-change' });
    expect(again.people.every((p) => p.changes)).toBe(true);
    // A Default permission of another shape: shown as set, and neither switch nor link changes it.
    await a.host.peers!.setRule('', [ada.id]);
    expect((await a.host.peers!.people()).changers).toBe('set');
    await expect(a.host.peers!.setChanges(bo.id, false)).rejects.toThrow('Default permission');
    await expect(a.host.peers!.inviteLink({ hours: 24, once: true, changes: false })).rejects.toThrow('Default permission');
  }, 90_000);

  it('keep what someone may not change as it was (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    mkdirSync(join(dirA, 'chapters'));
    writeFileSync(join(dirA, 'chapters', 'one.md'), '# One\n\nAda’s.\n');
    git(dirA, 'add', '-A');
    git(dirA, 'commit', '-q', '-m', 'Chapter one');
    const a = await start(dirA, { person: ada });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === bo.id), 15_000, 'Bo in the workspace');
    // Only Ada may change chapters/.
    await a.host.peers!.setRule('chapters/', [ada.id]);
    await until(async () => !(await b.host.peers!.access('chapters/one.md')).canWrite, 15_000, 'the rule on Bo’s device');
    expect((await b.host.peers!.access('chapters/one.md')).rule).toEqual({ path: 'chapters/', by: ['Ada'], who: [ada.id] });
    expect((await b.host.peers!.access('notes.md')).canWrite).toBe(true);
    await expect(b.host.peers!.setRule('', [bo.id])).rejects.toThrow('Only an admin');

    // Bo adds a chapter: the app refuses it as he asks (1000 R1). His host commits it anyway (as an older one would have),
    // signed as his; and a note where anyone may.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapters/two.md', content: '# Two\n\nBo’s.\n' }) })).status).toBe(403);
    expect(existsSync(join(dirB, 'chapters', 'two.md'))).toBe(false);
    writeFileSync(join(dirB, 'chapters', 'two.md'), '# Two\n\nBo’s.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['chapters/two.md'], 'Create chapters/two.md'));
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'bo.md', content: '# Bo’s note\n' }) })).status).toBe(201);
    // His note comes in; his chapter does not: Ada's copy keeps chapters/ as it was, and the merge says why. Each of
    // his commits may come on its own (a sealed workspace's, as every new one is: 0778), each merged: the merge that
    // took his chapter says so, not the last.
    await until(() => existsSync(join(dirA, 'bo.md')), 20_000, 'Bo’s note on Ada’s device');
    await until(() => /Kept chapters\/two\.md as it was: not Bo to change/.test(git(dirA, 'log', '--merges', '--format=%B')), 20_000, 'Bo’s chapter kept out');
    expect(existsSync(join(dirA, 'chapters', 'two.md'))).toBe(false);
    // Ada's merge reaches Bo's device: his copy has the chapter no longer either.
    await until(() => !existsSync(join(dirB, 'chapters', 'two.md')), 20_000, 'Bo’s copy in step');
    // Nothing is offered in its place: what he may not change, he reads (0072).
    expect((await b.host.peers!.access('chapters/one.md'))).not.toHaveProperty('suggestions');
    // But his chapter is not lost: in the file's history, as changes not kept, on both devices; and he is told.
    const history = async (h: RunningHost) => ((await (await api(h, `/api/history?path=${encodeURIComponent('chapters/two.md')}`)).json()) as { commits: { hash: string; kind: string }[] }).commits;
    const [notKept] = await history(a);
    expect(notKept).toMatchObject({ kind: 'not-kept' });
    expect(await (await api(a, `/api/history/${notKept!.hash}?path=${encodeURIComponent('chapters/two.md')}`)).text()).toBe('# Two\n\nBo’s.\n');
    expect((await history(b)).map((c) => c.kind)).toContain('not-kept');
    expect((await b.host.peers!.access('chapters/two.md')).notKept.map((n) => n.commit)).toEqual([notKept!.hash]);
    expect((await a.host.peers!.access('chapters/two.md')).notKept).toEqual([]);
  });

  it('take live edits only from those who may change the document; theirs reach everyone (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const adaP = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const boP = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: adaP });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: boP, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: boP });
    await until(async () => (await a.host.peers!.people()).people.some((p) => p.id === boP.id), 15_000, 'Bo in the workspace');
    await a.host.peers!.setRule('notes.md', [adaP.id]);
    await until(async () => !(await b.host.peers!.access('notes.md')).canWrite, 15_000, 'the rule on Bo’s device');
    const [ca, cb] = await Promise.all([connect(a, ADA), connect(b, BO)]);
    const [ada, bo] = await together({ c: ca, h: a, user: ADA }, { c: cb, h: b, user: BO }) as [HeadlessClient, HeadlessClient];
    ada.write(insertAt(ada.read(), 'The tide', 'Ada: '));
    await until(() => bo.read().textContent.includes('Ada: '), 15_000, 'Ada’s edit on Bo’s device');
    // Bo types anyway (as an app that let him would): his room has it, Ada's does not take it.
    bo.write(insertAt(bo.read(), 'It rained', 'Bo: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(ada.read().textContent).not.toContain('Bo: ');
    // Ada's device commits the room: hers to change.
    await until(() => file(dirA).includes('Ada: The tide') && git(dirA, 'status', '--porcelain') === '', 20_000, 'Ada’s edit committed');
    expect(file(dirA)).not.toContain('Bo: ');
  });

  it('give a file read only by some to them alone: never to anyone else, not even its objects (0066)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const cy = await createPerson('Cy', join(people, 'cy', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const join_ = async (who: typeof bo, name: string) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: who, signing: signingKeys.get(dir) });
      return { dir, h: await start(dir, { person: who }) };
    };
    const { dir: dirB, h: b } = await join_(bo, 'bee');
    const { dir: dirC, h: c } = await join_(cy, 'cee');
    await until(async () => (await a.host.peers!.people()).people.length === 3, 15_000, 'all three in');

    // Ada writes a plan, and gives it to herself and Bo alone.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    // With an image of its own (0109), everyone's while the plan is.
    const addImage = (name: string) => api(a, `/api/images?doc=plan.md&name=${name}`, { method: 'POST', body: new Uint8Array(PIXEL) });
    expect(await (await addImage('venue.png')).json()).toMatchObject({ path: 'plan.md.files/venue.png' });
    await until(() => existsSync(join(dirC, 'plan.md')), 20_000, 'the plan, first everyone’s, on Cy’s device');
    const res = await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada.id, bo.id] }) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { readers: { words: string } }).readers.words).toBe('You and Bo');
    // Off the workspace's own branch, into a space of its own; plain git sees nothing out of place.
    expect(git(dirA, 'ls-tree', '--name-only', 'HEAD')).not.toContain('plan.md');
    expect(git(dirA, 'status', '--porcelain')).toBe('');
    expect(git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/')).toMatch(/^refs\/spaces\/[0-9a-f]{32}\/heads\/main$/);
    // Its own files went with it (0109); one added now goes straight there, never on the workspace's own branch.
    expect(await (await addImage('cake.png')).json()).toMatchObject({ path: 'plan.md.files/cake.png' });
    const space = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    expect(git(dirA, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('plan.md.files');
    expect(git(dirA, 'ls-tree', '-r', '--name-only', space).split('\n').sort()).toEqual(['plan.md', 'plan.md.files/cake.png', 'plan.md.files/venue.png']);
    expect(git(dirA, 'status', '--porcelain')).toBe('');

    // Bo's device has it, read from the space; the file list says who reads it.
    const treeOf = async (h: RunningHost) => ((await (await api(h, '/api/tree')).json()) as { files: { path: string; readers?: string }[] }).files;
    await until(async () => (await treeOf(b)).some((f) => f.path === 'plan.md' && f.readers), 20_000, 'the plan in a space on Bo’s device');
    expect(readFileSync(join(dirB, 'plan.md'), 'utf8')).toContain('Friday');
    await until(() => existsSync(join(dirB, 'plan.md.files/cake.png')), 20_000, 'the plan’s image on Bo’s device');
    const treeB = { files: await treeOf(b) };
    expect(treeB.files.find((f) => f.path === 'plan.md')?.readers).toBe('You and Ada');
    expect(((await (await api(b, '/api/features/search/search?q=surprise')).json()) as { files: { path: string }[] }).files.map((f) => f.path)).toContain('plan.md');
    // Bo changes it: it comes back to Ada, in the space.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    await until(() => readFileSync(join(dirA, 'plan.md'), 'utf8').includes('cake'), 20_000, 'Bo’s change on Ada’s device');
    expect(git(dirA, 'status', '--porcelain')).toBe('');

    // Code run for a document everyone reads does not see the plan; code run for the plan sees everything.
    expect(await a.host.hiddenFrom('notes.md')).toEqual(['plan.md', 'plan.md.files/cake.png', 'plan.md.files/venue.png']);
    expect(await a.host.hiddenFrom('plan.md')).toEqual([]);

    // Cy's device: the old version, from when everyone read it, is still in the history it has; the space, nothing of it.
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'Cy connected');
    await c.host.peers!.syncAll();
    await new Promise((r) => setTimeout(r, 1500));
    await c.host.peers!.syncAll();
    expect(git(dirC, 'for-each-ref', 'refs/spaces/', 'refs/kuraa/peer-spaces/')).toBe('');
    const cakeBlob = git(dirA, 'rev-parse', `${git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/')}:plan.md`);
    expect(() => git(dirC, 'cat-file', '-e', cakeBlob)).toThrow();
    const treeC = (await (await api(c, '/api/tree')).json()) as { files: { path: string }[] };
    expect(treeC.files.map((f) => f.path)).not.toContain('plan.md');
    expect(((await (await api(c, '/api/features/search/search?q=cake')).json()) as { files: { path: string }[] }).files).toEqual([]);
    // Its file went from Cy's working tree with the workspace's branch, and its own files with it; the later image never came.
    await until(() => !existsSync(join(dirC, 'plan.md')), 20_000, 'the plan gone from Cy’s copy');
    await until(() => !existsSync(join(dirC, 'plan.md.files/venue.png')), 20_000, 'the plan’s first image gone from Cy’s copy');
    expect(existsSync(join(dirC, 'plan.md.files/cake.png'))).toBe(false);
  });

  it('let a person remove their own computer, admin or not; no one else’s (0068)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    // Bo, a member, on two computers.
    const joinAs = async (name: string) => {
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      signingKeys.set(dir, crypto.keyPair());
      await joinWorkspace({ dir, invitation: await inviteFrom(a), name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dir) });
      return start(dir, { person: bo });
    };
    const laptop = await joinAs('laptop');
    const desk = await joinAs('desk');
    const deskKey = desk.host.peers!.node.myKey;
    await until(async () => (await laptop.host.peers!.people()).people.find((p) => p.id === bo.id)?.devices.includes(deskKey) ?? false, 20_000, 'Bo’s desk known as his on his laptop');
    // Not Ada's computer: not his to remove.
    await expect(laptop.host.peers!.removeDevice(a.host.peers!.node.myKey)).rejects.toThrow('removed by its own person');
    // His desk, lost: removed from his laptop, and Ada's device takes it.
    await laptop.host.peers!.removeDevice(deskKey);
    await until(async () => (await a.host.peers!.node.identity.removed()).includes(deskKey), 20_000, 'Ada’s device took the removal');
    await until(async () => (await desk.host.peers!.status()).removed, 20_000, 'the desk knows');
  });

  describe('a device of yours removed, signing in again (0433)', () => {
    /**
     * Ada on two computers in one workspace: her laptop (the first) and her phone, each with a signing key of its own; the
     * phone removed on the laptop, `retired` (0433: it may come back) or as one that may be in someone else's hands,
     * whose removal carries the workspace's secret anew (0916).
     */
    async function adaTwice(o: { retired?: boolean } = {}) {
      const home = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
      dirs.push(home);
      const ada = await createPerson('Ada', join(home, 'ada', 'person.json'));
      const dirA = repo();
      const a = await start(dirA, { person: ada });
      const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
      dirs.push(parent);
      const dirB = join(parent, 'notes');
      await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'phone', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: ada });
      const b = await start(dirB, { person: ada });
      const phone = b.host.peers!.node.myKey;
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online), 20_000, 'the phone online on the laptop');
      // Removed on the laptop, as Account's Remove… does: the phone's key revoked by Ada's identity (in tests the
      // identity is given, so Peers.revokeOwn, which reads it from its file, is done here by hand).
      const old = signingKeyFor(dirB).publicKey.toString('hex');
      const before = git(dirA, 'config', 'kuraa.secret');
      const node = a.host.peers!.node;
      await node.identity.revokeKey(ada.id, ada.publicKey.toString('hex'), old, crypto.sign(revokeKeyMessage(old), ada.secretKey!).toString('hex'), await node.tipsApart(), { secret: !o.retired });
      await node.membersChanged();
      await until(async () => (await b.host.peers!.status()).removed, 20_000, 'the phone takes its removal');
      return { ada, a, b, dirA, dirB, phone, old, before };
    }

    /** The phone signed in again: a new signing key, and its copy started again (as Host.comeBack does). */
    async function signInAgain(b: RunningHost, dirB: string, ada: Person): Promise<RunningHost> {
      signingKeys.set(dirB, crypto.keyPair());
      await b.close();
      hosts.splice(hosts.indexOf(b), 1);
      return start(dirB, { person: ada });
    }

    it('takes it back once it signs with a new key, and what it changes reaches the others', async () => {
      const { ada, a, b, dirA, dirB, phone, old, before } = await adaTwice({ retired: true });
      // Retired: its removal carried no new secret, so it finds the laptop by the one it knows.
      expect(git(dirA, 'config', 'kuraa.secret')).toBe(before);
      expect(await b.host.peers!.status()).toMatchObject({ removed: true, mayComeBack: true, mayFoundAlone: false });
      expect((await a.host.peers!.status()).devices.some((d) => d.key === phone)).toBe(false);
      const again = await signInAgain(b, dirB, ada);
      expect(signingKeyFor(dirB).publicKey.toString('hex')).not.toBe(old);
      expect((await again.host.peers!.status()).removed).toBe(false);
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online), 30_000, 'the laptop takes the phone back');
      expect(await a.host.peers!.node.identity.removed()).not.toContain(phone);
      // Its old key stays revoked on the laptop.
      expect((await a.host.peers!.node.identity.cutKeys()).has(old)).toBe(true);
      expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'back.md', content: '# Back\n' }) })).status).toBe(201);
      await until(() => existsSync(join(dirA, 'back.md')), 30_000, 'the phone’s new document on the laptop');
    });

    it('puts back what it wrote and had not sent before it was signed in again, on every device, with what the others changed (1005)', async () => {
      const { ada, a, b, dirA, dirB } = await adaTwice({ retired: true });
      // Written on the phone, never sent: a new document, and a change to one both have, which the laptop changes elsewhere.
      const post = (h: RunningHost, path: string, content: string) => api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
      const both = readdirSync(dirB).filter((f) => f.endsWith('.md'))[0]!;
      const text = readFileSync(join(dirB, both), 'utf8');
      expect(readFileSync(join(dirA, both), 'utf8')).toBe(text);
      expect((await post(b, 'unsent.md', '# Unsent\n')).status).toBe(201);
      writeFileSync(join(dirB, both), `${text.trimEnd()}\n\nFrom the phone.\n`);
      await b.host.serial((turn) => b.host.commitPaths(turn, [both], 'On the phone'));
      expect((await post(a, 'laptop.md', '# Laptop\n')).status).toBe(201);
      const again = await signInAgain(b, dirB, ada);
      for (const [dir, whose] of [[dirA, 'laptop'], [dirB, 'phone']] as const) {
        await until(() => ['unsent.md', 'laptop.md'].every((f) => existsSync(join(dir, f))) && readFileSync(join(dir, both), 'utf8').includes('From the phone.'), 40_000, `all of it on the ${whose}`);
      }
      // By a commit of its key now; and once: taken away since, it stays away.
      // (Its files come to the folder a moment before the branch is moved to the commit that has them.)
      await until(() => git(dirA, 'log', '--format=%s', '--', 'unsent.md').split('\n').includes('Put back what this device wrote before it was signed in again'), 20_000, 'put back by a commit of its own');
      rmSync(join(dirA, 'unsent.md'));
      await a.host.serial((turn) => a.host.commitPaths(turn, ['unsent.md'], 'Not wanted'));
      await until(() => !existsSync(join(dirB, 'unsent.md')), 20_000, 'taken away on the phone');
      expect((await post(again, 'later.md', '# Later\n')).status).toBe(201);
      await until(() => existsSync(join(dirA, 'later.md')), 20_000, 'the phone’s next document');
      expect(existsSync(join(dirA, 'unsent.md'))).toBe(false);
    });

    it('still says what its key is, started again while out: You is told it was removed (the iPhone of 21 December)', async () => {
      const { ada, b, dirB, old } = await adaTwice({ retired: true });
      // Started again with the key revoked: it finds itself out as it starts, and syncs with no one.
      await b.close();
      hosts.splice(hosts.indexOf(b), 1);
      const out = await start(dirB, { person: ada });
      expect(await out.host.peers!.status()).toMatchObject({ removed: true, mayComeBack: true });
      // What Settings › You reads (personInfo): its key cut, and the workspace's word that it may come back.
      expect((await out.host.peers!.keysOf(ada.id)).cut).toContain(old);
      expect(await out.host.person.removedHere()).toBe(true);
      // Signed in again: no longer said to be removed.
      const again = await signInAgain(out, dirB, ada);
      expect(await again.host.person.removedHere()).toBe(false);
    });

    // Until 1040 it was never taken back that way once the workspace had a new secret: it looked for the others by the
    // secret it knew and found no one, and came back only by Reconnect… (1025), which gave it the secret from your
    // list. What lets it back is its person's identity vouching for a new key of its, which whoever holds a device
    // removed cannot have; the secret was no second lock, only the reason it was not found.
    it('takes it back once its person’s identity vouches for a new key of its, though the workspace has a new secret meanwhile (1040)', async () => {
      const { ada, a, b, dirA, dirB, phone, before } = await adaTwice();
      // Its removal carried the workspace's secret anew (0916), sealed to no key of its.
      const now = git(dirA, 'config', 'kuraa.secret');
      expect(now).not.toBe(before);
      // It is told it was removed, though it knows only the secret of before.
      await until(async () => (await b.host.peers!.status()).removed, 30_000, 'the phone to learn it was removed');
      const again = await signInAgain(b, dirB, ada);
      expect((await again.host.peers!.status()).removed).toBe(false);
      // Under its own key it reaches the laptop, shows its new key, and is handed the secret.
      await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === phone && d.online), 30_000, 'the laptop takes the phone back');
      expect(await a.host.peers!.node.identity.removed()).not.toContain(phone);
      await until(() => git(dirB, 'config', 'kuraa.secret') === now, 20_000, 'the phone has the new secret');
    });
  });

  it('meets the others though the link it joined by, kept from long ago, is of a form no longer read (0761: the Mac of 21 December)', async () => {
    const { a, b, dirA, dirB } = await pair();
    const bee = b.host.peers!.node.myKey;
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    // As a Kuraa before 0761 wrote it: text, its fields joined by `|`.
    writeFileSync(join(dirB, '.git', 'kuraa', 'joined-link'), `kuraa-invite:${Buffer.from(Array.from({ length: 12 }, (_, i) => `field${i}`).join('|')).toString('base64url')}\n`);
    const again = await start(dirB);
    // Each has the other online: the one with the old link said who it is, not only heard.
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === bee && d.online) && (await again.host.peers!.status()).devices.some((d) => d.online), 20_000, 'each sees the other online');
    expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'long-ago.md', content: '# Long ago\n' }) })).status).toBe(201);
    await until(() => existsSync(join(dirA, 'long-ago.md')), 20_000, 'its new document on the other device');
  });

  it('never let one copy on a computer block the other; a copy blocked so is founded again alone, a workspace of its own (0138, 0740)', async () => {
    // Ada's workspace, and a second copy of it on the same computer: her person, the computer's one signing key.
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, signingKeyFor(dirA));
    people.set(dirB, await personFor(dirA));
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'second-copy', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const b = await start(dirB);
    const aKey = a.host.peers!.node.myKey;
    const bKey = b.host.peers!.node.myKey;
    // Each let in by the other, not the second by the first alone: the first may not have let the second in yet on the
    // connection the second says things on (its hello not yet taken, or the connection one of two made at once, the
    // other kept), and what the second says there before is dropped (inbox.ts). The drop of the computer's key below is
    // said once, and from then on the second turns the first away (refuse) and lets its link go a second on (letGo):
    // missed, the first was never out, and the wait for it ran its whole 40 s (CI, 0.26.3 to 0.27.1: 42 s with the retry).
    await until(async () => (await b.host.peers!.status()).devices.some((d) => d.key === aKey && d.online) && (await a.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'the copies meet');
    // Said to be another copy here, and never removed from the other: that would block this computer too.
    expect((await b.host.peers!.status()).devices.find((d) => d.key === aKey)?.thisComputer).toBe(true);
    await expect(b.host.peers!.removeDevice(aKey)).rejects.toMatchObject({ status: 409, message: ANOTHER_COPY_HERE });
    expect((await a.host.peers!.status()).removed).toBe(false);

    // As a kuraa from before let it: the computer's key dropped from one copy. Both are out, for good.
    const key = signingKeyFor(dirA);
    await b.host.peers!.node.identity.dropKey(key.publicKey.toString('hex'), [], key);
    await b.host.peers!.node.membersChanged();
    await until(async () => (await a.host.peers!.status()).removed, 20_000, 'the first copy takes its removal');
    expect((await b.host.peers!.status()).removed).toBe(true);
    // Started again, it is out still, and claiming it is suggested (0740, 0753). It listens a while before it closes
    // (1039: the others may read otherwise), nothing of its work given to anyone meanwhile.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const again = await start(dirA);
    const status = await again.host.peers!.status();
    expect(status).toMatchObject({ removed: true, mayFoundAlone: true });
    expect(again.host.peers!.node.heldBack(bKey)).toBe(true);

    // Claimed: a workspace of its own, Ada its owner, syncing again; its files and history as they were.
    const commit = head(dirA);
    expect((await api(again, '/api/peers/fork', { method: 'POST', body: '{}' })).status).toBe(200);
    const fresh = await again.host.peers!.status();
    expect(fresh).toMatchObject({ removed: false, mayFoundAlone: false });
    expect(fresh.people.people).toEqual([expect.objectContaining({ id: (await personFor(dirA)).id, role: 'owner', you: true })]);
    expect(swarmOf(again)).toBeTruthy();
    expect(again.host.peers!.node.heldBack(bKey)).toBe(false);
    expect(head(dirA)).toBe(commit);
    expect(file(dirA)).toBe(NOTES);
    expect((await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'afresh.md', content: '# Afresh\n' }) })).status).toBe(201);
    // The other copy, still out, is never let in.
    expect(fresh.devices.some((d) => d.online)).toBe(false);
  });

  it('keep permissions on files and folders: a private folder’s new files in its space, never public; rules go with renames (0069)', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const ada = await createPerson('Ada', join(people, 'ada', 'person.json'));
    const bo = await createPerson('Bo', join(people, 'bo', 'person.json'));
    const dirA = repo();
    const a = await start(dirA, { person: ada });
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    signingKeys.set(dirB, crypto.keyPair());
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo, signing: signingKeys.get(dirB) });
    const b = await start(dirB, { person: bo });
    await until(async () => (await a.host.peers!.people()).people.length === 2, 15_000, 'Bo in');

    // Ada: plans/ is read by her and Bo, and changed by her alone.
    await a.host.peers!.setPermissions('plans/', { read: [ada.id, bo.id], write: [ada.id] });
    const policy = await a.host.peers!.node.identity.policy();
    // Private: named by its hash, though Ada's overview names it.
    expect([...policy.perms.keys()]).toEqual([expect.stringMatching(/^h:[0-9a-f]{64}$/)]);
    expect((await a.host.peers!.permissions('plans/')).own).toEqual({ write: [ada.id], read: [ada.id, bo.id].sort() });
    // A new file in it goes into the space at once: never onto the workspace's branch.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plans/party.md', content: '# Party\n' }) })).status).toBe(201);
    expect(git(dirA, 'log', '--all', '--format=%H', '--', 'plans/party.md').split('\n').filter(Boolean).every((c) => !git(dirA, 'branch', '--contains', c))).toBe(true);
    expect(a.host.spaceOf('plans/party.md')).not.toBeNull();
    expect((await a.host.peers!.rules()).permissions).toEqual([{ path: 'plans/', private: true, write: [ada.id], read: [ada.id, bo.id].sort() }]);
    await until(() => existsSync(join(dirB, 'plans', 'party.md')), 20_000, 'the plan on Bo’s device');

    // Renamed, it stays in its space.
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'plans/party.md', to: 'plans/fiesta.md' }) })).status).toBe(200);
    expect(a.host.spaceOf('plans/fiesta.md')).not.toBeNull();
    expect(git(dirA, 'ls-tree', '-r', '--name-only', 'HEAD')).not.toContain('plans/');
    await until(() => existsSync(join(dirB, 'plans', 'fiesta.md')) && !existsSync(join(dirB, 'plans', 'party.md')), 20_000, 'renamed on Bo’s device');

    // A file with a permission of its own: Bo may not move it (it would be left behind); Ada's move takes it along.
    await a.host.peers!.setPermissions('notes.md', { write: [ada.id] });
    await until(async () => !!(await b.host.peers!.node.identity.policy()).permAt('notes.md'), 15_000, 'the permission on Bo’s device');
    const refused = await api(b, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'field.md' }) });
    expect(refused.status).toBe(403);
    expect((await refused.json()).error).toMatch(/only an admin can move it/);
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'field.md' }) })).status).toBe(200);
    const after = await a.host.peers!.node.identity.policy();
    expect(after.permAt('notes.md')).toBeNull();
    expect(after.permAt('field.md')?.perm).toEqual({ write: [ada.id] });

    // A file moved into plans/ reads as plans/ says: into its space.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'budget.md', content: '# Budget\n' }) })).status).toBe(201);
    expect((await api(a, '/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'budget.md', to: 'plans/budget.md' }) })).status).toBe(200);
    expect(a.host.spaceOf('plans/budget.md')).toBe(a.host.spaceOf('plans/fiesta.md'));

    // Everything in the workspace (''), through the dialog's routes: read, and given who changes it.
    expect((await api(a, '/api/permissions?path=')).status).toBe(200);
    const everything = await api(a, '/api/permissions', { method: 'POST', body: JSON.stringify({ path: '', write: [ada.id] }) });
    expect(everything.status).toBe(200);
    expect((await everything.json()).own).toMatchObject({ write: [ada.id] });
  });

  it('take a member’s work, and name it by the person whose it is', async () => {
    const people = mkdtempSync(join(tmpdir(), 'kuraa-people-'));
    dirs.push(people);
    const bo = await createPerson('Bo', join(people, 'bo.json'));
    const dirA = repo();
    const a = await start(dirA);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-b-'));
    dirs.push(parent);
    const dirB = join(parent, 'notes');
    await joinWorkspace({ dir: dirB, invitation: await inviteFrom(a), name: 'bee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: bo });
    const b = await start(dirB, { person: bo });
    // A member's work comes in, with no rule to pass.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'chapters/bo.md', content: '# Bo’s\n' }) })).status).toBe(201);
    // In Ada's history, not only on her disk (a slow computer may show the file a moment before the branch moves).
    const brought = () => git(dirA, 'log', '-1', '--format=%H', '--', 'chapters/bo.md');
    await until(() => existsSync(join(dirA, 'chapters', 'bo.md')) && brought() !== '', 15_000, 'Bo’s work on Ada’s device');
    // Signed with Bo's key on his computer, which his identity vouched for: Ada's device names him (by his identity's ID).
    const signer = await commitSigner(a.host.git, brought());
    expect(signer).toBe(signingKeys.get(dirB)!.publicKey.toString('hex'));
    await until(async () => (await a.host.peers!.status()).devices[0]?.person === 'Bo', 15_000, 'Bo named on Ada’s device');
    expect(await a.host.peers!.node.identity.personOf(signer!)).toEqual({ key: bo.id, name: 'Bo' });
  });

  it('spread a new member through the others; the owner removes a computer, a member no one else’s (0070, 0072)', async () => {
    const { a, b, dirA, dirB } = await pair();
    // Ada, the owner, makes Bo an admin; a third device joins by Bo's link (not hers); Ada's learns of it from Bo's.
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(b), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC, { invites: {} });
    await until(() => git(dirA, 'remote').split('\n').includes('cee'), 15_000, 'Ada’s device knows cee through bee');
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 15_000, 'cee meets both');
    // The newest member renames its device; it may not remove anyone else's.
    expect((await api(c, '/api/peers/name', { method: 'POST', body: JSON.stringify({ name: 'Cy’s laptop' }) })).status).toBe(200);
    expect((await c.host.peers!.status()).device.name).toBe('Cy’s laptop');
    // The others call it so too, as Cy wrote it: not by its remote's name there (cee, or cy-s-laptop).
    const cyDevice = (await c.host.peers!.status()).device.key;
    await until(async () => (await a.host.peers!.status()).devices.find((d) => d.key === cyDevice)?.name === 'Cy’s laptop', 15_000, 'Cy’s laptop so named on Ada’s device');
    expect(git(dirA, 'remote').split('\n')).toContain('cee');
    const adaKey = (await a.host.peers!.status()).device.key;
    expect((await api(c, `/api/peers/devices/${adaKey}`, { method: 'DELETE' })).status).toBe(403);
    // Ada, the owner, removes no computer of Cy's (1041: its own person does, everywhere): she takes Cy out, and every
    // device turns his away.
    const cyKey = (await c.host.peers!.status()).device.key;
    await expect(a.host.peers!.removeDevice(cyKey)).rejects.toThrow('removed by its own person');
    await a.host.peers!.removePerson((await c.host.peers!.node.me())!.id);
    // Remotes and their addresses in one read: listed, then asked one by one, Cy's could go in between (CI, 0.23.0).
    await until(() => !git(dirB, 'remote', '-v').includes(`kuraa://${cyKey}`), 20_000, 'Bo’s device forgets Cy’s');
    await until(async () => (await c.host.peers!.status()).removed, 20_000, 'Cy’s device knows it is out');
    await until(async () => !(await c.host.peers!.status()).devices.some((d) => d.online), 20_000, 'Cy’s device is turned away');
    // The others were not removed; it keeps its copy.
    expect((await b.host.peers!.status()).removed).toBe(false);
    expect(file(dirC)).toBe(NOTES);
    // Removing a device that is not a member, or this one, is refused.
    await expect(a.host.peers!.removeDevice('0'.repeat(64))).rejects.toThrow('No such device');
    await expect(a.host.peers!.removeDevice(adaKey)).rejects.toThrow('This is this device');
  });

  // 0136: since 0121 a link is shown without its key's secret half, and its holder proves it holds it; a device that had
  // joined showed the link and no longer the proof, so only the device that let it in, and those that heard, knew it.
  it('let in a device that joined through another, gone offline before the rest heard of it', async () => {
    const { a, b, dirA, dirB } = await pair();
    // Bo an admin, who could have made Ada's link, so his device lets its holder in (0711: a member's leaves it to them).
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    // Bo's device is off while Ada invites Joe and lets him in; then hers is off too.
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'joe', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    expect(git(dirB, 'remote').split('\n')).not.toContain('joe');
    // Joe and Bo meet: Bo's device, which has not heard of Joe, lets him in by the link he holds, as Ada's did.
    const said: string[] = [];
    const again = await startHost({ manifests: standardManifests, features: [searchFeature], dir: dirB, keys: deviceKeysFor(dirB), timings: FAST, peers: { bootstrap: testnet.bootstrap as never, signing: signingKeyFor(dirB), person: await personFor(dirB) }, log: (m) => said.push(m) });
    hosts.push(again);
    const c = await start(dirC);
    const joeKey = (await c.host.peers!.status()).device.key;
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.key === joeKey && d.online), 30_000, `Joe’s device online on Bo’s (${said.filter((m) => m.startsWith('peers:')).join(' | ')})`);
    await until(async () => (await c.host.peers!.status()).devices.some((d) => d.online), 15_000, 'Bo’s device online on Joe’s');
    // In the workspace there as a person, and work goes both ways.
    await until(async () => (await again.host.peers!.people()).people.some((p) => p.name === 'joe' || p.name === 'Joe'), 15_000, 'Joe a person of the workspace on Bo’s device');
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-joe.md', content: '# From Joe\n' }) });
    await until(() => existsSync(join(dirB, 'from-joe.md')), 20_000, 'Joe’s file on Bo’s device');
    await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => existsSync(join(dirC, 'from-bo.md')), 20_000, 'Bo’s file on Joe’s device');
    // Once Bo's device has said it holds Joe's join, Joe's shows it the proof no longer (it would be welcomed again each time).
    const joined = decodeLink((await c.host.peers!.node.identity.joinedLink())!);
    const boKey = (await again.host.peers!.status()).device.key;
    await until(() => c.host.peers!.node.identity.holdsJoin(boKey, joined.id, signingKeyFor(dirC).publicKey.toString('hex')), 20_000, 'Bo’s device said to hold Joe’s join');
    // Ada's device back: one workspace, all three in it.
    const back = await start(dirA);
    await until(() => existsSync(join(dirA, 'from-joe.md')) && existsSync(join(dirA, 'from-bo.md')), 30_000, 'both files on Ada’s device');
    await until(async () => (await back.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'Ada’s device meets both');
  }, 120_000);

  // 0670: a device that let another in by a link it did not make is held back there (it may be out since the link was
  // made, with the records of before) until another device of the workspace shows it in still: in the honest case the
  // hold ends as the link's maker comes back, and work flows again.
  it('hold back a device that let this one in by a link it did not make, until the link’s maker shows it in (0670)', async () => {
    const dirA = repo();
    const a = await start(dirA);
    const link = await a.host.peers!.inviteLink({ hours: 24, once: false });
    const joinBy = async (tag: string, name: string) => {
      const parent = mkdtempSync(join(tmpdir(), `kuraa-peer-${tag}-`));
      dirs.push(parent);
      const dir = join(parent, 'notes');
      await joinWorkspace({ dir, invitation: link, name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
      git(dir, 'config', 'user.name', name);
      git(dir, 'config', 'user.email', `${name}@example.org`);
      return dir;
    };
    const dirB = await joinBy('b', 'bee');
    const b = await start(dirB);
    const bKey = b.host.peers!.node.myKey;
    await until(async () => (await a.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'Bo’s device online on Ada’s');
    // Bo an admin, who could have made the link, so his device lets people in by it (0711).
    await a.host.peers!.setRole((await personFor(dirB)).id, 'admin');
    await until(async () => (await b.host.peers!.people()).admin, 15_000, 'Bo an admin on his device');
    // Ada's device away: Joe joins by the same link, let in by Bo's.
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    const dirC = await joinBy('c', 'joe');
    const c = await start(dirC);
    // Held as the join said, across the joining node's close and the host's start.
    expect(c.host.peers!.node.heldBack(bKey)).toBe(true);
    expect(existsSync(join(dirC, '.git', 'kuraa', 'held-back.json'))).toBe(true);
    await until(async () => (await c.host.peers!.status()).devices.some((d) => d.key === bKey && d.online), 15_000, 'Bo’s device online on Joe’s');
    // Held back: Joe's work does not reach Bo's device, by any way: not as a file, nor as its commit among Bo's objects
    // (plain git, or a sealed pack log: 0778).
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'held.md', content: '# Held\n' }) });
    await until(() => git(dirC, 'log', '-1', '--format=%H', '--', 'held.md') !== '', 15_000, 'Joe’s file committed');
    const heldCommit = git(dirC, 'log', '-1', '--format=%H', '--', 'held.md');
    await new Promise((r) => setTimeout(r, 4000 * SLOW));
    expect(existsSync(join(dirB, 'held.md'))).toBe(false);
    expect(() => git(dirB, 'cat-file', '-e', heldCommit)).toThrow();
    expect(c.host.peers!.node.heldBack(bKey)).toBe(true);
    // Ada's device back: it shows Bo's in, as Joe's now holds the records it holds; the hold ends, and work flows.
    const back = await start(dirA);
    await until(() => !c.host.peers!.node.heldBack(bKey), 30_000, 'Bo’s device no longer held back on Joe’s');
    // Written down a moment after (confirmHeld).
    await until(() => !existsSync(join(dirC, '.git', 'kuraa', 'held-back.json')), 10_000, 'the hold no longer written down');
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'after.md', content: '# After\n' }) });
    await until(() => existsSync(join(dirB, 'after.md')), 30_000, 'Joe’s file on Bo’s device');
    expect(back).toBeTruthy();
  }, 120_000);

  // 0136: what a device sent was kept unchecked, git's own checks of what it is handed being off unless asked for.
  it('keep nothing of a fetch that brings an object git would not make (a folder named .git in a tree), and go on with what is sound', async () => {
    const { a, b, dirA, dirB } = await pair();
    const remote = git(dirB, 'remote');
    // On Ada's device, by hand: a tree holding an entry named .git, in a commit on a branch of its own.
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dirA, input: 'x\n', encoding: 'utf8' }).trim();
    const tree = execFileSync('git', ['hash-object', '-t', 'tree', '-w', '--stdin', '--literally'], { cwd: dirA, input: Buffer.concat([Buffer.from('100644 .git\0'), Buffer.from(blob, 'hex')]) }).toString().trim();
    const commit = git(dirA, 'commit-tree', tree, '-m', 'odd');
    git(dirA, 'update-ref', 'refs/heads/odd', commit);
    expect(await b.host.peers!.node.fetch(remote)).toBe(false);
    expect(() => git(dirB, 'cat-file', '-e', tree)).toThrow();
    expect(git(dirB, 'for-each-ref', `refs/remotes/${remote}/odd`)).toBe('');
    // The branch gone, work comes as before.
    git(dirA, 'update-ref', '-d', 'refs/heads/odd');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'sound.md', content: '# Sound\n' }) });
    await until(() => existsSync(join(dirB, 'sound.md')), 20_000, 'Ada’s file on Bo’s device');
    // What old histories made by other programs hold (a time zone written oddly) is taken as it was.
    const who = 'Ada <ada@example.org> 1100000000 +051800';
    const old = execFileSync('git', ['hash-object', '-t', 'commit', '-w', '--stdin', '--literally'], { cwd: dirA, input: `tree ${git(dirA, 'rev-parse', 'HEAD^{tree}')}\nauthor ${who}\ncommitter ${who}\n\nold\n`, encoding: 'utf8' }).trim();
    git(dirA, 'update-ref', 'refs/heads/old', old);
    expect(await b.host.peers!.node.fetch(remote)).toBe(true);
    expect(git(dirB, 'rev-parse', `refs/remotes/${remote}/old`)).toBe(old);
  }, 60_000);

  it('let a fork and its origin fetch from each other, but never merge on their own', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const origin = git(dirA, 'config', 'kuraa.workspace');
    await peerCommand(['fork', '--dir', dirB]);
    expect(git(dirB, 'config', 'kuraa.forkedfrom')).toBe(`${origin}@${head(dirB)}`);
    const b2 = await start(dirB);
    await until(async () => (await b2.host.peers!.status()).devices.some((d) => d.online && d.related), 15_000, 'the fork meets its origin');
    await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'origin-only.md', content: '# Origin\n' }) });
    // Fetched into the fork's remote branch, but not merged.
    // Until it is fetched, git says it has no such commit: a probe, so its complaint is not shown.
    const fetched = () => execFileSync('git', ['branch', '-r', '--contains', head(dirA)], { cwd: dirB, encoding: 'utf8', stdio: 'pipe' }).trim() !== '';
    await until(() => { try { return fetched(); } catch { return false; } }, 15_000, 'the fork fetches the origin');
    expect(() => readFileSync(join(dirB, 'origin-only.md'))).toThrow();
    expect(head(dirB)).not.toBe(head(dirA));
  });

  it('join two devices that had the same document open apart, without losing or doubling text', async () => {
    const { a, b, dirA, dirB } = await pair();
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    writeFileSync(join(dirA, 'notes.md'), NOTES.replace('The tide was out.', 'The tide was far out.'));
    git(dirA, 'commit', '-q', '-am', 'Ada, apart');
    writeFileSync(join(dirB, 'notes.md'), NOTES.replace('It rained.', 'It poured.'));
    git(dirB, 'commit', '-q', '-am', 'Bo, apart');
    const ada = await connect(a, ADA);
    ada.write(insertAt(ada.read(), 'We counted', 'Live: '));
    const b2 = await start(dirB);
    const want = (t: string) => t.includes('The tide was far out.') && t.includes('It poured.') && t.includes('Live: We counted');
    // Either room may be replaced by the other's: follow it, as the app does.
    let one = ada;
    let two = await connect(b2, BO);
    await until(async () => {
      one = await follow(one, a, ADA);
      two = await follow(two, b2, BO);
      return want(one.read().textContent) && want(two.read().textContent) && one.read().eq(two.read());
    }, 25_000, 'both rooms hold everything').catch((e: Error) => {
      if (process.env.PEER_LOG) console.log('ADA ROOM', pandocMarkdown.serialize(one.read()), '\nBO ROOM', pandocMarkdown.serialize(two.read()), '\nFILE A', file(dirA), '\nFILE B', file(dirB));
      throw e;
    });
    expect(one.read().textContent.match(/We counted/g)).toHaveLength(1);
    await until(() => file(dirA) === file(dirB) && head(dirA) === head(dirB) && git(dirA, 'status', '--porcelain') === '' && git(dirB, 'status', '--porcelain') === '', 25_000, 'files and branches the same');
    expect(want(file(dirA))).toBe(true);
  });
});
