// Kuraa's own components' host halves that run under Node (0841), sorted into what Node's programs pass: the command
// line, the desktop app, a server and its server devices, `pnpm dev`, the tests. With their manifests.
import type { HostFeature } from '@kuraa-writer/host-kit';
import { hosts } from '../made/host-node.js';
import { sorted } from './host.js';

export { codeManifests, deviceKindManifests, nodeManifests, standardFormatManifests, standardManifests } from './index.js';

const own = sorted(hosts);

export const { standardFeatures, standardTypes, standardFormatServices } = own;

/** A server's own (1001): what a server makes its parts of, as it starts; never a host's. */
export const serverFeatures: HostFeature[] = own.serverFeatures;

/** The providers of what runs code (kuraa.run.*): what a server device passes, and a server only as its operator lets it. */
export const codeFeatures: HostFeature[] = own.providers.filter((p) => p.kind === 'code').map((p) => p.feature);

/** The providers of a kind of device (Devices is their broker): a server device's where it keeps its people's credentials (0385). */
export const deviceKinds: HostFeature[] = own.providers.filter((p) => p.kind === 'devices').map((p) => p.feature);

/** Every provider that runs under Node: what Node's programs pass beside the standard components. */
export const nodeFeatures: HostFeature[] = own.providers.map((p) => p.feature);
