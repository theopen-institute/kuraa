// Kuraa's own components through the check a component from elsewhere goes through (0333): each package in the
// standard lists has a manifest ("kuraa" in its package.json), and is loaded by its folder as one from elsewhere is
// (loadComponents, as `--component <path>` names one): its manifest read and checked (its points against this host's,
// 0403), its host module imported and found to give what its `brings` says, each id it brings claimed, its page module
// found. What they bring together is what the standard lists give the hosts.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { standardFeatures } from '@kuraa-writer/features';
import { standardTypes } from '@kuraa-writer/formats';
import { nodeFeatures } from '@kuraa-writer/run-components';
import { loadComponents } from '../src/component-packages.js';

/** A package of this repository's, by its name: its folder (as a component's folder is named, `--component <path>`). */
const dirOf = (name: string) => fileURLToPath(new URL(`../../${name.slice('@kuraa-writer/'.length)}`, import.meta.url));
const packageJson = (name: string) => JSON.parse(readFileSync(`${dirOf(name)}/package.json`, 'utf8')) as { dependencies?: Record<string, string>; kuraa?: { runtimes?: string[]; page?: string } };

/** What the standard lists are made of: the packages each list's package depends on, and the page's block renderer. */
const LISTS = ['@kuraa-writer/features', '@kuraa-writer/run-components', '@kuraa-writer/formats'];
const named = [...new Set([...LISTS.flatMap((l) => Object.keys(packageJson(l).dependencies ?? {})), '@kuraa-writer/blocks-mermaid', '@kuraa-writer/language-en'])].filter((n) => n.startsWith('@kuraa-writer/'));
/** Contracts and the kernel, which the lists' packages depend on and which are no components. */
const KITS = ['@kuraa-writer/format-kit', '@kuraa-writer/feature-kit', '@kuraa-writer/feature-ui', '@kuraa-writer/kernel', '@kuraa-writer/run-kit', ...['host', 'page', 'theme', 'language', 'platform', 'prosemirror'].map((k) => `@kuraa-writer/${k}-kit`)];

describe('Kuraa’s own components, as components from elsewhere (0333)', () => {
  it('each has a manifest, but the contracts and the kernel', () => {
    expect(named.filter((n) => !packageJson(n).kuraa).sort()).toEqual(KITS.filter((k) => named.includes(k)).sort());
  });

  it('loads through the same checks, bringing what the standard lists give the hosts', async () => {
    const components = named.filter((n) => packageJson(n).kuraa).map(dirOf);
    // Not tolerant: one that is not what its manifest says stops it, saying which and why.
    const loaded = await loadComponents(components);
    expect(loaded.components.filter((c) => c.problem)).toEqual([]);
    // The features for every host, and those that run under Node alone (run-components' nodeFeatures: R, Podman, Pandoc,
    // TinyTeX, Zotero, Kokoro, Cloud voices, reMarkable).
    expect(loaded.features.map((f) => f.id).sort()).toEqual([...standardFeatures, ...nodeFeatures].map((f) => f.id).sort());
    expect(loaded.formats.map((t) => t.id).sort()).toEqual(standardTypes.map((t) => t.id).sort());
    expect(loaded.languages.map((l) => l.pack.locale)).toContain('en');
    // Each feature's client half, and each format's page half, found; the block renderer the page's alone.
    const clients = new Set(loaded.clients.map((c) => c.id));
    // A feature that runs on the host alone (system search, 0629: a person part, nothing in the page) brings none.
    const paged = standardFeatures.filter((f) => packageJson(`@kuraa-writer/${f.id}`).kuraa?.page);
    expect(paged.length).toBeGreaterThan(standardFeatures.length / 2);
    for (const f of paged) expect(clients.has(f.id), f.id).toBe(true);
    for (const id of ['format-pandoc', 'format-rmarkdown', 'format-text', 'format-pdf', 'format-image', 'format-epub', 'format-office', 'blocks-mermaid']) expect(clients.has(id), id).toBe(true);
    expect(loaded.components.filter((c) => c.brings.includes('client')).length).toBe(loaded.clients.length);
  });

  it('says Bare for what the phone’s host runs (0403: a phone loads only a host half that says so)', () => {
    const onPhone = new Set([...standardFeatures.map((f) => `@kuraa-writer/${f.id}`), '@kuraa-writer/render-pandoc']);
    for (const name of onPhone) if (packageJson(name).kuraa) expect(packageJson(name).kuraa?.runtimes, name).toContain('bare');
  });
});
