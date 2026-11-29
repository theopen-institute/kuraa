// Code-only updates (decision 0145): the shell's fingerprint (scripts/shell-fingerprint.mjs),
// which code downloaded on its own must have been made for, changes with the shell and
// not with the code or the version; and a release's code (scripts/code-package.mjs) is
// the host's files without the shell's native addons, each with its size and sha256.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a script, not typed
import { shellFingerprint } from '../scripts/shell-fingerprint.mjs';
// @ts-expect-error: a script, not typed
import { codeFiles, codeManifest } from '../scripts/code-package.mjs';

function write(root: string, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
}

/** A checkout as the fingerprint sees one, staged for a Mac on Apple silicon: what git has and ignores, as the repository has it. */
function checkout(): string {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-shell-'));
  execFileSync('git', ['init', '-q'], { cwd: root });
  write(root, {
    '.gitignore': 'apps/tauri/build/\napps/tauri/src-tauri/staged/\napps/tauri/src-tauri/binaries/\napps/tauri/src-tauri/target/\n',
    'apps/tauri/package.json': '{ "version": "0.14.1" }\n',
    'apps/tauri/src-tauri/src/main.rs': 'fn main() {}\n',
    'apps/tauri/src-tauri/tauri.conf.json': '{ "version": "../package.json" }\n',
    'apps/tauri/src/host.ts': '// the host\n',
    'apps/tauri/build/bridge.js': '// the bridge\n',
    'apps/tauri/build/pages/updates.html': '<!doctype html>\n',
    'apps/tauri/src-tauri/binaries/node-aarch64-apple-darwin': 'node 24.20.0',
    'apps/tauri/src-tauri/staged/git/bin/git': 'git',
    'apps/tauri/src-tauri/staged/host/native/darwin-arm64/sodium-native.node': 'sodium',
    'apps/tauri/src-tauri/staged/host/kuraa-desktop.mjs': '// the code\n',
    'apps/tauri/src-tauri/staged/host/web/index.html': '<!doctype html>\n',
    'packages/client/src/shell.ts': 'export interface ShellBridge {}\n',
    'packages/client/src/App.vue': '<template />\n',
    'apps/web/src/shell.ts': '// the web shell\n',
  });
  execFileSync('git', ['add', '-A'], { cwd: root });
  return root;
}

describe("the shell's fingerprint", () => {
  it('is the same from one build to the next, and changes with the shell alone', () => {
    const root = checkout();
    const fp = () => shellFingerprint('mac-arm64', root) as string;
    const first = fp();
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(fp()).toBe(first);
    // The code, the client, the version: not the shell.
    write(root, { 'apps/tauri/src-tauri/staged/host/kuraa-desktop.mjs': '// the code, changed\n', 'packages/client/src/App.vue': '<template><main /></template>\n', 'apps/tauri/package.json': '{ "version": "0.14.2" }\n' });
    expect(fp()).toBe(first);
    // Each part of the shell, in turn.
    const changes: Record<string, string>[] = [
      { 'apps/tauri/src-tauri/src/main.rs': 'fn main() { run() }\n' },
      { 'apps/tauri/build/bridge.js': '// the bridge, changed\n' },
      { 'apps/tauri/src-tauri/binaries/node-aarch64-apple-darwin': 'node 24.21.0' },
      { 'apps/tauri/src-tauri/staged/git/bin/git': 'git, newer' },
      { 'apps/tauri/src-tauri/staged/host/native/darwin-arm64/sodium-native.node': 'sodium, newer' },
      { 'apps/tauri/src/host.ts': '// the host, answering another message\n' },
      { 'packages/client/src/shell.ts': 'export interface ShellBridge { more(): void }\n' },
      // A file new to the shell, not yet committed.
      { 'apps/tauri/src-tauri/src/code.rs': '// new\n' },
    ];
    let last = first;
    for (const change of changes) {
      write(root, change);
      const now = fp();
      expect(now, Object.keys(change)[0]).not.toBe(last);
      last = now;
    }
  });

  it('is for one platform: another has its own Node, git and native addons', () => {
    const root = checkout();
    expect(() => shellFingerprint('win-x64', root)).toThrow(/No Node for win-x64/);
  });
});

describe("a release's code", () => {
  it("is the host's files without the shell's native addons, each with its size and sha256", () => {
    const root = checkout();
    const host = join(root, 'apps/tauri/src-tauri/staged/host');
    const files = codeFiles(host) as [string, string][];
    expect(files.map(([rel]) => rel)).toEqual(['kuraa-desktop.mjs', 'web/index.html']);
    const sha = (s: string) => createHash('sha256').update(s).digest('hex');
    expect(codeManifest(files, 'the-shell', '0.14.2')).toEqual({
      version: '0.14.2',
      shell: 'the-shell',
      files: [
        { path: 'kuraa-desktop.mjs', size: 12, sha256: sha('// the code\n') },
        { path: 'web/index.html', size: 16, sha256: sha('<!doctype html>\n') },
      ],
    });
  });

  it('is files alone, and has the host', () => {
    const root = checkout();
    const host = join(root, 'apps/tauri/src-tauri/staged/host');
    symlinkSync('index.html', join(host, 'web/link.html'));
    expect(() => codeFiles(host)).toThrow(/web\/link.html is not a file/);
    const empty = mkdtempSync(join(tmpdir(), 'kuraa-host-'));
    expect(() => codeFiles(empty)).toThrow(/No kuraa-desktop.mjs/);
  });
});
