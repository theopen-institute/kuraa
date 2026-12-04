// Components' host halves under Bare (0364, the first of 0358's pieces): Bare has no module.register, so Node's resolve
// hook cannot give a host half the host's copies of the shared modules. Bare's own module loader can: a Loader given,
// by name, what the build put in its table (build.mjs's host-halves-table): the host's copy of each shared module
// (shared-modules.json) and Node's modules as Bare has them; everything else it imports read from the component's own
// folder, through a protocol that reads files. One loader for every component, as Node has one graph; one of its own
// for a component loaded fresh (an author's quick loop, 0196 step 11).
import * as Module from 'node:module';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setHostHalfLoader, type HostHalfLoader } from '@kuraa/host';
import { builtins } from 'kuraa:host-halves-table';

/** What of bare-module this uses (node:module, as Bare maps it). */
interface BareModule {
  Protocol: new (methods: {
    resolve(url: URL): URL;
    exists(url: URL): boolean;
    read(url: URL): Buffer | null;
  }) => object;
  Loader: new (options: { protocol: object; builtins: object }) => { import(entry: URL): Promise<{ default?: unknown }> };
}

/** Under Bare: Node's module is bare-module there. */
const bare = (): BareModule | null => (typeof (globalThis as { Bare?: unknown }).Bare === 'undefined' ? null : (Module as unknown as BareModule));

const isFile = (url: URL): boolean => {
  try {
    return url.protocol === 'file:' && statSync(fileURLToPath(url)).isFile();
  } catch {
    return false;
  }
};

let protocol: object | null = null;
let every: { import(entry: URL): Promise<{ default?: unknown }> } | null = null;

const load: HostHalfLoader = (file, fresh) => {
  const M = bare()!;
  protocol ??= new M.Protocol({
    // By its real path: a package reached through a link (pnpm's) is one module, wherever it is reached from.
    resolve: (url) => {
      if (url.protocol !== 'file:') return url;
      try {
        return pathToFileURL(realpathSync(fileURLToPath(url)));
      } catch {
        return url;
      }
    },
    exists: isFile,
    read: (url) => (isFile(url) ? readFileSync(fileURLToPath(url)) : null),
  });
  const loader = fresh ? new M.Loader({ protocol, builtins }) : (every ??= new M.Loader({ protocol, builtins }));
  return loader.import(pathToFileURL(file));
};

/** Components' host halves loaded by Bare's loader, where this runs under Bare; under Node, by Node's (as it was). */
export function useBareHostHalves(): void {
  if (bare()) setHostHalfLoader(load);
}
