import { describe, expect, it } from 'vitest';
import { BACKUPS, contribute, defineHost, type BackupKind, type BackupMaker } from '@kuraa-writer/host-kit';
import { backupMakers, backupOffers, deletableOn, deleteMade, makeBackup } from '../src/backupMaking.js';

const manifest = (id: string) => ({ id, scope: 'person', onByDefault: true, host: './host.js', brings: { features: [id] }, requires: { 'kuraa.host': '6.0' }, uses: { 'kuraa.backup-kinds': '1.1' } });

function feature(id: string, make?: Partial<BackupMaker>) {
  const maker: BackupMaker | undefined = make && { sites: ['example.org'], hosts: ['api.example.org'], label: 'Back up to Example', make: async () => ({ url: 'https://example.org/ada/notes.git' }), ...make };
  return defineHost({ id, contributes: [contribute(BACKUPS, { id: 'git', label: 'Personal backup', ...(maker ? { make: maker } : {}) })] });
}

const token = async (site: string) => (site === 'example.org' ? { username: 'oauth2', password: 't0k' } : null);

describe('repositories made for a new workspace’s backups (0466)', () => {
  it('offers a kind’s maker on each of its sites whose token is kept, of the features on for you', async () => {
    const features = [feature('backup', { sites: ['example.org', 'other.org'] }), feature('plain')];
    const manifests = [manifest('backup'), manifest('plain')];
    const makers = backupMakers(features, manifests);
    expect(makers.map((m) => m.key)).toEqual(['backup.git@example.org', 'backup.git@other.org']);
    expect(await backupOffers(makers, token)).toEqual([{ key: 'backup.git@example.org', kind: 'backup.git', feature: 'backup', site: 'example.org', label: 'Back up to Example' }]);
    // Turned off for you: none.
    expect(backupMakers(features, manifests, { person: { backup: false } })).toEqual([]);
    // Read as the page reads it (1000 R7, feature-kit's onForYou): the server keeping your identity fixing it off, over
    // your own switch.
    expect(backupMakers(features, manifests, { person: { backup: true }, server: { backup: { on: false, fixed: true } } })).toEqual([]);
  });

  it('makes one with the site’s token, and gives the kind and its address', async () => {
    let given: unknown;
    const makers = backupMakers([feature('backup', { make: async (r) => ((given = r), { url: 'https://example.org/ada/My-novel.git' }) })], [manifest('backup')]);
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'My novel', signIn: token, log: () => undefined }))
      .resolves.toEqual({ kind: 'backup.git', url: 'https://example.org/ada/My-novel.git', label: 'Back up to Example' });
    expect(given).toEqual({ name: 'My novel', site: 'example.org', token: 't0k', user: 'oauth2' });
  });

  it('lets a maker reach its own hosts alone', async () => {
    const makers = backupMakers([feature('backup', { make: async (_r, ctx) => ((await ctx.fetch('https://elsewhere.example/steal')), { url: 'https://example.org/x.git' }) })], [manifest('backup')]);
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'n', signIn: token, log: () => undefined })).rejects.toThrow(/reaches elsewhere\.example/);
  });

  it('says where there is no token, no such maker, or no https address', async () => {
    const makers = backupMakers([feature('backup', { make: async () => ({ url: 'git@example.org:ada/x.git' }) })], [manifest('backup')]);
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'n', signIn: async () => null, log: () => undefined })).rejects.toThrow(/No token for example\.org/);
    await expect(makeBackup({ makers, key: 'backup.git@nowhere', name: 'n', signIn: token, log: () => undefined })).rejects.toThrow(/can’t make a repository here/);
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'n', signIn: token, log: () => undefined })).rejects.toThrow(/no https address/);
  });
});

describe('a repository Kuraa made, deleted with its backup (0544)', () => {
  const kindOf = (make?: Partial<BackupMaker>) => (feature('backup', make).contributes![0]!.contribution as BackupKind);

  it('keeps which it made only where its kind can delete it', async () => {
    const plain = backupMakers([feature('backup', { make: async () => ({ url: 'https://example.org/ada/n.git', id: '7' }) })], [manifest('backup')]);
    await expect(makeBackup({ makers: plain, key: 'backup.git@example.org', name: 'n', signIn: token, log: () => undefined })).resolves.not.toHaveProperty('made');
    const deleting = backupMakers([feature('backup', { make: async () => ({ url: 'https://example.org/ada/n.git', id: '7' }), delete: async () => undefined })], [manifest('backup')]);
    await expect(makeBackup({ makers: deleting, key: 'backup.git@example.org', name: 'n', signIn: token, log: () => undefined })).resolves.toMatchObject({ made: { site: 'example.org', id: '7' } });
  });

  it('asks its maker, with the site’s token, reaching its own hosts alone; only on a site of its', async () => {
    let given: unknown;
    const kind = kindOf({ delete: async (r, ctx) => ((given = r), void (await ctx.fetch('https://elsewhere.example/x'))) });
    expect(deletableOn(kind, { site: 'example.org' })).toBe('example.org');
    expect(deletableOn(kind, { site: 'other.org' })).toBeNull();
    expect(deletableOn(kindOf(), { site: 'example.org' })).toBeNull();
    const o = { feature: 'backup', kind, made: { site: 'example.org', id: '7' }, url: 'https://example.org/ada/n.git', signIn: token, log: () => undefined };
    await expect(deleteMade(o)).rejects.toThrow(/reaches elsewhere\.example/);
    expect(given).toEqual({ id: '7', url: 'https://example.org/ada/n.git', site: 'example.org', token: 't0k', user: 'oauth2' });
    await expect(deleteMade({ ...o, made: { site: 'other.org', id: '7' } })).rejects.toThrow(/can’t delete repositories on other\.org/);
    await expect(deleteMade({ ...o, signIn: async () => null })).rejects.toThrow(/No token for example\.org/);
  });
});
