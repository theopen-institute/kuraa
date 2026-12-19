// A secret a welcome hands a device joining (0099, 0121, 0916): where the records say no removal carries one, from a
// server it must be the one the link's maker had, and a link that says none (from before 0121) takes none (0453, L6);
// from a person's device, as given. With a removal on record: records.test.ts, 'the secret a removal carries'.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repositoryAt } from '../src/repositoryAt.js';
import { Identity } from '../src/peers/identity.js';
import { secretHashOf, type InviteLink } from '../src/peers/invite.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('the secret a welcome hands over, no removal on record', () => {
  it('from a server: the link maker’s, refused where the link says none; from a person’s device: as given', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-secret-'));
    dirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    const ws = (await id.found()).id;
    const [right, wrong] = ['ab'.repeat(32), 'cd'.repeat(32)];
    const link = { secretHash: secretHashOf(right) } as InviteLink;
    expect(await id.secretMatches([], ws, right, link, true)).toBe(true);
    expect(await id.secretMatches([], ws, wrong, link, true)).toBe(false);
    expect(await id.secretMatches([], ws, right, {} as InviteLink, true)).toBe(false);
    expect(await id.secretMatches([], ws, right, undefined, true)).toBe(false);
    expect(await id.secretMatches([], ws, wrong, link, false)).toBe(true);
  });
});
