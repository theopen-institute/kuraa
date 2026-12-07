import { describe, expect, it } from 'vitest';
import { BACKUPS, contribute, defineHost, type BackupMaker } from '@kuraa-writer/host-kit';
import { backupMakers, backupOffers, makeBackup } from '../src/backupMaking.js';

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
    expect(backupMakers(features, manifests, { backup: false })).toEqual([]);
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
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'n', signIn: async () => null, log: () => undefined })).rejects.toThrow(/No token is kept for example\.org/);
    await expect(makeBackup({ makers, key: 'backup.git@nowhere', name: 'n', signIn: token, log: () => undefined })).rejects.toThrow(/No repository can be made/);
    await expect(makeBackup({ makers, key: 'backup.git@example.org', name: 'n', signIn: token, log: () => undefined })).rejects.toThrow(/no https address/);
  });
});
