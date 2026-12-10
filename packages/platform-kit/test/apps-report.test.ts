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

describe('the versions the apps report (0613 L11)', () => {
  it('are POINTS’ for every service the desktop app reports (bridge.rs)', () => {
    const report = said(source('apps/tauri/src-tauri/src/bridge.rs'), /report\.insert\("(\w+)"\.into\(\), json!\("(\d+\.\d+)"\)\)/g);
    expect(report.length).toBeGreaterThan(10);
    for (const [service, version] of report) expect([service, version]).toEqual([service, points[`platform.${service}`]]);
  });

  it('are POINTS’ for every service the iPhone app reports (Platform.swift)', () => {
    const text = source('apps/ios/plugin/ios/Sources/Platform.swift');
    const table = /static let report: \[String: String\] = \[([\s\S]*?)\n {2}\]/.exec(text)?.[1] ?? '';
    const report = [...said(table, /^\s*"(\w+)": "(\d+\.\d+)",/gm), ...said(text, /all\["(\w+)"\] = "(\d+\.\d+)"/g)];
    expect(report.length).toBeGreaterThan(6);
    for (const [service, version] of report) expect([service, version]).toEqual([service, points[`platform.${service}`]]);
  });
});
