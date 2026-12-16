// The pinned libgit2 taken only where it was built from this checkout's es-git and patches (0832): a pin made before
// libgit2.patch was as it is (F_FULLFSYNC on Apple's systems) is no release's and no CI's, but a computer may work with it.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build script, plain JavaScript with no types of its own.
import { builtFrom, unpinned } from '../build/pins.mjs';

const pin = (o: { patch?: string; libgit2Patch?: string } = {}) => ({
  esGit: { commit: 'c0ffee' },
  release: { tag: 'es-git-c0ffee-kuraa.1', commit: 'c0ffee', patch: o.patch ?? 'p', ...(o.libgit2Patch ? { libgit2Patch: o.libgit2Patch } : {}), platforms: { 'darwin-arm64': {} } },
});

describe('the pinned libgit2 (0832)', () => {
  it('is this checkout’s only where it was built with its libgit2.patch too', () => {
    const built = { patch: 'p', libgit2Patch: 'l' };
    expect(unpinned(pin({ libgit2Patch: 'l' }), built, ['darwin-arm64'])).toBeNull();
    expect(unpinned(pin(), built, ['darwin-arm64'])).toMatch(/another libgit2\.patch/);
    expect(unpinned(pin({ libgit2Patch: 'other' }), built, ['darwin-arm64'])).toMatch(/another libgit2\.patch/);
    // A computer to work with may take one built before it; never one of another es-git.patch.
    expect(unpinned(pin(), built, ['darwin-arm64'], { libgit2: false })).toBeNull();
    expect(unpinned(pin({ patch: 'q' }), built, ['darwin-arm64'], { libgit2: false })).toMatch(/another es-git commit or es-git\.patch/);
  });

  it('says what this checkout builds from, its libgit2.patch with it', () => {
    expect(builtFrom()).toMatchObject({ patch: expect.stringMatching(/^[0-9a-f]{64}$/), libgit2Patch: expect.stringMatching(/^[0-9a-f]{64}$/) });
  });
});
