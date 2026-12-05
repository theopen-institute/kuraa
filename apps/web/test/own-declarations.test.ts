// Kuraa's own features' page halves' declarations, as their code still makes them, against their manifests (0403,
// step 3): the services each uses and provides, what the device must offer it, the points it provides and contributes
// to. The host halves' are checked beside the host (packages/host/test/own-declarations.test.ts).
import { describe, expect, it } from 'vitest';
import { standardFeatureClients } from '@kuraa/features/client';
import { standardManifests } from '@kuraa/features';

type Points = { [point: string]: string };
type Manifest = { id: string; brings?: { features?: string[] }; requires?: Points; uses?: Points; provides?: Points };
const manifests = standardManifests as readonly Manifest[];
const manifestOf = (id: string) => manifests.find((m) => m.brings?.features?.includes(id));
/** The page's own services (CoreHost), each the core's point `kuraa.<name>`. */
const CORE = new Set(['documents', 'renders', 'tools', 'code', 'publications']);
const named = (m: Manifest, point: string) => point in { ...m.requires, ...m.uses, ...m.provides };

describe('Kuraa’s own page halves, as their manifests name them (0403)', () => {
  it('names each service a page half uses or provides, what it needs of the device, each point it provides and contributes to', () => {
    const wrong: string[] = [];
    for (const [id, f] of Object.entries(standardFeatureClients)) {
      const m = manifestOf(id);
      if (!m) {
        wrong.push(`${id}: no manifest`);
        continue;
      }
      for (const name of (f.uses ?? []) as string[]) if (!named(m, CORE.has(name) ? `kuraa.${name}` : name)) wrong.push(`${id}: uses ${CORE.has(name) ? `kuraa.${name}` : name}`);
      for (const name of (f.needs ?? []) as string[]) if (!(name in (m.requires ?? {}))) wrong.push(`${id}: requires ${name}`);
      for (const name of Object.keys(f.services ?? {})) if (!(name in (m.provides ?? {}))) wrong.push(`${id}: provides ${name}`);
      for (const p of f.provides ?? []) if (m.provides?.[p.id] !== `${p.version}.0`) wrong.push(`${id}: provides ${p.id} ${p.version}.0`);
      for (const c of f.contributes ?? []) if (!named(m, c.point.id)) wrong.push(`${id}: uses ${c.point.id}`);
    }
    expect(wrong).toEqual([]);
  });
});
