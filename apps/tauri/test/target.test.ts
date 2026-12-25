// What the app is built for, and where the build is left (apps/tauri/scripts/target.mjs, 1031).
import { describe, expect, it } from 'vitest';
import { crossTriple, hereTarget, releaseDir } from '../scripts/target.mjs';

const on = (platform: string, arch: string, asked?: string) => ({ platform, arch, asked });

describe('the target the app is built for', () => {
  it('is this computer’s, asked for or not, left where cargo leaves its own', () => {
    for (const asked of [undefined, '', 'mac-arm64']) {
      expect(hereTarget(on('darwin', 'arm64', asked))).toBe('mac-arm64');
      expect(crossTriple(on('darwin', 'arm64', asked))).toBeNull();
      expect(releaseDir(on('darwin', 'arm64', asked)).replaceAll('\\', '/')).toMatch(/src-tauri\/target\/release$/);
    }
    expect(hereTarget(on('win32', 'x64', 'win-x64'))).toBe('win-x64');
  });

  it('is an Intel Mac’s on Apple silicon where asked, left in a folder of its own', () => {
    const intel = on('darwin', 'arm64', 'mac-x64');
    expect(hereTarget(intel)).toBe('mac-x64');
    expect(crossTriple(intel)).toBe('x86_64-apple-darwin');
    expect(releaseDir(intel).replaceAll('\\', '/')).toMatch(/src-tauri\/target\/x86_64-apple-darwin\/release$/);
  });

  it('is no other system’s, nor another processor’s off a Mac', () => {
    for (const [p, a, asked] of [['darwin', 'arm64', 'linux-x64'], ['linux', 'x64', 'mac-x64'], ['linux', 'x64', 'linux-arm64'], ['darwin', 'arm64', 'mac-ppc']]) expect(() => hereTarget(on(p, a, asked))).toThrow(/cannot be built on/);
  });
});
