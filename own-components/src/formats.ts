// Kuraa's own formats alone (0841): their types, their services in the host and their manifests, as a program gives a
// host its formats (0634), without the other components' code: for what needs the formats and nothing else (the tests).
import { hosts } from '../made/formats.js';
import { sorted } from './host.js';

export { standardFormatManifests } from './index.js';

export const { standardTypes, standardFormatServices } = sorted(hosts);
