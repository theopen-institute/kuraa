// What Kuraa's things are known by in Apple's services, said in three languages (0613 2G): the host says whose a thing
// is (systemSearch.ts, personTag), and the desktop app (Rust: people.rs, notifications.rs, spotlight.rs, tested by cargo
// against the same file) and the iPhone app (Swift: Ids.swift) tell the system. Each against one fixture,
// fixtures/platform/apple-ids.json. The Swift is built here where there is a Swift compiler (a Mac's).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { personTag } from '../../../packages/host/src/systemSearch.js';

const ROOT = join(import.meta.dirname, '../../..');
const FIXTURE = join(ROOT, 'fixtures/platform/apple-ids.json');
const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8')) as { personTag: { folder: string; tag: string }[] };

const swiftc = spawnSync('swiftc', ['--version'], { stdio: 'ignore' }).status === 0;

describe("Apple's services' ids, in each language", () => {
  it("the host's tag for a person", () => {
    for (const c of fixture.personTag) expect(personTag(c.folder)).toBe(c.tag);
  });

  it.skipIf(!swiftc)("the iPhone app's", () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-apple-ids-'));
    try {
      const program = join(dir, 'apple-ids');
      execFileSync('swiftc', ['-o', program, join(ROOT, 'apps/ios/plugin/ios/Sources/Ids.swift'), join(import.meta.dirname, 'apple-ids.swift')], { stdio: 'pipe' });
      const run = spawnSync(program, [FIXTURE], { encoding: 'utf8' });
      expect(run.stdout).toBe('');
      expect(run.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);
});
