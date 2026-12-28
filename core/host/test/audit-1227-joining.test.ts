// What the audit of 27 December found of joining: a device that joined, met by a member that has not heard of it and
// may not let anyone in by its link, is let in by what shows it is in, not turned away by the link.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { searchFeature } from '@kuraa-writer/search';
import { standardManifests } from '@kuraa-writer/own-components';
import { startHost } from './kuraa-host.js';
import { FAST, SLOW, api, deviceKeysFor, dirs, git, hosts, inviteFrom, joinWorkspace, pair, personFor, signingKeyFor, start, testnet, until } from './peers-setup.js';

describe('the audit of 27 December: joining', () => {
  it('lets in a device that joined through another, met by a member that has not heard of it and could not have made its link', async () => {
    const { a, b, dirB } = await pair();
    // Bo a member, no admin: his device lets no one in by Ada's link (0711). It is off while Ada lets Joe in; then hers is.
    await b.close();
    hosts.splice(hosts.indexOf(b), 1);
    const parent = mkdtempSync(join(tmpdir(), 'kuraa-peer-c-'));
    dirs.push(parent);
    const dirC = join(parent, 'notes');
    await joinWorkspace({ dir: dirC, invitation: await inviteFrom(a), name: 'joe', bootstrap: testnet.bootstrap as never, timeoutMs: 20_000 * SLOW });
    await a.close();
    hosts.splice(hosts.indexOf(a), 1);
    expect(git(dirB, 'remote').split('\n')).not.toContain('joe');
    // Joe and Bo meet: Joe's first hello shows the link, which Bo's device may not use; what shows he is in comes after.
    const said: string[] = [];
    const again = await startHost({ manifests: standardManifests, features: [searchFeature], dir: dirB, keys: deviceKeysFor(dirB), timings: FAST, peers: { bootstrap: testnet.bootstrap as never, signing: signingKeyFor(dirB), person: await personFor(dirB) }, log: (m) => said.push(m) });
    hosts.push(again);
    const c = await start(dirC);
    const joeKey = (await c.host.peers!.status()).device.key;
    const heard = () => said.filter((m) => m.startsWith('peers:')).join(' | ');
    await until(async () => (await again.host.peers!.status()).devices.some((d) => d.key === joeKey && d.online), 30_000, `Joe’s device online on Bo’s (${heard()})`);
    await until(async () => (await c.host.peers!.status()).devices.some((d) => d.online), 15_000, 'Bo’s device online on Joe’s');
    expect(heard()).not.toContain('turned');
    // In the workspace there as a person, and work goes both ways.
    await until(async () => (await again.host.peers!.people()).people.some((p) => p.name === 'joe' || p.name === 'Joe'), 15_000, 'Joe a person of the workspace on Bo’s device');
    await api(c, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-joe.md', content: '# From Joe\n' }) });
    await until(() => existsSync(join(dirB, 'from-joe.md')), 20_000, 'Joe’s file on Bo’s device');
    await api(again, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'from-bo.md', content: '# From Bo\n' }) });
    await until(() => existsSync(join(dirC, 'from-bo.md')), 20_000, 'Bo’s file on Joe’s device');
  }, 120_000);
});
