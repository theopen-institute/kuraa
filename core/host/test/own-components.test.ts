// Kuraa's own components through the check a component from elsewhere goes through (0333): each package of components/
// with a manifest ("kuraa" in its package.json) is loaded by its folder as one from elsewhere is (loadComponents, as
// `--component <path>` names one): its manifest read and checked (its points against this host's, 0403), its host
// module imported and found to give what its `brings` says, each id it brings claimed, its page module found. What they
// bring together is what the lists made from their manifests (0841) give the hosts.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { nodeFeatures, serverFeatures, standardFeatures } from '@kuraa-writer/own-components/node';
import { loadComponents } from '../src/component-packages.js';
import { manifests } from '../../own-components/made/manifests.js';
import { ORDER, orderOf } from '../../own-components/src/order.js';
import { providerOf } from '../../own-components/src/manifest.js';

/** A package of this repository's, by its name: its folder (as a component's folder is named, `--component <path>`). */
const dirOf = (name: string) => fileURLToPath(new URL(`../../../components/${name.slice('@kuraa-writer/'.length)}`, import.meta.url));
const packageJson = (name: string) => JSON.parse(readFileSync(`${dirOf(name)}/package.json`, 'utf8')) as { kuraa?: { runtimes?: string[]; host?: string; page?: string } };

/** Every package of components/ with a manifest: Kuraa's own components, the language pack among them. */
const named = readdirSync(fileURLToPath(new URL('../../../components/', import.meta.url))).sort().map((f) => `@kuraa-writer/${f}`).filter((n) => {
  try { return !!packageJson(n).kuraa; } catch { return false; }
});

describe('Kuraa’s own components, as components from elsewhere (0333)', () => {
  it('the lists are made of every one with code (a host or a page half), as its manifest says now', () => {
    expect(manifests.map((m) => `@kuraa-writer/${m.folder}`)).toEqual(named.filter((n) => packageJson(n).kuraa?.host || packageJson(n).kuraa?.page));
  });

  it('their order, made from what each comes after, is the one the list kept until 1000 M5 had, each named once', () => {
    const KEPT = [
      'editor', 'sidebar', 'files', 'composition', 'import', 'import-notion', 'import-obsidian',
      'compile', 'preview', 'search', 'quickopen', 'outline', 'find', 'history',
      'publish', 'menu-bar', 'popup-menus', 'haptics', 'notifications', 'system-search', 'words',
      'details', 'inspector', 'corkboard', 'graph', 'sets', 'sections', 'shapes',
      'subdocuments', 'templates', 'onetext', 'annotations', 'comments', 'coding', 'khaani',
      'code', 'references', 'library', 'links', 'devices', 'sites', 'theme-editor',
      'read-aloud', 'cover', 'sync-git', 'format-pandoc', 'format-rmarkdown', 'format-text', 'format-pdf',
      'format-image', 'format-epub', 'format-office', 'engine-r', 'env-podman', 'render-pandoc', 'tool-tinytex',
      'references-zotero', 'references-file', 'voice-kokoro', 'voice-cloud', 'blocks-dagitty', 'blocks-mermaid', 'device-remarkable',
      'site-ghost',
    ];
    // One made since stands where its manifest says, among these or after them.
    expect(ORDER.filter((id) => KEPT.includes(id))).toEqual(KEPT);
    expect([...ORDER].sort()).toEqual(manifests.map((m) => m.manifest.id).sort());
    // Those that say nothing of it, last.
    expect(ORDER.slice(-2)).toEqual(['server-push', 'server-reports']);
  });

  it('an order is made of what each comes after: several after one as they are given, what says nothing last', () => {
    expect(orderOf([{ id: 'alone' }, { id: 'b', after: 'a' }, { id: 'c', after: 'a' }, { id: 'a' }, { id: 'b2', after: 'b' }])).toEqual(['a', 'b', 'b2', 'c', 'alone']);
  });

  it('the providers are those that contribute to a broker’s point, as the brokers’ manifests say', () => {
    const of: { [broker: string]: string[] } = {};
    for (const { manifest } of manifests) {
      const broker = providerOf(manifest);
      if (broker) (of[broker] ??= []).push(manifest.id);
    }
    expect(of).toEqual({
      code: ['engine-r', 'env-podman', 'render-pandoc', 'tool-tinytex'], block: ['blocks-dagitty', 'blocks-mermaid'],
      devices: ['device-remarkable'], references: ['references-file', 'references-zotero'], sites: ['site-ghost'], 'read-aloud': ['voice-cloud', 'voice-kokoro'],
    });
  });

  it('loads through the same checks, bringing what the standard lists give the hosts', async () => {
    const components = named.map(dirOf);
    // Not tolerant: one that is not what its manifest says stops it, saying which and why.
    const loaded = await loadComponents(components);
    expect(loaded.components.filter((c) => c.problem)).toEqual([]);
    // The features for every host, and those that run under Node alone (nodeFeatures, the providers: R, Podman, Pandoc,
    // TinyTeX, Zotero, Kokoro, Cloud voices, reMarkable), and a server's own (1001: the reports inbox, the wake relay).
    expect(loaded.features.map((f) => f.id).sort()).toEqual([...standardFeatures, ...nodeFeatures, ...serverFeatures].map((f) => f.id).sort());
    expect(serverFeatures.map((f) => f.id).sort()).toEqual(['server-push', 'server-reports']);
    expect(loaded.formats.map((t) => t.id).sort()).toEqual(standardTypes.map((t) => t.id).sort());
    expect(loaded.languages.map((l) => l.pack.locale)).toContain('en');
    // Each feature's client half, and each format's page half, found; the block renderer the page's alone.
    const clients = new Set(loaded.clients.map((c) => c.id));
    // A feature that runs on the host alone (system search, 0629: a person part, nothing in the page) brings none.
    const paged = standardFeatures.filter((f) => packageJson(`@kuraa-writer/${f.id}`).kuraa?.page);
    expect(paged.length).toBeGreaterThan(standardFeatures.length / 2);
    for (const f of paged) expect(clients.has(f.id), f.id).toBe(true);
    for (const id of ['format-pandoc', 'format-rmarkdown', 'format-text', 'format-pdf', 'format-image', 'format-epub', 'format-webpage', 'format-office', 'blocks-mermaid']) expect(clients.has(id), id).toBe(true);
    expect(loaded.components.filter((c) => c.brings.includes('client')).length).toBe(loaded.clients.length);
  });

  it('says Bare for what the phone’s host runs (0403: a phone loads only a host half that says so)', () => {
    const onPhone = new Set([...standardFeatures.map((f) => `@kuraa-writer/${f.id}`), '@kuraa-writer/render-pandoc']);
    for (const name of onPhone) if (packageJson(name).kuraa) expect(packageJson(name).kuraa?.runtimes, name).toContain('bare');
  });
});
