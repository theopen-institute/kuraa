// A device closed on a network where the DHT cannot be reached (0996): closed at once, not once the DHT gives up on its
// first answers, some 6 s on. Found by the network sim: a join through a server alone, on a network letting no UDP out,
// opened 6.4 s after it began, every time, the node that joined being let go of before its folder took its name.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PeerNode } from '../src/peers/node.js';
import { personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { repositoryAt } from '../src/repositoryAt.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a device on a network where the DHT cannot be reached', () => {
  it('closes at once, its topics announced but never listened on', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-close-'));
    dirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    execFileSync('git', ['-c', 'user.name=Ada', '-c', 'user.email=ada@example.org', 'commit', '-q', '--allow-empty', '-m', 'Base'], { cwd: dir });
    // TEST-NET addresses: what is sent there goes nowhere, and nothing answers, as on a network letting no UDP out.
    const node = new PeerNode({ dir, git: repositoryAt(dir), stateDir: join(dir, '.git', 'kuraa'), branch: async () => 'main', keys: new PersonKeys(personFile()), log: () => undefined, bootstrap: ['192.0.2.1:49737', '192.0.2.2:49737'], lan: false, offerRelay: false });
    // A workspace of its own: its topics announced, as a member's are.
    await node.start(true);
    await new Promise((r) => setTimeout(r, 300));
    const since = Date.now();
    await node.close();
    expect(Date.now() - since).toBeLessThan(2000);
  }, 20_000);
});
