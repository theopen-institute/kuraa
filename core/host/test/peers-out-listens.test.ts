// A device that reads itself as out of the workspace listens a while before it closes (1039, 3): the removal it holds
// may be one the rest of the workspace refuses, and only the devices that read it as in can tell it so.
import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BO, NOTES, SLOW, connect, dirs, file, insertAt, inviteFrom, joinWorkspace, pair, personFor, start, testnet, until } from './peers-setup.js';

describe('a device that reads itself as out (1039)', () => {
  it('told of its removal by an admin already taken out, comes back in once it hears from the others', async () => {
    const { a, b, dirA, dirB } = await pair();
    const bo = (await personFor(dirB)).id;
    await a.host.peers!.setRole(bo, 'admin');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(bo) === 'admin', 15_000, 'Bo an admin on his device');
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'cee', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    const c = await start(dirC);
    const cy = (await personFor(dirC)).id;
    const cyKey = (await c.host.peers!.status()).device.key;
    await until(async () => (await c.host.peers!.status()).devices.filter((d) => d.online).length === 2, 20_000, 'Cy’s device meets both');
    await until(async () => (await b.host.peers!.node.policy()).policy.role(cy) === 'member', 15_000, 'Cy in, on Bo’s device');
    // Bo's and Cy's devices are closed. Ada, the owner, takes Bo out, and her device places it.
    await b.close();
    await c.close();
    await a.host.peers!.removePerson(bo);
    await until(async () => { const s = await a.host.peers!.node.settling(); return s.settled === s.of; }, 20_000, 'Bo’s removal placed');
    await a.close();
    // Only Bo's and Cy's are open. Bo's, which has not heard, takes Cy out, and Cy's hears it from Bo's alone.
    const b2 = await start(dirB);
    const c2 = await start(dirC);
    await until(async () => (await c2.host.peers!.status()).devices.some((d) => d.online), 20_000, 'Bo’s and Cy’s devices meet');
    await b2.host.peers!.removePerson(cy);
    await until(async () => (await c2.host.peers!.status()).removed, 20_000, 'Cy’s device reads itself as out');
    // Ada's device opens. To it Bo was out before he took Cy out, so Cy is in: and Cy's device hears so, and is.
    const a2 = await start(dirA);
    await until(async () => !(await c2.host.peers!.status()).removed, 60_000 * SLOW, 'Cy’s device in again');
    expect((await c2.host.peers!.node.policy()).policy.role(cy)).toBe('member');
    expect((await c2.host.peers!.node.policy()).policy.role(bo)).toBeNull();
    await until(async () => (await a2.host.peers!.status()).devices.some((d) => d.key === cyKey && d.online), 30_000 * SLOW, 'Ada’s device and Cy’s syncing');
    expect((await a2.host.peers!.node.policy()).policy.role(cy)).toBe('member');
  }, 240_000);
});

describe('someone taken out while their device was off (1145)', () => {
  it('is told as they open it, though only the device that took them out is there', async () => {
    const { a, b, dirB } = await pair();
    const bo = (await personFor(dirB)).id;
    await until(async () => (await a.host.peers!.node.policy()).policy.role(bo) === 'member', 15_000, 'Bo in, on Ada’s device');
    await b.close();
    await a.host.peers!.removePerson(bo);
    const b2 = await start(dirB);
    await until(async () => (await b2.host.peers!.status()).removed, 20_000 * SLOW, 'Bo’s device reads itself as out');
    expect((await b2.host.peers!.node.policy()).policy.role(bo)).toBeNull();
  }, 90_000);
});

describe('someone who leaves (1140)', () => {
  it('leaves what they typed a moment before to the others', async () => {
    const { a, b, dirA, dirB } = await pair();
    const c = await connect(b, BO);
    c.write(insertAt(c.read(), 'It rained.', ' And then we left.'));
    await new Promise((r) => setTimeout(r, 60));
    expect(file(dirB)).toBe(NOTES);
    await b.host.peers!.removePerson((await personFor(dirB)).id);
    await until(() => file(dirA).includes('And then we left.'), 15_000, 'Bo’s last words at Ada’s');
    expect((await a.host.peers!.node.policy()).policy.role((await personFor(dirB)).id)).toBeNull();
  }, 60_000);
});
