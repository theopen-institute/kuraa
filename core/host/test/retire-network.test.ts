// An identity that goes on as another (1010), between running hosts: a workspace of its own handed on at once, by the
// operations there are, what was private to it opened by the other; someone else's asked for, and given by an admin; and
// it leaves last, by itself, on record, for whoever was away or comes after too (peers-setup.ts, 0684).
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, joinWorkspace, type RunningHost } from './kuraa-host.js';
import type { KeyPair } from '../src/base/keys.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { FAST, SLOW, api, dirs, git, hosts, repo, testnet, until } from './peers-setup.js';

const tmp = (what: string) => {
  const d = mkdtempSync(join(tmpdir(), `kuraa-retire-${what}-`));
  dirs.push(d);
  return d;
};
interface Someone { person: Person; keys: PersonKeys; signing: KeyPair }
/** Someone on a device of their own, their identity's file kept beside its keys, as the app keeps them. */
async function someone(name: string): Promise<Someone> {
  const file = join(tmp('person'), 'person.json');
  const keys = new PersonKeys(file);
  return { person: await createPerson(name, file), keys, signing: (await keys.signingKey()) as KeyPair };
}
async function start(dir: string, who: Someone): Promise<RunningHost> {
  const h = await startHost({ dir, timings: FAST, invites: {}, keys: who.keys, peers: { bootstrap: testnet.bootstrap as never, signing: who.signing }, log: process.env.PEER_LOG ? (m) => console.log(`[${who.person.name}] ${m}`) : () => undefined });
  hosts.push(h);
  return h;
}
async function joined(from: RunningHost, who: Someone): Promise<{ h: RunningHost; dir: string }> {
  const dir = join(tmp('copy'), 'notes');
  await joinWorkspace({ dir, invitation: await from.host.peers!.inviteLink({ hours: 24, once: true }), name: who.person.name, bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW, person: who.person, signing: who.signing, keys: who.keys });
  return { h: await start(dir, who), dir };
}
const read = (dir: string, path: string) => {
  try {
    return readFileSync(join(dir, path), 'utf8');
  } catch {
    return null;
  }
};
const people = (h: RunningHost) => h.host.peers!.people();
const write = (h: RunningHost, path: string, content: string) => api(h, '/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
const only = (h: RunningHost, path: string, who: string[]) => api(h, '/api/audience', { method: 'POST', body: JSON.stringify({ path, audience: who }) });
/** `from` going on as `to` in the workspace `h` has open. */
const word = (from: Someone) => ({ handover: (ask: Parameters<PersonKeys['handoverWord']>[0]) => from.keys.handoverWord(ask, from.person), goesOn: (ask: Parameters<PersonKeys['goesOnWord']>[0]) => from.keys.goesOnWord(ask, from.person) });
const goOn = async (h: RunningHost, from: Someone, to: Someone) => h.host.peers!.goOnAs(await to.keys.successorSaid('Their device'), word(from));
const ready = (h: RunningHost, to: Someone) => until(async () => (await h.host.peers!.goingOnAs(to.person.id)) === 'ready', 30_000, 'nothing left to do here');
const held = (h: RunningHost) => until(async () => !(await h.host.peers!.onlyHere()).length, 30_000, 'nothing held here alone');
const leave = async (h: RunningHost) => {
  const before = await h.host.peers!.recordsNow();
  await h.host.peers!.leave();
  await h.host.peers!.reachedSince(before);
};
const one = async (h: RunningHost, id: string) => (await people(h)).people.find((p) => p.id === id);
const stopped = async (h: RunningHost) => {
  await h.close();
  hosts.splice(hosts.indexOf(h), 1);
};

describe('an identity that goes on as another, between devices (1010)', () => {
  it('the owner’s: the workspace is the other’s at once, what was private to it opens for them, and it leaves last, for whoever was away and whoever joins after too', async () => {
    const [old, now, bo, cy] = [await someone('Ada'), await someone('Ada now'), await someone('Bo'), await someone('Cy')];
    const a = await start(repo(), old);
    const { h: b, dir: dirB } = await joined(a, bo);
    const { h: n, dir: dirN } = await joined(a, now);
    await until(async () => (await people(a)).people.length === 3 && (await people(b)).people.length === 3 && (await people(n)).people.length === 3, 20_000, 'all three in');
    expect((await write(a, 'diary.md', '# Diary\n\nMine alone.\n')).status).toBe(201);
    expect((await only(a, 'diary.md', [old.person.id])).status).toBe(200);
    // Bo away; what Ada writes then, and all that follows, he hears of only after.
    await stopped(b);
    expect((await write(a, 'while-away.md', '# While you were away\n')).status).toBe(201);

    await goOn(a, old, now);
    await until(async () => (await people(n)).owner === now.person.id, 20_000, 'the other identity the owner');
    // The old one in still, as an admin, and nothing it writes refused.
    expect(await one(n, old.person.id)).toMatchObject({ role: 'admin' });
    expect((await write(a, 'late.md', '# Late\n')).status).toBe(201);
    await ready(a, now);
    await until(() => !!read(dirN, 'diary.md')?.includes('Mine alone') && read(dirN, 'late.md') !== null, 30_000, 'the diary, and what came after, on the other’s device');
    // Asked again, as after a stop: the same, and no error.
    await goOn(a, old, now);
    await held(a);
    await leave(a);
    await until(async () => !(await one(n, old.person.id)), 20_000, 'the old identity out');
    await stopped(a);
    expect(await one(n, now.person.id)).toMatchObject({ role: 'owner', continues: { id: old.person.id, name: 'Ada' } });

    const b2 = await start(dirB, bo);
    await until(async () => (await people(b2)).owner === now.person.id && !(await one(b2, old.person.id)), 30_000, 'the same on Bo’s device, back');
    await until(() => read(dirB, 'while-away.md') !== null && read(dirB, 'late.md') !== null, 45_000, 'what it wrote, on Bo’s device');
    expect(read(dirB, 'diary.md')).toBeNull();
    await n.host.peers!.setRole(bo.person.id, 'admin');
    await until(async () => (await one(b2, bo.person.id))?.role === 'admin', 20_000, 'Bo an admin, by the new owner');
    const { h: c, dir: dirC } = await joined(n, cy);
    await until(() => read(dirC, 'while-away.md') !== null && read(dirC, 'late.md') !== null, 45_000, 'what it wrote on Cy’s, who joins after');
    await until(async () => (await one(c, now.person.id))?.continues?.id === old.person.id, 20_000, 'whom the owner continues, said to Cy too');
    expect((await write(n, 'next.md', '# Next\n')).status).toBe(201);
    await until(() => read(dirB, 'next.md') !== null && read(dirC, 'next.md') !== null, 45_000, 'what the other identity writes, on both');
    for (const dir of [dirB, dirC, dirN]) expect(git(dir, 'log', '--all', '--format=%B')).not.toContain('Kuraa-Refused');
  }, 300_000);

  it('anyone else’s: asked for, given by whoever may, to one not in yet; taken back; and named in the spaces it made', async () => {
    const [ada, old, now, cy] = [await someone('Ada'), await someone('Bo'), await someone('Bo now'), await someone('Cy')];
    const a = await start(repo(), ada);
    const { h: b } = await joined(a, old);
    const { h: c } = await joined(a, cy);
    await until(async () => (await people(a)).people.length === 3 && (await people(b)).people.length === 3 && (await people(c)).people.length === 3, 20_000, 'all in');
    for (const p of [old, cy]) await a.host.peers!.setRole(p.person.id, 'admin');
    await until(async () => (await one(b, old.person.id))?.role === 'admin' && (await one(c, cy.person.id))?.role === 'admin', 20_000, 'Bo and Cy admins');
    expect((await write(b, 'draft.md', '# Draft\n')).status).toBe(201);
    expect((await only(b, 'draft.md', [old.person.id])).status).toBe(200);

    await goOn(b, old, now);
    // Nothing given by it: only said, to whoever may give it, and to another admin that they may not.
    await until(async () => !!(await one(a, old.person.id))?.goesOn && !!(await one(c, old.person.id))?.goesOn, 20_000, 'said on the others’ devices');
    expect((await one(a, old.person.id))!.goesOn).toEqual({ id: now.person.id, name: 'Bo now', may: true });
    expect((await one(c, old.person.id))!.goesOn).toMatchObject({ may: false });
    expect(await one(a, now.person.id)).toBeUndefined();
    expect(await b.host.peers!.goingOnAs(now.person.id)).toBe('admin');
    await expect(c.host.peers!.recognise(old.person.id, now.person.id)).rejects.toThrow(/Only the owner/);

    // Taken back, and said again.
    await b.host.peers!.goOnAsMyself(word(old).goesOn);
    await until(async () => !(await one(a, old.person.id))?.goesOn, 20_000, 'taken back');
    await goOn(b, old, now);
    await until(async () => !!(await one(a, old.person.id))?.goesOn, 20_000, 'said again');

    await a.host.peers!.recognise(old.person.id, now.person.id);
    expect(await one(a, now.person.id)).toMatchObject({ role: 'admin', name: 'Bo now' });
    // No one taken out, nothing said to ask for any more.
    expect(await one(a, old.person.id)).toMatchObject({ role: 'admin' });
    expect((await one(a, old.person.id))!.goesOn).toBeUndefined();
    await ready(b, now);
    const { policy } = await b.host.peers!.node.policy();
    expect([...policy.spaces.values()].some((s) => s.audience.includes(old.person.id) && s.audience.includes(now.person.id))).toBe(true);
    await leave(b);
    await until(async () => !(await one(a, old.person.id)) && !(await one(c, old.person.id)), 20_000, 'the old identity out');
    expect(await one(c, now.person.id)).toMatchObject({ role: 'admin', continues: { id: old.person.id } });
  }, 180_000);

  it('where the other has the place already: no one is asked, and whom they go on from is said once the old one has left', async () => {
    const [ada, old, now] = [await someone('Ada'), await someone('Bo'), await someone('Bo now')];
    const a = await start(repo(), ada);
    const { h: b } = await joined(a, old);
    const { h: n } = await joined(a, now);
    await until(async () => (await people(a)).people.length === 3 && (await people(b)).people.length === 3 && (await people(n)).people.length === 3, 20_000, 'all in');

    await goOn(b, old, now);
    await ready(b, now);
    expect((await one(a, old.person.id))?.goesOn).toBeUndefined();
    await held(b);
    await leave(b);
    await until(async () => !(await one(a, old.person.id)) && !(await one(n, old.person.id)), 20_000, 'the old identity out');
    await until(async () => (await one(a, now.person.id))?.continues?.id === old.person.id && (await one(n, now.person.id))?.continues?.id === old.person.id, 20_000, 'whom they go on from, said to the owner and to themselves');
  }, 180_000);
});
