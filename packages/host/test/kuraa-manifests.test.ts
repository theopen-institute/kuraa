// Kuraa's own components as their manifests say them (0403, step 4): nothing in their code says a version, so each
// manifest is held to what the host asks of any component's, and each feature the app starts has its manifest
// with it, or it would be given nothing its manifest names.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { standardFeatures, standardManifests } from '@kuraa-writer/features';
import { broughtBy, manifestProblem, manifestSchema } from '../src/manifest-schema.js';

const PACKAGES = join(import.meta.dirname, '../..');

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
      const problem = manifestProblem(pkg.kuraa, pkg.name);
      return problem ? [`${pkg.name}: ${problem}`] : [];
    });
    expect(wrong).toEqual([]);
  });

  it('come with the features the app starts, one bringing each', () => {
    const brought = new Set(standardManifests.flatMap((m) => broughtBy(manifestSchema.parse(m)).filter(([kind]) => kind === 'features').map(([, id]) => id)));
    expect(standardFeatures.map((f) => f.id).filter((id) => !brought.has(id))).toEqual([]);
  });
});
