// Kuraa's own features' declarations, as their code still makes them, against their manifests (0403, step 3): what a
// host half uses, provides, contributes to and requires, each named in its component's manifest as a point. The
// manifest is what the host will read (step 3's next merges); until the code's declarations go, they must agree. The
// page halves' are checked beside the page's list (apps/web/test/own-declarations.test.ts).
import { describe, expect, it } from 'vitest';
import { standardFeatures, standardManifests } from '@kuraa/features';
import type { HostFeature } from '@kuraa/feature-kit/host';
import { manifestSchema, type Manifest } from '../src/manifest-schema.js';

const manifests = standardManifests.map((m) => manifestSchema.parse(m));
const manifestOf = (id: string): Manifest => manifests.find((m) => m.brings?.features?.includes(id))!;
/** The host's own services (FeatureContext.service), each the core's point `kuraa.<name>`. */
const CORE = new Set(['runs', 'devices', 'voices', 'references', 'linked-documents', 'workspace-index']);
const named = (m: Manifest, point: string) => point in { ...m.requires, ...m.uses, ...m.provides };

describe('Kuraa’s own host halves, as their manifests name them (0403)', () => {
  it('each feature is brought by one manifest', () => {
    for (const f of standardFeatures) expect(manifests.filter((m) => m.brings?.features?.includes(f.id)).length, f.id).toBe(1);
  });

  it('names each service a host half uses, provides, and each point it provides, contributes to and requires', () => {
    const wrong: string[] = [];
    for (const f of standardFeatures as HostFeature[]) {
      const m = manifestOf(f.id);
      for (const name of f.uses ?? []) {
        if (name === 'workspace.edit') {
          if (!m.may?.includes('workspace.edit')) wrong.push(`${f.id}: may workspace.edit`);
        } else if (!named(m, CORE.has(name) ? `kuraa.${name}` : name)) wrong.push(`${f.id}: uses ${CORE.has(name) ? `kuraa.${name}` : name}`);
      }
      for (const name of Object.keys(f.services ?? {})) if (!(name in (m.provides ?? {}))) wrong.push(`${f.id}: provides ${name}`);
      for (const p of f.provides ?? []) if (m.provides?.[p.id] !== `${p.version}.0`) wrong.push(`${f.id}: provides ${p.id} ${p.version}.0`);
      for (const c of f.contributes ?? []) if (!named(m, c.point.id)) wrong.push(`${f.id}: uses ${c.point.id}`);
      // A feature it requires: one of whose points it requires.
      for (const r of f.requires ?? []) {
        const theirs = manifestOf(r);
        if (!Object.keys(m.requires ?? {}).some((p) => p in (theirs?.provides ?? {}))) wrong.push(`${f.id}: requires a point of ${r}'s`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
