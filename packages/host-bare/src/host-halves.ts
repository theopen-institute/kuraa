// Components' host halves under Bare (0364, the first of 0358's pieces): Bare has no module.register, so Node's resolve
// hook cannot give a host half the host's copies of the shared modules. Bare's own module loader can (bare-loader.ts):
// given, by name, what the build put in its table (build.mjs's host-halves-table): the host's copy of each shared module
// (feature-kit's shared-modules.json) and Node's modules as Bare has them; everything else it imports read from the component's own
// folder. One loader for every component, as Node has one graph; one of its own for a component loaded fresh (an
// author's quick loop, 0196 step 11).
import { pathToFileURL } from 'node:url';
import { setHostHalfLoader, type HostHalfLoader } from '@kuraa-writer/host';
import { builtins } from 'kuraa:host-halves-table';
import { bareLoader, underBare, type FolderLoader } from './bare-loader.js';

let every: FolderLoader | null = null;

const load: HostHalfLoader = (file, fresh) => {
  const loader = fresh ? bareLoader(builtins) : (every ??= bareLoader(builtins));
  return loader.import(pathToFileURL(file));
};

/** Components' host halves loaded by Bare's loader, where this runs under Bare; under Node, by Node's (as it was). */
export function useBareHostHalves(): void {
  if (underBare()) setHostHalfLoader(load, 'bare');
}
