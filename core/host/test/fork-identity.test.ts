// A fork is a workspace of its own (1069): its own ID, a beginning that says which workspaces it came from, and data
// named as the first of them named it. Over the real Identity and Checkpointing, on copies that pass their records.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beginForkAside, finishGoingOn } from '../src/peers/going-on.js';
import { foundedRecords, founding } from '../src/peers/founding.js';
import { Identity } from '../src/peers/identity.js';
import { everyoneSpace, hashedPath } from '../src/peers/policy.js';
import type { SigningKey } from '../src/signer.js';
import { forkHere, placeOf } from './forkHere.js';
import { clean, found, grant, handOver, letIn, meet, on, someone, type Dev } from './policySim.js';

afterEach(clean);

const forked = async (d: Dev): Promise<Dev> => on(d, (await forkHere(d.id, d.p.id, d.key)).id);
const wsOf = async (d: Dev) => (await d.id.workspace())!;
const claimsOn = async (d: Dev) => {
  const records = await d.id.records();
  const people = new Map(await Promise.all(records.flatMap((r) => (r.signer ? [r.signer] : [])).map(async (k) => [k, await d.id.personOfKey(k)] as const)));
  return foundedRecords(records, await d.id.policyEntries(), await d.id.policy(), await d.id.pin(), (k) => people.get(k) ?? null);
};

describe('a fork, a workspace of its own (1069)', () => {
  it('has an ID and a secret of its own; its beginning says each workspace it came from, over tidying, a handover and a fork of it', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    await adas.cp.writeNow();
    await meet(adas, bos);
    const [first, pin] = [await wsOf(bos), (await bos.id.pin())!];
    const fork = await forked(bos);
    const second = await wsOf(fork);
    expect(second.id).not.toBe(first.id);
    expect(second.secret).not.toBe(first.secret);
    expect(second.forkedFrom).toBe(first.id);
    const from = [{ workspace: first.id, genesis: pin, by: bo.id, at: expect.any(Number) }];
    expect((await fork.id.policy()).forks).toEqual(from);
    // Who everyone is, said again in it: a record names its workspace, and is passed on in no other.
    expect((await fork.id.records()).every((r) => r.workspace === second.id)).toBe(true);
    expect((await fork.id.people()).map((p) => p.name).sort()).toEqual(['Ada', 'Bo']);
    expect((await fork.id.policy()).role(ada.id)).toBeNull();
    // Tidied, then handed on: said still, as it was.
    const cys = (await letIn(fork, cy))!;
    await fork.cp.writeNow();
    const began = await fork.cp.beginAgain();
    expect(await fork.id.pin()).toBe(began);
    expect((await fork.id.policy()).forks).toEqual(from);
    await meet(fork, cys);
    await handOver(fork, cy);
    await meet(fork, cys);
    expect(await cys.id.policy()).toMatchObject({ owner: cy.id, forks: from, origin: first.id });
    // Forked in turn: both said, the first first, which its data is named by still.
    const again = await forked(cys);
    const policy = await again.id.policy();
    expect(policy.forks).toEqual([...from, { workspace: second.id, genesis: await cys.id.pin().then(() => policy.forks[1]!.genesis), by: cy.id, at: expect.any(Number) }]);
    expect(policy.origin).toBe(first.id);
    expect((await wsOf(again)).forkedFrom).toBe(first.id);
  });

  it('reads the permissions and the sealed history of what it came from: private paths and its own space go by the first ID', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    const first = (await wsOf(adas)).id;
    // Sorted, as a permission's lists are: one that is not is taken by no other device.
    const both = [ada.id, bo.id].sort();
    const space = await bos.id.newSpace(both, bos.key as never);
    await meet(adas, bos);
    await adas.id.makePolicy({ t: 'perm', path: hashedPath(first, 'diary/'), read: both, write: both, space }, adas.key as never);
    await adas.cp.writeNow();
    await meet(adas, bos);
    const fork = await forked(bos);
    const policy = await fork.id.policy();
    expect(policy.permAt('diary/')?.perm.space).toBe(space);
    expect(policy.mayRead(bo.id, space)).toBe(true);
    expect(policy.everyone).toBe(everyoneSpace(first));
    // One made in it is judged by its own ID, on every device in it.
    const own = await fork.id.newSpace([bo.id], fork.key as never);
    expect((await fork.id.policy()).spaces.has(own)).toBe(true);
  });

  it('is said in the workspace it left by its ID, whoever owns that since; and in itself, for its places, once tidied too', async () => {
    const [ada, bo, cy] = [someone('Ada'), someone('Bo'), someone('Cy')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    const cys = (await letIn(adas, cy))!;
    await grant(adas, cy, 'admin');
    await adas.cp.writeNow();
    await meet(adas, bos);
    await meet(adas, cys);
    const f = founding(await bos.id.policy(), bo.id);
    await bos.id.sayFounded(f, bos.key as never);
    await meet(bos, adas);
    await adas.cp.writeNow();
    await meet(adas, cys);
    await handOver(adas, cy);
    await meet(adas, cys);
    expect((await cys.id.policy()).owner).toBe(cy.id);
    for (const d of [adas, cys]) expect((await claimsOn(d)).claims, d.label).toEqual([expect.objectContaining({ claimant: bo.id, owner: ada.id, fork: f.workspace, joined: [] })]);
    await cys.id.sayJoined(f.workspace, cy.id, cys.key as never);
    expect((await claimsOn(cys)).claims[0]!.joined).toEqual([cy.id]);
    const fork = await forked(bos);
    const here = (await claimsOn(fork)).here;
    expect(here).toMatchObject({ owner: ada.id, reclaims: false });
    await fork.cp.writeNow();
    await fork.cp.beginAgain();
    expect((await claimsOn(fork)).here).toEqual(here);
  });

  it('begun and stopped before the copy went on in it: gone on in as syncing starts, told which it left; one not begun whole is let go of', async () => {
    const [ada, bo] = [someone('Ada'), someone('Bo')];
    const adas = await found(ada);
    const bos = (await letIn(adas, bo))!;
    const at = placeOf(bos.id);
    const first = await wsOf(bos);
    const aside = join(at.stateDir, 'device', 'going-on');
    mkdirSync(aside, { recursive: true });
    writeFileSync(join(aside, 'half'), '');
    await finishGoingOn(at, () => undefined);
    expect(existsSync(aside)).toBe(false);
    expect(await wsOf(bos)).toEqual(first);
    const f = founding(await bos.id.policy(), bo.id);
    await beginForkAside(at, f, { person: bo.id, key: bos.key as unknown as SigningKey, oneKey: false });
    expect(await wsOf(bos)).toEqual(first);
    // Stopped again after it moved, before what is kept by its ID was told: told the next time, the same.
    const told: string[][] = [];
    await expect(finishGoingOn(at, () => undefined, async () => Promise.reject(new Error('stopped')))).rejects.toThrow('stopped');
    await finishGoingOn(at, () => undefined, async (...a) => void told.push(a));
    expect(told).toEqual([[first.id, f.workspace, bos.self]]);
    expect(existsSync(aside)).toBe(false);
    const now = new Identity(at.git, at.stateDir, at.personFile);
    expect((await now.workspace())!.id).toBe(f.workspace);
    expect((await now.policy()).isOwner(bo.id)).toBe(true);
  });
});
