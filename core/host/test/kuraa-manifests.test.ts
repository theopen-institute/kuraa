// Kuraa's own components as their manifests say them (0403, step 4): nothing in their code says a version, so each
// manifest is held to what the host asks of any component's, and each feature the app starts has its manifest
// with it, or it would be given nothing its manifest names.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { standardFeatures, standardManifests } from '@kuraa-writer/own-components/node';
import { broughtBy, manifestProblem, manifestSchema } from '../src/manifest-schema.js';

const PACKAGES = join(import.meta.dirname, '../../../components');

/** Every package of Kuraa's with a manifest: its name and its manifest. */
const kuraas = readdirSync(PACKAGES)
  .map((dir) => join(PACKAGES, dir, 'package.json'))
  .filter((file) => existsSync(file))
  .map((file) => JSON.parse(readFileSync(file, 'utf8')) as { name: string; kuraa?: unknown })
  .filter((pkg) => pkg.kuraa !== undefined);

describe('Kuraa’s own manifests', () => {
  it('each keep to what the host asks of any component’s', () => {
    expect(kuraas.length).toBeGreaterThan(40);
    const wrong = kuraas.flatMap((pkg) => {
      const problem = manifestProblem(pkg.kuraa, true);
      return problem ? [`${pkg.name}: ${problem}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  // The example, which says none and is listed under Other, is no longer among them: it is in dev/tests/fixtures/ (0839, 0884).
  it('each say what the feature they bring does for the writer (0585, step 4)', () => {
    const unsaid = kuraas.flatMap((pkg) => {
      const m = manifestSchema.parse(pkg.kuraa);
      return m.brings?.features?.length && m.category === undefined ? [m.id] : [];
    });
    expect(unsaid).toEqual([]);
  });

  it('refuse a category not on the list, saying the list', () => {
    const m = { id: 'acme.words', label: 'Words', page: './page.js', brings: { features: ['acme.words'] }, requires: { 'kuraa.page': '6.0' } };
    expect(manifestProblem({ ...m, category: 'writing' }, null)).toBeNull();
    expect(manifestProblem({ ...m, category: 'fun' }, null)).toMatch(/its "category" is what the feature it brings does for the writer: one of "writing", "organising"/);
    expect(manifestProblem({ id: 'acme.sepia', theme: './theme.json', requires: { 'kuraa.theme': '1.0' }, category: 'writing' }, null)).toMatch(/"category", "listedWith", "settingsTopic"\) but brings none/);
  });

  it('say the feature one is listed with by its id, another’s (0667)', () => {
    const m = { id: 'acme.sources', label: 'Sources', page: './page.js', brings: { features: ['acme.sources'] }, requires: { 'kuraa.page': '6.0' } };
    expect(manifestProblem({ ...m, listedWith: 'acme.shelf' }, null)).toBeNull();
    expect(manifestProblem({ ...m, listedWith: 'Shelf' }, null)).toMatch(/its "listedWith" is the id of the feature it is listed with/);
    expect(manifestProblem({ ...m, listedWith: 'acme.sources' }, null)).toMatch(/its "listedWith" names a feature it brings itself/);
    expect(manifestProblem({ id: 'acme.sepia', theme: './theme.json', requires: { 'kuraa.theme': '1.0' }, listedWith: 'acme.shelf' }, null)).toMatch(/"listedWith", "settingsTopic"\) but brings none/);
  });

  it('name the topic of Settings theirs are under, one a newer Kuraa may have (1009)', () => {
    const m = { id: 'acme.words', label: 'Words', page: './page.js', brings: { features: ['acme.words'] }, requires: { 'kuraa.page': '6.0' } };
    expect(manifestProblem({ ...m, settingsTopic: 'editor' }, null)).toBeNull();
    expect(manifestProblem({ ...m, settingsTopic: 'astronomy' }, null)).toBeNull();
    expect(manifestProblem({ ...m, settingsTopic: 3 }, null)).toMatch(/its "settingsTopic" is the topic of Settings its settings are under: "editor", "notifications", "connections", "running-code"/);
  });

  it('declare the kinds of notice their features say, each a feature’s own (1113 §4)', () => {
    const m = { id: 'acme.cloud', label: 'Cloud', host: './host.js', brings: { features: ['acme.cloud'] }, requires: { 'kuraa.host': '6.0' }, may: ['notify'] };
    const kinds = (...k: unknown[]) => ({ ...m, notices: { kinds: k } });
    expect(manifestProblem(kinds({ id: 'acme.cloud', label: 'Cloud news' }, { id: 'acme.cloud.synced', label: 'A sync finished', off: true }), null)).toBeNull();
    expect(manifestProblem(kinds({ id: 'acme.other.synced', label: 'x' }), null)).toMatch(/are of no feature it brings: "acme.other.synced" \(each is a feature's id, or that, a dot and a word: acme.cloud.…\)/);
    expect(manifestProblem(kinds({ id: 'update', label: 'x' }), null)).toMatch(/take kinds of the core's own: "update"/);
    expect(manifestProblem(kinds({ id: 'acme.cloud', label: 'x' }, { id: 'acme.cloud', label: 'y' }), null)).toMatch(/say a kind twice: "acme.cloud"/);
    expect(manifestProblem(kinds({ id: 'acme.cloud', label: '  ' }), null)).toMatch(/its "notices" › "kinds" are the kinds of notice its features say/);
    expect(manifestProblem(kinds({ id: 'Acme Cloud', label: 'x' }), null)).toMatch(/its "notices" › "kinds" are the kinds of notice its features say/);
    expect(manifestProblem(kinds(), null)).toMatch(/its "notices" › "kinds" are the kinds of notice its features say/);
    expect(manifestProblem({ ...kinds({ id: 'acme.cloud', label: 'x' }), may: [] }, null)).toMatch(/without saying it may tell the person \("may": \["notify"\]\)/);
    // Each of Kuraa's own kinds is said by one component, and none takes the core's.
    const said = kuraas.flatMap((pkg) => ((pkg.kuraa as { notices?: { kinds: { id: string }[] } }).notices?.kinds ?? []).map((k) => k.id));
    expect(said).toContain('comments');
    expect(new Set(said).size).toBe(said.length);
  });

  it('come with the features the app starts, one bringing each', () => {
    const brought = new Set(standardManifests.flatMap((m) => broughtBy(manifestSchema.parse(m)).filter(([kind]) => kind === 'features').map(([, id]) => id)));
    expect(standardFeatures.map((f) => f.id).filter((id) => !brought.has(id))).toEqual([]);
  });
});
