// Components named by package (docs/decisions/0196-components-from-elsewhere.md, step 3; the manifest 0403's): a
// package's manifest read before anything of it runs, every kind it brings taken as it says, ids from elsewhere their
// publisher's.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clientUrl, loadComponents, manifestProblem, startHost, withComponents, withFormats, type RunningHost } from './kuraa-host.js';
import { loadedIds } from '../src/component-packages.js';
import { setHostHalfLoader } from '../src/host-halves.js';
import { OFFERED as POINTS } from '../src/manifest-schema.js';
import type { HostFeature } from '@kuraa-writer/host-kit';
import { FORMAT_API_MINOR } from '@kuraa-writer/format-kit';
import type { FormatType } from '@kuraa-writer/kernel';

const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const ECHO = fixture('echo-engine');
const FEATURE = { 'kuraa.host': '6.0' };

describe('components named by package', () => {
  it('take every kind a package brings, by its manifest, in the order named', async () => {
    const loaded = await loadComponents([fixture('acme-both'), fixture('acme-cloud')]);
    expect(loaded.features.map((f) => f.id)).toEqual(['acme.both', 'acme.cloud']);
    // acme.both gives an engine (0427 §6): its feature's, no run component.
    expect(loaded.features[0]!.contributes?.map((c) => (c.contribution as { id: string }).id)).toEqual(['acme.echo']);
    // Its client half, for the page: the folder its module is in, served under its id and version (0196, step 6), the
    // version stamped with what its folder serves (1000 K8).
    expect(loaded.clients.map((c) => [c.id, c.module])).toEqual([['acme.both', 'client.mjs']]);
    expect(loaded.clients[0]!.version).toMatch(/^1\.0\.0-[0-9a-f]{12}$/);
    expect(clientUrl(loaded.clients[0]!)).toBe(`/components/acme.both/${loaded.clients[0]!.version}/client.mjs`);
  });

  it('give a page half an address made from what was loaded: changed at the same version, another (1000 K8)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-page-stamp-'));
    const write = (module: string, chunk: string) => {
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/paged', version: '1.2.0', type: 'module', kuraa: { id: 'acme.paged', page: './page/client.mjs', brings: { features: ['acme.paged'] }, requires: { 'kuraa.page': POINTS['kuraa.page'] } } }));
      mkdirSync(join(dir, 'page', 'chunks'), { recursive: true });
      writeFileSync(join(dir, 'page', 'client.mjs'), module);
      writeFileSync(join(dir, 'page', 'chunks', 'a.js'), chunk);
    };
    const address = async () => (await loadComponents([dir])).clients[0]!.version;
    try {
      write("export { a } from './chunks/a.js';\n", 'export const a = 1;\n');
      const first = await address();
      // The same as loaded again, nothing changed.
      expect(await address()).toBe(first);
      // An update at the same version: its module changed, then a chunk it imports alone.
      write("export { a } from './chunks/a.js'; // fixed\n", 'export const a = 1;\n');
      const second = await address();
      write("export { a } from './chunks/a.js'; // fixed\n", 'export const a = 22;\n');
      const third = await address();
      expect(new Set([first, second, third]).size).toBe(3);
      for (const v of [first, second, third]) expect(v.startsWith('1.2.0-')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuse a package bringing an id loaded already, of any kind; tolerant, list it and take nothing of it (0196)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-clash-'));
    const pkg = (name: string, id: string, host: string, brings: Record<string, string[]>, scope = '@acme') => {
      const dir = join(base, name);
      mkdirSync(dir);
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `${scope}/${name}`, type: 'module', kuraa: { id, host: './host.mjs', brings, requires: FEATURE } }));
      writeFileSync(join(dir, 'host.mjs'), `export default ${host};\n`);
      return dir;
    };
    try {
      const copy = pkg('copy', 'acme.copy', "{ id: 'acme.cloud', workspace: () => ({}) }", { features: ['acme.cloud'] });
      // One after another in one loading, the later refused; tolerant, it is listed with why, and brings nothing.
      await expect(loadComponents([fixture('acme-cloud'), copy])).rejects.toThrow(/brings the feature "acme\.cloud", which the component .*acme-cloud brings already/);
      const both = await loadComponents([fixture('acme-cloud'), copy], { tolerant: true });
      expect(both.features.map((f) => f.id)).toEqual(['acme.cloud']);
      expect(both.components.map((c) => [c.id, c.problem !== null])).toEqual([['acme.cloud', false], ['acme.copy', true]]);
      // Against what the host has loaded already: a feature's file type, an engine, a component of the same id.
      const loaded = loadedIds({ features: [{ id: 'acme.notes', types: [{ id: 'acme.note' }] } as never, { id: 'echo', contributes: [{ point: { id: 'kuraa.run.engines', version: 1 }, contribution: { id: 'acme.echo' } }] } as never] });
      const typed = pkg('typed', 'acme.typed', "{ type: { id: 'acme.note', label: 'Note', match: () => false, version: 1, schema: {}, parse() {}, serialize() {} } }", { formats: ['acme.note'] });
      await expect(loadComponents([typed], { loaded })).rejects.toThrow(/brings the format "acme\.note", which this host brings already/);
      await expect(loadComponents([fixture('acme-both')], { loaded })).rejects.toThrow(/brings the engine "acme\.echo", which this host brings already/);
      const md = pkg('md', 'md', "{ id: 'md', types: [{ id: 'pandoc-markdown', label: 'Md', match: () => false }], workspace: () => ({}) }", { features: ['md'], formats: ['pandoc-markdown'] }, '@kuraa-writer');
      await expect(loadComponents([md], { loaded: loadedIds(withFormats({})) })).rejects.toThrow(/brings the format "pandoc-markdown"/);
      // The host's own: the formats it is given (Kuraa's, as its programs give them), none where it is given none (0634).
      expect(loadedIds(withFormats({})).get('format')?.has('pandoc-markdown')).toBe(true);
      expect(loadedIds({}).get('format')).toBeUndefined();
      expect((await loadComponents([md], { loaded: loadedIds({}) })).features.map((f) => f.id)).toEqual(['md']);
      // Within one package too.
      const twice = pkg('twice', 'acme.twice', "[{ id: 'acme.a', workspace: () => ({}) }, { id: 'acme.a', workspace: () => ({}) }]", { features: ['acme.a'] });
      await expect(loadComponents([twice])).rejects.toThrow(/brings the feature "acme\.a", which it brings twice/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('refuse a package whose feature is not one, takes a companion suffix another has, or requires one requiring it; tolerant, list it, the rest going on (1000 K2)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-checked-'));
    const pkg = (name: string, host: string, more: Record<string, unknown> = {}) => {
      const dir = join(base, name);
      mkdirSync(dir);
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@acme/${name}`, type: 'module', kuraa: { id: `acme.${name}`, host: './host.mjs', brings: { features: [`acme.${name}`] }, requires: FEATURE, ...more } }));
      writeFileSync(join(dir, 'host.mjs'), `export default ${host};\n`);
      return dir;
    };
    try {
      // A member of the wrong type (a JavaScript author's slip), as the host's features would refuse it.
      const shaped = pkg('shaped', "{ id: 'acme.shaped', format: 'one', workspace: () => ({}) }");
      await expect(loadComponents([shaped])).rejects.toThrow(/The component .*shaped: the feature "acme\.shaped": the format of what it keeps \(format\) is a whole number from 1\./);
      // A companion suffix a feature loaded has (one of Kuraa's own, say, in a later release), or one named before it.
      const kept = pkg('kept', "{ id: 'acme.kept', companions: ['.notes.json'], workspace: () => ({}) }");
      const loaded = loadedIds({ features: [{ id: 'notes', companions: ['.notes.json'] } as never] });
      await expect(loadComponents([kept], { loaded })).rejects.toThrow(/brings the companion suffix "\.notes\.json", which this host brings already: a companion suffix is one feature’s/);
      const also = pkg('also', "{ id: 'acme.also', companions: ['.notes.json'], workspace: () => ({}) }");
      await expect(loadComponents([kept, also])).rejects.toThrow(/brings the companion suffix "\.notes\.json", which the component .*kept brings already/);
      // Two requiring each other's points: the later refused, against those loaded and those named before it.
      const a = pkg('a', "{ id: 'acme.a', workspace: () => ({}) }", { requires: { ...FEATURE, 'acme.b.stuff': '1.0' }, provides: { 'acme.a.things': '1.0' } });
      const b = pkg('b', "{ id: 'acme.b', workspace: () => ({}) }", { requires: { ...FEATURE, 'acme.a.things': '1.0' }, provides: { 'acme.b.stuff': '1.0' } });
      await expect(loadComponents([a, b])).rejects.toThrow(/The component .*b: its features and those loaded require each other, so none of them could ever be on: acme\.(a|b) requires acme\.(a|b) requires acme\.(a|b)\./);
      const first = await loadComponents([a]);
      await expect(loadComponents([b], { manifests: first.manifests })).rejects.toThrow(/require each other/);
      // Tolerant, as the Components folder is loaded: each listed with why, the rest taken.
      const all = await loadComponents([shaped, kept, also, a, b, fixture('acme-cloud')], { tolerant: true });
      expect(all.features.map((f) => f.id)).toEqual(['acme.kept', 'acme.a', 'acme.cloud']);
      expect(all.components.map((c) => [c.id, c.problem !== null])).toEqual([['acme.shaped', true], ['acme.kept', false], ['acme.also', true], ['acme.a', false], ['acme.b', true], ['acme.cloud', false]]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('refuse a module with no manifest: no component (0403)', async () => {
    await expect(loadComponents([join(ECHO, 'index.mjs')])).rejects.toThrow(/is not a package with a manifest \("kuraa" in its package\.json\)/);
    // Tolerant (the Components folder): listed with why.
    const listed = await loadComponents([join(ECHO, 'index.mjs')], { tolerant: true });
    expect(listed.components[0]!.problem).toMatch(/not a package with a manifest/);
    // As a package, the feature it gives, contributing its engine (0427 §6).
    const loaded = await loadComponents([ECHO]);
    expect(loaded.features.map((f) => f.id)).toEqual(['fixture-echo-engine']);
    // Nothing named by package: the options as they were.
    const o = { features: [], run: { components: [] } };
    expect(await withComponents(o)).toBe(o);
  });

  it('take a format as its type, after the host’s own, and refuse one of another version or missing what a type needs (0196, step 7)', async () => {
    const loaded = await loadComponents([fixture('acme-lines')]);
    expect(loaded.formats.map((t) => [t.id, t.label])).toEqual([['acme.lines', 'Lines']]);
    expect(loaded.features).toEqual([]);
    // Its page half served too.
    expect(loaded.clients.map((c) => c.id)).toEqual(['acme.lines']);
    // Named to a host: its types after the host's own.
    const o = await withComponents(withFormats<{ types?: FormatType[]; run: { components: string[] } }>({ run: { components: [fixture('acme-lines')] } }));
    expect(o.types!.map((t) => t.id).slice(-1)).toEqual(['acme.lines']);
    expect(o.types!.map((t) => t.id)).toContain('pandoc-markdown');
    // A host given no types of its own has the component's alone (0634).
    expect((await withComponents<{ types?: FormatType[]; run: { components: string[] } }>({ run: { components: [fixture('acme-lines')] } })).types!.map((t) => t.id)).toEqual(['acme.lines']);
    const type = { id: 'acme.other', label: 'Other', match: () => false, version: 1 };
    await expect(loadComponents([{ type: { id: 'acme.other' } } as never])).rejects.toThrow(/its format "acme\.other" needs a label and match\(\)/);
    await expect(loadComponents([{ type } as never])).rejects.toThrow(/is a document type, and needs a version, a schema, parse\(\) and serialize\(\)/);
    const lines = { id: 'acme.lines', host: './h.js', brings: { formats: ['acme.lines'] } };
    expect(manifestProblem({ ...lines, requires: { 'kuraa.format': '4.0' } }, null)).toBeNull();
    expect(manifestProblem({ ...lines, requires: { 'kuraa.format': '3.4' } }, null)).toMatch(new RegExp(`it requires kuraa\\.format 3\\.4; this Kuraa offers kuraa\\.format 4\\.${FORMAT_API_MINOR}$`));
  });

  it('take a shown type’s service from its format’s host half, and refuse one on a document type (0428 §6)', async () => {
    const shown = { shown: true, id: 'acme.box', version: 1, label: 'Boxes', match: (p: string) => p.endsWith('.box'), mediaType: 'application/octet-stream' };
    const service = { label: 'Box maker', open: () => ({ routes: [] }) };
    const loaded = await loadComponents([{ type: shown, service } as never]);
    expect(loaded.formats.map((t) => t.id)).toEqual(['acme.box']);
    expect(loaded.formatServices).toEqual([['acme.box', service]]);
    await expect(loadComponents([{ type: shown, service: { label: 'No open' } } as never])).rejects.toThrow(/gives a service, which is a shown type's, with a label and open\(\)/);
  });

  it('take a theme as data, checked, and refuse one that hides the app’s text or warnings (0196, step 4)', async () => {
    const loaded = await loadComponents([fixture('acme-sepia')]);
    expect(loaded.features).toEqual([]);
    expect(loaded.themes).toEqual([{ id: 'acme.sepia', theme: expect.objectContaining({ label: 'Sepia', light: expect.objectContaining({ bg: '#f4ecd8' }) }) }]);
    await expect(loadComponents([fixture('acme-unreadable')])).rejects.toThrow(/The component .*acme-unreadable: its theme: its light "warn" \(#fbfaf8\) is too close to "bg"/);
    // The same theme named twice: refused.
    await expect(loadComponents([fixture('acme-sepia'), fixture('acme-sepia')])).rejects.toThrow(/Two components are the theme "acme\.sepia"/);
  });

  it('take export styles as data, each a folder of its package holding a style.yml, bounded (0471)', async () => {
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-export-style-'));
    const manifest = (exportStyles: string[], requires: Record<string, string> = { 'kuraa.export-style': '1.0' }) =>
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/house', kuraa: { id: 'acme.house', label: 'Acme House', exportStyles, requires } }));
    try {
      mkdirSync(join(pkg, 'styles', 'memo', 'fonts'), { recursive: true });
      writeFileSync(join(pkg, 'styles', 'memo', 'style.yml'), 'name: Memo\nfontsize: 11\n');
      writeFileSync(join(pkg, 'styles', 'memo', 'fonts', 'Memo.ttf'), new Uint8Array([0, 1, 0, 0]));
      writeFileSync(join(pkg, 'styles', 'memo', '.DS_Store'), 'x');
      manifest(['./styles/memo']);
      const loaded = await loadComponents([pkg]);
      expect(loaded.exportStyles).toEqual([{ component: 'acme.house', label: 'Acme House', id: 'memo', files: [{ name: 'fonts/Memo.ttf', bytes: new Uint8Array([0, 1, 0, 0]) }, { name: 'style.yml', bytes: new Uint8Array(Buffer.from('name: Memo\nfontsize: 11\n')) }] }]);
      expect(loaded.components[0]!.brings).toEqual(['export-style']);

      manifest(['./styles/memo', './styles/memo']);
      await expect(loadComponents([pkg])).rejects.toThrow(/brings two export styles in folders named memo/);
      manifest(['./styles']);
      await expect(loadComponents([pkg])).rejects.toThrow(/its export style \.\/styles has no style\.yml/);
      manifest(['../elsewhere']);
      await expect(loadComponents([pkg])).rejects.toThrow(/"exportStyles" is not in its package/);
      manifest(['./styles/memo'], {});
      await expect(loadComponents([pkg])).rejects.toThrow(/does not require "kuraa\.export-style"/);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
    expect(manifestProblem({ id: 'acme.house', exportStyles: './styles/memo' }, null)).toMatch(/"exportStyles" are the paths of folders/);
  });

  it('take language packs as data, checked, one for each language (0269)', async () => {
    const loaded = await loadComponents([fixture('acme-french')]);
    expect(loaded.languages).toEqual([{ id: 'acme.french', pack: expect.objectContaining({ locale: 'fr', label: 'Français' }) }]);
    expect(loaded.components[0]!.brings).toEqual(['language']);
    // Kuraa's own English is a language component laid out the same way.
    const en = await loadComponents([join(import.meta.dirname, '../../../components/language-en')]);
    expect(en.languages.map((l) => [l.id, l.pack.locale])).toEqual([['language-en', 'en']]);
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-language-'));
    try {
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/two', kuraa: { id: 'acme.two', languages: ['./a.json', './b.json'], requires: { 'kuraa.language': '1.0' } } }));
      writeFileSync(join(pkg, 'a.json'), JSON.stringify({ locale: 'de', label: 'Deutsch', messages: {} }));
      writeFileSync(join(pkg, 'b.json'), JSON.stringify({ locale: 'de', label: 'Deutsch', messages: {} }));
      await expect(loadComponents([pkg])).rejects.toThrow(/brings two language packs for de/);
      writeFileSync(join(pkg, 'b.json'), JSON.stringify({ locale: 'de', label: 'Deutsch', messages: { words: { panel: ['Wörter'] } } }));
      await expect(loadComponents([pkg])).rejects.toThrow(/its language pack \.\/b\.json: its message words › panel is not text/);
      writeFileSync(join(pkg, 'b.json'), '{');
      await expect(loadComponents([pkg])).rejects.toThrow(/its language pack \.\/b\.json could not be read as JSON/);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
    expect(manifestProblem({ id: 'acme.fr', languages: './fr.json' }, null)).toMatch(/"languages" are the paths of files/);
    expect(manifestProblem({ id: 'acme.fr', languages: ['./fr.json'], requires: { 'kuraa.language': '1.0' } }, null)).toBeNull();
    expect(manifestProblem({ id: 'acme.fr', languages: ['./fr.json'], requires: { 'kuraa.language': '1.1' } }, null)).toMatch(/it needs a newer Kuraa/);
    expect(manifestProblem({ id: 'acme.fr', languages: ['./fr.json'] }, null)).toMatch(/brings language packs but does not require "kuraa\.language"/);
  });

  it('take a style as text, named by its label, no larger than a style may be (0212, step 4)', async () => {
    const loaded = await loadComponents([fixture('acme-compact')]);
    expect(loaded.styles).toEqual([{ id: 'acme.compact', label: 'Compact', description: 'Tighter lines and square corners.', css: expect.stringContaining('--doc-leading: 1.35') }]);
    expect(loaded.themes).toEqual([]);
    await expect(loadComponents([fixture('acme-compact'), fixture('acme-compact')])).rejects.toThrow(/Two components are the style "acme\.compact"/);
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-style-'));
    try {
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/huge', kuraa: { id: 'acme.huge', style: './style.css' } }));
      writeFileSync(join(pkg, 'style.css'), 'a{}'.repeat(200_000));
      await expect(loadComponents([pkg])).rejects.toThrow(/its style is larger than a style may be \(512 KB\)/);
      writeFileSync(join(pkg, 'style.css'), Buffer.from([0xff, 0xfe, 0x00]));
      await expect(loadComponents([pkg])).rejects.toThrow(/its style is not text/);
      // No label: known by its package's name, as Settings › Components knows it (0196, §7).
      writeFileSync(join(pkg, 'style.css'), 'a { color: red }');
      expect((await loadComponents([pkg])).styles).toEqual([{ id: 'acme.huge', label: '@acme/huge', css: 'a { color: red }' }]);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
    expect(manifestProblem({ id: 'acme.compact', style: './style.css', label: '' }, null)).toMatch(/its "label" is its name for people/);
    expect(manifestProblem({ id: 'acme.compact', style: 3 }, null)).toMatch(/"style" is the path of a file/);
    // No version: a style is CSS, unversioned (0403).
    expect(manifestProblem({ id: 'acme.compact', style: './s.css' }, null)).toBeNull();
  });

  it('read the fonts a theme brings beside it, each checked to be a WOFF2 font (0212, step 3)', async () => {
    const [fraktur] = (await loadComponents([fixture('acme-fraktur')])).themes;
    expect(fraktur!.theme.fontFiles).toEqual([{ family: 'Fraktur', file: 'fonts/KaTeX_Fraktur-Regular.woff2', weight: '400' }]);
    expect(fraktur!.fontBytes).toHaveLength(1);
    expect(new TextDecoder().decode(fraktur!.fontBytes![0]!.slice(0, 4))).toBe('wOF2');
    // One that is not a font, though named like one; one that is not there.
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-font-'));
    try {
      const theme = (file: string) => JSON.stringify({ label: 'Fake', fonts: { serif: 'Fake, serif' }, fontFiles: [{ family: 'Fake', file }] });
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/fake', kuraa: { id: 'acme.fake', theme: './theme.json', requires: { 'kuraa.theme': '1.2' } } }));
      writeFileSync(join(pkg, 'fake.woff2'), '<svg onload="alert(1)"/>');
      writeFileSync(join(pkg, 'theme.json'), theme('fake.woff2'));
      await expect(loadComponents([pkg])).rejects.toThrow(/its theme's font fake\.woff2 is not a WOFF2, TTF or OTF font/);
      writeFileSync(join(pkg, 'theme.json'), theme('gone.woff2'));
      await expect(loadComponents([pkg])).rejects.toThrow(/its theme's font gone\.woff2 could not be read/);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
  });

  it('refuse ids that are not the publisher’s, and a package from elsewhere taking one of Kuraa’s own', async () => {
    await expect(loadComponents([fixture('acme-wrong')])).rejects.toThrow(/\(acme\.wrong\) brings ids that are not its publisher's: "search" \(each is acme\.…\)/);
    // Refused before its module is loaded (which would throw "never loaded").
    await expect(loadComponents([fixture('acme-squatter')])).rejects.toThrow(/its id "search" is one of Kuraa's own, with no publisher/);
  });

  it('refuse a download from elsewhere that is not under its publisher, as one of Kuraa’s own or another’s (1000 K10)', async () => {
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-dl-'));
    const write = (download: string, downloads = '1.3') => {
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/dl', version: '1.0.0', type: 'module', kuraa: { id: 'acme.dl', host: './host.mjs', brings: { features: ['acme.dl'] }, requires: { 'kuraa.host': '6.0', 'kuraa.host.downloads': downloads } } }));
      writeFileSync(join(pkg, 'host.mjs'), `const none = async () => null;
export default { id: 'acme.dl', label: 'Downloads', downloads: [{ id: ${JSON.stringify(download)}, label: 'Model', description: '', version: '1', downloadBytes: 1, present: none, fetch: none, remove: none }] };
`);
    };
    try {
      for (const taken of ['pandoc', 'other.model']) {
        write(taken);
        await expect(loadComponents([pkg], { fresh: taken.length })).rejects.toThrow(`(acme.dl) brings ids that are not its publisher's: "${taken}"`);
      }
      write('acme.model');
      const loaded = await loadComponents([pkg], { fresh: 99 });
      expect(loaded.features.find((f) => f.id === 'acme.dl')?.downloads?.map((d) => d.id)).toEqual(['acme.model']);
      // Built before the prefix (downloads 1.2): its plain id taken still (0434), but none that one loaded has, nor another publisher's.
      write('model', '1.2');
      const older = await loadComponents([pkg], { fresh: 100 });
      expect(older.features.find((f) => f.id === 'acme.dl')?.downloads?.map((d) => d.id)).toEqual(['model']);
      const none = async () => null;
      const own = { id: 'own', label: 'Own', downloads: [{ id: 'model', label: 'Model', description: '', version: '1', downloadBytes: 1, present: none, fetch: none, remove: none }] } as unknown as HostFeature;
      await expect(loadComponents([pkg], { fresh: 101, loaded: loadedIds({ features: [own] }) })).rejects.toThrow(`brings ids that are not its publisher's: "model"`);
      await expect(loadComponents([own, pkg], { fresh: 102 })).rejects.toThrow(`brings ids that are not its publisher's: "model"`);
      write('other.model', '1.2');
      await expect(loadComponents([pkg], { fresh: 103 })).rejects.toThrow(`brings ids that are not its publisher's: "other.model"`);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
  });

  it('check a manifest before anything of it runs', () => {
    const ok = { id: 'acme.cloud', host: './host.js', brings: { features: ['acme.cloud'] }, requires: FEATURE };
    expect(manifestProblem(ok, false)).toBeNull();
    // Kuraa's own: a word, from a package published as @kuraa-writer/….
    const search = { id: 'search', host: './host.js', brings: { features: ['search'] }, requires: FEATURE };
    expect(manifestProblem(search, true)).toBeNull();
    expect(manifestProblem(search, null)).toMatch(/one of Kuraa's own/);
    expect(manifestProblem('acme.cloud', null)).toMatch(/not an object/);
    expect(manifestProblem({ id: 'Acme.Cloud', host: './h.js' }, null)).toMatch(/its id/);
    expect(manifestProblem({ id: 'acme.cloud' }, null)).toMatch(/names nothing it brings/);
    expect(manifestProblem({ ...ok, host: 3 }, null)).toMatch(/"host" is the path of a file/);
    // A theme alone: no code at all (0196, step 4).
    const theme = (v: string) => ({ id: 'acme.sepia', theme: './theme.json', requires: { 'kuraa.theme': v } });
    expect(manifestProblem(theme('1.0'), null)).toBeNull();
    // Written for sizes (0212, theme 1.1), font files (1.2), factors (0196 step 13, 1.3), a column in characters (0274,
    // 1.4), a document's marks shown (0274 step 7, 1.5), TTF and OTF fonts (step 8, 1.6), text colours (0439, 1.8) or
    // a font brought for nothing (0556, 1.9), paragraph spacing (0558, 1.10), a face's axes (0561, 1.11) the room around the text (0648, 1.12) or lines to 120 (0902, 1.13); one for a theme
    // format still to come is refused.
    expect(manifestProblem(theme('1.1'), null)).toBeNull();
    expect(manifestProblem(theme('1.7'), null)).toBeNull();
    expect(manifestProblem(theme('1.10'), null)).toBeNull();
    expect(manifestProblem(theme('1.11'), null)).toBeNull();
    expect(manifestProblem(theme('1.12'), null)).toBeNull();
    expect(manifestProblem(theme('1.13'), null)).toBeNull();
    expect(manifestProblem(theme('1.14'), null)).toMatch(/it needs a newer Kuraa/);
    // Points: the same major, a minor no newer than this host's.
    const engines = { id: 'acme.pad', host: './host.js', brings: { features: ['acme.pad'] } };
    expect(manifestProblem({ ...engines, requires: { ...FEATURE, 'kuraa.run.engines': '1.0' } }, null)).toBeNull();
    expect(manifestProblem({ ...engines, requires: { ...FEATURE, 'kuraa.run.engines': '2.0' } }, null)).toMatch(/it requires kuraa\.run\.engines 2\.0; this Kuraa offers kuraa\.run\.engines 1\.\d+$/);
    // A page part: kuraa.page at this Kuraa's major, a minor no newer than its.
    const page = { id: 'acme.cloud', page: './page.js', brings: { features: ['acme.cloud'] } };
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '6.0' } }, null)).toBeNull();
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '6.99' } }, null)).toMatch(/it requires kuraa\.page 6\.99; this Kuraa offers kuraa\.page 6\.\d+ \(and serves 5\.0\): it needs a newer Kuraa/);
    // An older major still served (0434 §2): kuraa.page 5, before `ctx.drag` left it (0434 §5); one older still is not.
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '5.0' } }, null)).toBeNull();
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '4.0' } }, null)).toMatch(/it requires kuraa\.page 4\.0; this Kuraa offers kuraa\.page 6\.\d+ \(and serves 5\.0\)$/);
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '6' } }, null)).toMatch(/major\.minor/);
    expect(manifestProblem({ ...page, requires: { 'kuraa.page': '6.0', 'shell.views': '1.0' } }, null)).toBeNull();
    // A host part built against the feature contract 4, before kuraa.host 5.0 (0417 §4): refused, saying what to require.
    expect(manifestProblem({ ...ok, requires: { 'kuraa.page': '6.0' } }, null)).toMatch(/its host part brings features but it does not require "kuraa\.host" \("requires": \{ "kuraa\.host": "6\.\d+" \}\)/);
    expect(manifestProblem({ ...ok, requires: { 'kuraa.host': '4.0' } }, null)).toMatch(/offers kuraa\.host 6\.\d+ \(and serves 5\.0\)$/);
    expect(manifestProblem({ ...ok, requires: { 'kuraa.host': '5.99' } }, null)).toMatch(/it needs a newer Kuraa/);
    // Both halves: each its contract.
    expect(manifestProblem({ ...ok, page: './page.js' }, null)).toMatch(/its page part brings features but it does not require "kuraa\.page" \("requires": \{ "kuraa\.page": "6\.\d+" \}\)/);
    expect(manifestProblem({ ...ok, page: './page.js', requires: { ...FEATURE, 'kuraa.page': '6.0' } }, null)).toBeNull();
    // A page part of block renderers alone beside a feature's host part (0475): no kuraa.page; with no host part, refused.
    const drawn = { ...ok, page: './page.js', brings: { ...ok.brings, blocks: ['acme.cloud'] } };
    expect(manifestProblem({ ...drawn, requires: { ...FEATURE, 'kuraa.block': '1.2' } }, null)).toBeNull();
    const { host: _host, ...pageOnly } = drawn;
    expect(manifestProblem({ ...pageOnly, requires: { 'kuraa.block': '1.2' } }, null)).toMatch(/it brings features but does not require/);
    expect(manifestProblem({ ...ok, requires: { ...FEATURE, 'kuraa.sandbox': '1.0' } }, null)).toMatch(/it requires "kuraa\.sandbox", which this Kuraa does not offer/);
    // A device's service at this Kuraa's version; a component's point, the host's to serve as it loads (0403, step 3).
    expect(manifestProblem({ ...ok, requires: { ...FEATURE, 'platform.save': POINTS['platform.save'] }, uses: { 'files.rows': '1.0' } }, null)).toBeNull();
  });

  it('say in the manifest what the code brings, and refuse what it does not say, or says but does not give (0403)', async () => {
    // What it brings, by kind: the point each is brought under required, the half that brings it named.
    expect(manifestProblem({ id: 'acme.cloud', host: './h.js', requires: FEATURE }, null)).toMatch(/names a module \("host" or "page"\) but not what it brings/);
    expect(manifestProblem({ id: 'acme.cloud', host: './h.js', brings: { features: ['acme.cloud'] } }, null)).toMatch(/brings features but does not require "kuraa\.host"/);
    // A feature with a page part alone (0417 §4), known by its manifest; with neither half, nothing brings it.
    expect(manifestProblem({ id: 'acme.cloud', page: './p.js', brings: { features: ['acme.cloud'] }, requires: { 'kuraa.page': '6.0' } }, null)).toBeNull();
    expect(manifestProblem({ id: 'acme.cloud', theme: './t.json', brings: { features: ['acme.cloud'] }, requires: { ...FEATURE, 'kuraa.theme': POINTS['kuraa.theme'] } }, null)).toMatch(/brings features \("acme\.cloud"\) but names no "host" or "page" module/);
    // What people see of a feature, said only with one.
    expect(manifestProblem({ id: 'acme.cloud', theme: './t.json', onByDefault: true, requires: { 'kuraa.theme': POINTS['kuraa.theme'] } }, null)).toMatch(/says what a feature does/);
    expect(manifestProblem({ id: 'acme.cloud', host: './h.js', brings: { gadgets: ['acme.x'] }, requires: FEATURE }, null)).toMatch(/"brings" names what it brings, by kind/);
    // A feature's own file types come with its host part's contract.
    expect(manifestProblem({ id: 'acme.notes', host: './h.js', brings: { features: ['acme.notes'], formats: ['acme.note'] }, requires: FEATURE }, null)).toBeNull();
    // Its own points its publisher's; the core's never a component's.
    expect(manifestProblem({ ...{ id: 'acme.cloud', host: './h.js', brings: { features: ['acme.cloud'] }, requires: FEATURE }, provides: { 'files.rows': '1.0' } }, null)).toMatch(/provides points that are not its publisher's: "files\.rows"/);
    expect(manifestProblem({ ...{ id: 'acme.cloud', host: './h.js', brings: { features: ['acme.cloud'] }, requires: FEATURE }, provides: { 'acme.cloud.shapes': '1.0', 'platform.notify': '1.0' } }, null)).toBeNull();
    expect(manifestProblem({ id: 'files', host: './h.js', brings: { features: ['files'] }, requires: FEATURE, provides: { 'kuraa.page': '9.0' } }, true)).toMatch(/provides the core's points/);
    // Each under its id or one it brings (0146), Kuraa's own too: files.rows is files', not nest's.
    expect(manifestProblem({ id: 'nest', host: './h.js', brings: { features: ['nest'] }, requires: FEATURE, provides: { 'files.rows': '1.0' } }, true)).toMatch(/provides points under no id of its own: "files\.rows"/);
    expect(manifestProblem({ id: 'example', host: './h.js', brings: { features: ['marks', 'mark-lengths'] }, requires: FEATURE, provides: { 'marks.notes': '1.0', 'example.x': '1.0' } }, true)).toBeNull();
    expect(manifestProblem({ ...{ id: 'acme.cloud', host: './h.js', brings: { features: ['acme.cloud'] }, requires: FEATURE }, may: ['workspace.burn'] }, null)).toMatch(/its "may" are what it may do/);
    // Loaded: what its host half gives, all of it as said and no more.
    const base = mkdtempSync(join(tmpdir(), 'kuraa-brings-'));
    const pkg = (brings: Record<string, string[]>) => {
      writeFileSync(join(base, 'package.json'), JSON.stringify({ name: '@acme/said', type: 'module', kuraa: { id: 'acme.said', host: './host.mjs', brings, requires: FEATURE } }));
      return base;
    };
    writeFileSync(join(base, 'host.mjs'), "export default [{ id: 'acme.said', workspace: () => ({}) }, { id: 'acme.pad', workspace: () => ({}) }];\n");
    try {
      expect((await loadComponents([pkg({ features: ['acme.said', 'acme.pad'] })])).features.map((f) => f.id)).toEqual(['acme.said', 'acme.pad']);
      await expect(loadComponents([pkg({ features: ['acme.said'] })])).rejects.toThrow(/brings what its manifest does not say \("brings"\): the feature "acme\.pad"/);
      await expect(loadComponents([pkg({ features: ['acme.said', 'acme.pad', 'acme.other'] })])).rejects.toThrow(/its manifest says it brings what its host half does not give: "features" › "acme\.other"/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('load a host half only under a runtime its manifest names: Node alone where it names none (0403)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-runtimes-'));
    const pkg = (runtimes?: string[]) => {
      writeFileSync(join(base, 'package.json'), JSON.stringify({ name: '@acme/where', type: 'module', kuraa: { id: 'acme.where', host: './host.mjs', ...(runtimes ? { runtimes } : {}), brings: { features: ['acme.where'] }, requires: FEATURE } }));
      return base;
    };
    writeFileSync(join(base, 'host.mjs'), "export default { id: 'acme.where', workspace: () => ({}) };\n");
    try {
      expect((await loadComponents([pkg()])).components[0]!.runtimes).toEqual(['node']);
      expect((await loadComponents([pkg(['bare'])], { tolerant: true })).components[0]!.problem).toMatch(/its host half runs under bare \("runtimes"\), and this host runs under node/);
      // Under Bare (as host-bare sets it): one saying Bare alone.
      setHostHalfLoader((file) => import(file), 'bare');
      try {
        await expect(loadComponents([pkg()])).rejects.toThrow(/runs under node \("runtimes"\), and this host runs under bare/);
        expect((await loadComponents([pkg(['node', 'bare'])])).features.map((f) => f.id)).toEqual(['acme.where']);
      } finally {
        const { pathToFileURL } = await import('node:url');
        setHostHalfLoader(async (file, fresh) => (await import(`${pathToFileURL(file).href}${fresh ? `?fresh=${fresh}` : ''}`)) as { default?: unknown }, 'node');
      }
      expect(manifestProblem({ id: 'acme.t', theme: './t.json', runtimes: ['node'], requires: { 'kuraa.theme': '1.0' } }, null)).toMatch(/says where its host half runs \("runtimes"\) but names no "host" module/);
      expect(manifestProblem({ id: 'acme.where', host: './h.js', runtimes: ['deno'], brings: { features: ['acme.where'] }, requires: FEATURE }, null)).toMatch(/its "runtimes" are where its host half runs/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it('show in Settings what a manifest says, loaded or not (0403)', async () => {
    const [info] = (await loadComponents([fixture('acme-both')])).components;
    expect(info).toMatchObject({ brings: ['feature', 'client'], requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0', 'kuraa.run.engines': '1.0' }, uses: {}, provides: {}, may: [], runtimes: ['node'] });
    const [refused] = (await loadComponents([fixture('acme-wrong')], { tolerant: true })).components;
    expect(refused).toMatchObject({ brings: ['feature'], runtimes: ['node'], problem: expect.stringMatching(/not its publisher's/) });
  });
});

describe('a feature from a package, on a host', () => {
  let dir: string;
  let running: RunningHost | undefined;
  afterEach(async () => {
    await running?.close();
    running = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  it('is offered as any feature is: turned on, its routes asked', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-cloud')] } });
    const api = (path: string, init: RequestInit = {}) =>
      fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
    const status = (await (await api('/api/features')).json()) as { features: { id: string; label: string; on: boolean }[] };
    expect(status.features.map((f) => [f.id, f.label, f.on])).toEqual([['acme.cloud', 'Cloud', false]]);
    const by = { name: 'T', email: 't@example.org', color: '#000' };
    expect((await api('/api/features/acme.cloud', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    expect(await (await api('/api/features/acme.cloud/hello')).json()).toEqual({ hello: 'from a package' });
  });

  it('gives a file the type of a format from a package (0196, step 7)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'todo.lines'), 'bread\nmilk\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-lines')] } });
    const r = await fetch(`${running.url}/api/rooms?path=todo.lines`, { headers: { authorization: `Bearer ${running.token}` } });
    expect(((await r.json()) as { type: string }).type).toBe('acme.lines');
  });

  it('offers the themes of the components named, for everyone using it to choose from (0196, step 4)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-sepia'), fixture('acme-fraktur')] } });
    const get = (path: string) => fetch(`${running!.url}${path}`, { headers: { authorization: `Bearer ${running!.token}` } });
    const listed = (await (await get('/api/themes')).json()) as { themes: Record<string, unknown>[] };
    expect(listed.themes.map((t) => [t.id, (t.theme as { label: string }).label])).toEqual([['acme.sepia', 'Sepia'], ['acme.fraktur', 'Fraktur']]);
    // A theme's fonts (0212, step 3): not in the list, each asked for by its place.
    expect(listed.themes.every((t) => !('fontBytes' in t))).toBe(true);
    const font = await get('/api/themes/acme.fraktur/fonts/0');
    expect(font.status).toBe(200);
    expect(font.headers.get('content-type')).toBe('font/woff2');
    expect(new TextDecoder().decode(new Uint8Array(await font.arrayBuffer()).slice(0, 4))).toBe('wOF2');
    expect((await get('/api/themes/acme.fraktur/fonts/1')).status).toBe(404);
    expect((await get('/api/themes/acme.sepia/fonts/0')).status).toBe(404);
  });

  it('offers the language packs of the components named, by language, each asked for whole (0269)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-french')] } });
    const get = (path: string) => fetch(`${running!.url}${path}`, { headers: { authorization: `Bearer ${running!.token}` } });
    expect(await (await get('/api/languages')).json()).toEqual({ languages: [{ id: 'acme.french', locale: 'fr', label: 'Français', description: 'Quelques mots de Kuraa, pour les tests.' }] });
    const pack = (await (await get('/api/languages/acme.french/fr')).json()) as { messages: { words: { panel: string } } };
    expect(pack.messages.words.panel).toBe('Mots');
    expect((await get('/api/languages/acme.french/de')).status).toBe(404);
  });

  it('offers the styles of the components named, their CSS each asked for (0212, step 4)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-compact')] } });
    const get = (path: string) => fetch(`${running!.url}${path}`, { headers: { authorization: `Bearer ${running!.token}` } });
    expect(await (await get('/api/styles')).json()).toEqual({ styles: [{ id: 'acme.compact', label: 'Compact', description: 'Tighter lines and square corners.' }] });
    const css = await get('/api/styles/acme.compact');
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(await css.text()).toContain('button { border-radius: 0; }');
    expect((await get('/api/styles/acme.other')).status).toBe(404);
  });
});
