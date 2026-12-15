// The person's folder opened by them alone (0579): keepToOwner.
import { chmod, mkdtemp, mkdir, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keepToOwner } from '../src/base/files.js';

const modeOf = async (p: string) => (await stat(p)).mode & 0o777;

describe.skipIf(process.platform === 'win32')('keepToOwner', () => {
  it('makes a folder that is not there, its owner alone', async () => {
    const d = join(await mkdtemp(join(tmpdir(), 'kuraa-private-')), 'a', '.kuraa');
    await keepToOwner(d);
    expect(await modeOf(d)).toBe(0o700);
  });

  it('closes a folder others could read, leaving what is in it as it was', async () => {
    const d = await mkdtemp(join(tmpdir(), 'kuraa-private-'));
    await chmod(d, 0o755);
    await writeFile(join(d, 'settings.json'), '{}', { mode: 0o644 });
    await keepToOwner(d);
    expect(await modeOf(d)).toBe(0o700);
    expect(await modeOf(join(d, 'settings.json'))).toBe(0o644);
  });

  it('leaves a link as it is, and what it points to', async () => {
    const base = await mkdtemp(join(tmpdir(), 'kuraa-private-'));
    const target = join(base, 'elsewhere');
    await mkdir(target, { mode: 0o755 });
    await chmod(target, 0o755);
    await symlink(target, join(base, 'link'));
    await keepToOwner(join(base, 'link'));
    expect(await modeOf(target)).toBe(0o755);
  });
});
