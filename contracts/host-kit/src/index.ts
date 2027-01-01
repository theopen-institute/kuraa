// A feature's host part (0417 §4, `kuraa.host` 6.0; its own kit since 0434): what it brings to every host that loads
// it, and what it does for each workspace where it is on. The host imports no feature: whoever starts it passes them
// (the command line, the desktop app, `pnpm dev`: the standard list in @kuraa-writer/own-components). This kit gives a host
// half all it needs: its context (defineHost), person parts, credentials, downloads, kept files, the core's host points
// and the host's services, with what every half shares (@kuraa-writer/feature-kit, re-exported). Person parts,
// credentials and downloads are points of their own (`kuraa.host.person`, `.credentials`, `.downloads`, 0434 §5): the
// host gives each only to a feature whose manifest names it.
//
// A file for each point (0792 R7): `kuraa.host` (host.ts), `kuraa.host.person` (person.ts), `.credentials`,
// `.downloads`, the notices, the core's points on the host (core-points.ts), the kinds of backup (backups.ts), the
// core's services (services.ts) and a feature's part for a server (`kuraa.server`, server.ts: 1001); this entry gives
// them all.
export * from '@kuraa-writer/feature-kit';
export * from './host.js';
export { broughtText } from './brought-text.js';
export * from './person.js';
export * from './server.js';
export * from './credentials.js';
export * from './downloads.js';
export * from './notices.js';
export * from './core-points.js';
export * from './git-sites.js';
export * from './services.js';
/** The points this kit describes, each at its version (0403, 0434): `kuraa.host`, the host's services, the core's host points. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';
