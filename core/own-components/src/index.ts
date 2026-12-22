// The manifests of Kuraa's own components (0841), JSON alone: what each brings, requires, uses, provides and may do,
// for a host to read as it reads any component's, and know Kuraa's own without loading their code; the page reads them
// too. Each group as the programs pass it, read from the manifests made at install (dev/scripts/own-components.mjs).
import { manifests } from '../made/manifests.js';
import { isFormatManifest, providerOf, runsOn, type OwnManifest, type ProviderKind } from './manifest.js';
import { placed } from './order.js';

export { isFormatManifest, providerOf, runsOn, type OwnManifest, type ProviderKind };

const own = placed(manifests.map((m) => m.manifest), (m) => m.id);
const providing = (kind: ProviderKind) => own.filter((m) => providerOf(m) === kind);

/** The components that are no format and no provider: their manifests, the page-only components' among them. */
export const standardManifests: readonly OwnManifest[] = own.filter((m) => !isFormatManifest(m) && !providerOf(m));

/** The formats' manifests. */
export const standardFormatManifests: readonly OwnManifest[] = own.filter(isFormatManifest);

/** The providers of what runs code (kuraa.run.*: engines, environments, tools, renderers). */
export const codeManifests: readonly OwnManifest[] = providing('code');

/** The providers of a kind of device (Devices is their broker). */
export const deviceKindManifests: readonly OwnManifest[] = providing('devices');

/** Every provider whose host half runs under a runtime. */
export const providerManifests = (runtime: 'node' | 'bare'): readonly OwnManifest[] => own.filter((m) => providerOf(m) && runsOn(m, runtime));

/** Every provider that runs under Node: what Node's programs pass beside the standard components. */
export const nodeManifests: readonly OwnManifest[] = providerManifests('node');
