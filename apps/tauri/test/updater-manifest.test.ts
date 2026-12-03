// The release's latest.json (scripts/updater-manifest.mjs), which installed
// copies of the Tauri app read: each platform's part names every kind of update
// Tauri's updater asks for there, under the names it asks by. And the .yml files
// copies of the Electron app read, naming the same builds, so they take the
// Tauri app as their update (0140).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { arch, execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../scripts/updater-manifest.mjs');
const version = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../package.json'), 'utf8')) as { version: string }).version;
const cpu = arch === 'arm64' ? 'aarch64' : 'x86_64';
const run = (args: string[], more: Record<string, string> = {}) =>
  execFileSync(execPath, [SCRIPT, ...args], { env: { ...process.env, KURAA_UPDATES: 'github:someone/kuraa', KURAA_RELEASE_NOTES: '', KURAA_RELEASE_NOTES_FILE: '', ...more }, stdio: 'pipe' }).toString();

/** A bundle folder as `tauri build` leaves it: each file with its signature beside it (unless left out). */
function bundle(files: Record<string, string[]>, unsigned: string[] = []): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-manifest-'));
  for (const [folder, names] of Object.entries(files)) {
    mkdirSync(join(dir, folder));
    for (const name of names) {
      writeFileSync(join(dir, folder, name), 'the update');
      if (!unsigned.includes(name)) writeFileSync(join(dir, folder, `${name}.sig`), `signature of ${name}\n`);
    }
  }
  return dir;
}
const read = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as { version: string; notesUrl?: string; notes?: string; platforms: Record<string, { signature: string; url: string }> };
const at = (file: string) => `https://github.com/someone/kuraa/releases/download/v${version}/${file}`;

describe('the updater manifest', () => {
  it('lists a Linux package under its own kind, which a copy installed from one asks for first (0136)', () => {
    const dir = bundle({ appimage: ['Kuraa_1_amd64.AppImage'], deb: ['Kuraa_1_amd64.deb'], rpm: ['Kuraa-1-1.x86_64.rpm'] });
    run(['part', '--bundle', dir, '--os', 'linux']);
    const part = read(dir, `latest-linux-${cpu}.json`);
    expect(part.version).toBe(version);
    expect(part.platforms).toEqual({
      [`linux-${cpu}`]: { signature: 'signature of Kuraa_1_amd64.AppImage', url: at('Kuraa_1_amd64.AppImage') },
      [`linux-${cpu}-deb`]: { signature: 'signature of Kuraa_1_amd64.deb', url: at('Kuraa_1_amd64.deb') },
      [`linux-${cpu}-rpm`]: { signature: 'signature of Kuraa-1-1.x86_64.rpm', url: at('Kuraa-1-1.x86_64.rpm') },
    });
  });

  it('makes no part while a package is missing or unsigned: its copies would never update', () => {
    const none = bundle({ appimage: ['Kuraa_1_amd64.AppImage'], deb: ['Kuraa_1_amd64.deb'] });
    expect(() => run(['part', '--bundle', none, '--os', 'linux'])).toThrow(/Expected one signed update in .*rpm, found 0/);
    const unsigned = bundle({ appimage: ['Kuraa_1_amd64.AppImage'], deb: ['Kuraa_1_amd64.deb'], rpm: ['Kuraa-1-1.x86_64.rpm'] }, ['Kuraa_1_amd64.deb']);
    expect(() => run(['part', '--bundle', unsigned, '--os', 'linux'])).toThrow(/Expected one signed update in .*deb, found 0/);
  });

  it('lists the Windows installer, and merges every platform\'s part into one', () => {
    const win = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', win, '--os', 'windows']);
    expect(read(win, `latest-windows-${cpu}.json`).platforms).toEqual({ [`windows-${cpu}`]: { signature: 'signature of Kuraa_1_x64-setup.exe', url: at('Kuraa_1_x64-setup.exe') } });
    const linux = bundle({ appimage: ['Kuraa_1_amd64.AppImage'], deb: ['Kuraa_1_amd64.deb'], rpm: ['Kuraa-1-1.x86_64.rpm'] });
    run(['part', '--bundle', linux, '--os', 'linux']);
    writeFileSync(join(win, `latest-linux-${cpu}.json`), readFileSync(join(linux, `latest-linux-${cpu}.json`)));
    run(['merge', win]);
    expect(Object.keys(read(win, 'latest.json').platforms).sort()).toEqual([`linux-${cpu}`, `linux-${cpu}-deb`, `linux-${cpu}-rpm`, `windows-${cpu}`]);
  });

  it("gathers each platform's code on its own into latest.json's code (0145)", () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    const part = (key: string, shell: string) => ({ version, code: { [key]: { shell, manifest: at(`m-${key}.json`), signature: 'sig', archive: at(`a-${key}.tar.gz`) } } });
    writeFileSync(join(dir, 'code-win-x64.json'), JSON.stringify(part('windows-x86_64', 'shell-w')));
    writeFileSync(join(dir, 'code-mac-arm64.json'), JSON.stringify(part('darwin-aarch64', 'shell-m')));
    run(['merge', dir]);
    const code = (read(dir, 'latest.json') as unknown as { code: Record<string, { shell: string }> }).code;
    expect(Object.keys(code).sort()).toEqual(['darwin-aarch64', 'windows-x86_64']);
    expect(code['darwin-aarch64'].shell).toBe('shell-m');
    // Code of another version: not merged.
    writeFileSync(join(dir, 'code-mac-arm64.json'), JSON.stringify({ ...part('darwin-aarch64', 'shell-m'), version: '0.0.1' }));
    expect(() => run(['merge', dir])).toThrow(/versions/);
  });

  it("says where the release's notes are: its GitHub page, or KURAA_RELEASE_NOTES (0143)", () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    run(['merge', dir]);
    expect(read(dir, 'latest.json').notesUrl).toBe(`https://github.com/someone/kuraa/releases/tag/v${version}`);
    run(['merge', dir], { KURAA_RELEASE_NOTES: 'https://kuraa.example/notes/' });
    expect(read(dir, 'latest.json').notesUrl).toBe('https://kuraa.example/notes/');
    expect(() => run(['merge', dir], { KURAA_RELEASE_NOTES: 'http://kuraa.example/notes/' })).toThrow(/should be an https URL/);
  });

  it("says the protocols its devices speak, link.ts's, for the app to warn of a server left behind (0293)", () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    run(['merge', dir]);
    const link = readFileSync(resolve(import.meta.dirname, '../../../packages/host/src/peers/link.ts'), 'utf8');
    const said = (name: string) => Number(new RegExp(`export const ${name} = (\\d+);`).exec(link)![1]);
    expect(read(dir, 'latest.json')).toMatchObject({ protocol: said('PROTOCOL'), minProtocol: said('MIN_PROTOCOL') });
  });

  it('carries the notes themselves where a file of them is given, for the app to show (0262)', () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    run(['merge', dir]);
    expect(read(dir, 'latest.json').notes).toBeUndefined();
    const file = join(mkdtempSync(join(tmpdir(), 'kuraa-notes-')), 'notes.md');
    writeFileSync(file, '## New\n\n- Kept in the menu bar\n');
    run(['merge', dir], { KURAA_RELEASE_NOTES_FILE: file });
    expect(read(dir, 'latest.json')).toMatchObject({ notes: '## New\n\n- Kept in the menu bar', notesUrl: `https://github.com/someone/kuraa/releases/tag/v${version}` });
    writeFileSync(file, '  \n');
    run(['merge', dir], { KURAA_RELEASE_NOTES_FILE: file });
    expect(read(dir, 'latest.json').notes).toBeUndefined();
  });

  it("carries earlier releases' notes, newest first, for a copy several releases behind (0296)", () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    const history = mkdtempSync(join(tmpdir(), 'kuraa-history-'));
    const [major, minor] = version.split('.').map(Number) as [number, number];
    // Older ones, out of order, and one without notes; this release itself, a newer one and a pre-release: left out.
    for (let n = 0; n < 25; n++) writeFileSync(join(history, `v0.0.${n}.md`), `- Change ${n}\n`);
    writeFileSync(join(history, 'v0.0.25.md'), '\n');
    writeFileSync(join(history, `v${version}.md`), '- This one');
    writeFileSync(join(history, `v${major}.${minor + 1}.0.md`), '- Newer');
    writeFileSync(join(history, `v0.0.30-rc.1.md`), '- A candidate');
    run(['merge', dir], { KURAA_RELEASE_HISTORY_DIR: history });
    const earlier = (read(dir, 'latest.json') as unknown as { history: { version: string; notes: string; notesUrl?: string }[] }).history;
    expect(earlier).toHaveLength(20);
    expect(earlier[0]).toEqual({ version: '0.0.24', notes: '- Change 24', notesUrl: 'https://github.com/someone/kuraa/releases/tag/v0.0.24' });
    expect(earlier.map((h) => h.version)).toEqual(Array.from({ length: 20 }, (_, i) => `0.0.${24 - i}`));
    // None given: no history.
    run(['merge', dir]);
    expect((read(dir, 'latest.json') as unknown as { history?: unknown }).history).toBeUndefined();
  });

  it("names the same builds for the Electron app's updater, by their sha512, in the .yml files it asks for (0140)", () => {
    const gathered = mkdtempSync(join(tmpdir(), 'kuraa-gathered-'));
    const sha512 = createHash('sha512').update('the update').digest('base64');
    const parts: [string, Record<string, string[]>, string][] = [
      ['windows', { nsis: ['Kuraa_1_x64-setup.exe'] }, 'x86_64'],
      ['linux', { appimage: ['Kuraa_1_amd64.AppImage'], deb: ['Kuraa_1_amd64.deb'], rpm: ['Kuraa-1-1.x86_64.rpm'] }, 'x86_64'],
      ['linux', { appimage: ['Kuraa_1_aarch64.AppImage'], deb: ['Kuraa_1_arm64.deb'], rpm: ['Kuraa-1-1.aarch64.rpm'] }, 'aarch64'],
    ];
    for (const [os, files, cpu] of parts) {
      const dir = bundle(files);
      run(['part', '--bundle', dir, '--os', os, '--cpu', cpu]);
      for (const kind of ['latest', 'electron']) copyFileSync(join(dir, `${kind}-${os}-${cpu}.json`), join(gathered, `${kind}-${os}-${cpu}.json`));
    }
    // A Mac's two, as package-mac.mjs writes them.
    for (const cpu of ['aarch64', 'x86_64']) {
      const zip = `Kuraa-${version}-mac-${cpu === 'aarch64' ? 'arm64' : 'x64'}.zip`;
      writeFileSync(join(gathered, `electron-darwin-${cpu}.json`), JSON.stringify({ version, releaseDate: '2026-01-01T00:00:00.000Z', files: [{ url: zip, sha512, size: 10 }] }));
    }
    run(['merge', gathered]);
    const yml = (name: string) => readFileSync(join(gathered, name), 'utf8');
    expect(yml('latest.yml')).toContain(`version: ${version}\nfiles:\n  - url: Kuraa_1_x64-setup.exe\n    sha512: ${sha512}\n    size: 10\npath: Kuraa_1_x64-setup.exe\nsha512: ${sha512}\n`);
    // An AppImage takes the first; a package finds its own kind among them.
    expect(yml('latest-linux.yml')).toMatch(/files:\n {2}- url: Kuraa_1_amd64\.AppImage\n[^]* {2}- url: Kuraa_1_amd64\.deb\n[^]* {2}- url: Kuraa-1-1\.x86_64\.rpm\n[^]*path: Kuraa_1_amd64\.AppImage\n/);
    expect(yml('latest-linux-arm64.yml')).toContain('  - url: Kuraa_1_arm64.deb');
    // Both processors in one: electron-updater picks arm64 by its name.
    expect(yml('latest-mac.yml')).toContain(`  - url: Kuraa-${version}-mac-arm64.zip`);
    expect(yml('latest-mac.yml')).toContain(`  - url: Kuraa-${version}-mac-x64.zip`);
  });

  it('merges nothing of another version', () => {
    const dir = bundle({ nsis: ['Kuraa_1_x64-setup.exe'] });
    run(['part', '--bundle', dir, '--os', 'windows']);
    writeFileSync(join(dir, 'electron-darwin-aarch64.json'), JSON.stringify({ version: '0.0.1', releaseDate: 'x', files: [] }));
    expect(() => run(['merge', dir])).toThrow(/versions/);
  });
});
