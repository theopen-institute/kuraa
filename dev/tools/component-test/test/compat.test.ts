// The release-time compatibility check of the kits (0434 §7, dev/scripts/compat.ts): the kits' declarations now are those
// committed (contracts/compat/declarations/) and fit themselves; and, over a small kit of its own, each kind of break refused (a
// point no longer served, an old consumer's view that no longer fits, an old provider's contribution that no longer
// satisfies, a run-time export gone), what is no break let be, an unpublished kit's break told, and a break at a kit's
// major let through where its point's old major is served. Every contract shared and published is declared as the kits
// are (0792 R7).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compare as compareWith, DECLARATIONS, differences, narrowedFrom, packagesNow, ROOT, writeDeclarations, type KitPackages, type KitsRecord } from '../../../scripts/compat.js';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-compat-test-'));
});
afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('the kits’ declarations now', () => {
  it('are those committed, and fit themselves, unpublished or not', async () => {
    const now = join(dir, 'now');
    await writeDeclarations(now);
    expect(differences(join(ROOT, DECLARATIONS), now), 'pnpm compat --write, and commit contracts/compat/declarations/').toEqual([]);
    expect(compareWith(now, now, { strict: true, packages: { old: packagesNow(), new: packagesNow() } })).toEqual({ refused: [], told: [] });
  }, 120_000);
});

/** A small page-kit at 1.2.0: a context it gives, a tab it reads (its point's), a function, its points. */
const KIT = `
export interface ExtensionPoint<T> { readonly id: string; readonly version: number; readonly contribution?: T }
/** What a page half is given. */
export interface PageContext {
  notify(text: string): void;
  /** @since page 5.1 */
  budget(): number;
}
/** A tab a page half contributes. */
export interface Tab {
  id: string;
  label: string;
}
export declare const SHELL_TABS: ExtensionPoint<Tab>;
/** @since shell.tabs 1.0 */
export interface OldPanel { id: string; frame: string }
export declare function definePage(id: string, page: (ctx: PageContext) => void): { id: string };
export declare const POINTS: { readonly 'kuraa.page': '5.1'; readonly 'shell.tabs': '1.0' };
`;
const record = (o: { version?: string; private?: boolean; points?: KitsRecord[string]['points']; served?: KitsRecord[string]['served'] } = {}): { kits: KitsRecord; packages: KitPackages } => ({
  kits: { 'page-kit': { points: o.points ?? { 'kuraa.page': '5.1', 'shell.tabs': '1.0' }, served: o.served ?? {} } },
  packages: { 'page-kit': { version: o.version ?? '1.2.0', private: o.private ?? false } },
});

/** Each snapshot's packages (their versions, whether published), by its folder. */
const packagesOf = new Map<string, KitPackages>();

/** A snapshot of the small kit: its declarations as given (the kit's, changed by `change`), and its record. */
function snapshot(name: string, change: (text: string) => string = (t) => t, kits = record()): string {
  const at = join(dir, name);
  mkdirSync(join(at, 'page-kit'), { recursive: true });
  writeFileSync(join(at, 'page-kit/index.d.ts'), change(KIT));
  writeFileSync(join(at, 'kits.json'), JSON.stringify(kits.kits));
  packagesOf.set(at, kits.packages);
  return at;
}

/** Two snapshots compared, each with its packages. */
const compare = (oldDir: string, newDir: string, o: { strict?: boolean } = {}) => compareWith(oldDir, newDir, { ...o, packages: { old: packagesOf.get(oldDir)!, new: packagesOf.get(newDir)! } });

describe('a break of a published kit (0434 §7)', () => {
  const old = () => snapshot('old');

  it('is none where nothing changed, or where only what keeps old components working did', () => {
    expect(compare(old(), snapshot('same'))).toEqual({ refused: [], told: [] });
    // A member added to what the host gives; an optional one to what components give; a run-time export added.
    const more = snapshot('more', (t) => t.replace('  budget(): number;', '  budget(): number;\n  /** @since page 5.2 */\n  moment(): void;').replace('  label: string;', '  label: string;\n  icon?: string;').replace("'kuraa.page': '5.1'", "'kuraa.page': '5.2'") + 'export declare function extra(): void;\n', record({ points: { 'kuraa.page': '5.2', 'shell.tabs': '1.0' } }));
    expect(compare(old(), more)).toEqual({ refused: [], told: [] });
  });

  it('is none where a point’s minor went up: its table is compared as points, not by its type (0808)', () => {
    const newer = snapshot('newer', (t) => t.replace("'kuraa.page': '5.1'", "'kuraa.page': '5.2'"), record({ points: { 'kuraa.page': '5.2', 'shell.tabs': '1.0' } }));
    expect(compare(old(), newer)).toEqual({ refused: [], told: [] });
    // Gone, it is a run-time export gone.
    expect(compare(old(), snapshot('no-table', (t) => t.replace(/export declare const POINTS.*\n/, ''))).refused.map((b) => b.what)).toEqual(['page-kit/index: POINTS']);
  });

  it('refuses a member gone from what the host gives: an old consumer’s view', () => {
    const { refused } = compare(old(), snapshot('given', (t) => t.replace('  /** @since page 5.1 */\n  budget(): number;\n', '')));
    // The context itself, and the function a page half's part is given it by.
    expect(refused.map((b) => b.what).sort()).toEqual(['page-kit/index: PageContext', 'page-kit/index: definePage']);
    expect(refused.find((b) => b.what.endsWith('PageContext'))!.why).toMatch(/^an old consumer's view of it no longer fits .*Property 'budget' is missing in type 'new:page-kit\/index\.PageContext'/);
  });

  it('refuses a member a provider must now give: an old provider’s contribution (a type an ExtensionPoint carries)', () => {
    const { refused } = compare(old(), snapshot('contributed', (t) => t.replace('  label: string;', '  label: string;\n  order: number;')));
    expect(refused).toEqual([expect.objectContaining({ what: 'page-kit/index: Tab', why: expect.stringMatching(/^an old provider's contribution no longer satisfies it .*Property 'order' is missing/) })]);
  });

  it('refuses a run-time export gone, or what an old component calls changed', () => {
    const { refused } = compare(old(), snapshot('values', (t) => t.replace(/export declare const SHELL_TABS.*\n/, '').replace('page: (ctx: PageContext) => void): { id: string }', 'page: (ctx: PageContext) => void, more: string): { id: string }')));
    expect(refused.map((b) => [b.what, b.why.split(':')[0]])).toEqual([
      ['page-kit/index: SHELL_TABS', 'it is gone'],
      ['page-kit/index: definePage', 'what an old component calls or reads of it no longer fits (the new is not assignable to the old)'],
    ]);
  });

  it('refuses a method’s parameter narrowed where the host gives it, or what a contribution’s method is given made smaller (1000 K10)', () => {
    // TypeScript lets a method's parameters through either way: compat holds them as a function's.
    const narrowed = snapshot('parameter', (t) => t.replace('  notify(text: string): void;', "  notify(text: 'saved' | 'failed'): void;"));
    expect(compare(old(), narrowed).refused.map((b) => b.what).sort()).toEqual(['page-kit/index: PageContext', 'page-kit/index: definePage']);
    expect(compare(old(), narrowed).refused.find((b) => b.what.endsWith('PageContext'))!.why).toMatch(/notify/);
    // Widened is no break: an old component's text is still taken.
    expect(compare(old(), snapshot('widened', (t) => t.replace('  notify(text: string): void;', '  notify(text: string | number, kind?: string): void;'))).refused).toEqual([]);
    // A tab's own method, called by the host: what it is given may grow, not shrink.
    const mounting = (frame: string) => (t: string) => t.replace('  label: string;', `  label: string;\n  mount(frame: ${frame}): void;`);
    const was = snapshot('mount-old', mounting('{ id: string; size: number }'));
    expect(compare(was, snapshot('mount-more', mounting('{ id: string; size: number; at: number }'))).refused).toEqual([]);
    expect(compare(was, snapshot('mount-less', mounting('{ id: string }'))).refused).toEqual([expect.objectContaining({ what: 'page-kit/index: Tab', why: expect.stringMatching(/^an old provider's contribution no longer satisfies it .*size/) })]);
  });

  it('refuses a point no longer served: a component naming it would be refused', () => {
    const tabs2 = (served: KitsRecord[string]['served']) => record({ points: { 'kuraa.page': '5.1', 'shell.tabs': '2.0' }, served });
    expect(compare(old(), snapshot('point', undefined, tabs2({}))).refused).toEqual([
      expect.objectContaining({ what: 'page-kit: shell.tabs 1.0', why: expect.stringMatching(/^a component naming shell\.tabs 1\.0 would be refused/) }),
    ]);
    // Its old major served, through its translation: no break.
    expect(compare(old(), snapshot('served', undefined, tabs2({ 'shell.tabs': ['1.0'] }))).refused).toEqual([]);
    // A minor gone back is as bad (and its 5.1 member's tag now ahead of its table).
    expect(compare(old(), snapshot('minor', undefined, record({ points: { 'kuraa.page': '5.0', 'shell.tabs': '1.0' } }))).refused.map((b) => b.what)).toEqual([expect.stringMatching(/@since kuraa\.page 5\.1$/), 'page-kit: kuraa.page 5.1']);
  });

  it('tells, not refuses, an unpublished kit’s break (merit over compatibility, 0434 §4), unless strict', () => {
    const unpublished = snapshot('unpublished-old', undefined, record({ private: true }));
    const gone = snapshot('gone', (t) => t.replace(/export declare const SHELL_TABS.*\n/, ''));
    expect(compare(unpublished, gone)).toEqual({ refused: [], told: [expect.objectContaining({ what: 'page-kit/index: SHELL_TABS', why: expect.stringContaining('told, not refused: page-kit is not published yet') })] });
    expect(compare(unpublished, gone, { strict: true }).refused.map((b) => b.what)).toEqual(['page-kit/index: SHELL_TABS']);
  });

  it('lets through, at the kit’s major, an old declaration gone whose point’s old major is served (0434 §2)', () => {
    const removed = (t: string) => t.replace(/\/\*\* @since shell\.tabs 1\.0 \*\/\nexport interface OldPanel.*\n/, '');
    const major = snapshot('major', removed, record({ version: '2.0.0', points: { 'kuraa.page': '5.1', 'shell.tabs': '2.0' }, served: { 'shell.tabs': ['1.0'] } }));
    const { refused, told } = compare(old(), major);
    expect(refused).toEqual([]);
    expect(told).toEqual([expect.objectContaining({ what: 'page-kit/index: OldPanel', why: expect.stringContaining('let through') })]);
    // Not without the kit's major.
    const minor = snapshot('no-major', removed, record({ points: { 'kuraa.page': '5.1', 'shell.tabs': '2.0' }, served: { 'shell.tabs': ['1.0'] } }));
    expect(compare(old(), minor).refused.map((b) => b.what)).toEqual(['page-kit/index: OldPanel']);
  });
});

describe('a `@since` held to its point’s table (1000 K10)', () => {
  const ahead = (t: string) => t.replace('  budget(): number;', '  budget(): number;\n  /** @since page 5.2 */\n  moment(): void;');

  it('refuses a member marked newer than its point’s table, published or not (C3’s policyWaits: 1.2 where the table said 1.1)', () => {
    const unpublished = snapshot('since-old', undefined, record({ private: true }));
    const marked = snapshot('since-ahead', ahead, record({ private: true }));
    const { refused, told } = compare(unpublished, marked);
    expect(told).toEqual([]);
    expect(refused).toEqual([expect.objectContaining({ kit: 'page-kit', what: expect.stringMatching(/^page-kit\/index\.d\.ts:\d+: @since kuraa\.page 5\.2$/), why: expect.stringContaining("its point's table says kuraa.page 5.1") })]);
    // A major ahead of the table, by a point's whole id, as much.
    const major = snapshot('since-major', (t) => t.replace('/** @since shell.tabs 1.0 */', '/** @since shell.tabs 2.0 */'));
    expect(compare(old(), major).refused.map((b) => b.what)).toEqual([expect.stringMatching(/@since shell\.tabs 2\.0$/)]);
  });

  it('lets be a tag its table has, an older major’s, and one naming no point (a package’s version)', () => {
    const raised = snapshot('since-raised', ahead, record({ points: { 'kuraa.page': '5.2', 'shell.tabs': '1.0' } }));
    expect(compare(old(), raised).refused).toEqual([]);
    const others = snapshot('since-others', (t) => t.replace('/** What a page half is given. */', '/** What a page half is given. @since page 4.9, @since feature-kit 9.0 */'));
    expect(compare(old(), others)).toEqual({ refused: [], told: [] });
  });
});

const old = () => snapshot('old');

describe('the manifest a component’s author writes (1000 K10)', () => {
  const old = () => snapshot('old');
  /** A small manifest's schema, as zod makes the host's. */
  const SCHEMA = {
    type: 'object',
    properties: {
      id: { type: 'string', pattern: '^[a-z]+$' },
      label: { type: 'string', maxLength: 60, description: 'What people call it.' },
      scope: { type: 'string', enum: ['workspace', 'person'] },
      may: { type: 'array', items: { type: 'string', enum: ['notify', 'network'] } },
      brings: { type: 'object', properties: { features: { type: 'array', minItems: 1, items: { type: 'string' } } }, additionalProperties: false },
    },
    required: ['id'],
    additionalProperties: false,
    anyOf: [{ required: ['host'] }, { required: ['page'] }],
  };
  type Schema = typeof SCHEMA & { [k: string]: unknown };
  const changed = (change: (s: Schema) => void) => {
    const copy = structuredClone(SCHEMA) as Schema;
    change(copy);
    return copy;
  };
  const why = (change: (s: Schema) => void) => narrowedFrom(SCHEMA, changed(change)).map((n) => `${n.at}: ${n.why}`);

  it('says where a manifest the old schema took may be refused now', () => {
    expect(why((s) => delete (s.properties as { label?: unknown }).label)).toEqual(['/properties/label: nothing is taken there now']);
    expect(why((s) => s.required.push('label'))).toEqual(['/: "label" is required now']);
    expect(why((s) => (s.properties.scope.enum = ['workspace']))).toEqual(['/properties/scope: "person" no longer taken']);
    expect(why((s) => (s.properties.label.maxLength = 40))).toEqual(['/properties/label: its maxLength lowered to 40 from 60']);
    expect(why((s) => (s.properties.label.type = 'number'))).toEqual(['/properties/label: a string is no longer taken']);
    expect(why((s) => (s.properties.id.pattern = '^[a-z]{1,9}$'))).toEqual([expect.stringMatching(/^\/properties\/id: its pattern changed, from "\^\[a-z\]\+\$" to .*compare them by hand$/)]);
    expect(why((s) => (s.properties.brings.properties.features.minItems = 2))).toEqual(['/properties/brings/properties/features: its minItems raised to 2 from 1']);
    expect(why((s) => (s.anyOf = [{ required: ['host'] }]))).toEqual([expect.stringMatching(/^\/: its anyOf's way 2 \(\{"required":\["page"\]\}\) is no longer taken/)]);
    expect(why((s) => (s.not = { anyOf: [{ required: ['client'] }] }))).toEqual(['/: it refuses {"required":["client"]} now']);
  });

  it('says nothing where it takes as much or more', () => {
    expect(narrowedFrom(SCHEMA, SCHEMA)).toEqual([]);
    expect(why((s) => {
      s.properties.scope.enum.push('device');
      s.properties.label.maxLength = 80;
      s.properties.label.description = 'Its name.';
      (s.properties as { [k: string]: unknown }).category = { type: 'string' };
      s.anyOf.push({ required: ['theme'] });
      delete (s as { required?: unknown }).required;
    })).toEqual([]);
  });

  /** Two snapshots of the small kit, each with a manifest's schema. */
  const withSchema = (name: string, schema: object, kits = record()) => {
    const at = snapshot(name, undefined, kits);
    writeFileSync(join(at, 'manifest.schema.json'), JSON.stringify(schema));
    return at;
  };

  it('refuses a name "may" took gone, and the rest of the schema narrowed, as feature-kit’s: told while it is unpublished', () => {
    const was = withSchema('manifest-old', SCHEMA);
    const now = withSchema('manifest-new', changed((s) => {
      s.properties.may.items.enum = ['notify'];
      s.required.push('label');
    }));
    expect(compare(was, now).refused).toEqual([
      expect.objectContaining({ kit: 'feature-kit', what: 'manifest: may "network"', why: expect.stringContaining('a manifest whose "may" says "network" would be refused') }),
      expect.objectContaining({ kit: 'feature-kit', what: 'manifest: /', why: expect.stringContaining('"label" is required now') }),
    ]);
    const unpublished = { ...record(), packages: { ...record().packages, 'feature-kit': { version: '7.0.0', private: true } } };
    const { refused, told } = compare(withSchema('manifest-unpublished', SCHEMA, unpublished), now);
    expect(refused).toEqual([]);
    expect(told.map((b) => b.what)).toEqual(['manifest: may "network"', 'manifest: /']);
    // None compared where a side keeps no schema (a release from before it was kept, and nothing at its old place).
    expect(compare(old(), now).refused).toEqual([]);
  });
});

describe('a component’s own point (1000, Not decided 4)', () => {
  const old = () => snapshot('old');
  /** The small kit, and a component's contract with its points, unpublished. */
  const withOwn = (points: KitsRecord[string]['points']) => ({ kits: { ...record().kits, annotations: { points, served: {} } }, packages: { ...record().packages, annotations: { version: '0.5.0', private: true } } });

  it('refuses a new major, published or not: what breaks it is a new point', () => {
    const was = snapshot('own-old', undefined, withOwn({ 'annotations.kinds': '1.1' }));
    expect(compare(was, snapshot('own-major', undefined, withOwn({ 'annotations.kinds': '2.0' })))).toEqual({
      refused: [expect.objectContaining({ kit: 'annotations', what: 'annotations: annotations.kinds 1.1 to 2.0', why: expect.stringContaining("a component's point never takes a new major") })],
      told: [],
    });
    // A minor, or a new point beside the old: no break.
    expect(compare(was, snapshot('own-minor', undefined, withOwn({ 'annotations.kinds': '1.2', 'annotations.kinds2': '1.0' })))).toEqual({ refused: [], told: [] });
    // A kit's point takes a major, its old one served through its translation.
    expect(compare(old(), snapshot('kit-major', undefined, record({ points: { 'kuraa.page': '5.1', 'shell.tabs': '2.0' }, served: { 'shell.tabs': ['1.0'] } }))).refused).toEqual([]);
  });

  it('lets one be dropped, published or not: its owner’s choice, told and not refused, with what of its contract names it', () => {
    // A published component's: its contract, with a member of each of its two points.
    const published = (name: string, points: KitsRecord[string]['points'], contract: string) => {
      const own = withOwn(points);
      own.packages.annotations = { version: '0.5.0', private: false };
      const at = snapshot(name, undefined, own);
      mkdirSync(join(at, 'annotations'), { recursive: true });
      writeFileSync(join(at, 'annotations/contract.d.ts'), contract);
      return at;
    };
    const kinds = '/** @since annotations.kinds 1.0 */\nexport interface Kind { id: string }\n';
    const marks = '/** @since annotations.marks 1.0 */\nexport interface Mark { id: string }\n';
    const was = published('dropping-old', { 'annotations.kinds': '1.1', 'annotations.marks': '1.2' }, kinds + marks);
    const dropped = compare(was, published('dropping', { 'annotations.marks': '1.2' }, marks));
    expect(dropped.refused).toEqual([]);
    expect(dropped.told.map((b) => b.what)).toEqual(['annotations: annotations.kinds 1.1', 'annotations/contract: Kind']);
    expect(dropped.told[0]!.why).toMatch(/let through: .*its owner's to drop/);
    // What names a point it still has, gone, is refused as before; and so is that point's minor gone back.
    expect(compare(was, published('member-gone', { 'annotations.kinds': '1.1', 'annotations.marks': '1.2' }, marks)).refused.map((b) => b.what)).toEqual(['annotations/contract: Kind']);
    expect(compare(was, published('minor-back', { 'annotations.kinds': '1.0', 'annotations.marks': '1.2' }, kinds + marks)).refused.map((b) => b.what)).toEqual(['annotations: annotations.kinds 1.1']);
    // A kit's own is not: a component naming it would be refused.
    expect(compare(old(), snapshot('kit-dropped', undefined, record({ points: { 'kuraa.page': '5.1' } }))).refused.map((b) => b.what)).toEqual(['page-kit: shell.tabs 1.0']);
  });
});

describe('the committed declarations', () => {
  it('say each kit’s points as its table has them', () => {
    const kits = JSON.parse(readFileSync(join(ROOT, DECLARATIONS, 'kits.json'), 'utf8')) as KitsRecord;
    expect(Object.keys(kits).slice(0, 9)).toEqual(['feature-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'prosemirror-kit', 'format-kit', 'run-kit']);
    expect(kits['page-kit']!.points['kuraa.page']).toMatch(/^6\.\d+$/);
    // kuraa.page 5, before `ctx.drag` left it for kuraa.drag (0434 §5), served still.
    expect(kits['page-kit']!.served['kuraa.page']).toEqual(['5.0']);
    expect(kits['page-kit']!.points['kuraa.drag']).toMatch(/^1\.\d+$/);
    expect(kits['feature-kit']!.points).toEqual({});
  });

  it('say every other contract shared and published, as the kits are (0792 R7): its declarations, and its points', () => {
    const kits = JSON.parse(readFileSync(join(ROOT, DECLARATIONS, 'kits.json'), 'utf8')) as KitsRecord;
    expect(Object.keys(kits)).toEqual(expect.arrayContaining(['text-type', 'editor', 'feature-ui', 'annotations', 'format-pandoc', 'shapes']));
    // A component's, as its manifest provides them; the editor's, as its contract has them.
    expect(kits['annotations']!.points).toEqual({ 'annotations.kinds': expect.stringMatching(/^1\.\d+$/) });
    expect(kits['editor']!.points['editor.plugins']).toMatch(/^1\.\d+$/);
    expect(kits['feature-ui']!.points).toEqual({});
    // Each module of theirs, a Vue component's and a folder's index among them, reading the kits by relative imports.
    const read = (f: string) => readFileSync(join(ROOT, DECLARATIONS, f), 'utf8');
    expect(read('editor/contract.d.ts')).toContain("from '../page-kit/index.js'");
    expect(read('feature-ui/header-form/index.d.ts')).toContain("from '../../format-kit/index.js'");
    expect(read('feature-ui/FileIcon.vue.d.ts')).toContain('DefineComponent');
    expect(read('format-pandoc/editor-contract.d.ts')).not.toMatch(/from '@kuraa-writer\//);
  });
});
