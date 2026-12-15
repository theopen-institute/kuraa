// The core's routes, each defined once (0831 R10e): what a workspace's host answers (packages/host's http.ts serves
// them by `serve`) and its page asks (packages/client's hostApi.ts, by `call`), by area. Each area's answers' types are
// here, the page's and the host's alike.
export { addressOf, BYTES, coreQuery, coreRoute, matcherOf, paramNames, wire, type CoreRoute, type Wire } from './route.js';
export * from './access.js';
export * from './account.js';
export * from './credentials.js';
export * from './features.js';
export * from './files.js';
export * from './history.js';
export * from './looks.js';
export * from './outside-links.js';
export * from './pairing.js';
export * from './peers.js';
export * from './person.js';
export * from './renders.js';
export * from './runs.js';
export * from './tools.js';
export * from './workspace.js';
export * from './writing.js';
