// Fixed values shared by the Playwright config, the host it starts and the tests.
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** The checkout these tests are in. */
const ROOT = resolve(import.meta.dirname, '../../..');
/** A worktree (its .git a file naming its git), not the main checkout (.git a folder). */
const WORKTREE = (() => {
  try {
    return !statSync(join(ROOT, '.git')).isDirectory();
  } catch {
    return false;
  }
})();
/** A number of this checkout's own, from its path: the same at every run, another worktree's another (almost always). */
const OWN = parseInt(createHash('sha256').update(ROOT).digest('hex').slice(0, 8), 16);

/**
 * A port of this checkout's own (0243): the main checkout's `main`, as ever; a worktree's in `from`…`from + span - 1`,
 * from its path, so that the tests of checkouts side by side never take one port. `KURAA_E2E_PORT` and the like still
 * say one outright.
 */
export function checkoutPort(main: number, from: number, span: number): number {
  return WORKTREE ? from + (OWN % span) : main;
}

// The host the tests start: 4400 in the main checkout; in a worktree, one of 4410–4989 (clear of 4400, of pnpm dev's
// 5173 and after, and of dev.spec's ports).
const PORT = Number(process.env.KURAA_E2E_PORT || checkoutPort(4400, 4410, 580));

export const E2E = {
  port: PORT,
  url: `http://127.0.0.1:${PORT}`,
  // As long as an app's own must be (a released one takes it: serve-released.ts).
  token: 'e2e-token-of-the-tests',
  // Each checkout's own too, where they share a TMPDIR (and the R library beside it, serve.ts); named alike, as the
  // workspace's name is its folder's.
  dir: WORKTREE ? join(tmpdir(), `kuraa-e2e-${OWN.toString(16)}`, 'kuraa-e2e-workspace') : join(tmpdir(), 'kuraa-e2e-workspace'),
};

/** The release the specs run against, where they do (serve-released.ts, 1034); null for this checkout's own app. */
export const RELEASED = process.env.KURAA_E2E_RELEASED || null;

/**
 * Whether the app the specs run against is a release before `version`: for a component's spec to pass over what it does
 * with a part of the app that came in then (`test.skip(appBefore('0.37.0'), 'the page of shapes')`).
 */
export function appBefore(version: string): boolean {
  if (!RELEASED) return false;
  const [a, b] = [RELEASED, version].map((v) => v.split('.').map(Number)) as [number[], number[]];
  const i = b.findIndex((n, at) => a[at] !== n);
  return i >= 0 && a[i]! < b[i]!;
}

export const MAC = process.platform === 'darwin';

/**
 * Keys that move the caret in the text (and in a text box). Home and End do that on Windows and Linux;
 * on a Mac they scroll and leave the caret where it is, Chromium's too (a test pressing End there types
 * wherever its click left the caret), and ⌘ with an arrow moves it. Code (CodeMirror) binds Home and End
 * itself, on every platform.
 */
export const KEYS = {
  lineStart: MAC ? 'Meta+ArrowLeft' : 'Home',
  lineEnd: MAC ? 'Meta+ArrowRight' : 'End',
  docStart: MAC ? 'Meta+ArrowUp' : 'Control+Home',
  docEnd: MAC ? 'Meta+ArrowDown' : 'Control+End',
  paragraphUp: MAC ? 'Alt+ArrowUp' : 'Control+ArrowUp',
  selectAll: MAC ? 'Meta+a' : 'Control+a',
};

export const NOTES = `---
title: Field notes
---

# Day one

The tide was already on the turn when we arrived.

Mateus recalibrated the *refractometer*   before lunch.

- quadrats every 5 m
- cores at 0 m and 25 m

## Day two

Light rain all morning.
`;
