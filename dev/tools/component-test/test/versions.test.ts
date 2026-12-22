// kuraa-component check, grown (0403, step 6): the versions a component's sources use against its manifest (their
// `@since`, read with TypeScript's checker), what its built halves import against what is shared, and Kuraa's own
// components held to it, so that a member added in a minor and used by a component still saying less fails before it merges.
import { afterAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { checkComponent, checkSources, importProblems, pointMajorProblems, pointsUsed, publishedPoints, sourceFiles, versionProblems } from '../src/index.js';
import { vueAwareHost, vueScript } from '../src/sources.js';
import { workspacePackages } from '../../../scripts/package-folders.mjs';

const ROOT = join(import.meta.dirname, '../../../..');
const FIXTURE = join(import.meta.dirname, 'fixtures/acme-versions');

describe('the versions its sources use', () => {
  it('says where its manifest names less than its code uses, a service it asks for unnamed, and one it never asks for', () => {
    const m = (JSON.parse(readFileSync(join(FIXTURE, 'package.json'), 'utf8')) as { kuraa: object }).kuraa;
    const problems = checkSources(FIXTURE, m);
    expect(problems).toEqual([
      // In a .vue file's script, at its line in the file.
      expect.stringMatching(/uses clear \(platform\.notify 1\.1, .*src\/Panel\.vue:8\), but its manifest's "requires" says platform\.notify 1\.0: say "1\.1"/),
      expect.stringMatching(/asks for the service kuraa\.runs \(.*src\/host\.ts:10\), but its manifest names no kuraa\.runs/),
      // What it may do (0417 §9): write(path, null) deletes.
      expect.stringMatching(/uses write \(.*src\/host\.ts:11\), which needs "workspace\.delete" in its manifest's "may"/),
      'its manifest\'s "may" says "notify", but its code never needs it: leave it out',
      'its manifest names the service platform.haptics, but its code never asks for it: leave it out',
    ]);
  });

  it('is content with a manifest that says what its code uses', () => {
    const m = { requires: { 'kuraa.host': '6.0', 'kuraa.page': '6.0', 'shell.surfaces': '2.0', 'platform.notify': '1.1' }, uses: { 'kuraa.runs': '1.0' }, may: ['workspace.delete'] };
    expect(checkSources(FIXTURE, m)).toEqual([]);
  });

  it('reads a page part (kuraa.page 6.0, 0417 §3): the point it is written for, and what its files may do', () => {
    const dir = join(import.meta.dirname, 'fixtures/acme-page');
    const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa: object }).kuraa;
    expect(checkSources(dir, m)).toEqual([
      expect.stringMatching(/uses definePage \(kuraa\.page 6\.0, .*src\/client\.ts:2\), but its manifest names no kuraa\.page/),
      // The workspace's files a point of their own (0434 §5).
      expect.stringMatching(/uses files \(kuraa\.page\.files 1\.0, .*src\/client\.ts:5\), but its manifest names no kuraa\.page\.files/),
      expect.stringMatching(/uses create \(.*src\/client\.ts:6\), which needs "workspace\.create" in its manifest's "may"/),
      expect.stringMatching(/uses place \(.*src\/client\.ts:7\), which needs "workspace\.edit" in its manifest's "may"/),
      'its manifest\'s "may" says "workspace.move", but its code never needs it: leave it out',
    ]);
    expect(checkSources(dir, { requires: { 'kuraa.page': '6.0', 'kuraa.page.files': '1.0' }, may: ['workspace.create', 'workspace.edit'] })).toEqual([]);
  });

  it('says that its part’s fetch needs "network", and so does the platform’s own, which the host cannot check (0417 §9)', () => {
    const through = join(import.meta.dirname, 'fixtures/acme-network');
    const m = { requires: { 'kuraa.host': '6.0' } };
    // The part's fetch: its kit's member, refused by the host without it. A type of the platform's fetch asks nothing.
    expect(checkSources(through, m)).toEqual([expect.stringMatching(/uses fetch \(.*src\/host\.ts:11\), which needs "network" in its manifest's "may": the host refuses it otherwise/)]);
    expect(checkSources(through, { ...m, may: ['network'] })).toEqual([]);
    // The platform's own: said, though only the part's is checked.
    const past = join(import.meta.dirname, 'fixtures/acme-network-past');
    expect(checkSources(past, m)).toEqual([expect.stringMatching(/uses the platform's fetch \(.*src\/host\.ts:8\), which reaches the network: say "network" in its manifest's "may"; a feature's part reaches it through its context's fetch/)]);
    expect(checkSources(past, { ...m, may: ['network'] })).toEqual([]);
  });

  it('reads a broker on the core’s hooks for it (0427 §5): kuraa.host 6.0’s, its person part, credential and download their points’, and kuraa.rendered a service of the core’s', () => {
    const dir = join(import.meta.dirname, 'fixtures/acme-broker');
    const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa: { requires: { [p: string]: string }; uses: { [p: string]: string } } }).kuraa;
    // A person part's services and contributions, a server device's credential, a download, a file kept beside the person's
    // keys: kuraa.host 6.0's and the three points that left it (0434 §5), nothing more to say.
    expect(checkSources(dir, m)).toEqual([]);
    // Without them, each said by its point.
    const unnamed = checkSources(dir, { ...m, requires: { 'kuraa.host': '6.0' } });
    expect(unnamed).toHaveLength(3);
    for (const point of ['kuraa.host.person', 'kuraa.host.credentials', 'kuraa.host.downloads']) expect(unnamed).toContainEqual(expect.stringContaining(`its manifest names no ${point}: "requires"`));
    // Named through kuraa.host 5, which gave them (namedAs): told only to build against the newest.
    expect(checkSources(dir, { ...m, requires: { 'kuraa.host': '5.0' } })).toEqual([expect.stringContaining('kuraa.host 5.0, a major this Kuraa serves only through a translation')]);
    // The core's service asked for by name, and named, as any of the host's.
    expect(checkSources(dir, { ...m, uses: {} })).toEqual([expect.stringMatching(/asks for the service kuraa\.rendered \(.*src\/host\.ts:\d+\), but its manifest names no kuraa\.rendered/)]);
    expect(versionProblems({ uses: { 'kuraa.rendered': '1.0' } }, { since: {}, asked: {}, askedUnknown: false, may: {} })).toEqual(['its manifest names the service kuraa.rendered, but its code never asks for it: leave it out']);
    // Never asked for, but a newer member of it used on what another part handed it (a room, 1000 M2): named for that.
    expect(versionProblems({ uses: { 'kuraa.rooms': '2.1' } }, { since: { 'kuraa.rooms': { version: '2.1', member: 'onWord', at: 'a.ts:1' } }, asked: {}, askedUnknown: false, may: {} })).toEqual([]);
  });

  it('sees a type reached through another type’s member: a backup kind’s credential is kuraa.host.credentials’, written with no name of it', () => {
    const dir = join(import.meta.dirname, 'fixtures/acme-git-site');
    const m = (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa: { requires: { [p: string]: string }; uses: { [p: string]: string } } }).kuraa;
    expect(checkSources(dir, m)).toEqual([]);
    expect(checkSources(dir, { ...m, requires: { 'kuraa.host': '6.0' } })).toEqual([
      expect.stringMatching(/uses CredentialDeclaration \(kuraa\.host\.credentials 1\.0, .*src\/host\.ts:9\), but its manifest names no kuraa\.host\.credentials: "requires"/),
    ]);
  });

  it('asks nothing of an older major’s members, nor of a newer minor than it uses', () => {
    const used = { since: { 'kuraa.format': { version: '3.1' as const, member: 'x', at: 'a.ts:1' } }, asked: {}, askedUnknown: false, may: {} };
    expect(versionProblems({ requires: { 'kuraa.format': '3.3' } }, used)).toEqual([]);
    expect(versionProblems({ requires: { 'kuraa.format': '3.0' } }, used)).toEqual([expect.stringContaining('say "3.1"')]);
    // A data file's point (a theme's) is not for a manifest to name.
    expect(versionProblems({}, { since: { 'kuraa.theme': { version: '1.7', member: 'unicodeRange', at: 'a.ts:1' } }, asked: {}, askedUnknown: false, may: {} })).toEqual([]);
    // A service asked for by a name not known as written: none named is said to be unused.
    expect(versionProblems({ uses: { 'kuraa.runs': '1.0' } }, { since: {}, asked: {}, askedUnknown: true, may: {} })).toEqual([]);
  });

  it('reads an older major still served (0434 §2): its members against the major named, the newest suggested', () => {
    const tables = { points: { 'test.example': '2.1' as const }, served: { 'test.example': ['1.3' as const] } };
    const use = (version: `${number}.${number}`) => ({ version, member: 'greet', at: 'a.ts:1' });
    const older = { since: {}, older: { 'test.example': { 1: use('1.2') } }, asked: {}, askedUnknown: false, may: {} };
    const served = 'its manifest names test.example 1.2, a major this Kuraa serves only through a translation: build it against test.example 2.1, the newest';
    expect(versionProblems({ requires: { 'test.example': '1.2' } }, older, tables)).toEqual([served]);
    expect(versionProblems({ requires: { 'test.example': '1.0' } }, older, tables)).toEqual([expect.stringContaining('says test.example 1.0: say "1.2"'), served.replace('1.2', '1.0')]);
    // Its code in one major, its manifest naming the other: either way, no member of what the host gives it.
    expect(versionProblems({ requires: { 'test.example': '2.0' } }, older, tables)).toEqual([`its code uses greet (test.example 1.2, a.ts:1), a member of test.example 1, but its manifest's "requires" says test.example 2.0: use test.example 2's members, or name the major it uses`]);
    const mixed = { ...older, since: { 'test.example': use('2.1') } };
    expect(versionProblems({ uses: { 'test.example': '1.3' } }, mixed, tables)).toEqual([
      `its code uses greet (test.example 2.1, a.ts:1), a member of test.example 2, but its manifest's "uses" says test.example 1.3: use test.example 1's members, or name the major it uses`,
      served.replace('1.2', '1.3'),
    ]);
  });

  it('takes an older major named to name the points its members left for (0434 §5: kuraa.page 5 and kuraa.drag)', () => {
    const drags = { since: { 'kuraa.drag': { version: '1.0' as const, member: 'drag', at: 'a.ts:1' } }, asked: {}, askedUnknown: false, may: {} };
    expect(versionProblems({ requires: { 'kuraa.page': '6.0', 'kuraa.drag': '1.0' } }, drags)).toEqual([]);
    expect(versionProblems({ requires: { 'kuraa.page': '6.0' } }, drags)).toEqual(['its code uses drag (kuraa.drag 1.0, a.ts:1), but its manifest names no kuraa.drag: "requires" (or "uses", where it does without) { "kuraa.drag": "1.0" }']);
    // kuraa.page 5 gave `ctx.drag`: its code is given it still, and told only to build against the newest.
    expect(versionProblems({ requires: { 'kuraa.page': '5.0' } }, drags)).toEqual([expect.stringMatching(/^its manifest names kuraa\.page 5\.0, a major this Kuraa serves only through a translation: build it against kuraa\.page 6\.\d+, the newest$/)]);
  });

  it('reads the tags of an older major still served as that major’s members, and any other older major’s as nothing', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-served-tags-'));
    try {
      const write = (path: string, text: string) => {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      };
      // A contract at acme.shapes 3.0, with 2 served: its old declarations beside the new, each tagged with its major.
      write('contract/package.json', JSON.stringify({ name: 'acme-shapes', kuraa: { provides: { 'acme.shapes': '3.0' } } }));
      write('contract/index.ts', [
        '/** @since acme.shapes 1.4 */ export const ancient = 1;',
        '/** @since acme.shapes 2.0 */ export const square = 2;',
        '/** @since acme.shapes 2.2 */ export const circle = 3;',
        'export const Square = 4;',
        '/** @since acme.shapes 3.1 */ export const Circle = 5;',
      ].join('\n'));
      write('component/src/a.ts', "import { ancient, square, circle, Square, Circle } from '../../contract/index.js';\nexport default [ancient, square, circle, Square, Circle];\n");
      const file = join(dir, 'component/src/a.ts');
      const program = ts.createProgram({ rootNames: [file], options: { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, noEmit: true } });
      const used = pointsUsed(program, [file], { points: {}, served: { 'acme.shapes': ['2.2'] } });
      expect(used.since).toEqual({ 'acme.shapes': expect.objectContaining({ version: '3.1', member: 'Circle' }) });
      expect(used.older).toEqual({ 'acme.shapes': { 2: expect.objectContaining({ version: '2.2', member: 'circle' }) } });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('reads a .vue file’s scripts at their lines, with the macros it uses', () => {
    const text = '<template>\n  <p>{{ x }}</p>\n</template>\n<script setup lang="ts">\nconst p = defineProps<{ x: string }>();\n</script>\n';
    const script = vueScript(text);
    expect(script.split('\n')[4]).toBe('const p = defineProps<{ x: string }>();');
    expect(script).toContain("import { defineProps } from 'vue';");
    expect(script.split('\n').slice(0, 4).every((l) => l === '')).toBe(true);
  });
});

describe('what its built halves import', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });
  function built(files: { [path: string]: string }): string {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-built-'));
    dirs.push(dir);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    return dir;
  }

  it('takes what is shared, its own files and dependencies, and Node’s modules', () => {
    const dir = built({
      'dist/host.js': "import { defineHost } from '@kuraa-writer/host-kit';\nimport { readFile } from 'node:fs/promises';\nimport './chunk.js';\nimport left from 'left-pad';\n",
      'dist/chunk.js': "import { EditorState } from 'prosemirror-state';\n",
      'dist/client.js': "import { ref } from 'vue';\nimport { definePage } from '@kuraa-writer/page-kit';\n",
    });
    const pkg = { dependencies: { 'left-pad': '1.0.0' }, peerDependencies: { '@kuraa-writer/host-kit': '>=1.0.0', '@kuraa-writer/page-kit': '>=1.0.0', 'prosemirror-state': '^1.4.0', vue: '^3.5.0' } };
    expect(importProblems(dir, { host: './dist/host.js', page: './dist/client.js', runtimes: ['node', 'bare'] }, pkg)).toEqual([]);
  });

  it('says what a page would not have, what Bare would not give, and peers missing or of other versions', () => {
    const dir = built({
      'dist/host.js': "import vm from 'node:vm';\nimport { x } from 'prosemirror-state/dist/x.js';\nimport y from 'not-mine';\n",
      'dist/client.js': "import lodash from 'lodash';\nimport { defineHost } from '@kuraa-writer/host-kit';\nconst later = () => import('prosemirror-model');\n",
    });
    const pkg = { peerDependencies: { 'prosemirror-model': '^2.0.0' } };
    expect(importProblems(dir, { host: './dist/host.js', page: './dist/client.js', runtimes: ['bare'] }, pkg)).toEqual([
      expect.stringMatching(/host half \(dist\/host\.js\) imports node:vm, which Bare's host does not give/),
      expect.stringMatching(/imports prosemirror-state\/dist\/x\.js, which the host does not share, though it shares prosemirror-state's prosemirror-state/),
      expect.stringMatching(/imports not-mine, neither shared nor among its "dependencies"/),
      expect.stringMatching(/page half \(dist\/client\.js\) imports lodash, which the page does not share: bundle it/),
      expect.stringMatching(/imports @kuraa-writer\/host-kit, which the host shares but the page does not/),
      expect.stringMatching(/its "peerDependencies" name prosemirror-model "\^2\.0\.0", and this Kuraa shares prosemirror-model \^1\./),
    ]);
  });
});

describe('the packages its points are declared in (0426, H3)', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });
  const kuraa = {
    id: 'acme.sections',
    label: 'Sections',
    page: './dist/client.js',
    brings: { features: ['acme.sections'] },
    requires: { 'kuraa.page': '6.0', 'inspector.sections': '1.0', 'editor.plugins': '1.0' },
    uses: { 'files.rows': '1.0', 'shown.places': '1.0', 'acme.marks': '1.0' },
  };
  async function check(peerDependencies: { [name: string]: string }): Promise<string[]> {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-declared-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/kuraa-sections', version: '0.1.0', type: 'module', kuraa, peerDependencies }));
    return (await checkComponent(dir, { sources: false })).filter((p) => p.includes('peerDependencies'));
  }

  it('asks for a point’s contract by its id, a published one’s package among the peers, and a kit’s by its points', async () => {
    expect((await check({})).sort()).toEqual([
      'it names files.rows 1.0, but no "@kuraa-writer/files" in its peerDependencies (">=" the major it is built with)',
      'it names inspector.sections 1.0, but no "@kuraa-writer/inspector" in its peerDependencies (">=" the major it is built with)',
      'it names kuraa.page 6.0, but no "@kuraa-writer/page-kit" in its peerDependencies (">=" the major it is built with)',
      // The views of shown files' points, declared in the editor's contract: named once for both.
      'it names shown.places 1.0, but no "@kuraa-writer/editor" in its peerDependencies (">=" the major it is built with)',
    ]);
  });

  it('is content with those packages among its peers, and asks nothing for a point of a component from elsewhere', async () => {
    expect(await check({ '@kuraa-writer/page-kit': '>=1.0.0', '@kuraa-writer/inspector': '^0.1.0', '@kuraa-writer/editor': '^1.0.0', '@kuraa-writer/files': '^0.1.0' })).toEqual([]);
  });

  it('says where a kit’s peer range has an upper bound, as its points and not its major say where it runs (0434 §3)', async () => {
    expect(await check({ '@kuraa-writer/page-kit': '^1.0.0', '@kuraa-writer/inspector': '^0.1.0', '@kuraa-writer/editor': '^1.0.0', '@kuraa-writer/files': '^0.1.0' })).toEqual([
      expect.stringMatching(/its peerDependencies' "@kuraa-writer\/page-kit": "\^1\.0\.0" has an upper bound.*say ">=1\.0\.0"/),
    ]);
  });
});

describe('Kuraa’s own components', () => {
  it('each say in their manifests the versions their sources use', () => {
    // And the example component, as from elsewhere, in dev/tests/fixtures/ (0839, 0884).
    const packages = workspacePackages(ROOT)
      .map(({ dir }) => dir)
      .map((dir) => ({ dir, pkg: JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { name: string; kuraa?: object } }))
      .filter((x) => x.pkg.kuraa !== undefined);
    expect(packages.length).toBeGreaterThan(40);
    // One program over all of them, with the repository's options: each reads the kits from their sources.
    const files = new Map(packages.map((x) => [x.dir, sourceFiles(x.dir)]));
    const config = ts.readConfigFile(join(ROOT, 'tsconfig.json'), ts.sys.readFile).config as { compilerOptions: object };
    const options = { ...ts.convertCompilerOptionsFromJson(config.compilerOptions, ROOT).options, noEmit: true };
    const program = ts.createProgram({ rootNames: [...files.values()].flat(), options, host: vueAwareHost(options) });
    const wrong = packages.flatMap((x) => versionProblems(x.pkg.kuraa!, pointsUsed(program, files.get(x.dir)!)).map((p) => `${x.pkg.name}: ${p}`));
    expect(wrong).toEqual([]);
  });
});

describe('what the host would refuse of its host half (1000 K2)', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });

  it('says a feature that is not what the contract says, and two of its own requiring each other, as the host refuses them', async () => {
    // Each in a folder of its own: a host module, once loaded, is the one loaded from its path.
    const write = (kuraa: object, host: string) => {
      const dir = mkdtempSync(join(tmpdir(), 'kuraa-checked-host-'));
      dirs.push(dir);
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@acme/kuraa-pair', version: '0.1.0', type: 'module', kuraa: { id: 'acme.pair', label: 'Pair', host: './host.mjs', ...kuraa }, peerDependencies: { '@kuraa-writer/host-kit': '>=1.0.0' } }));
      writeFileSync(join(dir, 'host.mjs'), `export default ${host};\n`);
      return dir;
    };
    const shaped = write({ brings: { features: ['acme.pair'] }, requires: { 'kuraa.host': '6.0' } }, "{ id: 'acme.pair', format: 'one', workspace: () => ({}) }");
    expect(await checkComponent(shaped, { sources: false })).toEqual([expect.stringMatching(/the feature "acme\.pair": the format of what it keeps \(format\) is a whole number from 1\./)]);
    // Two features, each requiring the point the other provides too (one manifest says both): neither could be on.
    const two = write({ brings: { features: ['acme.pair', 'acme.two'] }, requires: { 'kuraa.host': '6.0', 'acme.pair.things': '1.0' }, provides: { 'acme.pair.things': '1.0' } }, "[{ id: 'acme.pair', workspace: () => ({}) }, { id: 'acme.two', workspace: () => ({}) }]");
    expect(await checkComponent(two, { sources: false })).toEqual([expect.stringMatching(/require each other, so none of them could ever be on: acme\.(pair|two) requires acme\.(pair|two) requires acme\.(pair|two)\./)]);
    // One alone, requiring its own point: no loop.
    const alone = write({ brings: { features: ['acme.pair'] }, requires: { 'kuraa.host': '6.0', 'acme.pair.things': '1.0' }, provides: { 'acme.pair.things': '1.0' } }, "{ id: 'acme.pair', workspace: () => ({}) }");
    expect(await checkComponent(alone, { sources: false })).toEqual([]);
  });
});

describe('its own points against the version published (1000, Not decided 4)', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  });
  const write = (name: string, kuraa: object) => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-own-points-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version: '0.2.0', type: 'module', kuraa: { label: 'Cloud', page: './dist/client.js', ...kuraa } }));
    return dir;
  };
  const own = (problems: string[]) => problems.filter((p) => p.startsWith('its own point'));

  it('says a point taking a new major; a minor, a point added or one dropped is not this rule’s', () => {
    expect(pointMajorProblems({ 'acme.cloud.shapes': '2.0', 'acme.cloud.words': '1.4', 'acme.cloud.shapes2': '1.0' }, { 'acme.cloud.shapes': '1.3', 'acme.cloud.words': '1.2', 'acme.cloud.gone': '1.0' })).toEqual([
      expect.stringMatching(/^its own point acme\.cloud\.shapes is 2\.0 where the version published offers 1\.3: a component's point never takes a new major.*keep acme\.cloud\.shapes at 1\.x/),
    ]);
  });

  it('holds a component to the version published it is given, and one of Kuraa’s own to what pnpm compat knows of it', async () => {
    const cloud = write('@acme/kuraa-cloud', { id: 'acme.cloud', brings: { features: ['acme.cloud'] }, requires: { 'kuraa.page': '6.0' }, provides: { 'acme.cloud.shapes': '2.0' } });
    expect(own(await checkComponent(cloud, { sources: false, published: { 'acme.cloud.shapes': '1.3' } }))).toHaveLength(1);
    expect(own(await checkComponent(cloud, { sources: false }))).toEqual([]);
    // Kuraa's own: compat's record of it (contracts/compat/declarations/kits.json).
    const kinds = publishedPoints('@kuraa-writer/annotations')!['annotations.kinds']!;
    expect(kinds).toMatch(/^1\.\d+$/);
    const annotations = write('@kuraa-writer/annotations', { id: 'annotations', brings: { features: ['annotations'] }, requires: { 'kuraa.page': '6.0' }, provides: { 'annotations.kinds': '2.0' } });
    expect(own(await checkComponent(annotations, { sources: false }))).toEqual([expect.stringContaining(`its own point annotations.kinds is 2.0 where the version published offers ${kinds}`)]);
    expect(publishedPoints('@acme/kuraa-cloud')).toBeNull();
  });
});
