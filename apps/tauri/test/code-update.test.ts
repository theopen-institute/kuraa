// Code-only updates (decision 0145): the shell's fingerprint (scripts/shell-fingerprint.mjs),
// which code downloaded on its own must have been made for, changes with what the shell is
// made from and not with the code, the code's side of its edges with the shell, or the version
// (0223); a release's code (scripts/code-package.mjs) is the host's files, its native addons too
// (0280), each with its size and sha256, packed with Brotli; and a release says whether copies of the last
// can take its code alone, and if not what in the shell changed (scripts/shell-changes.mjs).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a script, not typed
import { COMPILED_IN, NOT_THE_SHELL, shellFingerprint } from '../scripts/shell-fingerprint.mjs';
// @ts-expect-error: a script, not typed
import { codeFiles, codeManifest, packBrotli } from '../scripts/code-package.mjs';
// @ts-expect-error: a script, not typed
import { compareShells, namePaths, report } from '../scripts/shell-changes.mjs';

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
    'apps/tauri/scripts/build.mjs': '// builds the app\n',
    'apps/tauri/scripts/stage.mjs': '// stages the host\n',
    'apps/tauri/build/bridge.js': '// the bridge\n',
    'apps/tauri/build/pages/updates.html': '<!doctype html>\n',
    'apps/tauri/src-tauri/binaries/node-aarch64-apple-darwin': 'node 24.20.0',
    'apps/tauri/src-tauri/staged/host/native/darwin-arm64/sodium-native.node': 'sodium',
    'apps/tauri/src-tauri/staged/host/kuraa-desktop.mjs': '// the code\n',
    'apps/tauri/src-tauri/staged/host/web/index.html': '<!doctype html>\n',
    'core/signer/src/roles.rs': '// what each key signs\n',
    'core/host/src/signerRoles.json': '{ "roles": {} }\n',
    'core/client/src/shell.ts': 'export interface ShellBridge {}\n',
    'core/client/src/App.vue': '<template />\n',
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
    // The code, the client, the version: not the shell. Nor the code's side of its edges with the shell, nor how
    // the code is staged (0223): a release's code runs only on the shell that release carries it on whole.
    write(root, {
      'apps/tauri/src-tauri/staged/host/kuraa-desktop.mjs': '// the code, changed\n',
      'apps/tauri/src-tauri/staged/host/shared/vue.mjs': '// a new part of the code\n',
      'core/client/src/App.vue': '<template><main /></template>\n',
      'apps/tauri/package.json': '{ "version": "0.14.2" }\n',
      'apps/tauri/src/host.ts': '// the host, with a new flag\n',
      'core/client/src/shell.ts': 'export interface ShellBridge { more?(): void }\n',
      'apps/web/src/shell.ts': '// the web shell, signed in\n',
      'apps/tauri/scripts/stage.mjs': '// stages the host, laid out anew\n',
      // The native addons, the code's since 0280: a new build of one is not a new shell.
      'apps/tauri/src-tauri/staged/host/native/darwin-arm64/sodium-native.node': 'sodium, newer',
    });
    expect(fp()).toBe(first);
    // Each part of the shell, in turn.
    const changes: Record<string, string>[] = [
      { 'apps/tauri/src-tauri/src/main.rs': 'fn main() { run() }\n' },
      { 'apps/tauri/build/bridge.js': '// the bridge, changed\n' },
      { 'apps/tauri/src-tauri/binaries/node-aarch64-apple-darwin': 'node 24.21.0' },
      { 'apps/tauri/scripts/build.mjs': '// builds the app another way\n' },
      // Anything staged that is not the code: a new resource of the shell's.
      { 'apps/tauri/src-tauri/staged/tools/tool': 'a tool' },
      // A file new to the shell, not yet committed.
      { 'apps/tauri/src-tauri/src/code.rs': '// new\n' },
      // What is compiled into the program from outside its folder (1049): the signer, and the rules it is built with.
      { 'core/signer/src/roles.rs': '// what each key signs, with one more\n' },
      { 'core/host/src/signerRoles.json': '{ "roles": { "device": ["kuraa-signs-device"] } }\n' },
    ];
    let last = first;
    for (const change of changes) {
      write(root, change);
      const now = fp();
      expect(now, Object.keys(change)[0]).not.toBe(last);
      last = now;
    }
  });

  it('is not changed by the shell’s tests, their fixtures, or the container Linux is tested in (0271)', () => {
    const root = checkout();
    const fp = () => shellFingerprint('mac-arm64', root) as string;
    const first = fp();
    write(root, {
      'apps/tauri/src-tauri/tests/speech.rs': '#[test] fn speaks() {}\n',
      'apps/tauri/src-tauri/test-keys/update.key.pub': 'a key for the tests\n',
      'apps/tauri/linux/Containerfile': 'FROM rust\n',
      'core/signer/tests/vectors.rs': '#[test] fn signs() {}\n',
    });
    expect(fp()).toBe(first);
  });

  // 0.38.0 changed what the signer signs and nothing in src-tauri: its code went out alone to 0.37.2's app, whose
  // signer refused the new message, and no workspace opened (1049). So the list is held to the crates themselves.
  it('takes in everything compiled into the program from outside its folder (1049)', () => {
    const repo = resolve(import.meta.dirname, '../../..');
    const covered = (path: string) => [...COMPILED_IN, 'apps/tauri/src-tauri', 'apps/tauri/build'].some((s) => path === s || path.startsWith(`${s}/`));
    // Read in only by tests, or by the phone's app alone (0399).
    const apart = (path: string) => path.startsWith('dev/tests/fixtures/') || path.startsWith('apps/ios/') || NOT_THE_SHELL.some((s: string) => path === s || path.startsWith(`${s}/`));
    const missing: string[] = [];
    const crates = ['apps/tauri/src-tauri'];
    for (const crate of crates) {
      const toml = readFileSync(join(repo, crate, 'Cargo.toml'), 'utf8');
      for (const [, to] of toml.matchAll(/\{[^}\n]*\bpath\s*=\s*"([^"]+)"/g)) {
        const dep = relative(repo, resolve(repo, crate, to)).split(sep).join('/');
        if (apart(dep)) continue;
        if (!covered(dep)) missing.push(`${crate}/Cargo.toml: ${dep}`);
        if (!crates.includes(dep)) crates.push(dep);
      }
      const sources = execFileSync('git', ['ls-files', '-z', '--', `${crate}/src`, `${crate}/build.rs`], { cwd: repo, encoding: 'utf8' }).split('\0').filter(Boolean);
      for (const file of sources) {
        if (apart(file)) continue;
        for (const [, to] of readFileSync(join(repo, file), 'utf8').matchAll(/include(?:_str|_bytes)?!\(\s*"([^"]+)"/g)) {
          const read = relative(repo, resolve(repo, dirname(file), to)).split(sep).join('/');
          if (!apart(read) && !covered(read)) missing.push(`${file}: ${read}`);
        }
      }
    }
    expect(crates).toContain('core/signer');
    expect(missing).toEqual([]);
  });

  it('takes in how a Mac’s app is made only for a Mac', () => {
    const root = checkout();
    write(root, {
      'apps/tauri/src-tauri/binaries/node-x86_64-unknown-linux-gnu': 'node 24.20.0',
      'apps/tauri/src-tauri/staged/host/native/linux-x64/sodium-native.node': 'sodium',
    });
    const mac = shellFingerprint('mac-arm64', root) as string;
    const linux = shellFingerprint('linux-x64', root) as string;
    write(root, { 'apps/tauri/scripts/package-mac.mjs': '// signs a Mac’s app\n' });
    expect(shellFingerprint('mac-arm64', root)).not.toBe(mac);
    expect(shellFingerprint('linux-x64', root)).toBe(linux);
  });

  it('is for one platform: another has its own Node and git', () => {
    const root = checkout();
    expect(() => shellFingerprint('win-x64', root)).toThrow(/No Node for win-x64/);
  });
});

describe("a release's code", () => {
  it("is the host's files, its native addons too (0280), each with its size and sha256", () => {
    const root = checkout();
    const host = join(root, 'apps/tauri/src-tauri/staged/host');
    const files = codeFiles(host) as [string, string][];
    expect(files.map(([rel]) => rel)).toEqual(['kuraa-desktop.mjs', 'native/darwin-arm64/sodium-native.node', 'web/index.html']);
    const sha = (s: string) => createHash('sha256').update(s).digest('hex');
    expect(codeManifest(files, 'the-shell', '0.14.2')).toEqual({
      version: '0.14.2',
      shell: 'the-shell',
      files: [
        { path: 'kuraa-desktop.mjs', size: 12, sha256: sha('// the code\n') },
        { path: 'native/darwin-arm64/sodium-native.node', size: 6, sha256: sha('sodium') },
        { path: 'web/index.html', size: 16, sha256: sha('<!doctype html>\n') },
      ],
    });
  });

  it('is packed as a tar compressed with Brotli, holding the files listed and nothing else (0280)', () => {
    const root = checkout();
    const host = join(root, 'apps/tauri/src-tauri/staged/host');
    const files = codeFiles(host) as [string, string][];
    const archive = join(mkdtempSync(join(tmpdir(), 'kuraa-code-')), 'code.tar.br');
    packBrotli(host, files, archive);
    const tar = brotliDecompressSync(readFileSync(archive));
    // A tar's entries: a 512-byte header (its name first), then the file in 512-byte blocks.
    const names: string[] = [];
    for (let at = 0; at + 512 <= tar.length && tar[at] !== 0; ) {
      names.push(tar.subarray(at, at + 100).toString('utf8').replace(/\0.*$/s, ''));
      const size = parseInt(tar.subarray(at + 124, at + 136).toString('utf8').replace(/\0.*$/s, '').trim() || '0', 8);
      at += 512 + Math.ceil(size / 512) * 512;
    }
    expect(names).toEqual(files.map(([rel]) => rel));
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

describe("whether copies of the last release can take this one's code alone", () => {
  const files: [string, string][] = [['apps/tauri/src-tauri/src/main.rs', 'a'], ['apps/tauri/build/bridge.js', 'b']];
  const last = (shell: string) => ({ version: '0.19.1', code: { 'darwin-aarch64': { shell, manifest: 'https://example.org/Kuraa-0.19.1-code-mac-arm64.json' } } });
  const now = { target: 'mac-arm64', version: '0.20.0', shell: 'f'.repeat(64), files };

  it('says so when the shells are the same', () => {
    expect(report({ ...now, last: last('f'.repeat(64)), listed: files })).toEqual({ codeOnly: true, text: expect.stringContaining("0.19.1 on mac-arm64 can take 0.20.0's code alone") });
  });

  it('names what in the shell changed, from the files the last release listed', () => {
    const listed = [['apps/tauri/src-tauri/src/main.rs', 'old'], ['apps/tauri/src-tauri/src/gone.rs', 'c']];
    const { codeOnly, text } = report({ ...now, last: last('e'.repeat(64)), listed });
    expect(codeOnly).toBe(false);
    expect(text).toContain('take the whole app: the shell changed');
    expect(text).toContain('- changed: apps/tauri/src-tauri/src/main.rs');
    expect(text).toContain('- new: apps/tauri/build/bridge.js');
    expect(text).toContain('- gone: apps/tauri/src-tauri/src/gone.rs');
  });

  it('says what it cannot tell: a release from before the lists, or one with no code for this platform', () => {
    expect(report({ ...now, last: last('e'.repeat(64)), listed: null }).text).toContain('cannot be said');
    expect(report({ ...now, last: { version: '0.13.0' }, listed: null }).text).toContain('published no code for this platform');
  });

  it('compares files by path and hash, and counts many by folder', () => {
    expect(compareShells([['a', '1'], ['b', '2']], [['a', '1'], ['b', '3'], ['c', '4']])).toEqual({ changed: ['b'], added: ['c'], removed: [] });
    const many = Array.from({ length: 40 }, (_, i) => `apps/tauri/src-tauri/staged/git/libexec/cmd${i}`);
    expect(namePaths(['x', ...many])).toEqual(['x', 'apps/tauri/src-tauri/staged/git/ (40 files)']);
  });
});
