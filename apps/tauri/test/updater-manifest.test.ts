// The release's latest.json (scripts/updater-manifest.mjs), which installed
// copies of the Tauri app read: each platform's part names every kind of update
// Tauri's updater asks for there, under the names it asks by.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { arch, execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../scripts/updater-manifest.mjs');
const version = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../desktop/package.json'), 'utf8')) as { version: string }).version;
const cpu = arch === 'arm64' ? 'aarch64' : 'x86_64';
const run = (args: string[]) => execFileSync(execPath, [SCRIPT, ...args], { env: { ...process.env, KURAA_UPDATES: 'github:someone/kuraa' }, stdio: 'pipe' }).toString();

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
const read = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as { version: string; platforms: Record<string, { signature: string; url: string }> };
const at = (file: string) => `https://github.com/someone/kuraa/releases/download/v${version}/${file}`;

describe('the updater manifest', () => {
  it('lists a Linux package under its own kind, which a copy installed from one asks for first (0135)', () => {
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
});
