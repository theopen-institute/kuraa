// The keys of what ships (0091): every command and panel of the standard features
// (and the example, which the browser tests' build has) has its keys to itself,
// apart from the app's own keys and those the standard editor modules list. A
// clash is refused when the app runs (said in the console); here it fails.
import { describe, expect, it, vi } from 'vitest';
import { standardFeatureClients } from '@kuraa/features/client';
import { clients as exampleClients } from '@kuraa/feature-example/client';
import { standardEditors } from '@kuraa/formats/editor';
import { claimKeys, takenKeys } from '@kuraa/client/commands';
import { moduleCommands } from '@kuraa/client/module-commands';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';

/**
 * A context that does nothing and answers anything: each answer callable, empty as text, and awaited as one more such
 * answer (that one not awaitable, or awaiting it would never end). To start the pages.
 */
function answering(awaitable: boolean): unknown {
  const self: unknown = new Proxy(function () {}, {
    get: (_t, key) => {
      if (key === 'then') return awaitable ? (done?: (v: unknown) => unknown) => Promise.resolve(answering(false)).then(done) : undefined;
      return key === Symbol.toPrimitive ? () => '' : self;
    },
    apply: () => self,
  });
  return self;
}
const nothing = answering(true) as FeatureClientContext;

describe('the standard features’ keys', () => {
  it('clash with nothing: each other, the app, or the editor modules', () => {
    // Each page started, its commands read from the shell's points (0417 step 4), as the shell binds them; what a page
    // asks of the window's frames, never run.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    // Each page started, its commands read from the shell's points (0417 step 4), as the shell binds them.
    const { commands, failed } = moduleCommands(Object.values({ ...standardFeatureClients, ...exampleClients }), nothing);
    expect(failed.map((f) => `${f.feature}: ${String(f.error)}`)).toEqual([]);
    const { refused } = claimKeys(commands, takenKeys(standardEditors));
    expect(refused.map(({ command: c, by }) => `${c.feature} ${c.id} (${c.keys}): ${by}`)).toEqual([]);
    // There is something to check.
    expect(commands.filter((c) => c.keys).length).toBeGreaterThan(5);
  });
});
