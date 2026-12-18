// Kuraa's own components' host halves that run under Bare (0841), sorted into what the phone passes: the standard
// components, and every provider that runs under Bare (the renderer, the voices). With their manifests.
import type { HostFeature } from '@kuraa-writer/host-kit';
import { hosts } from '../made/host-bare.js';
import { sorted } from './host.js';
import { providerManifests, type OwnManifest } from './index.js';

export { standardFormatManifests, standardManifests } from './index.js';

const own = sorted(hosts);

export const { standardFeatures, standardTypes, standardFormatServices } = own;

/** Every provider that runs under Bare: what the phone passes beside the standard components. */
export const bareFeatures: HostFeature[] = own.providers.map((p) => p.feature);

/** Their manifests. */
export const bareManifests: readonly OwnManifest[] = providerManifests('bare');
