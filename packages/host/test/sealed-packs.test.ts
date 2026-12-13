// Sealed pack logs between readers (0073, step 3a): each reader's device seals the moves of a space it reads in a pack
// log of its own, which the other readers' devices carry on the link and take in, beside plain git, on refs of their own:
// the same commits plain git brings. Nothing of the space is on the disk of the log's store as it was written.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { api, git, pair, until } from './peers-setup.js';
import type { RunningHost } from './kuraa-host.js';

/** A ref's commit, or '' where there is none. */
const refOr = (dir: string, ref: string) => {
  try {
    return git(dir, 'rev-parse', '--verify', '-q', ref);
  } catch {
    return '';
  }
};

/** Whether any file under a folder holds these bytes. */
function holds(dir: string, needle: Buffer): boolean {
  return readdirSync(dir).some((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? holds(p, needle) : readFileSync(p).includes(needle);
  });
}

const signerOf = async (h: RunningHost) => (await h.host.peers!.node.signingKeyNow()).publicKey.toString('hex');

describe('sealed pack logs (0073, step 3a)', () => {
  it('carry a space’s moves between its readers, sealed, the same commits as plain git brings', async () => {
    const { a, b, dirA, dirB } = await pair();
    const ada = (await a.host.peers!.node.me())!.id;
    const bo = (await b.host.peers!.node.me())!.id;
    // Ada writes a plan and gives it to herself and Bo alone: a space of its own.
    expect((await api(a, '/api/files', { method: 'POST', body: JSON.stringify({ path: 'plan.md', content: '# Plan\n\nThe surprise party is on Friday.\n' }) })).status).toBe(201);
    expect((await api(a, '/api/audience', { method: 'POST', body: JSON.stringify({ path: 'plan.md', audience: [ada, bo] }) })).status).toBe(200);
    const spaceRef = git(dirA, 'for-each-ref', '--format=%(refname)', 'refs/spaces/');
    const space = /^refs\/spaces\/([0-9a-f]{32})\/heads\/main$/.exec(spaceRef)![1]!;
    const sealedRef = (signer: string) => `refs/kuraa/sealed-spaces/${signer}/${space}/heads/main`;
    const [adaSigner, boSigner] = await Promise.all([signerOf(a), signerOf(b)]);

    // Ada's moves, sealed in her device's log, taken in on Bo's: the commit her space is at.
    await until(() => !!refOr(dirA, spaceRef) && refOr(dirB, sealedRef(adaSigner)) === refOr(dirA, spaceRef), 30_000, 'Ada’s sealed pack taken in on Bo’s device');
    // Plain git brought the same.
    await until(() => refOr(dirB, spaceRef) === refOr(dirA, spaceRef), 30_000, 'the space on Bo’s device by plain git');

    // Bo changes it: his device seals it in a log of its own, which Ada's takes in, thin, on the commits it builds on.
    writeFileSync(join(dirB, 'plan.md'), '# Plan\n\nThe surprise party is on Friday. Bo brings cake.\n');
    await b.host.serial(() => b.host.commitPaths(['plan.md'], 'Cake'));
    await until(() => refOr(dirA, sealedRef(boSigner)) === refOr(dirB, spaceRef), 30_000, 'Bo’s sealed pack taken in on Ada’s device');
    expect(git(dirA, 'show', `${sealedRef(boSigner)}:plan.md`)).toContain('Bo brings cake');

    // Sealed where it is kept: no commit of the space, nor its branch's name, in the logs' store as written.
    const store = join(git(dirA, 'rev-parse', '--absolute-git-dir'), 'kuraa', 'pack-logs');
    expect(holds(store, Buffer.from(refOr(dirA, spaceRef)))).toBe(false);
    expect(holds(store, Buffer.from('"refs"'))).toBe(false);
  }, 120_000);
});
