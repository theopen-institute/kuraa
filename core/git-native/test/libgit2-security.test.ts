// The carried libgit2 against its line's security releases (0825), the network given: refused where a security release
// is out and a libgit2-sys of the same line carries it; said, not refused, where none carries it yet; nothing where it
// is the latest; nothing refused where the network cannot say.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build script, plain JavaScript with no types of its own.
import { carried, refusal, said, standing } from '../build/libgit2-security.mjs';

/** A patch's Cargo.lock hunk naming a libgit2-sys, as es-git.patch has one. */
const patch = (version: string) => ` [[package]]\n name = "libgit2-sys"\n-version = "0.18.3+1.9.2"\n+version = "${version}"\n source = "registry+https://github.com/rust-lang/crates.io-index"\n`;

const release = (tag: string, body = '') => ({ tag_name: tag, body, prerelease: false, draft: false });
/** The network: libgit2's releases on GitHub, libgit2-sys's on crates.io. */
const network = (releases: object[], crates: string[]) => async (url: string) => {
  if (url.includes('api.github.com')) return new Response(JSON.stringify(releases));
  if (url.includes('crates.io')) return new Response(JSON.stringify({ versions: crates.map((num) => ({ num, yanked: false })) }));
  return new Response('', { status: 404 });
};

const RELEASES = [release('v2.0.0'), release('v1.9.7', 'This is a security release'), release('v1.9.6'), release('v1.9.5', 'Fix for CVE-2026-53587'), release('v1.8.7', 'security')];

describe('libgit2 against its security releases (0825)', () => {
  it('reads the libgit2 a patch carries, its added line, not its removed one', () => {
    expect(carried(patch('0.18.8+1.9.7'))).toEqual({ sys: '0.18.8', libgit2: '1.9.7' });
  });

  it('refuses where a security release of its line is out and a libgit2-sys of its line carries it', async () => {
    const s = await standing(patch('0.18.4+1.9.3'), network(RELEASES, ['0.18.8+1.9.7', '0.18.4+1.9.3', '0.19.0+2.0.0']));
    expect(s.security).toEqual(['1.9.7', '1.9.5']);
    expect(s.sys).toBe('0.18.8+1.9.7');
    expect(refusal(s)).toMatch(/behind libgit2 1\.9\.7, a security release, and libgit2-sys 0\.18\.8\+1\.9\.7 carries it/);
  });

  it('says so, and refuses nothing, where no libgit2-sys of its line carries the fix yet', async () => {
    const s = await standing(patch('0.18.4+1.9.3'), network(RELEASES, ['0.18.4+1.9.3', '0.19.0+2.0.0']));
    expect(refusal(s)).toBeNull();
    expect(said(s)).toMatch(/which no libgit2-sys of its line carries yet/);
  });

  it('is quiet where it is the latest of its line, or where later ones fix no security', async () => {
    expect(refusal(await standing(patch('0.18.8+1.9.7'), network(RELEASES, ['0.18.8+1.9.7'])))).toBeNull();
    const s = await standing(patch('0.18.7+1.9.6'), network([release('v1.9.6'), release('v1.9.8', 'Small fixes')], ['0.18.9+1.9.8']));
    expect(refusal(s)).toBeNull();
    expect(said(s)).toMatch(/1\.9\.8 out since, none of them a security release/);
  });

  it('refuses nothing where the network cannot say', async () => {
    const s = await standing(patch('0.18.3+1.9.2'), async () => {
      throw new Error('offline');
    });
    expect(refusal(s)).toBeNull();
    expect(said(s)).toMatch(/could not look for later releases \(offline\)/);
  });
});
