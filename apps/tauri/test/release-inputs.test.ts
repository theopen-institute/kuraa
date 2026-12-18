// A release of the Tauri app is signed, or not built (0136): what
// scripts/build.mjs asks for before it builds one (dev/scripts/release-inputs.mjs).
import { describe, expect, it } from 'vitest';
// @ts-expect-error a build script, in plain JavaScript
import { missingForRelease as missing } from '../scripts/release-inputs.mjs';

const missingForRelease = missing as (env: Record<string, string>, platform: string, tryingOut?: boolean) => string[];
const KEY = { TAURI_SIGNING_PRIVATE_KEY: 'the key' };
const APPLE = { APPLE_API_KEY: '/tmp/key.p8', APPLE_API_KEY_ID: 'id', APPLE_API_ISSUER: 'issuer' };

describe('what a release of the Tauri app is signed with', () => {
  it('is all there: nothing is missing', () => {
    expect(missingForRelease({ ...KEY, ...APPLE, KURAA_SIGN_IDENTITY: 'Developer ID Application: Someone' }, 'darwin')).toEqual([]);
    expect(missingForRelease({ ...KEY, APPLE_KEYCHAIN_PROFILE: 'kuraa', KURAA_SIGN_IDENTITY: 'Developer ID Application: Someone' }, 'darwin')).toEqual([]);
    expect(missingForRelease({ ...KEY, KURAA_WINDOWS_SIGN_COMMAND: 'sign %1' }, 'win32')).toEqual([]);
    expect(missingForRelease(KEY, 'linux')).toEqual([]);
  });

  it('says each thing a platform lacks: a secret not set stops the build', () => {
    const mac = missingForRelease({}, 'darwin');
    expect(mac).toHaveLength(3);
    expect(mac[0]).toMatch(/^TAURI_SIGNING_PRIVATE_KEY/);
    expect(mac[1]).toMatch(/^KURAA_SIGN_IDENTITY/);
    expect(mac[2]).toMatch(/notarize.*KURAA_UNSIGNED=mac/);
    // Half of Apple's credentials is none.
    expect(missingForRelease({ ...KEY, KURAA_SIGN_IDENTITY: 'x', APPLE_API_KEY: '/tmp/key.p8', APPLE_API_KEY_ID: '' }, 'darwin')).toHaveLength(1);
    expect(missingForRelease(KEY, 'win32')).toEqual([expect.stringMatching(/^KURAA_WINDOWS_SIGN_COMMAND.*KURAA_UNSIGNED=win/)]);
    expect(missingForRelease({}, 'linux')).toEqual([expect.stringMatching(/^TAURI_SIGNING_PRIVATE_KEY/)]);
  });

  it('may be said to be unsigned, a platform at a time; its updates are signed all the same', () => {
    expect(missingForRelease({ ...KEY, KURAA_UNSIGNED: 'win' }, 'win32')).toEqual([]);
    expect(missingForRelease({ ...KEY, KURAA_UNSIGNED: 'mac, win' }, 'darwin')).toEqual([]);
    expect(missingForRelease({ ...KEY, KURAA_UNSIGNED: 'win' }, 'darwin')).toHaveLength(2);
    expect(missingForRelease({ KURAA_UNSIGNED: 'win' }, 'win32')).toEqual([expect.stringMatching(/^TAURI_SIGNING_PRIVATE_KEY/)]);
  });

  it('tried out from this computer, needs only the key its updates are signed with', () => {
    expect(missingForRelease(KEY, 'darwin', true)).toEqual([]);
    expect(missingForRelease({}, 'win32', true)).toHaveLength(1);
  });
});
