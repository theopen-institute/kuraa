// Quick open's contract (docs/decisions/0146-components-own-extension-points.md): what other components may use of
// @kuraa/quickopen. Pure functions, no framework and no state: which files a few typed letters mean, best first, and
// the letters matched (0157), for another place a file is chosen by them (0178: the pane beside). A component imports
// another only through its /contract.
export { find, parts, MAX_LISTED, type Listed } from './match.js';
