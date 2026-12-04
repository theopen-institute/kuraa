// Kuraa's own components through the check a component from elsewhere goes through (0333): each package in the
// standard lists has a manifest ("kuraa" in its package.json), and is loaded by its folder as one from elsewhere is
// (loadComponents, as `--component <path>` names one): its manifest read and checked (its contracts against this host's), its host module imported, each
// id it brings claimed, its client module found. What they bring together is what the standard lists give the hosts.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { standardFeatures } from '@kuraa/features';
import { standardTypes } from '@kuraa/formats';
import { standardRunComponents } from '@kuraa/run-components';
import { RUN_KIND_OF, type RunComponent } from '@kuraa/run-kit';
import { loadComponents } from '../src/component-packages.js';

/** A package of this repository's, by its name: its folder (as a component's folder is named, `--component <path>`). */
const dirOf = (name: string) => fileURLToPath(new URL(`../../${name.slice('@kuraa/'.length)}`, import.meta.url));
const packageJson = (name: string) => JSON.parse(readFileSync(`${dirOf(name)}/package.json`, 'utf8')) as { dependencies?: Record<string, string>; kuraa?: { contracts?: Record<string, string> } };

/** What the standard lists are made of: the packages each list's package depends on, and the page's block renderer. */
const LISTS = ['@kuraa/features', '@kuraa/run-components', '@kuraa/formats'];
const named = [...new Set([...LISTS.flatMap((l) => Object.keys(packageJson(l).dependencies ?? {})), '@kuraa/blocks-mermaid', '@kuraa/language-en'])].filter((n) => n.startsWith('@kuraa/'));
/** Contracts and the kernel, which the lists' packages depend on and which are no components. */
const KITS = ['@kuraa/editor-kit', '@kuraa/feature-kit', '@kuraa/feature-ui', '@kuraa/kernel', '@kuraa/run-kit'];

describe('Kuraa’s own components, as components from elsewhere (0333)', () => {
  it('each has a manifest, but the contracts and the kernel', () => {
    expect(named.filter((n) => !packageJson(n).kuraa).sort()).toEqual(KITS.filter((k) => named.includes(k)).sort());
  });

  it('loads through the same checks, bringing what the standard lists give the hosts', async () => {
    const components = named.filter((n) => packageJson(n).kuraa).map(dirOf);
    // Not tolerant: one that is not what its manifest says stops it, saying which and why.
    const loaded = await loadComponents(components);
    expect(loaded.components.filter((c) => c.problem)).toEqual([]);
    expect(loaded.features.map((f) => f.id).sort()).toEqual(standardFeatures.map((f) => f.id).sort());
    const run = loaded.run.filter((r): r is RunComponent => typeof r !== 'string');
    expect(run.map((r) => r.name).sort()).toEqual(standardRunComponents.map((r) => r.name).sort());
    expect(loaded.formats.map((t) => t.id).sort()).toEqual(standardTypes.map((t) => t.id).sort());
    expect(loaded.languages.map((l) => l.pack.locale)).toContain('en');
    // Each feature's client half, and each format's page half, found; the block renderer the page's alone.
    const clients = new Set(loaded.clients.map((c) => c.id));
    for (const f of standardFeatures) expect(clients.has(f.id), f.id).toBe(true);
    for (const id of ['format-pandoc', 'format-rmarkdown', 'format-text', 'format-pdf', 'format-image', 'office', 'blocks-mermaid']) expect(clients.has(id), id).toBe(true);
    expect(loaded.components.filter((c) => c.brings.includes('client')).length).toBe(loaded.clients.length);
  });

  it('names in each manifest the kinds of run component it brings, and only those', async () => {
    for (const name of named) {
      const contracts = packageJson(name).kuraa?.contracts ?? {};
      if (!contracts.run) continue;
      const { run } = await loadComponents([dirOf(name)]);
      const brought = new Set<string>();
      for (const r of run) {
        if (typeof r === 'string') continue;
        for (const [list, kind] of Object.entries(RUN_KIND_OF)) if (((r as unknown as Record<string, unknown[] | undefined>)[list] ?? []).length) brought.add(`run.${kind}`);
      }
      expect(Object.keys(contracts).filter((c) => c.startsWith('run.')).sort(), name).toEqual([...brought].sort());
    }
  });
});
