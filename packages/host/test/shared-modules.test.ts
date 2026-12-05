// What the host shares with components' host halves (0196, step 6; shared-modules.json) is every module of the
// contracts a host half may import: one left out works from source (the host resolves it through the workspace) and
// fails in a shipped app, whose host half has no copy of its own (its build leaves `@kuraa/*` out).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HOST_SHARED } from '../src/host-shared.js';

const ROOT = new URL('../../../', import.meta.url);
/** The page's alone: a host half never imports them. */
const PAGE_ONLY = ['@kuraa/feature-kit/client'];

describe('the modules the host shares', () => {
  it('are every published module of the contracts a host half may import', () => {
    const published: string[] = [];
    for (const kit of ['feature-kit', 'run-kit', 'editor-kit', 'text-type']) {
      const pkg = JSON.parse(readFileSync(new URL(`packages/${kit}/package.json`, ROOT), 'utf8')) as { name: string; publishConfig?: { exports?: Record<string, unknown> } };
      for (const sub of Object.keys(pkg.publishConfig?.exports ?? { '.': null })) published.push(sub === '.' ? pkg.name : `${pkg.name}/${sub.slice(2)}`);
    }
    expect(published.filter((m) => !PAGE_ONLY.includes(m) && !HOST_SHARED.includes(m))).toEqual([]);
  });
});
