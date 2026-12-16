// The installer's image: Ubuntu, by the digest of its multi-architecture index
// (0136), so that what is published under its tag next is not taken unseen.
import { describe, expect, it } from 'vitest';
import { INSTALLER_BASE, tinytex } from '../src/index.js';

describe("TinyTeX's installer image", () => {
  it('starts from Ubuntu by its digest, the tag kept to be read', () => {
    expect(INSTALLER_BASE).toMatch(/^docker\.io\/library\/ubuntu:[0-9.]+@sha256:[0-9a-f]{64}$/);
    expect(tinytex.installer.image.containerfile.split('\n')[0]).toBe(`FROM ${INSTALLER_BASE}`);
  });
});
