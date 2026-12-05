// The keys of what ships (0091): every command and panel of the standard features
// (and the example, which the browser tests' build has) has its keys to itself,
// apart from the app's own keys and those the standard editor modules list. A
// clash is refused when the app runs (said in the console); here it fails.
//
// A feature 4 page half says its commands as members; a page part (0417 §3) as contributions to `shell.menus`,
// `shell.surfaces` and `sidebar.views`, which exist only as it runs: it is run here on a context that does nothing.
import { describe, expect, it } from 'vitest';
import { isPage, type ClientFeature, type Contribution, type PageContext, type ShellMenus, type Surface } from '@kuraa/feature-kit/client';
import { standardFeatureClients } from '@kuraa/features/client';
import { clients as exampleClients } from '@kuraa/feature-example/client';
import { standardEditors } from '@kuraa/formats/editor';
import { claimKeys, commandsOf, takenKeys, type CommandSources } from '@kuraa/client/commands';

/** A context whose every member is itself, called or awaited: what a page part's function needs to return its parts. */
const nothing: unknown = new Proxy(function nothing() {}, {
  get: (_t, key) => (key === 'then' ? undefined : key === Symbol.iterator ? [][Symbol.iterator].bind([]) : nothing),
  apply: () => nothing,
});

/** Where a feature says its commands: its members, or its page part's contributions. */
function sourcesOf(f: ClientFeature): CommandSources {
  if (!isPage(f)) return { menus: [{ commands: f.commands ?? [] }] };
  const part = f.page(nothing as PageContext) ?? {};
  const to = <T,>(point: string) => (part.contributes ?? []).filter((c: Contribution) => c.point.id === point).map((c) => c.contribution as T);
  return { menus: to<ShellMenus>('shell.menus'), surfaces: to<Surface>('shell.surfaces'), views: to<NonNullable<CommandSources['views']>[number]>('sidebar.views') };
}

describe('the standard features’ keys', () => {
  it('clash with nothing: each other, the app, or the editor modules', () => {
    const features = Object.values({ ...standardFeatureClients, ...exampleClients });
    const commands = features.flatMap((f) => commandsOf(f, f.helpGroup ?? f.id, sourcesOf(f)));
    const { refused } = claimKeys(commands, takenKeys(standardEditors));
    expect(refused.map(({ command: c, by }) => `${c.feature} ${c.id} (${c.keys}): ${by}`)).toEqual([]);
    // There is something to check.
    expect(commands.filter((c) => c.keys).length).toBeGreaterThan(5);
  });
});
