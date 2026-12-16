// A server device's copy sealed as its person leaves, opened as they come back (decision 0073, step 4b).
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, truncateSync, writeFileSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { isPlain, openCopy, SealedCopyDamaged, sealCopy } from '../src/sealedCopy.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server device's folder, with its person's work in it and its keys' files beside, its copy plain. */
async function device(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-sealed-copy-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'workspaces', 'notes', '.git', 'objects'), { recursive: true });
  writeFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), '# Plan\n\nOn Friday.\n');
  writeFileSync(join(dir, 'workspaces', 'notes', '.git', 'objects', 'big'), randomBytes(300_000));
  symlinkSync('plan.md', join(dir, 'workspaces', 'notes', 'link.md'));
  mkdirSync(join(dir, 'you'));
  writeFileSync(join(dir, 'you', 'settings.json'), '{"theme":"Dusk"}');
  writeFileSync(join(dir, 'yours-listed.json'), '["notes"]');
  writeFileSync(join(dir, 'signing.json'), '{"publicKey":"ab"}');
  expect(await openCopy(dir, 'dev1', vault)).toBe('none');
  return dir;
}

const vault = randomBytes(32);

/** Corestore as the host has it (its pack logs, the policy's base), from the host's own dependencies. */
const Corestore = createRequire(join(__dirname, '../../host/package.json'))('corestore') as new (dir: string) => {
  ready(): Promise<void>;
  close(): Promise<void>;
  get(o: { name: string }): { ready(): Promise<void>; append(b: Buffer): Promise<unknown>; get(i: number): Promise<Buffer | null>; length: number };
};

describe('a server device’s copy, sealed while its person is away (0073, step 4b)', () => {
  it('is sealed whole as it stops, nothing of it left plain, and opened as it was', async () => {
    const dir = await device();
    const big = readFileSync(join(dir, 'workspaces', 'notes', '.git', 'objects', 'big'));
    expect(isPlain(dir)).toBe(true);
    const size = await sealCopy(dir, 'dev1', vault);
    expect(size).toBeGreaterThan(300_000);
    for (const n of ['workspaces', 'you', 'yours-listed.json']) expect(existsSync(join(dir, n))).toBe(false);
    // What is read before the vault opens stays as it is.
    expect(readFileSync(join(dir, 'signing.json'), 'utf8')).toBe('{"publicKey":"ab"}');
    expect(isPlain(dir)).toBe(false);
    const sealed = readFileSync(join(dir, 'copy.sealed'));
    for (const plain of ['Friday', 'Dusk', 'plan.md', 'settings.json']) expect(sealed.includes(plain)).toBe(false);

    expect(await openCopy(dir, 'dev1', vault)).toBe('opened');
    expect(readFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), 'utf8')).toBe('# Plan\n\nOn Friday.\n');
    expect(readFileSync(join(dir, 'workspaces', 'notes', '.git', 'objects', 'big')).equals(big)).toBe(true);
    expect(readlinkSync(join(dir, 'workspaces', 'notes', 'link.md'))).toBe('plan.md');
    expect(readFileSync(join(dir, 'you', 'settings.json'), 'utf8')).toBe('{"theme":"Dusk"}');
    expect(readFileSync(join(dir, 'yours-listed.json'), 'utf8')).toBe('["notes"]');
    expect(existsSync(join(dir, 'copy.sealed'))).toBe(false);
    expect(existsSync(join(dir, '.opening'))).toBe(false);
    expect(isPlain(dir)).toBe(true);
    // Sealed and opened again, as each time its person leaves and comes back.
    await sealCopy(dir, 'dev1', vault);
    expect(await openCopy(dir, 'dev1', vault)).toBe('opened');
    expect(readFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), 'utf8')).toContain('Friday');
  });

  it('keeps a Corestore in it usable as it is opened again, its device file made afresh', async () => {
    // A store's device file is bound to its inode, which no copy keeps: carried, the store would be refused as moved.
    const dir = await device();
    const at = join(dir, 'workspaces', 'notes', '.kuraa-state', 'pack-logs');
    let store = new Corestore(at);
    let core = store.get({ name: 'packs/a' });
    await core.ready();
    await core.append(Buffer.from('first'));
    await store.close();
    await sealCopy(dir, 'dev1', vault);
    expect(await openCopy(dir, 'dev1', vault)).toBe('opened');
    store = new Corestore(at);
    core = store.get({ name: 'packs/a' });
    await core.ready();
    await core.append(Buffer.from('second'));
    expect(core.length).toBe(2);
    expect((await core.get(0))?.toString()).toBe('first');
    await store.close();
  });

  it('opens with its own vault key alone, for its own device alone, and is refused damaged or cut off, nothing deleted', async () => {
    const dir = await device();
    await sealCopy(dir, 'dev1', vault);
    const whole = readFileSync(join(dir, 'copy.sealed'));
    await expect(openCopy(dir, 'dev1', randomBytes(32))).rejects.toThrow(SealedCopyDamaged);
    await expect(openCopy(dir, 'dev2', vault)).rejects.toThrow(SealedCopyDamaged);
    // A byte changed.
    const changed = Buffer.from(whole);
    changed[changed.length - 100]! ^= 1;
    writeFileSync(join(dir, 'copy.sealed'), changed);
    await expect(openCopy(dir, 'dev1', vault)).rejects.toThrow(SealedCopyDamaged);
    // Its last part cut off, at a part's end: refused too, not taken as all there was.
    writeFileSync(join(dir, 'copy.sealed'), whole);
    truncateSync(join(dir, 'copy.sealed'), 20 + 24 + 4 + 64 * 1024 + 17);
    await expect(openCopy(dir, 'dev1', vault)).rejects.toThrow(SealedCopyDamaged);
    expect(existsSync(join(dir, 'workspaces'))).toBe(false);
    expect(existsSync(join(dir, '.opening'))).toBe(false);
    expect(isPlain(dir)).toBe(false);
    // Still there, and opened whole once it is as it was.
    writeFileSync(join(dir, 'copy.sealed'), whole);
    expect(await openCopy(dir, 'dev1', vault)).toBe('opened');
    expect(readFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), 'utf8')).toContain('Friday');
  });

  it('keeps a copy a crash left plain, the newest it has, and deletes what a sealing cut short left behind', async () => {
    // Stopped by a crash while open: its copy plain, newer than any sealed one.
    const dir = await device();
    await sealCopy(dir, 'dev1', vault);
    await openCopy(dir, 'dev1', vault);
    writeFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), '# Plan\n\nOn Saturday.\n');
    expect(await openCopy(dir, 'dev1', vault)).toBe('plain');
    expect(readFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), 'utf8')).toContain('Saturday');

    // Stopped by a crash as it was deleting its plain copy, once sealed: what was left is older than the sealed copy.
    await sealCopy(dir, 'dev1', vault);
    mkdirSync(join(dir, 'workspaces', 'notes'), { recursive: true });
    writeFileSync(join(dir, 'workspaces', 'notes', 'half.md'), 'left behind');
    expect(await openCopy(dir, 'dev1', vault)).toBe('opened');
    expect(existsSync(join(dir, 'workspaces', 'notes', 'half.md'))).toBe(false);
    expect(readFileSync(join(dir, 'workspaces', 'notes', 'plan.md'), 'utf8')).toContain('Saturday');
  });

  it('seals nothing where there is nothing of its person’s, and keeps its own files private', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-sealed-copy-'));
    dirs.push(dir);
    expect(await sealCopy(dir, 'dev1', vault)).toBeNull();
    expect(existsSync(join(dir, 'copy.sealed'))).toBe(false);
    const full = await device();
    await sealCopy(full, 'dev1', vault);
    expect(statSync(join(full, 'copy.sealed')).mode & 0o077).toBe(0);
  });
});
