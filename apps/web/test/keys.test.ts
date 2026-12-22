// The keys of what ships (0091): every command and surface of the standard features
// (and the example, which the browser tests' build has) has its keys to itself,
// apart from the app's own keys and those the standard editor modules list. A
// clash is refused when the app runs (said in the console); here it fails.
import { describe, expect, it, vi } from 'vitest';
import { standardFeatureClients, standardPages } from '@kuraa-writer/own-components/page';
import { clients as exampleClients } from '@kuraa-writer/feature-example/client';
import { claimKeys } from '@kuraa-writer/client/commands';
import { moduleCommands } from '@kuraa-writer/client/module-commands';
import type { PageContext } from '@kuraa-writer/page-kit';
import { keyedPage } from '../../../core/client/test/keyedPage.js';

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
const nothing = answering(true) as PageContext;

describe('the standard features’ keys', () => {
  it('clash with nothing: each other, the app, or the editor modules', () => {
    // Each page started, its commands read from the shell's points (0417 step 4), as the shell binds them; what a page
    // asks of the window's frames, never run.
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const { commands, failed } = moduleCommands(Object.values({ ...standardFeatureClients, ...exampleClients }), nothing);
    expect(failed.map((f) => `${f.feature}: ${String(f.error)}`)).toEqual([]);
    // What the page has already (1000 S8): the app's own keys, and those the standard editor modules list.
    const { keys } = keyedPage({ editors: Object.fromEntries(standardPages.flatMap((f) => (f.editor ? [[f.type.id, f.editor]] : []))) });
    const { refused } = claimKeys(commands, keys.taken.value);
    expect(refused.map(({ command: c, by }) => `${c.feature} ${c.id} (${c.keys}): ${by}`)).toEqual([]);
    // There is something to check: commands' keys, against the app's and the editors'.
    expect(keys.taken.value.filter((k) => / editor \(/.test(k.by)).length).toBeGreaterThan(5);
    expect(commands.filter((c) => c.keys).length).toBeGreaterThan(5);
  });
});
