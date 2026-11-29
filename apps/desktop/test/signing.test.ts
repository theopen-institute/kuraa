// A release is signed, or not built (0136): electron-builder's configuration
// (electron-builder.config.cjs) stops a build that installed copies update to
// (KURAA_UPDATES) when what signs it is missing, where it went on unsigned.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const CONFIG = resolve(import.meta.dirname, '../electron-builder.config.cjs');
const SIGNING = /^(KURAA_|APPLE_|AZURE_|WIN_PUBLISHER_NAME|CSC_)/;
const AZURE = { AZURE_SIGNING_ENDPOINT: 'https://eus.codesigning.azure.net', AZURE_SIGNING_ACCOUNT: 'account', AZURE_SIGNING_PROFILE: 'profile', WIN_PUBLISHER_NAME: 'Someone' };
const APPLE = { APPLE_API_KEY: '/tmp/key.p8', APPLE_API_KEY_ID: 'id', APPLE_API_ISSUER: 'issuer' };

/** The configuration as electron-builder reads it, building for `os` with these variables: whether mac and win must be signed. */
function config(os: 'mac' | 'win' | 'linux', env: Record<string, string>): { mac: boolean; win: boolean; signsWindows: boolean } {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !SIGNING.test(k)));
  const code = `const c = require(${JSON.stringify(CONFIG)}); console.log(JSON.stringify({ mac: c.mac.forceCodeSigning, win: c.win.forceCodeSigning, signsWindows: !!c.win.azureSignOptions }))`;
  return JSON.parse(execFileSync(execPath, ['-e', code, '--', `--${os}`], { env: { ...clean, ...env }, stdio: 'pipe' }).toString()) as { mac: boolean; win: boolean; signsWindows: boolean };
}
const RELEASE = { KURAA_UPDATES: 'github:someone/kuraa' };

describe('packaging the Electron app', () => {
  it('builds unsigned when the build is no release', () => {
    expect(config('mac', {})).toEqual({ mac: false, win: false, signsWindows: false });
    expect(config('win', {})).toEqual({ mac: false, win: false, signsWindows: false });
  });

  it('stops a release whose signing is missing', () => {
    expect(() => config('mac', RELEASE)).toThrow(/A release \(KURAA_UPDATES\) for macOS is signed: Apple's credentials/);
    expect(() => config('win', RELEASE)).toThrow(/A release \(KURAA_UPDATES\) for Windows is signed: the Azure Trusted Signing account is missing/);
    expect(() => config('win', { ...RELEASE, ...AZURE, WIN_PUBLISHER_NAME: '' })).toThrow(/WIN_PUBLISHER_NAME/);
  });

  it('builds a release with its signing there, and has electron-builder fail if it does not sign', () => {
    // A Developer ID is electron-builder's to find (CSC_LINK, the keychain): forceCodeSigning fails the build without one.
    expect(config('mac', { ...RELEASE, ...APPLE })).toMatchObject({ mac: true });
    expect(config('win', { ...RELEASE, ...AZURE })).toEqual({ mac: false, win: true, signsWindows: true });
    // Linux builds are not signed: nothing asked of them.
    expect(config('linux', RELEASE)).toEqual({ mac: false, win: false, signsWindows: false });
  });

  it('builds a release unsigned only when told to, a platform at a time', () => {
    expect(config('win', { ...RELEASE, KURAA_UNSIGNED: 'win' })).toEqual({ mac: false, win: false, signsWindows: false });
    expect(() => config('mac', { ...RELEASE, KURAA_UNSIGNED: 'win' })).toThrow(/macOS is signed/);
    expect(config('mac', { ...RELEASE, KURAA_UNSIGNED: 'mac,win' })).toMatchObject({ mac: false });
  });
});
