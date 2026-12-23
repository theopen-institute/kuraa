// The apps say each platform service at the version this kit's POINTS give it (0613 L11): the desktop's bridge.rs and
// the iPhone's Platform.swift had stayed at notify 1.1 and searchIndex 1.0 while both did what 1.2 and 1.1 add. Read
// from their sources, so that a point's minor going up here, and the apps doing it, are not left apart again.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { POINTS } from '../src/points.js';

const source = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

/** Each service an app's source names, at the version it says. */
function said(text: string, pattern: RegExp): [string, string][] {
  return [...text.matchAll(pattern)].map((m) => [m[1]!, m[2]!]);
}

const points = POINTS as Readonly<Record<string, string>>;

/**
 * A service an app serves at an older minor on purpose, and why: its own version, not POINTS'. Each is a gap to close,
 * and goes once the app does what the minor adds.
 */
const BEHIND: { desktop: Readonly<Record<string, string>>; ios: Readonly<Record<string, string>> } = {
  // 1017: the desktop's menus draw no headings, notes, red or smaller lines yet (1.4): ⋯ is the page's own there.
  desktop: { popupMenus: '1.3' },
  // 0755: the iPhone keeps its X-Wing key in its file for now, read by the app, not in the Keychain's signer (1.3).
  ios: { keyStore: '1.2' },
};

describe('the versions the apps report (0613 L11)', () => {
  it('are POINTS’ for every service the desktop app reports (bridge.rs)', () => {
    const report = said(source('apps/tauri/src-tauri/src/bridge.rs'), /report\.insert\("(\w+)"\.into\(\), json!\("(\d+\.\d+)"\)\)/g);
    expect(report.length).toBeGreaterThan(10);
    for (const [service, version] of report) expect([service, version]).toEqual([service, BEHIND.desktop[service] ?? points[`platform.${service}`]]);
  });

  it('are POINTS’ for every service the iPhone app reports (Platform.swift)', () => {
    const text = source('apps/ios/plugin/ios/Sources/Platform.swift');
    const table = /static let report: \[String: String\] = \[([\s\S]*?)\n {2}\]/.exec(text)?.[1] ?? '';
    const report = [...said(table, /^\s*"(\w+)": "(\d+\.\d+)",/gm), ...said(text, /all\["(\w+)"\] = "(\d+\.\d+)"/g)];
    expect(report.length).toBeGreaterThan(6);
    // The page is given its menus too (1017), which the table alone leaves out.
    expect(source('apps/ios/plugin/ios/Sources/KuraaPlugin.swift')).toContain('PlatformServices.reportHere]');
    expect(report.map(([service]) => service)).toContain('popupMenus');
    for (const [service, version] of report) expect([service, version]).toEqual([service, BEHIND.ios[service] ?? points[`platform.${service}`]]);
    // Each gap named is still one: a point at the app's version is no longer behind.
    for (const [service, version] of [...Object.entries(BEHIND.desktop), ...Object.entries(BEHIND.ios)]) expect(points[`platform.${service}`], service).not.toBe(version);
  });
});
