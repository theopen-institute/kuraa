// Whom a beginning of the log names as reading a sealed space, that a device did not know to read it, is given
// nothing of the space by that device (1042): on a real host, with its own identity, keyring and access. The beginning
// is made by hand, as whoever held the writer's device with a changed app would, and handed to a device that was away.
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { SLOW, api, dirs, git, inviteFrom, joinWorkspace, pair, start, testnet, until } from './peers-setup.js';
import type { RunningHost } from './kuraa-host.js';
import { lockboxFor } from '../src/peers/spaceKeys.js';
import { SPACES } from '../src/base/spaceRefs.js';

describe('a reader a beginning named, on a real host (1042)', () => {
  it('is sealed no key of the space and shown none of it by a device that was away, until its person agrees', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true, unsealed: true } };
    const { a, b, dirA, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const adasDevice = (await a.host.peers!.status()).device.key;
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    // Bo's plan, read by him alone, in a workspace its owner seals; written under the space's key.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nAda’s surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo] }) })).status).toBe(200);
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/spaces/'))![1]!;
    await until(async () => (await policyOf(a)).spaces.has(space), 30_000, 'Bo’s space known on Ada’s device');
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed, 30_000, 'the workspace sealed on Bo’s device');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nAda’s surprise party is on Friday. Cy brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    const lockboxes = async (h: RunningHost) => (await h.host.peers!.node.spaceKeys.records(space)).flatMap((r) => (r.kind === 'lockbox' ? [r.for] : []));
    await until(async () => (await lockboxes(b)).length > 0, 30_000, 'the space’s key made on Bo’s device');
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of; }, 30_000, 'all placed on Ada’s device');
    await until(async () => (await b.host.peers!.node.identity.pin()) === (await a.host.peers!.node.identity.pin()), 30_000, 'both under one genesis');
    // And heard by Bo's device: a change of its own it does not know placed, it makes again under the beginning (1059),
    // his space read by him alone with it, and Ada reads it no more.
    await until(async () => { const s = await b.host.peers!.node.settling(); return s.settled === s.of; }, 30_000, 'all placed, as Bo’s device has it');

    // Bo's device away while Ada's confirms more.
    await b.close();
    await a.host.peers!.setRole(bo, 'admin');
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of; }, 30_000, 'the change placed on Ada’s device');
    // Whoever holds Ada's device begins the log again, its state saying she reads Bo's space, agreed to.
    const id = a.host.peers!.node.identity as unknown as { making: { makePolicy(op: unknown, key: unknown): Promise<string> } };
    const pin = (await a.host.peers!.node.identity.pin())!;
    const read = await a.host.peers!.node.identity.settled();
    const good = (await policyOf(a)).state!(pin);
    const spaces = good.spaces.map(([s, x]) => (s === space ? [s, { ...x, audience: [...x.audience, ada].sort() }] : [s, x])) as typeof good.spaces;
    const forged = await id.making.makePolicy({ t: 'genesis', state: { ...good, spaces, at: read.chain.at(-1)!.id } }, await a.host.peers!.node.signingKeyNow());
    const record = (await a.host.peers!.node.identity.records()).filter((r) => r.subject === forged);
    expect(record).toHaveLength(1);
    await a.close();

    // Bo's device, back and behind, is handed it: it has only the writer's word, and goes on under it.
    const b2 = await start(dirB);
    const node = b2.host.peers!.node;
    await node.identity.takeRecords(JSON.parse(JSON.stringify(record)));
    expect(await node.identity.begunSaid(), 'what Bo’s device says of the beginning').not.toMatchObject({ differs: true });
    expect(await node.identity.pin()).toBe(forged);
    await node.membersChanged();
    // To its policy Ada reads the space, no one proposed.
    expect((await policyOf(b2)).audienceReaders(space).has(ada)).toBe(true);
    expect((await policyOf(b2)).proposed(space).size).toBe(0);
    // It gives her nothing of it: no key sealed, as the members change or as it seals next; no ref shown, no tip said.
    const adasBoxes = new Set(((await node.identity.sealing()).people.get(ada)?.seals ?? []).map((k) => lockboxFor(k)));
    expect(adasBoxes.size).toBeGreaterThan(0);
    const access = (node as unknown as { membership: { access: { spaceAccess(d: string, s: string): string; hiddenRefs(d: string): string[]; spaceHeads(d: string): Promise<Record<string, string>> } } }).membership.access;
    const given = async () => ({
      sealed: (await lockboxes(b2)).some((f) => adasBoxes.has(f)),
      access: access.spaceAccess(adasDevice, space),
      shown: access.hiddenRefs(adasDevice).includes(`!${SPACES}${space}/`),
      tips: Object.keys(await access.spaceHeads(adasDevice)).some((k) => k.startsWith(`${space}/`)),
    });
    await node.spaceKeys.sealToNamed();
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nAda’s surprise party is on Friday. Cy brings cake. Dee brings candles.\n');
    await b2.host.serial((turn) => b2.host.commitPaths(turn, ['plan.md'], 'Candles'));
    await new Promise((r) => setTimeout(r, 2000));
    expect(await given()).toEqual({ sealed: false, access: 'no', shown: false, tips: false });
    // Ada's device opens again, and goes on under the beginning too, as the changed app that made it would: the two
    // are connected, under one genesis, and to both she reads the space. Hers is still given nothing of it.
    const a2 = await start(dirA);
    const adas = a2.host.peers!.node;
    // (By itself since 1059, as only the state differs; by hand here where it had not yet.)
    await (adas.identity as unknown as { goOnUnder(genesis: string, from: string): Promise<boolean> }).goOnUnder(forged, pin);
    expect(await adas.identity.pin()).toBe(forged);
    await adas.membersChanged();
    expect((await policyOf(a2)).audienceReaders(space).has(ada)).toBe(true);
    await until(async () => (await b2.host.peers!.status()).devices.some((d) => d.key === adasDevice && d.online), 60_000, 'the two devices connected');
    const onAdas = async () => ({
      ref: git(dirA, 'for-each-ref', '--format=%(refname)', `${SPACES}${space}/`) !== '',
      sealed: (await lockboxes(a2)).some((f) => adasBoxes.has(f)),
      file: existsSync(join(dirA, 'plan.md')),
    });
    await new Promise((r) => setTimeout(r, 8000));
    expect(await onAdas()).toEqual({ ref: false, sealed: false, file: false });
    expect(await given()).toEqual({ sealed: false, access: 'no', shown: false, tips: false });
    // Bo is asked, as of anyone proposed to a space's readers.
    const asked = (await (await api(b2, '/api/access?path=plan.md')).json()) as { readers: { proposed?: string[]; asked?: boolean } };
    expect(asked.readers).toMatchObject({ proposed: [ada], asked: true });
    // He says yes: she is given it as any reader is.
    expect((await api(b2, '/api/audience/agree', { method: 'POST', body: JSON.stringify({ path: 'plan.md' }) })).status).toBe(200);
    await until(async () => (await given()).sealed, 30_000, 'the space’s key sealed for Ada once Bo agreed');
    expect(await given()).toEqual({ sealed: true, access: 'read', shown: true, tips: true });
    // And her device takes it from his, connected as they are: the space, its key, the file.
    await until(async () => { const o = await onAdas(); return o.ref && o.sealed && o.file; }, 90_000, 'the space on Ada’s device once Bo agreed').catch(() => undefined);
    expect({ ...(await onAdas()), withheldOnAdas: [...(await adas.identity.withheldReaders()).keys()] }).toEqual({ ref: true, sealed: true, file: true, withheldOnAdas: [] });
    await until(() => readFileSync(join(dirA, 'plan.md'), 'utf8').includes('Dee brings candles'), 60_000, 'Bo’s latest change in Ada’s folder');
  }, 400_000);

  it('is given the space once a reader the device knew has sealed them its key: a true beginning, made while it was away', async () => {
    const sealedOnly = { net: { spacesSealedOnly: true, unsealed: true } };
    const { a, b, dirB } = await pair(sealedOnly, sealedOnly);
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    const adasDevice = (await a.host.peers!.status()).device.key;
    const policyOf = (h: RunningHost) => h.host.peers!.node.identity.policy();
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    const cy = (await c.host.peers!.node.me())!.id;
    await until(async () => (await policyOf(b)).role(cy) === 'member', 30_000, 'Cy in, on Bo’s device');
    // Bo's plan, read by him and Cy, in a workspace its owner seals; written under the space's key.
    expect((await api(b, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nFriday.\n' }) })).status).toBe(201);
    expect((await api(b, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [bo, cy] }) })).status).toBe(200);
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(git(dirB, 'for-each-ref', '--format=%(refname)', 'refs/spaces/'))![1]!;
    await until(async () => (await policyOf(a)).spaces.has(space) && (await policyOf(c)).spaces.has(space), 30_000, 'Bo’s space known on the others');
    await a.host.peers!.seal();
    await until(async () => (await policyOf(b)).sealed && (await policyOf(c)).sealed, 30_000, 'the workspace sealed on the others');
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nFriday. Cy brings cake.\n');
    await b.host.serial((turn) => b.host.commitPaths(turn, ['plan.md'], 'Cake'));
    const lockboxes = async (h: RunningHost) => (await h.host.peers!.node.spaceKeys.records(space)).flatMap((r) => (r.kind === 'lockbox' ? [r.for] : []));
    await until(async () => (await lockboxes(c)).length > 0, 45_000, 'the space’s key on Cy’s device');
    await until(async () => (await c.host.peers!.node.identity.pin()) === (await a.host.peers!.node.identity.pin()), 30_000, 'all under one genesis');

    // Cy's device away. Ada adds herself, Bo agrees, and his device seals her the space's key; then Ada's device
    // begins the log again, truly, and Bo's goes on under it.
    await c.close();
    await a.host.peers!.node.identity.makeSpace(space, [ada, bo, cy], await a.host.peers!.node.signingKeyNow());
    await a.host.peers!.node.membersChanged();
    await until(async () => (await policyOf(b)).proposed(space).has(ada), 30_000, 'Ada proposed, on Bo’s device');
    expect((await api(b, '/api/audience/agree', { method: 'POST', body: JSON.stringify({ path: 'plan.md' }) })).status).toBe(200);
    const adasBoxes = async (h: RunningHost) => new Set(((await h.host.peers!.node.identity.sealing()).people.get(ada)?.seals ?? []).map((k) => lockboxFor(k)));
    await until(async () => { const boxes = await adasBoxes(b); return (await lockboxes(b)).some((f) => boxes.has(f)); }, 30_000, 'the space’s key sealed for Ada by Bo’s device');
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of && (await policyOf(a)).audienceReaders(space).has(ada); }, 30_000, 'all placed on Ada’s device');
    const genesis = await a.host.peers!.node.beginAgain();
    await until(async () => (await b.host.peers!.node.identity.pin()) === genesis, 30_000, 'Bo’s device under the beginning');
    const record = (await b.host.peers!.node.identity.records()).filter((r) => r.subject === genesis);
    expect(record).toHaveLength(1);
    await a.close();
    await b.close();

    // Cy's device, back and behind, alone: handed the beginning, it goes on under it, and holds back from Ada.
    const c2 = await start(dirC);
    const node = c2.host.peers!.node;
    await node.identity.takeRecords(JSON.parse(JSON.stringify(record)));
    expect(await node.identity.pin()).toBe(genesis);
    await node.membersChanged();
    expect([...((await node.identity.withheldReaders()).get(space) ?? [])]).toEqual([ada]);
    const access = (node as unknown as { membership: { access: { spaceAccess(d: string, s: string): string } } }).membership.access;
    expect(access.spaceAccess(adasDevice, space)).toBe('no');
    // Bo's device opens: Cy's takes from it the lockbox Bo's made for Ada, a reader it knew, and holds back no longer.
    // Nobody has said yes on Cy's device.
    const b2 = await start(dirB);
    await until(async () => (await node.identity.withheldReaders()).size === 0, 90_000 * SLOW, 'Cy’s device holding back from Ada no longer');
    await node.membersChanged();
    expect(access.spaceAccess(adasDevice, space)).toBe('read');
    void b2;
  }, 400_000);
});
